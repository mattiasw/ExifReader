/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {brotliDecompressSync, inflateSync} from 'node:zlib';
import {expect} from 'chai';
import {DOMParser as XmldomParser} from '@xmldom/xmldom';
import * as Core from '../../../src/composable/core.js';
import {createReader, errors, tagFilter} from '../../../src/composable/core.js';
import {GROUP_BRAND, FORMAT_BRAND} from '../../../src/composable/brand.js';
import Composition from '../../../src/composable/composition.js';
import * as ExifReader from '../../../src/exif-reader.js';
import Errors from '../../../src/errors.js';
import ImageHeader from '../../../src/image-header.js';
import {allFormats, tiff, jpeg, png, jxl, xml} from '../../../src/composable/formats.js';
import {file, jpegHeader} from '../../../src/composable/formats/jpeg.js';
import {
    allGroups, exif, iptc, xmp, icc, photoshop, mpf, canon, pentax, makerNotes, gps, composite, thumbnail,
} from '../../../src/composable/groups.js';
import {DateTime, DateTimeOriginal, DateTimeDigitized, GPSLatitude, GPSLongitude, WhiteBalance, InteroperabilityIndex, LearningOptOutIn, ImageTitle, Make as MakeTag} from '../../../src/composable/tags/exif.js';
import {ByLine, Headline, CodedCharacterSet, Keywords, SubLocation, DateCreated} from '../../../src/composable/tags/iptc.js';
import {exifBlockReader} from '../../../src/composable/exif-block-reader.js';
import {iptcBlockReader} from '../../../src/composable/iptc-block-reader.js';
import {createTagFilter} from '../../../src/tag-filter.js';
import {getDataView, getByteStringFromNumber, swapProperties} from '../test-utils.js';
import {
    ascii,
    rationals,
    bytes as byteValues,
    undefinedBytes,
    getIptcDatasets,
    getNaaBlock,
    getIptcSegment,
    getIptcRawProfile,
    headline,
    getPhotoshopResource,
    getIccProfile,
    canonMakerNote,
    getTiff,
    getJpeg,
    getSof0Segment,
    getJfifSegment,
    getMpfSegment,
    getExifSegment,
    getXmpSegment,
    getXmpPacket,
    TAG_MAKE,
    TAG_MODEL,
    TAG_APPLICATION_NOTES,
    TAG_IPTC_NAA,
    TAG_IMAGE_SOURCE_DATA,
    TAG_PHOTOSHOP_SETTINGS,
    TAG_ICC_PROFILE,
    TAG_FOCAL_LENGTH_IN_35MM_FILM,
    TAG_CANON_LENS_MODEL,
    TAG_GPS_LATITUDE_REF,
    TAG_GPS_LATITUDE,
    TAG_GPS_LONGITUDE_REF,
    TAG_GPS_LONGITUDE,
    TAG_FOCAL_LENGTH,
    TAG_FOCAL_PLANE_X_RESOLUTION,
    TAG_FOCAL_PLANE_Y_RESOLUTION,
    TAG_FOCAL_PLANE_RESOLUTION_UNIT,
    rational,
    short,
    getPng,
    getTextChunk,
    getZtxtChunk,
    getIccpChunk,
    deflate,
    getExifChunk,
    getExifRawProfile,
    getXmpChunk,
    getJxl,
    getBrobBox,
    getXmlBox,
    getJxlcBox,
} from '../loadview-inventory-images.js';

const IMAGES_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'images');
const SRC_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'src');
const TRACKED_IMAGES = [
    'test-brotli.jxl',
    'test-iptc.jpg',
    'test-issue-608-truncated-exif-tiff-dos.jpg',
    'test-maker-note-canon.jpg',
    'test-maker-note-pentax.jpg',
    'test-no-meta-data.heic',
    'test-xmp-utf8.jpg',
    'test.avif',
    'test.gif',
    'test.heic',
    'test.jpg',
    'test.jxl',
    'test.png',
    'test.tiff',
];
const FORMATS_BUT_XML = allFormats.filter((format) => format !== xml);
const WHITE_BALANCE_ID = 0xa403;
const WHITE_BALANCE_ALIAS_ID = 0xfe4e;
const TAG_DATE_TIME = 0x0132;
const TAG_DATE_TIME_ORIGINAL = 0x9003;
const TAG_PIXEL_X_DIMENSION = 0xa002;
const TAG_PIXEL_Y_DIMENSION = 0xa003;
const THUMBNAIL_IMAGE = '\xff\xd8thumb\xff\xd9';
const JPEG = getJpeg(
    getSof0Segment(),
    getJfifSegment(),
    getExifSegment(getTiff({
        ifd0: [ascii(TAG_MAKE, 'Canon'), ascii(TAG_MODEL, 'Model'), ascii(TAG_DATE_TIME, '2020:01:01 00:00:00')],
        exifIfd: [canonMakerNote([ascii(TAG_CANON_LENS_MODEL, 'canon lens')])],
        gpsIfd: [ascii(TAG_GPS_LATITUDE_REF, 'N'), rationals(TAG_GPS_LATITUDE, [[1, 1], [0, 1], [0, 1]])],
        thumbnail: {image: THUMBNAIL_IMAGE},
    })),
    getXmpSegment(getXmpPacket({Title: 'xmp'}))
);
const XMP_SIDECAR = '<?xpacket begin=""?>' + getXmpPacket({Title: 'xmp'}) + '<?xpacket end="w"?>';
const NOISE = '-'.repeat(32);
const COMPOSITE_TAG_NAMES = ['FocalLength35efl', 'ScaleFactorTo35mmEquivalent', 'FieldOfView'];
const GROUPS_MESSAGE = 'the groups are exif, iptc, xmp, icc, photoshop, makerNotes, mpf, file, jfif, png, riff, gif, gps, composite and thumbnail';
const DOM_PARSER_OPTION_MESSAGE = 'reader.load: the domParser option is not supported: pass domParser to createReader';
const DECOMPRESS_OPTION_MESSAGE = 'reader.load: the decompress option is not supported: pass decompress to createReader';
const UNKNOWN_COMPRESSION_TEXT = '<text using unknown compression>';
const BOOLEAN_OPTIONS = ['expanded', 'includeUnknown', 'computed', 'includeOffsets'];
const INPUT_MESSAGE = 'reader.load: data must be an ArrayBuffer, a SharedArrayBuffer, a DataView, a typed array such as Uint8Array or a Node Buffer, or a Blob or File';

describe('composable/core', () => {
    const restores = [];

    afterEach(() => {
        while (restores.length > 0) {
            restores.pop()();
        }
    });

    describe('createReader', () => {
        it('should export createReader, errors and tagFilter, with no default export', () => {
            expect(Object.keys(Core).sort()).to.deep.equal(['createReader', 'errors', 'tagFilter']);
        });

        it('should return an object with a load function', () => {
            const reader = createReader({formats: [jpeg]});

            expect(Object.keys(reader)).to.deep.equal(['load']);
            expect(reader.load).to.be.a('function');
        });

        it('should need formats', () => {
            const message = 'createReader: formats must be an array of values imported from \'exifreader/formats\'';
            expect(() => createReader()).to.throw(TypeError, message);
            expect(() => createReader(null)).to.throw(TypeError, message);
            expect(() => createReader({})).to.throw(TypeError, message);
            expect(() => createReader({formats: jpeg})).to.throw(TypeError, message);
        });

        it('should need at least one format', () => {
            const message = 'createReader: formats must hold at least one value imported from \'exifreader/formats\'';
            expect(() => createReader({formats: []})).to.throw(TypeError, message);
            expect(() => createReader({formats: [], groups: [exif]})).to.throw(TypeError, message);
            expect(() => createReader({formats: [], tags: [DateTime]})).to.throw(TypeError, message);
            expect(() => createReader({formats: [jpeg], groups: [], tags: []})).to.not.throw();
        });

        it('should need groups to be an array when given', () => {
            const message = 'createReader: groups must be an array of values imported from \'exifreader/groups\'';
            expect(() => createReader({formats: [jpeg], groups: exif})).to.throw(TypeError, message);
            expect(() => createReader({formats: [jpeg], groups: null})).to.throw(TypeError, message);
        });

        it('should need tags to be an array when given', () => {
            const message = 'createReader: tags must be an array of values imported from \'exifreader/tags/exif\' or \'exifreader/tags/iptc\'';
            expect(() => createReader({formats: [jpeg], tags: DateTime})).to.throw(TypeError, message);
            expect(() => createReader({formats: [jpeg], tags: null})).to.throw(TypeError, message);
        });

        it('should reject a key that is not formats, groups, tags, tagFilter, domParser or decompress', () => {
            expect(() => createReader({formats: [jpeg], group: [exif]}))
                .to.throw(TypeError, 'createReader: unknown key \'group\': the keys are formats, groups, tags, tagFilter, domParser and decompress');
            expect(() => createReader(Object.create({formats: [jpeg], tag: [DateTime]})))
                .to.throw(TypeError, 'createReader: unknown key \'tag\': the keys are formats, groups, tags, tagFilter, domParser and decompress');
            expect(() => createReader({formats: [jpeg], filter: tagFilter}))
                .to.throw(TypeError, 'createReader: unknown key \'filter\': the keys are formats, groups, tags, tagFilter, domParser and decompress');
        });

        it('should need tagFilter to be the tag filter when given', () => {
            const message = 'createReader: tagFilter must be the tagFilter imported from \'exifreader/core\'';
            const copy = Object.assign({}, tagFilter);
            for (const value of [null, {}, true, exif, jpeg, createTagFilter, tagFilter.createTagFilter, {brand: GROUP_BRAND}, {brand: FORMAT_BRAND}]) {
                expect(() => createReader({formats: [jpeg], tagFilter: value}), String(value)).to.throw(TypeError, message);
            }
            expect(() => createReader({formats: [jpeg], tagFilter: copy})).to.not.throw();
        });

        it('should need domParser to be a DOM parser when given', () => {
            const message = 'createReader: domParser must be a DOM parser, an object with a parseFromString method';
            for (const value of [null, {}, 42, 'x', true, false, 0, '', {parseFromString: 'x'}, XmldomParser]) {
                expectCreateReaderError({formats: [jpeg], domParser: value}, message, String(value));
            }
            expect(() => createReader({formats: [jpeg], domParser: new XmldomParser()})).to.not.throw();
            expect(() => createReader({formats: [jpeg], domParser: {parseFromString: () => undefined}})).to.not.throw();
        });

        it('should check domParser after tagFilter and the tables', () => {
            expect(() => createReader({formats: [{}], domParser: null}))
                .to.throw(TypeError, 'createReader: formats[0] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [jpeg], tagFilter: null, domParser: null}))
                .to.throw(TypeError, 'createReader: tagFilter must be the tagFilter imported from \'exifreader/core\'');
        });

        it('should need decompress to be an object when given', () => {
            const message = 'createReader: decompress must be an object with brotli, deflate and maxDecompressedSize';
            for (const value of [null, [], () => undefined, 'x', 42, true, new Map()]) {
                expectCreateReaderError({formats: [jpeg], decompress: value}, message, String(value));
            }
        });

        it('should reject a decompress key that is not brotli, deflate or maxDecompressedSize', () => {
            const cases = [
                [{maxDecompressSize: 1}, 'maxDecompressSize'],
                [{gzip: () => undefined}, 'gzip'],
                [Object.create({bogus: 1}), 'bogus'],
            ];
            for (const [decompress, key] of cases) {
                expectCreateReaderError(
                    {formats: [jpeg], decompress},
                    'createReader: decompress has no key \'' + key + '\': the keys are brotli, deflate and maxDecompressedSize',
                    key
                );
            }
        });

        it('should need decompress.brotli and decompress.deflate to be functions when given', () => {
            for (const field of ['brotli', 'deflate']) {
                for (const value of [42, 'x', {}, null]) {
                    expectCreateReaderError(
                        {formats: [jpeg], decompress: {[field]: value}},
                        'createReader: decompress.' + field + ' must be a function',
                        field + ' ' + String(value)
                    );
                }
            }
        });

        it('should need decompress.maxDecompressedSize to be a number of bytes, zero or more', () => {
            const message = 'createReader: decompress.maxDecompressedSize must be a number of bytes, zero or more';
            for (const value of [NaN, -1, -Infinity, '1024', null]) {
                expectCreateReaderError({formats: [jpeg], decompress: {maxDecompressedSize: value}}, message, String(value));
            }
        });

        it('should take decompress left out, undefined or with its fields left out', () => {
            const values = [
                undefined,
                {},
                {brotli: undefined},
                {maxDecompressedSize: 0},
                {maxDecompressedSize: -0},
                {maxDecompressedSize: Infinity},
                {brotli: () => undefined, deflate: () => undefined, maxDecompressedSize: 1024},
            ];
            expect(() => createReader({formats: [png], groups: [icc]})).to.not.throw();
            for (const decompress of values) {
                expect(() => createReader({formats: [png], groups: [icc], decompress}), JSON.stringify(decompress)).to.not.throw();
            }
            expect(() => createReader({formats: [jpeg], decompress: {maxDecompressedSize: 1024}})).to.not.throw();
        });

        it('should check decompress after domParser, tagFilter and the tables', () => {
            expect(() => createReader({formats: [{}], decompress: null}))
                .to.throw(TypeError, 'createReader: formats[0] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [jpeg], tagFilter: null, decompress: null}))
                .to.throw(TypeError, 'createReader: tagFilter must be the tagFilter imported from \'exifreader/core\'');
            expect(() => createReader({formats: [jpeg], domParser: null, decompress: null}))
                .to.throw(TypeError, 'createReader: domParser must be a DOM parser, an object with a parseFromString method');
        });

        it('should check the decompress keys before the decompress fields', () => {
            expect(() => createReader({formats: [jpeg], decompress: {brotli: 42, gzip: 1}}))
                .to.throw(TypeError, 'createReader: decompress has no key \'gzip\': the keys are brotli, deflate and maxDecompressedSize');
        });

        it('should check tagFilter after the tables', () => {
            expect(() => createReader({formats: [{}], tagFilter: null}))
                .to.throw(TypeError, 'createReader: formats[0] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [jpeg], tags: [{}], tagFilter: null}))
                .to.throw(TypeError, 'createReader: tags[0] is not a value imported from \'exifreader/tags/exif\' or \'exifreader/tags/iptc\'');
        });

        it('should check the arrays before their elements', () => {
            expect(() => createReader({formats: [{}], groups: exif}))
                .to.throw(TypeError, 'createReader: groups must be an array of values imported from \'exifreader/groups\'');
            expect(() => createReader({formats: [jpeg], groups: [{}], tags: DateTime}))
                .to.throw(TypeError, 'createReader: tags must be an array of values imported from \'exifreader/tags/exif\' or \'exifreader/tags/iptc\'');
        });

        it('should name the first format that was not imported from the formats', () => {
            expect(() => createReader({formats: [{}, jpeg]}))
                .to.throw(TypeError, 'createReader: formats[0] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [jpeg, tiff, undefined, {}]}))
                .to.throw(TypeError, 'createReader: formats[2] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [jpeg, file]}))
                .to.throw(TypeError, 'createReader: formats[1] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [jpegHeader]}))
                .to.throw(TypeError, 'createReader: formats[0] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [exif]}))
                .to.throw(TypeError, 'createReader: formats[0] is not a value imported from \'exifreader/formats\'');
            expect(() => createReader({formats: [{header: jpeg.header, readers: jpeg.readers}]}))
                .to.throw(TypeError, 'createReader: formats[0] is not a value imported from \'exifreader/formats\'');
        });

        it('should name the first group that was not imported from the groups', () => {
            expect(() => createReader({formats: [jpeg], groups: [null]}))
                .to.throw(TypeError, 'createReader: groups[0] is not a value imported from \'exifreader/groups\'');
            expect(() => createReader({formats: [jpeg], groups: [exif, iptc, jpeg]}))
                .to.throw(TypeError, 'createReader: groups[2] is not a value imported from \'exifreader/groups\'');
            expect(() => createReader({formats: [jpeg], groups: [file]}))
                .to.throw(TypeError, 'createReader: groups[0] is not a value imported from \'exifreader/groups\'');
        });

        it('should accept the generated Exif and IPTC tag descriptors', () => {
            expect(() => createReader({formats: [jpeg], tags: [DateTime, WhiteBalance, GPSLatitude, InteroperabilityIndex]})).to.not.throw();
            expect(() => createReader({formats: [jpeg], tags: [ByLine, Headline]})).to.not.throw();
            expect(() => createReader({formats: [jpeg], groups: [iptc], tags: [DateTime, ByLine]})).to.not.throw();
        });

        it('should name the first tag that is not an Exif or IPTC tag descriptor', () => {
            const invalidTags = [
                null,
                'DateTime',
                TAG_DATE_TIME,
                {...DateTime, name: undefined},
                {...DateTime, ids: TAG_DATE_TIME},
                {...DateTime, ids: '0132'},
                {...DateTime, ids: {length: 1, every: () => true}},
                {...DateTime, ids: []},
                {...DateTime, ids: ['0x0132']},
                {...DateTime, ids: [TAG_DATE_TIME, 'x']},
                {...DateTime, group: undefined},
                {...DateTime, group: 'iptc'},
                {...DateTime, dictionary: undefined},
                {...DateTime, dictionary: 'iptc'},
                {...DateTime, dictionary: '1st'},
                {...DateTime, reader: undefined},
                {...DateTime, reader: {}},
                {...DateTime, reader: {createParseOnlyGroup: () => ({})}},
                {...DateTime, reader: {isDescriptor: () => true}},
                {...DateTime, reader: iptcBlockReader},
                {...ByLine, group: 'exif'},
                {...ByLine, group: 'mpf'},
                {...ByLine, dictionary: '0th'},
                {...ByLine, reader: exifBlockReader},
            ];
            for (const tag of invalidTags) {
                expect(() => createReader({formats: [jpeg], tags: [DateTime, tag]}), JSON.stringify(tag))
                    .to.throw(TypeError, 'createReader: tags[1] is not a value imported from \'exifreader/tags/exif\' or \'exifreader/tags/iptc\'');
            }
        });

        it('should create a reader for groups whose emission graph has a cycle, and load with it', async () => {
            const groups = [getGroup('a', ['b']), getGroup('b', ['a'])];

            const reader = createReader({formats: [jpeg], groups});

            expect(await reader.load(getDataView(JPEG))).to.be.an('object');
        });

        it('should compose a second time only when tags or groups add a parse-only group', () => {
            const createComposition = Composition.createComposition;
            const compositions = [];
            restores.push(swapProperties(Composition, {createComposition: (tables) => {
                compositions.push(tables.groups.map((group) => group.key));
                return createComposition(tables);
            }}));

            createReader({formats: [jpeg], groups: [exif]});
            createReader({formats: [jpeg], groups: [exif, iptc], tags: [DateTime, ByLine]});
            createReader({formats: [jpeg], tags: [ByLine]});
            createReader({formats: [jpeg], groups: [exif], tags: [ByLine]});

            expect(compositions).to.deep.equal([
                ['exif'],
                ['exif', 'iptc'],
                [],
                ['iptc', 'exif'],
                ['exif'],
                ['exif', 'iptc'],
            ]);
        });

        describe('with values from separately bundled copies of the library', function () {
            // The hooks create and remove several hundred files, which takes seconds on a Windows runner.
            this.timeout(30000);

            let copiesPath;
            let copied;

            before(async () => {
                copiesPath = fs.mkdtempSync(path.join(os.tmpdir(), 'exifreader-bundled-subpaths-'));
                copied = {
                    formats: await importFromCopy(copiesPath, 'formats', 'composable/formats.js'),
                    groups: await importFromCopy(copiesPath, 'groups', 'composable/groups.js'),
                    exifTags: await importFromCopy(copiesPath, 'tags-exif', 'composable/tags/exif.js'),
                    iptcTags: await importFromCopy(copiesPath, 'tags-iptc', 'composable/tags/iptc.js'),
                    core: await importFromCopy(copiesPath, 'core', 'composable/core.js'),
                };
            });

            after(() => {
                fs.rmSync(copiesPath, {recursive: true, force: true});
            });

            it('should read as one module graph does with formats, groups and tagFilter from other copies', async () => {
                const domParser = new XmldomParser();
                const reader = createReader({
                    formats: copied.formats.allFormats,
                    groups: copied.groups.allGroups,
                    tagFilter: copied.core.tagFilter,
                    domParser,
                });
                const expectedReader = createReader({formats: allFormats, groups: allGroups, tagFilter, domParser});

                await expectSameTagsForTrackedImages(reader, expectedReader);
            });

            it('should read as one module graph does with only tags from other copies', async () => {
                const domParser = new XmldomParser();
                const reader = createReader({
                    formats: copied.formats.allFormats,
                    tags: [copied.exifTags.DateTimeDigitized, copied.iptcTags.SubLocation, copied.iptcTags.DateCreated],
                    domParser,
                });
                const expectedReader = createReader({formats: allFormats, tags: [DateTimeDigitized, SubLocation, DateCreated], domParser});

                await expectSameTagsForTrackedImages(reader, expectedReader);
            });

            it('should read as one module graph does with every group but exif from one copy and an Exif tag from another', async () => {
                const domParser = new XmldomParser();
                const reader = createReader({
                    formats: copied.formats.allFormats,
                    groups: copied.groups.allGroups.filter((group) => group !== copied.groups.exif),
                    tags: [copied.exifTags.DateTimeDigitized],
                    domParser,
                });
                const expectedReader = createReader({
                    formats: allFormats,
                    groups: allGroups.filter((group) => group !== exif),
                    tags: [DateTimeDigitized],
                    domParser,
                });

                await expectSameTagsForTrackedImages(reader, expectedReader);
            });

            it('should reject input no format of another copy recognizes with an UnsupportedFormatError', async () => {
                const domParser = new XmldomParser();
                const bytes = fs.readFileSync(path.join(IMAGES_PATH, 'test-not-an-image.txt'));
                const reader = createReader({formats: copied.formats.allFormats, domParser});
                const expectedReader = createReader({formats: allFormats, domParser});

                const error = await getRejection(reader.load(bytes));
                const expectedError = await getRejection(expectedReader.load(bytes));

                expect(error.name).to.equal('UnsupportedFormatError');
                expect(error.message).to.equal(expectedError.message);
            });
        });
    });

    describe('errors', () => {
        it('should export UnsupportedFormatError and not MetadataMissingError', () => {
            expect(Object.keys(errors)).to.deep.equal(['UnsupportedFormatError']);
            expect(errors.UnsupportedFormatError).to.equal(Errors.UnsupportedFormatError);
        });
    });

    describe('load', () => {
        const filteredAllReader = createReader({formats: allFormats, groups: allGroups, tagFilter, domParser: new XmldomParser()});
        const exifReader = createReader({formats: FORMATS_BUT_XML, groups: [exif, thumbnail]});

        it('should return a promise and not throw for any input or options', async () => {
            for (const groups of [[xmp], [exif]]) {
                const reader = createReader({formats: [jpeg], groups});
                const calls = [
                    () => reader.load(),
                    () => reader.load(null, null),
                    () => reader.load('', 1),
                    () => reader.load(getDataView(NOISE), {async: true}),
                    () => reader.load(getDataView(JPEG), {length: 1}),
                    () => reader.load({arrayBuffer: () => {
                        throw new Error('read');
                    }, slice: sliceStub, size: 0}),
                ];
                for (const call of calls) {
                    let result;
                    expect(() => {
                        result = call();
                    }).to.not.throw();
                    expect(result).to.be.an.instanceof(Promise);
                    await result.catch(() => undefined);
                }
            }
        });

        it('should say that a Promise is required on a runtime without one', () => {
            restores.push(swapProperties(globalThis, {Promise: undefined}));

            expect(() => exifReader.load(getDataView(JPEG))).to.throw(Error, 'Promise is required');
        });

        describe('the output shape', () => {
            const groupedReader = createReader({formats: [jpeg], groups: [exif]});

            it('should group the tags by default', async () => {
                const tags = await groupedReader.load(getDataView(JPEG));

                expect(tags).to.deep.equal(await groupedReader.load(getDataView(JPEG), {expanded: true}));
                expect(tags.file.FileType.value).to.equal('jpeg');
                expect(tags.exif.Make.description).to.equal('Canon');
                expect(tags.FileType).to.equal(undefined);
            });

            it('should give the flat tags of the default entry when expanded is false', async () => {
                const expected = await ExifReader.load(getDataView(JPEG), {async: true, includeTags: {file: true, jfif: true, exif: true}});
                expect(expected.Make.description).to.equal('Canon');

                expect(await groupedReader.load(getDataView(JPEG), {expanded: false})).to.deep.equal(expected);
            });

            it('should give the offsets with includeOffsets alone', async () => {
                const tags = await groupedReader.load(getDataView(JPEG), {includeOffsets: true});

                expect(tags.metadataRange.blocks.map((block) => block.type)).to.deep.equal(['file', 'jfif', 'exif']);
            });

            describe('a group with no entry of its own', () => {
                const INCLUDE_DATE_TIME_ORIGINAL = {file: true, jfif: true, exif: ['DateTimeOriginal']};
                const dateTimeOriginalReader = createReader({formats: [jpeg], tags: [DateTimeOriginal]});

                it('should leave out a group composed by tags that finds none', async () => {
                    const tags = await dateTimeOriginalReader.load(getDataView(JPEG));

                    expect(tags.exif).to.equal(undefined);
                    expect(tags.file.FileType.value).to.equal('jpeg');
                });

                it('should leave out a whole group that is empty', async () => {
                    const bytes = getJpeg(getSof0Segment(), getExifSegment(getTiff({ifd0: []})));

                    const tags = await groupedReader.load(getDataView(bytes));

                    expect(tags.exif).to.equal(undefined);
                    expect(tags.file.FileType.value).to.equal('jpeg');
                });

                it('should give no exif key for a Brotli Exif box whose TIFF has no tags', async () => {
                    const bytes = getJxl(getBrobBox('Exif', '\x00\x00\x00\x00' + getTiff({ifd0: []})), getJxlcBox());

                    const tags = await createReader({formats: [jxl], groups: [exif]}).load(getDataView(bytes));

                    expect(Object.keys(tags)).to.deep.equal(['file']);
                });

                it('should leave out the icc group of an unsupported iCCP compression method', async () => {
                    const bytes = getPng(getIccpChunk('icc', 1, deflate(getIccProfile('ICCP'))));

                    const tags = await createReader({formats: [png], groups: [icc]}).load(getDataView(bytes));

                    expect(tags.icc).to.equal(undefined);
                });

                it('should keep a group that holds one tag', async () => {
                    const bytes = getJpeg(getSof0Segment(), getExifSegment(getTiff({
                        ifd0: [ascii(TAG_MAKE, 'Canon')],
                        exifIfd: [ascii(TAG_DATE_TIME_ORIGINAL, '2020:01:01 00:00:00')],
                    })));

                    const tags = await dateTimeOriginalReader.load(getDataView(bytes));

                    expect(Object.keys(tags.exif)).to.deep.equal(['DateTimeOriginal']);
                });

                it('should keep a group whose entries are not tags', async () => {
                    const tags = await createReader({formats: [jpeg], groups: [thumbnail]}).load(getDataView(JPEG));

                    expect(Object.keys(tags.thumbnail)).to.include('image');
                });

                it('should keep metadataRange', async () => {
                    const tags = await dateTimeOriginalReader.load(getDataView(JPEG), {includeOffsets: true});

                    expect(tags.exif).to.equal(undefined);
                    expect(tags.metadataRange.blocks.map((block) => block.type)).to.deep.equal(['file', 'jfif', 'exif']);
                });

                it('should not change the flat result', async () => {
                    const expected = await ExifReader.load(getDataView(JPEG), {async: true, includeTags: INCLUDE_DATE_TIME_ORIGINAL});

                    expect(await dateTimeOriginalReader.load(getDataView(JPEG), {expanded: false})).to.deep.equal(expected);
                });

                it('should leave the default entry with its empty group', async () => {
                    const options = {async: true, expanded: true, includeTags: INCLUDE_DATE_TIME_ORIGINAL};

                    const standard = await ExifReader.load(getDataView(JPEG), options);

                    expect(standard.exif).to.deep.equal({});
                    expect((await dateTimeOriginalReader.load(getDataView(JPEG))).exif).to.equal(undefined);
                });
            });
        });

        it('should reject data that is not bytes or a Blob with a TypeError naming the accepted types', async () => {
            const inputs = [
                'https://example.com/image.jpg',
                new URL('https://example.com/image.jpg'),
                new Response(new Uint8Array(4)),
                null,
                undefined,
                {},
                42,
            ];
            for (const input of inputs) {
                await expectRejection(exifReader.load(input), INPUT_MESSAGE, String(input));
            }
        });

        it('should pass on an error from turning bytes into a view that is not a TypeError', async () => {
            const bytes = {
                get buffer() {
                    throw new RangeError('buffer');
                },
            };

            const error = await getRejection(exifReader.load(bytes));

            expect(error).to.be.an.instanceof(RangeError);
            expect(error.message).to.equal('buffer');
        });

        it('should read a Blob as its bytes', async () => {
            const bytes = getBytes(JPEG);

            expect(await exifReader.load(new Blob([bytes]), {expanded: true})).to.deep.equal(await exifReader.load(bytes.buffer, {expanded: true}));
        });

        it('should read a Blob-like object whose arrayBuffer returns the bytes directly', async () => {
            const bytes = getBytes(JPEG);
            const blobLike = {arrayBuffer: () => bytes.buffer, slice: sliceStub, size: bytes.length};

            expect((await exifReader.load(blobLike)).exif.Make.description).to.equal('Canon');
        });

        it('should not take an object with only some of the Blob shape for a Blob', async () => {
            const bytes = getBytes(JPEG);
            const shapes = [
                {arrayBuffer: () => Promise.resolve(bytes.buffer), size: bytes.length},
                {arrayBuffer: () => Promise.resolve(bytes.buffer), slice: sliceStub},
                {arrayBuffer: bytes.buffer, slice: sliceStub, size: bytes.length},
            ];
            for (const shape of shapes) {
                expect((await getRejection(exifReader.load(shape))).message).to.equal(INPUT_MESSAGE);
            }
        });

        it('should pass on the rejection of a Blob read', async () => {
            const blobLike = {arrayBuffer: () => Promise.reject(new Error('read failed')), slice: sliceStub, size: 1};

            expect((await getRejection(exifReader.load(blobLike))).message).to.equal('read failed');
        });

        it('should read only the window of a typed array into a larger buffer', async () => {
            const bytes = getBytes(JPEG);
            const pool = new Uint8Array(bytes.length + 40);
            pool.fill(0xff);
            pool.set(bytes, 16);

            const tags = await exifReader.load(new Uint8Array(pool.buffer, 16, bytes.length), {expanded: true});

            expect(tags).to.deep.equal(await exifReader.load(bytes.buffer, {expanded: true}));
            expect(tags.thumbnail.image.byteLength).to.equal(THUMBNAIL_IMAGE.length);
            expect(tags).to.not.have.property('Thumbnail');
        });

        it('should reject options that are not an object', async () => {
            for (const options of [null, 'expanded', true, 1]) {
                await expectRejection(exifReader.load(getDataView(JPEG), options), 'reader.load: options must be an object', String(options));
            }
        });

        it('should reject the async option whatever its value', async () => {
            for (const async of [true, false, undefined]) {
                await expectRejection(exifReader.load(getDataView(JPEG), {async}), 'reader.load: the async option is not supported: load always returns a Promise', String(async));
            }
        });

        it('should reject the length option', async () => {
            await expectRejection(exifReader.load(getDataView(JPEG), {length: 100}), 'reader.load: the length option is not supported: to read the first bytes of a Blob or File, pass blob.slice(0, length)');
        });

        it('should reject the domParser option whatever its value', async () => {
            for (const domParser of [new XmldomParser(), undefined, null, {}, 42]) {
                await expectRejection(exifReader.load(getDataView(JPEG), {domParser}), DOM_PARSER_OPTION_MESSAGE, String(domParser));
            }
        });

        it('should reject the decompress option whatever its value', async () => {
            for (const decompress of [{}, undefined, null, 42, {maxDecompressedSize: 1}]) {
                await expectRejection(exifReader.load(getDataView(JPEG), {decompress}), DECOMPRESS_OPTION_MESSAGE, String(decompress));
            }
        });

        it('should reject an unknown option by name', async () => {
            await expectRejection(exifReader.load(getDataView(JPEG), {expanded: true, includeUnkown: true}), 'reader.load: unknown option \'includeUnkown\'');
        });

        it('should reject an option carried by the prototype of options', async () => {
            const cases = [
                [Object.create({async: false}), 'reader.load: the async option is not supported: load always returns a Promise'],
                [Object.create({length: 5}), 'reader.load: the length option is not supported: to read the first bytes of a Blob or File, pass blob.slice(0, length)'],
                [Object.create({domParser: new XmldomParser()}), DOM_PARSER_OPTION_MESSAGE],
                [Object.create({decompress: {}}), DECOMPRESS_OPTION_MESSAGE],
                [Object.create({bogus: 1}), 'reader.load: unknown option \'bogus\''],
                [Object.create({expanded: 0}), getBooleanOptionMessage('expanded')],
            ];
            for (const [options, message] of cases) {
                await expectRejection(exifReader.load(getDataView(JPEG), options), message, message);
            }
        });

        describe('a boolean option', () => {
            it('should reject a value that is not true, false or undefined, without throwing', async () => {
                for (const option of BOOLEAN_OPTIONS) {
                    for (const value of [0, 1, 'false', '', null]) {
                        let result;
                        expect(() => {
                            result = exifReader.load(getDataView(JPEG), {[option]: value});
                        }).to.not.throw();
                        expect(result).to.be.an.instanceof(Promise);
                        await expectRejection(result, getBooleanOptionMessage(option), option + ' ' + JSON.stringify(value));
                    }
                }
            });

            it('should accept undefined and an absent key as before', async () => {
                const expected = await exifReader.load(getDataView(JPEG));

                for (const option of BOOLEAN_OPTIONS) {
                    expect(await exifReader.load(getDataView(JPEG), {[option]: undefined}), option).to.deep.equal(expected);
                }
                expect(await exifReader.load(getDataView(JPEG), {})).to.deep.equal(expected);
            });

            it('should accept true and false', async () => {
                expect((await exifReader.load(getDataView(JPEG), {expanded: true})).exif.Make.description).to.equal('Canon');
                expect((await exifReader.load(getDataView(JPEG), {expanded: false})).Make.description).to.equal('Canon');
                for (const option of BOOLEAN_OPTIONS) {
                    for (const value of [true, false]) {
                        expect(await exifReader.load(getDataView(JPEG), {[option]: value}), option + ' ' + value).to.be.an('object');
                    }
                }
            });

            it('should report the keys before the values', async () => {
                await expectRejection(exifReader.load(getDataView(JPEG), {expanded: 0, bogus: 1}), 'reader.load: unknown option \'bogus\'');
                await expectRejection(exifReader.load(getDataView(JPEG), {expanded: 0, async: true}), 'reader.load: the async option is not supported: load always returns a Promise');
            });

            it('should report the options in a fixed order, not the order of the keys', async () => {
                await expectRejection(exifReader.load(getDataView(JPEG), {includeOffsets: 'yes', expanded: 0}), getBooleanOptionMessage('expanded'));
                await expectRejection(exifReader.load(getDataView(JPEG), {includeOffsets: 'yes', computed: 0, includeUnknown: 1}), getBooleanOptionMessage('includeUnknown'));
                await expectRejection(exifReader.load(getDataView(JPEG), {includeOffsets: 'yes', computed: 0}), getBooleanOptionMessage('computed'));
            });

            it('should check the values before the tag filter, with or without it', async () => {
                await expectRejection(exifReader.load(getDataView(JPEG), {includeTags: {exif: true}, expanded: 0}), getBooleanOptionMessage('expanded'));
                await expectRejection(exifReader.load(getDataView(JPEG), {excludeTags: {exif: true}, includeOffsets: null}), getBooleanOptionMessage('includeOffsets'));
            });

            it('should check the values before the DOM parser and the input data', async () => {
                restores.push(swapProperties(globalThis, {DOMParser: undefined}));
                const reader = createReader({formats: [jpeg], groups: [xmp]});

                await expectRejection(reader.load(getDataView(JPEG), {expanded: 'true'}), getBooleanOptionMessage('expanded'));
                await expectRejection(reader.load('not an image', {expanded: 'true'}), getBooleanOptionMessage('expanded'));
            });
        });

        describe('without the tag filter', () => {
            const includeMessage = 'reader.load: includeTags needs the tag filter: add tagFilter, imported from \'exifreader/core\', to createReader';
            const excludeMessage = 'reader.load: excludeTags needs the tag filter: add tagFilter, imported from \'exifreader/core\', to createReader';

            it('should reject includeTags or excludeTags without throwing', async () => {
                const cases = [
                    [{includeTags: {exif: ['Make']}}, includeMessage],
                    [{includeTags: true}, includeMessage],
                    [{excludeTags: {exif: ['Make']}}, excludeMessage],
                    [{excludeTags: {}}, excludeMessage],
                    [{includeTags: {exif: true}, excludeTags: {xmp: true}}, includeMessage],
                    [{includeTags: {exif: true}, excludeTags: null}, includeMessage],
                    [{includeTags: 0, excludeTags: {xmp: true}}, excludeMessage],
                    [{includeTags: {exiff: true}}, includeMessage],
                    [{excludeTags: {gps: 'yes'}}, excludeMessage],
                    [{excludeTags: 'gps'}, excludeMessage],
                    [{excludeTags: ['gps']}, excludeMessage],
                ];
                for (const [options, message] of cases) {
                    let result;
                    expect(() => {
                        result = exifReader.load(getDataView(JPEG), options);
                    }).to.not.throw();
                    expect(result).to.be.an.instanceof(Promise);
                    await expectRejection(result, message, JSON.stringify(options));
                }
            });

            it('should check the options before the tag filter and the tag filter before the DOM parser', async () => {
                restores.push(swapProperties(globalThis, {DOMParser: undefined}));
                const reader = createReader({formats: [jpeg], groups: [xmp]});

                expect((await getRejection(reader.load(getDataView(JPEG), {includeTags: {xmp: true}, bogus: 1}))).message).to.equal('reader.load: unknown option \'bogus\'');
                expect((await getRejection(reader.load(getDataView(JPEG), {includeTags: {xmp: true}}))).message).to.equal(includeMessage);
                expect((await getRejection(reader.load(getDataView(JPEG), {includeTags: {xmp: true}, domParser: new XmldomParser()}))).message).to.equal(DOM_PARSER_OPTION_MESSAGE);
                expect((await getRejection(reader.load(getDataView(JPEG), {domParser: new XmldomParser(), excludeTags: 'xmp'}))).message).to.equal(DOM_PARSER_OPTION_MESSAGE);
            });
        });

        it('should read with the tag filter composed', async () => {
            const reader = createReader({formats: [jpeg], groups: [exif], tagFilter});

            const included = await reader.load(getDataView(JPEG), {includeTags: {exif: ['Make']}});
            const excluded = await reader.load(getDataView(JPEG), {excludeTags: {exif: ['Model']}});

            expect(Object.keys(included)).to.deep.equal(['exif']);
            expect(Object.keys(included.exif)).to.deep.equal(['Make']);
            expect(excluded.exif.Make.description).to.equal('Canon');
            expect(excluded.exif.Model).to.equal(undefined);
        });

        it('should treat a falsy excludeTags as none on a reader without the tag filter', async () => {
            const expected = await exifReader.load(getDataView(JPEG), {expanded: true});
            for (const excludeTags of [undefined, null, false, 0, '']) {
                expect(await exifReader.load(getDataView(JPEG), {expanded: true, excludeTags}), JSON.stringify(excludeTags)).to.deep.equal(expected);
            }
        });

        it('should accept every supported option', async () => {
            const options = {
                expanded: true,
                includeUnknown: true,
                computed: true,
                includeOffsets: true,
                includeTags: {exif: ['Make', 'Model'], xmp: true},
                excludeTags: {exif: ['Model']},
            };

            const tags = await filteredAllReader.load(getDataView(JPEG), options);

            expect(Object.keys(tags).sort()).to.deep.equal(['exif', 'metadataRange', 'xmp']);
            expect(Object.keys(tags.exif)).to.deep.equal(['Make', 'Model']);
            expect(tags.metadataRange.blocks.map((block) => block.type)).to.deep.equal(['file', 'jfif', 'exif', 'xmp']);
        });

        it('should give each load of one reader the whole compressed text chunk cap, also concurrent loads', async () => {
            const reader = createReader({formats: [png]});
            const image = getPng(...Array.from({length: 260}, (_, i) => getZtxtChunk('k' + i, 'v' + i)));
            const expectedKeys = Array.from({length: 255}, (_, i) => 'k' + i);
            const getTextKeys = (tags) => Object.keys(tags.png).filter((key) => /^k\d+$/.test(key));

            const concurrent = await Promise.all([reader.load(getDataView(image)), reader.load(getDataView(image))]);
            const sequential = [await reader.load(getDataView(image)), await reader.load(getDataView(image))];

            for (const tags of concurrent.concat(sequential)) {
                expect(getTextKeys(tags)).to.deep.equal(expectedKeys);
            }
        });

        describe('decompress', () => {
            const LIMIT = 4096;
            const EXIF_BLOCK = '\x00\x00\x00\x00' + getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]});
            const EXIF_BROB_JXL = getJxl(getBrobBox('Exif', EXIF_BLOCK), getJxlcBox());
            const ZTXT_TEXT = 'Compressed text here';
            const ZTXT_PNG = getPng(getZtxtChunk('Comment', ZTXT_TEXT));
            let warnings;

            beforeEach(() => {
                warnings = 0;
                restores.push(swapProperties(console, {warn: () => {
                    warnings++;
                }}));
            });

            it('should use the reader\'s functions and limit on every path that decompresses', async () => {
                const cases = [
                    ['Exif brob', {formats: [jxl], groups: [exif]}, EXIF_BROB_JXL, 'brotli', (tags) => tags.exif.Make.description, 'Make'],
                    [
                        'XMP brob',
                        {formats: [jxl], groups: [xmp], domParser: new XmldomParser()},
                        getJxl(getBrobBox('xml ', getXmpPacket({Title: 'xmp'})), getJxlcBox()),
                        'brotli',
                        (tags) => tags.xmp.Title.value,
                        'xmp',
                    ],
                    ['zTXt', {formats: [png]}, ZTXT_PNG, 'deflate', (tags) => tags.png.Comment.value, ZTXT_TEXT],
                    [
                        'iCCP',
                        {formats: [png], groups: [icc]},
                        getPng(getIccpChunk('icc', 0, deflate(getIccProfile('ABCD')))),
                        'deflate',
                        (tags) => tags.icc['Device Manufacturer'].value,
                        'ABCD',
                    ],
                ];
                for (const [label, tables, image, method, getValue, expected] of cases) {
                    const calls = [];
                    const reader = createReader(Object.assign({decompress: getRecordingDecompress(calls, LIMIT)}, tables));

                    const tags = await reader.load(getDataView(image));

                    expect(calls.length, label).to.equal(1);
                    expect(calls[0][0], label).to.equal(method);
                    expect(calls[0][1], label).to.be.an.instanceof(Uint8Array);
                    expect(calls[0][2], label).to.deep.equal({maxOutputLength: LIMIT + 1});
                    expect(getValue(tags), label).to.equal(expected);
                }
                expect(warnings).to.equal(0);
            });

            it('should skip a block over the reader\'s limit, also with the built-in decompression', async () => {
                const overLimit = createReader({formats: [png], decompress: {maxDecompressedSize: 1}});
                expect((await overLimit.load(getDataView(ZTXT_PNG))).png.Comment.value).to.equal(UNKNOWN_COMPRESSION_TEXT);
                expect(warnings).to.equal(1);

                const underLimit = createReader({formats: [png], decompress: {maxDecompressedSize: ZTXT_TEXT.length}});
                expect((await underLimit.load(getDataView(ZTXT_PNG))).png.Comment.value).to.equal(ZTXT_TEXT);
                expect(warnings).to.equal(1);

                const calls = [];
                const stubbed = createReader({formats: [jxl], groups: [exif], decompress: getRecordingDecompress(calls, EXIF_BLOCK.length - 1)});
                expect((await stubbed.load(getDataView(EXIF_BROB_JXL))).exif).to.equal(undefined);
                expect(calls.map((call) => call[2])).to.deep.equal([{maxOutputLength: EXIF_BLOCK.length}]);
                expect(warnings).to.equal(2);
            });

            it('should take a limit carried by the prototype of decompress', async () => {
                const reader = createReader({formats: [png], decompress: Object.create({maxDecompressedSize: 1})});

                expect((await reader.load(getDataView(ZTXT_PNG))).png.Comment.value).to.equal(UNKNOWN_COMPRESSION_TEXT);
                expect(warnings).to.equal(1);
            });

            it('should hold a limit of zero', async () => {
                const builtIn = createReader({formats: [png], decompress: {maxDecompressedSize: 0}});
                expect((await builtIn.load(getDataView(ZTXT_PNG))).png.Comment.value).to.equal(UNKNOWN_COMPRESSION_TEXT);
                expect(warnings).to.equal(1);

                const calls = [];
                const stubbed = createReader({formats: [jxl], groups: [exif], decompress: getRecordingDecompress(calls, 0)});
                expect((await stubbed.load(getDataView(EXIF_BROB_JXL))).exif).to.equal(undefined);
                expect(calls.map((call) => call[2])).to.deep.equal([{maxOutputLength: 1}]);
                expect(warnings).to.equal(2);
            });

            it('should not change when the caller changes its decompress object after createReader', async () => {
                const calls = [];
                const replacementCalls = [];
                const decompress = getRecordingDecompress(calls, LIMIT);
                delete decompress.deflate;
                const reader = createReader({formats: [jxl], groups: [exif], decompress});
                const changes = [
                    () => {
                        decompress.brotli = getRecordingDecompress(replacementCalls, LIMIT).brotli;
                    },
                    () => {
                        decompress.maxDecompressedSize = Infinity;
                    },
                    () => {
                        decompress.maxDecompressedSize = 'x';
                    },
                    () => {
                        decompress.gzip = () => undefined;
                    },
                ];

                for (const change of changes) {
                    change();
                    expect((await reader.load(getDataView(EXIF_BROB_JXL))).exif.Make.description).to.equal('Make');
                }

                expect(calls.map((call) => call[2])).to.deep.equal(changes.map(() => ({maxOutputLength: LIMIT + 1})));
                expect(replacementCalls).to.deep.equal([]);
            });

            it('should read each decompress field once', async () => {
                const calls = [];
                let reads = 0;
                const decompress = {
                    brotli: getRecordingDecompress(calls, LIMIT).brotli,
                    get maxDecompressedSize() {
                        reads++;
                        return reads === 1 ? LIMIT : 'x';
                    },
                };

                const reader = createReader({formats: [jxl], groups: [exif], decompress});
                await reader.load(getDataView(EXIF_BROB_JXL));
                await reader.load(getDataView(EXIF_BROB_JXL));

                expect(calls.map((call) => call[2])).to.deep.equal([{maxOutputLength: LIMIT + 1}, {maxOutputLength: LIMIT + 1}]);
                expect(reads).to.equal(1);
            });

            it('should give each load the whole limit, concurrent or sequential', async () => {
                const limit = EXIF_BLOCK.length + 4;
                expect(limit).to.be.below(2 * EXIF_BLOCK.length);
                const calls = [];
                const decompress = getRecordingDecompress(calls, limit);
                const snapshot = Object.assign({}, decompress);
                const reader = createReader({formats: [jxl], groups: [exif], decompress});

                const concurrent = await Promise.all([reader.load(getDataView(EXIF_BROB_JXL)), reader.load(getDataView(EXIF_BROB_JXL))]);
                const sequential = [await reader.load(getDataView(EXIF_BROB_JXL)), await reader.load(getDataView(EXIF_BROB_JXL))];

                for (const tags of concurrent.concat(sequential)) {
                    expect(tags.exif.Make.description).to.equal('Make');
                }
                expect(calls.map((call) => call[2])).to.deep.equal([1, 2, 3, 4].map(() => ({maxOutputLength: limit + 1})));
                expect(warnings).to.equal(0);
                expect(decompress).to.deep.equal(snapshot);
                expect(Object.keys(decompress)).to.deep.equal(['brotli', 'deflate', 'maxDecompressedSize']);
            });
        });

        it('should resolve an XMP sidecar to FileType alone in a reader with xml but without xmp', async () => {
            const reader = createReader({formats: allFormats, groups: [exif]});

            expect(await reader.load(getDataView(XMP_SIDECAR), {expanded: false})).to.deep.equal({FileType: {value: 'xml', description: 'XML'}});
            expect(await reader.load(getDataView(XMP_SIDECAR), {expanded: true})).to.deep.equal({file: {FileType: {value: 'xml', description: 'XML'}}});
        });

        it('should read the XMP of a sidecar in a reader with xml and xmp', async () => {
            const reader = createReader({formats: [xml], groups: [xmp], domParser: new XmldomParser()});

            const tags = await reader.load(getDataView(XMP_SIDECAR), {expanded: true});

            expect(tags.file.FileType.value).to.equal('xml');
            expect(tags.xmp.Title.value).to.equal('xmp');
        });

        describe('without a DOM parser', () => {
            beforeEach(() => {
                restores.push(swapProperties(globalThis, {DOMParser: undefined}));
            });

            it('should reject a reader with xmp, whatever the input', async () => {
                const reader = createReader({formats: [jpeg], groups: [xmp]});
                for (const input of [getDataView(JPEG), getDataView(NOISE), 'not bytes']) {
                    const error = await getRejection(reader.load(input));
                    expect(error).to.be.an.instanceof(Error);
                    expect(error.message).to.equal('reader.load: xmp is in groups but no DOM parser is available: pass domParser to createReader, for example new DOMParser({onError: onErrorStopParsing}) from @xmldom/xmldom, or leave xmp out of groups');
                }
            });

            it('should parse the XMP with the parser of the reader', async () => {
                const parser = new XmldomParser();
                const parsed = [];
                const domParser = {
                    parseFromString(xmlString, mimeType) {
                        parsed.push(mimeType);
                        return parser.parseFromString(xmlString, mimeType);
                    },
                };

                const tags = await createReader({formats: [jpeg], groups: [xmp], domParser}).load(getDataView(JPEG), {expanded: true});

                expect(tags.xmp.Title.value).to.equal('xmp');
                expect(parsed.length).to.be.above(0);
            });
        });

        it('should look up the global DOMParser when load runs', async () => {
            restores.push(swapProperties(globalThis, {DOMParser: undefined}));
            const reader = createReader({formats: [jpeg], groups: [xmp]});
            restores.push(swapProperties(globalThis, {DOMParser: XmldomParser}));

            const tags = await reader.load(getDataView(JPEG), {expanded: true});

            expect(tags.xmp.Title.value).to.equal('xmp');
        });

        it('should use the parser of the reader before the global DOMParser', async () => {
            let globalCalls = 0;
            restores.push(swapProperties(globalThis, {DOMParser: function CountingParser() {
                globalCalls++;
                return new XmldomParser();
            }}));
            const reader = createReader({formats: [jpeg], groups: [xmp], domParser: new XmldomParser()});

            const tags = await reader.load(getDataView(JPEG), {expanded: true});

            expect(tags.xmp.Title.value).to.equal('xmp');
            expect(globalCalls).to.equal(0);
        });

        it('should reject an image no composed format recognizes with an UnsupportedFormatError', async () => {
            const reader = createReader({formats: [jpeg], groups: [exif]});
            const pngBytes = fs.readFileSync(path.join(IMAGES_PATH, 'test.png'));

            for (const input of [getDataView(NOISE), pngBytes]) {
                const error = await getRejection(reader.load(input));
                expect(error).to.be.an.instanceof(errors.UnsupportedFormatError);
                expect(error.name).to.equal('UnsupportedFormatError');
                expect(error.message).to.equal('reader.load: none of this reader\'s formats (jpeg) recognizes the input: it is in another format or is not an image');
            }
        });

        it('should name the formats of the reader once each in detection order', async () => {
            const reader = createReader({formats: [xml, png, tiff, jpeg, png]});

            const error = await getRejection(reader.load(getDataView(NOISE)));

            expect(error).to.be.an.instanceof(errors.UnsupportedFormatError);
            expect(error.name).to.equal('UnsupportedFormatError');
            expect(error.message).to.equal('reader.load: none of this reader\'s formats (tiff, jpeg, png, xml) recognizes the input: it is in another format or is not an image');
        });

        it('should pass a non-format error from the read through as the same object', async () => {
            const failure = new RangeError('read failed');
            restores.push(swapProperties(ImageHeader, {parseAppMarkers: () => {
                throw failure;
            }}));
            const reader = createReader({formats: [jpeg], groups: [exif]});

            expect(await getRejection(reader.load(getDataView(JPEG)))).to.equal(failure);
        });

        it('should give a png reader\'s expanded tags under png alone', async () => {
            const pngBytes = fs.readFileSync(path.join(IMAGES_PATH, 'test.png'));
            const expected = await ExifReader.load(pngBytes, {async: true, expanded: true, includeTags: {png: true, file: true}});

            const tags = await createReader({formats: [png]}).load(pngBytes, {expanded: true});

            expect(expected.pngFile).to.not.equal(undefined);
            expect(expected.pngText).to.not.equal(undefined);
            expect(Object.keys(tags).sort()).to.deep.equal(['file', 'png']);
            expect(tags.png).to.deep.equal(expected.png);
        });

        it('should keep pngFile and pngText in flat tags', async () => {
            const pngBytes = fs.readFileSync(path.join(IMAGES_PATH, 'test.png'));
            const expected = await ExifReader.load(pngBytes, {async: true, includeTags: {png: true, file: true}});

            expect(await createReader({formats: [png]}).load(pngBytes, {expanded: false})).to.deep.equal(expected);
        });

        describe('a PNG text tag named thumbnail', () => {
            const PNG_WITH_THUMBNAIL_TEXT = getDataView(getPng(getTextChunk('thumbnail', 'text'), getExifChunk(getTiff({thumbnail: {image: THUMBNAIL_IMAGE}}))));

            it('should give way to the thumbnail in flat tags', async () => {
                const tags = await createReader({formats: [png], groups: allGroups, domParser: new XmldomParser()}).load(PNG_WITH_THUMBNAIL_TEXT, {expanded: false});

                expect(tags.thumbnail.type).to.equal('image/jpeg');
                expect(tags).to.not.have.property('Thumbnail');
            });

            it('should be removed from flat tags when the thumbnail is filtered out', async () => {
                const reader = createReader({formats: [png], groups: allGroups, tagFilter, domParser: new XmldomParser()});

                const tags = await reader.load(PNG_WITH_THUMBNAIL_TEXT, {expanded: false, excludeTags: {thumbnail: true}});

                expect(tags).to.not.have.property('thumbnail');
                expect(tags).to.not.have.property('Thumbnail');
            });

            for (const [readerName, groups] of [['exif', [exif]], ['no groups', []]]) {
                it(`should be removed from flat tags without the thumbnail group, reader with ${readerName}`, async () => {
                    const tags = await createReader({formats: [png], groups}).load(PNG_WITH_THUMBNAIL_TEXT, {expanded: false});

                    expect(tags).to.not.have.property('thumbnail');
                    expect(tags).to.not.have.property('Thumbnail');
                });

                it(`should stay in grouped tags without the thumbnail group, reader with ${readerName}`, async () => {
                    const tags = await createReader({formats: [png], groups}).load(PNG_WITH_THUMBNAIL_TEXT);

                    expect(tags.png.thumbnail.description).to.equal('text');
                    expect(tags).to.not.have.property('thumbnail');
                    expect(tags).to.not.have.property('Thumbnail');
                });
            }

            it('should stay in grouped tags beside the thumbnail', async () => {
                const tags = await createReader({formats: [png], groups: allGroups, domParser: new XmldomParser()}).load(PNG_WITH_THUMBNAIL_TEXT);

                expect(tags.png.thumbnail.description).to.equal('text');
                expect(tags.thumbnail.type).to.equal('image/jpeg');
                expect(tags).to.not.have.property('Thumbnail');
            });
        });

        describe('an XMP tag named thumbnail', () => {
            const WITH_THUMBNAIL = getExifSegment(getTiff({thumbnail: {image: THUMBNAIL_IMAGE}}));
            const domParser = new XmldomParser();
            const READERS = [
                ['the thumbnail group', {formats: [jpeg], groups: [xmp, thumbnail], domParser}],
                ['no thumbnail group', {formats: [jpeg], groups: [xmp], domParser}],
            ];

            for (const name of ['thumbnail', 'Thumbnail']) {
                const xmpSegment = getXmpSegment(getXmpPacket({[name]: 'text'}));
                for (const [fileName, image, hasThumbnail] of [
                    ['an Exif thumbnail', getDataView(getJpeg(xmpSegment, WITH_THUMBNAIL)), true],
                    ['no Exif thumbnail', getDataView(getJpeg(xmpSegment)), false],
                ]) {
                    for (const [readerName, tables] of READERS) {
                        const readsThumbnail = hasThumbnail && tables.groups.includes(thumbnail);

                        it(`should leave the text tag out of flat tags, ${name} with ${fileName}, reader with ${readerName}`, async () => {
                            const tags = await createReader(tables).load(image, {expanded: false});

                            if (readsThumbnail) {
                                expect(tags.thumbnail.type).to.equal('image/jpeg');
                            } else {
                                expect(tags).to.not.have.property('thumbnail');
                            }
                            expect(tags).to.not.have.property('Thumbnail');
                        });

                        it(`should keep the text tag in grouped tags, ${name} with ${fileName}, reader with ${readerName}`, async () => {
                            const tags = await createReader(tables).load(image);

                            expect(tags.xmp[name].description).to.equal('text');
                            if (readsThumbnail) {
                                expect(tags.thumbnail.type).to.equal('image/jpeg');
                            } else {
                                expect(tags).to.not.have.property('thumbnail');
                            }
                            expect(tags).to.not.have.property('Thumbnail');
                        });
                    }
                }
            }
        });

        it('should return FileType for formats that bring no file reader', async () => {
            for (const [format, fileName, value] of [[tiff, 'test.tiff', 'tiff'], [png, 'test.png', 'png']]) {
                const bytes = fs.readFileSync(path.join(IMAGES_PATH, fileName));
                for (const tables of [{groups: []}, {groups: [exif]}, {groups: [gps]}, {tags: [DateTime]}]) {
                    const tags = await createReader(Object.assign({formats: [format]}, tables)).load(bytes);
                    expect(tags.file.FileType.value, fileName).to.equal(value);
                }
                const narrowed = await createReader({formats: [format], groups: [exif], tagFilter}).load(bytes, {includeTags: {file: true}});
                expect(narrowed, fileName).to.deep.equal({file: {FileType: {value, description: value.toUpperCase()}}});
            }
        });

        it('should read compressed PNG text chunks however the tags are filtered', async () => {
            const pngImage = getDataView(getPng(
                getZtxtChunk('Comment', 'Compressed'),
                getZtxtChunk('Raw profile type exif', getExifRawProfile(getTiff({ifd0: [ascii(TAG_MAKE, 'Make'), ascii(TAG_DATE_TIME, '2020:01:01 00:00:00')]})))
            ));

            expect((await createReader({formats: [png]}).load(pngImage)).png.Comment.description).to.equal('Compressed');
            expect((await createReader({formats: [png], tagFilter}).load(pngImage, {includeTags: {png: true}})).png.Comment.description).to.equal('Compressed');
            expect((await createReader({formats: [png], tags: [DateTime]}).load(pngImage)).exif.DateTime.description).to.equal('2020:01:01 00:00:00');
        });

        it('should read composite from the merged tags when nothing caps Exif, as the default entry does', async () => {
            const pngImage = getDataView(getPng(getExifChunk(getTiff({exifIfd: [
                rational(TAG_FOCAL_LENGTH, 50, 1),
                rational(TAG_FOCAL_PLANE_X_RESOLUTION, 100, 1),
                rational(TAG_FOCAL_PLANE_Y_RESOLUTION, 100, 1),
                short(TAG_FOCAL_PLANE_RESOLUTION_UNIT, 4),
            ]}))));
            const expected = await ExifReader.load(pngImage, {async: true});
            expect(expected.FocalLength35efl).to.not.equal(undefined);

            for (const tags of [[], [DateTime]]) {
                const reader = createReader({formats: [png], groups: [exif, composite], tags});
                expect(await reader.load(pngImage, {expanded: false}), JSON.stringify(tags)).to.deep.equal(expected);
            }
        });

        describe('composite in a reader that caps what it reads', () => {
            const domParser = new XmldomParser();
            const focalPlaneTags = [
                rational(TAG_FOCAL_PLANE_X_RESOLUTION, 1000, 1),
                rational(TAG_FOCAL_PLANE_Y_RESOLUTION, 1000, 1),
                short(TAG_FOCAL_PLANE_RESOLUTION_UNIT, 4),
            ];
            const withoutExifFocalLength = getFocalJpeg(focalPlaneTags);
            const withExifFocalLength = getFocalJpeg([rational(TAG_FOCAL_LENGTH, 50, 1)].concat(focalPlaneTags));
            const images = {withoutExifFocalLength, withExifFocalLength};
            const cappedGroups = {
                'xmp and composite': [xmp, composite],
                'every group but exif and iptc': allGroups.filter((group) => group !== exif && group !== iptc),
            };

            it('should give the flat composite tags of the default entry', async () => {
                for (const [imageName, bytes] of Object.entries(images)) {
                    const expected = getCompositeTags(await ExifReader.load(getDataView(bytes), {async: true, domParser}));
                    expect(Object.keys(expected), imageName).to.deep.equal(COMPOSITE_TAG_NAMES);

                    for (const [readerName, groups] of Object.entries(cappedGroups)) {
                        const tags = await createReader({formats: [jpeg], groups, domParser}).load(getDataView(bytes), {expanded: false});

                        expect(getCompositeTags(tags), `${imageName} ${readerName}`).to.deep.equal(expected);
                    }
                }
            });

            it('should give the flat composite tags of the default entry when its Exif merges after XMP', async () => {
                const exifTiff = getTiff({exifIfd: [rational(TAG_FOCAL_LENGTH, 50, 1)].concat(focalPlaneTags, [
                    short(TAG_PIXEL_X_DIMENSION, 4000),
                    short(TAG_PIXEL_Y_DIMENSION, 3000),
                ])});
                const xmpPacket = getXmpPacket({FocalLength: '35/1'});
                const exifAfterXmpImages = {
                    'png text chunk': getPng(getTextChunk('Raw profile type exif', getExifRawProfile(exifTiff)), getXmpChunk(xmpPacket)),
                    'png compressed text chunk': getPng(getZtxtChunk('Raw profile type exif', getExifRawProfile(exifTiff)), getXmpChunk(xmpPacket)),
                    'jxl brob box': getJxl(getBrobBox('Exif', '\x00\x00\x00\x00' + exifTiff), getXmlBox(xmpPacket), getJxlcBox()),
                };

                for (const [imageName, bytes] of Object.entries(exifAfterXmpImages)) {
                    const expected = getCompositeTags(await ExifReader.load(getDataView(bytes), {async: true, domParser}));
                    expect(Object.keys(expected), imageName).to.deep.equal(COMPOSITE_TAG_NAMES);

                    for (const [readerName, groups] of Object.entries(cappedGroups)) {
                        const tags = await createReader({formats: [png, jxl], groups, domParser}).load(getDataView(bytes), {expanded: false});

                        expect(getCompositeTags(tags), `${imageName} ${readerName}`).to.deep.equal(expected);
                    }
                }
            });

            it('should leave the expanded composite group as the default entry gives it', async () => {
                for (const [imageName, bytes] of Object.entries(images)) {
                    const expected = (await ExifReader.load(getDataView(bytes), {async: true, domParser, expanded: true})).composite;
                    if (bytes === withExifFocalLength) {
                        expect(Object.keys(expected), imageName).to.deep.equal(COMPOSITE_TAG_NAMES);
                    } else {
                        expect(expected, imageName).to.equal(undefined);
                    }

                    for (const [readerName, groups] of Object.entries(cappedGroups)) {
                        const tags = await createReader({formats: [jpeg], groups, domParser}).load(getDataView(bytes), {expanded: true});

                        expect(tags.composite, `${imageName} ${readerName}`).to.deep.equal(expected);
                    }
                }
            });

            it('should read the parsed Exif as the default entry does when the caller gives excludeTags', async () => {
                const excludeTags = {xmp: ['Rating']};
                const expected = getCompositeTags(await ExifReader.load(getDataView(withExifFocalLength), {async: true, domParser, excludeTags}));
                const withoutExcludeTags = getCompositeTags(await ExifReader.load(getDataView(withExifFocalLength), {async: true, domParser}));
                expect(Object.keys(expected)).to.deep.equal(COMPOSITE_TAG_NAMES);
                expect(expected).to.not.deep.equal(withoutExcludeTags);

                for (const [readerName, groups] of Object.entries(cappedGroups)) {
                    const tags = await createReader({formats: [jpeg], groups, tagFilter, domParser}).load(getDataView(withExifFocalLength), {expanded: false, excludeTags});

                    expect(getCompositeTags(tags), readerName).to.deep.equal(expected);
                }
            });

            function getFocalJpeg(exifIfd) {
                return getJpeg(
                    getSof0Segment({width: 4000, height: 3000}),
                    getExifSegment(getTiff({exifIfd})),
                    getXmpSegment(getXmpPacket({FocalLength: '35/1'}))
                );
            }
        });

        describe('includeTags', () => {
            const exifOnlyReader = createReader({formats: [jpeg], groups: [exif]});

            it('should never widen it to a group the reader reads but does not compose', async () => {
                const reader = createReader({formats: [jpeg], groups: [gps], tagFilter});

                for (const includeUnknown of [false, true]) {
                    const tags = await reader.load(getDataView(JPEG), {expanded: true, includeUnknown, includeTags: {exif: true}});

                    expect(tags, String(includeUnknown)).to.deep.equal({});
                }
            });

            it('should leave gps out of includeTags when its value is false', async () => {
                const reader = createReader({formats: [jpeg], groups: [exif, gps], tagFilter});

                const left = await reader.load(getDataView(JPEG), {expanded: true, includeTags: {exif: true, gps: false}});
                const kept = await reader.load(getDataView(JPEG), {expanded: true, includeTags: {exif: true, gps: true}});

                expect(left.exif.Make.description).to.equal('Canon');
                expect(left.gps).to.equal(undefined);
                expect(kept.gps.Latitude).to.not.equal(undefined);
            });

            it('should treat a falsy value as no includeTags on a reader without the tag filter', async () => {
                const expected = await exifOnlyReader.load(getDataView(JPEG), {expanded: true});
                for (const includeTags of [false, 0, '', null, undefined]) {
                    expect(await exifOnlyReader.load(getDataView(JPEG), {expanded: true, includeTags}), String(includeTags)).to.deep.equal(expected);
                }
                expect(expected.exif.Make.description).to.equal('Canon');
            });
        });

        describe('a GPS coordinate of fewer than three rational pairs', () => {
            const image = getDataView(getJpeg(getExifSegment(getTiff({
                gpsIfd: [
                    ascii(TAG_GPS_LATITUDE_REF, 'N'),
                    rationals(TAG_GPS_LATITUDE, [[1, 1], [0, 1], [0, 1]]),
                    ascii(TAG_GPS_LONGITUDE_REF, 'E'),
                    rationals(TAG_GPS_LONGITUDE, [[31, 1]]),
                ],
            }))));

            it('should be described as NaN in grouped and flat output and left out of gps', async () => {
                const reader = createReader({formats: [jpeg], groups: [exif, gps]});

                const grouped = await reader.load(image);
                const flat = await reader.load(image, {expanded: false});

                expect(grouped.exif.GPSLongitude.value).to.deep.equal([31, 1]);
                expect(grouped.exif.GPSLongitude.description).to.be.NaN;
                expect(grouped.gps).to.deep.equal({Latitude: 1});
                expect(flat.GPSLongitude.description).to.be.NaN;
            });

            it('should be described as NaN by its tag descriptor', async () => {
                const tags = await createReader({formats: [jpeg], tags: [GPSLatitude, GPSLongitude]}).load(image);

                expect(tags.exif.GPSLongitude.description).to.be.NaN;
                expect(tags.exif.GPSLatitude.description).to.equal(1);
            });
        });

        describe('LearningOptOutIn', () => {
            const readers = {
                'the exif group': createReader({formats: [tiff], groups: [exif]}),
                'tag descriptors': createReader({formats: [tiff], tags: [LearningOptOutIn, ImageTitle]}),
            };

            for (const readerName of Object.keys(readers)) {
                for (const littleEndian of [true, false]) {
                    it(`should be described in the byte order of the file, ${littleEndian ? 'little' : 'big'} endian, reader with ${readerName}`, async () => {
                        const tags = await readers[readerName].load(getLearningOptOutInTiff(littleEndian));

                        expect(tags.exif.LearningOptOutIn.description).to.equal(
                            'All / Individual usage is not specified: Unspecified; '
                            + 'Non-Generative AI/ML Training: Opt-in; '
                            + 'Input to Foundation Model (Trained AI/ML Model) (Purpose of inferring a result): Opt-out'
                        );
                        expect(tags.exif.ImageTitle.description).to.equal('Tag');
                    });
                }
            }

            // getTiff lays out big endian only. This is IFD0 with the Exif IFD
            // pointer, the Exif IFD with the two tags, then the sets.
            function getLearningOptOutInTiff(littleEndian) {
                const sets = [3, 0, 2, 1, 1, 4, 0];
                const exifIfdOffset = 8 + 2 + 12 + 4;
                const setsOffset = exifIfdOffset + 2 + 2 * 12 + 4;
                const view = new DataView(new ArrayBuffer(setsOffset + 2 * sets.length));
                let offset = 0;

                writeShorts(littleEndian ? 0x4949 : 0x4d4d, 0x2a);
                writeLongs(8);
                writeShorts(1, 0x8769, 4);
                writeLongs(1, exifIfdOffset, 0);
                writeShorts(2, 0x9287, 7);
                writeLongs(2 * sets.length, setsOffset);
                writeShorts(0xa436, 129);
                writeLongs(4);
                for (const character of 'Tag\0') {
                    view.setUint8(offset++, character.charCodeAt(0));
                }
                writeLongs(0);
                writeShorts(...sets);
                return view;

                function writeShorts(...numbers) {
                    for (const number of numbers) {
                        view.setUint16(offset, number, littleEndian);
                        offset += 2;
                    }
                }

                function writeLongs(...numbers) {
                    for (const number of numbers) {
                        view.setUint32(offset, number, littleEndian);
                        offset += 4;
                    }
                }
            }
        });

        describe('tag descriptors', () => {
            const dateTimeReader = createReader({formats: [jpeg], tags: [DateTime]});
            const filteredDateTimeReader = createReader({formats: [jpeg], tags: [DateTime], tagFilter});

            it('should return only the described tags of their group', async () => {
                const tags = await dateTimeReader.load(getDataView(JPEG), {expanded: true});

                expect(Object.keys(tags).sort()).to.deep.equal(['exif', 'file', 'jfif']);
                expect(Object.keys(tags.exif)).to.deep.equal(['DateTime']);
                expect(tags.exif.DateTime.description).to.equal('2020:01:01 00:00:00');
            });

            it('should be narrowed by includeTags by name or id, and never widened', async () => {
                const load = (includeTags) => filteredDateTimeReader.load(getDataView(JPEG), {expanded: true, includeTags});

                expect(await load({exif: ['Make']})).to.deep.equal({});
                expect(Object.keys((await load({exif: ['datetime', 'Make']})).exif)).to.deep.equal(['DateTime']);
                expect(Object.keys((await load({exif: [TAG_DATE_TIME, TAG_MAKE]})).exif)).to.deep.equal(['DateTime']);
                expect(Object.keys((await load({exif: [TAG_DATE_TIME]})).exif)).to.deep.equal(['DateTime']);
                expect(await load({exif: [TAG_MAKE]})).to.deep.equal({});
                expect(Object.keys((await load({exif: true})).exif)).to.deep.equal(['DateTime']);
            });

            it('should not widen an id selector to a tag of another IFD with the same id', async () => {
                const reader = createReader({formats: [jpeg], groups: [gps], tags: [InteroperabilityIndex], tagFilter});

                const tags = await reader.load(getDataView(JPEG), {expanded: true, includeTags: {exif: [TAG_GPS_LATITUDE_REF]}});

                expect(tags.exif).to.equal(undefined);
            });

            describe('with a descriptor of more than one id', () => {
                const whiteBalanceJpeg = getJpeg(
                    getSof0Segment(),
                    getExifSegment(getTiff({
                        ifd0: [ascii(TAG_MAKE, 'Canon')],
                        exifIfd: [short(WHITE_BALANCE_ID, 1), ascii(WHITE_BALANCE_ALIAS_ID, 'As Shot')],
                    }))
                );
                // IFD0 is read before the Exif IFD, so a read of both ids ends at the Exif IFD's value.
                const aliasInIfd0Jpeg = getJpeg(
                    getSof0Segment(),
                    getExifSegment(getTiff({
                        ifd0: [ascii(WHITE_BALANCE_ALIAS_ID, 'As Shot')],
                        exifIfd: [short(WHITE_BALANCE_ID, 1)],
                    }))
                );
                const whiteBalanceReader = createReader({formats: [jpeg], tags: [WhiteBalance, MakeTag], tagFilter});

                it('should read only the selected id when selected by that id', async () => {
                    const {composed, standard} = await loadBoth({exif: [WHITE_BALANCE_ID]});

                    expect(composed.exif.WhiteBalance).to.deep.equal(standard.exif.WhiteBalance);
                    expect(composed.exif.WhiteBalance.value).to.equal(1);
                    expect(composed.exif.WhiteBalance.description).to.equal('Manual white balance');
                });

                it('should read only the alias id when selected by it', async () => {
                    const {composed, standard} = await loadBoth({exif: [WHITE_BALANCE_ALIAS_ID]}, aliasInIfd0Jpeg);

                    expect(composed.exif.WhiteBalance).to.deep.equal(standard.exif.WhiteBalance);
                    expect(composed.exif.WhiteBalance.description).to.equal('As Shot');
                });

                it('should read every id when selected by name, also next to an id', async () => {
                    for (const selector of [['WhiteBalance'], ['WhiteBalance', WHITE_BALANCE_ID], [WHITE_BALANCE_ID, 'whitebalance']]) {
                        const {composed, standard} = await loadBoth({exif: selector});

                        expect(composed.exif.WhiteBalance, JSON.stringify(selector)).to.deep.equal(standard.exif.WhiteBalance);
                        expect(composed.exif.WhiteBalance.description, JSON.stringify(selector)).to.equal('As Shot');
                    }
                });

                it('should read the id selected next to a tag of another descriptor', async () => {
                    const {composed, standard} = await loadBoth({exif: [WHITE_BALANCE_ID, TAG_MAKE]});

                    expect(composed.exif).to.deep.equal(standard.exif);
                    expect(Object.keys(composed.exif).sort()).to.deep.equal(['Make', 'WhiteBalance']);
                    expect(composed.exif.WhiteBalance.description).to.equal('Manual white balance');
                });

                it('should not return an unknown tag of another IFD that has the selected id', async () => {
                    const reader = createReader({formats: [jpeg], tags: [WhiteBalance, InteroperabilityIndex], tagFilter});
                    const bytes = getJpeg(
                        getSof0Segment(),
                        getExifSegment(getTiff({
                            exifIfd: [short(WHITE_BALANCE_ID, 1)],
                            interopIfd: [ascii(TAG_GPS_LATITUDE_REF, 'R98'), short(WHITE_BALANCE_ID, 2)],
                        }))
                    );

                    const tags = await reader.load(getDataView(bytes), {
                        expanded: true,
                        includeUnknown: true,
                        includeTags: {exif: [WHITE_BALANCE_ID, 'InteroperabilityIndex']},
                    });

                    expect(Object.keys(tags.exif).sort()).to.deep.equal(['InteroperabilityIndex', 'WhiteBalance']);
                    expect(tags.exif.WhiteBalance.value).to.equal(1);
                });

                it('should not widen an id selector to another id of the same name', async () => {
                    const reader = createReader({formats: [jpeg], tags: [WhiteBalance], tagFilter});
                    const bytes = getJpeg(getSof0Segment(), getExifSegment(getTiff({exifIfd: [ascii(WHITE_BALANCE_ALIAS_ID, 'As Shot')]})));

                    const tags = await reader.load(getDataView(bytes), {expanded: true, includeTags: {exif: [WHITE_BALANCE_ID]}});

                    expect(tags.exif).to.equal(undefined);
                });

                async function loadBoth(includeTags, bytes = whiteBalanceJpeg) {
                    const options = {expanded: true, includeTags};
                    return {
                        composed: await whiteBalanceReader.load(getDataView(bytes), options),
                        standard: await ExifReader.load(getDataView(bytes), Object.assign({async: true}, options)),
                    };
                }
            });

            it('should leave a whole composed group as it is', async () => {
                const reader = createReader({formats: [jpeg], groups: [exif], tags: [DateTime]});

                const tags = await reader.load(getDataView(JPEG), {expanded: true});

                expect(tags.exif.Make.description).to.equal('Canon');
                expect(tags.exif.DateTime.description).to.equal('2020:01:01 00:00:00');
            });

            it('should be subject to excludeTags', async () => {
                const tags = await filteredDateTimeReader.load(getDataView(JPEG), {expanded: true, excludeTags: {exif: ['DateTime']}});

                expect(tags.exif).to.equal(undefined);
                expect(Object.keys(tags)).to.include('file');
            });
        });

        describe('IPTC tag descriptors', () => {
            const BY_LINE_ID = 0x0250;
            // ISO-8859-5, so a Latin-1 fallback could not pass for the charset.
            const CODED_CHARACTER_SET_ISO_8859_5 = {record: 1, dataset: 0x5a, value: '\x1b/@'};
            const UNKNOWN_DATASET = {record: 2, dataset: 0xf0, value: 'U'};
            const IPTC_JPEG = getJpeg(getSof0Segment(), getIptcSegment(getNaaBlock([
                CODED_CHARACTER_SET_ISO_8859_5,
                byLine('\xcf AB'),
                headline('H'),
                UNKNOWN_DATASET,
            ])));

            it('should return only the chosen datasets, decoded with the Coded Character Set, as the default entry reads them', async () => {
                for (const filter of [undefined, tagFilter]) {
                    const reader = createReader({formats: [jpeg], tags: [ByLine], tagFilter: filter});
                    for (const includeUnknown of [false, true]) {
                        const label = `${filter ? 'filtered' : ''} ${includeUnknown}`;
                        const expanded = await reader.load(getDataView(IPTC_JPEG), {expanded: true, includeUnknown});
                        const flat = await reader.load(getDataView(IPTC_JPEG), {expanded: false, includeUnknown});

                        expect(expanded, label).to.deep.equal(await getDefaultEntryTags(IPTC_JPEG, ['file'], ['By-line'], true));
                        expect(flat, label).to.deep.equal(await getDefaultEntryTags(IPTC_JPEG, ['file'], ['By-line'], false));
                        expect(expanded.iptc['By-line'][0].description, label).to.equal('\u042f AB');
                    }
                }
            });

            it('should return the Coded Character Set when it is chosen', async () => {
                const tags = await createReader({formats: [jpeg], tags: [ByLine, CodedCharacterSet]}).load(getDataView(IPTC_JPEG), {expanded: true});

                expect(Object.keys(tags.iptc)).to.deep.equal(['Coded Character Set', 'By-line']);
                expect(tags.iptc['Coded Character Set'].description).to.equal('ISO-8859-5');
            });

            it('should return no unknown dataset next to exif whole when unknown tags are included', async () => {
                for (const filter of [undefined, tagFilter]) {
                    const reader = createReader({formats: [jpeg], groups: [exif], tags: [ByLine], tagFilter: filter});

                    const tags = await reader.load(getDataView(IPTC_JPEG), {expanded: true, includeUnknown: true});

                    expect(Object.keys(tags.iptc), String(!!filter)).to.deep.equal(['By-line']);
                }
            });

            it('should add nothing to iptc whole', async () => {
                for (const filter of [undefined, tagFilter]) {
                    for (const includeUnknown of [false, true]) {
                        const label = `${filter ? 'filtered' : ''} ${includeUnknown}`;
                        const expected = await createReader({formats: [jpeg], groups: [iptc], tagFilter: filter}).load(getDataView(IPTC_JPEG), {expanded: true, includeUnknown});

                        const tags = await createReader({formats: [jpeg], groups: [iptc], tags: [ByLine], tagFilter: filter}).load(getDataView(IPTC_JPEG), {expanded: true, includeUnknown});

                        expect(tags, label).to.deep.equal(expected);
                        expect(Object.keys(tags.iptc).length, label).to.be.above(1);
                    }
                }
            });

            it('should read the IPTC-NAA of a TIFF without returning Exif', async () => {
                const tiffBytes = getTiff({ifd0: [ascii(TAG_MAKE, 'Canon'), undefinedBytes(TAG_IPTC_NAA, getIptcDatasets([byLine('naa'), headline('H')]))]});
                for (const filter of [undefined, tagFilter]) {
                    const reader = createReader({formats: [tiff], tags: [ByLine], tagFilter: filter});
                    for (const expanded of [false, true]) {
                        const label = `${filter ? 'filtered' : ''} ${expanded}`;

                        const tags = await reader.load(getDataView(tiffBytes), {expanded});

                        expect(tags, label).to.deep.equal(await getDefaultEntryTags(tiffBytes, ['file'], ['By-line'], expanded));
                        expect(expanded ? tags.iptc['By-line'][0].description : tags['By-line'][0].description, label).to.equal('naa');
                    }
                }
            });

            it('should let the main block\'s IPTC-NAA give way to an IPTC segment, as iptc whole does', async () => {
                const bytes = getJpeg(
                    getSof0Segment(),
                    getExifSegment(getTiff({ifd0: [undefinedBytes(TAG_IPTC_NAA, getIptcDatasets([byLine('naa'), headline('naa')]))]})),
                    getIptcSegment(getNaaBlock([byLine('segment')]))
                );
                for (const filter of [undefined, tagFilter]) {
                    const expected = await createReader({formats: [jpeg], groups: [iptc], tagFilter: filter}).load(getDataView(bytes), {expanded: true});

                    const tags = await createReader({formats: [jpeg], tags: [ByLine], tagFilter: filter}).load(getDataView(bytes), {expanded: true});

                    expect(tags.iptc, String(!!filter)).to.deep.equal({'By-line': expected.iptc['By-line']});
                    expect(tags.iptc['By-line'][0].description, String(!!filter)).to.equal('segment');
                }
            });

            it('should read a PNG raw IPTC profile', async () => {
                const pngBytes = getPng(getZtxtChunk('Raw profile type iptc', getIptcRawProfile(getNaaBlock([byLine('raw'), headline('H')]))));
                for (const filter of [undefined, tagFilter]) {
                    const reader = createReader({formats: [png], tags: [ByLine], tagFilter: filter});

                    const tags = await reader.load(getDataView(pngBytes), {expanded: true});

                    expect(tags.iptc, String(!!filter)).to.deep.equal({'By-line': [].concat((await ExifReader.load(getDataView(pngBytes), {async: true, expanded: true})).iptc['By-line'])});
                    expect(tags.iptc['By-line'][0].description, String(!!filter)).to.equal('raw');
                }
            });

            it('should leave what the other groups return as it is', async () => {
                const domParser = new XmldomParser();
                const groups = allGroups.filter((group) => group !== iptc);
                const bytes = getJpeg(
                    getSof0Segment(),
                    getJfifSegment(),
                    getExifSegment(getTiff({
                        ifd0: [ascii(TAG_MAKE, 'Canon')],
                        exifIfd: [
                            rational(TAG_FOCAL_LENGTH, 50, 1),
                            rational(TAG_FOCAL_PLANE_X_RESOLUTION, 100, 1),
                            rational(TAG_FOCAL_PLANE_Y_RESOLUTION, 100, 1),
                            short(TAG_FOCAL_PLANE_RESOLUTION_UNIT, 4),
                        ],
                    })),
                    getXmpSegment(getXmpPacket({FocalLength: '35/1'})),
                    getIptcSegment(getNaaBlock([byLine('segment'), headline('H')]))
                );
                for (const filter of [undefined, tagFilter]) {
                    for (const expanded of [false, true]) {
                        const label = `${filter ? 'filtered' : ''} ${expanded}`;
                        const others = await createReader({formats: [jpeg], groups, tagFilter: filter, domParser}).load(getDataView(bytes), {expanded});

                        const tags = await createReader({formats: [jpeg], groups, tags: [ByLine], tagFilter: filter, domParser}).load(getDataView(bytes), {expanded});

                        const byLineTag = {id: BY_LINE_ID, value: Array.from('segment', (character) => character.charCodeAt(0)), description: 'segment'};
                        expect(getPlainTags(tags), label).to.deep.equal(getPlainTags(Object.assign(others, expanded ? {iptc: {'By-line': [byLineTag]}} : {'By-line': [byLineTag]})));
                        expect(others.FocalLength35efl || others.composite.FocalLength35efl, label).to.not.equal(undefined);
                    }
                }
            });

            it('should be narrowed by includeTags by name or id, and never widened', async () => {
                const reader = createReader({formats: [jpeg], tags: [ByLine, Keywords], tagFilter});
                const load = (includeTags) => reader.load(getDataView(IPTC_JPEG), {expanded: true, includeUnknown: true, includeTags});

                expect(Object.keys((await load({iptc: ['By-line']})).iptc)).to.deep.equal(['By-line']);
                expect(Object.keys((await load({iptc: ['by-line', 'Headline']})).iptc)).to.deep.equal(['By-line']);
                expect(Object.keys((await load({iptc: [BY_LINE_ID]})).iptc)).to.deep.equal(['By-line']);
                expect(await load({iptc: ['Headline']})).to.deep.equal({});
                expect(await load({iptc: [0x0269]})).to.deep.equal({});
                expect(Object.keys((await load({iptc: true})).iptc)).to.deep.equal(['By-line']);
                expect((await load({iptc: ['By-line']})).iptc['By-line'][0].description).to.equal('\u042f AB');
            });

            // A composed reader returns a repeatable dataset the default entry reads once as an array.
            async function getDefaultEntryTags(bytes, groupKeys, repeatableIptcNames, expanded) {
                const tags = await ExifReader.load(getDataView(bytes), {async: true, expanded: true});
                const cut = {};
                groupKeys.forEach((key) => {
                    cut[key] = tags[key];
                });
                cut.iptc = {};
                repeatableIptcNames.forEach((name) => {
                    cut.iptc[name] = [].concat(tags.iptc[name]);
                });
                if (expanded) {
                    return cut;
                }
                return Object.assign({}, ...groupKeys.map((key) => cut[key]), cut.iptc);
            }

            function byLine(value) {
                return {record: 2, dataset: 0x50, value};
            }
        });

        describe('repeatable IPTC datasets', () => {
            const KEYWORDS_ID = 0x0219;
            const CARRIERS = [
                {name: 'JPEG APP13', format: jpeg, getBytes: (datasets) => getJpeg(getSof0Segment(), getIptcSegment(getNaaBlock(datasets)))},
                {name: 'TIFF IPTC-NAA', format: tiff, getBytes: (datasets) => getTiff({ifd0: [undefinedBytes(TAG_IPTC_NAA, getIptcDatasets(datasets))]})},
                {name: 'PNG raw profile', format: png, getBytes: (datasets) => getPng(getZtxtChunk('Raw profile type iptc', getIptcRawProfile(getNaaBlock(datasets))))},
            ];
            const COMPOSITIONS = [
                {name: 'iptc group', getOptions: (format) => ({formats: [format], groups: [iptc]})},
                {name: 'descriptors', getOptions: (format) => ({formats: [format], tags: [Keywords, Headline]})},
            ];

            it('should return one repeatable dataset as an array and a dataset that is not repeatable as an object', async () => {
                for (const carrier of CARRIERS) {
                    const bytes = carrier.getBytes([keywords('k'), headline('h')]);
                    for (const composition of COMPOSITIONS) {
                        const reader = createReader(composition.getOptions(carrier.format));
                        for (const expanded of [true, false]) {
                            const label = `${carrier.name} ${composition.name} ${expanded}`;

                            const tags = await reader.load(getDataView(bytes), {expanded});

                            const iptcTags = expanded ? tags.iptc : tags;
                            expect(iptcTags.Keywords, label).to.deep.equal([{id: KEYWORDS_ID, value: [0x6b], description: 'k'}]);
                            expect(iptcTags.Headline, label).to.deep.equal({id: 0x0269, value: [0x68], description: 'h'});
                        }
                    }
                }
            });

            it('should return the same array whether the dataset is composed by descriptor or with the group', async () => {
                for (const carrier of CARRIERS) {
                    const bytes = carrier.getBytes([keywords('k'), headline('h')]);

                    const [byGroup, byDescriptor] = await Promise.all(COMPOSITIONS.map((composition) => createReader(composition.getOptions(carrier.format)).load(getDataView(bytes), {expanded: true})));

                    expect(byDescriptor.iptc.Keywords, carrier.name).to.deep.equal(byGroup.iptc.Keywords);
                }
            });

            it('should return a repeatable dataset read twice as an array of both', async () => {
                const bytes = CARRIERS[0].getBytes([keywords('k'), headline('h'), keywords('l')]);
                for (const composition of COMPOSITIONS) {
                    const tags = await createReader(composition.getOptions(jpeg)).load(getDataView(bytes), {expanded: true});

                    expect(tags.iptc.Keywords.map((tag) => tag.description), composition.name).to.deep.equal(['k', 'l']);
                }
            });

            it('should leave the default entry returning one repeatable dataset as an object', async () => {
                for (const carrier of CARRIERS) {
                    const bytes = carrier.getBytes([keywords('k'), headline('h')]);

                    const expanded = await ExifReader.load(getDataView(bytes), {async: true, expanded: true});
                    const flat = await ExifReader.load(getDataView(bytes), {async: true});

                    expect(expanded.iptc.Keywords, carrier.name).to.deep.equal({id: KEYWORDS_ID, value: [0x6b], description: 'k'});
                    expect(flat.Keywords, carrier.name).to.deep.equal({id: KEYWORDS_ID, value: [0x6b], description: 'k'});
                }
            });

            function keywords(value) {
                return {record: 2, dataset: 0x19, value};
            }
        });

        describe('a group that needs Exif without exif composed', () => {
            it('should not add exif for a group that needs no Exif', async () => {
                const tags = await createReader({formats: [jpeg], groups: [mpf]}).load(getDataView(JPEG), {expanded: true, includeOffsets: true});

                expect(tags.metadataRange.blocks.map((block) => block.type)).to.deep.equal(['file', 'jfif']);
            });

            it('should read what Exif carries for each group that needs it, as the default entry does', async () => {
                const bytes = getDataView(getJpeg(getSof0Segment(), getJfifSegment(), getExifSegment(getTiff({
                    ifd0: [
                        ascii(TAG_MAKE, 'Canon'),
                        undefinedBytes(TAG_IPTC_NAA, getIptcDatasets([headline('carried')])),
                        byteValues(TAG_APPLICATION_NOTES, getXmpPacket({Title: 'carried'})),
                        byteValues(TAG_IMAGE_SOURCE_DATA, 'x'),
                        byteValues(TAG_PHOTOSHOP_SETTINGS, getPhotoshopResource(0x0bb7, 'path')),
                        undefinedBytes(TAG_ICC_PROFILE, getIccProfile('CARR')),
                    ],
                    exifIfd: [rational(TAG_FOCAL_LENGTH, 50, 1), short(TAG_FOCAL_LENGTH_IN_35MM_FILM, 100), canonMakerNote([ascii(TAG_CANON_LENS_MODEL, 'canon lens')])],
                    gpsIfd: [ascii(TAG_GPS_LATITUDE_REF, 'N'), rationals(TAG_GPS_LATITUDE, [[1, 1], [0, 1], [0, 1]])],
                    thumbnail: {image: THUMBNAIL_IMAGE},
                }))));
                const domParser = new XmldomParser();

                for (const group of [iptc, xmp, icc, photoshop, canon, makerNotes, gps, composite, thumbnail]) {
                    const expected = await ExifReader.load(bytes, {async: true, expanded: true, domParser, includeTags: {[group.key]: true, file: true, jfif: true}});

                    const tags = await createReader({formats: [jpeg], groups: [group], domParser}).load(bytes, {expanded: true});

                    expect(tags[group.key], group.key).to.not.equal(undefined);
                    expect(tags, group.key).to.deep.equal(withThumbnailKey(expected));
                }
            });

            it('should list the parse-only Exif block in metadataRange', async () => {
                const tags = await createReader({formats: [jpeg], groups: [icc]}).load(getDataView(JPEG), {expanded: true, includeOffsets: true});

                expect(tags.metadataRange.blocks.map((block) => block.type)).to.deep.equal(['file', 'jfif', 'exif']);
            });
        });

        describe('the Exif a composition reads without exif composed', () => {
            const TAG_UNKNOWN = 0x9999;
            const TAG_EXPOSURE_TIME = 0x829a;
            const TAG_GPS_UNKNOWN = 0x0050;
            const TAG_INTEROPERABILITY_INDEX = 0x0001;
            const XMP_PACKET = getXmpPacket({Title: 'xmp'});
            const JPEG_WITH_EVERY_IFD = getJpeg(getSof0Segment(), getJfifSegment(), getExifSegment(getTiff({
                ifd0: [ascii(TAG_MODEL, 'Model'), ascii(TAG_DATE_TIME, '2020:01:01 00:00:00'), byteValues(TAG_APPLICATION_NOTES, XMP_PACKET), short(TAG_UNKNOWN, 1)],
                exifIfd: [rationals(TAG_EXPOSURE_TIME, [[1, 100]]), short(TAG_UNKNOWN, 2)],
                gpsIfd: [ascii(TAG_GPS_LATITUDE_REF, 'N'), rationals(TAG_GPS_LATITUDE, [[1, 1], [0, 1], [0, 1]]), short(TAG_GPS_UNKNOWN, 3)],
                interopIfd: [ascii(TAG_INTEROPERABILITY_INDEX, 'R98'), short(TAG_UNKNOWN, 4)],
                thumbnail: {image: THUMBNAIL_IMAGE},
            })));
            const FILE_TAGS = {
                'Bits Per Sample': {value: 8, description: '8'},
                'Image Height': {value: 1, description: '1px'},
                'Image Width': {value: 1, description: '1px'},
                'Color Components': {value: 3, description: '3'},
                'Subsampling': {value: [[1, 17, 0], [2, 17, 1], [3, 17, 1]], description: 'YCbCr4:4:4 (1 1)'},
                'FileType': {value: 'jpeg', description: 'JPEG'},
            };
            const JFIF_TAGS = {
                'JFIF Version': {value: 258, description: '1.2'},
                'Resolution Unit': {value: 0, description: 'None'},
                'XResolution': {value: 1, description: '1'},
                'YResolution': {value: 1, description: '1'},
                'JFIF Thumbnail Width': {value: 0, description: '0px'},
                'JFIF Thumbnail Height': {value: 0, description: '0px'},
            };
            const DATE_TIME_TAG = {id: TAG_DATE_TIME, value: ['2020:01:01 00:00:00'], description: '2020:01:01 00:00:00'};
            const XMP_TAGS = {
                about: {value: '', attributes: {}, description: ''},
                Title: {value: 'xmp', attributes: {}, description: 'xmp'},
            };
            const THUMBNAIL_TAGS = {
                Compression: {id: 0x0103, value: 6, description: 'JPEG compression (thumbnails only)'},
                JPEGInterchangeFormat: {id: 0x0201, value: 506, description: '506'},
                JPEGInterchangeFormatLength: {id: 0x0202, value: 9, description: '9'},
                type: 'image/jpeg',
                image: [0xff, 0xd8, 0x74, 0x68, 0x75, 0x6d, 0x62, 0xff, 0xd9],
                base64: '/9h0aHVtYv/Z',
            };
            const CASES = [
                {
                    label: 'tags',
                    tables: {tags: [DateTime]},
                    flat: {DateTime: DATE_TIME_TAG},
                    expanded: {exif: {DateTime: DATE_TIME_TAG}},
                },
                {
                    label: 'gps',
                    tables: {groups: [gps]},
                    flat: {},
                    expanded: {gps: {Latitude: 1}},
                },
                {
                    label: 'xmp',
                    tables: {groups: [xmp]},
                    flat: XMP_TAGS,
                    expanded: {xmp: Object.assign({_raw: XMP_PACKET}, XMP_TAGS)},
                },
                {
                    label: 'thumbnail',
                    tables: {groups: [thumbnail]},
                    flat: {thumbnail: THUMBNAIL_TAGS},
                    expanded: {thumbnail: THUMBNAIL_TAGS},
                },
                {
                    label: 'tags and thumbnail',
                    tables: {tags: [DateTime], groups: [thumbnail]},
                    flat: {DateTime: DATE_TIME_TAG, thumbnail: THUMBNAIL_TAGS},
                    expanded: {exif: {DateTime: DATE_TIME_TAG}, thumbnail: THUMBNAIL_TAGS},
                },
            ];
            const domParser = new XmldomParser();

            for (const {label, tables, flat, expanded} of CASES) {
                it(`should read ${label} with or without includeUnknown and the tag filter`, async () => {
                    for (const filter of [undefined, tagFilter]) {
                        const reader = createReader(Object.assign({formats: [jpeg], tagFilter: filter, domParser}, tables));
                        for (const includeUnknown of [false, true]) {
                            const caseLabel = `${label} ${filter ? 'filtered' : ''} ${includeUnknown}`;
                            const flatTags = await reader.load(getDataView(JPEG_WITH_EVERY_IFD), {includeUnknown, expanded: false});
                            const expandedTags = await reader.load(getDataView(JPEG_WITH_EVERY_IFD), {includeUnknown, expanded: true});
                            expect(getPlainTags(flatTags), caseLabel).to.deep.equal(Object.assign({}, FILE_TAGS, JFIF_TAGS, flat));
                            expect(getPlainTags(expandedTags), caseLabel).to.deep.equal(Object.assign({file: FILE_TAGS, jfif: JFIF_TAGS}, expanded));
                        }
                    }
                });
            }

            it('should describe each id of a descriptor of more than one id', async () => {
                const reader = createReader({formats: [jpeg], tags: [WhiteBalance]});
                const cases = [
                    [ascii(WHITE_BALANCE_ALIAS_ID, 'As Shot'), {id: WHITE_BALANCE_ALIAS_ID, value: ['As Shot'], description: 'As Shot'}],
                    [short(WHITE_BALANCE_ID, 1), {id: WHITE_BALANCE_ID, value: 1, description: 'Manual white balance'}],
                ];
                for (const [entry, expected] of cases) {
                    const bytes = getDataView(getJpeg(getSof0Segment(), getExifSegment(getTiff({exifIfd: [entry]}))));
                    expect((await reader.load(bytes, {expanded: false})).WhiteBalance, expected.description).to.deep.equal(expected);
                    expect((await reader.load(bytes, {expanded: true})).exif.WhiteBalance, expected.description).to.deep.equal(expected);
                }
            });
        });

        describe('excludeTags', () => {
            const domParser = new XmldomParser();

            it('should drop xmp whether or not something caps Exif', async () => {
                for (const groups of [[exif, xmp], [xmp]]) {
                    const tags = await createReader({formats: [jpeg], groups, tagFilter, domParser}).load(getDataView(JPEG), {expanded: true, excludeTags: {xmp: true}});
                    expect(tags.xmp).to.equal(undefined);
                    const kept = await createReader({formats: [jpeg], groups, tagFilter, domParser}).load(getDataView(JPEG), {expanded: true});
                    expect(kept.xmp.Title.value).to.equal('xmp');
                }
            });

            it('should drop gps on a gps-only reader', async () => {
                const tags = await createReader({formats: [jpeg], groups: [gps], tagFilter}).load(getDataView(JPEG), {expanded: true, excludeTags: {gps: true}});

                expect(tags.gps).to.equal(undefined);
            });

            it('should drop the thumbnail whether or not something caps Exif', async () => {
                for (const groups of [[exif, thumbnail], [thumbnail]]) {
                    const tags = await createReader({formats: [jpeg], groups, tagFilter}).load(getDataView(JPEG), {expanded: true, excludeTags: {thumbnail: true}});
                    expect(tags).to.not.have.property('thumbnail');
                    expect(tags).to.not.have.property('Thumbnail');
                }
            });

            it('should drop maker notes when the MakerNote tag is excluded', async () => {
                for (const groups of [[makerNotes], [canon, pentax], [exif, makerNotes]]) {
                    const reader = createReader({formats: [jpeg], groups, tagFilter});
                    expect((await reader.load(getDataView(JPEG), {expanded: true})).makerNotes.LensModel.description).to.equal('canon lens');
                    expect((await reader.load(getDataView(JPEG), {expanded: true, includeTags: {makerNotes: true}})).makerNotes.LensModel.description).to.equal('canon lens');
                    const tags = await reader.load(getDataView(JPEG), {expanded: true, includeTags: {makerNotes: true}, excludeTags: {exif: ['MakerNote']}});
                    expect(tags.makerNotes).to.equal(undefined);
                    expect((await reader.load(getDataView(JPEG), {expanded: true, excludeTags: {exif: ['MakerNote']}})).makerNotes).to.equal(undefined);
                }
            });

            it('should let the caller\'s own includeTags entry win over its excludeTags entry for the same group', async () => {
                const reader = createReader({formats: [jpeg], groups: [exif, xmp], tagFilter, domParser});

                const tags = await reader.load(getDataView(JPEG), {expanded: true, includeTags: {xmp: true}, excludeTags: {xmp: true}});

                expect(tags.xmp.Title.value).to.equal('xmp');
            });
        });

        describe('a malformed includeTags or excludeTags', () => {
            const OPTIONS = ['includeTags', 'excludeTags'];
            const reader = createReader({formats: [jpeg], groups: [exif], tagFilter});
            const load = (options) => reader.load(getDataView(JPEG), options);
            const getValueMessage = (option, group) => 'reader.load: ' + option + '.' + group + ' must be true, false or an array of tag names or ids';

            it('should reject either option that is not an object keyed by group, without throwing', async () => {
                for (const option of OPTIONS) {
                    for (const value of [true, 1, 'exif', ['exif'], Object.assign(['exif'], {exif: true})]) {
                        let result;
                        expect(() => {
                            result = load({[option]: value});
                        }).to.not.throw();
                        await expectRejection(result, 'reader.load: ' + option + ' must be an object keyed by group', option + ' ' + String(value));
                    }
                }
            });

            it('should reject a Map, a Set or a Date as either option', async () => {
                for (const option of OPTIONS) {
                    for (const value of [new Map([['exif', true]]), new Set(['exif']), new Date()]) {
                        await expectRejection(load({[option]: value}), 'reader.load: ' + option + ' must be an object keyed by group', option + ' ' + value.constructor.name);
                    }
                }
            });

            it('should accept an object of groups without a prototype', async () => {
                const includeTags = Object.assign(Object.create(null), {exif: ['Make']});
                const excludeTags = Object.assign(Object.create(null), {exif: ['Make']});

                expect(Object.keys((await load({expanded: true, includeTags})).exif)).to.deep.equal(['Make']);
                expect((await load({expanded: true, excludeTags})).exif.Make).to.equal(undefined);
            });

            it('should reject a key that is not a group, with the list of groups', async () => {
                for (const option of OPTIONS) {
                    for (const key of ['exiff', 'gsp', 'Exif', 'thumbnails', 'constructor', 'toString', 'hasOwnProperty']) {
                        await expectRejection(load({[option]: {[key]: true}}), 'reader.load: ' + option + ' has no group \'' + key + '\': ' + GROUPS_MESSAGE, option + ' ' + key);
                    }
                    await expectRejection(load({[option]: JSON.parse('{"__proto__": true}')}), 'reader.load: ' + option + ' has no group \'__proto__\': ' + GROUPS_MESSAGE, option);
                }
            });

            it('should reject a key that is not a group whatever its value', async () => {
                for (const option of OPTIONS) {
                    for (const value of [false, undefined, ['Make']]) {
                        await expectRejection(load({[option]: {exiff: value}}), 'reader.load: ' + option + ' has no group \'exiff\': ' + GROUPS_MESSAGE, option + ' ' + String(value));
                    }
                }
            });

            it('should reject a group value that is not true, false or an array', async () => {
                for (const option of OPTIONS) {
                    for (const group of ['exif', 'gps']) {
                        for (const value of [null, 0, 1, NaN, '', 'yes', 'all', 'MakerNote', {}, {Make: true}]) {
                            await expectRejection(load({[option]: {[group]: value}}), getValueMessage(option, group), option + ' ' + group + ' ' + JSON.stringify(value));
                        }
                    }
                }
            });

            it('should reject an array element that is neither a string nor a number', async () => {
                for (const option of OPTIONS) {
                    for (const value of [[{}], [null], [undefined], [true], [['Make']], ['Make', {}], [0x010f, null]]) {
                        await expectRejection(load({[option]: {exif: value}}), getValueMessage(option, 'exif'), option + ' ' + String(value));
                        await expectRejection(load({[option]: {gps: value}}), getValueMessage(option, 'gps'), option + ' gps ' + String(value));
                    }
                }
            });

            it('should accept names and ids in one array, and an empty array', async () => {
                const named = await load({expanded: true, includeTags: {exif: ['Make', 0x010f]}});
                const excluded = await load({expanded: true, excludeTags: {exif: ['Make', 0x0110]}});

                expect(Object.keys(named.exif)).to.deep.equal(['Make']);
                expect(excluded.exif.Make).to.equal(undefined);
                expect(excluded.exif.Model).to.equal(undefined);
                expect(await load({expanded: true, excludeTags: {exif: []}})).to.deep.equal(await load({expanded: true}));
                expect(await load({expanded: true, includeTags: {exif: []}})).to.deep.equal({});
            });

            it('should accept false and undefined as a group value', async () => {
                const expected = await load({expanded: true});

                expect(await load({expanded: true, includeTags: {exif: false}})).to.deep.equal({});
                expect(await load({expanded: true, includeTags: {exif: undefined}})).to.deep.equal({});
                expect(await load({expanded: true, excludeTags: {exif: false}})).to.deep.equal(expected);
                expect(await load({expanded: true, excludeTags: {exif: undefined}})).to.deep.equal(expected);
            });

            it('should take a falsy option as a whole as no option', async () => {
                const expected = await load({expanded: true});
                for (const option of OPTIONS) {
                    for (const value of [false, 0, '', null, undefined]) {
                        expect(await load({expanded: true, [option]: value}), option + ' ' + String(value)).to.deep.equal(expected);
                    }
                }
            });

            it('should accept a known group the reader does not compose and leave it out of the result', async () => {
                const expected = await load({expanded: true});

                const included = await load({expanded: true, includeTags: {exif: ['Make'], xmp: true, gps: ['GPSLatitude'], iptc: ['By-line'], thumbnail: false}});
                const excluded = await load({expanded: true, excludeTags: {xmp: true, gps: ['GPSLatitude'], thumbnail: true}});

                expect(Object.keys(included)).to.deep.equal(['exif']);
                expect(Object.keys(included.exif)).to.deep.equal(['Make']);
                expect(excluded).to.deep.equal(expected);
            });

            it('should accept every group name as a key', async () => {
                const groupNames = ['exif', 'iptc', 'xmp', 'icc', 'photoshop', 'makerNotes', 'mpf', 'file', 'jfif', 'png', 'riff', 'gif', 'gps', 'composite', 'thumbnail'];
                const excludeTags = Object.fromEntries(groupNames.map((name) => [name, false]));
                const includeTags = Object.assign({exif: true}, excludeTags, {exif: ['Make']});

                expect(Object.keys((await load({expanded: true, includeTags})).exif)).to.deep.equal(['Make']);
                expect(await load({expanded: true, excludeTags})).to.deep.equal(await load({expanded: true}));
            });

            it('should check includeTags before excludeTags, and each key in turn', async () => {
                const includeMessage = 'reader.load: includeTags has no group \'exiff\': ' + GROUPS_MESSAGE;

                await expectRejection(load({includeTags: {exiff: true}, excludeTags: {gsp: true}}), includeMessage);
                await expectRejection(load({includeTags: {exif: 1}, excludeTags: {gsp: true}}), getValueMessage('includeTags', 'exif'));
                await expectRejection(load({includeTags: {exif: 1, exiff: true}}), getValueMessage('includeTags', 'exif'));
                await expectRejection(load({includeTags: {exiff: true, exif: 1}}), includeMessage);
                await expectRejection(load({includeTags: {exif: true}, excludeTags: {gps: 'yes', gsp: true}}), getValueMessage('excludeTags', 'gps'));
                await expectRejection(load({includeTags: 'exif', excludeTags: {gsp: true}}), 'reader.load: includeTags must be an object keyed by group');
            });

            it('should check the boolean options before includeTags and excludeTags', async () => {
                await expectRejection(load({includeTags: {exiff: true}, computed: 1}), getBooleanOptionMessage('computed'));
                await expectRejection(load({excludeTags: 'exif', expanded: 'false'}), getBooleanOptionMessage('expanded'));
            });

            it('should check the options before the DOM parser and the input data', async () => {
                restores.push(swapProperties(globalThis, {DOMParser: undefined}));
                const xmpReader = createReader({formats: [jpeg], groups: [exif, xmp], tagFilter});
                const xmpLoad = (options, data) => xmpReader.load(data === undefined ? getDataView(JPEG) : data, options);

                await expectRejection(xmpLoad({includeTags: {exiff: true}, bogus: 1}), 'reader.load: unknown option \'bogus\'');
                await expectRejection(xmpLoad({includeTags: {exiff: true}}), 'reader.load: includeTags has no group \'exiff\': ' + GROUPS_MESSAGE);
                await expectRejection(xmpLoad({excludeTags: {xmp: 'yes'}}), getValueMessage('excludeTags', 'xmp'));
                await expectRejection(xmpLoad({includeTags: {exif: [{}]}}, 'not an image'), getValueMessage('includeTags', 'exif'));
                expect((await getRejection(xmpLoad({includeTags: {exif: true}}, 'not an image'))).message).to.contain('no DOM parser is available');
                await expectRejection(xmpLoad({includeTags: {exif: true}, domParser: new XmldomParser()}), DOM_PARSER_OPTION_MESSAGE);
                await expectRejection(xmpLoad({includeTags: {exif: true}, domParser: new XmldomParser()}, 'not an image'), DOM_PARSER_OPTION_MESSAGE);
                const parserReader = createReader({formats: [jpeg], groups: [exif, xmp], tagFilter, domParser: new XmldomParser()});
                await expectRejection(parserReader.load('not an image', {includeTags: {exif: true}}), INPUT_MESSAGE);
            });
        });

        it('should give the thumbnail base64 without Buffer', async () => {
            const bytes = getBytes(JPEG);
            restores.push(swapProperties(globalThis, {Buffer: undefined}));

            const tags = await createReader({formats: [jpeg], groups: [exif, thumbnail]}).load(bytes);

            expect(tags.thumbnail.base64).to.equal(btoa(THUMBNAIL_IMAGE));
        });

        it('should give no thumbnail base64 without btoa', async () => {
            restores.push(swapProperties(globalThis, {btoa: undefined}));

            const tags = await createReader({formats: [jpeg], groups: [thumbnail]}).load(getDataView(JPEG));

            expect(tags.thumbnail.base64).to.equal(undefined);
        });

        it('should give the MPF images their base64', async () => {
            const imageSize = 12;
            const mpfTiff = 'MM\x00\x2a' + getByteStringFromNumber(8, 4)
                + getByteStringFromNumber(2, 2)
                + '\xb0\x01' + getByteStringFromNumber(4, 2) + getByteStringFromNumber(1, 4) + getByteStringFromNumber(1, 4)
                + '\xb0\x02' + getByteStringFromNumber(7, 2) + getByteStringFromNumber(16, 4) + getByteStringFromNumber(38, 4)
                + getByteStringFromNumber(0, 4)
                + getByteStringFromNumber(0, 4) + getByteStringFromNumber(imageSize, 4) + getByteStringFromNumber(0, 4) + getByteStringFromNumber(0, 4);
            const image = getJpeg(getSof0Segment(), getJfifSegment(), getMpfSegment(mpfTiff));

            const tags = await createReader({formats: [jpeg], groups: [mpf]}).load(getDataView(image));

            expect(tags.mpf.Images).to.have.length(1);
            expect(tags.mpf.Images[0].base64).to.equal(btoa(image.slice(0, imageSize)));
        });

        it('should read the same without the tag filter as with it when the load filters nothing', async () => {
            const domParser = new XmldomParser();
            const allGroupsButExif = allGroups.filter((group) => group !== exif);
            const compositions = [
                {formats: allFormats, groups: allGroups},
                {formats: FORMATS_BUT_XML, groups: [canon, pentax]},
                {formats: allFormats, groups: allGroupsButExif},
                {formats: FORMATS_BUT_XML, tags: [DateTime]},
                {formats: FORMATS_BUT_XML, tags: [GPSLatitude]},
                {formats: FORMATS_BUT_XML, tags: [ByLine, Headline]},
                {formats: FORMATS_BUT_XML, groups: [exif], tags: [ByLine]},
            ].concat([exif, iptc, xmp, icc, photoshop, mpf, canon, pentax, makerNotes, gps, composite, thumbnail].map((group) => ({formats: FORMATS_BUT_XML, groups: [group]})));
            const images = [['Canon maker note', getBytes(JPEG)]].concat(['test.jpg', 'test-iptc.jpg', 'test.png', 'test.tiff', 'test.heic', 'test.avif', 'test.jxl', 'test.gif']
                .map((fileName) => [fileName, fs.readFileSync(path.join(IMAGES_PATH, fileName))]));
            for (const [fileName, bytes] of images) {
                for (const tables of compositions) {
                    const reader = createReader(Object.assign({domParser}, tables));
                    const filteredReader = createReader(Object.assign({tagFilter, domParser}, tables));
                    for (const expanded of [false, true]) {
                        const label = [fileName, getKeys(tables.groups), getKeys(tables.tags), expanded].join(' ');
                        expect(await reader.load(bytes, {expanded}), label).to.deep.equal(await filteredReader.load(bytes, {expanded}));
                    }
                }
            }
        });

        it('should match the default entry for every format and group', async () => {
            const domParser = new XmldomParser();
            const allReader = createReader({formats: allFormats, groups: allGroups, domParser});
            for (const fileName of ['test.jpg', 'test-iptc.jpg', 'test.png', 'test.tiff', 'test.heic', 'test.avif', 'test.jxl', 'test.gif']) {
                const bytes = fs.readFileSync(path.join(IMAGES_PATH, fileName));
                for (const expanded of [false, true]) {
                    const expected = await ExifReader.load(bytes, {async: true, expanded, domParser});
                    if (expanded) {
                        delete expected.pngFile;
                        delete expected.pngText;
                    }
                    expect(await allReader.load(bytes, {expanded}), fileName).to.deep.equal(withThumbnailKey(expected));
                }
            }
        });
    });
});

// A copy of src/ outside the repository shares no module with any other graph, as a CDN bundle of one subpath.
function importFromCopy(copiesPath, copyName, modulePath) {
    const copyPath = path.join(copiesPath, copyName);
    fs.cpSync(SRC_PATH, copyPath, {recursive: true});
    return import(pathToFileURL(path.join(copyPath, modulePath)).href);
}

async function expectSameTagsForTrackedImages(reader, expectedReader) {
    for (const fileName of TRACKED_IMAGES) {
        const bytes = fs.readFileSync(path.join(IMAGES_PATH, fileName));
        for (const expanded of [true, false]) {
            const label = fileName + ' expanded ' + expanded;
            const expected = await expectedReader.load(bytes, {expanded}).then((tags) => tags, (error) => {
                throw new Error(label + ': the single-graph reader rejected with ' + error.message);
            });
            expect(await reader.load(bytes, {expanded}), label).to.deep.equal(expected);
        }
    }
}

function getCompositeTags(tags) {
    return Object.fromEntries(COMPOSITE_TAG_NAMES.filter((name) => name in tags).map((name) => [name, tags[name]]));
}

function getGroup(kind, emits) {
    return {
        brand: GROUP_BRAND,
        key: kind,
        consumes: [kind],
        emits,
        read: () => ({tags: {}}),
        merge: () => ({slot: kind, mode: 'assign'}),
    };
}

function getKeys(table) {
    return (table || []).map((value) => value.key || value.name).join('+');
}

function sliceStub() {
    return undefined;
}

function getBytes(data) {
    return new Uint8Array(getDataView(data).buffer);
}

function expectCreateReaderError(tables, message, label) {
    let error;
    try {
        createReader(tables);
    } catch (thrown) {
        error = thrown;
    }
    expect(error, label).to.be.an.instanceof(TypeError);
    expect(error.message, label).to.equal(message);
}

// Records each call and decompresses with node:zlib, which honours maxOutputLength.
function getRecordingDecompress(calls, maxDecompressedSize) {
    return {
        brotli: (data, options) => {
            calls.push(['brotli', data, options]);
            return brotliDecompressSync(data, options);
        },
        deflate: (data, options) => {
            calls.push(['deflate', data, options]);
            return inflateSync(data, options);
        },
        maxDecompressedSize,
    };
}

function getBooleanOptionMessage(option) {
    return 'reader.load: ' + option + ' must be true or false';
}

function getRejection(promise) {
    return promise.then(() => {
        throw new Error('Expected a rejection.');
    }, (error) => error);
}

async function expectRejection(promise, message, label) {
    const error = await getRejection(promise);
    expect(error, label).to.be.an.instanceof(TypeError);
    expect(error.message, label).to.equal(message);
}

function getPlainTags(tags) {
    return JSON.parse(JSON.stringify(tags, (key, value) => (value instanceof ArrayBuffer ? Array.from(new Uint8Array(value)) : value)));
}

// The default entry returns the thumbnail as Thumbnail, a composed reader as thumbnail.
function withThumbnailKey(defaultEntryTags) {
    const renamed = {};
    for (const key of Object.keys(defaultEntryTags)) {
        renamed[key === 'Thumbnail' ? 'thumbnail' : key] = defaultEntryTags[key];
    }
    return renamed;
}
