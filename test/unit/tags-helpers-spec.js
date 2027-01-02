/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// The private helpers (readTag, getTagValue, getAsciiTagValue and the byte
// string helpers it calls) are exercised through the exported readIfd by
// feeding it crafted IFD bytes (field count + 12-byte fields + offset to next
// IFD). TagNames is injected by swapping properties on the shared
// default-export object.

import {expect} from 'chai';
import {getByteStringFromNumber, getDataView, swapProperties} from './test-utils.js';
import TagNames from '../../src/tag-names.js';
import {readIfd as readIfdWithTagNames, get0thIfdOffset, getValueBudget, addDecompressedValueAllowance, addDecompressedIptcAllowance, BUDGET_BYTES_PER_EXTRA_ASCII_STRING} from '../../src/tags-helpers.js';
import ByteOrder from '../../src/byte-order.js';
import {IFD_TYPE_GPS} from '../../src/ifd-types.js';
import {createTagFilter} from '../../src/tag-filter.js';

// readIfd takes the tag dictionaries after the value budget. The tests below
// call it positionally with the arguments they care about, so this forwards
// the real TagNames and lets every omitted argument fall back to its default.
function readIfd(dataView, ifdType, offsetOrigin, offset, byteOrder, includeUnknown, computed, tagFilter, groupKey, valueBudget, valueOffsets = undefined) {
    return readIfdWithTagNames(
        dataView,
        ifdType,
        offsetOrigin,
        offset,
        byteOrder,
        includeUnknown,
        computed,
        tagFilter,
        groupKey,
        valueBudget,
        TagNames,
        undefined,
        valueOffsets
    );
}

describe('tags-helpers', () => {
    let restoreTagNames;
    let restoreFromCharCode;

    afterEach(() => {
        if (restoreTagNames) {
            restoreTagNames();
            restoreTagNames = undefined;
        }
        if (restoreFromCharCode) {
            restoreFromCharCode();
            restoreFromCharCode = undefined;
        }
    });

    it('should correctly read offset of 0th IFD for little endian data', () => {
        const dataView = getDataView('\x49\x49\x00\x2a\x08\x00\x00\x00');
        const byteOrder = ByteOrder.getByteOrder(dataView, 0);
        expect(get0thIfdOffset(dataView, 0, byteOrder)).to.equal(8);
    });

    it('should correctly read offset of 0th IFD for big endian data', () => {
        const dataView = getDataView('\x4d\x4d\x00\x2a\x00\x00\x00\x08');
        const byteOrder = ByteOrder.getByteOrder(dataView, 0);
        expect(get0thIfdOffset(dataView, 0, byteOrder)).to.equal(8);
    });

    it('should return undefined when TIFF data is truncated before IFD offset', () => {
        // Only byte order bytes (MM), no TIFF ID or IFD offset - simulates truncated EXIF
        const dataView = getDataView('\x4d\x4d');
        const byteOrder = ByteOrder.getByteOrder(dataView, 0);
        expect(get0thIfdOffset(dataView, 0, byteOrder)).to.be.undefined;
    });

    it('should be able to get 0th IFD offset', () => {
        const dataView = getDataView('\x00\x00\x00\x00\x00\x2a\x47\x11\x48\x12');
        const tiffHeaderOffset = 2;
        expect(get0thIfdOffset(dataView, tiffHeaderOffset, ByteOrder.BIG_ENDIAN)).to.equal(tiffHeaderOffset + 0x47114812);
    });

    it('should return undefined when the 0th IFD offset is 0', () => {
        const dataView = getDataView('\x4d\x4d\x00\x2a\x00\x00\x00\x00');
        expect(get0thIfdOffset(dataView, 0, ByteOrder.BIG_ENDIAN)).to.be.undefined;
    });

    it('should return undefined when the 0th IFD offset points to the last byte of the TIFF header', () => {
        const dataView = getDataView('\x49\x49\x2a\x00\x07\x00\x00\x00');
        expect(get0thIfdOffset(dataView, 0, ByteOrder.LITTLE_ENDIAN)).to.be.undefined;
    });

    it('should bound the 0th IFD offset relative to the TIFF header, not the buffer', () => {
        const dataView = getDataView('\x00'.repeat(8) + '\x4d\x4d\x00\x2a\x00\x00\x00\x00');
        expect(get0thIfdOffset(dataView, 8, ByteOrder.BIG_ENDIAN)).to.be.undefined;
    });

    it('should split null separated ASCII strings', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + offsetted ASCII field + offset to next IFD + value "ab\0cd\0" at offset 0x12.
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x02\x00\x00\x00\x06\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + 'ab\x00cd\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['ab', 'cd']);
    });

    it('should be able to get ASCII tag value of length 1', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // A single-character ASCII value stays an array instead of being unwrapped.
        const dataView = getDataView('\x01\x00' + '\x11\x47\x02\x00\x01\x00\x00\x00\x41\x00\x00\x00' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.LITTLE_ENDIAN);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['A']);
    });

    it('should be able to get little endian tag value', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyExifTag'}});
        // Field count + LONG field + offset to next IFD, all little endian.
        const dataView = getDataView('\x01\x00' + '\x11\x47\x04\x00\x01\x00\x00\x00\x42\x00\x00\x00' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.LITTLE_ENDIAN);
        expect(tags['MyExifTag'].value).to.equal(0x42);
    });

    it('should be able to get big endian tag value', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyExifTag'}});
        // Field count + LONG field + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x04\x00\x00\x00\x01\x00\x00\x00\x42' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyExifTag'].value).to.equal(0x42);
    });

    it('should be able to read a one-field IFD', () => {
        // Field count + field + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyExifTag'}});
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyExifTag'].id).to.equal(0x4711);
        expect(tags['MyExifTag'].description).to.equal('66');
        expect(tags['MyExifTag'].__offset).to.be.undefined;
    });

    it('should name tags from the tag dictionaries it is given', () => {
        // Field count + two fields + offset to next IFD.
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00'
            + '\x47\x12\x00\x01\x00\x00\x00\x01\x43\x00\x00\x00'
            + '\x00\x00\x00\x00'
        );
        const tagNames = {
            '0th': {
                0x4711: 'MyTag',
                0x4712: {name: 'MyDescribedTag', description: (value) => `Described ${value}`}
            },
            '1st': {}
        };

        const tags = readIfdWithTagNames(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, undefined, undefined, tagNames);

        expect(tags['MyTag'].value).to.equal(0x42);
        expect(tags['MyDescribedTag'].value).to.equal(0x43);
        expect(tags['MyDescribedTag'].description).to.equal('Described 67');
    });

    it('should be able to read a one-field IFD and pass on the offset for MakerNote', () => {
        // Field count + field + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x92\x7c\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {0x927c: 'MakerNote'}});
        const valueOffsets = {};
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, undefined, undefined, undefined, undefined, undefined, valueOffsets);
        expect(valueOffsets.MakerNote).to.equal(0xa);
        expect(tags['MakerNote']).to.not.have.property('__offset');
    });

    it('should not record the MakerNote offset without a value offsets object', () => {
        const dataView = getDataView('\x00\x01' + '\x92\x7c\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {0x927c: 'MakerNote'}});
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MakerNote']).to.deep.equal({id: 0x927c, value: 0x42, description: '66'});
    });

    it('should pass on an in-slot MakerNote offset relative to the offset origin', () => {
        // Origin padding + field count + field + offset to next IFD.
        const dataView = getDataView('\x00\x00\x00\x00' + '\x00\x01' + '\x92\x7c\x00\x07\x00\x00\x00\x02\x42\x43\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {0x927c: 'MakerNote'}});
        const valueOffsets = {};
        const tags = readIfd(dataView, '0th', 4, 4, ByteOrder.BIG_ENDIAN, undefined, undefined, undefined, undefined, undefined, valueOffsets);
        expect(valueOffsets.MakerNote).to.equal(0xa);
        expect(tags['MakerNote'].value).to.deep.equal([0x42, 0x43]);
    });

    it('should pass on an out-of-slot MakerNote offset relative to the offset origin', () => {
        // Origin padding + field count + field + offset to next IFD + value.
        const dataView = getDataView('\x00\x00\x00\x00' + '\x00\x01' + '\x92\x7c\x00\x07\x00\x00\x00\x06\x00\x00\x00\x12' + '\x00\x00\x00\x00' + 'ABCDEF');
        restoreTagNames = swapProperties(TagNames, {'0th': {0x927c: 'MakerNote'}});
        const valueOffsets = {};
        const tags = readIfd(dataView, '0th', 4, 4, ByteOrder.BIG_ENDIAN, undefined, undefined, undefined, undefined, undefined, valueOffsets);
        expect(valueOffsets.MakerNote).to.equal(0x12);
        expect(tags['MakerNote'].value).to.deep.equal([65, 66, 67, 68, 69, 70]);
    });

    it('should pass on an in-slot Pentax LevelInfo offset relative to the offset origin', () => {
        // Origin padding + field count + field + offset to next IFD.
        const dataView = getDataView('\x00\x00\x00\x00' + '\x00\x01' + '\x02\x2b\x00\x07\x00\x00\x00\x04\x00\x03\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {pentax: {0x022b: 'LevelInfo'}});
        const tags = readIfd(dataView, 'pentax', 4, 4, ByteOrder.BIG_ENDIAN);
        expect(tags['LevelInfo'].__offset).to.equal(0xa);
        expect(tags['LevelInfo'].value).to.deep.equal([0, 3, 0, 0]);
    });

    it('should be able to read a multi-field IFD', () => {
        // Field count + 1st field + 2nd field + offset to next IFD.
        const dataView = getDataView('\x00\x02' + '\x47\x11\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00' + '\x47\x12\x00\x01\x00\x00\x00\x01\x43\x00\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: 'MyExifTag0',
                0x4712: 'MyExifTag1'
            }
        });
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyExifTag0'].description).to.equal('66');
        expect(tags['MyExifTag1'].description).to.equal('67');
    });

    it('should be able to read an undefined IFD', () => {
        // Field count + field + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {}});
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, true);
        expect(tags['undefined-18193'].id).to.equal(0x4711);
        expect(tags['undefined-18193'].description).to.equal('66');
        expect(tags['undefined-18193'].value).to.equal(0x42);
    });

    it('should describe an unknown tag with several values as its values separated by commas', () => {
        // Field count + field with two SHORTs + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x03\x00\x00\x00\x02\x00\x42\x00\x43' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {}});
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, true);
        expect(tags['undefined-18193'].value).to.deep.equal([0x42, 0x43]);
        expect(tags['undefined-18193'].description).to.equal('66, 67');
    });

    it('should describe an unknown RATIONAL tag by its quotients separated by commas', () => {
        // Field count + offsetted RATIONAL field + offset to next IFD + values 9/2 and 0/0 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x02\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x09\x00\x00\x00\x02' + '\x00\x00\x00\x00\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {}});
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, true);
        expect(tags['undefined-18193'].description).to.equal('4.5, n/d');
    });

    it('should ignore undefined IFDs', () => {
        // Field count + field + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00' + '\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {}});
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false);
        expect(tags).to.deep.equal({});
    });

    it('should be able to read short ASCII tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + in-slot ASCII field "ABC\0" + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x02\x00\x00\x00\x04\x41\x42\x43\x00' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].description).to.equal('ABC');
    });

    it('should be able to read long ASCII tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + offsetted ASCII field + offset to next IFD + value "ABCDE\0" at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x02\x00\x00\x00\x06\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x41\x42\x43\x44\x45\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].description).to.equal('ABCDE');
    });

    it('should be able to read encoded ASCII tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + in-slot ASCII field with UTF-8 encoded bytes + offset to next IFD.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x02\x00\x00\x00\x04\x41\xc3\xba\x43' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].description).to.equal('AúC');
    });

    it('should decode each string of a multi-string ASCII tag on its own', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + offsetted ASCII field + offset to next IFD + two NUL-terminated strings
        // at offset 0x12, the first UTF-8 encoded and the second single-byte encoded.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x02\x00\x00\x00\x0a\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x41\xc3\xba\x43\x00' + '\x63\x61\x66\xe9\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['AúC', 'caf\xe9']);
        expect(tags['MyAsciiTag'].description).to.equal('AúC, caf\xe9');
    });

    it('should convert a long ASCII value to a string in a few large chunks', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + offsetted ASCII field + offset to next IFD + N 'a's and a NUL at offset 0x12.
        const length = 100000;
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x02' + getByteStringFromNumber(length + 1, 4) + '\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + 'a'.repeat(length) + '\x00'
        );
        const originalFromCharCode = String.fromCharCode;
        let fromCharCodeCalls = 0;
        restoreFromCharCode = swapProperties(String, {
            fromCharCode(...charCodes) {
                fromCharCodeCalls++;
                return originalFromCharCode.apply(String, charCodes);
            }
        });

        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        restoreFromCharCode();
        restoreFromCharCode = undefined;

        expect(fromCharCodeCalls).to.be.at.most(Math.ceil(length / 8192) + 2);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['a'.repeat(length)]);
    });

    it('should leave holes for empty strings in a multi-string ASCII tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + offsetted ASCII field + offset to next IFD + "\0ab\0\0cd\0\0" at offset 0x12.
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x02\x00\x00\x00\x09\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + '\x00ab\x00\x00cd\x00\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        const value = tags['MyAsciiTag'].value;
        expect(Object.keys(value)).to.deep.equal(['1', '3']);
        expect(value).to.have.lengthOf(4);
        expect(value[1]).to.equal('ab');
        expect(value[3]).to.equal('cd');
        expect(tags['MyAsciiTag'].description).to.equal(', ab, , cd');
    });

    it('should not carry characters of a longer string over to a shorter one', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // Field count + offsetted ASCII field + offset to next IFD + "abcde\0xy\0" at offset 0x12.
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x02\x00\x00\x00\x09\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + 'abcde\x00xy\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['abcde', 'xy']);
    });

    it('should decode a UTF-8 sequence that straddles a conversion chunk boundary', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        // The two bytes of "ú" are at indices 8191 and 8192 of the value.
        const string = 'a'.repeat(8191) + '\xc3\xba' + 'aaa';
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x02' + getByteStringFromNumber(string.length + 1, 4) + '\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + string + '\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['a'.repeat(8191) + 'ú' + 'aaa']);
    });

    it('should read an ASCII value from a data view that starts inside its buffer', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        const junk = 'XYZW';
        const ifd = '\x00\x01'
            + '\x47\x11\x00\x02\x00\x00\x00\x06\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + 'ABCDE\x00';
        const buffer = getDataView(junk + ifd + 'junk').buffer;
        const dataView = new DataView(buffer, junk.length, ifd.length);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['ABCDE']);
    });

    it('should join the byte values of an ASCII typed IPTC-NAA tag into one string', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x83bb: 'IPTC-NAA'}});
        // Field count + offsetted ASCII typed IPTC-NAA field + offset to next IFD + "AB\0CD" at offset 0x12.
        const dataView = getDataView(
            '\x00\x01'
            + '\x83\xbb\x00\x02\x00\x00\x00\x05\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + 'AB\x00CD'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['IPTC-NAA'].value).to.deep.equal(['656606768']);
    });

    it('should give an ASCII typed IPTC-NAA tag an empty value when the budget is exhausted', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x83bb: 'IPTC-NAA'}});
        const dataView = getDataView(
            '\x00\x01'
            + '\x83\xbb\x00\x02\x00\x00\x00\x05\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + 'AB\x00CD'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: 0, ifdEntriesRemaining: 1000});
        expect(tags['IPTC-NAA'].value).to.deep.equal([]);
    });

    it('should be able to read RATIONAL tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyRationalTag'}});
        // Field count + offsetted RATIONAL field + offset to next IFD + value 9/2 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x01\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x09\x00\x00\x00\x02');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyRationalTag'].description).to.equal('4.5');
    });

    it('should describe a RATIONAL tag by its quotient when its dictionary entry has a name but no description function', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: {name: 'MyRationalTag'}}});
        // Field count + offsetted RATIONAL field + offset to next IFD + value 9/2 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x01\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x09\x00\x00\x00\x02');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyRationalTag'].description).to.equal('4.5');
    });

    it('should describe a RATIONAL tag with several values as its quotients separated by commas', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyRationalTag'}});
        // Field count + offsetted RATIONAL field + offset to next IFD + values 9/2 and 1/4 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x02\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x09\x00\x00\x00\x02' + '\x00\x00\x00\x01\x00\x00\x00\x04');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyRationalTag'].description).to.equal('4.5, 0.25');
    });

    it('should describe an SRATIONAL tag with several values as its quotients separated by commas', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MySrationalTag'}});
        // Field count + offsetted SRATIONAL field + offset to next IFD + values -9/2 and 1/4 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x0a\x00\x00\x00\x02\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\xff\xff\xff\xf7\x00\x00\x00\x02' + '\x00\x00\x00\x01\x00\x00\x00\x04');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MySrationalTag'].description).to.equal('-4.5, 0.25');
    });

    it('should describe a RATIONAL tag with a zero denominator as n/d', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyRationalTag'}});
        // Field count + offsetted RATIONAL field + offset to next IFD + value 0/0 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x01\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x00\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyRationalTag'].description).to.equal('n/d');
    });

    it('should describe a RATIONAL tag whose value runs past the data as the faulty value', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyRationalTag'}});
        // Field count + RATIONAL field whose offset 0x12 has only four bytes after it.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x01\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x09');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyRationalTag'].description).to.equal('<faulty value>');
    });

    it('should compute a RATIONAL tag whose value runs past the data as the faulty value', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyRationalTag'}});
        // Field count + RATIONAL field whose offset 0x12 has only four bytes after it.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x01\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x09');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, true);
        expect(tags['MyRationalTag'].computed).to.equal('<faulty value>');
    });

    it('should be able to read SRATIONAL tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MySrationalTag'}});
        // Field count + offsetted SRATIONAL field + offset to next IFD + value -9/2 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x0a\x00\x00\x00\x01\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\xff\xff\xff\xf7\x00\x00\x00\x02');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MySrationalTag'].description).to.equal('-4.5');
    });

    it('should read an in-slot UTF-8 tag the same as an ASCII tag with the same bytes', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyUtf8Tag', 0x4712: 'MyAsciiTag'}});
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x81\x00\x00\x00\x03AB\x00\x00'
            + '\x47\x12\x00\x02\x00\x00\x00\x03AB\x00\x00'
            + '\x00\x00\x00\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyUtf8Tag'].value).to.deep.equal(['AB']);
        expect(tags['MyUtf8Tag'].description).to.equal('AB');
        expect(tags['MyUtf8Tag'].value).to.deep.equal(tags['MyAsciiTag'].value);
    });

    it('should decode an out-of-slot UTF-8 tag with non-ASCII characters', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyUtf8Tag'}});
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x81\x00\x00\x00\x07\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + 'h\xc3\xa5llo\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyUtf8Tag'].value).to.deep.equal(['h\u00e5llo']);
    });

    it('should read a multi-string UTF-8 tag the same as an ASCII tag and charge its extra strings', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyUtf8Tag', 0x4712: 'MyAsciiTag'}});
        const stringBytes = 'ab\x00\x00cd\x00';
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x81\x00\x00\x00\x07\x00\x00\x00\x1e'
            + '\x47\x12\x00\x02\x00\x00\x00\x07\x00\x00\x00\x1e'
            + '\x00\x00\x00\x00'
            + stringBytes
        );
        const budget = {remaining: 100, ifdEntriesRemaining: 1000};
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
        expect(tags['MyUtf8Tag'].value).to.have.lengthOf(3);
        expect(tags['MyUtf8Tag'].value[0]).to.equal('ab');
        expect(tags['MyUtf8Tag'].value[2]).to.equal('cd');
        expect(tags['MyUtf8Tag'].value).to.deep.equal(tags['MyAsciiTag'].value);
        expect(budget.remaining).to.equal(100 - 2 * (stringBytes.length + BUDGET_BYTES_PER_EXTRA_ASCII_STRING));
    });

    it('should add a computed value for a UTF-8 tag when enabled', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyUtf8Tag'}});
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x81\x00\x00\x00\x04ABC\x00'
            + '\x00\x00\x00\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, true);
        expect(tags['MyUtf8Tag'].computed).to.equal('ABC');
    });

    it('should be able to read an SBYTE tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MySbyteTag'}});
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x06\x00\x00\x00\x02\xff\x80\x00\x00' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MySbyteTag'].value).to.deep.equal([-1, -128]);
        expect(tags['MySbyteTag'].description).to.equal('-1, -128');
    });

    it('should be able to read a big endian SSHORT tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MySshortTag'}});
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x08\x00\x00\x00\x01\xff\xfe\x00\x00' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MySshortTag'].value).to.equal(-2);
    });

    it('should be able to read a FLOAT tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyFloatTag'}});
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x0b\x00\x00\x00\x01\xbe\x80\x00\x00' + '\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyFloatTag'].value).to.equal(-0.25);
        expect(tags['MyFloatTag'].description).to.equal('-0.25');
    });

    it('should be able to read a multi-element DOUBLE tag eight bytes per element', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyDoubleTag'}});
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x0c\x00\x00\x00\x02\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + '\x3f\xf8\x00\x00\x00\x00\x00\x00'
            + '\xbf\xd0\x00\x00\x00\x00\x00\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyDoubleTag'].value).to.deep.equal([1.5, -0.25]);
        expect(tags['MyDoubleTag'].description).to.equal('1.5, -0.25');
    });

    it('should charge a DOUBLE tag eight budget bytes per element', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyDoubleTag'}});
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x0c\x00\x00\x00\x02\x00\x00\x00\x12'
            + '\x00\x00\x00\x00'
            + '\x3f\xf8\x00\x00\x00\x00\x00\x00'
            + '\xbf\xd0\x00\x00\x00\x00\x00\x00'
        );
        const budget = {remaining: 16, ifdEntriesRemaining: 1000};
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
        expect(tags['MyDoubleTag'].value).to.deep.equal([1.5, -0.25]);
        expect(budget.remaining).to.equal(0);
    });

    it('should give a DOUBLE tag whose value runs past the data a faulty value', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyDoubleTag'}});
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x0c\x00\x00\x00\x01\x00\x00\x00\x13'
            + '\x00\x00\x00\x00'
            + '\xbf\xd0\x00\x00\x00\x00\x00\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyDoubleTag'].value).to.equal('<faulty value>');
    });

    it('should be able to handle tag with faulty type', () => {
        // Type 0x0e has no known size so the tag is dropped even when unknown tags are included.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x0e\x00\x00\x00\x01\x00\x00\x00\x00');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, true);
        expect(tags).to.deep.equal({});
    });

    it('should be able to handle an IFD with a faulty type tag', () => {
        // Field count + field of the unknown type 0x0e.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x0e\x00\x00\x00\x01\x00\x00\x00\x00');
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyExifTag'}});
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyExifTag']).to.be.undefined;
    });

    it('should be able to read offsetted tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        const dataView = getDataView(
            '\x00\x00\x00\x00' + '\x00\x00' // Padding to test offset.
            + '\x00\x01' // Number of fields.
            + '\x47\x11\x00\x02\x00\x00\x00\x06\x00\x00\x00\x14'
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + '\x41\x42\x43\x44\x45\x00' // Value.
        );
        expect(readIfd(dataView, '0th', 4, 6, ByteOrder.BIG_ENDIAN)).to.deep.equal({
            MyAsciiTag: {
                id: 0x4711,
                value: ['ABCDE'],
                description: 'ABCDE'
            }
        });
    });

    it('should pass on the offset for the MakerNote tag', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x927c: 'MakerNote'}});
        const dataView = getDataView(
            '\x00\x00\x00\x00' + '\x00\x00' // Padding to test offset.
            + '\x00\x01' // Number of fields.
            + '\x92\x7c\x00\x02\x00\x00\x00\x06\x00\x00\x00\x14'
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + '\x41\x42\x43\x44\x45\x00' // Value.
        );
        const valueOffsets = {};
        expect(readIfd(dataView, '0th', 4, 6, ByteOrder.BIG_ENDIAN, undefined, undefined, undefined, undefined, undefined, valueOffsets)).to.deep.equal({
            MakerNote: {
                id: 0x927c,
                value: ['ABCDE'],
                description: 'ABCDE'
            }
        });
        expect(valueOffsets.MakerNote).to.equal(0x14);
    });

    it('should be able to handle tag with faulty offset (too large)', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        const dataView = getDataView(
            '\x00\x00\x00\x00' + '\x00\x00' // Padding to test offset.
            + '\x00\x01' // Number of fields.
            + '\x47\x11\x00\x02'
            + '\x00\x00\x00\x07' // Too large number of tag items.
            + '\x00\x00\x00\x14' // Offset.
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + '\x41\x42\x43\x44\x45\x00'
        );
        expect(readIfd(dataView, '0th', 4, 6, ByteOrder.BIG_ENDIAN)).to.deep.equal({
            MyAsciiTag: {
                id: 0x4711,
                value: ['<faulty value>'],
                description: '<faulty value>'
            }
        });
    });

    it('should be able to handle when IFD content is missing', () => {
        const dataView = getDataView('\x00\x00\x00\x00');
        expect(readIfd(dataView, '0th', 0, 4, ByteOrder.BIG_ENDIAN)).to.deep.equal({});
    });

    it('should be able to handle when specified number of fields in IFD is wrong', () => {
        const dataView = getDataView(
            '\x00\x00\x00\x00'
            + '\x00\x01' // Number of fields.
        );
        expect(readIfd(dataView, '0th', 0, 4, ByteOrder.BIG_ENDIAN)).to.deep.equal({});
    });

    it('should read a next-IFD offset that ends at the end of the buffer', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {0x4711: 'MyTag0'},
            '1st': {0x4714: 'MyThumbnailTag'}
        });
        // Padding so the 1st IFD starts past the 8-byte TIFF header, then the
        // 1st IFD at 0x08, then the 0th IFD at 0x1a whose next-IFD offset is the
        // last 4 bytes.
        const dataView = getDataView('\x00'.repeat(8) + getInSlotIfd([0x4714]) + getInSlotIfd([0x4711], 0x08));
        expect(dataView.byteLength).to.equal(0x1a + 18);
        const tags = readIfd(dataView, '0th', 0, 0x1a, ByteOrder.BIG_ENDIAN, false);
        expect(tags['MyTag0'].value).to.equal(0);
        expect(tags['Thumbnail']).to.deep.equal({
            MyThumbnailTag: {id: 0x4714, value: 0, description: '0'}
        });
    });

    it('should not read a next-IFD offset cut short by the end of the buffer', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {0x4711: 'MyTag0'},
            '1st': {0x4714: 'MyThumbnailTag'}
        });
        // Same layout as above with the last byte of the next-IFD offset missing.
        const dataView = getDataView(('\x00'.repeat(8) + getInSlotIfd([0x4714]) + getInSlotIfd([0x4711], 0x08)).slice(0, -1));
        const tags = readIfd(dataView, '0th', 0, 0x1a, ByteOrder.BIG_ENDIAN, false);
        expect(tags['MyTag0'].value).to.equal(0);
        expect(tags).to.not.have.property('Thumbnail');
    });

    it('should not read a next-IFD offset after an IFD entry cut short by the end of the buffer', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {0x4711: 'MyTag0'},
            '1st': {0x4714: 'MyThumbnailTag'}
        });
        // Same layout as the exact-fit test, but the 0th IFD claims 2 fields,
        // so its last 4 bytes are the start of a cut-off second entry.
        const dataView = getDataView('\x00'.repeat(8) + getInSlotIfd([0x4714]) + '\x00\x02' + getInSlotIfd([0x4711], 0x08).slice(2));
        const tags = readIfd(dataView, '0th', 0, 0x1a, ByteOrder.BIG_ENDIAN, false);
        expect(tags['MyTag0'].value).to.equal(0);
        expect(tags).to.not.have.property('Thumbnail');
    });

    it('should not follow a next-IFD offset that points into the TIFF header', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {0x4711: 'MyTag0'},
            '1st': {0x4714: 'MyThumbnailTag'}
        });
        // The 1st IFD at 0x07, the last byte of the TIFF header, then the 0th
        // IFD at 0x19.
        const dataView = getDataView('\x00'.repeat(7) + getInSlotIfd([0x4714]) + getInSlotIfd([0x4711], 0x07));
        const tags = readIfd(dataView, '0th', 0, 0x19, ByteOrder.BIG_ENDIAN, false);
        expect(tags['MyTag0'].value).to.equal(0);
        expect(tags).to.not.have.property('Thumbnail');
    });

    it('should bound a next-IFD offset relative to the offset origin', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {0x4711: 'MyTag0'},
            '1st': {0x4714: 'MyThumbnailTag'}
        });
        // Offset origin at 0x08, then the 1st IFD at origin + 0x02, inside the
        // TIFF header, then the 0th IFD at 0x1c.
        const dataView = getDataView('\x00'.repeat(8) + '\x00\x00' + getInSlotIfd([0x4714]) + getInSlotIfd([0x4711], 0x02));
        const tags = readIfd(dataView, '0th', 8, 0x1c, ByteOrder.BIG_ENDIAN, false);
        expect(tags['MyTag0'].value).to.equal(0);
        expect(tags).to.not.have.property('Thumbnail');
    });

    it('should be able to handle description function that throws, e.g. because it receives a faulty tag value', () => {
        const dataView = getDataView(
            '\x00\x00\x4d\x4d' // Byte order
            + '\x00\x00\x00\x08' // IFD offset
            + '\x00\x01' // Field count
            + '\x47\x11\x00\x01\x00\x00\x00\x01\x42\x00\x00\x00' // Field
        );
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: {
                    name: 'MyExifTag',
                    description() {
                        throw new Error();
                    }
                }
            }
        });
        const tags = readIfd(dataView, '0th', 0, get0thIfdOffset(dataView, 0, ByteOrder.BIG_ENDIAN), ByteOrder.BIG_ENDIAN);
        expect(tags).to.deep.equal({
            MyExifTag: {
                id: 0x4711,
                value: 0x42,
                description: '66'
            }
        });
    });

    it('should describe a RATIONAL tag whose description function throws by its value and not its quotient', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: {
                    name: 'MyRationalTag',
                    description() {
                        throw new Error();
                    }
                }
            }
        });
        // Field count + offsetted RATIONAL field + offset to next IFD + value 9/2 at offset 0x12.
        const dataView = getDataView('\x00\x01' + '\x47\x11\x00\x05\x00\x00\x00\x01\x00\x00\x00\x12' + '\x00\x00\x00\x00' + '\x00\x00\x00\x09\x00\x00\x00\x02');
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyRationalTag'].description).to.equal('9, 2');
    });

    describe('the byte order and the type given to a description function', () => {
        for (const byteOrder of [ByteOrder.LITTLE_ENDIAN, ByteOrder.BIG_ENDIAN]) {
            const orderName = byteOrder === ByteOrder.LITTLE_ENDIAN ? 'little endian' : 'big endian';

            it(`should be those of the field, ${orderName}`, () => {
                expect(getDescriptionCalls(byteOrder, 1, 0x42)).to.deep.equal([[0x42, byteOrder, 4]]);
            });

            it(`should be those of the field for a value past the data, ${orderName}`, () => {
                expect(getDescriptionCalls(byteOrder, 8, 0x1000)).to.deep.equal([['<faulty value>', byteOrder, 4]]);
            });

            it(`should describe the same LearningOptOutIn sets the same way, ${orderName}`, () => {
                const sets = [3, 0, 2, 1, 1, 4, 0].map((short) => toBytes(short, 2, byteOrder)).join('');
                const tags = readIfd(getDataView(getIfd(0x9287, 7, sets.length, 18, byteOrder) + sets), 'exif', 0, 0, byteOrder);

                expect(tags.LearningOptOutIn.value).to.deep.equal(Array.from(sets).map((character) => character.charCodeAt(0)));
                expect(tags.LearningOptOutIn.description).to.equal(
                    'All / Individual usage is not specified: Unspecified; '
                    + 'Non-Generative AI/ML Training: Opt-in; '
                    + 'Input to Foundation Model (Trained AI/ML Model) (Purpose of inferring a result): Opt-out'
                );
            });
        }

        it('should not describe the items of a LearningOptOutIn of type SHORT as bytes', () => {
            const items = [0, 1, 0, 0, 0, 1];
            const data = items.map((item) => toBytes(item, 2, ByteOrder.BIG_ENDIAN)).join('');
            const ifd = getIfd(0x9287, 3, items.length, 18, ByteOrder.BIG_ENDIAN);
            const tags = readIfd(getDataView(ifd + data), 'exif', 0, 0, ByteOrder.BIG_ENDIAN);

            expect(tags.LearningOptOutIn.value).to.deep.equal(items);
            expect(tags.LearningOptOutIn.description).to.equal('Invalid');
        });

        function getDescriptionCalls(byteOrder, longCount, slotValue) {
            const calls = [];
            restoreTagNames = swapProperties(TagNames, {
                '0th': {
                    0x4711: {
                        name: 'MyLongTag',
                        description(...args) {
                            calls.push(args);
                            return '';
                        }
                    }
                }
            });
            readIfd(getDataView(getIfd(0x4711, 4, longCount, slotValue, byteOrder)), '0th', 0, 0, byteOrder);
            return calls;
        }

        // An IFD of one field and the offset to the next IFD, 18 bytes.
        function getIfd(tagCode, tagType, tagCount, slotValue, byteOrder) {
            return toBytes(1, 2, byteOrder)
                + toBytes(tagCode, 2, byteOrder) + toBytes(tagType, 2, byteOrder)
                + toBytes(tagCount, 4, byteOrder) + toBytes(slotValue, 4, byteOrder)
                + toBytes(0, 4, byteOrder);
        }

        function toBytes(number, byteCount, byteOrder) {
            const bigEndian = getByteStringFromNumber(number, byteCount);
            return byteOrder === ByteOrder.LITTLE_ENDIAN ? Array.from(bigEndian).reverse().join('') : bigEndian;
        }
    });

    describe('a tag with a description function that returns undefined', () => {
        function readDescriptions(tagType, tagCount, valueBytes) {
            const dataView = getDataView(
                '\x00\x01' // Number of fields.
                + '\x47\x11'
                + getByteStringFromNumber(tagType, 2)
                + getByteStringFromNumber(tagCount, 4)
                + (valueBytes.length > 4 ? '\x00\x00\x00\x12' : valueBytes.padEnd(4, '\x00'))
                + '\x00\x00\x00\x00' // Offset to next IFD.
                + (valueBytes.length > 4 ? valueBytes : '')
            );
            restoreTagNames = swapProperties(TagNames, {
                '0th': {0x4711: {name: 'MyTag', description: () => undefined}},
                '1st': {0x4711: 'MyTag'}
            });
            return ['0th', '1st'].map((ifdType) => readIfd(dataView, ifdType, 0, 0, ByteOrder.BIG_ENDIAN).MyTag.description);
        }

        const cases = [
            {name: 'a SHORT', type: 3, count: 1, bytes: '\x00\x42', description: '66'},
            {name: 'several SHORTs', type: 3, count: 2, bytes: '\x00\x42\x00\x43', description: '66, 67'},
            {name: 'an ASCII text', type: 2, count: 4, bytes: 'R99\x00', description: 'R99'},
            {name: 'a RATIONAL', type: 5, count: 1, bytes: '\x00\x00\x00\x09\x00\x00\x00\x02', description: '4.5'},
            {name: 'a RATIONAL with a zero denominator', type: 5, count: 1, bytes: '\x00\x00\x00\x09\x00\x00\x00\x00', description: 'n/d'},
            {name: 'an SRATIONAL', type: 10, count: 1, bytes: '\xff\xff\xff\xf7\x00\x00\x00\x02', description: '-4.5'},
            {name: 'a value past the data', type: 3, count: 1000, bytes: '\x00\x00\x00\x00\x00', description: '<faulty value>'}
        ];
        for (const {name, type, count, bytes, description} of cases) {
            it(`should describe ${name} like a tag the dictionary lists by name only`, () => {
                expect(readDescriptions(type, count, bytes)).to.deep.equal([description, description]);
            });
        }
    });

    describe('rationals with a zero denominator', () => {
        const ZERO_DENOMINATOR = '\x00\x00\x00\x00';

        function readDescription(ifdType, id, tagType, items) {
            const dataView = getDataView(
                '\x00\x01' // Number of fields.
                + getByteStringFromNumber(id, 2)
                + getByteStringFromNumber(tagType, 2)
                + getByteStringFromNumber(items.length, 4)
                + '\x00\x00\x00\x12' // Offset to the value.
                + '\x00\x00\x00\x00' // Offset to next IFD.
                + items.join('')
            );
            const [tag] = Object.values(readIfd(dataView, ifdType, 0, 0, ByteOrder.BIG_ENDIAN));
            return tag.description;
        }

        const tags = {
            '0th': {XResolution: 0x011a, YResolution: 0x011b, XPosition: 0x011e, YPosition: 0x011f},
            'exif': {
                ExposureTime: 0x829a, FNumber: 0x829d, ShutterSpeedValue: 0x9201, ApertureValue: 0x9202,
                MaxApertureValue: 0x9205, FocalLength: 0x920a, AmbientTemperature: 0x9400, Humidity: 0x9401,
                Pressure: 0x9402, WaterDepth: 0x9403, Acceleration: 0x9404, CameraElevationAngle: 0x9405
            },
            'gps': {GPSAltitude: 0x0006}
        };
        for (const [ifdType, ids] of Object.entries(tags)) {
            for (const [name, id] of Object.entries(ids)) {
                it(`should describe ${name} as n/d`, () => {
                    for (const tagType of [5, 10]) {
                        expect(readDescription(ifdType, id, tagType, ['\x00\x00\x00\x00' + ZERO_DENOMINATOR])).to.equal('n/d');
                        expect(readDescription(ifdType, id, tagType, ['\x00\x00\x00\x05' + ZERO_DENOMINATOR])).to.equal('n/d');
                    }
                });
            }
        }

        it('should keep the numerators the Exif specification reserves', () => {
            expect(readDescription('exif', 0x9206, 5, ['\x00\x00\x00\x00' + ZERO_DENOMINATOR])).to.equal('Unknown');
            expect(readDescription('exif', 0x9206, 5, ['\xff\xff\xff\xff' + ZERO_DENOMINATOR])).to.equal('Infinity');
            expect(readDescription('exif', 0x9206, 5, ['\x00\x00\x00\x05' + ZERO_DENOMINATOR])).to.equal('n/d');
            expect(readDescription('exif', 0xa404, 5, ['\x00\x00\x00\x00' + ZERO_DENOMINATOR])).to.equal('Digital zoom was not used');
            expect(readDescription('exif', 0xa404, 5, ['\x00\x00\x00\x05' + ZERO_DENOMINATOR])).to.equal('n/d');
        });

        it('should describe only the rationals without a value as n/d', () => {
            const five = '\x00\x00\x00\x05\x00\x00\x00\x01';
            const none = '\x00\x00\x00\x00' + ZERO_DENOMINATOR;
            expect(readDescription('0th', 0x0211, 5, [five, five, none])).to.equal('5/5/n/d');
            expect(readDescription('0th', 0x0214, 5, [five, none, five, none, five, five])).to.equal('5, n/d, 5, n/d, 5, 5');
            expect(readDescription('gps', 0x0007, 5, [none, none, none])).to.equal('n/d:n/d:n/d');
        });

        const toLong = (number) => getByteStringFromNumber(number, 4);
        const plainValues = [
            {name: 'three LONGs in GPSTimeStamp', ifdType: 'gps', id: 0x0007, tagType: 4, items: [12, 7, 32].map(toLong), description: '12, 7, 32'},
            {name: 'one RATIONAL in GPSTimeStamp', ifdType: 'gps', id: 0x0007, tagType: 5, items: [toLong(12) + toLong(1)], description: '12, 1'},
            {name: 'six LONGs in ReferenceBlackWhite', ifdType: '0th', id: 0x0214, tagType: 4, items: [0, 255, 128, 255, 128, 255].map(toLong), description: '0, 255, 128, 255, 128, 255'}
        ];
        for (const {name, ifdType, id, tagType, items, description} of plainValues) {
            it(`should describe ${name} as its plain values`, () => {
                expect(readDescription(ifdType, id, tagType, items)).to.equal(description);
            });
        }

        it('should not take the second of two ASCII strings for a denominator', () => {
            expect(readDescription('exif', 0x829d, 2, ['<', 'b', '>', '\x00', '0', '\x00'])).to.not.include('<b>');
        });
    });

    it('should describe an encoded-string tag with a faulty offset as the faulty value', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x92\x86\x00\x07' // UserComment, UNDEFINED.
            + '\x00\x00\x00\x10' // Number of tag items.
            + '\x00\x00\x01\x00' // Offset past the end of the data.
            + '\x00\x00\x00\x00' // Offset to next IFD.
        );
        const tags = readIfd(dataView, 'exif', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.UserComment.value).to.equal('<faulty value>');
        expect(tags.UserComment.description).to.equal('<faulty value>');
    });

    it('should describe an ASCII-typed encoded-string tag as its strings', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x92\x86\x00\x02' // UserComment, ASCII.
            + '\x00\x00\x00\x13' // Number of tag items.
            + '\x00\x00\x00\x12' // Offset to the value.
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + 'a\x00b\x00c\x00d\x00e\x00f\x00g\x00h\x00XY\x00'
        );
        const tags = readIfd(dataView, 'exif', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.UserComment.description).to.equal('a, b, c, d, e, f, g, h, XY');
    });

    it('should describe an ASCII-typed XP tag starting with a null character as its strings', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x9c\x9c\x00\x02' // XPComment, ASCII.
            + '\x00\x00\x00\x06' // Number of tag items.
            + '\x00\x00\x00\x12' // Offset to the value.
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + '\x00a\x00\x00b\x00'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.XPComment.description).to.equal('a, b');
    });

    it('should describe an ASCII-typed encoded-string tag with a faulty offset as the faulty value', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x92\x86\x00\x02' // UserComment, ASCII.
            + '\x00\x00\x00\x10' // Number of tag items.
            + '\x00\x00\x01\x00' // Offset past the end of the data.
            + '\x00\x00\x00\x00' // Offset to next IFD.
        );
        const tags = readIfd(dataView, 'exif', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.UserComment.value).to.deep.equal(['<faulty value>']);
        expect(tags.UserComment.description).to.equal('<faulty value>');
    });

    it('should describe a single-byte version tag as the byte value as a string', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x90\x00\x00\x07' // ExifVersion, UNDEFINED.
            + '\x00\x00\x00\x01' // Number of tag items.
            + '\x30\x00\x00\x00' // Inline value.
            + '\x00\x00\x00\x00' // Offset to next IFD.
        );
        const tags = readIfd(dataView, 'exif', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.ExifVersion.value).to.equal(0x30);
        expect(tags.ExifVersion.description).to.equal('48');
    });

    it('should describe a single-value ComponentsConfiguration as the value as a string', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x91\x01\x00\x03' // ComponentsConfiguration, SHORT.
            + '\x00\x00\x00\x01' // Number of tag items.
            + '\x00\x05\x00\x00' // Inline value.
            + '\x00\x00\x00\x00' // Offset to next IFD.
        );
        const tags = readIfd(dataView, 'exif', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.ComponentsConfiguration.value).to.equal(5);
        expect(tags.ComponentsConfiguration.description).to.equal('5');
    });

    it('should describe GPSLatitude as the decimal coordinate number', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x00\x02\x00\x05' // GPSLatitude, RATIONAL.
            + '\x00\x00\x00\x03' // Number of tag items.
            + '\x00\x00\x00\x12' // Offset to the values.
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + '\x00\x00\x00\x3b\x00\x00\x00\x01' // 59/1 degrees.
            + '\x00\x00\x00\x1e\x00\x00\x00\x01' // 30/1 minutes.
            + '\x00\x00\x00\x24\x00\x00\x00\x0a' // 36/10 seconds.
        );
        const tags = readIfd(dataView, IFD_TYPE_GPS, 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.GPSLatitude.description).to.be.a('number');
        expect(tags.GPSLatitude.description).to.be.closeTo(59.501, 0.0000001);
    });

    it('should describe a version tag with a faulty offset as the faulty value', () => {
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x90\x00\x00\x07' // ExifVersion, UNDEFINED.
            + '\x00\x00\x00\x10' // Number of tag items.
            + '\x00\x00\x01\x00' // Offset past the end of the data.
            + '\x00\x00\x00\x00' // Offset to next IFD.
        );
        const tags = readIfd(dataView, 'exif', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags.ExifVersion.value).to.equal('<faulty value>');
        expect(tags.ExifVersion.description).to.equal('<faulty value>');
    });

    describe('a tag with a description function and a value past the data', () => {
        function readFaultyTag(ifdType, tagCode, tagType, tagCount) {
            const dataView = getDataView(
                '\x00\x01' // Number of fields.
                + getByteStringFromNumber(tagCode, 2)
                + getByteStringFromNumber(tagType, 2)
                + getByteStringFromNumber(tagCount, 4)
                + '\x00\x00\x01\x00' // Offset past the end of the data.
                + '\x00\x00\x00\x00' // Offset to next IFD.
            );
            return readIfd(dataView, ifdType, 0, 0, ByteOrder.BIG_ENDIAN);
        }

        it('should describe a RATIONAL tag as the faulty value', () => {
            const tags = readFaultyTag('exif', 0x829a, 5, 1);
            expect(tags.ExposureTime.value).to.equal('<faulty value>');
            expect(tags.ExposureTime.description).to.equal('<faulty value>');
        });

        it('should describe a second RATIONAL tag as the faulty value', () => {
            const tags = readFaultyTag('0th', 0x011a, 5, 1);
            expect(tags.XResolution.value).to.equal('<faulty value>');
            expect(tags.XResolution.description).to.equal('<faulty value>');
        });

        it('should describe a SHORT tag as the faulty value', () => {
            const tags = readFaultyTag('0th', 0x0112, 3, 4);
            expect(tags.Orientation.value).to.equal('<faulty value>');
            expect(tags.Orientation.description).to.equal('<faulty value>');
        });

        it('should describe an ASCII tag as the faulty value', () => {
            const tags = readFaultyTag(IFD_TYPE_GPS, 0x0001, 2, 8);
            expect(tags.GPSLatitudeRef.value).to.deep.equal(['<faulty value>']);
            expect(tags.GPSLatitudeRef.description).to.equal('<faulty value>');
        });

        it('should keep the description of a decimal GPS coordinate a number', () => {
            const coordinates = {GPSLatitude: 0x0002, GPSLongitude: 0x0004, GPSDestLatitude: 0x0014, GPSDestLongitude: 0x0016};
            for (const name of Object.keys(coordinates)) {
                const tags = readFaultyTag(IFD_TYPE_GPS, coordinates[name], 5, 3);
                expect(tags[name].value, name).to.equal('<faulty value>');
                expect(tags[name].description, name).to.be.NaN;
            }
        });

        it('should describe a BYTE tag as the faulty value', () => {
            const tags = readFaultyTag('0th', 0x9c9b, 1, 8);
            expect(tags.XPTitle.value).to.equal('<faulty value>');
            expect(tags.XPTitle.description).to.equal('<faulty value>');
        });
    });

    it('should add a computed value for an ASCII tag when enabled', function () {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x47\x11\x00\x02\x00\x00\x00\x04\x41\x42\x43\x00' // Field: ASCII "ABC\0".
            + '\x00\x00\x00\x00' // Offset to next IFD.
        );

        const tags = readIfd(
            dataView,
            '0th',
            0,
            0,
            ByteOrder.BIG_ENDIAN,
            false,
            true
        );

        expect(tags['MyAsciiTag']).to.deep.equal({
            id: 0x4711,
            value: ['ABC'],
            description: 'ABC',
            computed: 'ABC',
        });
    });

    it('should add a computed value for a multi-value ASCII tag when enabled', function () {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x47\x11\x00\x02\x00\x00\x00\x06\x00\x00\x00\x12' // Field: ASCII offset.
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + 'ab\x00cd\x00' // Value at offset 0x12.
        );

        const tags = readIfd(
            dataView,
            '0th',
            0,
            0,
            ByteOrder.BIG_ENDIAN,
            false,
            true
        );

        expect(tags['MyAsciiTag']).to.deep.equal({
            id: 0x4711,
            value: ['ab', 'cd'],
            description: 'ab, cd',
            computed: ['ab', 'cd'],
        });
    });

    it('should add a computed value for a RATIONAL tag when enabled', function () {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyRationalTag'}});
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x47\x11\x00\x05\x00\x00\x00\x01\x00\x00\x00\x12' // Field: RATIONAL offset.
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + '\x00\x00\x00\x09\x00\x00\x00\x02' // Value at offset 0x12: 9/2.
        );

        const tags = readIfd(
            dataView,
            '0th',
            0,
            0,
            ByteOrder.BIG_ENDIAN,
            false,
            true
        );

        expect(tags['MyRationalTag']).to.deep.equal({
            id: 0x4711,
            value: [9, 2],
            description: '4.5',
            computed: 4.5,
        });
    });

    it('should add computed values for arrays of RATIONAL values when enabled', function () {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyRationalTag'}});
        const dataView = getDataView(
            '\x00\x01' // Number of fields.
            + '\x47\x11\x00\x05\x00\x00\x00\x02\x00\x00\x00\x12' // Field: RATIONAL offset.
            + '\x00\x00\x00\x00' // Offset to next IFD.
            + '\x00\x00\x00\x09\x00\x00\x00\x02' // Value at offset 0x12: 9/2.
            + '\x00\x00\x00\x01\x00\x00\x00\x00' // Value at offset 0x1a: 1/0.
        );

        const tags = readIfd(
            dataView,
            '0th',
            0,
            0,
            ByteOrder.BIG_ENDIAN,
            false,
            true
        );

        expect(tags['MyRationalTag']).to.deep.equal({
            id: 0x4711,
            value: [[9, 2], [1, 0]],
            description: '4.5, n/d',
            computed: [4.5, null],
        });
    });

    it('should not truncate any value of a normal IFD with non-overlapping values', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: 'MyShortTag',
                0x4712: 'MyAsciiTag',
                0x4713: 'MyRationalTag'
            }
        });
        // Field count + in-slot SHORT + offsetted ASCII at 0x2a + offsetted
        // RATIONAL at 0x30 + offset to next IFD; the two offsetted values are
        // disjoint and fill the buffer's tail completely.
        const dataView = getDataView(
            '\x00\x03'
            + '\x47\x11\x00\x03\x00\x00\x00\x01\x00\x42\x00\x00'
            + '\x47\x12\x00\x02\x00\x00\x00\x06\x00\x00\x00\x2a'
            + '\x47\x13\x00\x05\x00\x00\x00\x01\x00\x00\x00\x30'
            + '\x00\x00\x00\x00'
            + 'ABCDE\x00'
            + '\x00\x00\x00\x09\x00\x00\x00\x02'
        );
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(tags['MyShortTag'].value).to.equal(0x42);
        expect(tags['MyAsciiTag'].value).to.deep.equal(['ABCDE']);
        expect(tags['MyAsciiTag'].description).to.equal('ABCDE');
        expect(tags['MyRationalTag'].value).to.deep.equal([9, 2]);
        expect(tags['MyRationalTag'].description).to.equal('4.5');
    });

    it('should bound the total decoded value size across an IFD\'s tags to the input size', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: 'HugeTag0',
                0x4712: 'HugeTag1',
                0x4713: 'HugeTag2',
                0x4714: 'HugeTag3'
            }
        });
        // Four BYTE fields, each declaring a count as large as the whole
        // buffer and all pointing at offset 0, so their declared sizes
        // overlap the same bytes and sum to four times the input size.
        const byteLength = 64;
        const hugeCount = getByteStringFromNumber(byteLength, 4);
        const dataView = getDataView(
            '\x00\x04'
            + '\x47\x11\x00\x01' + hugeCount + '\x00\x00\x00\x00'
            + '\x47\x12\x00\x01' + hugeCount + '\x00\x00\x00\x00'
            + '\x47\x13\x00\x01' + hugeCount + '\x00\x00\x00\x00'
            + '\x47\x14\x00\x01' + hugeCount + '\x00\x00\x00\x00'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(10)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: byteLength, ifdEntriesRemaining: 1000});
        // The fields are all of BYTE type, so one decoded element is one byte.
        const totalDecodedBytes = ['HugeTag0', 'HugeTag1', 'HugeTag2', 'HugeTag3']
            .map((name) => (Array.isArray(tags[name].value) ? tags[name].value.length : 1))
            .reduce((sum, length) => sum + length, 0);
        expect(totalDecodedBytes).to.be.at.most(byteLength);
        expect(tags['HugeTag0'].value).to.have.lengthOf(byteLength);
        for (const name of ['HugeTag1', 'HugeTag2', 'HugeTag3']) {
            expect(tags[name].value).to.deep.equal([]);
            expect(tags[name].description).to.equal('');
        }
    });

    it('should never truncate a tag value to a single element', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: 'HugeTagA',
                0x4712: 'HugeTagB'
            }
        });
        // The first field drains the budget down to a single byte; naively
        // clamping the second field to one element would make it a scalar
        // through the single-value unwrapping.
        const byteLength = 64;
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x01' + getByteStringFromNumber(byteLength - 1, 4) + '\x00\x00\x00\x00'
            + '\x47\x12\x00\x01' + getByteStringFromNumber(byteLength, 4) + '\x00\x00\x00\x00'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(34)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: byteLength, ifdEntriesRemaining: 1000});
        expect(tags['HugeTagA'].value).to.have.lengthOf(byteLength - 1);
        expect(tags['HugeTagB'].value).to.deep.equal([]);
    });

    it('should not clamp in-slot values even when the budget is exhausted', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: 'HugeTag',
                0x8769: 'Exif IFD Pointer'
            }
        });
        // Pointer-style tags store their value inside the 12-byte field
        // itself; they must survive intact after a huge tag drains the
        // budget, or sub-IFD offsets would be corrupted.
        const byteLength = 64;
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x01' + getByteStringFromNumber(byteLength, 4) + '\x00\x00\x00\x00'
            + '\x87\x69\x00\x04\x00\x00\x00\x01\x00\x00\x00\x42'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(34)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: byteLength, ifdEntriesRemaining: 1000});
        expect(tags['HugeTag'].value).to.have.lengthOf(byteLength);
        expect(tags['Exif IFD Pointer'].value).to.equal(0x42);
    });

    it('should share the decoded-value budget with the thumbnail IFD', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {0x4711: 'Huge0thTag'},
            '1st': {0x4712: 'Huge1stTag'}
        });
        // 0th IFD with a budget-draining tag, then an offset to a 1st IFD at
        // 0x12 whose tag declares the same huge count over the same bytes.
        const byteLength = 64;
        const hugeCount = getByteStringFromNumber(byteLength, 4);
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x01' + hugeCount + '\x00\x00\x00\x00'
            + '\x00\x00\x00\x12'
            + '\x00\x01'
            + '\x47\x12\x00\x01' + hugeCount + '\x00\x00\x00\x00'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(28)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: byteLength, ifdEntriesRemaining: 1000});
        expect(tags['Huge0thTag'].value).to.have.lengthOf(byteLength);
        expect(tags['Thumbnail']['Huge1stTag'].value).to.deep.equal([]);
    });

    it('should give a buffer a budget of 4 times its size', () => {
        // Tags may legitimately point at overlapping parts of a buffer, so the
        // values may add up to more than there are bytes to decode them from.
        const dataView = getDataView('\x00'.repeat(64));
        expect(getValueBudget(dataView).remaining).to.equal(4 * dataView.byteLength);
    });

    it('should give each caller that omits the budget a fresh one', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'HugeTag'}});
        // The single field declares as many bytes as the whole buffer, so a
        // budget kept between the two reads would truncate the second one.
        const byteLength = 64;
        const dataView = getDataView(
            '\x00\x01'
            + '\x47\x11\x00\x01' + getByteStringFromNumber(byteLength, 4) + '\x00\x00\x00\x00'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(46)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const budget = {remaining: byteLength, ifdEntriesRemaining: 1000};
        const firstTags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
        const sharedBudgetTags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
        const ownBudgetTags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN);
        expect(firstTags['HugeTag'].value).to.have.lengthOf(byteLength);
        expect(sharedBudgetTags['HugeTag'].value).to.deep.equal([]);
        expect(ownBudgetTags['HugeTag'].value).to.have.lengthOf(byteLength);
    });

    it('should not debit the budget for values that fail the bounds check', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: 'FaultyTag',
                0x4712: 'MyByteTag'
            }
        });
        // The first field declares a huge count at an out-of-bounds offset
        // and becomes '<faulty value>' without decoding; the second field's
        // value spans the whole buffer tail and must still decode in full.
        const byteLength = 64;
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x01' + getByteStringFromNumber(byteLength, 4) + '\x00\x00\x03\xe8'
            + '\x47\x12\x00\x01' + getByteStringFromNumber(34, 4) + '\x00\x00\x00\x1e'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(34)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: byteLength, ifdEntriesRemaining: 1000});
        expect(tags['FaultyTag'].value).to.equal('<faulty value>');
        expect(tags['MyByteTag'].value).to.have.lengthOf(34);
    });

    it('should decode as much of a value as the remaining budget allows', () => {
        restoreTagNames = swapProperties(TagNames, {
            '0th': {
                0x4711: 'MyByteTag',
                0x4712: 'PartiallyDecodedTag'
            }
        });
        // The first field spends all but 20 bytes of the budget, so the second
        // field decodes the 20 elements that are left of its declared 40.
        const byteLength = 64;
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x01' + getByteStringFromNumber(byteLength - 20, 4) + '\x00\x00\x00\x00'
            + '\x47\x12\x00\x01' + getByteStringFromNumber(40, 4) + '\x00\x00\x00\x18'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(34)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: byteLength, ifdEntriesRemaining: 1000});
        expect(tags['MyByteTag'].value).to.have.lengthOf(byteLength - 20);
        expect(tags['PartiallyDecodedTag'].value).to.have.lengthOf(20);
    });

    it('should not debit the budget for tags it skips before decoding them', () => {
        restoreTagNames = swapProperties(TagNames, {'0th': {0x4712: 'MyByteTag'}});
        // The first field is an unknown tag with a huge count. It is skipped
        // before its value is decoded, so it must leave the budget untouched
        // for the known tag that follows.
        const byteLength = 64;
        const dataView = getDataView(
            '\x00\x02'
            + '\x47\x11\x00\x01' + getByteStringFromNumber(byteLength, 4) + '\x00\x00\x00\x00'
            + '\x47\x12\x00\x01' + getByteStringFromNumber(34, 4) + '\x00\x00\x00\x1e'
            + '\x00\x00\x00\x00'
            + '\x00'.repeat(34)
        );
        expect(dataView.byteLength).to.equal(byteLength);
        const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', {remaining: byteLength, ifdEntriesRemaining: 1000});
        expect(tags['undefined-18193']).to.be.undefined;
        expect(tags['MyByteTag'].value).to.have.lengthOf(34);
    });

    describe('IFD entry count', () => {
        const THREE_TAG_NAMES = {
            '0th': {
                0x4711: 'MyTag0',
                0x4712: 'MyTag1',
                0x4713: 'MyTag2'
            },
            '1st': {0x4714: 'MyThumbnailTag'}
        };

        it('should give a buffer 4 times as many IFD entries as it can hold', () => {
            const dataView = getDataView('\x00'.repeat(64));
            // 64 bytes hold floor(64 / 12) = 5 entries.
            expect(getValueBudget(dataView).ifdEntriesRemaining).to.equal(20);
        });

        it('should give a buffer holding one IFD at least as many entries as the IFD has', () => {
            // The smallest buffer that holds an IFD of 7 entries: the field
            // count and the entries.
            const numberOfFields = 7;
            const dataView = getDataView('\x00'.repeat(2 + numberOfFields * 12));
            expect(getValueBudget(dataView).ifdEntriesRemaining).to.be.at.least(numberOfFields);
        });

        it('should read only as many IFD entries as the budget has left', () => {
            restoreTagNames = swapProperties(TagNames, THREE_TAG_NAMES);
            const dataView = getDataView(getInSlotIfd([0x4711, 0x4712, 0x4713]));
            const budget = {remaining: 100, ifdEntriesRemaining: 2};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyTag0'].value).to.equal(0);
            expect(tags['MyTag1'].value).to.equal(1);
            expect(tags['MyTag2']).to.be.undefined;
            expect(budget.ifdEntriesRemaining).to.equal(0);
        });

        it('should share the IFD entry count with the thumbnail IFD', () => {
            restoreTagNames = swapProperties(TagNames, THREE_TAG_NAMES);
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 2};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyTag0'].value).to.equal(0);
            expect(tags['MyTag1'].value).to.equal(1);
            expect(tags['Thumbnail']).to.deep.equal({});
            expect(budget.ifdEntriesRemaining).to.equal(0);
        });

        it('should read the thumbnail IFD when the dictionaries have one for it', () => {
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 10};
            const tags = readIfdWithTagNames(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget, THREE_TAG_NAMES);
            expect(tags['Thumbnail']).to.deep.equal({
                MyThumbnailTag: {id: 0x4714, value: 0, description: '0'}
            });
            expect(budget.ifdEntriesRemaining).to.equal(7);
        });

        it('should not read the thumbnail IFD, nor charge its entries, without a dictionary for it', () => {
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 10};
            const tagNames = {'0th': THREE_TAG_NAMES['0th']};
            const tags = readIfdWithTagNames(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget, tagNames);
            expect(tags['MyTag0'].value).to.equal(0);
            expect(tags).to.not.have.property('Thumbnail');
            expect(budget.ifdEntriesRemaining).to.equal(8);
        });

        it('should read the thumbnail IFD when told to, even when the tag filter does not parse the thumbnail group', () => {
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 10};
            const tagFilter = createTagFilter({excludeTags: {thumbnail: true}});
            const tags = readIfdWithTagNames(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, tagFilter, 'exif', budget, THREE_TAG_NAMES, true);
            expect(tags['Thumbnail']).to.deep.equal({});
            expect(budget.ifdEntriesRemaining).to.equal(7);
        });

        it('should not read the thumbnail IFD, nor charge its entries, when told not to', () => {
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 10};
            const tags = readIfdWithTagNames(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget, THREE_TAG_NAMES, false);
            expect(tags['MyTag0'].value).to.equal(0);
            expect(tags).to.not.have.property('Thumbnail');
            expect(budget.ifdEntriesRemaining).to.equal(8);
        });

        it('should by default not read the thumbnail IFD when the tag filter does not parse the thumbnail group', () => {
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 10};
            const tagFilter = createTagFilter({excludeTags: {thumbnail: true}});
            const tags = readIfdWithTagNames(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, tagFilter, 'exif', budget, THREE_TAG_NAMES);
            expect(tags).to.not.have.property('Thumbnail');
            expect(budget.ifdEntriesRemaining).to.equal(8);
        });

        it('should not follow the next-IFD offset of an IFD other than the 0th, even when told to read the thumbnail IFD', () => {
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 10};
            const tagNames = {exif: THREE_TAG_NAMES['0th'], '1st': THREE_TAG_NAMES['1st']};
            const tags = readIfdWithTagNames(dataView, 'exif', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget, tagNames, true);
            expect(tags['MyTag0'].value).to.equal(0);
            expect(tags).to.not.have.property('Thumbnail');
            expect(budget.ifdEntriesRemaining).to.equal(8);
        });

        it('should not follow the next-IFD offset of an IFD cut short by the entry count', () => {
            restoreTagNames = swapProperties(TagNames, THREE_TAG_NAMES);
            const dataView = getDataView(getIfdWithThumbnailIfd());
            const budget = {remaining: 100, ifdEntriesRemaining: 1};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyTag0'].value).to.equal(0);
            expect(tags['MyTag1']).to.be.undefined;
            expect(tags).to.not.have.property('Thumbnail');
        });

        it('should count the IFD entries it skips', () => {
            restoreTagNames = swapProperties(TagNames, {'0th': {0x4712: 'MyTag1'}});
            const dataView = getDataView(getInSlotIfd([0x4711, 0x4712]));
            const budget = {remaining: 100, ifdEntriesRemaining: 1};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyTag1']).to.be.undefined;
            expect(budget.ifdEntriesRemaining).to.equal(0);
        });
    });

    describe('decompressed value allowance', () => {
        const MAX_DECOMPRESSED_VALUE_ALLOWANCE = 1024 * 1024;

        it('should give a budget the whole decompressed value allowance', () => {
            const dataView = getDataView('\x00'.repeat(64));
            expect(getValueBudget(dataView).decompressedAllowanceRemaining).to.equal(MAX_DECOMPRESSED_VALUE_ALLOWANCE);
        });

        it('should add 4 times the decompressed size to the budget while under the cap', () => {
            const budget = {remaining: 10, ifdEntriesRemaining: 3, decompressedAllowanceRemaining: MAX_DECOMPRESSED_VALUE_ALLOWANCE};
            addDecompressedValueAllowance(budget, 1000);
            expect(budget.remaining).to.equal(10 + 4 * 1000);
            expect(budget.decompressedAllowanceRemaining).to.equal(MAX_DECOMPRESSED_VALUE_ALLOWANCE - 4 * 1000);
        });

        it('should add only what is left of the cap once it binds', () => {
            const budget = {remaining: 10, ifdEntriesRemaining: 3, decompressedAllowanceRemaining: 100};
            addDecompressedValueAllowance(budget, 1000);
            expect(budget.remaining).to.equal(10 + 100);
            expect(budget.decompressedAllowanceRemaining).to.equal(0);
        });

        it('should add nothing once the cap is spent', () => {
            const budget = {remaining: 10, ifdEntriesRemaining: 3, decompressedAllowanceRemaining: 100};
            addDecompressedValueAllowance(budget, 1000);
            addDecompressedValueAllowance(budget, 1000);
            expect(budget.remaining).to.equal(10 + 100);
            expect(budget.decompressedAllowanceRemaining).to.equal(0);
        });

        it('should not add to the IFD entry count', () => {
            const budget = {remaining: 10, ifdEntriesRemaining: 3, decompressedAllowanceRemaining: MAX_DECOMPRESSED_VALUE_ALLOWANCE};
            addDecompressedValueAllowance(budget, 1000);
            expect(budget.ifdEntriesRemaining).to.equal(3);
        });

        it('should do nothing without a budget', () => {
            expect(() => addDecompressedValueAllowance(undefined, 1000)).to.not.throw();
        });

        it('should not add to the IPTC dataset count', () => {
            const budget = {
                remaining: 10,
                ifdEntriesRemaining: 3,
                decompressedAllowanceRemaining: MAX_DECOMPRESSED_VALUE_ALLOWANCE,
                iptcDatasetsRemaining: 7,
                decompressedIptcAllowanceRemaining: 100
            };
            addDecompressedValueAllowance(budget, 1000);
            expect(budget.iptcDatasetsRemaining).to.equal(7);
            expect(budget.decompressedIptcAllowanceRemaining).to.equal(100);
        });
    });

    describe('IPTC dataset count', () => {
        // Every budget starts with 1024 units, one unit is drawn per started
        // 48 bytes of a dataset, and a decompressed IPTC block adds one unit
        // per 5 bytes (the smallest dataset), up to 8192 per budget.
        const MIN_IPTC_DATASET_UNITS = 1024;
        const MAX_DECOMPRESSED_IPTC_ALLOWANCE = 8192;

        it('should give any buffer the minimum IPTC dataset units', () => {
            expect(getValueBudget(getDataView('')).iptcDatasetsRemaining).to.equal(MIN_IPTC_DATASET_UNITS);
        });

        it('should give a buffer one more IPTC dataset unit per whole 48 bytes', () => {
            expect(getValueBudget(getDataView('\x00'.repeat(95))).iptcDatasetsRemaining).to.equal(MIN_IPTC_DATASET_UNITS + 1);
            expect(getValueBudget(getDataView('\x00'.repeat(96))).iptcDatasetsRemaining).to.equal(MIN_IPTC_DATASET_UNITS + 2);
        });

        it('should give a budget the whole decompressed IPTC allowance', () => {
            const dataView = getDataView('\x00'.repeat(64));
            expect(getValueBudget(dataView).decompressedIptcAllowanceRemaining).to.equal(MAX_DECOMPRESSED_IPTC_ALLOWANCE);
        });

        it('should add one unit per 5 decompressed bytes while under the cap', () => {
            const budget = getIptcBudget(MAX_DECOMPRESSED_IPTC_ALLOWANCE);
            addDecompressedIptcAllowance(budget, 1004);
            expect(budget.iptcDatasetsRemaining).to.equal(7 + 200);
            expect(budget.decompressedIptcAllowanceRemaining).to.equal(MAX_DECOMPRESSED_IPTC_ALLOWANCE - 200);
        });

        it('should add only what is left of the cap once it binds', () => {
            const budget = getIptcBudget(100);
            addDecompressedIptcAllowance(budget, 1000);
            expect(budget.iptcDatasetsRemaining).to.equal(7 + 100);
            expect(budget.decompressedIptcAllowanceRemaining).to.equal(0);
        });

        it('should add nothing once the cap is spent', () => {
            const budget = getIptcBudget(100);
            addDecompressedIptcAllowance(budget, 1000);
            addDecompressedIptcAllowance(budget, 1000);
            expect(budget.iptcDatasetsRemaining).to.equal(7 + 100);
            expect(budget.decompressedIptcAllowanceRemaining).to.equal(0);
        });

        it('should leave the Exif value budget and the IFD entry count alone', () => {
            const budget = getIptcBudget(MAX_DECOMPRESSED_IPTC_ALLOWANCE);
            addDecompressedIptcAllowance(budget, 1000);
            expect(budget.remaining).to.equal(10);
            expect(budget.ifdEntriesRemaining).to.equal(3);
            expect(budget.decompressedAllowanceRemaining).to.equal(50);
        });

        it('should do nothing without a budget', () => {
            expect(() => addDecompressedIptcAllowance(undefined, 1000)).to.not.throw();
        });

        function getIptcBudget(decompressedIptcAllowanceRemaining) {
            return {
                remaining: 10,
                ifdEntriesRemaining: 3,
                decompressedAllowanceRemaining: 50,
                iptcDatasetsRemaining: 7,
                decompressedIptcAllowanceRemaining
            };
        }
    });

    describe('multi-string ASCII values', () => {
        const ASCII_THEN_BYTE_TAG_NAMES = {
            '0th': {
                0x4711: 'MyAsciiTag',
                0x4712: 'MyByteTag'
            }
        };

        it('should draw from the budget for each string after the first, so later values come out shorter', () => {
            restoreTagNames = swapProperties(TagNames, ASCII_THEN_BYTE_TAG_NAMES);
            const asciiBytes = 'ab\x00'.repeat(4);
            const byteCount = 6;
            const dataView = getAsciiThenByteIfd(asciiBytes, byteCount);
            const budget = {remaining: asciiBytes.length + 3 * BUDGET_BYTES_PER_EXTRA_ASCII_STRING + byteCount - 1, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.deep.equal(['ab', 'ab', 'ab', 'ab']);
            expect(tags['MyAsciiTag'].description).to.equal('ab, ab, ab, ab');
            expect(tags['MyByteTag'].value).to.have.lengthOf(byteCount - 1);
            expect(budget.remaining).to.equal(0);
        });

        it('should charge a single-string value exactly its byte count', () => {
            restoreTagNames = swapProperties(TagNames, ASCII_THEN_BYTE_TAG_NAMES);
            const asciiBytes = 'ABCDEFG\x00';
            const dataView = getAsciiThenByteIfd(asciiBytes, 0);
            const budget = {remaining: 100, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.deep.equal(['ABCDEFG']);
            expect(budget.remaining).to.equal(100 - asciiBytes.length);
        });

        it('should charge strings rather than the holes empty runs leave in the array', () => {
            restoreTagNames = swapProperties(TagNames, ASCII_THEN_BYTE_TAG_NAMES);
            const asciiBytes = 'ab\x00\x00\x00ab\x00';
            const dataView = getAsciiThenByteIfd(asciiBytes, 0);
            const budget = {remaining: 100, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.have.lengthOf(4);
            expect(tags['MyAsciiTag'].value[0]).to.equal('ab');
            expect(tags['MyAsciiTag'].value[3]).to.equal('ab');
            expect(budget.remaining).to.equal(100 - asciiBytes.length - BUDGET_BYTES_PER_EXTRA_ASCII_STRING);
        });

        it('should keep only the strings the budget covers and leave nothing for later values', () => {
            restoreTagNames = swapProperties(TagNames, ASCII_THEN_BYTE_TAG_NAMES);
            const asciiBytes = 'ab\x00'.repeat(5);
            const dataView = getAsciiThenByteIfd(asciiBytes, 6);
            const budget = {remaining: asciiBytes.length + 2 * BUDGET_BYTES_PER_EXTRA_ASCII_STRING, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.deep.equal(['ab', 'ab', 'ab']);
            expect(tags['MyByteTag'].value).to.deep.equal([]);
            expect(budget.remaining).to.equal(0);
        });

        it('should keep a value whose bytes use up the budget to its first string', () => {
            restoreTagNames = swapProperties(TagNames, ASCII_THEN_BYTE_TAG_NAMES);
            const asciiBytes = 'ab\x00'.repeat(5);
            const dataView = getAsciiThenByteIfd(asciiBytes, 0);
            const budget = {remaining: asciiBytes.length, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.deep.equal(['ab']);
            expect(budget.remaining).to.equal(0);
        });

        it('should leave less than one string\'s charge in the budget after stopping a value', () => {
            restoreTagNames = swapProperties(TagNames, ASCII_THEN_BYTE_TAG_NAMES);
            const asciiBytes = 'ab\x00'.repeat(5);
            const dataView = getAsciiThenByteIfd(asciiBytes, 0);
            const leftOver = BUDGET_BYTES_PER_EXTRA_ASCII_STRING - 1;
            const budget = {remaining: asciiBytes.length + BUDGET_BYTES_PER_EXTRA_ASCII_STRING + leftOver, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.deep.equal(['ab', 'ab']);
            expect(budget.remaining).to.equal(leftOver);
        });

        it('should charge a value without strings exactly its byte count', () => {
            restoreTagNames = swapProperties(TagNames, ASCII_THEN_BYTE_TAG_NAMES);
            const asciiBytes = '\x00'.repeat(8);
            const dataView = getAsciiThenByteIfd(asciiBytes, 0);
            const budget = {remaining: 100, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.deep.equal([]);
            expect(budget.remaining).to.equal(100 - asciiBytes.length);
        });

        it('should not charge the strings of an in-slot value', () => {
            restoreTagNames = swapProperties(TagNames, {'0th': {0x4711: 'MyAsciiTag'}});
            const dataView = getDataView(
                '\x00\x01'
                + '\x47\x11\x00\x02\x00\x00\x00\x04a\x00b\x00'
                + '\x00\x00\x00\x00'
            );
            const budget = {remaining: 0, ifdEntriesRemaining: 1000};
            const tags = readIfd(dataView, '0th', 0, 0, ByteOrder.BIG_ENDIAN, false, false, undefined, 'exif', budget);
            expect(tags['MyAsciiTag'].value).to.deep.equal(['a', 'b']);
            expect(budget.remaining).to.equal(0);
        });
    });
});

// An IFD with an out-of-slot ASCII field holding asciiBytes, then an
// out-of-slot BYTE field of byteCount bytes stored right after them.
function getAsciiThenByteIfd(asciiBytes, byteCount) {
    const ifdLength = 2 + 2 * 12 + 4;
    return getDataView(
        '\x00\x02'
        + '\x47\x11\x00\x02' + getByteStringFromNumber(asciiBytes.length, 4) + getByteStringFromNumber(ifdLength, 4)
        + '\x47\x12\x00\x01' + getByteStringFromNumber(byteCount, 4) + getByteStringFromNumber(ifdLength + asciiBytes.length, 4)
        + '\x00\x00\x00\x00'
        + asciiBytes
        + '\x01'.repeat(byteCount)
    );
}

// An IFD of in-slot SHORT fields with the given tag codes, each holding its
// index as its value, then the offset to the next IFD.
function getInSlotIfd(tagCodes, nextIfdOffset = 0) {
    return getByteStringFromNumber(tagCodes.length, 2)
        + tagCodes.map((tagCode, index) => getByteStringFromNumber(tagCode, 2) + '\x00\x03\x00\x00\x00\x01' + getByteStringFromNumber(index, 2) + '\x00\x00').join('')
        + getByteStringFromNumber(nextIfdOffset, 4);
}

// A 0th IFD of two fields pointing at a 1st IFD of one field right after it.
function getIfdWithThumbnailIfd() {
    const ifd1Offset = 2 + 2 * 12 + 4;
    return getInSlotIfd([0x4711, 0x4712], ifd1Offset) + getInSlotIfd([0x4714]);
}
