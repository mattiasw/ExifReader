/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {getDataView, getByteStringFromNumber} from './test-utils.js';
import MpfTags from '../../src/mpf-tags.js';
import {getStringValueFromArray} from '../../src/utils.js';
import {getBase64Image} from '../../src/base64-image.js';

const MP_ENTRY_VALUE_OFFSET = 26;
const MAX_IMAGES = 256;
const SURROUNDING_BYTE = 0x99;
const SURROUNDING_SIZE = 4000;

describe('mpf-tags', () => {
    it('should be able to read an MPF IFD with two images', () => {
        const PREFIX_PADDING_SIZE = 2;
        const dataViewBytes =
            '\x00\x00' // Prefix padding
            + '\x4d\x4d\x00\x2a' // Byte order (big-endian)
            + '\x00\x00\x00\x08' // IFD offset
            + '\x00\x02' // Field count

            + '\xb0\x01' // Tag (NumberOfImages)
            + '\x00\x04' // Tag type (LONG)
            + '\x00\x00\x00\x01' // Count
            + '\x00\x00\x00\x02' // Value

            + '\xb0\x02' // Tag (MPEntry)
            + '\x00\x07' // Tag type (UNDEFINED)
            + '\x00\x00\x00\x20' // Count
            + '\x00\x00\x00\x22' // Value

            // Entry #1
            // Individual Image Attribute
            + getByteStringFromNumber(
                (0b010 << 29) // Image Flags (Dependent Child)
                | (0b00 << 27) // Reserved
                | (0b000 << 24) // Image Data Format (JPEG)
                | 0x20003, // Type (Multi-Frame Image (Multi-Angle))
                4
            )
            // Individual Image Size
            + '\x00\x01\x02\x03'
            // Individual Image Data Offset
            + '\x00\x00\x00\x00' // Always NULL for First Individual Image
            // Dependent Image 1 Entry Number
            + '\x00\x00'
            // Dependent Image 2 Entry Number
            + '\x00\x00'

            // Entry #2
            // Individual Image Attribute
            + getByteStringFromNumber(
                (0b001 << 29) // Image Flags (Representative Image)
                + (0b00 << 27) // Reserved
                + (0b000 << 24) // Image Data Format (JPEG)
                + 0x10001, // Type (Large Thumbnail (VGA equivalent))
                4
            )
            // Individual Image Size
            + '\x00\x01\x02\x04'
            // Individual Image Data Offset
            + 'DAOF' // To be replaced with real value, needs to be same length (4 bytes)
            // Dependent Image 1 Entry Number
            + '\x00\x00'
            // Dependent Image 2 Entry Number
            + '\x00\x00'
            + 'SOME PADDING';
        const image2 = getStringValueFromArray(Array(0x010204).fill(48));
        const dataView = getDataView(
            dataViewBytes.replace(
                'DAOF',
                getByteStringFromNumber(dataViewBytes.length - PREFIX_PADDING_SIZE, 4)
            )
            + image2 // Image #2 (#1 is the original file, starting at offset 0)
        );

        const tags = MpfTags.read(dataView, PREFIX_PADDING_SIZE, false, false, undefined, undefined, getBase64Image);

        expect(tags['NumberOfImages'].description).to.equal('2');
        expect(tags['Images'].length).to.equal(2);

        // The image buffers have to be removed before deeply checking equality, otherwise it hangs.
        expect(tags['Images'][0].image).to.deep.equal(dataView.buffer.slice(0, 0x00010203));
        expect(tags['Images'][0].base64).to.equal(getBase64Image(tags['Images'][0].image));
        expect(tags['Images'][1].image).to.deep.equal(getDataView(image2).buffer);
        expect(tags['Images'][1].base64).to.equal(getBase64Image(tags['Images'][1].image));
        delete tags['Images'][0].image;
        delete tags['Images'][0].base64;
        delete tags['Images'][1].image;
        delete tags['Images'][1].base64;

        expect(tags['Images']).to.deep.equal([
            {
                ImageFlags: {
                    value: [0, 1, 0],
                    description: 'Dependent Child Image'
                },
                ImageFormat: {
                    value: 0,
                    description: 'JPEG'
                },
                ImageType: {
                    value: 0x20003,
                    description: 'Multi-Frame Image (Multi-Angle)'
                },
                ImageSize: {
                    value: 0x00010203,
                    description: '' + 0x00010203
                },
                ImageOffset: {
                    value: 0,
                    description: '0'
                },
                DependentImage1EntryNumber: {
                    value: 0,
                    description: '0'
                },
                DependentImage2EntryNumber: {
                    value: 0,
                    description: '0'
                },
            },
            {
                ImageFlags: {
                    value: [0, 0, 1],
                    description: 'Representative Image'
                },
                ImageFormat: {
                    value: 0,
                    description: 'JPEG'
                },
                ImageType: {
                    value: 0x10001,
                    description: 'Large Thumbnail (VGA equivalent)'
                },
                ImageSize: {
                    value: 0x00010204,
                    description: '' + 0x00010204
                },
                ImageOffset: {
                    value: dataViewBytes.length, // No PREFIX_PADDING_SIZE to align with MP Endian field.
                    description: '' + dataViewBytes.length
                },
                DependentImage1EntryNumber: {
                    value: 0,
                    description: '0'
                },
                DependentImage2EntryNumber: {
                    value: 0,
                    description: '0'
                },
            }
        ]);
    });

    it('should bound the total size of extracted images to a multiple of the buffer size', () => {
        const entryCount = 64;
        const entries = [];
        for (let i = 0; i < entryCount; i++) {
            entries.push({size: 0x7fffffff, offset: 0});
        }
        const dataView = buildMpfDataView(entries, getStringValueFromArray(Array(200).fill(0)));
        const bufferLength = dataView.buffer.byteLength;

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images'].length).to.equal(entryCount);
        let totalImageBytes = 0;
        for (let i = 0; i < tags['Images'].length; i++) {
            totalImageBytes += tags['Images'][i].image.byteLength;
        }
        expect(totalImageBytes).to.be.at.most(8 * bufferLength);
        expect(totalImageBytes).to.be.below(entryCount * bufferLength);
        // The budget saturates on the first entries (each declares the whole
        // file) and later entries get nothing, so the total does not grow with
        // the entry count.
        expect(tags['Images'][entryCount - 1].image.byteLength).to.equal(0);
    });

    it('should read only the first entries of an MPEntry table longer than the image cap', () => {
        const entries = [];
        for (let i = 0; i < MAX_IMAGES + 1; i++) {
            entries.push({dependent1: i});
        }
        const dataView = buildMpfDataView(entries);

        const tags = MpfTags.read(dataView, 0);

        expect(tags['MPEntry'].value).to.have.lengthOf((MAX_IMAGES + 1) * 16);
        expect(tags['Images']).to.have.lengthOf(MAX_IMAGES);
        expect(tags['Images'][MAX_IMAGES - 1]['DependentImage1EntryNumber'].value).to.equal(MAX_IMAGES - 1);
    });

    it('should read every entry of an MPEntry table exactly as long as the image cap', () => {
        const entries = [];
        for (let i = 0; i < MAX_IMAGES; i++) {
            entries.push({dependent1: i});
        }
        const dataView = buildMpfDataView(entries);

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images']).to.have.lengthOf(MAX_IMAGES);
        expect(tags['Images'][MAX_IMAGES - 1]['DependentImage1EntryNumber'].value).to.equal(MAX_IMAGES - 1);
    });

    it('should truncate, not empty, the image where the budget runs out mid-slice', () => {
        // Nine entries each declare the whole file. The first (offset forced to
        // 0) plus seven more at offset 10 exhaust the 8x budget partway through
        // the ninth, which must keep the bytes that still fit rather than being
        // dropped to empty.
        const OFFSET = 10;
        const bufferLength = 200;
        const entries = [{size: 0x7fffffff, offset: 0}];
        for (let i = 1; i < 9; i++) {
            entries.push({size: 0x7fffffff, offset: OFFSET});
        }
        const prefixLength = MP_ENTRY_VALUE_OFFSET + entries.length * 16;
        const trailing = getStringValueFromArray(Array(bufferLength - prefixLength).fill(0x41));
        const dataView = buildMpfDataView(entries, trailing);
        expect(dataView.buffer.byteLength).to.equal(bufferLength);

        const tags = MpfTags.read(dataView, 0);

        const consumedBeforeLast = bufferLength + 7 * (bufferLength - OFFSET);
        const expectedLastLength = 8 * bufferLength - consumedBeforeLast;
        expect(expectedLastLength).to.be.above(0);
        expect(expectedLastLength).to.be.below(bufferLength - OFFSET);
        expect(tags['Images'][8].image.byteLength).to.equal(expectedLastLength);
        expect(tags['Images'][8].image).to.deep.equal(dataView.buffer.slice(OFFSET, OFFSET + expectedLastLength));
    });

    it('should return each image untruncated for a legitimate file with disjoint sub-images', () => {
        const region0 = 100;
        const region1 = 60;
        const region2 = 40;
        const prefixLength = MP_ENTRY_VALUE_OFFSET + 3 * 16;
        const totalLength = prefixLength + region0 + region1 + region2;
        const entries = [
            {size: region0, offset: 0},
            {size: region1, offset: prefixLength + region0},
            {size: region2, offset: prefixLength + region0 + region1},
        ];
        const trailing = getStringValueFromArray(Array(region0 + region1 + region2).fill(0x41));
        const dataView = buildMpfDataView(entries, trailing);
        expect(dataView.buffer.byteLength).to.equal(totalLength);

        const tags = MpfTags.read(dataView, 0, false, false, undefined, undefined, getBase64Image);

        expect(tags['Images'][0].image).to.deep.equal(dataView.buffer.slice(0, region0));
        expect(tags['Images'][1].image).to.deep.equal(dataView.buffer.slice(prefixLength + region0, prefixLength + region0 + region1));
        expect(tags['Images'][2].image).to.deep.equal(dataView.buffer.slice(prefixLength + region0 + region1, totalLength));
        for (let i = 0; i < 3; i++) {
            expect(tags['Images'][i].base64).to.equal(getBase64Image(tags['Images'][i].image));
        }
    });

    it('should read an image size with the top bit set as unsigned and clamp the image to the data', () => {
        const dataView = buildMpfDataView([{size: 0xffffffff, offset: 0}], getStringValueFromArray(Array(100).fill(0x41)));

        const tags = MpfTags.read(dataView, 0, false, false, undefined, undefined, getBase64Image);

        expect(tags['Images'][0].ImageSize).to.deep.equal({value: 4294967295, description: '4294967295'});
        expect(tags['Images'][0].image).to.deep.equal(dataView.buffer);
        expect(tags['Images'][0].base64).to.equal(getBase64Image(tags['Images'][0].image));
    });

    it('should define no base64 property without a base64 helper', () => {
        const dataView = buildMpfDataView([{size: 4, offset: 0}], getStringValueFromArray(Array(100).fill(0x41)));

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images'][0].image.byteLength).to.equal(4);
        expect(Object.keys(tags['Images'][0])).to.not.include('base64');
    });

    it('should read an image offset with the top bit set as unsigned and give an empty image', () => {
        const entries = [
            {size: 0, offset: 0},
            {size: 0x7fffffff, offset: 0xfffffffb},
        ];
        const dataView = buildMpfDataView(entries, getStringValueFromArray(Array(100).fill(0x41)));

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images'][1].ImageOffset).to.deep.equal({value: 4294967291, description: '4294967291'});
        expect(tags['Images'][1].image.byteLength).to.equal(0);
    });

    it('should not let an image offset past the end of the data change the copy budget', () => {
        const entries = [
            {size: 0, offset: 0},
            {size: 0x7fffffff, offset: 0xfffffffb},
        ];
        for (let i = 0; i < 9; i++) {
            entries.push({size: 0x7fffffff, offset: 0});
        }
        const dataView = buildMpfDataView(entries, getStringValueFromArray(Array(100).fill(0x41)));
        const bufferLength = dataView.buffer.byteLength;

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images'].map(({image}) => image.byteLength)).to.deep.equal(
            [0, 0, ...Array(8).fill(bufferLength), 0]
        );
    });

    it('should read the image fields of a little-endian file as unsigned', () => {
        const dataView = getDataView(
            'II\x2a\x00' // Byte order (little-endian) + magic
            + '\x08\x00\x00\x00' // IFD offset
            + '\x01\x00' // Field count
            + '\x02\xb0' // Tag (MPEntry)
            + '\x07\x00' // Tag type (UNDEFINED)
            + '\x20\x00\x00\x00' // Count
            + '\x1a\x00\x00\x00' // Value offset
            + '\x00\x00\x00\x00' // Next IFD

            // Entry #1
            + '\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00'

            // Entry #2
            + '\x00\x00\x03\x20' // Individual Image Attribute
            + '\x01\x02\x03\x84' // Individual Image Size
            + '\x05\x06\x07\x88' // Individual Image Data Offset
            + '\x01\x02' // Dependent Image 1 Entry Number
            + '\x03\x04' // Dependent Image 2 Entry Number
        );

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images']).to.have.lengthOf(2);
        expect(tags['Images'][1].ImageType.value).to.equal(0x30000);
        expect(tags['Images'][1].ImageSize).to.deep.equal({value: 2214789633, description: '2214789633'});
        expect(tags['Images'][1].ImageOffset).to.deep.equal({value: 2282161669, description: '2282161669'});
        expect(tags['Images'][1].DependentImage1EntryNumber).to.deep.equal({value: 513, description: '513'});
        expect(tags['Images'][1].DependentImage2EntryNumber).to.deep.equal({value: 1027, description: '1027'});
    });

    it('should read the missing octets of a truncated last entry as zero', () => {
        const dataView = buildMpfDataView([{}, {size: 0x8001ffff, offset: 0x01020304, dependent1: 5, dependent2: 6}]);
        dataView.setUint32(14, 16 + 6); // Count, ends in the middle of the size of the second entry.

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images']).to.have.lengthOf(2);
        expect(tags['Images'][1].ImageSize).to.deep.equal({value: 2147549184, description: '2147549184'});
        expect(tags['Images'][1].ImageOffset).to.deep.equal({value: 0, description: '0'});
        expect(tags['Images'][1].DependentImage1EntryNumber).to.deep.equal({value: 0, description: '0'});
        expect(tags['Images'][1].DependentImage2EntryNumber).to.deep.equal({value: 0, description: '0'});
    });

    it('should read the image attributes when the top bit is set', () => {
        const dataView = buildMpfDataView([{attributes: 0x80030000}]);

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images'][0].ImageFlags).to.deep.equal({value: [1, 0, 0], description: 'Dependent Parent Image'});
        expect(tags['Images'][0].ImageFormat).to.deep.equal({value: 0, description: 'JPEG'});
        expect(tags['Images'][0].ImageType).to.deep.equal({value: 0x30000, description: 'Baseline MP Primary Image'});
    });

    it('should keep the image size and the image in bounds when MPEntry is not made of octets', () => {
        const dataView = buildMpfDataView(
            [{}, {dependent1: 0xffff, dependent2: 0xffff}],
            getStringValueFromArray(Array(100).fill(0x41))
        );
        dataView.setUint16(12, 9); // Tag type (SLONG)
        dataView.setUint32(14, 8); // Count, the same 32 bytes. The last element is -1.

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images']).to.have.lengthOf(1);
        const imageSize = tags['Images'][0].ImageSize.value;
        expect(imageSize).to.be.within(0, 0xffffffff);
        expect(tags['Images'][0].image.byteLength).to.equal(Math.min(imageSize, dataView.buffer.byteLength));
    });

    it('should slice extracted images relative to the DataView when it has a non-zero byteOffset', () => {
        const image0Size = 8;
        const image1 = '\xa1\xa2\xa3\xa4\xa5\xa6\xa7\xa8';
        const prefixLength = MP_ENTRY_VALUE_OFFSET + 2 * 16;
        const entries = [
            {size: image0Size, offset: 0},
            {size: image1.length, offset: prefixLength}
        ];
        const unpaddedDataView = buildMpfDataView(entries, image1);
        const dataView = getPaddedDataView(new Uint8Array(unpaddedDataView.buffer), 5);

        const tags = MpfTags.read(dataView, 0);

        expect(Array.from(new Uint8Array(tags['Images'][0].image))).to.deep.equal(
            Array.from(new Uint8Array(unpaddedDataView.buffer, 0, image0Size))
        );
        expect(Array.from(new Uint8Array(tags['Images'][1].image))).to.deep.equal(
            Array.from(new Uint8Array(getDataView(image1).buffer))
        );
    });

    it('should bound an extracted image by the DataView, not by the whole buffer', () => {
        const image0Size = 8;
        const declaredSize = 4000;
        const entries = [
            {size: image0Size, offset: 0},
            {size: declaredSize, offset: MP_ENTRY_VALUE_OFFSET + 2 * 16}
        ];
        const unpadded = buildMpfDataView(entries);
        const dataView = getSurroundedDataView(new Uint8Array(unpadded.buffer), 5);

        const tags = MpfTags.read(dataView, 0);

        expect(tags['Images'][1].image.byteLength).to.be.at.most(dataView.byteLength);
        expect(Array.from(new Uint8Array(tags['Images'][1].image))).to.not.include(SURROUNDING_BYTE);
    });

    it('should not throw when the data is too short for the byte order marker', () => {
        // A truncated MPF segment can leave the data offset at (or past) the
        // end of the buffer. Reading the byte order there must not throw.
        const dataView = getDataView('\x00');
        expect(() => MpfTags.read(dataView, 1)).to.not.throw();
        expect(MpfTags.read(dataView, 1)).to.deep.equal({});
    });

    it('should not throw when the byte order marker is invalid', () => {
        // Enough bytes to read, but not a valid II/MM marker (e.g. a truncated
        // segment whose MPF identifier is followed by unrelated bytes).
        const dataView = getDataView('\xff\xff\xff\xff');
        expect(() => MpfTags.read(dataView, 0)).to.not.throw();
        expect(MpfTags.read(dataView, 0)).to.deep.equal({});
    });

    it('should decode MPEntry empty and give no images when the passed budget is used up', () => {
        const dataView = buildMpfDataView([{size: 8, offset: 0}, {size: 8, offset: 0}]);

        const tags = MpfTags.read(dataView, 0, false, false, undefined, {remaining: 0, ifdEntriesRemaining: 1000});

        expect(tags['MPEntry'].value).to.deep.equal([]);
        expect(tags['Images']).to.deep.equal([]);
    });

    it('should draw MPEntry from a passed decoded-value budget', () => {
        const dataView = buildMpfDataView([{size: 8, offset: 0}, {size: 8, offset: 0}]);
        const valueBudget = {remaining: 100, ifdEntriesRemaining: 1000};

        const tags = MpfTags.read(dataView, 0, false, false, undefined, valueBudget);

        expect(tags['MPEntry'].value).to.have.lengthOf(2 * 16);
        expect(tags['Images']).to.have.lengthOf(2);
        expect(valueBudget.remaining).to.equal(100 - 2 * 16);
    });
});

// A big-endian MPF block with a single MPEntry tag (0xb002, type UNDEFINED)
// whose value holds `entries.length` 16-byte records. The TIFF header (4) plus
// the IFD offset field (4) plus the IFD itself (field count 2 + one 12-byte
// field + 4-byte next-IFD pointer = 18) put the MPEntry value at offset 26
// (MP_ENTRY_VALUE_OFFSET). Reading with `dataOffset` 0 makes getImageOffset
// return each entry's raw offset (or 0 for the first entry). Optional
// `trailing` bytes extend the buffer.
function buildMpfDataView(entries, trailing = '') {
    const entriesBytes = entries.map(buildMpEntry).join('');
    const ifd =
        '\x00\x01' // Field count
        + '\xb0\x02' // Tag (MPEntry)
        + '\x00\x07' // Tag type (UNDEFINED)
        + getByteStringFromNumber(entries.length * 16, 4) // Count
        + getByteStringFromNumber(MP_ENTRY_VALUE_OFFSET, 4) // Value offset
        + '\x00\x00\x00\x00'; // Next IFD
    const header =
        '\x4d\x4d\x00\x2a' // Byte order (big-endian) + magic
        + '\x00\x00\x00\x08' // IFD offset
        + ifd;
    return getDataView(header + entriesBytes + trailing);
}

function buildMpEntry(entry) {
    return getByteStringFromNumber((entry.attributes || 0) >>> 0, 4)
        + getByteStringFromNumber((entry.size || 0) >>> 0, 4)
        + getByteStringFromNumber((entry.offset || 0) >>> 0, 4)
        + getByteStringFromNumber((entry.dependent1 || 0) >>> 0, 2)
        + getByteStringFromNumber((entry.dependent2 || 0) >>> 0, 2);
}

// getPaddedDataView leaves the window ending where the buffer ends, so an
// over-read past the end cannot show up. This one surrounds the window.
function getSurroundedDataView(bytes, pad) {
    const buffer = new ArrayBuffer(pad + bytes.length + SURROUNDING_SIZE);
    const view = new Uint8Array(buffer);
    view.fill(SURROUNDING_BYTE);
    view.set(bytes, pad);
    return new DataView(buffer, pad, bytes.length);
}

function getPaddedDataView(bytes, pad) {
    const buffer = new ArrayBuffer(pad + bytes.length);
    const view = new Uint8Array(buffer);
    view.fill(0x99, 0, pad);
    view.set(bytes, pad);
    return new DataView(buffer, pad);
}
