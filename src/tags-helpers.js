/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import Types from './types.js';
import {IFD_TYPE_0TH, IFD_TYPE_1ST, IFD_TYPE_PENTAX} from './ifd-types.js';
import {IFD_ENTRY_LENGTH, TIFF_HEADER_LENGTH, TIFF_IFD_OFFSET_OFFSET} from './tiff-constants.js';
import {NOOP_TAG_FILTER} from './tag-filter.js';
import {decodeUtf8ByteString, getByteString} from './utils.js';

// Across the test corpus, for whole files and for the 128 KiB and
// length: 'auto' reads, out-of-slot values decode at most 1.2241 times the
// buffer (faulty files parsed with includeUnknown). Exif decompressed from a
// PNG or JPEG XL gets its own allowance on top of the file-sized budget, see
// MAX_DECOMPRESSED_VALUE_ALLOWANCE. Description text is not charged, as real
// TIFFs whose large BYTE tags get joined descriptions would need 4.48 times.
// A decoded byte costs about 15 bytes of heap, mostly as an array element and
// its share of the joined description.
const MAX_VALUE_SIZE_PER_BUFFER_SIZE = 4;

// Real Exif decodes at most about 2 times its own size (the MakerNote bytes
// decode twice), so MAX_VALUE_SIZE_PER_BUFFER_SIZE times its decompressed size
// covers it. The cap keeps a small crafted file from decoding values in
// proportion to what it decompresses to: at most this much more per load.
const MAX_DECOMPRESSED_VALUE_ALLOWANCE = 1024 * 1024;

// A buffer holds at most byteLength / 12 IFD entries and a real file reads each
// once. The multiple leaves room for an IFD reached through more than one
// pointer. In the test corpus, whole files and 128 KiB and length: 'auto' reads
// visit at most about as many entries as the buffer holds.
const MAX_IFD_ENTRY_READS_PER_BUFFER_ENTRY = 4;

const FAULTY_VALUE = '<faulty value>';

// Each string after the first of an out-of-slot ASCII or UTF-8 value costs
// this much budget. 4 MiB files whose tags use the budget up on short strings
// peaked at up to 107 times their size in RSS without it, 88 with 1 and 76
// with 2, against 87 for BYTE values.
export const BUDGET_BYTES_PER_EXTRA_ASCII_STRING = 2;

// A buffer gets one IPTC dataset unit per this many bytes, and a dataset draws
// one unit per started this many bytes, header included. Short datasets cost
// up to about 1.2 KB of peak memory each, so this keeps an 8 MiB file of them
// at most about 33 times its size. Longer datasets draw about one unit per this
// many of their own bytes, so the count does not cut them below what the file
// holds; they cost about 25 to 36 times their size.
export const BYTES_PER_IPTC_DATASET = 48;

// Every load can read this many units whatever its size, so a small file with
// a real IPTC block is read in full. They cost at most about 1.2 MB.
const MIN_IPTC_DATASET_UNITS = 1024;

// The dataset header, the smallest dataset there is.
export const IPTC_DATASET_HEADER_SIZE = 5;

// Real compressed IPTC is far smaller. The cap bounds how many datasets a small
// file can add by decompressing to a large IPTC block.
const MAX_DECOMPRESSED_IPTC_ALLOWANCE = 8192;

const getTagValueAt = {
    1: Types.getByteAt,
    3: Types.getShortAt,
    4: Types.getLongAt,
    5: Types.getRationalAt,
    6: Types.getSbyteAt,
    7: Types.getUndefinedAt,
    8: Types.getSshortAt,
    9: Types.getSlongAt,
    10: Types.getSrationalAt,
    11: Types.getFloatAt,
    12: Types.getDoubleAt,
    13: Types.getIfdPointerAt
};

/**
 * @returns {number|undefined} The absolute offset of the 0th IFD, or undefined
 * when the header is truncated or the offset points into it.
 */
export function get0thIfdOffset(dataView, tiffHeaderOffset, byteOrder) {
    const offset = tiffHeaderOffset + TIFF_IFD_OFFSET_OFFSET;
    if (offset + Types.getTypeSize('LONG') > dataView.byteLength) {
        return undefined;
    }
    const ifdOffset = Types.getLongAt(dataView, offset, byteOrder);
    // An IFD starts past the TIFF header.
    if (ifdOffset < TIFF_HEADER_LENGTH) {
        return undefined;
    }
    return tiffHeaderOffset + ifdOffset;
}

/**
 * Reads the tags of an IFD, and for a 0th IFD also those of the thumbnail IFD
 * it points to when readThumbnailIfd is set.
 *
 * @param {{remaining: number, ifdEntriesRemaining: number, decompressedAllowanceRemaining: number}} [valueBudget] -
 * Caps the total size of the decoded tag values and the number of IFD entries
 * read, see getValueBudget. Pass the same object to several calls to bound them
 * together; omit it to give this call its own budget. Once the entry count runs
 * out, later entries and IFDs are not read, so their tags are absent rather than
 * empty, and an IFD cut short does not follow its next-IFD offset. Nor does one
 * whose next-IFD offset points into the TIFF header.
 * @param {Object} tagNames - Tag dictionaries keyed by IFD type, then by tag code,
 * passed in so that a caller composing its own does not bundle every dictionary.
 * Every IFD type read needs a dictionary, `{}` if empty; a missing one throws.
 * @param {boolean} [readThumbnailIfd] - Whether a 0th IFD follows its next-IFD
 * offset into the thumbnail IFD, whose entries are otherwise not charged to the
 * value budget. Defaults to whether tagNames has an IFD_TYPE_1ST dictionary and
 * tagFilter parses the thumbnail group.
 * @param {Object} [valueOffsets] - Given, receives the offset of the MakerNote
 * value as `MakerNote`, relative to the offset origin.
 * @returns {Object} The read tags, keyed by tag name.
 */
export function readIfd(
    dataView,
    ifdType,
    offsetOrigin,
    offset,
    byteOrder,
    includeUnknown,
    computed = false,
    tagFilter = NOOP_TAG_FILTER,
    groupKey = 'exif',
    valueBudget = getValueBudget(dataView),
    tagNames,
    readThumbnailIfd = tagNames[IFD_TYPE_1ST] !== undefined && tagFilter.shouldParseGroup('thumbnail'),
    valueOffsets = undefined
) {
    const FIELD_COUNT_SIZE = Types.getTypeSize('SHORT');
    const FIELD_SIZE = IFD_ENTRY_LENGTH;

    const tags = {};
    const numberOfFields = getNumberOfFields(dataView, offset, byteOrder);
    let ranOutOfIfdEntries = false;

    offset += FIELD_COUNT_SIZE;
    for (let fieldIndex = 0; fieldIndex < numberOfFields; fieldIndex++) {
        if (offset + FIELD_SIZE > dataView.byteLength) {
            ranOutOfIfdEntries = true;
            break;
        }
        if (!takeIfdEntry(valueBudget)) {
            ranOutOfIfdEntries = true;
            break;
        }

        const tag = readTag(
            dataView,
            ifdType,
            offsetOrigin,
            offset,
            byteOrder,
            includeUnknown,
            tagFilter,
            groupKey,
            valueBudget,
            tagNames
        );
        if (tag !== undefined) {
            tags[tag.name] = {
                'id': tag.id,
                'value': tag.value,
                'description': tag.description
            };
            if (computed) {
                tags[tag.name].computed = getComputedTagValue(tag.tagType, tag.value);
            }
            if (ifdType === IFD_TYPE_PENTAX && tag.name === 'LevelInfo') {
                tags[tag.name].__offset = tag.__offset;
            }
            if (valueOffsets !== undefined && tag.name === 'MakerNote') {
                valueOffsets.MakerNote = tag.__offset;
            }
        }

        offset += FIELD_SIZE;
    }

    if (readThumbnailIfd && !ranOutOfIfdEntries && (offset + Types.getTypeSize('LONG') <= dataView.byteLength)) {
        const nextIfdOffset = Types.getLongAt(dataView, offset, byteOrder);
        if (nextIfdOffset >= TIFF_HEADER_LENGTH && ifdType === IFD_TYPE_0TH) {
            tags['Thumbnail'] = readIfd(
                dataView,
                IFD_TYPE_1ST,
                offsetOrigin,
                offsetOrigin + nextIfdOffset,
                byteOrder,
                includeUnknown,
                computed,
                tagFilter,
                'thumbnail',
                valueBudget,
                tagNames
            );
        }
    }

    return tags;
}

function takeIfdEntry(valueBudget) {
    if (valueBudget.ifdEntriesRemaining > 0) {
        valueBudget.ifdEntriesRemaining--;
        return true;
    }
    return false;
}

/**
 * Creates a budget for the total size of the tag values decoded from a buffer.
 *
 * Tags can legitimately point at overlapping parts of the buffer, and unknown
 * tags of a faulty file can do so with large sizes, so the total is allowed to
 * be a multiple of the buffer size. The multiple keeps the total proportional
 * to the input, which is what stops a crafted file from having thousands of
 * tags decode the same bytes over and over.
 *
 * loadView shares one budget across the Exif IFDs, then the maker note, then
 * MPF, then the Exif decompressed from PNG text chunks and JPEG XL brob boxes,
 * each of which first adds its allowance, see addDecompressedValueAllowance.
 * Once it is used up, later out-of-slot values decode empty, Make included,
 * and an empty Make or MakerNote turns maker note detection off. An ASCII
 * value also draws for each string after its first, and keeps only the
 * strings the budget covers.
 *
 * The budget also counts the IFD entries read, shared the same way, so that
 * Exif decompressed from a small file cannot have its entries read in
 * proportion to the decompressed size. It counts the IPTC datasets read too,
 * across every IPTC read of the load; IPTC decompressed from a PNG text chunk
 * first adds its allowance, see addDecompressedIptcAllowance.
 *
 * @param {DataView} dataView - The buffer the values are decoded from.
 * @returns {{remaining: number, ifdEntriesRemaining: number, decompressedAllowanceRemaining: number, iptcDatasetsRemaining: number, decompressedIptcAllowanceRemaining: number}}
 * The budget: remaining is the bytes left to decode, with each extra ASCII
 * string counted as BUDGET_BYTES_PER_EXTRA_ASCII_STRING bytes;
 * ifdEntriesRemaining is the IFD entries left to read,
 * MAX_IFD_ENTRY_READS_PER_BUFFER_ENTRY times the byteLength / 12 entries the
 * buffer can hold; decompressedAllowanceRemaining is what decompressed Exif
 * can still add to remaining, MAX_DECOMPRESSED_VALUE_ALLOWANCE per budget;
 * iptcDatasetsRemaining is the IPTC dataset units left, MIN_IPTC_DATASET_UNITS
 * plus one per BYTES_PER_IPTC_DATASET bytes of the buffer, of which a dataset
 * draws one per started BYTES_PER_IPTC_DATASET bytes; decompressedIptcAllowanceRemaining
 * is what decompressed IPTC can still add to iptcDatasetsRemaining,
 * MAX_DECOMPRESSED_IPTC_ALLOWANCE per budget.
 */
export function getValueBudget(dataView) {
    return {
        remaining: dataView.byteLength * MAX_VALUE_SIZE_PER_BUFFER_SIZE,
        ifdEntriesRemaining: Math.floor(dataView.byteLength / IFD_ENTRY_LENGTH) * MAX_IFD_ENTRY_READS_PER_BUFFER_ENTRY,
        decompressedAllowanceRemaining: MAX_DECOMPRESSED_VALUE_ALLOWANCE,
        iptcDatasetsRemaining: MIN_IPTC_DATASET_UNITS + Math.floor(dataView.byteLength / BYTES_PER_IPTC_DATASET),
        decompressedIptcAllowanceRemaining: MAX_DECOMPRESSED_IPTC_ALLOWANCE
    };
}

/**
 * Adds the allowance of an Exif block decompressed from the file to the
 * budget: MAX_VALUE_SIZE_PER_BUFFER_SIZE times its decompressed size, up to
 * what is left of the budget's decompressedAllowanceRemaining, which it draws
 * from. Leaves the IFD entry count and the IPTC dataset count as they are.
 * Does nothing without a budget.
 *
 * @param {{remaining: number, decompressedAllowanceRemaining: number}} [valueBudget]
 * @param {number} decompressedByteLength - The size of the decompressed Exif.
 */
export function addDecompressedValueAllowance(valueBudget, decompressedByteLength) {
    if (valueBudget === undefined) {
        return;
    }
    const allowance = Math.min(
        decompressedByteLength * MAX_VALUE_SIZE_PER_BUFFER_SIZE,
        valueBudget.decompressedAllowanceRemaining
    );
    valueBudget.remaining += allowance;
    valueBudget.decompressedAllowanceRemaining -= allowance;
}

/**
 * Adds the allowance of an IPTC block decompressed from the file to the
 * budget's iptcDatasetsRemaining: one unit per IPTC_DATASET_HEADER_SIZE
 * decompressed bytes, enough for every dataset the block holds, up to what is
 * left of the budget's decompressedIptcAllowanceRemaining, which it draws from.
 * Leaves the other fields as they are. Does nothing without a budget.
 *
 * @param {{iptcDatasetsRemaining: number, decompressedIptcAllowanceRemaining: number}} [valueBudget]
 * @param {number} decompressedByteLength - The size of the decompressed IPTC.
 */
export function addDecompressedIptcAllowance(valueBudget, decompressedByteLength) {
    if (valueBudget === undefined) {
        return;
    }
    const allowance = Math.min(
        Math.floor(decompressedByteLength / IPTC_DATASET_HEADER_SIZE),
        valueBudget.decompressedIptcAllowanceRemaining
    );
    valueBudget.iptcDatasetsRemaining += allowance;
    valueBudget.decompressedIptcAllowanceRemaining -= allowance;
}

function getNumberOfFields(dataView, offset, byteOrder) {
    if (offset + Types.getTypeSize('SHORT') <= dataView.byteLength) {
        return Types.getShortAt(dataView, offset, byteOrder);
    }
    return 0;
}

function readTag(
    dataView,
    ifdType,
    offsetOrigin,
    offset,
    byteOrder,
    includeUnknown = false,
    tagFilter = NOOP_TAG_FILTER,
    groupKey = 'exif',
    valueBudget,
    tagNames
) {
    const TAG_CODE_IPTC_NAA = 0x83bb;
    const TAG_TYPE_OFFSET = Types.getTypeSize('SHORT');
    const TAG_COUNT_OFFSET = TAG_TYPE_OFFSET + Types.getTypeSize('SHORT');
    const TAG_VALUE_OFFSET = TAG_COUNT_OFFSET + Types.getTypeSize('LONG');

    const tagCode = Types.getShortAt(dataView, offset, byteOrder);
    const tagType = Types.getShortAt(dataView, offset + TAG_TYPE_OFFSET, byteOrder);
    const tagCount = Types.getLongAt(dataView, offset + TAG_COUNT_OFFSET, byteOrder);
    let tagValue;
    let tagValueOffset;
    let stringBudget;
    let isFaultyValue = false;

    if (Types.typeSizes[tagType] === undefined || (!includeUnknown && tagNames[ifdType][tagCode] === undefined)) {
        return undefined;
    }

    const tagName = getTagName(ifdType, tagCode, tagNames);
    if (!tagFilter.shouldParseTag(groupKey, tagName, tagCode)) {
        return undefined;
    }

    if (tagValueFitsInOffsetSlot(tagType, tagCount)) {
        tagValueOffset = offset + TAG_VALUE_OFFSET - offsetOrigin;
        tagValue = getTagValue(dataView, offsetOrigin + tagValueOffset, tagType, tagCount, byteOrder);
    } else {
        tagValueOffset = Types.getLongAt(dataView, offset + TAG_VALUE_OFFSET, byteOrder);
        if (tagValueFitsInDataView(dataView, offsetOrigin, tagValueOffset, tagType, tagCount)) {
            const forceByteType = tagCode === TAG_CODE_IPTC_NAA;
            const boundedTagCount = getBoundedTagCount(valueBudget.remaining, tagType, tagCount);
            valueBudget.remaining -= boundedTagCount * Types.typeSizes[tagType];
            stringBudget = valueBudget;
            tagValue = getTagValue(dataView, offsetOrigin + tagValueOffset, tagType, boundedTagCount, byteOrder, forceByteType);
        } else {
            tagValue = FAULTY_VALUE;
            isFaultyValue = true;
        }
    }

    if (isStringType(tagType)) {
        tagValue = getAsciiTagValue(tagValue, stringBudget);
    }

    return {
        id: tagCode,
        name: tagName,
        value: tagValue,
        description: isFaultyValue ? getFaultyValueDescription(tagNames[ifdType][tagCode], tagType, byteOrder) : getTagDescription(tagNames[ifdType][tagCode], tagType, tagValue, byteOrder),
        tagType,
        __offset: tagValueOffset
    };
}

function getTagName(ifdType, tagCode, tagNames) {
    if (tagNames[ifdType][tagCode] !== undefined) {
        if (typeof tagNames[ifdType][tagCode] === 'string') {
            return tagNames[ifdType][tagCode];
        }
        if (tagNames[ifdType][tagCode].name) {
            return tagNames[ifdType][tagCode].name;
        }
    }

    return `undefined-${tagCode}`;
}

function tagValueFitsInOffsetSlot(tagType, tagCount) {
    return Types.typeSizes[tagType] * tagCount <= Types.getTypeSize('LONG');
}

function getTagValue(dataView, offset, type, count, byteOrder, forceByteType = false) {
    const value = [];

    if (forceByteType) {
        count = count * Types.typeSizes[type];
        type = Types.tagTypes['BYTE'];
    }
    if (isStringType(type)) {
        return getAsciiBytes(dataView, offset, count);
    }
    for (let valueIndex = 0; valueIndex < count; valueIndex++) {
        value.push(getTagValueAt[type](dataView, offset, byteOrder));
        offset += Types.typeSizes[type];
    }

    if (value.length === 1) {
        return value[0];
    }

    return value;
}

function getAsciiBytes(dataView, offset, count) {
    const bytes = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
        bytes[i] = Types.getAsciiAt(dataView, offset + i);
    }
    return bytes;
}

function tagValueFitsInDataView(dataView, offsetOrigin, tagValueOffset, tagType, tagCount) {
    return offsetOrigin + tagValueOffset + Types.typeSizes[tagType] * tagCount <= dataView.byteLength;
}

// Draws each out-of-slot value from the shared budget, so a crafted file
// cannot have thousands of tags decode the same bytes over and over. Real
// files stay below it.
function getBoundedTagCount(remainingBudget, tagType, tagCount) {
    const boundedCount = Math.min(tagCount, Math.floor(remainingBudget / Types.typeSizes[tagType]));
    if (boundedCount === 1 && tagCount > 1) {
        // Most types unwrap a single element into a bare value, which would
        // make a truncated value look like a genuine one-element one. Return
        // the empty value a zero count already produces instead.
        return 0;
    }
    return boundedCount;
}

function isStringType(type) {
    return type === Types.tagTypes['ASCII'] || type === Types.tagTypes['UTF8'];
}

function getAsciiTagValue(tagValue, stringBudget) {
    if (tagValue instanceof Uint8Array) {
        return getNullSeparatedStrings(tagValue, stringBudget);
    }
    if (typeof tagValue === 'string') {
        return [tagValue];
    }
    // An IPTC-NAA value read as bytes: its numbers have always been joined
    // into one string of decimal digits.
    return tagValue.length > 0 ? [decodeUtf8ByteString(tagValue.join(''))] : [];
}

// Empty strings are left as holes in the array, so each string keeps the
// index given by the number of NULs before it. With a string budget, each
// string after the first draws from it, and the value stops when it runs out.
function getNullSeparatedStrings(bytes, stringBudget) {
    const strings = [];
    const charCodes = [];
    let hasString = false;
    let stringIndex = 0;
    let stringStart = 0;

    for (let i = 0; i <= bytes.length; i++) {
        if (i === bytes.length || bytes[i] === 0) {
            if (i > stringStart) {
                if (hasString && !drawExtraString(stringBudget)) {
                    break;
                }
                strings[stringIndex] = decodeUtf8ByteString(getByteString(bytes, stringStart, i, charCodes));
                hasString = true;
            }
            stringIndex++;
            stringStart = i + 1;
        }
    }

    return strings;
}

function drawExtraString(stringBudget) {
    if (stringBudget === undefined) {
        return true;
    }
    if (stringBudget.remaining < BUDGET_BYTES_PER_EXTRA_ASCII_STRING) {
        return false;
    }
    stringBudget.remaining -= BUDGET_BYTES_PER_EXTRA_ASCII_STRING;
    return true;
}

// A description that is a number, as that of a decimal GPS coordinate, stays
// one (NaN). Every other description is text.
function getFaultyValueDescription(tagEntry, tagType, byteOrder) {
    const description = getTagDescription(tagEntry, tagType, FAULTY_VALUE, byteOrder);
    return typeof description === 'number' ? description : FAULTY_VALUE;
}

// A tag the dictionary leaves out, and a value its description function
// returns undefined for, is described as one it lists by name only.
function getTagDescription(tagEntry, tagType, tagValue, byteOrder) {
    let description;
    if ((tagEntry !== undefined) && (tagEntry['description'] !== undefined)) {
        try {
            description = tagEntry['description'](tagValue, byteOrder, tagType);
        } catch (error) {
            description = getDescriptionFromTagValue(tagValue);
        }
    }
    if (description !== undefined) {
        return description;
    }
    if ((tagType === Types.tagTypes['RATIONAL']) || (tagType === Types.tagTypes['SRATIONAL'])) {
        return getQuotientsDescription(getComputedTagValue(tagType, tagValue));
    }
    return getDescriptionFromTagValue(tagValue);
}

function getDescriptionFromTagValue(tagValue) {
    if (tagValue instanceof Array) {
        return tagValue.join(', ');
    }
    return String(tagValue);
}

// A zero denominator computes to null.
function getQuotientsDescription(quotients) {
    return [].concat(quotients).map((quotient) => (quotient === null ? 'n/d' : quotient)).join(', ');
}

function getComputedTagValue(tagType, value) {
    if (isStringType(tagType)) {
        if (Array.isArray(value) && value.length === 1) {
            return value[0];
        }

        return value;
    }

    if (tagType === Types.tagTypes['RATIONAL'] || tagType === Types.tagTypes['SRATIONAL']) {
        if (isSingleRationalValue(value)) {
            return getComputedRationalValue(value);
        }

        if (Array.isArray(value)) {
            return value.map((rational) => getComputedRationalValue(rational));
        }

        return value;
    }

    return value;
}

function isSingleRationalValue(value) {
    if (!Array.isArray(value) || value.length !== 2) {
        return false;
    }

    return typeof value[0] === 'number' && typeof value[1] === 'number';
}

function getComputedRationalValue(rational) {
    if (!Array.isArray(rational) || rational.length !== 2) {
        return rational;
    }

    const numerator = rational[0];
    const denominator = rational[1];
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) {
        return rational;
    }

    if (denominator === 0) {
        return null;
    }

    return numerator / denominator;
}
