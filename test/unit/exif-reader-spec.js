/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {deflateSync} from 'node:zlib';
import {expect} from 'chai';
import {DOMParser as XmldomParser} from '@xmldom/xmldom';
import {getCharacterArray} from '../../src/utils.js';
import {getBase64Image} from '../../src/base64-image.js';
import DOMParser from '../../src/dom-parser.js';
import * as ExifReader from '../../src/exif-reader.js';
import ByteOrder from '../../src/byte-order.js';
import {getArrayBuffer, getDataView, getByteStringFromNumber, getConsoleWarnSpy, swapProperties} from './test-utils.js';
import Constants from '../../src/constants.js';
import {validateComposition} from '../../src/engine.js';
import ImageHeader from '../../src/image-header.js';
import Composition from '../../src/composable/composition.js';
import * as Formats from '../../src/composable/formats.js';
import {jpegHeader} from '../../src/composable/formats/jpeg.js';
import {pngHeader} from '../../src/composable/formats/png.js';
import {exif as exifGroup} from '../../src/composable/groups/exif.js';
import {iptc as iptcGroup} from '../../src/composable/groups/iptc.js';
import {xmp as xmpGroup} from '../../src/composable/groups/xmp.js';
import {icc as iccGroup} from '../../src/composable/groups/icc.js';
import {mpf as mpfGroup} from '../../src/composable/groups/mpf.js';
import {photoshop as photoshopGroup} from '../../src/composable/groups/photoshop.js';
import {makerNotes as makerNotesGroup} from '../../src/composable/groups/maker-notes.js';
import {thumbnail as thumbnailGroup} from '../../src/composable/groups/thumbnail.js';
import {gps as gpsGroup} from '../../src/composable/groups/gps.js';
import {composite as compositeGroup} from '../../src/composable/groups/composite.js';
import Tags from '../../src/tags.js';
import TagNames from '../../src/tag-names.js';
import MpfTags from '../../src/mpf-tags.js';
import FileTags from '../../src/file-tags.js';
import JxlFileTags from '../../src/jxl-file-tags.js';
import IsoBmffFileTags from '../../src/iso-bmff-file-tags.js';
import JfifTags from '../../src/jfif-tags.js';
import IptcTags from '../../src/iptc-tags.js';
import XmpTags from '../../src/xmp-tags.js';
import IccTags from '../../src/icc-tags.js';
import CanonTags from '../../src/canon-tags.js';
import PentaxTags from '../../src/pentax-tags.js';
import PhotoshopTags from '../../src/photoshop-tags.js';
import PngFileTags from '../../src/png-file-tags.js';
import PngTextTags from '../../src/png-text-tags.js';
import PngTags from '../../src/png-tags.js';
import Vp8xTags from '../../src/vp8x-tags.js';
import GifFileTags from '../../src/gif-file-tags.js';
import Thumbnail from '../../src/thumbnail.js';
import Composite from '../../src/composite.js';
import TagNames0thIfd from '../../src/tag-names-0th-ifd.js';
import TagNamesGpsIfd from '../../src/tag-names-gps-ifd.js';
import TagNamesInteroperabilityIfd from '../../src/tag-names-interoperability-ifd.js';
import {
    TAG_MAKE,
    ascii,
    getTiff,
    getNaaBlock,
    headline,
    getIccProfile,
    getXmpPacket,
    getJpeg,
    getExifSegment,
    getXmpSegment,
    getExtendedXmpSegment,
    getIptcSegment,
    getIccSegment,
    getMpfSegment,
    getJfifSegment,
    getSof0Segment,
    getPng as getInventoryPng,
    getTextChunk,
    getZtxtChunk,
    getExifRawProfile,
    getIptcRawProfile,
    getExifChunk,
    getIccpChunk,
    getXmpChunk,
    getPhysChunk,
    deflate as deflateText,
    getJxl,
    getBox,
    getExifBox,
    getXmlBox,
    getBrobBox,
    getPaddingChunk,
} from './loadview-inventory-images.js';

const OFFSET_TEST_VALUE = 4711;
const XMP_FIELD_LENGTH_TEST_VALUE = 47;
const SECOND_OFFSET_TEST_VALUE = 4758;
const OFFSET_TEST_VALUE_ICC2_1 = 27110;
const OFFSET_TEST_VALUE_ICC2_2 = 47110;
const OFFSET_TEST_VALUE_ICC2_3 = 67110;
const OFFSET_TEST_VALUE_MAKER_NOTE = 4812;
const WEBP_IMAGE_DATA_LENGTH = 2 * 1024 * 1024;
const PNG_IDAT_LENGTH = 1024 * 1024;
const PNG_IEND_CHUNK_LENGTH = 12;
// The signature (8 bytes), the IHDR chunk (12 + 13) and the tEXt chunk (12 + 13).
const PNG_TEXT_FIRST_METADATA_END = 58;

const restoreFunctions = [];

describe('exif-reader', function () {
    afterEach(() => {
        while (restoreFunctions.length > 0) {
            restoreFunctions.pop()();
        }
    });

    it('should throw an error if the passed buffer is non-compliant', () => {
        expect(() => ExifReader.load()).to.throw();
    });

    it('should expose UnsupportedFormatError next to MetadataMissingError', () => {
        expect(ExifReader.errors.UnsupportedFormatError).to.be.a('function');
        expect(ExifReader.errors.MetadataMissingError).to.be.a('function');
        expect(ExifReader.default.errors).to.equal(ExifReader.errors);
    });

    for (const async of [false, true]) {
        it(`should throw an UnsupportedFormatError synchronously from loadView for noise, async ${async}`, () => {
            expect(() => ExifReader.loadView(getDataView('-'.repeat(32)), {async}))
                .to.throw(ExifReader.errors.UnsupportedFormatError, /^Invalid image format$/);
        });
    }

    describe('managing file loading internally', () => {
        const IMAGE = '<image>';
        const TAGS = {MyTag: 42};
        const DATA_URI_BASE64 = `data:image/png;base64,${getBase64Image(IMAGE)}`;
        const DATA_URI_URL_ENC = `data:image/png,${encodeURIComponent(IMAGE)}`;

        beforeEach(() => {
            // The real loadView runs. The prefix check verifies that the
            // loader delivered the image bytes intact to the parser.
            swap(ImageHeader, {
                parseAppMarkers(dataView) {
                    if (getAsciiPrefix(dataView, IMAGE.length) !== IMAGE) {
                        throw new Error('DataView error, does not match image.');
                    }
                    return {blocks: [{kind: 'file', dataOffset: OFFSET_TEST_VALUE}]};
                }
            });
            swapTagsRead(FileTags, TAGS);
        });

        describe('loading from URL in a browser context', () => {
            const URL = 'https://domain.com/path/to/image.jpg';

            beforeEach(() => {
                this.originalWindow = global.window;
                this.originalFetch = global.fetch;
                global.window = {};
                global.fetch = (url) => {
                    if (url !== URL) {
                        throw new Error();
                    }
                    return Promise.resolve({
                        arrayBuffer() {
                            return getDataView(IMAGE).buffer;
                        }
                    });
                };
            });

            afterEach(() => {
                global.window = this.originalWindow;
                global.fetch = this.originalFetch;
            });

            it('should load data from a remote location when a URL is passed in', (done) => {
                ExifReader.load(URL).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should load data when a base64-encoded data URI is passed in', (done) => {
                ExifReader.load(DATA_URI_BASE64).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should load a data URI with outer spaces, an uppercase ;BASE64 and a fragment', async () => {
                const tags = await ExifReader.load(' ' + DATA_URI_BASE64.replace(';base64,', ';BASE64,') + '#x');

                expect(tags).to.deep.equal(TAGS);
            });

            it('should load data when a URL-encoded data URI is passed in', (done) => {
                ExifReader.load(DATA_URI_URL_ENC).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should reject with the HTTP status when a remote fetch returns 404', async () => {
                global.fetch = () => Promise.resolve({
                    status: 404,
                    statusText: 'Not Found',
                    headers: {get: () => null},
                    arrayBuffer() {
                        return Promise.resolve(new ArrayBuffer(8));
                    }
                });

                let error;
                try {
                    await ExifReader.load(URL);
                } catch (e) {
                    error = e;
                }

                expect(error).to.be.an('error');
                expect(error.message).to.contain('404');
            });

            it('should reject with the HTTP status when a remote fetch returns 500', async () => {
                global.fetch = () => Promise.resolve({
                    status: 500,
                    statusText: 'Internal Server Error',
                    headers: {get: () => null},
                    arrayBuffer() {
                        return Promise.resolve(new ArrayBuffer(8));
                    }
                });

                let error;
                try {
                    await ExifReader.load(URL);
                } catch (e) {
                    error = e;
                }

                expect(error).to.be.an('error');
                expect(error.message).to.contain('500');
            });
        });

        describe('loading from URL in a Node.js context', () => {
            const URL = 'https://domain.com/path/to/image.jpg';
            const HTTP_URL = URL.replace('https', 'http');
            const OTHER_PROTOCOL_URL = 'app://domain.com/path/to/image.jpg';
            let getEvents;
            let getResult;
            let httpResponse;

            beforeEach(() => {
                // In case the tests are run on a newer Node version (18+) with a native fetch function we disable
                // the fetch function to not accidentally go down that execution path during these tests.
                this.originalWindow = global.window;
                this.originalFetch = global.fetch;
                global.window = {};
                delete global.fetch;

                getEvents = {
                    data(callback) {
                        setTimeout(() => callback(IMAGE), 0);
                    },
                    end(callback) {
                        setTimeout(() => callback(), 0);
                    }
                };
                getResult = {on: () => undefined};
                httpResponse = {
                    statusCode: 200,
                    on(eventName, responseCallback) {
                        setTimeout(() => getEvents[eventName] && getEvents[eventName](responseCallback), 0);
                    },
                    destroy: () => undefined
                };
                this.originalNonWebpackRequire = global.__non_webpack_require__;
                global.__non_webpack_require__ = function (moduleName) {
                    if (/^https?$/.test(moduleName)) {
                        return {
                            get(url, options, callback) {
                                if ((url !== URL) && (url !== HTTP_URL) && (url !== OTHER_PROTOCOL_URL)) {
                                    throw new Error('Error.');
                                }
                                setTimeout(() => callback(httpResponse), 0);
                                return getResult;
                            }
                        };
                    }
                };
            });

            afterEach(() => {
                global.window = this.originalWindow;
                global.fetch = this.originalFetch;
            });

            it('should load data from a remote location when an HTTPS URL is passed in', (done) => {
                ExifReader.load(URL).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should load data from a remote location when an HTTP URL is passed in', (done) => {
                ExifReader.load(HTTP_URL).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should load data from a remote location when a URL with another protocol is passed in', (done) => {
                ExifReader.load(OTHER_PROTOCOL_URL).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should fail when Node.js\' require is missing', async () => {
                const error = await loadWithoutNodeModules(URL);

                expect(error).to.be.an('error');
                expect(error.message).to.equal('Node http support is not available.');
            });

            it('should fail when the get request fails', (done) => {
                getResult = {
                    on(eventName, callback) {
                        if (eventName === 'error') {
                            callback('Error.');
                        }
                    }
                };
                ExifReader.load(URL).catch(() => done());
            });

            it('should fail when request response code is not 2XX', (done) => {
                httpResponse.statusCode = 500;
                ExifReader.load(URL).catch(() => done());
            });

            it('should fail when request response reading fails', (done) => {
                getEvents.error = (callback) => callback('Error.');
                ExifReader.load(URL).catch(() => done());
            });
        });

        describe('loading from file path', () => {
            const FILENAME = '/path/to/image.jpg';
            const FILE_DESCRIPTOR = 42;
            let fsMethods;

            beforeEach(() => {
                fsMethods = {
                    open(filename, callback) {
                        if (filename === FILENAME) {
                            callback(undefined, FILE_DESCRIPTOR);
                        } else {
                            callback('Error.');
                        }
                    },
                    stat(filename, callback) {
                        if (filename === FILENAME) {
                            callback(undefined, {size: 4711});
                        } else {
                            callback('Error.');
                        }
                    },
                    read(fd, {buffer}, callback) {
                        if (fd === FILE_DESCRIPTOR) {
                            buffer.write(IMAGE);
                            callback(undefined, buffer.length);
                        } else {
                            callback('Error.');
                        }
                    },
                    close(fd, callback) {
                        if (fd === FILE_DESCRIPTOR) {
                            callback(undefined);
                        } else {
                            callback('Error.');
                        }
                    }
                };
                this.originalNonWebpackRequire = global.__non_webpack_require__;
                global.__non_webpack_require__ = function (moduleName) {
                    if (moduleName === 'fs') {
                        return fsMethods;
                    }
                };
            });

            afterEach(() => {
                global.__non_webpack_require__ = this.originalNonWebpackRequire;
            });

            it('should load data from a file on disk when a path is passed in', (done) => {
                ExifReader.load(FILENAME).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should fail when Node.js\' require is missing', async () => {
                const error = await loadWithoutNodeModules(FILENAME);

                expect(error).to.be.an('error');
                expect(error.message).to.equal('Node file system support is not available.');
            });

            it('should fail if opening a file fails', (done) => {
                fsMethods.open = (_, callback) => callback('Error.');
                ExifReader.load(FILENAME).catch(() => done());
            });

            it('should fail if reading the file size fails', (done) => {
                fsMethods.stat = (_, callback) => callback('Error.');
                ExifReader.load(FILENAME).catch(() => done());
            });

            it('should fail if reading a file fails', (done) => {
                fsMethods.read = (_0, _1, callback) => callback('Error.');
                ExifReader.load(FILENAME).catch(() => done());
            });

            it('should NOT fail if closing a file fails', (done) => {
                fsMethods.close = (_, callback) => callback('Error.');
                ExifReader.load(FILENAME).then(() => done());
            });
        });

        describe('loading from a File object', () => {
            let file;
            let onReadStart;

            beforeEach(() => {
                this.originalWindow = global.window;
                global.window = {};
                this.originalFile = global.File;
                this.originalFileReader = global.FileReader;
                global.File = function () {
                    // Not used for anything.
                };
                onReadStart = {
                    callback() {
                        this.onload({
                            target: {
                                result: getDataView(IMAGE).buffer
                            }
                        });
                    }
                };
                global.FileReader = function () {
                    this.readAsArrayBuffer = (_file) => {
                        if (_file === file) {
                            setTimeout(onReadStart.callback.bind(this), 0);
                        }
                    };
                };
                file = new global.File();
            });

            afterEach(() => {
                global.window = this.originalWindow;
                global.File = this.originalFile;
                global.FileReader = this.originalFileReader;
            });

            it('should load data from a File object', (done) => {
                ExifReader.load(file).then((tags) => {
                    expect(tags).to.deep.equal(TAGS);
                    done();
                });
            });

            it('should fail if reading a file fails', (done) => {
                onReadStart = {
                    callback() {
                        this.onerror();
                    }
                };
                ExifReader.load(file).catch(() => done());
            });
        });
    });

    it('should return the same tags for a Uint8Array as for its ArrayBuffer', () => {
        const image = getExifJpegWithThumbnail('\xff\xd8\xff\xdbTHUMBNAIL\xff\xd9');

        const bufferTags = ExifReader.load(getArrayBuffer(image));
        const uint8ArrayTags = ExifReader.load(new Uint8Array(getArrayBuffer(image)));

        expect(uint8ArrayTags.Thumbnail.type).to.equal('image/jpeg');
        expect(uint8ArrayTags).to.deep.equal(bufferTags);
    });

    it('should throw a TypeError for a Buffer-like object that is not a typed array', () => {
        expect(() => ExifReader.load(getBufferLikeData('\x00\x00\x00\x00'))).to.throw(TypeError, /typed array/);
    });

    it('should give no tags when the finder found nothing', () => {
        swapImageHeader({});
        expect(ExifReader.loadView()).to.deep.equal({});
    });

    it('should be able to find file data segment', () => {
        const myTags = {MyTag: 42};
        swapForLoadView({blocks: [{kind: 'file', dataOffset: OFFSET_TEST_VALUE}]}, FileTags, myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    describe('blocks hidden in sync mode', () => {
        // Decision 2026-10-21: the finder reports zTXt and iCCP chunks in every
        // mode, but sync mode must keep leaving them unread.
        const ZTXT_BLOCK = {kind: 'pngText', compression: 'deflate', text: {chunkType: 'zTXt', name: 'K', valueOffset: 20, valueLength: 2}};
        const ICCP_BLOCK = {kind: 'icc', compression: 'deflate', chunks: [{offset: 20, length: 2, chunkNumber: 1, chunksTotal: 1, profileName: 'P', compressionMethod: 0}]};

        it('should not read a zTXt text block or an iCCP block in sync mode, and read them in async mode', async () => {
            for (const block of [ZTXT_BLOCK, ICCP_BLOCK]) {
                const textReadCalls = countReadCalls([PngTextTags], () => ({tags: {}}));
                const iccReadCalls = countReadCalls([IccTags], () => ({}));
                const readCalls = () => textReadCalls() + iccReadCalls();
                swapImageHeader({blocks: [block]});

                expect(ExifReader.loadView(getDataView('\x00'.repeat(32))), block.kind).to.deep.equal({});
                expect(readCalls(), block.kind).to.equal(0);
                expect(await ExifReader.loadView(getDataView('\x00'.repeat(32)), {async: true}), block.kind).to.deep.equal({});
                expect(readCalls(), block.kind).to.equal(1);
            }
        });

        it('should leave a zTXt chunk and a compressed iCCP chunk unread and out of metadataRange in sync mode of a real PNG', async () => {
            const png = getInventoryPng(
                getTextChunk('Comment', 'Text'),
                getZtxtChunk('Title', 'compressed'),
                getIccpChunk('Profile', 0, deflateText(getIccProfile('TEST')))
            );
            const options = {expanded: true, includeOffsets: true};

            const syncTags = ExifReader.loadView(getDataView(png), options);
            const asyncTags = await ExifReader.loadView(getDataView(png), {...options, async: true});

            expect(syncTags.pngText.Comment.description).to.equal('Text');
            expect(syncTags.pngText.Title).to.equal(undefined);
            expect(syncTags.icc).to.equal(undefined);
            expect(syncTags.metadataRange.blocks.map(({type}) => type)).to.deep.equal(['file', 'png']);
            expect(asyncTags.pngText.Comment.description).to.equal('Text');
            expect(asyncTags.pngText.Title.description).to.equal('compressed');
            expect(asyncTags.icc).to.not.equal(undefined);
            expect(asyncTags.metadataRange.blocks.map(({type}) => type)).to.deep.equal(['file', 'png', 'png', 'icc']);
        });

        it('should read an uncompressed tEXt block in both modes', async () => {
            swapImageHeader({blocks: [getTextBlock(20)]});
            swap(PngTextTags, {read: () => ({tags: {MyTag: 42}})});

            expect(ExifReader.loadView(getDataView('\x00'.repeat(32)))).to.deep.equal({MyTag: 42});
            expect(await ExifReader.loadView(getDataView('\x00'.repeat(32)), {async: true})).to.deep.equal({MyTag: 42});
        });

        it('should read neither a compressed iTXt block nor a brob block in sync mode', () => {
            const readCalls = countReadCalls([PngTextTags], () => ({tags: {}}));
            const compressedItxtBlock = {kind: 'pngText', compression: 'deflate', text: {chunkType: 'iTXt', name: 'K', valueOffset: 20, valueLength: 2}};
            swapImageHeader({blocks: [compressedItxtBlock]});

            expect(ExifReader.loadView(getDataView('\x00'.repeat(32)))).to.deep.equal({});
            expect(readCalls()).to.equal(0);

            swapImageHeader({blocks: [{kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10}]});
            const tagsReadCalls = countReadCalls([Tags], () => ({tags: {}, byteOrder: ByteOrder.BIG_ENDIAN}));

            expect(ExifReader.loadView(getDataView('\x00'.repeat(32)))).to.deep.equal({});
            expect(tagsReadCalls()).to.equal(0);
        });
    });

    it('should read at most 4096 PNG text chunks, the first ones, and still cover the rest in metadataRange', () => {
        const textChunks = [];
        for (let i = 0; i < 4097; i++) {
            textChunks.push(getPngChunk('tEXt', `k${i}\x00v`));
        }
        const png = getPngWithChunks(...textChunks);

        const tags = ExifReader.loadView(getDataView(png), {expanded: true, includeOffsets: true});

        expect(Object.keys(tags.pngText)).to.have.lengthOf(4096);
        expect(tags.pngText.k0.value).to.equal('v');
        expect(tags.pngText.k4095.value).to.equal('v');
        expect(tags.pngText).to.not.have.property('k4096');
        expect(tags.metadataRange.end).to.equal(png.length - 12);
    });

    it('should leave out the PNG header fields that a short IHDR chunk does not hold', () => {
        const png = '\x89PNG\r\n\x1a\n'
            + getPngChunk('IHDR', getByteStringFromNumber(100, 4) + getByteStringFromNumber(50, 4))
            + getPngChunk('tEXt', 'k\x00v')
            + getPngChunk('IEND', '');

        const expandedTags = ExifReader.load(getArrayBuffer(png), {expanded: true});
        const flatTags = ExifReader.load(getArrayBuffer(png));

        expect(expandedTags.pngFile).to.deep.equal({
            'Image Width': {value: 100, description: '100px'},
            'Image Height': {value: 50, description: '50px'}
        });
        expect(expandedTags.pngText.k.value).to.equal('v');
        expect(flatTags).to.include.keys('Image Width', 'Image Height', 'k');
        expect(flatTags).to.not.have.any.keys('Bit Depth', 'Color Type', 'Compression', 'Filter', 'Interlace');
    });

    it('should keep the widened last entry of a capped metadataRange in sync mode when its own chunk is a zTXt', () => {
        // IHDR takes the first of the 4096 entries, so the tEXt chunk widens the last zTXt entry.
        const png = getPngWithChunks(getPngChunk('zTXt', 'k\x00\x00v').repeat(4095), getPngChunk('tEXt', 'last\x00v'));

        const tags = ExifReader.loadView(getDataView(png), {expanded: true, includeOffsets: true});

        expect(tags.pngText.last.value).to.equal('v');
        expect(tags.metadataRange.blocks).to.have.lengthOf(2);
        expect(tags.metadataRange.blocks[1].type).to.equal('png');
        expect(tags.metadataRange.end).to.equal(png.length - 12);
    });

    it('should read the ISO-BMFF file block with HEIC or AVIF support, not without both', () => {
        swapImageHeader({blocks: [{kind: 'isoBmffFile', imageDimensionsOffset: OFFSET_TEST_VALUE}]});
        swapIsoBmffFileTagsRead({MyTag: 42});

        expect(ExifReader.loadView()).to.deep.equal({MyTag: 42});

        swap(Constants, {USE_HEIC: false});

        expect(ExifReader.loadView()).to.deep.equal({MyTag: 42});

        swap(Constants, {USE_HEIC: true, USE_AVIF: false});

        expect(ExifReader.loadView()).to.deep.equal({MyTag: 42});

        swap(Constants, {USE_HEIC: false});
        const readCalls = countReadCalls([IsoBmffFileTags], () => ({MyTag: 42}));

        expect(ExifReader.loadView()).to.deep.equal({});
        expect(readCalls()).to.equal(0);
    });

    it('should drop a block of an unknown kind in both modes', async () => {
        swapImageHeader({blocks: [{kind: 'bogus', dataOffset: OFFSET_TEST_VALUE}]});

        expect(ExifReader.loadView(getDataView('\x00'.repeat(32)))).to.deep.equal({});
        expect(await ExifReader.loadView(getDataView('\x00'.repeat(32)), {async: true})).to.deep.equal({});
    });

    it('should not read an xmp or icc block without chunks in either mode', async () => {
        const readCalls = countReadCalls([XmpTags, IccTags], () => ({MyTag: 42}));
        swapImageHeader({blocks: [{kind: 'xmp', chunks: []}, {kind: 'icc', chunks: []}]});

        expect(ExifReader.loadView(getDataView('\x00'.repeat(32)))).to.deep.equal({});
        expect(await ExifReader.loadView(getDataView('\x00'.repeat(32)), {async: true})).to.deep.equal({});
        expect(readCalls()).to.equal(0);
    });

    it('should be able to find JFIF data segment', () => {
        const myTags = {MyTag: 42};
        swapForLoadView({blocks: [{kind: 'jfif', dataOffset: OFFSET_TEST_VALUE}]}, JfifTags, myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find Exif APP segment', () => {
        const myTags = {MyExifTag: 42};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should skip Exif but keep other data when Tags.read throws on a malformed TIFF header', () => {
        swapImageHeader({fileType: {value: 'heic', description: 'HEIC'}, blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]});
        swap(Tags, {
            read() {
                throw new Error('Illegal byte order value. Faulty image.');
            },
        });

        let tags;
        expect(() => {
            tags = ExifReader.loadView({}, {expanded: true});
        }).to.not.throw();
        // Exif is skipped (no tags), but the rest of the result is intact.
        expect(tags.exif).to.deep.equal({});
        expect(tags.file.FileType).to.deep.equal({value: 'heic', description: 'HEIC'});
    });

    it('should pass xmpDataView from BMFF multi-extent items to XmpTags.read instead of the source dataView', () => {
        const myTags = {MyXmpTag: 99};
        const SYNTHETIC = {synthetic: true};
        swapImageHeader({blocks: [{kind: 'xmp', chunks: [{dataOffset: 0, length: 4}], dataView: SYNTHETIC}]});
        let capturedDataView;
        swap(XmpTags, {
            read(dataView) {
                capturedDataView = dataView;
                return myTags;
            },
        });

        expect(ExifReader.loadView({})).to.deep.equal(myTags);
        expect(capturedDataView).to.equal(SYNTHETIC);
    });

    it('should pass exifDataView from BMFF multi-extent items to CanonTags.read instead of the source dataView', () => {
        const myExifTags = {
            Make: {value: ['Canon']},
            MakerNote: {value: [1, 2, 3]}
        };
        const SYNTHETIC = {synthetic: true};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE, dataView: SYNTHETIC}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        let capturedDataView;
        swap(CanonTags, {
            read(dataView) {
                capturedDataView = dataView;
                return {AutoRotate: 42};
            }
        });

        ExifReader.loadView();
        expect(capturedDataView).to.equal(SYNTHETIC);
    });

    it('should pass exifDataView from BMFF multi-extent items to PentaxTags.read instead of the source dataView', () => {
        const myExifTags = {
            MakerNote: {value: getCharacterArray('PENTAX \x00\x00\x00')}
        };
        const SYNTHETIC = {synthetic: true};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE, dataView: SYNTHETIC}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        let capturedDataView;
        swap(PentaxTags, {
            read(dataView) {
                capturedDataView = dataView;
                return {LensType: {value: 1, description: '1'}};
            }
        });

        ExifReader.loadView();
        expect(capturedDataView).to.equal(SYNTHETIC);
    });

    it('should pass the decoded-value budget of the Exif read on to CanonTags.read and MpfTags.read', () => {
        const capturedBudgets = captureDecodedValueBudgets({
            Make: {value: ['Canon']},
            MakerNote: {value: [1, 2, 3]}
        });

        ExifReader.loadView(getDataView('\x00'.repeat(16)));

        expect(capturedBudgets.exif).to.be.an('object');
        expect(capturedBudgets.exif.remaining).to.be.a('number');
        expect(capturedBudgets.makerNotes).to.equal(capturedBudgets.exif);
        expect(capturedBudgets.mpf).to.equal(capturedBudgets.exif);
    });

    it('should pass the decoded-value budget of the Exif read on to PentaxTags.read', () => {
        const capturedBudgets = captureDecodedValueBudgets({
            MakerNote: {value: getCharacterArray('PENTAX \x00\x00\x00')}
        });

        ExifReader.loadView(getDataView('\x00'.repeat(16)));

        expect(capturedBudgets.exif).to.be.an('object');
        expect(capturedBudgets.exif.remaining).to.be.a('number');
        expect(capturedBudgets.makerNotes).to.equal(capturedBudgets.exif);
    });

    it('should pass the decoded-value budget of the Exif read on to the Exif read of a raw profile', () => {
        const budgets = captureTagsReadBudgets();
        const png = getPngWithChunks(getPngChunk('eXIf', 'MM\x00\x2a' + getByteStringFromNumber(8, 4) + '\x00\x00'), getPngChunk('tEXt', 'Raw profile type exif\x00' + getRawExifProfile('MM\x00\x2a' + getByteStringFromNumber(8, 4) + '\x00\x00')));

        ExifReader.loadView(getDataView(png));

        expect(budgets).to.have.lengthOf(2);
        expect(budgets[0]).to.be.an('object');
        expect(budgets[1]).to.equal(budgets[0]);
    });

    it('should give the Exif read of a raw profile a decoded-value budget sized from the file when there is no Exif', () => {
        const budgets = captureTagsReadBudgets();
        const png = getPngWithChunks(getPngChunk('tEXt', 'Raw profile type exif\x00' + getRawExifProfile('MM\x00\x2a' + getByteStringFromNumber(8, 4) + '\x00\x00')));

        ExifReader.loadView(getDataView(png));

        expect(budgets).to.have.lengthOf(1);
        expect(budgets[0]).to.deep.equal({
            remaining: 4 * png.length,
            ifdEntriesRemaining: 4 * Math.floor(png.length / 12),
            decompressedAllowanceRemaining: 1024 * 1024,
            iptcDatasetsRemaining: 1024 + Math.floor(png.length / 48),
            decompressedIptcAllowanceRemaining: 8192
        });
    });

    it('should pass the decoded-value budget of the Exif read on to the IPTC read of IPTC-NAA', () => {
        const capturedBudgets = {};
        swapImageHeader({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]});
        swap(Tags, {
            read(dataView, tiffHeaderOffset, includeUnknown, computed, tagFilter, valueBudget) {
                capturedBudgets.exif = valueBudget;
                return {tags: {'IPTC-NAA': {value: [0x1c]}}, byteOrder: ByteOrder.BIG_ENDIAN};
            }
        });
        swap(IptcTags, {
            read(...args) {
                capturedBudgets.iptc = args[4];
                return {};
            }
        });

        ExifReader.loadView(getDataView('\x00'.repeat(16)));

        expect(capturedBudgets.exif).to.be.an('object');
        expect(capturedBudgets.iptc).to.equal(capturedBudgets.exif);
    });

    it('should pass the decoded-value budget of the Exif read on to the IPTC read of the APP13 segment', () => {
        const capturedBudgets = {};
        swapImageHeader({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}, {kind: 'iptc', dataOffset: OFFSET_TEST_VALUE}]});
        swap(Tags, {
            read(dataView, tiffHeaderOffset, includeUnknown, computed, tagFilter, valueBudget) {
                capturedBudgets.exif = valueBudget;
                return {tags: {}, byteOrder: ByteOrder.BIG_ENDIAN};
            }
        });
        swap(IptcTags, {
            read(...args) {
                capturedBudgets.iptc = args[4];
                return {};
            }
        });

        ExifReader.loadView(getDataView('\x00'.repeat(16)));

        expect(capturedBudgets.exif).to.be.an('object');
        expect(capturedBudgets.iptc).to.equal(capturedBudgets.exif);
    });

    it('should give the IPTC read of the APP13 segment a budget sized from the file when there is no Exif', () => {
        let capturedBudget;
        swapImageHeader({blocks: [{kind: 'iptc', dataOffset: OFFSET_TEST_VALUE}]});
        swap(IptcTags, {
            read(...args) {
                capturedBudget = args[4];
                return {};
            }
        });

        ExifReader.loadView(getDataView('\x00'.repeat(100)));

        expect(capturedBudget).to.deep.equal({
            remaining: 4 * 100,
            ifdEntriesRemaining: 4 * Math.floor(100 / 12),
            decompressedAllowanceRemaining: 1024 * 1024,
            iptcDatasetsRemaining: 1024 + Math.floor(100 / 48),
            decompressedIptcAllowanceRemaining: 8192
        });
    });

    it('should pass exifDataView from BMFF multi-extent items to Thumbnail.get instead of the source dataView', () => {
        const SYNTHETIC = {synthetic: true};
        const myThumbnail = {type: 'image/jpeg'};
        const myTags = {MyExifTag: 43, Thumbnail: myThumbnail};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE, dataView: SYNTHETIC}]}, Tags, myTags);
        let capturedDataView;
        swap(Thumbnail, {
            get(dataView) {
                capturedDataView = dataView;
                return {image: '<image data>', ...myThumbnail};
            }
        });

        ExifReader.loadView();
        expect(capturedDataView).to.equal(SYNTHETIC);
    });

    it('should pass exifDataView from BMFF multi-extent items to Tags.read instead of the source dataView', () => {
        const myTags = {MyExifTag: 42};
        const SYNTHETIC = {synthetic: true};
        swapImageHeader({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE, dataView: SYNTHETIC}]});
        let capturedDataView;
        swap(Tags, {
            read(dataView, offset) {
                capturedDataView = dataView;
                if (offset === OFFSET_TEST_VALUE) {
                    return {tags: myTags, byteOrder: ByteOrder.BIG_ENDIAN};
                }
                return {tags: {}, byteOrder: ByteOrder.BIG_ENDIAN};
            },
        });

        expect(ExifReader.loadView({})).to.deep.equal(myTags);
        expect(capturedDataView).to.equal(SYNTHETIC);
    });

    it('should pass on computed option to Exif tags parsing', function () {
        const myTags = {MyExifTag: 42};
        swapImageHeader({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]});
        swap(Tags, {
            read(dataView, offset, includeUnknown, computed) {
                expect(offset).to.equal(OFFSET_TEST_VALUE);
                expect(includeUnknown).to.equal(false);
                expect(computed).to.equal(true);

                return {tags: myTags, byteOrder: ByteOrder.BIG_ENDIAN};
            },
        });

        expect(ExifReader.loadView({}, {computed: true})).to.deep.equal(myTags);
    });

    it('should be able to find IPTC segment inside Exif APP segment (used in TIFF files)', () => {
        const myExifTags = {'IPTC-NAA': {value: ['<IPTC block array>']}};
        const myIptcTags = {MyIptcTag: 42};
        const myTags = {...myExifTags, ...myIptcTags};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
        swapTagsRead(IptcTags, myIptcTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find XMP segment inside Exif APP segment (used in TIFF files)', () => {
        const myExifTags = {ApplicationNotes: {value: getCharacterArray('<x:xmpmeta></x:xmpmeta>')}};
        const myXmpTags = {MyXmpTag: 45};
        const myTags = {...myExifTags, ...myXmpTags};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
        swapXmpTagsRead(myXmpTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should pass the whole ApplicationNotes byte string to the XMP reader, converted in chunks', () => {
        const packet = '<x:xmpmeta>' + '\u00c3\u0085'.repeat(5000) + '</x:xmpmeta>';
        const myExifTags = {ApplicationNotes: {value: getCharacterArray(packet)}};
        const originalFromCharCode = String.fromCharCode;
        let fromCharCodeCalls = 0;
        swap(String, {
            fromCharCode(...charCodes) {
                fromCharCodeCalls++;
                return originalFromCharCode.apply(String, charCodes);
            }
        });

        const xmpString = getXmpStringReadFromApplicationNotes(myExifTags);
        const calls = fromCharCodeCalls;

        expect(xmpString).to.equal(packet);
        expect(calls).to.be.at.most(2);
    });

    it('should skip an inline XMP segment whose Exif value lies outside the file', () => {
        const myExifTags = {ApplicationNotes: {value: '<faulty value>'}};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
        expect(ExifReader.loadView()).to.deep.equal(myExifTags);
    });

    it('should skip an inline XMP segment whose Exif value is not a byte array', () => {
        const myExifTags = {ApplicationNotes: {value: 42}};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
        expect(ExifReader.loadView()).to.deep.equal(myExifTags);
    });

    it('should not convert an ApplicationNotes value of strings to XMP', () => {
        const myExifTags = {ApplicationNotes: {value: ['<x:xmpmeta></x:xmpmeta>']}};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
        const readXmpStrings = swapXmpTagsReadRecording();

        expect(ExifReader.loadView()).to.deep.equal(myExifTags);
        expect(ExifReader.loadView({}, {expanded: true})).to.not.have.property('xmp');
        expect(readXmpStrings).to.deep.equal([]);
    });

    it('should not convert an ApplicationNotes value of strings and holes to XMP', () => {
        const value = [];
        value[100000] = 'a';
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, {ApplicationNotes: {value}});
        const readXmpStrings = swapXmpTagsReadRecording();

        ExifReader.loadView();

        expect(readXmpStrings).to.deep.equal([]);
    });

    it('should not convert an ApplicationNotes value of rational pairs to XMP', () => {
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, {ApplicationNotes: {value: [[60, 1], [120, 1]]}});
        const readXmpStrings = swapXmpTagsReadRecording();

        ExifReader.loadView();

        expect(readXmpStrings).to.deep.equal([]);
    });

    it('should not convert an ASCII ApplicationNotes tag in a TIFF file to XMP', () => {
        const nulRun = '\x00'.repeat(300) + 'a';
        const tiff = getApplicationNotesTiff(IFD_TYPE_ASCII, nulRun.length, nulRun);
        expect(getXmpStringsReadFromTiff(tiff)).to.deep.equal([]);
    });

    it('should not convert a RATIONAL ApplicationNotes tag in a TIFF file to XMP', () => {
        const rationals = getByteStringFromNumber(60, 4) + getByteStringFromNumber(1, 4)
            + getByteStringFromNumber(120, 4) + getByteStringFromNumber(1, 4);
        const tiff = getApplicationNotesTiff(IFD_TYPE_RATIONAL, 2, rationals);
        expect(getXmpStringsReadFromTiff(tiff)).to.deep.equal([]);
    });

    it('should convert a BYTE ApplicationNotes tag in a TIFF file to XMP', () => {
        const packet = '<x:xmpmeta></x:xmpmeta>';
        const tiff = getApplicationNotesTiff(IFD_TYPE_BYTE, packet.length, packet);
        expect(getXmpStringsReadFromTiff(tiff)).to.deep.equal([packet]);
    });

    it('should convert an UNDEFINED ApplicationNotes tag in a TIFF file to XMP', () => {
        const packet = '<x:xmpmeta></x:xmpmeta>';
        const tiff = getApplicationNotesTiff(IFD_TYPE_UNDEFINED, packet.length, packet);
        expect(getXmpStringsReadFromTiff(tiff)).to.deep.equal([packet]);
    });

    it('should be able to find ICC segment inside Exif APP segment (used in TIFF files)', () => {
        const myExifTags = {ICC_Profile: {value: [1, 2, 3]}};
        const myIccTags = {MyIccTag: 42};
        const myTags = {...myExifTags, ...myIccTags};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
        swapIccTagsRead(myIccTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should return the groups the Exif carries in reading order ahead of Exif in expanded mode', () => {
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, {
            'IPTC-NAA': {value: [1]},
            ApplicationNotes: {value: getCharacterArray('<x:xmpmeta></x:xmpmeta>')},
            ImageSourceData: {value: [1]},
            PhotoshopSettings: {value: [1]},
            ICC_Profile: {value: [1]},
            Make: {value: ['Canon']},
            MakerNote: {value: [1, 2, 3]}
        }, OFFSET_TEST_VALUE_MAKER_NOTE);
        swapTagsRead(IptcTags, {Headline: {value: 'headline'}});
        swapXmpTagsRead({Rating: {value: '5'}});
        swap(PhotoshopTags, {read: () => ({ClippingPathName: {value: 'path1'}})});
        swapIccTagsRead({ProfileVersion: {value: '4.3'}});
        swapMakerNoteTagsRead({AutoRotate: {value: 0}}, CanonTags);

        const tags = ExifReader.loadView(undefined, {expanded: true});

        expect(Object.keys(tags)).to.deep.equal(['iptc', 'xmp', 'photoshop', 'icc', 'makerNotes', 'exif']);
    });

    for (const excludedGroupKey of ['iptc', 'xmp', 'photoshop', 'icc', 'makerNotes']) {
        it(`should not read the ${excludedGroupKey} group the Exif carries when the group is excluded`, () => {
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, {
                'IPTC-NAA': {value: [1]},
                ApplicationNotes: {value: getCharacterArray('<x:xmpmeta></x:xmpmeta>')},
                ImageSourceData: {value: [1]},
                PhotoshopSettings: {value: [1]},
                ICC_Profile: {value: [1]},
                Make: {value: ['Canon']},
                MakerNote: {value: [1, 2, 3]}
            }, OFFSET_TEST_VALUE_MAKER_NOTE);
            const readGroupKeys = [];
            for (const [groupKey, readerModule] of [
                ['iptc', IptcTags],
                ['xmp', XmpTags],
                ['photoshop', PhotoshopTags],
                ['icc', IccTags],
                ['makerNotes', CanonTags],
            ]) {
                swap(readerModule, {
                    read() {
                        readGroupKeys.push(groupKey);
                        return {};
                    }
                });
            }

            ExifReader.loadView(undefined, {excludeTags: {[excludedGroupKey]: true}});

            expect(readGroupKeys).to.deep.equal(['iptc', 'xmp', 'photoshop', 'icc', 'makerNotes'].filter((groupKey) => groupKey !== excludedGroupKey));
        });
    }

    it('should read ApplicationNotes XMP of an uncompressed Exif above the brob XMP size bound', () => {
        const inputLength = 10;
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, {
            ApplicationNotes: {value: new Array(4 * inputLength + 64 * 1024 + 1).fill(0x20)}
        });
        const readXmpStrings = swapXmpTagsReadRecording();

        ExifReader.loadView(new DataView(new ArrayBuffer(inputLength)));

        expect(readXmpStrings).to.have.lengthOf(1);
    });

    it('should be able to find Canon MakerNote segment', () => {
        const myExifTags = {
            Make: {value: ['Canon']},
            MakerNote: {value: [1, 2, 3]}
        };
        const myCanonTags = {AutoRotate: 42};
        const myTags = {...myExifTags, ...myCanonTags};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        swapMakerNoteTagsRead(myCanonTags, CanonTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should keep Exif LensModel in flat mode when maker notes also has LensModel', () => {
        const exifLensModel = {value: ['Exif Lens'], description: 'Exif Lens'};
        const makerNotesLensModel = {
            value: ['MakerNotes Lens'],
            description: 'MakerNotes Lens'
        };
        const myExifTags = {
            Make: {value: ['Canon']},
            MakerNote: {value: [1, 2, 3]},
            LensModel: exifLensModel
        };
        const myCanonTags = {
            LensModel: makerNotesLensModel,
            LensType: {value: 61182, description: '61182'}
        };
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        swapMakerNoteTagsRead(myCanonTags, CanonTags);

        const tags = ExifReader.loadView();

        expect(tags['LensModel']).to.deep.equal(exifLensModel);
        expect(tags['LensType']).to.deep.equal(myCanonTags.LensType);
    });

    it('should be able to find Pentax Type 1 MakerNote segment', () => {
        const myExifTags = {
            MakerNote: {
                value: getCharacterArray('PENTAX \x00')
            }
        };
        const myPentaxTags = {Artist: 'Arty'};
        const myTags = {...myExifTags, ...myPentaxTags};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        swapMakerNoteTagsRead(myPentaxTags, PentaxTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should find a Pentax Type 1 MakerNote segment stored as signed bytes', () => {
        const myExifTags = {
            MakerNote: {
                value: getCharacterArray('PENTAX \x00').concat([-1])
            }
        };
        const myPentaxTags = {Artist: 'Arty'};
        const myTags = {...myExifTags, ...myPentaxTags};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        swapMakerNoteTagsRead(myPentaxTags, PentaxTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should skip a MakerNote whose value lies outside the file', () => {
        const myExifTags = {
            MakerNote: {
                value: '<faulty value>'
            }
        };
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        expect(ExifReader.loadView()).to.deep.equal(myExifTags);
    });

    it('should read neither Canon nor Pentax maker notes for another make', () => {
        const myExifTags = {
            Make: {value: ['Other']},
            MakerNote: {value: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
        };
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        const readCalls = countReadCalls([CanonTags, PentaxTags], () => ({AutoRotate: 42}));

        expect(ExifReader.loadView()).to.deep.equal(myExifTags);
        expect(readCalls()).to.equal(0);
    });

    it('should not read an Exif block the finder reported without a TIFF header offset', () => {
        swapImageHeader({blocks: [{kind: 'exif'}]});
        const readCalls = countReadCalls([Tags], () => ({tags: {MyTag: 42}, byteOrder: 0}));

        expect(ExifReader.loadView()).to.deep.equal({});
        expect(readCalls()).to.equal(0);
    });

    it('should not read a maker note that is only the Pentax type 1 prefix', () => {
        const myExifTags = {
            MakerNote: {value: getCharacterArray('PENTAX ')}
        };
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags, OFFSET_TEST_VALUE_MAKER_NOTE);
        const readCalls = countReadCalls([CanonTags, PentaxTags], () => ({AutoRotate: 42}));

        expect(ExifReader.loadView()).to.deep.equal(myExifTags);
        expect(readCalls()).to.equal(0);
    });

    it('should read the Exif box of a JXL and leave a brob Exif box the finder also reported alone', async () => {
        const myTags = {MyExifTag: 42};
        let brotliCalls = 0;
        swapForLoadView({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
                {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
            ],
        }, Tags, myTags);

        const tags = await ExifReader.loadView(new DataView(new ArrayBuffer(10)), {
            async: true,
            decompress: {brotli: () => {
                brotliCalls++;
                return Promise.resolve(new ArrayBuffer(10));
            }}
        });

        expect(tags).to.deep.equal({...myTags, FileType: {value: 'jxl', description: 'JPEG XL'}});
        expect(brotliCalls).to.equal(0);
    });

    it('should skip Photoshop settings whose value lies outside the file', () => {
        const myExifTags = {
            ImageSourceData: {value: [1]},
            PhotoshopSettings: {value: '<faulty value>'}
        };
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
        swap(PhotoshopTags, {
            read() {
                throw new Error('The Photoshop parser must not be handed a non-array value.');
            }
        });
        expect(ExifReader.loadView()).to.deep.equal(myExifTags);
    });

    it('should be able to find IPTC APP segment', () => {
        const myTags = {MyIptcTag: 42};
        swapForLoadView({blocks: [{kind: 'iptc', dataOffset: OFFSET_TEST_VALUE}]}, IptcTags, myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find XMP APP segment', () => {
        const myTags = {MyXmpTag: 42};

        swapImageHeader({blocks: [{kind: 'xmp', chunks: [{dataOffset: OFFSET_TEST_VALUE, length: XMP_FIELD_LENGTH_TEST_VALUE}]}]});
        swapXmpTagsRead(myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should describe XMP GPS coordinates with seconds when loading a packet', () => {
        const packet = '<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/">'
            + '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
            + '<rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/"'
            + ' exif:GPSLatitude="48,30,36N" exif:GPSLongitude="17,15,0W"/>'
            + '</rdf:RDF></x:xmpmeta><?xpacket end="w"?>';

        const tags = ExifReader.load(getArrayBuffer(packet), {domParser: new XmldomParser(), expanded: true});

        expect(tags.xmp.GPSLatitude.value).to.equal('48,30,36N');
        expect(tags.xmp.GPSLatitude.description).to.equal('48.51N');
        expect(tags.xmp.GPSLongitude.value).to.equal('17,15,0W');
        expect(tags.xmp.GPSLongitude.description).to.equal('17.25W');
    });

    it('should be able to find ICC APP segment', () => {
        const myTags = {MyIccTag: 42};

        swapImageHeader({blocks: [{kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_1, OFFSET_TEST_VALUE_ICC2_2]}]});
        swapIccTagsRead(myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find compressed ICC segment', async () => {
        const myTags = {MyIccTag: 42};

        swapImageHeader({blocks: [{kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_3]}]});
        swapIccTagsRead(myTags, true);
        expect(await ExifReader.loadView(undefined, {async: true})).to.deep.equal(myTags);
    });

    it('should decompress and parse brob Exif data in JXL files', async () => {
        const myTags = {MyBrobExifTag: 42};

        const decompressedBuffer = new ArrayBuffer(OFFSET_TEST_VALUE + 100);
        const decompressedView = new DataView(decompressedBuffer);
        decompressedView.setUint32(0, OFFSET_TEST_VALUE - 4);

        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });
        swapTagsRead(Tags, myTags);

        const result = await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {brotli: () => Promise.resolve(decompressedBuffer)}
            }
        );

        expect(result.MyBrobExifTag).to.equal(42);
    });

    it('should not return the internal offset on MakerNote in brob Exif', async () => {
        const decompressedBuffer = new ArrayBuffer(OFFSET_TEST_VALUE + 100);
        const decompressedView = new DataView(decompressedBuffer);
        decompressedView.setUint32(0, OFFSET_TEST_VALUE - 4);

        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });
        swapTagsRead(Tags, {MakerNote: {value: [1, 2, 3]}}, 5);

        const result = await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {brotli: () => Promise.resolve(decompressedBuffer)}
            }
        );

        expect(result.MakerNote).to.deep.equal({value: [1, 2, 3]});
    });

    it('should size the decoded-value budget of brob Exif data from the file plus 4 times the decompressed data', async () => {
        const decompressedLength = OFFSET_TEST_VALUE + 100;
        const decompressedBuffer = new ArrayBuffer(decompressedLength);
        new DataView(decompressedBuffer).setUint32(0, OFFSET_TEST_VALUE - 4);
        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });
        let capturedBudget;
        swap(Tags, {
            read(dataView, tiffHeaderOffset, includeUnknown, computed, tagFilter, valueBudget) {
                capturedBudget = valueBudget;
                return {tags: {}, byteOrder: ByteOrder.BIG_ENDIAN};
            }
        });

        await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {brotli: () => Promise.resolve(decompressedBuffer)}
            }
        );

        expect(capturedBudget).to.deep.equal({
            remaining: 4 * 10 + 4 * decompressedLength,
            ifdEntriesRemaining: 4 * Math.floor(10 / 12),
            decompressedAllowanceRemaining: 1024 * 1024 - 4 * decompressedLength,
            iptcDatasetsRemaining: 1024 + Math.floor(10 / 48),
            decompressedIptcAllowanceRemaining: 8192
        });
    });

    it('should decompress and parse brob XMP data in JXL files', async () => {
        const myTags = {MyBrobXmpTag: 45};

        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'xmp', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });
        swap(XmpTags, {
            read(dataView, xmpData) {
                if (xmpData && xmpData[0] && xmpData[0].dataOffset === 0) {
                    return myTags;
                }
                return {};
            }
        });

        const xmpBytes = new TextEncoder().encode('<xmp>test</xmp>');

        const result = await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {brotli: () => Promise.resolve(xmpBytes)}
            }
        );

        expect(result.MyBrobXmpTag).to.equal(45);
    });

    describe('groups and thumbnail of brob Exif', () => {
        const INPUT_LENGTH = 10;
        const CANON_EXIF_TAGS = {
            Make: {value: ['Canon']},
            MakerNote: {value: [1, 2, 3]}
        };

        it('should read the groups of brob Exif', async () => {
            swapTagsRead(IptcTags, {Headline: {value: 'headline'}});
            swapXmpTagsRead({Rating: {value: '5'}});
            swap(PhotoshopTags, {read: () => ({ClippingPathName: {value: 'path1'}})});
            swapIccTagsRead({ProfileVersion: {value: '4.3'}});
            swapMakerNoteTagsRead({AutoRotate: {value: 0}}, CanonTags);
            const exifTags = {
                ...CANON_EXIF_TAGS,
                'IPTC-NAA': {value: [1]},
                ApplicationNotes: {value: getCharacterArray('<x:xmpmeta></x:xmpmeta>')},
                ImageSourceData: {value: [1]},
                PhotoshopSettings: {value: [1]},
                ICC_Profile: {value: [1]},
            };

            const expandedTags = await loadBrobExif({exifTags, options: {expanded: true}});
            const tags = await loadBrobExif({exifTags});

            expect(expandedTags.iptc).to.deep.equal({Headline: {value: 'headline'}});
            expect(expandedTags.xmp).to.deep.equal({Rating: {value: '5'}});
            expect(expandedTags.photoshop).to.deep.equal({ClippingPathName: {value: 'path1'}});
            expect(expandedTags.icc).to.deep.equal({ProfileVersion: {value: '4.3'}});
            expect(expandedTags.makerNotes).to.deep.equal({AutoRotate: {value: 0}});
            expect(tags).to.deep.include({
                Headline: {value: 'headline'},
                Rating: {value: '5'},
                ClippingPathName: {value: 'path1'},
                ProfileVersion: {value: '4.3'},
                AutoRotate: {value: 0},
            });
        });

        it('should read the Canon maker notes of brob Exif from the decompressed data', async () => {
            const canonTags = {AutoRotate: {value: 0, description: 'None'}};
            const calls = [];
            swap(CanonTags, {
                read(...args) {
                    calls.push(args);
                    return canonTags;
                }
            });

            const {tags, tagsReadCalls} = await loadBrobExifRecording({
                exifTags: CANON_EXIF_TAGS,
                options: {expanded: true, includeUnknown: true, computed: true}
            });

            const [dataView, tiffHeaderOffset, makerNoteOffset, byteOrder, includeUnknown, computed, tagFilter, valueBudget] = calls[0];
            expect(calls).to.have.lengthOf(1);
            expect(dataView).to.equal(tagsReadCalls[0].dataView);
            expect(tiffHeaderOffset).to.equal(OFFSET_TEST_VALUE);
            expect(makerNoteOffset).to.equal(OFFSET_TEST_VALUE_MAKER_NOTE);
            expect(byteOrder).to.equal(ByteOrder.LITTLE_ENDIAN);
            expect(includeUnknown).to.equal(true);
            expect(computed).to.equal(true);
            expect(tagFilter).to.equal(tagsReadCalls[0].tagFilter);
            expect(valueBudget).to.equal(tagsReadCalls[0].valueBudget);
            expect(tags.makerNotes).to.deep.equal(canonTags);
            expect(tags.exif.MakerNote).to.deep.equal({value: [1, 2, 3]});
        });

        it('should read the Pentax maker notes of brob Exif from the decompressed data', async () => {
            const pentaxTags = {LensType: {value: 1, description: '1'}};
            const calls = [];
            swap(PentaxTags, {
                read(...args) {
                    calls.push(args);
                    return pentaxTags;
                }
            });
            const pentaxNote = {value: getCharacterArray('PENTAX \x00\x00\x00')};

            const {tags, tagsReadCalls} = await loadBrobExifRecording({
                exifTags: {MakerNote: pentaxNote},
                options: {expanded: true, includeUnknown: true, computed: true}
            });

            const [dataView, tiffHeaderOffset, makerNoteOffset, includeUnknown, computed, tagFilter, valueBudget] = calls[0];
            expect(dataView).to.equal(tagsReadCalls[0].dataView);
            expect(tiffHeaderOffset).to.equal(OFFSET_TEST_VALUE);
            expect(makerNoteOffset).to.equal(OFFSET_TEST_VALUE_MAKER_NOTE);
            expect(includeUnknown).to.equal(true);
            expect(computed).to.equal(true);
            expect(tagFilter).to.equal(tagsReadCalls[0].tagFilter);
            expect(valueBudget).to.equal(tagsReadCalls[0].valueBudget);
            expect(tags.makerNotes).to.deep.equal(pentaxTags);
            expect(tags.exif.MakerNote).to.not.have.property('__offset');
        });

        it('should not read the ApplicationNotes XMP of brob Exif when the file has an XMP segment', async () => {
            const readXmpStrings = swapXmpTagsReadRecording();

            await loadBrobExif({
                exifTags: {ApplicationNotes: {value: getCharacterArray('<x:xmpmeta></x:xmpmeta>')}},
                appMarkers: {blocks: [{kind: 'xmp', chunks: [{dataOffset: 0, length: 4}]}]}
            });

            expect(readXmpStrings.filter((xmpString) => typeof xmpString === 'string')).to.deep.equal([]);
        });

        it('should not read the ICC profile of brob Exif when the file has an ICC segment', async () => {
            const iccReads = [];
            swap(IccTags, {
                read(dataView, iccData) {
                    iccReads.push(iccData);
                    return {};
                }
            });

            await loadBrobExif({
                exifTags: {ICC_Profile: {value: [1, 2, 3]}},
                appMarkers: {blocks: [{kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_1]}]}
            });

            expect(iccReads).to.deep.equal([[OFFSET_TEST_VALUE_ICC2_1]]);
        });

        it('should keep the Exif LensModel of brob Exif in flat mode when maker notes also has LensModel', async () => {
            swapMakerNoteTagsRead({LensModel: {value: ['MakerNotes Lens']}, LensType: {value: 1}}, CanonTags);

            const tags = await loadBrobExif({exifTags: {...CANON_EXIF_TAGS, LensModel: {value: ['Exif Lens']}}});

            expect(tags.LensModel).to.deep.equal({value: ['Exif Lens']});
            expect(tags.LensType).to.deep.equal({value: 1});
        });

        it('should read the maker notes of brob Exif when only maker notes are included', async () => {
            const canonTags = {AutoRotate: {id: 1, value: 0, description: 'None'}};
            swapMakerNoteTagsRead(canonTags, CanonTags);

            const tags = await loadBrobExif({
                exifTags: CANON_EXIF_TAGS,
                options: {expanded: true, includeTags: {makerNotes: true}}
            });

            expect(tags.makerNotes).to.deep.equal(canonTags);
            expect(tags).to.not.have.property('exif');
        });

        it('should return the Exif of brob Exif without maker notes when the maker note reader throws', async () => {
            swap(CanonTags, {
                read() {
                    throw new Error('Broken maker note.');
                }
            });

            const tags = await loadBrobExif({exifTags: CANON_EXIF_TAGS, options: {expanded: true}});

            expect(tags).to.not.have.property('makerNotes');
            expect(tags.exif.Make).to.deep.equal({value: ['Canon']});
            expect(tags.exif.MakerNote).to.deep.equal({value: [1, 2, 3]});
        });

        it('should read ApplicationNotes XMP of brob Exif up to the brob XMP size bound', async () => {
            const readXmpStrings = swapXmpTagsReadRecording();
            const bound = 4 * INPUT_LENGTH + 64 * 1024;

            await loadBrobExif({exifTags: {ApplicationNotes: {value: new Array(bound).fill(0x20)}}});

            expect(readXmpStrings).to.have.lengthOf(1);
            expect(readXmpStrings[0]).to.have.lengthOf(bound);
        });

        it('should not read ApplicationNotes XMP of brob Exif above the brob XMP size bound', async () => {
            const readXmpStrings = swapXmpTagsReadRecording();
            const bound = 4 * INPUT_LENGTH + 64 * 1024;

            const tags = await loadBrobExif({
                exifTags: {ApplicationNotes: {value: new Array(bound + 1).fill(0x20)}},
                options: {expanded: true}
            });

            expect(readXmpStrings).to.deep.equal([]);
            expect(tags).to.not.have.property('xmp');
        });

        describe('thumbnail', () => {
            const THUMBNAIL_IFD_TAGS = {JPEGInterchangeFormat: {value: 8}, JPEGInterchangeFormatLength: {value: 2}};
            const THUMBNAIL_SIZE_BOUND = 2 * INPUT_LENGTH + 64 * 1024;

            it('should return the thumbnail of brob Exif, sliced from the decompressed data', async () => {
                const thumbnailCalls = swapThumbnailRecording({image: '<image>'});

                const {tags, tagsReadCalls} = await loadBrobExifRecording({
                    exifTags: {Model: {value: 'model'}, Thumbnail: {...THUMBNAIL_IFD_TAGS}},
                    options: {expanded: true}
                });

                expect(thumbnailCalls).to.have.lengthOf(1);
                expect(thumbnailCalls[0].dataView).to.equal(tagsReadCalls[0].dataView);
                expect(thumbnailCalls[0].tags).to.deep.equal(THUMBNAIL_IFD_TAGS);
                expect(thumbnailCalls[0].tiffHeaderOffset).to.equal(OFFSET_TEST_VALUE);
                expect(tags.Thumbnail.image).to.equal('<image>');
                expect(tags.exif).to.deep.equal({Model: {value: 'model'}});
            });

            it('should return no thumbnail for brob Exif when the thumbnail has no image', async () => {
                swapThumbnailRecording({});

                const tags = await loadBrobExif({exifTags: {Thumbnail: {...THUMBNAIL_IFD_TAGS}}, options: {expanded: true}});

                expect(tags).to.not.have.property('Thumbnail');
                expect(tags).to.not.have.property('exif');
            });

            it('should not read the thumbnail of brob Exif when the thumbnail group is excluded', async () => {
                const thumbnailCalls = swapThumbnailRecording({image: '<image>'});

                const tags = await loadBrobExif({
                    exifTags: {Model: {value: 'model'}, Thumbnail: {...THUMBNAIL_IFD_TAGS}},
                    options: {expanded: true, excludeTags: {thumbnail: true}}
                });

                expect(thumbnailCalls).to.deep.equal([]);
                expect(tags).to.not.have.property('Thumbnail');
                expect(tags.exif).to.not.have.property('Thumbnail');
            });

            it('should read the thumbnail of brob Exif up to twice the file size plus 64 KiB', async () => {
                const thumbnailCalls = swapThumbnailRecording({image: '<image>'});
                const thumbnailIfdTags = {...THUMBNAIL_IFD_TAGS, JPEGInterchangeFormatLength: {value: THUMBNAIL_SIZE_BOUND}};

                const tags = await loadBrobExif({exifTags: {Thumbnail: thumbnailIfdTags}});

                expect(thumbnailCalls).to.have.lengthOf(1);
                expect(tags.Thumbnail.image).to.equal('<image>');
            });

            it('should not read the thumbnail of brob Exif above twice the file size plus 64 KiB', async () => {
                const thumbnailCalls = swapThumbnailRecording({image: '<image>'});
                const thumbnailIfdTags = {...THUMBNAIL_IFD_TAGS, JPEGInterchangeFormatLength: {value: THUMBNAIL_SIZE_BOUND + 1}};

                const tags = await loadBrobExif({exifTags: {Thumbnail: thumbnailIfdTags}});

                expect(thumbnailCalls).to.deep.equal([]);
                expect(tags).to.not.have.property('Thumbnail');
            });

            for (const [description, thumbnailIfdTags] of [
                ['no length', {JPEGInterchangeFormat: {value: 8}}],
                ['a length that is not a number', {JPEGInterchangeFormat: {value: 8}, JPEGInterchangeFormatLength: {value: [2]}}],
            ]) {
                it(`should not read the thumbnail of brob Exif with ${description}`, async () => {
                    const thumbnailCalls = swapThumbnailRecording({image: '<image>'});

                    const tags = await loadBrobExif({exifTags: {Model: {value: 'model'}, Thumbnail: thumbnailIfdTags}});

                    expect(thumbnailCalls).to.deep.equal([]);
                    expect(tags).to.not.have.property('Thumbnail');
                    expect(tags.Model).to.deep.equal({value: 'model'});
                });
            }

            it('should return the thumbnail bytes of a real brob Exif', async () => {
                const thumbnail = '\xff\xd8brob-thumbnail\xff\xd9';
                const exifBlock = getByteStringFromNumber(0, 4) + getTiffWithThumbnail(thumbnail);
                swapImageHeader({
                    fileType: {value: 'jxl', description: 'JPEG XL'},
                    blocks: [
                        {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
                    ],
                });

                const tags = await ExifReader.loadView(new DataView(new ArrayBuffer(thumbnail.length)), {
                    async: true,
                    decompress: {brotli: () => Promise.resolve(getDataView(exifBlock).buffer)}
                });

                expect(Buffer.from(tags.Thumbnail.image).toString('latin1')).to.equal(thumbnail);
                expect(tags.ImageWidth.value).to.equal(1);
            });

            function swapThumbnailRecording(result) {
                const calls = [];
                swap(Thumbnail, {
                    get(dataView, tags, tiffHeaderOffset) {
                        calls.push({dataView, tags: {...tags}, tiffHeaderOffset});
                        return {...tags, ...result};
                    }
                });
                return calls;
            }
        });

        function loadBrobExif(args) {
            return loadBrobExifRecording(args).then(({tags}) => tags);
        }

        function loadBrobExifRecording({exifTags, options = {}, appMarkers = {blocks: []}}) {
            const decompressedBuffer = new ArrayBuffer(OFFSET_TEST_VALUE + 100);
            new DataView(decompressedBuffer).setUint32(0, OFFSET_TEST_VALUE - 4);
            swapImageHeader({
                fileType: {value: 'jxl', description: 'JPEG XL'},
                blocks: [{kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10}, ...appMarkers.blocks],
            });
            const tagsReadCalls = [];
            swap(Tags, {
                read(dataView, tiffHeaderOffset, includeUnknown, computed, tagFilter, valueBudget) {
                    tagsReadCalls.push({dataView, tiffHeaderOffset, tagFilter, valueBudget});
                    return {tags: structuredClone(exifTags), byteOrder: ByteOrder.LITTLE_ENDIAN, makerNoteOffset: OFFSET_TEST_VALUE_MAKER_NOTE};
                }
            });

            return ExifReader.loadView(new DataView(new ArrayBuffer(INPUT_LENGTH)), {
                async: true,
                decompress: {brotli: () => Promise.resolve(decompressedBuffer)},
                ...options
            }).then((tags) => ({tags, tagsReadCalls}));
        }
    });

    describe('brob XMP size bound relative to the input', () => {
        for (const inputLength of [10, 1000]) {
            const bound = 4 * inputLength + 64 * 1024;

            it(`should read brob XMP that decompresses to ${bound} bytes from a ${inputLength}-byte input`, async () => {
                const {result, readCount} = await loadBrobXmpDecompressingTo(inputLength, bound);

                expect(readCount).to.equal(1);
                expect(result.MyBrobXmpTag).to.equal(45);
            });

            it(`should not read brob XMP that decompresses to ${bound + 1} bytes from a ${inputLength}-byte input`, async () => {
                const {result, readCount} = await loadBrobXmpDecompressingTo(inputLength, bound + 1);

                expect(readCount).to.equal(0);
                expect(result.MyBrobXmpTag).to.be.undefined;
                expect(result.FileType).to.deep.equal({value: 'jxl', description: 'JPEG XL'});
            });
        }

        // The chunk is shorter than the larger input, so a bound taken from the chunk fails.
        async function loadBrobXmpDecompressingTo(inputLength, decompressedLength) {
            swapImageHeader({
                fileType: {value: 'jxl', description: 'JPEG XL'},
                blocks: [
                    {kind: 'xmp', compression: 'brotli', dataOffset: 0, length: 10},
                ],
            });
            let readCount = 0;
            swap(XmpTags, {
                read() {
                    readCount++;
                    return {MyBrobXmpTag: 45};
                }
            });

            const result = await ExifReader.loadView(
                new DataView(new ArrayBuffer(inputLength)),
                {
                    async: true,
                    decompress: {brotli: () => Promise.resolve(new Uint8Array(decompressedLength))}
                }
            );

            return {result, readCount};
        }
    });

    describe('total decompressed size across brob boxes', () => {
        const DECOMPRESSED_SIZE = OFFSET_TEST_VALUE + 100;

        beforeEach(() => {
            swapImageHeader({
                fileType: {value: 'jxl', description: 'JPEG XL'},
                blocks: [
                    {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
                    {kind: 'xmp', compression: 'brotli', dataOffset: 0, length: 10},
                ],
            });
            swapTagsRead(Tags, {MyBrobExifTag: 42});
            swap(XmpTags, {
                read(dataView, xmpData) {
                    if (xmpData && xmpData[0] && xmpData[0].dataOffset === 0) {
                        return {MyBrobXmpTag: 45};
                    }
                    return {};
                }
            });
            swap(console, {warn: () => undefined});
        });

        it('should parse both brob boxes when their total is within the limit', async () => {
            const result = await ExifReader.loadView(
                new DataView(new ArrayBuffer(10)),
                getBrobOptions(2 * DECOMPRESSED_SIZE)
            );

            expect(result.MyBrobExifTag).to.equal(42);
            expect(result.MyBrobXmpTag).to.equal(45);
        });

        it('should skip the brob XMP box when it would take the total over the limit', async () => {
            const result = await ExifReader.loadView(
                new DataView(new ArrayBuffer(10)),
                getBrobOptions(Math.floor(1.5 * DECOMPRESSED_SIZE))
            );

            expect(result.MyBrobExifTag).to.equal(42);
            expect(result.MyBrobXmpTag).to.be.undefined;
        });

        it('should give each call a fresh total and leave the caller\'s options unchanged', async () => {
            const options = getBrobOptions(Math.floor(1.5 * DECOMPRESSED_SIZE));
            const originalDecompressKeys = Object.keys(options.decompress);

            const firstResult = await ExifReader.loadView(new DataView(new ArrayBuffer(10)), options);
            expect(Object.keys(options.decompress)).to.deep.equal(originalDecompressKeys);
            const secondResult = await ExifReader.loadView(new DataView(new ArrayBuffer(10)), options);

            for (const result of [firstResult, secondResult]) {
                expect(result.MyBrobExifTag).to.equal(42);
                expect(result.MyBrobXmpTag).to.be.undefined;
            }
            expect(options.decompress).to.not.have.property('budget');
            expect(Object.keys(options.decompress)).to.deep.equal(originalDecompressKeys);
        });

        function getBrobOptions(maxDecompressedSize) {
            return {
                async: true,
                decompress: {
                    brotli: () => {
                        const decompressedBuffer = new ArrayBuffer(DECOMPRESSED_SIZE);
                        new DataView(decompressedBuffer).setUint32(0, OFFSET_TEST_VALUE - 4);
                        return Promise.resolve(decompressedBuffer);
                    },
                    maxDecompressedSize
                }
            };
        }
    });

    it('should skip brob data in sync mode', () => {
        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });

        const result = ExifReader.loadView(new DataView(new ArrayBuffer(10)));

        expect(result.FileType).to.deep.equal({value: 'jxl', description: 'JPEG XL'});
        expect(result.MyBrobExifTag).to.be.undefined;
    });

    it('should handle brob decompression failure gracefully', async () => {
        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });

        const result = await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {brotli: () => Promise.reject(new Error('fail'))}
            }
        );

        expect(result.FileType).to.deep.equal({value: 'jxl', description: 'JPEG XL'});
    });

    it('should return a promise that resolves when a custom brob decompression function throws', async () => {
        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
                {kind: 'xmp', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });

        let calls = 0;
        let promise;
        expect(() => {
            promise = ExifReader.loadView(
                new DataView(new ArrayBuffer(10)),
                {
                    async: true,
                    decompress: {
                        brotli: () => {
                            calls++;
                            throw new Error('fail');
                        }
                    }
                }
            );
        }).to.not.throw();

        expect(promise).to.be.instanceOf(Promise);
        const result = await promise;
        expect(result.FileType).to.deep.equal({value: 'jxl', description: 'JPEG XL'});
        expect(calls).to.equal(2);
    });

    it('should bound the brob Exif data by the bytes present when the box declares a larger length', () => {
        let receivedLength;
        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 100},
            ],
        });

        const result = ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {
                    brotli: (data) => {
                        receivedLength = data.length;
                        return Promise.reject(new Error('fail'));
                    }
                }
            }
        );

        expect(result).to.be.instanceOf(Promise);
        return result.then(() => {
            expect(receivedLength).to.equal(10);
        });
    });

    it('should bound the brob Exif data at zero when the box declares a length below its header size', () => {
        let receivedLength;
        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: -4},
            ],
        });

        const result = ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {
                    brotli: (data) => {
                        receivedLength = data.length;
                        return Promise.reject(new Error('fail'));
                    }
                }
            }
        );

        expect(result).to.be.instanceOf(Promise);
        return result.then(() => {
            expect(receivedLength).to.equal(0);
        });
    });

    it('should bound the brob XMP data by the bytes present when the box declares a larger length', () => {
        let receivedLength;
        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'xmp', compression: 'brotli', dataOffset: 0, length: 100},
            ],
        });

        const result = ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {
                    brotli: (data) => {
                        receivedLength = data.length;
                        return Promise.reject(new Error('fail'));
                    }
                }
            }
        );

        expect(result).to.be.instanceOf(Promise);
        return result.then(() => {
            expect(receivedLength).to.equal(10);
        });
    });

    describe('brob data from a Uint8Array window into a larger buffer', () => {
        it('should pass the brob Exif data to the decompress step', async () => {
            const {promise, getCaptured} = loadWindowedBrob(getJxlWithBrobExif());

            expect(promise).to.be.instanceOf(Promise);
            await promise;
            expect(getCaptured()).to.equal('BROTLI_EXIF_DATA');
        });

        it('should pass the brob XMP data to the decompress step', async () => {
            const {promise, getCaptured} = loadWindowedBrob(getJxlWithBrob('xml ', 'BROTLI_XMP_DATA'));

            expect(promise).to.be.instanceOf(Promise);
            await promise;
            expect(getCaptured()).to.equal('BROTLI_XMP_DATA');
        });

        it('should bound the brob data by the bytes present when the box declares a larger length', async () => {
            const {promise, getCaptured} = loadWindowedBrob(getJxlWithBrob('Exif', 'TRUNCATED', 100));

            expect(promise).to.be.instanceOf(Promise);
            await promise;
            expect(getCaptured()).to.equal('TRUNCATED');
        });

        function loadWindowedBrob(jxl) {
            let captured;
            let promise;
            expect(() => {
                promise = ExifReader.load(getUint8ArrayWindow(jxl), {
                    async: true,
                    decompress: {
                        brotli: (bytes) => {
                            captured = String.fromCharCode(...bytes);
                            return Promise.reject(new Error('fail'));
                        }
                    }
                });
            }).to.not.throw();
            return {promise, getCaptured: () => captured};
        }

        function getUint8ArrayWindow(jxl) {
            const padding = 16;
            const bytes = new Uint8Array(padding + jxl.length + padding).fill(0x5a);
            bytes.set(getCharacterArray(jxl), padding);
            return bytes.subarray(padding, padding + jxl.length);
        }
    });

    it('should pass the brob data of a native DataView to the decompress step without copying it', async () => {
        const jxl = getJxlWithBrobExif();
        const dataView = getDataView(jxl);
        let received;

        await ExifReader.loadView(dataView, {
            async: true,
            decompress: {
                brotli: (bytes) => {
                    received = bytes;
                    return Promise.reject(new Error('fail'));
                }
            }
        });

        expect(received.buffer).to.equal(dataView.buffer);
        expect(received.byteOffset).to.equal(jxl.length - 'BROTLI_EXIF_DATA'.length);
        expect(received.byteLength).to.equal('BROTLI_EXIF_DATA'.length);
    });

    it('should expand brob Exif into exif group', async () => {
        const myTags = {MyBrobExifTag: 42};

        const decompressedBuffer = new ArrayBuffer(OFFSET_TEST_VALUE + 100);
        const decompressedView = new DataView(decompressedBuffer);
        decompressedView.setUint32(0, OFFSET_TEST_VALUE - 4);

        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });
        swapTagsRead(Tags, myTags);

        const result = await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                expanded: true,
                decompress: {brotli: () => Promise.resolve(decompressedBuffer)}
            }
        );

        expect(result.exif).to.deep.equal(myTags);
    });

    it('should not return the internal offset on MakerNote in expanded brob Exif', async () => {
        const decompressedBuffer = new ArrayBuffer(OFFSET_TEST_VALUE + 100);
        const decompressedView = new DataView(decompressedBuffer);
        decompressedView.setUint32(0, OFFSET_TEST_VALUE - 4);

        swapImageHeader({
            fileType: {value: 'jxl', description: 'JPEG XL'},
            blocks: [
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });
        swapTagsRead(Tags, {MakerNote: {value: [1, 2, 3]}}, 5);

        const result = await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                expanded: true,
                decompress: {brotli: () => Promise.resolve(decompressedBuffer)}
            }
        );

        expect(result.exif.MakerNote).to.deep.equal({value: [1, 2, 3]});
    });

    it('should prefer plain Exif over brob Exif in loadView', async () => {
        const plainTags = {PlainExifTag: 99};

        swapImageHeader({
            blocks: [
                {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                {kind: 'exif', compression: 'brotli', dataOffset: 0, length: 10},
            ],
        });
        swapTagsRead(Tags, plainTags);

        const result = await ExifReader.loadView(
            new DataView(new ArrayBuffer(10)),
            {
                async: true,
                decompress: {brotli: () => Promise.resolve(new ArrayBuffer(100))}
            }
        );

        expect(result.PlainExifTag).to.equal(99);
        expect(result.BrobExifTag).to.be.undefined;
    });

    it('should be able to find JXL file tags', () => {
        const myTags = {'Image Width': {value: 42, description: '42px'}};
        swapImageHeader({blocks: [{kind: 'jxlFile', codestreamOffset: OFFSET_TEST_VALUE}]});
        swapTagsRead(JxlFileTags, myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should put JXL file tags in file group when expanded', () => {
        const myTags = {'Image Width': {value: 42, description: '42px'}};
        swapImageHeader({blocks: [{kind: 'jxlFile', codestreamOffset: OFFSET_TEST_VALUE}]});
        swapTagsRead(JxlFileTags, myTags);
        const result = ExifReader.loadView(undefined, {expanded: true});
        expect(result.file).to.deep.equal(myTags);
    });

    describe('HEIC and AVIF file tags', () => {
        const FILE_TYPE = {value: 'heic', description: 'HEIC'};
        const myTags = {
            'Image Width': {value: 4032, description: '4032px'},
            'Image Height': {value: 3024, description: '3024px'},
        };

        beforeEach(() => {
            swapImageHeader({fileType: FILE_TYPE, blocks: [{kind: 'isoBmffFile', imageDimensionsOffset: OFFSET_TEST_VALUE}]});
            swapIsoBmffFileTagsRead(myTags);
        });

        it('should be able to find them', () => {
            expect(ExifReader.loadView()).to.deep.equal({...myTags, FileType: FILE_TYPE});
        });

        it('should put them in the file group when expanded', () => {
            const result = ExifReader.loadView(undefined, {expanded: true});
            expect(result.file).to.deep.equal({...myTags, FileType: FILE_TYPE});
        });

        it('should not read them when a tag filter leaves out the file group', () => {
            let readCount = 0;
            swap(IsoBmffFileTags, {
                read() {
                    readCount++;
                    return myTags;
                }
            });
            ExifReader.loadView(undefined, {includeTags: {exif: true}});
            expect(readCount).to.equal(0);
        });

        it('should hand them to the composite tags when a tag filter is active', () => {
            let compositeInput;
            swap(Composite, {
                get(tags) {
                    compositeInput = tags;
                    return undefined;
                }
            });
            const result = ExifReader.loadView(undefined, {includeTags: {composite: true}});
            expect(compositeInput.file).to.have.all.keys('Image Width', 'Image Height');
            expect(compositeInput.file['Image Width']).to.deep.equal(myTags['Image Width']);
            expect(result).to.not.have.any.keys('Image Width', 'Image Height');
        });

        it('should read them with only HEIC support', () => {
            swap(Constants, {USE_AVIF: false});
            expect(ExifReader.loadView()).to.include.keys('Image Width', 'Image Height');
        });

        it('should read them with only AVIF support', () => {
            swap(Constants, {USE_HEIC: false});
            expect(ExifReader.loadView()).to.include.keys('Image Width', 'Image Height');
        });

        it('should not read them without HEIC and AVIF support', () => {
            swap(Constants, {USE_HEIC: false, USE_AVIF: false});
            const result = ExifReader.loadView();
            expect(result).to.not.have.property('Image Width');
            expect(result).to.not.have.property('Image Height');
        });

        describe('pixel information', () => {
            const pixiTags = {
                'Color Components': {value: 3, description: '3'},
                'Bits Per Sample': {value: 8, description: '8'},
            };
            let readCalls;

            beforeEach(() => {
                readCalls = [];
                swap(IsoBmffFileTags, {
                    read(...args) {
                        readCalls.push(args);
                        return pixiTags;
                    }
                });
            });

            it('should read them when only the pixel information offset is set', () => {
                swapImageHeader({fileType: FILE_TYPE, blocks: [{kind: 'isoBmffFile', pixelInformationOffset: OFFSET_TEST_VALUE}]});
                const result = ExifReader.loadView(undefined, {expanded: true});
                expect(readCalls.map((args) => args[1])).to.deep.equal([{kind: 'isoBmffFile', pixelInformationOffset: OFFSET_TEST_VALUE}]);
                expect(result.file).to.deep.equal({...pixiTags, FileType: FILE_TYPE});
            });

            it('should pass both offsets on when both are set', () => {
                swapImageHeader({
                    fileType: FILE_TYPE,
                    blocks: [
                        {kind: 'isoBmffFile', imageDimensionsOffset: OFFSET_TEST_VALUE, pixelInformationOffset: SECOND_OFFSET_TEST_VALUE},
                    ],
                });
                ExifReader.loadView();
                expect(readCalls.map((args) => args[1])).to.deep.equal([
                    {kind: 'isoBmffFile', imageDimensionsOffset: OFFSET_TEST_VALUE, pixelInformationOffset: SECOND_OFFSET_TEST_VALUE},
                ]);
            });

            it('should not read them when a tag filter leaves out the file group', () => {
                swapImageHeader({fileType: FILE_TYPE, blocks: [{kind: 'isoBmffFile', pixelInformationOffset: OFFSET_TEST_VALUE}]});
                ExifReader.loadView(undefined, {includeTags: {exif: true}});
                expect(readCalls).to.have.lengthOf(0);
            });

            it('should not read them without either offset', () => {
                swapImageHeader({fileType: FILE_TYPE});
                const result = ExifReader.loadView(undefined, {expanded: true});
                expect(readCalls).to.have.lengthOf(0);
                expect(result.file).to.deep.equal({FileType: FILE_TYPE});
            });
        });
    });

    describe('HEIC and AVIF rotation and mirroring', () => {
        const FILE_TYPE = {value: 'heic', description: 'HEIC'};

        it('should read the rotation into the file group and the flat result', () => {
            swapImageHeader({fileType: FILE_TYPE, blocks: [{kind: 'isoBmffFile', rotationOffset: 0}]});
            const rotation = {value: 270, description: 'Rotate 90 CW'};

            expect(ExifReader.loadView(getDataView('\x03'), {expanded: true}).file).to.deep.equal({Rotation: rotation, FileType: FILE_TYPE});
            expect(ExifReader.loadView(getDataView('\x03')).Rotation).to.deep.equal(rotation);
        });

        it('should read the mirroring into the file group', () => {
            swapImageHeader({fileType: FILE_TYPE, blocks: [{kind: 'isoBmffFile', mirrorOffset: 0}]});

            expect(ExifReader.loadView(getDataView('\x01'), {expanded: true}).file)
                .to.deep.equal({Mirror: {value: 1, description: 'Mirror horizontal'}, FileType: FILE_TYPE});
        });
    });

    it('should be able to find MPF APP segment', () => {
        const myTags = {MyMpfTag: 42};
        swapImageHeader({blocks: [{kind: 'mpf', dataOffset: OFFSET_TEST_VALUE}]});
        swapMpfTagsRead(myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find PNG file data segment', () => {
        const myTags = {MyTag: 42};
        swapForLoadView({blocks: [{kind: 'pngFile', dataOffset: OFFSET_TEST_VALUE}]}, PngFileTags, myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find PNG text data segment', async () => {
        const myTags = {MyTag: 42};
        const myAsyncTags = {MyAsyncTag: 42};
        swapImageHeader({
            blocks: [
                getTextBlock(OFFSET_TEST_VALUE),
                getTextBlock(SECOND_OFFSET_TEST_VALUE),
            ],
        });
        swapPngTextTagsRead(myTags, myAsyncTags);
        expect(await ExifReader.loadView(undefined, {async: true})).to.deep.equal({...myTags, ...myAsyncTags});
    });

    it('should merge embedded Exif from a compressed PNG text chunk and keep a text chunk named __exif as a PNG text tag', async () => {
        const exifData = 'Exif\0\0payload';
        const exifValue = `\nexif\n${String(exifData.length).padStart(8, ' ')}\n${Buffer.from(exifData, 'latin1').toString('hex')}`;
        const exifChunk = getZtxtChunkBytes('Raw profile type exif', exifValue);
        const keywordChunk = getZtxtChunkBytes('__exif', 'FROMFILE');
        const dataView = getDataView(getPngWithChunks(exifChunk, keywordChunk));
        swap(Tags, {
            read() {
                return {tags: {MyExifTag: {value: 42, description: '42'}}, byteOrder: ByteOrder.BIG_ENDIAN};
            }
        });

        const tags = await ExifReader.loadView(dataView, {async: true, expanded: true});

        expect(tags.exif.MyExifTag).to.deep.equal({value: 42, description: '42'});
        expect(tags.exif.value).to.equal(undefined);
        expect(tags.png.__exif).to.deep.equal({value: 'FROMFILE', description: 'FROMFILE'});

        function getZtxtChunkBytes(keyword, value) {
            const COMPRESSION_METHOD_DEFLATE = '\0';
            return getPngChunk('zTXt', `${keyword}\0${COMPRESSION_METHOD_DEFLATE}` + deflateSync(Buffer.from(value, 'latin1')).toString('latin1'));
        }
    });

    it('should be able to find PNG chunk data segment', () => {
        const myTags = {MyTag: 42};
        swapImageHeader({blocks: [{kind: 'pngChunk', dataOffset: OFFSET_TEST_VALUE}]});
        swapPngTagsRead(myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find RIFF chunk data segment', () => {
        const myTags = {MyTag: 42};
        swapImageHeader({blocks: [{kind: 'riff', dataOffset: OFFSET_TEST_VALUE}]});
        swapVp8xTagsRead(myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should be able to find GIF file data segment', () => {
        const myTags = {MyTag: 42};
        swapForLoadView({blocks: [{kind: 'gif', dataOffset: OFFSET_TEST_VALUE}]}, GifFileTags, myTags);
        expect(ExifReader.loadView()).to.deep.equal(myTags);
    });

    it('should expand segments into separated properties on return object if specified', () => {
        const myTags = {
            file: {MyFileTag: 42},
            jfif: {MyJfifTag: 48},
            exif: {MyExifTag: 43},
            iptc: {MyIptcTag: 44},
            xmp: {MyXmpTag: 45},
            icc: {MyIccTag: 42},
            mpf: {MyMpfTag: 47},
            riff: {MyRiffTag: 49},
            Thumbnail: {type: 'image/jpeg'}
        };
        swapImageHeader({
            blocks: [
                {kind: 'file', dataOffset: OFFSET_TEST_VALUE},
                {kind: 'jfif', dataOffset: OFFSET_TEST_VALUE},
                {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                {kind: 'iptc', dataOffset: OFFSET_TEST_VALUE},
                {kind: 'xmp', chunks: [{dataOffset: OFFSET_TEST_VALUE, length: XMP_FIELD_LENGTH_TEST_VALUE}]},
                {kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_1, OFFSET_TEST_VALUE_ICC2_2]},
                {kind: 'mpf', dataOffset: OFFSET_TEST_VALUE},
                {kind: 'riff', dataOffset: OFFSET_TEST_VALUE},
            ],
        });
        swapTagsRead(FileTags, myTags.file);
        swapTagsRead(JfifTags, myTags.jfif);
        swapTagsRead(Tags, {...myTags.exif, Thumbnail: myTags.Thumbnail});
        swapMpfTagsRead(myTags.mpf);
        swapTagsRead(IptcTags, myTags.iptc);
        swapXmpTagsRead(myTags.xmp);
        swapIccTagsRead(myTags.icc);
        swapTagsRead(Vp8xTags, myTags.riff);

        expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal(myTags);
    });

    it('should expand inlined TIFF segments for XMP, IPTC, and ICC into separated properties on return object if specified', () => {
        const myTags = {
            exif: {
                ApplicationNotes: {value: getCharacterArray('<x:xmpmeta></x:xmpmeta>')},
                'IPTC-NAA': {value: ['<IPTC block array>']},
                ICC_Profile: {value: [1, 2, 3]}
            },
            iptc: {MyIptcTag: 42},
            xmp: {MyXmpTag: 43},
            icc: {MyIccTag: 44}
        };
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags.exif);
        swapTagsRead(IptcTags, myTags.iptc);
        swapXmpTagsRead(myTags.xmp);
        swapIccTagsRead(myTags.icc);
        expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal(myTags);
    });

    it('should retrieve a thumbnail', () => {
        const myThumbnail = {type: 'image/jpeg'};
        const myTags = {MyExifTag: 43, Thumbnail: myThumbnail};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);
        swapThumbnail(myThumbnail);

        expect(ExifReader.loadView({})['Thumbnail']).to.deep.equal({image: '<image data>', ...myThumbnail});
    });

    it('should retrieve a thumbnail when using expanded result', () => {
        const myThumbnail = {type: 'image/jpeg'};
        const myTags = {MyExifTag: 43, Thumbnail: myThumbnail};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);
        swapThumbnail(myThumbnail);

        expect(ExifReader.loadView({}, {expanded: true})['Thumbnail']).to.deep.equal({image: '<image data>', ...myThumbnail});
    });

    it('should retrieve a thumbnail from a TIFF file with a 1st IFD', () => {
        const thumbnailImage = '\xff\xd8\x11\x22\x33\x44\x55\x66\xff\xd9';
        const dataView = getDataView(
            // TIFF header + offset to the 0th IFD.
            '\x4d\x4d\x00\x2a' + '\x00\x00\x00\x08'
            // 0th IFD: field count + ImageDescription + offset to the 1st IFD.
            + '\x00\x01' + '\x01\x0e\x00\x02\x00\x00\x00\x04' + 'Yes\x00' + '\x00\x00\x00\x1a'
            // 1st IFD: field count + Compression (JPEG) + the thumbnail offset (68) and
            // length (10) + no further IFD.
            + '\x00\x03'
            + '\x01\x03\x00\x03\x00\x00\x00\x01\x00\x06\x00\x00'
            + '\x02\x01\x00\x04\x00\x00\x00\x01\x00\x00\x00\x44'
            + '\x02\x02\x00\x04\x00\x00\x00\x01\x00\x00\x00\x0a'
            + '\x00\x00\x00\x00'
            + thumbnailImage
        );

        const tags = ExifReader.loadView(dataView);

        expect(tags['FileType'].value).to.equal('tiff');
        expect(tags['Thumbnail'].type).to.equal('image/jpeg');
        expect(Array.from(new Uint8Array(tags['Thumbnail'].image))).to.deep.equal(
            Array.from(thumbnailImage, (character) => character.charCodeAt(0))
        );
    });

    it('should add file type', () => {
        const myTags = {MyTag: 42, FileType: 'will be overwritten'};
        swapForLoadView({fileType: {value: 'heic', description: 'HEIC'}, blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);
        expect(ExifReader.loadView({})).to.deep.equal({...myTags, FileType: {value: 'heic', description: 'HEIC'}});
    });

    it('should add file type when using expanded result', () => {
        const myTags = {exif: {MyTag: 42}, file: {FileType: 'will be overwritten'}};
        swapForLoadView({fileType: {value: 'webp', description: 'WebP'}, blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags.exif);
        expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal({...myTags, file: {FileType: {value: 'webp', description: 'WebP'}}});
    });

    it('should calculate composite values', () => {
        const myTags = {MyExifTag: 42};
        const compositeTags = {MyCompositeTag: 4711};
        swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);
        swap(Composite, {
            get() {
                return compositeTags;
            }
        });

        expect(ExifReader.loadView()).to.deep.equal({...myTags, ...compositeTags});
    });

    describe('the thumbnail key', () => {
        const THUMBNAIL_IMAGE = '\xff\xd8\xff\xdbTHUMBNAIL\xff\xd9';
        const JPEG_WITH_THUMBNAIL = getJpeg(getExifSegment(getTiff({ifd0: [ascii(TAG_MAKE, 'Canon')], thumbnail: {image: THUMBNAIL_IMAGE}})));
        const PNG_WITH_THUMBNAIL_TEXT = getInventoryPng(getTextChunk('thumbnail', 'text'), getExifChunk(getTiff({thumbnail: {image: THUMBNAIL_IMAGE}})));
        const LOADS = [
            ['load', (options) => ExifReader.load(getArrayBuffer(JPEG_WITH_THUMBNAIL), options)],
            ['loadView', (options) => ExifReader.loadView(getDataView(JPEG_WITH_THUMBNAIL), options)],
        ];

        for (const [name, load] of LOADS) {
            for (const expanded of [false, true]) {
                for (const async of [false, true]) {
                    it(`should return the thumbnail as Thumbnail and as a hidden thumbnail from ${name}, expanded ${expanded}, async ${async}`, async () => {
                        const tags = await load({expanded, async});

                        expect(tags.Thumbnail.type).to.equal('image/jpeg');
                        expect(tags.thumbnail).to.equal(tags.Thumbnail);
                        expect(Object.getOwnPropertyDescriptor(tags, 'Thumbnail').enumerable).to.equal(true);
                        expect(Object.getOwnPropertyDescriptor(tags, 'thumbnail').enumerable).to.equal(false);
                        expect(Object.keys(tags)).to.deep.equal(expanded ? ['exif', 'Thumbnail', 'file'] : ['Make', 'Thumbnail', 'FileType']);
                        expect(JSON.parse(JSON.stringify(tags))).to.not.have.property('thumbnail');
                    });
                }
            }
        }

        it('should let the caller replace and delete the hidden thumbnail', () => {
            const tags = ExifReader.load(getArrayBuffer(JPEG_WITH_THUMBNAIL));

            tags.thumbnail = 'replaced';
            expect(tags.thumbnail).to.equal('replaced');
            delete tags.thumbnail;
            expect(tags).to.not.have.property('thumbnail');
        });

        it('should return the thumbnail of a length auto load as a hidden thumbnail too', async () => {
            const tags = await ExifReader.load(getArrayBuffer(JPEG_WITH_THUMBNAIL), {length: 'auto', expanded: true, includeOffsets: true});

            expect(tags.thumbnail).to.equal(tags.Thumbnail);
            expect(Object.keys(tags)).to.not.include('thumbnail');
        });

        for (const expanded of [false, true]) {
            it(`should return neither key without a thumbnail, expanded ${expanded}`, () => {
                const tags = ExifReader.load(getArrayBuffer(getJpeg(getExifSegment(getTiff({ifd0: [ascii(TAG_MAKE, 'Canon')]})))), {expanded});

                expect(tags).to.not.have.property('Thumbnail');
                expect(tags).to.not.have.property('thumbnail');
            });

            it(`should return neither key when the thumbnail is excluded, expanded ${expanded}`, () => {
                const tags = ExifReader.load(getArrayBuffer(JPEG_WITH_THUMBNAIL), {expanded, excludeTags: {thumbnail: true}});

                expect(tags).to.not.have.property('Thumbnail');
                expect(tags).to.not.have.property('thumbnail');
            });

            it(`should return neither key in a build without the thumbnail module, expanded ${expanded}`, () => {
                swap(Constants, {USE_THUMBNAIL: false});

                const tags = ExifReader.load(getArrayBuffer(JPEG_WITH_THUMBNAIL), {expanded});

                expect(tags).to.not.have.property('Thumbnail');
                expect(tags).to.not.have.property('thumbnail');
                expect(tags).to.not.deep.equal({});
            });
        }

        it('should keep a flat text tag named thumbnail beside the thumbnail', () => {
            const tags = ExifReader.load(getArrayBuffer(PNG_WITH_THUMBNAIL_TEXT));

            expect(tags.thumbnail.description).to.equal('text');
            expect(Object.getOwnPropertyDescriptor(tags, 'thumbnail').enumerable).to.equal(true);
            expect(tags.Thumbnail.type).to.equal('image/jpeg');
        });

        it('should keep a flat text tag named thumbnail when the thumbnail is excluded', () => {
            const tags = ExifReader.load(getArrayBuffer(PNG_WITH_THUMBNAIL_TEXT), {excludeTags: {thumbnail: true}});

            expect(tags.thumbnail.description).to.equal('text');
            expect(tags).to.not.have.property('Thumbnail');
        });

        describe('an XMP tag named thumbnail', () => {
            const domParser = new XmldomParser();
            const getJpegWithXmp = (name, thumbnail) => getJpeg(
                getXmpSegment(getXmpPacket({[name]: 'text'})),
                ...(thumbnail ? [getExifSegment(getTiff({thumbnail: {image: THUMBNAIL_IMAGE}}))] : [])
            );
            const load = (image, options) => ExifReader.load(getArrayBuffer(image), {domParser, ...options});

            it('should stay the flat thumbnail beside the thumbnail as Thumbnail', () => {
                const tags = load(getJpegWithXmp('thumbnail', true));

                expect(tags.thumbnail.description).to.equal('text');
                expect(Object.getOwnPropertyDescriptor(tags, 'thumbnail').enumerable).to.equal(true);
                expect(tags.Thumbnail.type).to.equal('image/jpeg');
            });

            it('should give way to the thumbnail in grouped tags, with the text tag in xmp', () => {
                const tags = load(getJpegWithXmp('thumbnail', true), {expanded: true});

                expect(tags.thumbnail).to.equal(tags.Thumbnail);
                expect(tags.Thumbnail.type).to.equal('image/jpeg');
                expect(tags.xmp.thumbnail.description).to.equal('text');
            });

            it('should stay the flat thumbnail without a thumbnail', () => {
                const tags = load(getJpegWithXmp('thumbnail', false));

                expect(tags.thumbnail.description).to.equal('text');
                expect(tags).to.not.have.property('Thumbnail');
            });

            it('should leave neither top-level key in grouped tags without a thumbnail', () => {
                const tags = load(getJpegWithXmp('thumbnail', false), {expanded: true});

                expect(tags).to.not.have.property('thumbnail');
                expect(tags).to.not.have.property('Thumbnail');
                expect(tags.xmp.thumbnail.description).to.equal('text');
            });

            it('should stay the flat thumbnail in a build without the thumbnail module', () => {
                swap(Constants, {USE_THUMBNAIL: false});

                const tags = load(getJpegWithXmp('thumbnail', true));

                expect(tags.thumbnail.description).to.equal('text');
                expect(tags).to.not.have.property('Thumbnail');
            });

            for (const expanded of [false, true]) {
                it(`should give way to the thumbnail when the XMP tag is named Thumbnail, expanded ${expanded}`, () => {
                    const tags = load(getJpegWithXmp('Thumbnail', true), {expanded});

                    expect(tags.Thumbnail.type).to.equal('image/jpeg');
                    expect(tags.thumbnail).to.equal(tags.Thumbnail);
                });

                it(`should leave neither top-level key without a thumbnail when the XMP tag is named Thumbnail, expanded ${expanded}`, () => {
                    const tags = load(getJpegWithXmp('Thumbnail', false), {expanded});

                    expect(tags).to.not.have.property('Thumbnail');
                    expect(tags).to.not.have.property('thumbnail');
                });
            }
        });
    });

    describe('gps group', () => {
        it('should not create a "gps" group if there are no GPS values', () => {
            const myTags = {MyExifTag: 43};
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal({exif: myTags});
        });

        it('should add a converted latitude value for north latitude', () => {
            const myTags = {
                GPSLatitudeRef: {value: ['N']},
                GPSLatitude: {value: [[34, 1], [3, 1], [3780, 100]]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({Latitude: 34.0605});
        });

        it('should add a converted latitude value for south latitude', () => {
            const myTags = {
                GPSLatitudeRef: {value: ['S']},
                GPSLatitude: {value: [[34, 1], [3, 1], [3780, 100]]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({Latitude: -34.0605});
        });

        it('should handle wrong format on latitude value', () => {
            const myTags = {
                GPSLatitudeRef: {value: ['se']},
                GPSLatitude: {value: [31, 1]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({});
        });

        it('should add a converted longitude value for east longitude', () => {
            const myTags = {
                GPSLongitudeRef: {value: ['E']},
                GPSLongitude: {value: [[44, 1], [45, 1], [3240, 100]]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({Longitude: 44.759});
        });

        it('should add a converted longitude value for west longitude', () => {
            const myTags = {
                GPSLongitudeRef: {value: ['W']},
                GPSLongitude: {value: [[44, 1], [45, 1], [3240, 100]]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({Longitude: -44.759});
        });

        it('should handle wrong format on longitude value', () => {
            const myTags = {
                GPSLongitudeRef: {value: ['se']},
                GPSLongitude: {value: [31, 1]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({});
        });

        it('should add a converted altitude value for above sealevel', () => {
            const myTags = {
                GPSAltitudeRef: {value: 0},
                GPSAltitude: {value: [46, 2]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({Altitude: 23});
        });

        it('should add a converted altitude value for below sealevel', () => {
            const myTags = {
                GPSAltitudeRef: {value: 1},
                GPSAltitude: {value: [46, 2]},
            };
            swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myTags);

            expect(ExifReader.loadView({}, {expanded: true})['gps']).to.deep.equal({Altitude: -23});
        });
    });

    describe('custom builds', () => {
        let useFlags;

        beforeEach(() => {
            useFlags = {
                USE_FILE: true,
                USE_JFIF: true,
                USE_PNG_FILE: true,
                USE_EXIF: true,
                USE_IPTC: true,
                USE_XMP: true,
                USE_ICC: true,
                USE_MPF: true,
                USE_PHOTOSHOP: true,
                USE_THUMBNAIL: true,
                USE_TIFF: true,
                USE_JPEG: true,
                USE_PNG: true,
                USE_HEIC: true,
                USE_AVIF: true,
                USE_JXL: true,
                USE_WEBP: true,
                USE_GIF: true,
                USE_MAKER_NOTES: true
            };
        });

        it('should not read file tags when they have been excluded', () => {
            useFlags.USE_FILE = false;
            swapForCustomBuild({blocks: [{kind: 'file', dataOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([FileTags]);
        });

        it('should not read JFIF tags when they have been excluded', () => {
            useFlags.USE_JFIF = false;
            swapForCustomBuild({blocks: [{kind: 'jfif', dataOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([JfifTags]);
        });

        it('should not read PNG file tags when they have been excluded', () => {
            useFlags.USE_PNG_FILE = false;
            swapForCustomBuild({blocks: [{kind: 'pngFile', dataOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([PngFileTags]);
        });

        it('should read an IPTC segment but no file or JFIF tags when JPEG files have been excluded', () => {
            // A build without JPEG has no finder reporting these blocks; the iptc group is gated on IPTC alone.
            useFlags.USE_JPEG = false;
            swapForCustomBuild({
                blocks: [
                    {kind: 'file', dataOffset: OFFSET_TEST_VALUE},
                    {kind: 'jfif', dataOffset: OFFSET_TEST_VALUE},
                    {kind: 'iptc', dataOffset: OFFSET_TEST_VALUE},
                ],
            }, useFlags);
            swapTagsRead(IptcTags, {MyIptcTag: 44});
            const readCalls = countReadCalls([FileTags, JfifTags], () => ({MyTag: 42}));

            expect(ExifReader.loadView()).to.deep.equal({MyIptcTag: 44});
            expect(readCalls()).to.equal(0);
        });

        it('should not read Exif tags when they have been excluded', () => {
            useFlags.USE_EXIF = false;
            swapForCustomBuild({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([Tags]);
        });

        it('should not read a thumbnail when Exif tags have been excluded', () => {
            useFlags.USE_EXIF = false;
            swapForCustomBuild({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, useFlags);
            const thumbnailCalls = countReadCalls([Thumbnail], () => true, 'get');

            expect(ExifReader.loadView()).to.deep.equal({});
            expect(thumbnailCalls()).to.equal(0);
        });

        it('should calculate composite tags when Exif tags but not XMP tags have been excluded', () => {
            useFlags.USE_EXIF = false;
            const myTags = {MyXmpTag: 42};
            swap(Composite, {get: () => ({MyCompositeTag: 4711})});
            swapForCustomBuild({blocks: [{kind: 'xmp', chunks: [{dataOffset: OFFSET_TEST_VALUE, length: XMP_FIELD_LENGTH_TEST_VALUE}]}]}, useFlags);
            swapXmpTagsRead(myTags);
            expect(ExifReader.loadView()).to.deep.equal({...myTags, MyCompositeTag: 4711});
        });

        it('should handle composite tags when Exif and XMP tags have been excluded', () => {
            useFlags.USE_EXIF = false;
            useFlags.USE_XMP = false;
            const myTags = {MyIccTag: 42};
            swap(Composite, {get: () => ({MyCompositeTag: 4711})});
            swapForCustomBuild({blocks: [{kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_1, OFFSET_TEST_VALUE_ICC2_2]}]}, useFlags);
            swapIccTagsRead(myTags);
            expect(ExifReader.loadView()).to.deep.equal(myTags);
        });

        it('should not read IPTC tags when they have been excluded', () => {
            useFlags.USE_IPTC = false;
            swapForCustomBuild({blocks: [{kind: 'iptc', dataOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([IptcTags]);
        });

        it('should not read XMP tags when they have been excluded', () => {
            useFlags.USE_XMP = false;
            swapForCustomBuild({blocks: [{kind: 'xmp', chunks: [{dataOffset: OFFSET_TEST_VALUE, length: XMP_FIELD_LENGTH_TEST_VALUE}]}]}, useFlags);
            expectNothingRead([XmpTags]);
        });

        it('should not read ICC tags when they have been excluded', () => {
            useFlags.USE_ICC = false;
            swapForCustomBuild({blocks: [{kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_1, OFFSET_TEST_VALUE_ICC2_2]}]}, useFlags);
            expectNothingRead([IccTags]);
        });

        it('should not read MPF tags when they have been excluded', () => {
            useFlags.USE_MPF = false;
            swapForCustomBuild({blocks: [{kind: 'mpf', dataOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([MpfTags]);
        });

        it('should not read PNG tags when PNG files have been excluded', () => {
            useFlags.USE_PNG = false;
            swapForCustomBuild({blocks: [{kind: 'pngFile', dataOffset: OFFSET_TEST_VALUE}, getTextBlock(OFFSET_TEST_VALUE), {kind: 'pngChunk', dataOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([PngFileTags, PngTextTags, PngTags]);
        });

        it('should not read GIF tags when GIF files have been excluded', () => {
            useFlags.USE_GIF = false;
            swapForCustomBuild({blocks: [{kind: 'gif', dataOffset: OFFSET_TEST_VALUE}]}, useFlags);
            expectNothingRead([GifFileTags]);
        });

        function expectNothingRead(readerModules) {
            const readCalls = countReadCalls(readerModules, () => ({MyTag: 42}));

            expect(ExifReader.loadView()).to.deep.equal({});
            expect(readCalls()).to.equal(0);
        }

        it('should handle when JPEG files but not WebP files have been excluded', () => {
            // A build without JPEG has no finder reporting an IPTC segment; a stubbed one is read.
            useFlags.USE_JPEG = false;
            const myTags = {
                exif: {MyExifTag: 43},
                iptc: {MyIptcTag: 44},
                xmp: {MyXmpTag: 45},
                icc: {MyIccTag: 42},
                Thumbnail: {type: 'image/jpeg'}
            };
            swapForCustomBuild({
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                    {kind: 'iptc', dataOffset: OFFSET_TEST_VALUE},
                    {kind: 'xmp', chunks: [{dataOffset: OFFSET_TEST_VALUE, length: XMP_FIELD_LENGTH_TEST_VALUE}]},
                    {kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_1, OFFSET_TEST_VALUE_ICC2_2]},
                ],
            }, useFlags);
            swapTagsRead(Tags, {...myTags.exif, Thumbnail: myTags.Thumbnail});
            swapTagsRead(IptcTags, myTags.iptc);
            swapXmpTagsRead(myTags.xmp);
            swapIccTagsRead(myTags.icc);

            expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal({
                exif: myTags.exif,
                iptc: myTags.iptc,
                xmp: myTags.xmp,
                icc: myTags.icc,
                Thumbnail: myTags.Thumbnail,
            });
        });

        it('should handle when both JPEG and WebP files have been excluded', () => {
            useFlags.USE_JPEG = false;
            useFlags.USE_WEBP = false;
            const myTags = {MyIccTag: 42};
            swapForCustomBuild({blocks: [{kind: 'icc', chunks: [OFFSET_TEST_VALUE_ICC2_1, OFFSET_TEST_VALUE_ICC2_2]}]}, useFlags);
            swapIccTagsRead(myTags);

            expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal({icc: myTags});
        });

        it('should handle when both JPEG and WebP files have been excluded but the thumbnail is included', () => {
            useFlags.USE_JPEG = false;
            useFlags.USE_WEBP = false;
            const myTags = {
                exif: {MyExifTag: 43},
                Thumbnail: {type: 'image/jpeg'}
            };
            swapForCustomBuild({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, useFlags);
            swapTagsRead(Tags, {...myTags.exif, Thumbnail: myTags.Thumbnail});

            expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal({
                exif: myTags.exif,
                Thumbnail: myTags.Thumbnail,
            });
        });

        it('should handle Exif-embedded IPTC tags when TIFF files have been excluded', () => {
            useFlags.USE_TIFF = false;
            const myTags = {
                exif: {'IPTC-NAA': {value: ['<IPTC block array>']}},
                iptc: {MyIptcTag: 42}
            };
            swapForCustomBuild({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, useFlags);
            swapTagsRead(Tags, myTags.exif);
            swapTagsRead(IptcTags, myTags.iptc);

            expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal(myTags);
        });

        it('should handle Exif-embedded XMP tags when TIFF files have been excluded', () => {
            useFlags.USE_TIFF = false;
            const myTags = {
                exif: {ApplicationNotes: {value: getCharacterArray('<x:xmpmeta></x:xmpmeta>')}},
                xmp: {MyXmpTag: 45}
            };
            swapForCustomBuild({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, useFlags);
            swapTagsRead(Tags, myTags.exif);
            swapXmpTagsRead(myTags.xmp);

            expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal(myTags);
        });

        it('should handle Exif-embedded ICC tags when TIFF files have been excluded', () => {
            useFlags.USE_TIFF = false;
            const myTags = {
                exif: {ICC_Profile: {value: [1, 2, 3]}},
                icc: {MyIccTag: 44}
            };
            swapForCustomBuild({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, useFlags);
            swapTagsRead(Tags, myTags.exif);
            swapIccTagsRead(myTags.icc);

            expect(ExifReader.loadView({}, {expanded: true})).to.deep.equal(myTags);
        });

        it('should handle when thumbnail has been excluded', () => {
            useFlags.USE_THUMBNAIL = false;
            swap(Thumbnail, {get: () => true});
            swapForCustomBuild({
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            }, useFlags);
            swapTagsRead(Tags, {Thumbnail: {type: 'image/jpeg'}});
            expect(ExifReader.loadView()['Thumbnail']).to.be.undefined;
        });
    });

    describe('metadataRange (includeOffsets)', () => {
        it('should return metadataRange in expanded mode when includeOffsets is true', () => {
            swapImageHeader({
                ranges: [
                    {block: {kind: 'exif'}, start: 2, end: 100},
                    {block: {kind: 'xmp'}, start: 100, end: 200},
                ],
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            });
            swapTagsRead(Tags, {MyExifTag: 42});

            const tags = ExifReader.loadView(
                {byteLength: 1024},
                {expanded: true, includeOffsets: true}
            );

            expect(tags.metadataRange).to.deep.equal({
                start: 2,
                end: 200,
                complete: true,
                blocks: [
                    {type: 'exif', start: 2, end: 100},
                    {type: 'xmp', start: 100, end: 200},
                ],
            });
        });

        it('should pass the includeOffsets flag to parseAppMarkers', () => {
            let receivedFlag;
            swap(ImageHeader, {
                parseAppMarkers(_dataView, includeRanges) {
                    receivedFlag = includeRanges;
                    return {blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}], ranges: []};
                }
            });
            swapTagsRead(Tags, {MyExifTag: 42});

            ExifReader.loadView(
                {byteLength: 1024},
                {expanded: true, includeOffsets: true}
            );

            expect(receivedFlag).to.equal(true);
        });

        it('should not return metadataRange in flat mode even when includeOffsets is true', () => {
            swapImageHeader({
                ranges: [{block: {kind: 'exif'}, start: 2, end: 100}],
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            });
            swapTagsRead(Tags, {MyExifTag: 42});

            const tags = ExifReader.loadView(
                {byteLength: 1024},
                {includeOffsets: true}
            );

            expect(tags.metadataRange).to.equal(undefined);
        });

        it('should NOT ask parseAppMarkers to build blocks when expanded is omitted (no wasted work)', () => {
            let receivedFlag;
            swap(ImageHeader, {
                parseAppMarkers(_dataView, includeRanges) {
                    receivedFlag = includeRanges;
                    return {blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]};
                }
            });
            swapTagsRead(Tags, {MyExifTag: 42});

            ExifReader.loadView(
                {byteLength: 1024},
                {includeOffsets: true} // expanded omitted
            );

            expect(receivedFlag).to.equal(false);
        });

        it('should not return metadataRange when includeOffsets is omitted', () => {
            swapImageHeader({
                ranges: [{block: {kind: 'exif'}, start: 2, end: 100}],
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            });
            swapTagsRead(Tags, {MyExifTag: 42});

            const tags = ExifReader.loadView(
                {byteLength: 1024},
                {expanded: true}
            );

            expect(tags.metadataRange).to.equal(undefined);
        });

        it('should mark complete:false when metadata extends past the buffer', () => {
            swapImageHeader({
                ranges: [{block: {kind: 'exif'}, start: 2, end: 5000}],
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            });
            swapTagsRead(Tags, {MyExifTag: 42});

            const tags = ExifReader.loadView(
                {byteLength: 1024},
                {expanded: true, includeOffsets: true}
            );

            expect(tags.metadataRange.complete).to.equal(false);
            expect(tags.metadataRange.end).to.equal(5000);
        });

        it('should mark a WebP prefix that ends inside the image data incomplete and point its end at the RIFF end', () => {
            const fullBuffer = getArrayBuffer(getWebpWithImageData(WEBP_IMAGE_DATA_LENGTH));

            const tags = ExifReader.load(fullBuffer.slice(0, 128 * 1024), {expanded: true, includeOffsets: true});

            expect(tags.exif).to.equal(undefined);
            expect(tags.metadataRange.complete).to.equal(false);
            expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength);
        });

        it('should omit metadataRange when there are no blocks (e.g. plain TIFF)', () => {
            swapImageHeader({
                ranges: [],
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            });
            swapTagsRead(Tags, {MyExifTag: 42});

            const tags = ExifReader.loadView(
                {byteLength: 1024},
                {expanded: true, includeOffsets: true}
            );

            expect(tags.metadataRange).to.equal(undefined);
        });

        it('should include MPF embedded images as mpfImage blocks', () => {
            swapImageHeader({
                ranges: [{block: {kind: 'mpf'}, start: 2, end: 100}],
                blocks: [
                    {kind: 'mpf', dataOffset: OFFSET_TEST_VALUE},
                ],
            });
            swapMpfTagsRead({
                NumberOfImages: {value: 3},
                Images: [
                    {ImageOffset: {value: 0}, ImageSize: {value: 200}},
                    {ImageOffset: {value: 5000}, ImageSize: {value: 1000}},
                    {ImageOffset: {value: 8000}, ImageSize: {value: 500}},
                ],
            });

            const tags = ExifReader.loadView(
                {byteLength: 16384},
                {expanded: true, includeOffsets: true}
            );

            const mpfImageBlocks = tags.metadataRange.blocks.filter(
                (block) => block.type === 'mpfImage'
            );
            expect(mpfImageBlocks).to.deep.equal([
                {type: 'mpfImage', start: 5000, end: 6000},
                {type: 'mpfImage', start: 8000, end: 8500},
            ]);
            expect(tags.metadataRange.end).to.equal(8500);
        });

        it('should emit no mpfImage blocks when MPF parsing is excluded', () => {
            swapImageHeader({
                ranges: [
                    {block: {kind: 'exif'}, start: 2, end: 100},
                    {block: {kind: 'mpf'}, start: 100, end: 200},
                ],
                blocks: [
                    {kind: 'mpf', dataOffset: OFFSET_TEST_VALUE},
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            });
            // Tags.read is swapped to return tags only when the offset matches so the exif read succeeds.
            swapTagsRead(Tags, {MyExifTag: 42});
            // MpfTags must NOT be consulted. Swap it to throw if it is.
            swap(MpfTags, {
                read() {
                    throw new Error('MpfTags.read should not be called when mpf group is excluded');
                },
            });

            const tags = ExifReader.loadView(
                {byteLength: 16384},
                {
                    expanded: true,
                    includeOffsets: true,
                    excludeTags: {mpf: true},
                }
            );

            const mpfImageBlocks = tags.metadataRange.blocks.filter(
                (block) => block.type === 'mpfImage'
            );
            expect(mpfImageBlocks).to.deep.equal([]);
            expect(tags.metadataRange.end).to.equal(200);
        });

        describe('in custom builds', () => {
            const OFFSETS_OPTIONS = {expanded: true, includeOffsets: true};

            beforeEach(() => {
                // Node has no DOMParser; the blocks under test do not depend on the XMP tags.
                swap(XmpTags, {read: () => ({})});
            });

            function getBlockTypes(tags) {
                return tags.metadataRange.blocks.map((block) => block.type);
            }

            describe('jpeg', () => {
                const JPEG = getJpeg(
                    getSof0Segment(),
                    getJfifSegment(),
                    getExifSegment(getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]})),
                    getXmpSegment(getXmpPacket({Label: 'standard'})),
                    getExtendedXmpSegment('0'.repeat(32), 4, 0, 'more'),
                    getIptcSegment(getNaaBlock([headline('Headline')])),
                    getIccSegment(getIccProfile('TEST')),
                    getMpfSegment(getTiff())
                );
                const ALL_KINDS = ['file', 'jfif', 'exif', 'xmp', 'xmp', 'iptc', 'icc', 'mpf'];

                it('should list every kind in the full build', () => {
                    const tags = ExifReader.loadView(getDataView(JPEG), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(ALL_KINDS);
                });

                it('should leave out xmp without USE_XMP', () => {
                    swap(Constants, {USE_XMP: false});

                    const tags = ExifReader.loadView(getDataView(JPEG), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['file', 'jfif', 'exif', 'iptc', 'icc', 'mpf']);
                });

                it('should leave out each other kind without its flag', () => {
                    const KIND_FLAGS = {file: 'USE_FILE', jfif: 'USE_JFIF', exif: 'USE_EXIF', iptc: 'USE_IPTC', icc: 'USE_ICC', mpf: 'USE_MPF'};
                    for (const kind of Object.keys(KIND_FLAGS)) {
                        const restoreConstants = swapProperties(Constants, {[KIND_FLAGS[kind]]: false});
                        try {
                            const tags = ExifReader.loadView(getDataView(JPEG), OFFSETS_OPTIONS);

                            expect(getBlockTypes(tags), kind).to.deep.equal(ALL_KINDS.filter((type) => type !== kind));
                        } finally {
                            restoreConstants();
                        }
                    }
                });

                it('should let file follow USE_FILE, not USE_PNG_FILE', () => {
                    swap(Constants, {USE_PNG_FILE: false});

                    const tags = ExifReader.loadView(getDataView(JPEG), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(ALL_KINDS);
                });

                it('should keep the widened last block of a capped list whatever its kind', async () => {
                    const MINIMAL_XMP_SEGMENT = getXmpSegment('');
                    const exifSegment = getExifSegment(getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]}));
                    const SOS = '\xff\xda\x00\x04\x00\x00';
                    const jpeg = '\xff\xd8' + MINIMAL_XMP_SEGMENT.repeat(4096) + exifSegment + SOS;
                    const exifSegmentEnd = 2 + MINIMAL_XMP_SEGMENT.length * 4096 + exifSegment.length;
                    swap(Constants, {USE_XMP: false});

                    const tags = ExifReader.loadView(getDataView(jpeg), OFFSETS_OPTIONS);

                    expect(tags.metadataRange.end).to.equal(exifSegmentEnd);
                    expect(tags.metadataRange.blocks).to.have.lengthOf(1);

                    const autoTags = await ExifReader.load(getArrayBuffer(jpeg), {length: 'auto', expanded: true, includeOffsets: true});

                    expect(autoTags.exif.Make.description).to.equal('Make');
                });
            });

            describe('png', () => {
                const PNG = getInventoryPng(
                    getExifChunk(getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]})),
                    getXmpChunk(getXmpPacket({Label: 'png'})),
                    getTextChunk('Comment', 'Text'),
                    getPhysChunk(),
                    getIccpChunk('Profile', 0, deflateText(getIccProfile('TEST')))
                );
                const ALL_KINDS = ['file', 'exif', 'xmp', 'png', 'png', 'icc'];

                function loadPng(png = PNG) {
                    return ExifReader.loadView(getDataView(png), {expanded: true, includeOffsets: true, async: true});
                }

                it('should list every kind in the full build', async () => {
                    expect(getBlockTypes(await loadPng())).to.deep.equal(ALL_KINDS);
                });

                it('should leave out exif without USE_EXIF', async () => {
                    swap(Constants, {USE_EXIF: false});

                    expect(getBlockTypes(await loadPng())).to.deep.equal(['file', 'xmp', 'png', 'png', 'icc']);
                });

                it('should let file follow USE_PNG_FILE', async () => {
                    swap(Constants, {USE_PNG_FILE: false});

                    expect(getBlockTypes(await loadPng())).to.deep.equal(['exif', 'xmp', 'png', 'png', 'icc']);
                });

                it('should let file follow USE_PNG_FILE, not USE_FILE', async () => {
                    swap(Constants, {USE_FILE: false});

                    expect(getBlockTypes(await loadPng())).to.deep.equal(ALL_KINDS);
                });

                it('should leave out icc without USE_ICC', async () => {
                    swap(Constants, {USE_ICC: false});

                    expect(getBlockTypes(await loadPng())).to.deep.equal(['file', 'exif', 'xmp', 'png', 'png']);
                });

                it('should leave out xmp without USE_XMP, and not read the XMP iTXt chunk as text', async () => {
                    swap(Constants, {USE_XMP: false});

                    const tags = await loadPng();

                    expect(getBlockTypes(tags)).to.deep.equal(['file', 'exif', 'png', 'png', 'icc']);
                    expect(tags.pngText).to.have.property('Comment');
                    expect(tags.pngText).to.not.have.property('XML:com.adobe.xmp');
                });

                it('should keep a raw profile text chunk listed as png without USE_EXIF', async () => {
                    swap(Constants, {USE_EXIF: false});

                    const tags = await loadPng(getInventoryPng(getTextChunk('Raw profile type exif', getExifRawProfile(getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]})))));

                    expect(getBlockTypes(tags)).to.deep.equal(['file', 'png']);
                });

                it('should not make a pngText group from the XMP iTXt chunk alone without USE_XMP', async () => {
                    swap(Constants, {USE_XMP: false});

                    const tags = await loadPng(getInventoryPng(getXmpChunk(getXmpPacket({Label: 'png'}))));

                    expect(tags).to.not.have.property('pngText');
                    expect(getBlockTypes(tags)).to.deep.equal(['file']);
                });
            });

            describe('heic', () => {
                it('should list every kind in the full build', () => {
                    const tags = ExifReader.loadView(getDataView(getHeic()), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['icc', 'exif', 'xmp']);
                });

                it('should leave out xmp without USE_XMP', () => {
                    swap(Constants, {USE_XMP: false});

                    const tags = ExifReader.loadView(getDataView(getHeic()), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['icc', 'exif']);
                });

                it('should leave out exif without USE_EXIF and icc without USE_ICC', () => {
                    swap(Constants, {USE_EXIF: false, USE_ICC: false});

                    const tags = ExifReader.loadView(getDataView(getHeic()), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['xmp']);
                });
            });

            describe('jxl', () => {
                const TIFF = getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]});
                const JXL = getJxl(
                    getExifBox(TIFF),
                    getXmlBox(getXmpPacket({Label: 'jxl'})),
                    getBrobBox('Exif', getByteStringFromNumber(0, 4) + TIFF)
                );

                it('should list every kind in the full build', () => {
                    const tags = ExifReader.loadView(getDataView(JXL), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['exif', 'xmp', 'exif']);
                });

                it('should leave out plain and brob exif without USE_EXIF', () => {
                    swap(Constants, {USE_EXIF: false});

                    const tags = ExifReader.loadView(getDataView(JXL), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['xmp']);
                });

                it('should leave out xmp without USE_XMP', () => {
                    swap(Constants, {USE_XMP: false});

                    const tags = ExifReader.loadView(getDataView(JXL), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['exif', 'exif']);
                });
            });

            describe('webp', () => {
                it('should list every kind in the full build', () => {
                    const tags = ExifReader.loadView(getDataView(getWebpWithMetadata()), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['riff', 'exif', 'xmp', 'icc']);
                });

                it('should leave out icc without USE_ICC', () => {
                    swap(Constants, {USE_ICC: false});

                    const tags = ExifReader.loadView(getDataView(getWebpWithMetadata()), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['riff', 'exif', 'xmp']);
                });

                it('should leave out exif and xmp without their flags', () => {
                    swap(Constants, {USE_EXIF: false, USE_XMP: false});

                    const tags = ExifReader.loadView(getDataView(getWebpWithMetadata()), OFFSETS_OPTIONS);

                    expect(getBlockTypes(tags)).to.deep.equal(['riff', 'icc']);
                });
            });
        });

        it('should leave the end open for a PNG cut before IEND', () => {
            const cutPng = getArrayBuffer(getPngWithLargeIdat().slice(0, 128 * 1024));

            const tags = ExifReader.load(cutPng, {expanded: true, includeOffsets: true});

            expect(tags.metadataRange.complete).to.equal(false);
            expect(tags.metadataRange.end).to.equal(Infinity);
        });

        it('should give a range with no blocks and an open end for a cut PNG in a build without png_file', () => {
            swap(Constants, {USE_PNG_FILE: false});
            const cutPng = getArrayBuffer(getPngWithLargeIdat({textAfterIdat: true}).slice(0, 128 * 1024));

            const tags = ExifReader.load(cutPng, {expanded: true, includeOffsets: true});

            expect(tags.metadataRange).to.deep.equal({start: 0, end: Infinity, complete: false, blocks: []});
        });

        it('should give a range with no blocks up to the RIFF end for a cut WebP without VP8X', () => {
            const webp = getWebpWithoutVp8x(WEBP_IMAGE_DATA_LENGTH);
            const cutWebp = getArrayBuffer(webp.slice(0, 128 * 1024));

            const tags = ExifReader.load(cutWebp, {expanded: true, includeOffsets: true});

            expect(tags.metadataRange).to.deep.equal({start: 0, end: webp.length, complete: false, blocks: []});
        });
    });

    describe('Exif tag dictionaries', () => {
        const TIFF = getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]});
        const READ_SITES = {
            'a JPEG Exif segment': (options) => ExifReader.loadView(getDataView(getJpeg(getExifSegment(TIFF))), options),
            'a PNG Exif raw profile': (options) => ExifReader.loadView(getDataView(getInventoryPng(getTextChunk('Raw profile type exif', getExifRawProfile(TIFF)))), options),
            'a JPEG XL brob Exif box': (options) => ExifReader.loadView(
                getDataView(getJxl(getBrobBox('Exif', getByteStringFromNumber(0, 4) + TIFF))),
                {...options, async: true}
            ),
        };

        function recordReads() {
            const reads = [];
            swap(Tags, {
                read(...args) {
                    reads.push({tagNames: args[6], readThumbnailIfd: args[7]});
                    return {tags: {}, byteOrder: ByteOrder.BIG_ENDIAN};
                }
            });
            return reads;
        }

        for (const site of Object.keys(READ_SITES)) {
            it(`should pass the Exif IFD dictionaries to the read of ${site} and tell it to read the thumbnail IFD`, async () => {
                const reads = recordReads();

                await READ_SITES[site]();

                expect(reads).to.have.lengthOf(1);
                const {tagNames, readThumbnailIfd} = reads[0];
                expect(Object.keys(tagNames).sort()).to.deep.equal(['0th', '1st', 'exif', 'gps', 'interoperability']);
                expect(tagNames['0th']).to.equal(tagNames['exif']);
                expect(tagNames['0th']).to.deep.equal(TagNames['0th']);
                expect(tagNames['1st']).to.equal(TagNames0thIfd);
                expect(tagNames['gps']).to.equal(TagNamesGpsIfd);
                expect(tagNames['interoperability']).to.equal(TagNamesInteroperabilityIfd);
                expect(readThumbnailIfd).to.equal(true);
            });
        }

        it('should leave out the thumbnail IFD dictionary and not read the thumbnail IFD without USE_THUMBNAIL', async () => {
            swap(Constants, {USE_THUMBNAIL: false});
            const reads = recordReads();

            await READ_SITES['a JPEG Exif segment']();

            expect(reads).to.have.lengthOf(1);
            expect(Object.keys(reads[0].tagNames).sort()).to.deep.equal(['0th', 'exif', 'gps', 'interoperability']);
            expect(reads[0].readThumbnailIfd).to.equal(false);
        });

        it('should not read the thumbnail IFD when the thumbnail group is excluded', async () => {
            const reads = recordReads();

            await READ_SITES['a JPEG Exif segment']({excludeTags: {thumbnail: true}});

            expect(reads).to.have.lengthOf(1);
            expect(reads[0].readThumbnailIfd).to.equal(false);
        });

        it('should not read raw profiles in PNG text without USE_EXIF and USE_IPTC', () => {
            swap(Constants, {USE_EXIF: false, USE_IPTC: false});
            const reads = recordReads();
            let iptcReads = 0;
            swap(IptcTags, {
                read() {
                    iptcReads++;
                    return {};
                }
            });

            ExifReader.loadView(getDataView(getInventoryPng(
                getTextChunk('Raw profile type exif', getExifRawProfile(TIFF)),
                getTextChunk('Raw profile type iptc', getIptcRawProfile(getNaaBlock([headline('Headline')])))
            )));

            expect(reads).to.have.lengthOf(0);
            expect(iptcReads).to.equal(0);
        });

        it('should read the IPTC raw profile in PNG text with USE_IPTC', () => {
            const tags = ExifReader.loadView(getDataView(getInventoryPng(
                getTextChunk('Raw profile type iptc', getIptcRawProfile(getNaaBlock([headline('Headline')])))
            )), {expanded: true});

            expect(tags.iptc['Headline'].description).to.equal('Headline');
        });
    });

    describe('length: "auto"', () => {
        const AUTO_OPTIONS = {length: 'auto', expanded: true, includeOffsets: true};

        function swapForAutoTest({end} = {}) {
            swapImageHeader({
                ranges: end !== undefined ? [{block: {kind: 'exif'}, start: 2, end}] : [],
                blocks: [
                    {kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE},
                ],
            });
            swapTagsRead(Tags, {MyExifTag: 42});
        }

        function partialContentRange(contentRangeTotal, start, end, total) {
            if (contentRangeTotal === 'absent') {
                return undefined;
            }
            return `bytes ${start}-${end - 1}/${contentRangeTotal === 'unknown' ? '*' : total}`;
        }

        const CUT_JPEG_LENGTH = 5000;

        function getCutJpeg({withExif}) {
            const exifSegment = withExif ? getExifSegment(getTiff({ifd0: [ascii(TAG_MAKE, 'ACME')]})) : '';
            return getArrayBuffer(
                ('\xff\xd8' + exifSegment + getAppSegment('\xff\xe5', 'A'.repeat(60000))).slice(0, CUT_JPEG_LENGTH)
            );
        }

        function getLongJpeg({withExif, fillerCount = 3}) {
            const fillers = getAppSegment('\xff\xe5', 'A'.repeat(60000)).repeat(fillerCount);
            const exifSegment = withExif ? getExifSegment(getTiff({ifd0: [ascii(TAG_MAKE, 'ACME')]})) : '';
            return getArrayBuffer('\xff\xd8' + fillers + exifSegment + '\xff\xda\x00\x02\x11\x22\xff\xd9');
        }

        function getRejection(promise) {
            return promise.then(() => {
                throw new Error('Expected a rejection.');
            }, (error) => error);
        }

        function expectAutoToThrow(opts, pattern) {
            expect(() => ExifReader.load(new ArrayBuffer(8), opts)).to.throw(pattern);
        }

        it('should throw synchronously when length:"auto" is passed without expanded:true', () => {
            expectAutoToThrow({length: 'auto', includeOffsets: true}, /expanded/i);
        });

        it('should throw synchronously when length:"auto" is passed without includeOffsets:true', () => {
            expectAutoToThrow({length: 'auto', expanded: true}, /includeOffsets/i);
        });

        it('should throw synchronously when length:"auto" is passed without either', () => {
            expectAutoToThrow({length: 'auto'}, /expanded|includeOffsets/i);
        });

        it('should not mutate the caller-supplied options object', async () => {
            swapForAutoTest({end: 100});

            const options = Object.assign({}, AUTO_OPTIONS);
            const snapshot = JSON.stringify(options);
            await ExifReader.load(new ArrayBuffer(1024), options);

            expect(JSON.stringify(options)).to.equal(snapshot);
            expect('async' in options).to.equal(false);
        });

        describe('in-memory inputs', () => {
            it('should return a Promise and attach metadataRange.buffer for an ArrayBuffer input', async () => {
                swapForAutoTest({end: 100});

                const result = ExifReader.load(new ArrayBuffer(1024), AUTO_OPTIONS);

                expect(result).to.be.a('promise');
                const tags = await result;

                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.end).to.equal(100);
                expect(tags.metadataRange.buffer).to.be.instanceOf(ArrayBuffer);
                expect(tags.metadataRange.buffer.byteLength).to.equal(100);
                expect(tags.metadataRange.fetched).to.equal(100);
                expect(tags.metadataRange.requests).to.equal(0);
            });

            it('should attach a Node Buffer slice when the input is a Buffer', async () => {
                swapForAutoTest({end: 64});

                const tags = await ExifReader.load(Buffer.alloc(1024), AUTO_OPTIONS);

                expect(Buffer.isBuffer(tags.metadataRange.buffer)).to.equal(true);
                expect(tags.metadataRange.buffer.length).to.equal(64);
                expect(tags.metadataRange.requests).to.equal(0);
            });

            it('should attach an ArrayBuffer of only the window bytes when the input is a Uint8Array window', async () => {
                swapForAutoTest({end: 50});

                const parent = new Uint8Array(8192);
                parent.fill(0xee);
                parent.fill(0xaa, 64, 164);

                const tags = await ExifReader.load(parent.subarray(64, 164), AUTO_OPTIONS);

                expect(tags.metadataRange.buffer).to.be.instanceOf(ArrayBuffer);
                expect(tags.metadataRange.buffer.byteLength).to.equal(50);
                const bytes = Array.from(new Uint8Array(tags.metadataRange.buffer));
                expect(bytes.every((byte) => byte === 0xaa)).to.equal(true);
            });

            it('should not leak bytes past a Buffer-polyfill view when it is a window into a larger buffer', async () => {
                // A Buffer from the `buffer` package fails Buffer.isBuffer(), so
                // it reaches the typed-array branch of sliceInputBuffer.
                swapForAutoTest({end: 4096});

                const parent = new Uint8Array(8192);
                parent.fill(0xee);
                parent.fill(0xaa, 64, 164);
                const view = new BufferPolyfillView(parent.buffer, 64, 100);

                const tags = await ExifReader.load(view, AUTO_OPTIONS);

                expect(tags.metadataRange.buffer.byteLength).to.equal(100);
                const bytes = Array.from(new Uint8Array(tags.metadataRange.buffer));
                expect(bytes.every((byte) => byte === 0xaa)).to.equal(true);
            });

            it('should reject when the input has no metadataRange (plain TIFF / bare JXL codestream)', () => {
                swapForAutoTest();

                return ExifReader.load(new ArrayBuffer(1024), AUTO_OPTIONS)
                    .then(() => {
                        throw new Error('expected rejection');
                    }, (error) => {
                        expect(String(error.message || error)).to.match(/length: "auto"|metadata container/i);
                    });
            });

            it('should resolve with a range with no blocks for a WebP without VP8X or metadata that ends before its RIFF end', async () => {
                const MISSING_LENGTH = 100;
                const webp = getWebpWithoutVp8x(1000, {withExif: false, missingLength: MISSING_LENGTH});

                const tags = await ExifReader.load(getArrayBuffer(webp), AUTO_OPTIONS);

                const {start, end, complete, blocks, requests} = tags.metadataRange;
                expect({start, end, complete, blocks, requests}).to.deep.equal({
                    start: 0,
                    end: webp.length + MISSING_LENGTH,
                    complete: false,
                    blocks: [],
                    requests: 0
                });
            });
        });

        describe('data URIs', () => {
            it('should reject instead of throwing when the base64 payload cannot be decoded', async () => {
                const error = await loadExpectingRejection('data:image/jpeg;base64,!!!!', AUTO_OPTIONS);

                expect(error.name).to.equal('InvalidCharacterError');
            });

            it('should load a decodable data URI', async () => {
                swapForAutoTest({end: 4});

                const tags = await ExifReader.load('data:,abcdefgh', AUTO_OPTIONS);

                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.buffer.byteLength).to.equal(4);
                expect(tags.metadataRange.requests).to.equal(0);
            });

            it('should load a data URI with a leading space and a fragment', async () => {
                swapForAutoTest({end: 4});

                const tags = await ExifReader.load(' data:;base64,YWJjZGVmZ2g=#x', AUTO_OPTIONS);

                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.buffer.byteLength).to.equal(4);
                expect(tags.metadataRange.requests).to.equal(0);
            });
        });

        describe('URL via browser fetch', () => {
            const URL = 'https://example.com/image.jpg';
            let originalFetch;
            let originalWindow;
            let fetchCalls;
            let originalWarn;
            let warnings;

            beforeEach(() => {
                originalFetch = global.fetch;
                originalWindow = global.window;
                global.window = {};
                fetchCalls = [];
                originalWarn = console.warn; // eslint-disable-line no-console
                warnings = [];
                console.warn = (...args) => warnings.push(args.join(' ')); // eslint-disable-line no-console
            });

            afterEach(() => {
                global.window = originalWindow;
                global.fetch = originalFetch;
                console.warn = originalWarn; // eslint-disable-line no-console
            });

            function installFetchMock(fullBufferOrBytes, {alwaysFullBody = false, status416 = false, endPast416 = false, contentRangeTotal = 'known'} = {}) {
                const full = ensureArrayBuffer(fullBufferOrBytes);
                global.fetch = (url, options) => {
                    const range = options && options.headers && options.headers.range;
                    fetchCalls.push({url, range});
                    if (status416) {
                        return Promise.resolve({
                            status: 416,
                            headers: makeHeaders(undefined, undefined),
                            arrayBuffer() {
                                return Promise.resolve(new ArrayBuffer(0));
                            },
                        });
                    }
                    if (alwaysFullBody || !range) {
                        return Promise.resolve({
                            status: 200,
                            headers: makeHeaders(undefined, full.byteLength),
                            arrayBuffer() {
                                return Promise.resolve(full);
                            },
                        });
                    }
                    const m = /^bytes=(\d+)-(\d*)$/.exec(range);
                    const start = m ? parseInt(m[1], 10) : 0;
                    const end = m && m[2] ? parseInt(m[2], 10) + 1 : full.byteLength;
                    if (endPast416 && (end > full.byteLength || start >= full.byteLength)) {
                        return Promise.resolve({
                            status: 416,
                            headers: makeHeaders(undefined, undefined),
                            arrayBuffer() {
                                return Promise.resolve(new ArrayBuffer(0));
                            },
                        });
                    }
                    const slice = full.slice(start, end);
                    return Promise.resolve({
                        status: 206,
                        headers: makeHeaders(partialContentRange(contentRangeTotal, start, end, full.byteLength), slice.byteLength),
                        arrayBuffer() {
                            return Promise.resolve(slice);
                        },
                    });
                };
            }

            function ensureArrayBuffer(b) {
                if (b instanceof ArrayBuffer) {
                    return b;
                }
                if (typeof b === 'number') {
                    return new ArrayBuffer(b);
                }
                return b;
            }

            function makeHeaders(contentRange, contentLength) {
                return {
                    get(name) {
                        const lower = String(name).toLowerCase();
                        if (lower === 'content-range') {
                            return contentRange || null;
                        }
                        if (lower === 'content-length') {
                            return contentLength !== undefined ? String(contentLength) : null;
                        }
                        return null;
                    },
                };
            }

            it('should read the Exif and XMP of a WebP that come after a large image chunk in 2 fetches', async () => {
                const fullBuffer = getArrayBuffer(getWebpWithImageData(WEBP_IMAGE_DATA_LENGTH));
                const domParser = new XmldomParser();
                const fullTags = ExifReader.load(fullBuffer, {expanded: true, includeOffsets: true, domParser});
                installFetchMock(fullBuffer);

                const tags = await ExifReader.load(URL, {...AUTO_OPTIONS, domParser});

                expect(tags.exif.Make.description).to.equal('Make');
                expect(tags.xmp.Label.description).to.equal('webp');
                expect(tags.exif).to.deep.equal(fullTags.exif);
                expect(tags.xmp).to.deep.equal(fullTags.xmp);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(fetchCalls).to.have.lengthOf(2);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            [
                {name: 'no Content-Range', contentRangeTotal: 'absent'},
                {name: 'a Content-Range with an unknown total', contentRangeTotal: 'unknown'},
            ].forEach(({name, contentRangeTotal}) => {
                it(`should read the Exif and XMP of a WebP in 2 fetches when each 206 carries a Content-Length and ${name}`, async () => {
                    const fullBuffer = getArrayBuffer(getWebpWithImageData(WEBP_IMAGE_DATA_LENGTH));
                    const domParser = new XmldomParser();
                    const fullTags = ExifReader.load(fullBuffer, {expanded: true, includeOffsets: true, domParser});
                    installFetchMock(fullBuffer, {contentRangeTotal});

                    const tags = await ExifReader.load(URL, {...AUTO_OPTIONS, domParser});

                    expect(tags.exif).to.deep.equal(fullTags.exif);
                    expect(tags.xmp).to.deep.equal(fullTags.xmp);
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(fetchCalls).to.have.lengthOf(2);
                    expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                });

                it(`should read the Exif of a WebP without VP8X that comes after the image data in 2 fetches when each 206 has ${name}`, async () => {
                    const fullBuffer = getArrayBuffer(getWebpWithoutVp8x(WEBP_IMAGE_DATA_LENGTH));
                    installFetchMock(fullBuffer, {contentRangeTotal});

                    const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                    expect(tags.exif.Make.description).to.equal('Make');
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', `bytes=131072-${fullBuffer.byteLength - 1}`]);
                    expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                });

                it(`should reject a WebP without VP8X or metadata with a chunk after the image data in 3 fetches when each 206 has ${name}`, async () => {
                    const fullBuffer = getArrayBuffer(getWebpWithoutVp8x(WEBP_IMAGE_DATA_LENGTH, {withExif: false, unknownChunkLength: 100}));
                    installFetchMock(fullBuffer, {contentRangeTotal});

                    let error;
                    try {
                        await ExifReader.load(URL, AUTO_OPTIONS);
                    } catch (e) {
                        error = e;
                    }

                    expect(error).to.be.an('error');
                    expect(error.message).to.contain('could not locate metadata');
                    expect(fetchCalls.map(({range}) => range)).to.deep.equal(
                        ['bytes=0-131071', `bytes=131072-${fullBuffer.byteLength - 1}`, `bytes=${fullBuffer.byteLength}-`]
                    );
                    expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                });
            });

            describe('a PNG with a large IDAT chunk', () => {
                it('should read a PNG with its text before the image data in 2 fetches', async () => {
                    const fullBuffer = getArrayBuffer(getPngWithLargeIdat());
                    installFetchMock(fullBuffer);

                    const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                    expectSameResultAsFullParse(tags, fullBuffer);
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.end).to.equal(PNG_TEXT_FIRST_METADATA_END);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', `bytes=131072-${fullBuffer.byteLength - 1}`]);
                    expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                });

                [
                    {name: 'no Content-Range', contentRangeTotal: 'absent'},
                    {name: 'a Content-Range with an unknown total', contentRangeTotal: 'unknown'},
                ].forEach(({name, contentRangeTotal}) => {
                    it(`should read a PNG with its text before the image data in 2 fetches when each 206 has ${name}`, async () => {
                        const fullBuffer = getArrayBuffer(getPngWithLargeIdat());
                        installFetchMock(fullBuffer, {contentRangeTotal});

                        const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                        expectSameResultAsFullParse(tags, fullBuffer);
                        expect(tags.metadataRange.complete).to.equal(true);
                        expect(tags.metadataRange.end).to.equal(PNG_TEXT_FIRST_METADATA_END);
                        expect(tags.metadataRange.requests).to.equal(2);
                        expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-']);
                        expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                    });
                });

                it('should find the text of a PNG that stores it after the image data in 2 fetches', async () => {
                    const fullBuffer = getArrayBuffer(getPngWithLargeIdat({textAfterIdat: true}));
                    installFetchMock(fullBuffer);

                    const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                    expect(tags.pngText.Comment.description).to.equal('hello');
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength - PNG_IEND_CHUNK_LENGTH);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                });

                it('should read a PNG without IEND in 2 fetches and leave its end open', async () => {
                    const fullBuffer = getArrayBuffer(getPngWithLargeIdat({withIend: false}));
                    installFetchMock(fullBuffer);

                    const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                    expect(tags.pngText.Comment.description).to.equal('hello');
                    expect(tags.metadataRange.complete).to.equal(false);
                    expect(tags.metadataRange.end).to.equal(Infinity);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(tags.metadataRange.buffer.byteLength).to.equal(fullBuffer.byteLength);
                    expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                });

                [
                    {name: 'no Content-Range', contentRangeTotal: 'absent'},
                    {name: 'a Content-Range with an unknown total', contentRangeTotal: 'unknown'},
                ].forEach(({name, contentRangeTotal}) => {
                    it(`should read a PNG without IEND in 3 fetches and leave its end open when each 206 has ${name}`, async () => {
                        const fullBuffer = getArrayBuffer(getPngWithLargeIdat({withIend: false}));
                        installFetchMock(fullBuffer, {contentRangeTotal});

                        const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                        expect(tags.pngText.Comment.description).to.equal('hello');
                        expect(tags.metadataRange.complete).to.equal(false);
                        expect(tags.metadataRange.end).to.equal(Infinity);
                        expect(tags.metadataRange.requests).to.equal(3);
                        expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-', `bytes=${fullBuffer.byteLength}-`]);
                        expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                    });

                    it(`should find the text after the image data in 2 fetches in a build without png_file when each 206 has ${name}`, async () => {
                        swap(Constants, {USE_PNG_FILE: false});
                        const fullBuffer = getArrayBuffer(getPngWithLargeIdat({textAfterIdat: true}));
                        installFetchMock(fullBuffer, {contentRangeTotal});

                        const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                        expect(tags.pngText.Comment.description).to.equal('hello');
                        expect(tags.metadataRange.complete).to.equal(true);
                        expect(tags.metadataRange.requests).to.equal(2);
                        expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-']);
                        expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                    });
                });
            });

            [
                {
                    name: 'a 416',
                    stagesAfterEnd: () => Array.from({length: 2}, () => ({status: 416, body: () => new ArrayBuffer(0)})),
                },
                {
                    name: 'an empty 206',
                    stagesAfterEnd: () => Array.from({length: 5}, () => ({status: 206, contentLength: 0, body: () => new ArrayBuffer(0)})),
                },
                {
                    name: 'an empty 200',
                    stagesAfterEnd: () => Array.from({length: 5}, () => ({status: 200, contentLength: 0, body: () => new ArrayBuffer(0)})),
                },
            ].forEach(({name, stagesAfterEnd}) => {
                it(`should take ${name} past the end of a short file as its end once a read to the end confirms it, when the 206 has no Content-Range`, async () => {
                    const body = () => new Uint8Array(getCutJpeg({withExif: true})).buffer;
                    installCustomFetchMock([
                        {status: 206, contentLength: CUT_JPEG_LENGTH, body},
                        ...stagesAfterEnd(),
                    ]);

                    const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                    expect(tags.exif.Make.description).to.equal('ACME');
                    expect(tags.metadataRange.complete).to.equal(false);
                    expect(tags.metadataRange.fetched).to.equal(CUT_JPEG_LENGTH);
                    expect(tags.metadataRange.requests).to.equal(3);
                    expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=5000-9999', 'bytes=5000-']);
                    expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                });

                it(`should reject a short file without metadata after ${name} past its end and a read to the end confirm it, without a warning`, async () => {
                    const body = () => new Uint8Array(getCutJpeg({withExif: false})).buffer;
                    installCustomFetchMock([
                        {status: 206, contentLength: CUT_JPEG_LENGTH, body},
                        ...stagesAfterEnd(),
                    ]);

                    const error = await getRejection(ExifReader.load(URL, AUTO_OPTIONS));

                    expect(error).to.be.an('error');
                    expect(error.message).to.contain('could not locate metadata');
                    expect(fetchCalls).to.have.lengthOf(3);
                    expect(warnings).to.deep.equal([]);
                });
            });

            it('should read on with a read to the end when a server answers 416 to a range whose end is past the file', async () => {
                const full = new Uint8Array(getLongJpeg({withExif: true})).buffer;
                installFetchMock(full, {endPast416: true, contentRangeTotal: 'absent'});

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.exif.Make.description).to.equal('ACME');
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.fetched).to.equal(full.byteLength);
                expect(tags.metadataRange.requests).to.equal(3);
                expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-262143', 'bytes=131072-']);
                expect(warnings).to.deep.equal([]);
            });

            it('should reject a file without metadata after a read to the end when a server answers 416 to a range whose end is past the file', async () => {
                installFetchMock(new Uint8Array(getLongJpeg({withExif: false})).buffer, {endPast416: true, contentRangeTotal: 'absent'});

                const error = await getRejection(ExifReader.load(URL, AUTO_OPTIONS));

                expect(error).to.be.an('error');
                expect(error.message).to.contain('could not locate metadata');
                expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-262143', 'bytes=131072-']);
                expect(warnings).to.deep.equal([]);
            });

            it('should read on to the total that a 206 to the read to the end states when it carries only part of the rest', async () => {
                const full = new Uint8Array(getLongJpeg({withExif: true})).buffer;
                const length = full.byteLength;
                const cut = 150000;
                installCustomFetchMock([
                    {status: 206, contentLength: 131072, body: () => full.slice(0, 131072)},
                    {status: 416, body: () => new ArrayBuffer(0)},
                    {status: 206, contentRange: `bytes 131072-${cut - 1}/${length}`, contentLength: cut - 131072, body: () => full.slice(131072, cut)},
                    {status: 206, contentRange: `bytes ${cut}-${length - 1}/${length}`, contentLength: length - cut, body: () => full.slice(cut)},
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.exif.Make.description).to.equal('ACME');
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(4);
                expect(fetchCalls.map(({range}) => range)).to.deep.equal([
                    'bytes=0-131071', 'bytes=131072-262143', 'bytes=131072-', `bytes=${cut}-${length - 1}`,
                ]);
                expect(warnings).to.deep.equal([]);
            });

            it('should take a 200 with no size that is shorter than the read as the whole file', async () => {
                const body = () => new Uint8Array(getCutJpeg({withExif: true})).buffer;
                installCustomFetchMock(Array.from({length: 5}, () => ({status: 200, body})));

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.exif.Make.description).to.equal('ACME');
                expect(tags.metadataRange.complete).to.equal(false);
                expect(tags.metadataRange.fetched).to.equal(CUT_JPEG_LENGTH);
                expect(tags.metadataRange.requests).to.equal(1);
                expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071']);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            it('should reject a file without metadata after 1 fetch when a 200 with no size is shorter than the read', async () => {
                const body = () => new Uint8Array(getCutJpeg({withExif: false})).buffer;
                installCustomFetchMock(Array.from({length: 5}, () => ({status: 200, body})));

                const error = await getRejection(ExifReader.load(URL, AUTO_OPTIONS));

                expect(error).to.be.an('error');
                expect(error.message).to.contain('could not locate metadata');
                expect(fetchCalls).to.have.lengthOf(1);
                expect(warnings).to.deep.equal([]);
            });

            it('should take a 200 with no size after a first read as the whole file when it is shorter than the read', async () => {
                swapForAutoTest({end: 200000});
                installCustomFetchMock([
                    {status: 206, contentLength: 131072, body: () => new ArrayBuffer(131072)},
                    ...Array.from({length: 4}, () => ({status: 200, body: () => new ArrayBuffer(150000)})),
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-262143']);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.fetched).to.equal(150000);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            it('should keep the first size a 206 gives when a later 206 gives another', async () => {
                swapForAutoTest({end: 400000});
                installCustomFetchMock([
                    {status: 206, contentRange: 'bytes 0-131071/200000', body: () => new ArrayBuffer(131072)},
                    {status: 206, contentRange: 'bytes 131072-199999/999999', body: () => new ArrayBuffer(68928)},
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.fetched).to.equal(200000);
            });

            it('should read the Exif and XMP of an animated WebP that come after many frames in 2 fetches', async () => {
                const fullBuffer = getArrayBuffer(getAnimatedWebpWithMetadata(20, 100 * 1024));
                const domParser = new XmldomParser();
                const fullTags = ExifReader.load(fullBuffer, {expanded: true, includeOffsets: true, domParser});
                installFetchMock(fullBuffer);

                const tags = await ExifReader.load(URL, {...AUTO_OPTIONS, domParser});

                expect(tags.exif.Make.description).to.equal('Make');
                expect(tags.xmp.Label.description).to.equal('webp');
                expect(tags.exif).to.deep.equal(fullTags.exif);
                expect(tags.xmp).to.deep.equal(fullTags.xmp);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(fetchCalls).to.have.lengthOf(2);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            it('should read the Exif of a WebP that comes after unknown chunks in 2 fetches', async () => {
                const fullBuffer = getArrayBuffer(getWebpWithUnknownChunks(200000, [500000, 1100000, 2300000]));
                const fullTags = ExifReader.load(fullBuffer, {expanded: true, includeOffsets: true});
                installFetchMock(fullBuffer);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.exif.Make.description).to.equal('Make');
                expect(tags.exif).to.deep.equal(fullTags.exif);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(fetchCalls).to.have.lengthOf(2);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            it('should stop after 2 fetches with complete false on a WebP cut off before its RIFF end when the server reports the file size', async () => {
                const fullBuffer = getArrayBuffer(getAnimatedWebpWithMetadata(20, 100 * 1024));
                installFetchMock(fullBuffer.slice(0, 1000 * 1000));

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.metadataRange.complete).to.equal(false);
                expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(fetchCalls).to.have.lengthOf(2);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            it('should read an animated WebP that declares no Exif or XMP in 1 fetch when its first frame runs past the first read', async () => {
                installFetchMock(getArrayBuffer(getAnimatedWebpWithoutMetadata(200 * 1024)));

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(1);
                expect(fetchCalls).to.have.lengthOf(1);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            it('should reject a TIFF larger than the first read after 1 fetch', async () => {
                // IFD0 at 8 with one entry, Make as 4 bytes in the value slot, then padding.
                const full = getArrayBuffer(
                    'II*\x00\x08\x00\x00\x00' + '\x01\x00'
                    + '\x0f\x01\x02\x00\x04\x00\x00\x00ACM\x00' + '\x00\x00\x00\x00'
                    + '\x00'.repeat(300 * 1024)
                );
                installFetchMock(full);

                const error = await getRejection(ExifReader.load(URL, AUTO_OPTIONS));

                expect(ExifReader.load(full, {expanded: true}).exif.Make.description).to.equal('ACM');
                expect(error.message).to.contain('could not locate metadata');
                expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071']);
            });

            it('should converge in 1 fetch when metadata fits in the initial 128 KiB', async () => {
                swapForAutoTest({end: 4000});
                installFetchMock(200000);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls).to.have.lengthOf(1);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.end).to.equal(4000);
                expect(tags.metadataRange.requests).to.equal(1);
                expect(tags.metadataRange.buffer).to.be.instanceOf(ArrayBuffer);
                expect(tags.metadataRange.fetched).to.be.at.least(4000);
            });

            it('should converge in 2 fetches when metadata extends past the initial 128 KiB', async () => {
                swapForAutoTest({end: 200000});
                installFetchMock(300000);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls).to.have.lengthOf(2);
                expect(fetchCalls[0].range).to.equal('bytes=0-131071');
                // Second fetch starts where the first ended (end-1 is inclusive).
                expect(fetchCalls[1].range).to.match(/^bytes=131072-/);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.complete).to.equal(true);
            });

            it('should converge in 2 fetches when a Range-ignoring server returns 200 and the metadata extends past the initial 128 KiB', async () => {
                swapForAutoTest({end: 200000});
                installFetchMock(300000, {alwaysFullBody: true});

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls).to.have.lengthOf(2);
                expect(fetchCalls[0].range).to.equal('bytes=0-131071');
                expect(fetchCalls[1].range).to.equal('bytes=131072-262143');
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.fetched).to.equal(262144);
                expect(tags.metadataRange.buffer.byteLength).to.equal(200000);
            });

            it('should keep only the requested bytes when a Range-ignoring server returns a larger body', async () => {
                swapForAutoTest({end: 4000});
                installFetchMock(1024 * 1024, {alwaysFullBody: true});

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls).to.have.lengthOf(1);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(1);
                expect(tags.metadataRange.fetched).to.equal(131072);
            });

            it('should stop reading the stream when a 206 response sends more than the requested range', async () => {
                swapForAutoTest({end: 4000});

                const CHUNK_SIZE = 64 * 1024;
                const CHUNK_COUNT = 16;
                const fullBuffer = new ArrayBuffer(CHUNK_SIZE * CHUNK_COUNT);
                const chunks = Array.from({length: CHUNK_COUNT}, () => new Uint8Array(CHUNK_SIZE));
                const stream = stubStreamBody(chunks);
                installCustomFetchMock([
                    {
                        status: 206,
                        contentRange: `bytes 0-131071/${fullBuffer.byteLength}`,
                        stream,
                        body: () => fullBuffer,
                    },
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(1);
                expect(tags.metadataRange.fetched).to.equal(131072);
                expect(stream.state.cancelled).to.equal(true);
                expect(stream.state.reads).to.be.at.least(1);
                expect(stream.state.reads).to.be.below(CHUNK_COUNT);
            });

            it('should not corrupt the buffer when the server returns 200 on a follow-up Range request', async () => {
                // First fetch gets a partial body (206). The second claims
                // to honor Range but the server ignores it and returns the
                // full body (200). Without the fix this would concatenate
                // the full body to the partial prefix and corrupt every
                // offset past the first 128 KiB.
                swapForAutoTest({end: 200000});

                const FULL_SIZE = 300000;
                const fullBuffer = new ArrayBuffer(FULL_SIZE);
                installCustomFetchMock([
                    {status: 206, contentRange: `bytes 0-131071/${FULL_SIZE}`, body: () => fullBuffer.slice(0, 131072)},
                    {status: 200, body: () => fullBuffer},
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.fetched).to.equal(262144);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.buffer.byteLength).to.equal(200000);
            });

            it('should take the Content-Length of a 200 on a follow-up Range request as the file size', async () => {
                const full = new Uint8Array(getLongJpeg({withExif: false, fillerCount: 5})).buffer;
                const length = full.byteLength;
                installCustomFetchMock([
                    {status: 206, contentLength: 131072, body: () => full.slice(0, 131072)},
                    {status: 200, contentLength: length, body: () => full},
                    {status: 206, contentRange: `bytes 262144-${length - 1}/${length}`, contentLength: length - 262144, body: () => full.slice(262144)},
                ]);

                const error = await getRejection(ExifReader.load(URL, AUTO_OPTIONS));

                expect(error).to.be.an('error');
                expect(error.message).to.contain('could not locate metadata');
                expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-262143', `bytes=262144-${length - 1}`]);
                expect(warnings).to.deep.equal([]);
            });

            it('should fall back to a single full GET when the server returns 416', async () => {
                swapForAutoTest({end: 4000});

                const FULL_SIZE = 100000;
                const fullBuffer = new ArrayBuffer(FULL_SIZE);
                installCustomFetchMock([
                    {status: 416, body: () => new ArrayBuffer(0)},
                    {status: 200, contentLength: FULL_SIZE, body: () => fullBuffer, expectNoRange: true},
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls).to.have.lengthOf(2);
                expect(fetchCalls[0].range).to.match(/^bytes=0-/); // initial probe
                expect(fetchCalls[1].range).to.equal(undefined); // fallback: no Range
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
            });

            it('should read the whole body in the full GET after a 416', async () => {
                swapForAutoTest({end: 200000});

                const FULL_SIZE = 300000;
                installCustomFetchMock([
                    {status: 416, body: () => new ArrayBuffer(0)},
                    {status: 200, contentLength: FULL_SIZE, body: () => new ArrayBuffer(FULL_SIZE)},
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls[1].range).to.equal(undefined);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.fetched).to.equal(FULL_SIZE);
            });

            it('should double the next read when the Content-Range total is too long to be a number', async () => {
                swapForAutoTest();
                installCustomFetchMock([
                    {
                        status: 206,
                        contentRange: 'bytes 0-131071/' + '9'.repeat(400),
                        contentLength: 131072,
                        body: () => new ArrayBuffer(131072),
                    },
                    {status: 500, body: () => new ArrayBuffer(0)},
                ]);

                const error = await getRejection(ExifReader.load(URL, AUTO_OPTIONS));

                expect(error.message).to.equal('Could not fetch file: 500');
                expect(fetchCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-262143']);
            });

            it('should jump to EOF in one extra fetch when the parser finds no blocks in the initial prefix', async () => {
                // Simulates an ISO-BMFF file whose `meta` box sits past
                // the initial 128 KiB. The parser cannot produce blocks
                // until the meta box is in the buffer, so the loop should
                // jump straight to totalSize instead of doubling and
                // hitting the iteration cap.
                let parseCalls = 0;
                swapImageHeaderDynamic((dataView) => {
                    parseCalls++;
                    const len = dataView && typeof dataView.byteLength === 'number' ? dataView.byteLength : 0;
                    if (len < 250000) {
                        return {fileType: 'heic', blocks: []};
                    }
                    return {
                        fileType: 'heic',
                        blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}],
                        ranges: [{block: {kind: 'exif'}, start: 200000, end: 230000}],
                    };
                });
                swapTagsRead(Tags, {MyExifTag: 42});
                installFetchMock(300000);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(fetchCalls).to.have.lengthOf(2);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(false);
                expect(parseCalls).to.equal(2);
            });

            it('should warn and fall back when the loop does not converge in 4 iterations', async () => {
                // Each parse claims it needs 1000 more bytes than the
                // current buffer holds, so the loop never converges and
                // hits MAX_ITERATIONS.
                swapImageHeaderDynamic((dataView) => {
                    const len = dataView && typeof dataView.byteLength === 'number' ? dataView.byteLength : 0;
                    return {
                        blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}],
                        ranges: [{block: {kind: 'exif'}, start: 2, end: len + 1000}],
                    };
                });
                swapTagsRead(Tags, {MyExifTag: 42});
                installFetchMock(10 * 1024 * 1024);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(true);
                expect(tags.metadataRange).to.exist;
                expect(tags.metadataRange.requests).to.be.at.least(4);
                expect(tags.metadataRange.fetched).to.equal(10 * 1024 * 1024);
            });

            it('should read the whole body in the fallback when a Range-ignoring server sends no size', async () => {
                // The loop reads 128 KiB, 256 KiB, 512 KiB and 1 MiB, each 200
                // cut at its requested end, then the fallback reads to EOF.
                const BODY_SIZE = 3 * 1024 * 1024;
                swapImageHeaderDynamic((dataView) => {
                    const len = dataView && typeof dataView.byteLength === 'number' ? dataView.byteLength : 0;
                    return {
                        blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}],
                        ranges: [{block: {kind: 'exif'}, start: 2, end: len + 1000}],
                    };
                });
                swapTagsRead(Tags, {MyExifTag: 42});
                installCustomFetchMock(Array.from({length: 5}, () => ({
                    status: 200,
                    body: () => new ArrayBuffer(BODY_SIZE),
                })));

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(5);
                expect(tags.metadataRange.fetched).to.equal(BODY_SIZE);
            });

            it('should keep the bytes read when the fallback gets an empty 200 past them', async () => {
                swapImageHeaderDynamic((dataView) => {
                    const len = dataView && typeof dataView.byteLength === 'number' ? dataView.byteLength : 0;
                    return {
                        blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}],
                        ranges: [{block: {kind: 'exif'}, start: 2, end: len + 1000}],
                    };
                });
                swapTagsRead(Tags, {MyExifTag: 42});
                installCustomFetchMock([
                    ...[131072, 131072, 262144, 524288].map((length) => ({
                        status: 206,
                        contentLength: length,
                        body: () => new ArrayBuffer(length),
                    })),
                    {status: 200, body: () => new ArrayBuffer(0)},
                ]);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(warnings.some((w) => /did not converge/i.test(w))).to.equal(true);
                expect(fetchCalls.map(({range}) => range)).to.deep.equal([
                    'bytes=0-131071', 'bytes=131072-262143', 'bytes=262144-524287', 'bytes=524288-1048575', 'bytes=1048576-',
                ]);
                expect(tags.metadataRange.requests).to.equal(5);
                expect(tags.metadataRange.fetched).to.equal(1048576);
            });

            function installCustomFetchMock(stages) {
                let idx = 0;
                global.fetch = (url, options) => {
                    const range = options && options.headers && options.headers.range;
                    fetchCalls.push({url, range});
                    const stage = stages[idx++];
                    return Promise.resolve({
                        status: stage.status,
                        headers: makeHeaders(stage.contentRange, stage.contentLength),
                        body: stage.stream ? stage.stream.body : undefined,
                        arrayBuffer() {
                            return Promise.resolve(stage.body());
                        },
                    });
                };
            }

            function stubStreamBody(chunks) {
                const pending = chunks.slice();
                const state = {reads: 0, cancelled: false};
                const reader = {
                    read() {
                        state.reads++;
                        if (pending.length === 0) {
                            return Promise.resolve({done: true, value: undefined});
                        }
                        return Promise.resolve({done: false, value: pending.shift()});
                    },
                    cancel() {
                        state.cancelled = true;
                        return Promise.resolve();
                    },
                };
                return {state, body: {getReader: () => reader, cancel: () => reader.cancel()}};
            }
        });

        describe('URL via Node http', () => {
            const URL = 'https://example.com/image.jpg';
            let originalRequire;
            let originalFetch;
            let originalWindow;
            let getCalls;

            beforeEach(() => {
                originalRequire = global.__non_webpack_require__;
                originalFetch = global.fetch;
                originalWindow = global.window;
                global.window = {};
                delete global.fetch;
                getCalls = [];
            });

            afterEach(() => {
                global.window = originalWindow;
                global.fetch = originalFetch;
                global.__non_webpack_require__ = originalRequire;
            });

            function installHttpMock(fullBuffer, {
                ignoreRange = false, chunkSize, contentRangeTotal = 'known', pastEnd416 = false, endPast416 = false, refusesRange = false
            } = {}) {
                const full = Buffer.isBuffer(fullBuffer) ? fullBuffer : Buffer.alloc(fullBuffer);
                global.__non_webpack_require__ = function (moduleName) {
                    if (/^https?$/.test(moduleName)) {
                        return {
                            get(url, options, callback) {
                                const range = options && options.headers && options.headers.range;
                                const call = {url, range, destroyed: false};
                                getCalls.push(call);
                                const honorRange = Boolean(range) && !ignoreRange;
                                const m = honorRange && /^bytes=(\d+)-(\d*)$/.exec(range);
                                const start = m ? parseInt(m[1], 10) : 0;
                                const end = m && m[2] ? parseInt(m[2], 10) + 1 : full.length;
                                const slice = full.subarray(start, end);
                                const isPastEnd = (refusesRange && Boolean(range)) || (honorRange
                                    && ((pastEnd416 && start >= full.length) || (endPast416 && (end > full.length || start >= full.length))));
                                const listeners = {};
                                const response = {
                                    statusCode: isPastEnd ? 416 : (honorRange ? 206 : 200),
                                    statusMessage: isPastEnd ? 'Range Not Satisfiable' : 'OK',
                                    headers: {
                                        'content-range': honorRange && !isPastEnd ? partialContentRange(contentRangeTotal, start, end, full.length) : undefined,
                                        'content-length': String(slice.length),
                                    },
                                    on(eventName, cb) {
                                        listeners[eventName] = cb;
                                    },
                                    destroy() {
                                        call.destroyed = true;
                                    },
                                    resume: () => undefined,
                                };
                                setTimeout(() => {
                                    callback(response);
                                    emitBody(call, listeners, splitIntoChunks(slice, chunkSize || slice.length));
                                }, 0);
                                return {on: () => undefined};
                            }
                        };
                    }
                };
            }

            function emitBody(call, listeners, chunks) {
                setTimeout(() => {
                    if (call.destroyed) {
                        return;
                    }
                    if (chunks.length === 0) {
                        listeners.end();
                        return;
                    }
                    listeners.data(chunks.shift());
                    emitBody(call, listeners, chunks);
                }, 0);
            }

            function splitIntoChunks(buffer, chunkSize) {
                const chunks = [];
                for (let offset = 0; offset < buffer.length; offset += chunkSize) {
                    chunks.push(buffer.subarray(offset, offset + chunkSize));
                }
                return chunks;
            }

            it('should converge in 2 fetches via Node http with Range header', async () => {
                swapForAutoTest({end: 200000});
                installHttpMock(300000);

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(getCalls).to.have.lengthOf(2);
                expect(getCalls[0].range).to.equal('bytes=0-131071');
                expect(getCalls[1].range).to.match(/^bytes=131072-/);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(Buffer.isBuffer(tags.metadataRange.buffer)).to.equal(true);
            });

            [
                {name: 'no Content-Range', contentRangeTotal: 'absent'},
                {name: 'a Content-Range with an unknown total', contentRangeTotal: 'unknown'},
            ].forEach(({name, contentRangeTotal}) => {
                it(`should read the Exif and XMP of a WebP in 2 requests via Node http when each 206 carries a Content-Length and ${name}`, async () => {
                    const fullBuffer = getArrayBuffer(getWebpWithImageData(WEBP_IMAGE_DATA_LENGTH));
                    const domParser = new XmldomParser();
                    const fullTags = ExifReader.load(fullBuffer, {expanded: true, includeOffsets: true, domParser});
                    installHttpMock(Buffer.from(fullBuffer), {contentRangeTotal});

                    const tags = await ExifReader.load(URL, {...AUTO_OPTIONS, domParser});

                    expect(tags.exif).to.deep.equal(fullTags.exif);
                    expect(tags.xmp).to.deep.equal(fullTags.xmp);
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.end).to.equal(fullBuffer.byteLength);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(getCalls).to.have.lengthOf(2);
                });
            });

            describe('a PNG with a large IDAT chunk', () => {
                let warnSpy;

                beforeEach(() => {
                    warnSpy = getConsoleWarnSpy();
                });

                afterEach(() => {
                    warnSpy.reset();
                });

                it('should read a PNG with its text before the image data in 2 requests via Node http', async () => {
                    const fullBuffer = getArrayBuffer(getPngWithLargeIdat());
                    installHttpMock(Buffer.from(fullBuffer));

                    const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                    expectSameResultAsFullParse(tags, fullBuffer);
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.end).to.equal(PNG_TEXT_FIRST_METADATA_END);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(getCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', `bytes=131072-${fullBuffer.byteLength - 1}`]);
                    expect(warnSpy.hasWarned).to.equal(false);
                });
            });

            [
                {name: 'a 416', options: {contentRangeTotal: 'absent', pastEnd416: true}},
                {name: 'an empty 206', options: {contentRangeTotal: 'absent'}},
            ].forEach(({name, options}) => {
                describe(`${name} past the end of a short file`, () => {
                    let warnSpy;

                    beforeEach(() => {
                        warnSpy = getConsoleWarnSpy();
                    });

                    afterEach(() => {
                        warnSpy.reset();
                    });

                    it('should be taken as its end once a read to the end confirms it, when the 206 has no Content-Range', async () => {
                        installHttpMock(getCutJpeg({withExif: true}), options);

                        const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                        expect(tags.exif.Make.description).to.equal('ACME');
                        expect(tags.metadataRange.complete).to.equal(false);
                        expect(tags.metadataRange.fetched).to.equal(CUT_JPEG_LENGTH);
                        expect(tags.metadataRange.requests).to.equal(3);
                        expect(getCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=5000-9999', 'bytes=5000-']);
                        expect(warnSpy.hasWarned).to.equal(false);
                    });

                    it('should reject a file without metadata after a read to the end, without a warning', async () => {
                        installHttpMock(getCutJpeg({withExif: false}), options);

                        const error = await getRejection(ExifReader.load(URL, AUTO_OPTIONS));

                        expect(error).to.be.an('error');
                        expect(error.message).to.contain('could not locate metadata');
                        expect(getCalls).to.have.lengthOf(3);
                        expect(warnSpy.hasWarned).to.equal(false);
                    });
                });
            });

            it('should read on with a read to the end when a server answers 416 to a range whose end is past the file', async () => {
                const warnSpy = getConsoleWarnSpy();
                const full = getLongJpeg({withExif: true});
                installHttpMock(full, {contentRangeTotal: 'absent', endPast416: true});

                let tags;
                try {
                    tags = await ExifReader.load(URL, AUTO_OPTIONS);
                } finally {
                    warnSpy.reset();
                }

                expect(tags.exif.Make.description).to.equal('ACME');
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.fetched).to.equal(full.length);
                expect(tags.metadataRange.requests).to.equal(3);
                expect(getCalls.map(({range}) => range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-262143', 'bytes=131072-']);
                expect(warnSpy.hasWarned).to.equal(false);
            });

            it('should stop reading and destroy the response when the server sends more than the requested range', async () => {
                swapForAutoTest({end: 4000});
                installHttpMock(1024 * 1024, {ignoreRange: true, chunkSize: 64 * 1024});

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(getCalls).to.have.lengthOf(1);
                expect(getCalls[0].destroyed).to.equal(true);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(1);
                expect(tags.metadataRange.fetched).to.equal(131072);
            });

            it('should read the whole body in the GET without a Range after a 416', async () => {
                swapForAutoTest({end: 200000});
                installHttpMock(300000, {refusesRange: true, chunkSize: 64 * 1024});

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(getCalls).to.have.lengthOf(2);
                expect(getCalls[0].range).to.equal('bytes=0-131071');
                expect(getCalls[1].range).to.equal(undefined);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.fetched).to.equal(300000);
            });

            it('should converge in 2 requests when a Range-ignoring server returns 200 and the metadata extends past the initial 128 KiB', async () => {
                swapForAutoTest({end: 200000});
                installHttpMock(300000, {ignoreRange: true});

                const tags = await ExifReader.load(URL, AUTO_OPTIONS);

                expect(getCalls).to.have.lengthOf(2);
                expect(getCalls[1].range).to.equal('bytes=131072-262143');
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.fetched).to.equal(262144);
            });
        });

        describe('local file path (Node fs)', () => {
            const FILENAME = '/path/to/image.heic';
            const FILE_DESCRIPTOR = 42;
            const FULL_SIZE = 300000;
            let fsCalls;
            let fileBytes;
            let originalRequire;

            beforeEach(() => {
                fsCalls = {open: 0, stat: 0, read: [], close: 0};
                fileBytes = undefined;
                originalRequire = global.__non_webpack_require__;
                global.__non_webpack_require__ = function (moduleName) {
                    if (moduleName === 'fs') {
                        return {
                            open(_filename, callback) {
                                fsCalls.open++;
                                callback(undefined, FILE_DESCRIPTOR);
                            },
                            stat(_filename, callback) {
                                fsCalls.stat++;
                                callback(undefined, {size: fileBytes ? fileBytes.length : FULL_SIZE});
                            },
                            read(fd, {buffer, length, position}, callback) {
                                fsCalls.read.push({fd, length, position});
                                if (fileBytes) {
                                    fileBytes.copy(buffer, 0, position, position + length);
                                } else {
                                    buffer.fill(0x42);
                                }
                                callback(undefined, length);
                            },
                            close(_fd, callback) {
                                fsCalls.close++;
                                callback(undefined);
                            }
                        };
                    }
                };
            });

            afterEach(() => {
                global.__non_webpack_require__ = originalRequire;
            });

            it('should converge in 2 reads when metadata is past the initial 128 KiB', async () => {
                swapForAutoTest({end: 200000});

                const tags = await ExifReader.load(FILENAME, AUTO_OPTIONS);

                expect(fsCalls.read).to.have.lengthOf(2);
                expect(fsCalls.read[0].position).to.equal(0);
                expect(fsCalls.read[0].length).to.equal(131072);
                expect(fsCalls.read[1].position).to.equal(131072);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(Buffer.isBuffer(tags.metadataRange.buffer)).to.equal(true);
                expect(fsCalls.close).to.equal(2);
            });

            it('should stat once on the first read and skip stat on subsequent reads', async () => {
                swapForAutoTest({end: 200000});

                await ExifReader.load(FILENAME, AUTO_OPTIONS);

                expect(fsCalls.stat).to.equal(1);
            });

            describe('a PNG with a large IDAT chunk', () => {
                let warnSpy;

                beforeEach(() => {
                    warnSpy = getConsoleWarnSpy();
                });

                afterEach(() => {
                    warnSpy.reset();
                });

                it('should read a PNG with its text before the image data in 2 reads', async () => {
                    fileBytes = getArrayBuffer(getPngWithLargeIdat());

                    const tags = await ExifReader.load(FILENAME, AUTO_OPTIONS);

                    expectSameResultAsFullParse(tags, fileBytes);
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.end).to.equal(PNG_TEXT_FIRST_METADATA_END);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(fsCalls.read.map(({position, length}) => ({position, length}))).to.deep.equal([
                        {position: 0, length: 131072},
                        {position: 131072, length: fileBytes.length - 131072}
                    ]);
                    expect(warnSpy.hasWarned).to.equal(false);
                });
            });
        });

        describe('browser File object', () => {
            const FULL_SIZE = 300000;
            let originalWindow, originalFile, originalFileReader;
            let fileSlices;

            beforeEach(() => {
                originalWindow = global.window;
                originalFile = global.File;
                originalFileReader = global.FileReader;
                global.window = {};
                global.File = function MockFile() {
                    // Stub constructor for the mocked File global.
                };
                fileSlices = [];
                global.FileReader = function () {
                    this.readAsArrayBuffer = (input) => {
                        setTimeout(() => {
                            const size = input && typeof input.size === 'number' ? input.size : FULL_SIZE;
                            this.onload({target: {result: new ArrayBuffer(size)}});
                        }, 0);
                    };
                };
            });

            afterEach(() => {
                global.window = originalWindow;
                global.File = originalFile;
                global.FileReader = originalFileReader;
            });

            it('should converge in 2 reads when metadata extends past the initial 128 KiB', async () => {
                swapForAutoTest({end: 200000});

                const file = new global.File();
                file.size = FULL_SIZE;
                file.slice = (start, end) => {
                    fileSlices.push({start, end});
                    return {size: end - start};
                };

                const tags = await ExifReader.load(file, AUTO_OPTIONS);

                expect(fileSlices.length).to.be.at.least(2);
                expect(fileSlices[0]).to.deep.equal({start: 0, end: 131072});
                expect(fileSlices[1].start).to.equal(131072);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.complete).to.equal(true);
                expect(tags.metadataRange.buffer).to.be.instanceOf(ArrayBuffer);
            });

            describe('a PNG with a large IDAT chunk', () => {
                let warnSpy;

                beforeEach(() => {
                    warnSpy = getConsoleWarnSpy();
                });

                afterEach(() => {
                    warnSpy.reset();
                });

                it('should read a PNG with its text before the image data in 2 reads', async () => {
                    const fullBytes = new Uint8Array(getArrayBuffer(getPngWithLargeIdat()));
                    const file = new global.File();
                    file.size = fullBytes.length;
                    file.slice = (start, end) => {
                        fileSlices.push({start, end});
                        return {size: end - start, arrayBuffer: () => Promise.resolve(fullBytes.slice(start, end).buffer)};
                    };

                    const tags = await ExifReader.load(file, AUTO_OPTIONS);

                    expectSameResultAsFullParse(tags, fullBytes.buffer);
                    expect(tags.metadataRange.complete).to.equal(true);
                    expect(tags.metadataRange.end).to.equal(PNG_TEXT_FIRST_METADATA_END);
                    expect(tags.metadataRange.requests).to.equal(2);
                    expect(fileSlices).to.deep.equal([{start: 0, end: 131072}, {start: 131072, end: fullBytes.length}]);
                    expect(warnSpy.hasWarned).to.equal(false);
                });
            });
        });
    });

    describe('loading a real File object', () => {
        const FIXTURE_PATH = fileURLToPath(new URL('../fixtures/images/test.jpg', import.meta.url));
        const AUTO_FILE_OPTIONS = {length: 'auto', expanded: true, includeOffsets: true};

        let bytes;
        let file;
        let warnSpy;

        beforeEach(() => {
            warnSpy = getConsoleWarnSpy();
            bytes = fs.readFileSync(FIXTURE_PATH);
            file = new File([bytes], 'test.jpg');
        });

        afterEach(() => {
            warnSpy.reset();
        });

        it('should return the same tags as for the bytes of the file', async () => {
            const tags = await ExifReader.load(file);

            expect(tags).to.deep.equal(ExifReader.load(bytes));
        });

        it('should return the same expanded tags as for the bytes of the file with adaptive loading', async () => {
            const fileTags = await ExifReader.load(file, AUTO_FILE_OPTIONS);
            const byteTags = await ExifReader.load(bytes, AUTO_FILE_OPTIONS);

            const {metadataRange: fileRange, ...fileGroups} = fileTags;
            const {metadataRange: byteRange, ...byteGroups} = byteTags;
            expect(Object.keys(fileGroups)).to.include('exif');
            expect(fileGroups).to.deep.equal(byteGroups);
            expect(pickReadResult(fileRange)).to.deep.equal(pickReadResult(byteRange));
        });

        function pickReadResult({start, end, complete, blocks}) {
            return {start, end, complete, blocks};
        }
    });

    describe('narrow caller-supplied DataView windows', () => {
        const OUTSIDE_BYTE = 0x5a;
        const PADDING_LENGTH = 512;
        const THUMBNAIL = '\xff\xd8\xff\xdbTHUMBNAIL\xff\xd9';
        const MPF_IMAGE = '\xff\xd8\xff\xdbSUBIMAGE\xff\xd9';

        it('should not return bytes from outside the window as a thumbnail', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);

            const tags = ExifReader.loadView(getWindowedDataView(image));

            expect(getBytes(tags.Thumbnail.image)).to.not.include(OUTSIDE_BYTE);
            expect(getBytes(tags.Thumbnail.image)).to.deep.equal(getBytes(getArrayBuffer(THUMBNAIL)));
        });

        it('should still return the thumbnail of a full-buffer view', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);

            const tags = ExifReader.loadView(getDataView(image));

            expect(getBytes(tags.Thumbnail.image)).to.deep.equal(getBytes(getArrayBuffer(THUMBNAIL)));
        });

        it('should return the same tags for a windowed view as for a full-buffer view', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);

            const windowedTags = ExifReader.loadView(getWindowedDataView(image));
            const fullTags = ExifReader.loadView(getDataView(image));

            expect(getBytes(windowedTags.Thumbnail.image)).to.deep.equal(getBytes(fullTags.Thumbnail.image));
            expect(windowedTags.Thumbnail.base64).to.equal(fullTags.Thumbnail.base64);
        });

        it('should not return bytes from after a window that starts at offset zero', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL, THUMBNAIL.length + PADDING_LENGTH);

            const tags = ExifReader.loadView(getTrailingPaddedDataView(image));

            expect(getBytes(tags.Thumbnail.image)).to.not.include(OUTSIDE_BYTE);
        });

        it('should not return bytes from outside the window as an MPF image', () => {
            const image = getMpfJpeg(MPF_IMAGE);

            const tags = ExifReader.loadView(getWindowedDataView(image));

            expect(getBytes(tags.Images[1].image)).to.not.include(OUTSIDE_BYTE);
            expect(getBytes(tags.Images[1].image)).to.deep.equal(getBytes(getArrayBuffer(MPF_IMAGE)));
        });

        it('should hand the parser a view that covers its whole buffer when given a window', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);
            const dataView = getWindowedDataView(image);

            const parsedDataView = getDataViewReachingParser(dataView);

            expect(parsedDataView).to.not.equal(dataView);
            expect(parsedDataView.byteOffset).to.equal(0);
            expect(parsedDataView.buffer.byteLength).to.equal(image.length);
        });

        it('should not copy a full-buffer view before parsing it', () => {
            const dataView = getDataView(getExifJpegWithThumbnail(THUMBNAIL));

            expect(getDataViewReachingParser(dataView)).to.equal(dataView);
        });

        it('should hand the parser a self-contained view when load is given a Uint8Array window', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);
            const bytes = getUint8ArrayWindow(image);
            expect(bytes.byteOffset).to.be.above(0);

            const parsedDataView = getDataViewReachingParser(bytes, ExifReader.load);

            expect(parsedDataView.byteOffset).to.equal(0);
            expect(parsedDataView.buffer.byteLength).to.equal(image.length);
        });

        it('should hand the parser a self-contained view when load is given a Node Buffer window', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);
            const buffer = getBufferWindow(image);
            expect(Buffer.isBuffer(buffer)).to.equal(true);
            expect(buffer.byteOffset).to.be.above(0);

            const parsedDataView = getDataViewReachingParser(buffer, ExifReader.load);

            expect(parsedDataView.byteOffset).to.equal(0);
            expect(parsedDataView.buffer.byteLength).to.equal(image.length);
        });

        it('should not return bytes from outside a Uint8Array window passed to load', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);

            const tags = ExifReader.load(getUint8ArrayWindow(image));

            expect(getBytes(tags.Thumbnail.image)).to.not.include(OUTSIDE_BYTE);
            expect(tags).to.deep.equal(ExifReader.load(getArrayBuffer(image)));
        });

        it('should not return bytes from outside a Node Buffer window passed to load', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);

            const tags = ExifReader.load(getBufferWindow(image));

            expect(getBytes(tags.Thumbnail.image)).to.not.include(OUTSIDE_BYTE);
            expect(tags).to.deep.equal(ExifReader.load(getArrayBuffer(image)));
        });

        it('should not return bytes from outside the window of a DataView from another realm', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);
            const dataView = getForeignRealmDataView(image);
            expect(dataView).to.not.be.an.instanceOf(DataView);

            const tags = ExifReader.loadView(dataView);

            expect(getBytes(tags.Thumbnail.image)).to.not.include(OUTSIDE_BYTE);
            expect(getBytes(tags.Thumbnail.image)).to.deep.equal(getBytes(getArrayBuffer(THUMBNAIL)));
        });

        it('should not accept a windowed typed array as a DataView', () => {
            const image = getExifJpegWithThumbnail(THUMBNAIL);
            const buffer = getPaddedBuffer(PADDING_LENGTH + image.length + PADDING_LENGTH, image, PADDING_LENGTH);

            expect(() => ExifReader.loadView(new Uint8Array(buffer, PADDING_LENGTH, image.length))).to.throw(TypeError);
        });

        function getWindowedDataView(image) {
            const buffer = getPaddedBuffer(PADDING_LENGTH + image.length + PADDING_LENGTH, image, PADDING_LENGTH);
            return new DataView(buffer, PADDING_LENGTH, image.length);
        }

        function getUint8ArrayWindow(image) {
            const buffer = getPaddedBuffer(PADDING_LENGTH + image.length + PADDING_LENGTH, image, PADDING_LENGTH);
            return new Uint8Array(buffer, PADDING_LENGTH, image.length);
        }

        function getBufferWindow(image) {
            const buffer = getPaddedBuffer(PADDING_LENGTH + image.length + PADDING_LENGTH, image, PADDING_LENGTH);
            return Buffer.from(buffer, PADDING_LENGTH, image.length);
        }

        function getTrailingPaddedDataView(image) {
            const buffer = getPaddedBuffer(image.length + PADDING_LENGTH, image, 0);
            return new DataView(buffer, 0, image.length);
        }

        // A DataView built in another realm, an iframe or a vm context, is not
        // an instance of the global DataView, and neither is its buffer.
        function getForeignRealmDataView(image) {
            const context = vm.createContext({
                imageBytes: getCharacterArray(image),
                padding: PADDING_LENGTH,
                outsideByte: OUTSIDE_BYTE
            });
            return vm.runInContext(`
                const buffer = new ArrayBuffer(padding + imageBytes.length + padding);
                const bytes = new Uint8Array(buffer);
                bytes.fill(outsideByte);
                bytes.set(imageBytes, padding);
                new DataView(buffer, padding, imageBytes.length);
            `, context);
        }

        function getPaddedBuffer(bufferLength, image, imageOffset) {
            const buffer = new ArrayBuffer(bufferLength);
            const bytes = new Uint8Array(buffer);
            bytes.fill(OUTSIDE_BYTE);
            for (let i = 0; i < image.length; i++) {
                bytes[imageOffset + i] = image.charCodeAt(i);
            }
            return buffer;
        }

        // The tags cannot show whether the view was copied, since every raw-byte
        // tag is built with ArrayBuffer.prototype.slice, which always allocates.
        function getDataViewReachingParser(data, load = ExifReader.loadView) {
            let parsedDataView;
            swapImageHeaderDynamic((view) => {
                parsedDataView = view;
                return {blocks: [{kind: 'file', dataOffset: OFFSET_TEST_VALUE}]};
            });
            swapTagsRead(FileTags, {MyTag: 42});

            expect(load(data)).to.deep.equal({MyTag: 42});

            return parsedDataView;
        }

        function getBytes(buffer) {
            return Array.from(new Uint8Array(buffer));
        }
    });

    describe('one decoded-value budget per loadView', () => {
        it('should bound the values decoded from Exif, a Pentax maker note and MPF together by 4 times the input', () => {
            const image = getJpegWithLargeExifPentaxAndMpfValues();

            const tags = ExifReader.loadView(getDataView(image), {expanded: true, includeUnknown: true});

            expect(tags.makerNotes).to.be.an('object');
            expect(tags.mpf).to.be.an('object');
            expect(getDecodedValueLength(tags, ['exif', 'makerNotes', 'mpf'])).to.be.at.most(4 * image.length);
        });

        it('should count the values decoded before a failing Exif read against the MPF values', () => {
            const image = getJpegWithLargeExifAndMpfValues();
            const realRead = Tags.read;
            swap(Tags, {
                read(...args) {
                    realRead(...args);
                    throw new Error('Exif read failed after decoding its values.');
                }
            });

            const tags = ExifReader.loadView(getDataView(image), {expanded: true, includeUnknown: true});

            expect(Object.keys(tags.exif || {})).to.have.lengthOf(0);
            expect(tags.mpf).to.be.an('object');
            for (let i = 0; i < LARGE_VALUE_TAG_COUNT; i++) {
                expect(tags.mpf[`undefined-${0x7200 + i}`].value).to.deep.equal([]);
            }
        });

        it('should bound the values decoded from the Exif of a compressed PNG text chunk by 4 times the input plus 1 MiB', async () => {
            const png = getPngWithCompressedLargeValueExif();

            const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true, includeUnknown: true});

            expect(tags.exif).to.be.an('object');
            expect(getDecodedValueLength(tags, ['exif'])).to.equal(4 * png.length + MAX_DECOMPRESSED_VALUE_ALLOWANCE);
        });

        it('should bound the values decoded from the Exif of a JPEG XL brob box by 4 times the input plus 1 MiB', async () => {
            const jxl = getJxlWithBrobExif();
            const decompressedExif = Uint8Array.from(
                getByteStringFromNumber(0, 4) + getLargeValueTiff(DECOMPRESSED_EXIF_SIZE),
                (character) => character.charCodeAt(0)
            ).buffer;

            const tags = await ExifReader.loadView(getDataView(jxl), {
                async: true,
                expanded: true,
                includeUnknown: true,
                decompress: {brotli: () => Promise.resolve(decompressedExif)}
            });

            expect(tags.exif).to.be.an('object');
            expect(getDecodedValueLength(tags, ['exif'])).to.equal(4 * jxl.length + MAX_DECOMPRESSED_VALUE_ALLOWANCE);
        });

        it('should share the 1 MiB decompressed value allowance between the Exif of several compressed PNG text chunks', async () => {
            const png = getPngWithCompressedExifChunks(3, getLargeValueTiff(128 * 1024 - 6));
            const realRead = Tags.read;
            const decodedLengths = [];
            swap(Tags, {
                read(...args) {
                    const result = realRead(...args);
                    decodedLengths.push(getDecodedValueLength({exif: result.tags}, ['exif']));
                    return result;
                }
            });

            await ExifReader.loadView(getDataView(png), {async: true, expanded: true, includeUnknown: true});

            expect(decodedLengths).to.have.lengthOf(3);
            const decodedLength = decodedLengths.reduce((total, length) => total + length, 0);
            expect(decodedLength).to.be.above(4 * png.length + MAX_DECOMPRESSED_VALUE_ALLOWANCE / 2);
            expect(decodedLength).to.be.at.most(4 * png.length + MAX_DECOMPRESSED_VALUE_ALLOWANCE);
        });

        it('should decode in full the Exif of a compressed PNG text chunk that needs more than 4 times the small input', async () => {
            const png = getPngWithCompressedExifChunks(1, getApplicationNotesThenExposureTimeTiff());
            expect(4 * png.length).to.be.below(APPLICATION_NOTES_LENGTH);

            const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

            expect(tags.exif.ApplicationNotes.value).to.have.lengthOf(APPLICATION_NOTES_LENGTH);
            expect(tags.exif.ExposureTime.value).to.deep.equal([1, 250]);
        });

        it('should decode in full the Exif of a JPEG XL brob box that needs more than 4 times the small input', async () => {
            const jxl = getJxlWithBrobExif();
            expect(4 * jxl.length).to.be.below(APPLICATION_NOTES_LENGTH);
            const decompressedExif = Uint8Array.from(
                getByteStringFromNumber(0, 4) + getApplicationNotesThenExposureTimeTiff(),
                (character) => character.charCodeAt(0)
            ).buffer;

            const tags = await ExifReader.loadView(getDataView(jxl), {
                async: true,
                expanded: true,
                decompress: {brotli: () => Promise.resolve(decompressedExif)}
            });

            expect(tags.exif.ApplicationNotes.value).to.have.lengthOf(APPLICATION_NOTES_LENGTH);
            expect(tags.exif.ExposureTime.value).to.deep.equal([1, 250]);
        });

        it('should bound the IFD entries read from the Exif of compressed PNG text chunks by the input size', async () => {
            let calls = 0;
            const countedTag = {name: 'CountedTag', description: (value) => {
                calls++;
                return value;
            }};
            const read = Tags.read;
            swap(Tags, {
                read: (...args) => read(...args.slice(0, 6), Object.assign({}, args[6], {'0th': {0x4711: countedTag}}))
            });
            const chunkCount = 4;
            const entryCount = 8000;
            const png = getPngWithCompressedExifChunks(chunkCount, getInSlotEntriesTiff(entryCount));
            const maxEntries = 4 * Math.floor(png.length / 12);
            expect(chunkCount * entryCount).to.be.above(maxEntries);

            await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

            expect(calls).to.be.above(0);
            expect(calls).to.be.at.most(maxEntries);
        });

        it('should bound the IPTC datasets read from a compressed PNG text chunk by the input size and the decompressed allowance', async () => {
            const datasetCount = 20000;
            const png = getPngWithCompressedEmptyKeywords(datasetCount);
            // 1024 dataset units, one more per 48 bytes of the file, plus at
            // most 8192 for decompressed IPTC.
            const maxDatasets = 1024 + Math.floor(png.length / 48) + 8192;
            expect(datasetCount).to.be.above(maxDatasets);

            const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

            expect(tags.iptc.Keywords).to.have.lengthOf(maxDatasets);
        });

        it('should bound the IPTC datasets read from an APP13 segment by the input size', () => {
            const datasetCount = 2000;
            const jpeg = getJpegWithEmptyKeywords(datasetCount);
            // 1024 dataset units and one more per 48 bytes of the file.
            const maxDatasets = 1024 + Math.floor(jpeg.length / 48);
            expect(datasetCount).to.be.above(maxDatasets);

            const tags = ExifReader.loadView(getDataView(jpeg), {expanded: true});

            expect(tags.iptc.Keywords).to.have.lengthOf(maxDatasets);
        });

        function getDecodedValueLength(tags, groupKeys) {
            let length = 0;
            for (const groupKey of groupKeys) {
                for (const tag of Object.values(tags[groupKey] || {})) {
                    if (tag && Array.isArray(tag.value)) {
                        length += tag.value.length;
                    }
                }
            }
            return length;
        }
    });

    describe('raw profiles in PNG text chunks', () => {
        it('should read the Exif of a tEXt raw profile without returning it as a text tag or its thumbnail IFD', () => {
            const png = getPngWithChunks(getPngChunk('tEXt', 'Raw profile type exif\x00' + getExifRawProfileWithThumbnailIfd()));

            const tags = ExifReader.loadView(getDataView(png));

            expect(tags.Model.description).to.equal('abc');
            expect(tags).to.not.have.property('Raw profile type exif');
            expect(tags).to.not.have.property('Thumbnail');
        });

        it('should read the Exif of a tEXt raw profile when loading asynchronously', async () => {
            const png = getPngWithChunks(getPngChunk('tEXt', 'Raw profile type exif\x00' + getExifRawProfileWithThumbnailIfd()));

            const tags = await ExifReader.loadView(getDataView(png), {async: true});

            expect(tags.Model.description).to.equal('abc');
            expect(tags).to.not.have.property('Raw profile type exif');
            expect(tags).to.not.have.property('Thumbnail');
        });

        it('should read the Exif of a tEXt raw profile into the exif group without its thumbnail IFD when expanded', async () => {
            const png = getPngWithChunks(getPngChunk('tEXt', 'Raw profile type exif\x00' + getExifRawProfileWithThumbnailIfd()));

            const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

            expect(tags.exif.Model.description).to.equal('abc');
            expect(tags.exif).to.not.have.property('Thumbnail');
            expect(tags.png).to.not.have.property('Raw profile type exif');
            expect(tags).to.not.have.property('Thumbnail');
        });

        it('should not return the thumbnail IFD of a zTXt raw profile in the exif group when expanded', async () => {
            const COMPRESSION_METHOD_DEFLATE = '\x00';
            const compressedProfile = deflateSync(Buffer.from(getExifRawProfileWithThumbnailIfd(), 'latin1')).toString('latin1');
            const png = getPngWithChunks(getPngChunk('zTXt', 'Raw profile type exif\x00' + COMPRESSION_METHOD_DEFLATE + compressedProfile));

            const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

            expect(tags.exif.Model.description).to.equal('abc');
            expect(tags.exif).to.not.have.property('Thumbnail');
        });

        it('should drop a malformed tEXt raw profile without throwing', async () => {
            const png = getPngWithChunks(
                getPngChunk('tEXt', 'Raw profile type exif\x00\nexif\nzz'),
                getPngChunk('tEXt', 'Other\x00other')
            );

            const tags = ExifReader.loadView(getDataView(png));
            const asyncTags = await ExifReader.loadView(getDataView(png), {async: true});

            for (const readTags of [tags, asyncTags]) {
                expect(readTags).to.not.have.property('Raw profile type exif');
                expect(readTags.Other.value).to.equal('other');
            }
        });

        it('should read the IPTC of a tEXt raw profile without returning it as a text tag', () => {
            const png = getPngWithChunks(getPngChunk('tEXt', 'Raw profile type iptc\x00' + getIptcRawProfileWithHeadline()));

            const tags = ExifReader.loadView(getDataView(png));
            const expandedTags = ExifReader.loadView(getDataView(png), {expanded: true});

            expect(tags.Headline.description).to.equal('abc');
            expect(tags).to.not.have.property('Raw profile type iptc');
            expect(expandedTags.iptc.Headline.description).to.equal('abc');
            expect(expandedTags.png).to.not.have.property('Raw profile type iptc');
        });

        describe('thumbnails', () => {
            const RAW_PROFILE_THUMBNAIL = '\xff\xd8raw-profile-thumbnail\xff\xd9';
            const EXIF_CHUNK_THUMBNAIL = '\xff\xd8exif-chunk-thumbnail\xff\xd9';

            it('should return the JPEG thumbnail of a tEXt raw profile', () => {
                const png = getPngWithChunks(getRawProfileTextChunk(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL)));

                const tags = ExifReader.loadView(getDataView(png));

                expect(tags.Thumbnail.type).to.equal('image/jpeg');
                expect(Buffer.from(tags.Thumbnail.image).toString('latin1')).to.equal(RAW_PROFILE_THUMBNAIL);
                expect(tags.Thumbnail.base64).to.equal(Buffer.from(RAW_PROFILE_THUMBNAIL, 'latin1').toString('base64'));
                expect(tags.ImageWidth.value).to.equal(1);
            });

            it('should return the JPEG thumbnail of a tEXt raw profile top level and not in the exif group when expanded', () => {
                const png = getPngWithChunks(getRawProfileTextChunk(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL)));

                const tags = ExifReader.loadView(getDataView(png), {expanded: true});

                expect(Buffer.from(tags.Thumbnail.image).toString('latin1')).to.equal(RAW_PROFILE_THUMBNAIL);
                expect(tags.exif.ImageWidth.value).to.equal(1);
                expect(tags.exif).to.not.have.property('Thumbnail');
            });

            it('should return the JPEG thumbnail of a PNG eXIf chunk', () => {
                const png = getPngWithChunks(getPngChunk('eXIf', getTiffWithThumbnail(EXIF_CHUNK_THUMBNAIL)));

                const tags = ExifReader.loadView(getDataView(png));

                expect(tags.Thumbnail.type).to.equal('image/jpeg');
                expect(Buffer.from(tags.Thumbnail.image).toString('latin1')).to.equal(EXIF_CHUNK_THUMBNAIL);
            });

            it('should return the thumbnail of a PNG eXIf chunk over the one of a raw profile', () => {
                const png = getPngWithChunks(
                    getRawProfileTextChunk(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL)),
                    getPngChunk('eXIf', getTiffWithThumbnail(EXIF_CHUNK_THUMBNAIL))
                );

                const tags = ExifReader.loadView(getDataView(png));

                expect(Buffer.from(tags.Thumbnail.image).toString('latin1')).to.equal(EXIF_CHUNK_THUMBNAIL);
            });

            it('should return the JPEG thumbnail of a zTXt raw profile when loading asynchronously', async () => {
                const COMPRESSION_METHOD_DEFLATE = '\x00';
                const rawProfile = getRawProfile(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL));
                const compressedProfile = deflateSync(Buffer.from(rawProfile, 'latin1')).toString('latin1');
                const png = getPngWithChunks(getPngChunk('zTXt', 'Raw profile type exif\x00' + COMPRESSION_METHOD_DEFLATE + compressedProfile));

                const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

                expect(tags.Thumbnail.type).to.equal('image/jpeg');
                expect(Buffer.from(tags.Thumbnail.image).toString('latin1')).to.equal(RAW_PROFILE_THUMBNAIL);
                expect(tags.exif).to.not.have.property('Thumbnail');
            });

            it('should return no thumbnail of a zTXt raw profile above twice the file size plus 64 KiB', async () => {
                const COMPRESSION_METHOD_DEFLATE = '\x00';
                const thumbnail = '\xff\xd8' + '\x00'.repeat(256 * 1024) + '\xff\xd9';
                const rawProfile = getRawProfile(getTiffWithThumbnail(thumbnail));
                const compressedProfile = deflateSync(Buffer.from(rawProfile, 'latin1')).toString('latin1');
                const png = getPngWithChunks(getPngChunk('zTXt', 'Raw profile type exif\x00' + COMPRESSION_METHOD_DEFLATE + compressedProfile));

                const tags = await ExifReader.loadView(getDataView(png), {async: true});

                expect(2 * png.length + 64 * 1024).to.be.below(thumbnail.length);
                expect(tags.ImageWidth.value).to.equal(1);
                expect(tags).to.not.have.property('Thumbnail');
            });

            it('should copy out the thumbnails of zTXt raw profiles up to twice the file size plus 64 KiB in total', async () => {
                const COMPRESSION_METHOD_DEFLATE = '\x00';
                const thumbnail = '\xff\xd8' + '\x00'.repeat(40 * 1024) + '\xff\xd9';
                const rawProfile = getRawProfile(getTiffWithThumbnail(thumbnail));
                const compressedProfile = deflateSync(Buffer.from(rawProfile, 'latin1')).toString('latin1');
                const zTxtChunk = getPngChunk('zTXt', 'Raw profile type exif\x00' + COMPRESSION_METHOD_DEFLATE + compressedProfile);
                const png = getPngWithChunks(zTxtChunk, zTxtChunk);
                const copiedImageLengths = swapThumbnailGetRecordingImageLengths();

                const tags = await ExifReader.loadView(getDataView(png), {async: true});

                expect(2 * png.length + 64 * 1024).to.be.within(thumbnail.length, 2 * thumbnail.length - 1);
                expect(copiedImageLengths).to.deep.equal([thumbnail.length]);
                expect(tags.Thumbnail.image.byteLength).to.equal(thumbnail.length);
            });

            it('should not count a raw profile thumbnail without an image towards the thumbnail size bound', () => {
                const getPng = (declaredLength) => getPngWithChunks(
                    getRawProfileTextChunk(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL, declaredLength)),
                    getRawProfileTextChunk(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL))
                );
                const bound = 2 * getPng(0).length + 64 * 1024;
                const png = getPng(bound - RAW_PROFILE_THUMBNAIL.length + 1);

                const tags = ExifReader.loadView(getDataView(png));

                expect(Buffer.from(tags.Thumbnail.image).toString('latin1')).to.equal(RAW_PROFILE_THUMBNAIL);
            });

            it('should return no thumbnail when it ends one byte past the decoded raw profile', () => {
                const tiff = getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL, RAW_PROFILE_THUMBNAIL.length + 1);
                const png = getPngWithChunks(getRawProfileTextChunk(tiff), getPngChunk('tEXt', 'Other\x00' + 'x'.repeat(100)));

                const tags = ExifReader.loadView(getDataView(png));

                expect(tags.ImageWidth.value).to.equal(1);
                expect(tags).to.not.have.property('Thumbnail');
            });

            it('should return no thumbnail of a raw profile when the thumbnail group is excluded', () => {
                const png = getPngWithChunks(getRawProfileTextChunk(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL)));

                const tags = ExifReader.loadView(getDataView(png), {excludeTags: {thumbnail: true}});

                expect(tags.ImageWidth.value).to.equal(1);
                expect(tags).to.not.have.property('Thumbnail');
            });

            it('should read the thumbnail of a raw profile from the decoded profile with the base64 helper', () => {
                const calls = captureThumbnailGetCalls({});

                expect(calls).to.have.lengthOf(1);
                const [dataView, thumbnailIfdTags, tiffHeaderOffset, base64Helper] = calls[0];
                expect(Buffer.from(dataView.buffer).toString('latin1').slice(0, 6)).to.equal('Exif\x00\x00');
                expect(thumbnailIfdTags.JPEGInterchangeFormatLength.value).to.equal(RAW_PROFILE_THUMBNAIL.length);
                expect(tiffHeaderOffset).to.equal(6);
                expect(base64Helper).to.equal(getBase64Image);
            });

            for (const [description, options] of [
                ['the thumbnail group is excluded', {excludeTags: {thumbnail: true}}],
                ['the Thumbnail tag is excluded', {excludeTags: {thumbnail: ['Thumbnail']}}],
            ]) {
                it(`should not read the thumbnail of a raw profile when ${description}`, () => {
                    expect(captureThumbnailGetCalls(options)).to.deep.equal([]);
                });
            }

            for (const constant of ['USE_EXIF', 'USE_THUMBNAIL']) {
                it(`should not read the thumbnail of a raw profile in a build without ${constant}`, () => {
                    swap(Constants, {[constant]: false});

                    expect(captureThumbnailGetCalls({})).to.deep.equal([]);
                });
            }

            function captureThumbnailGetCalls(options) {
                const calls = [];
                const originalGet = Thumbnail.get;
                swap(Thumbnail, {
                    get: (...args) => {
                        calls.push(args);
                        return originalGet(...args);
                    }
                });
                const png = getPngWithChunks(getRawProfileTextChunk(getTiffWithThumbnail(RAW_PROFILE_THUMBNAIL)));

                ExifReader.loadView(getDataView(png), options);

                return calls;
            }

            function swapThumbnailGetRecordingImageLengths() {
                const imageLengths = [];
                const get = Thumbnail.get;
                swap(Thumbnail, {
                    get(...args) {
                        const thumbnail = get(...args);
                        if (thumbnail.image) {
                            imageLengths.push(thumbnail.image.byteLength);
                        }
                        return thumbnail;
                    }
                });
                return imageLengths;
            }
        });

        describe('groups the Exif carries', () => {
            const CANON_EXIF_TAGS = {
                Make: {value: ['Canon']},
                MakerNote: {value: [1, 2, 3]}
            };
            const EXIF_TIFF = 'MM\x00\x2a' + getByteStringFromNumber(8, 4) + '<exif>';

            it('should read the Canon maker notes of a tEXt raw profile from the decoded profile', () => {
                swapTagsReadReturning(CANON_EXIF_TAGS);
                const calls = swapCanonTagsReadRecording({AutoRotate: {value: 0}});
                const png = getPngWithChunks(getRawProfileTextChunk(EXIF_TIFF));

                const tags = ExifReader.loadView(getDataView(png), {expanded: true});

                const [dataView, tiffHeaderOffset, makerNoteOffset, byteOrder] = calls[0];
                expect(calls).to.have.lengthOf(1);
                expect(dataView.byteLength).to.equal('Exif\x00\x00'.length + EXIF_TIFF.length);
                expect(tiffHeaderOffset).to.equal(6);
                expect(makerNoteOffset).to.equal(OFFSET_TEST_VALUE_MAKER_NOTE);
                expect(byteOrder).to.equal(ByteOrder.LITTLE_ENDIAN);
                expect(tags.makerNotes).to.deep.equal({AutoRotate: {value: 0}});
                expect(tags.exif.MakerNote).to.deep.equal({value: [1, 2, 3]});
            });

            it('should read the Canon maker notes of a zTXt raw profile', async () => {
                swapTagsReadReturning(CANON_EXIF_TAGS);
                swapCanonTagsReadRecording({AutoRotate: {value: 0}});
                const png = getPngWithChunks(getRawProfileZtxtChunk(EXIF_TIFF));

                const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

                expect(tags.makerNotes).to.deep.equal({AutoRotate: {value: 0}});
                expect(tags.exif.MakerNote).to.deep.equal({value: [1, 2, 3]});
            });

            it('should return the Exif of a raw profile without maker notes when the maker note reader throws', () => {
                swapTagsReadReturning(CANON_EXIF_TAGS);
                swap(CanonTags, {
                    read() {
                        throw new Error('Broken maker note.');
                    }
                });
                const png = getPngWithChunks(getRawProfileTextChunk(EXIF_TIFF));

                const tags = ExifReader.loadView(getDataView(png), {expanded: true});

                expect(tags).to.not.have.property('makerNotes');
                expect(tags.exif.Make).to.deep.equal({value: ['Canon']});
                expect(tags.exif.MakerNote).to.deep.equal({value: [1, 2, 3]});
            });

            it('should read the IPTC-NAA tags of a zTXt raw profile when the file has no IPTC profile', async () => {
                swapTagsReadReturning({'IPTC-NAA': {value: [1, 2, 3]}});
                swapIptcTagsReadBySource();
                const png = getPngWithChunks(getRawProfileZtxtChunk(EXIF_TIFF));

                const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

                expect(tags.iptc).to.deep.equal({Headline: {value: 'exif'}});
            });

            for (const order of ['before', 'after']) {
                it(`should return the IPTC profile over the IPTC-NAA of a zTXt Exif profile that comes ${order} it`, async () => {
                    swapTagsReadReturning({'IPTC-NAA': {value: [1, 2, 3]}});
                    swapIptcTagsReadBySource();
                    const iptcChunk = getPngChunk('tEXt', 'Raw profile type iptc\x00' + getRawProfileOfType('iptc', '<iptc>'));
                    const exifChunk = getRawProfileZtxtChunk(EXIF_TIFF);
                    const png = order === 'before' ? getPngWithChunks(exifChunk, iptcChunk) : getPngWithChunks(iptcChunk, exifChunk);

                    const tags = await ExifReader.loadView(getDataView(png), {async: true, expanded: true});

                    expect(tags.iptc).to.deep.equal({Headline: {value: 'profile'}});
                });
            }

            it('should read the IPTC-NAA tags of a raw profile when the Raw profile type iptc chunk holds no IPTC profile', () => {
                swapTagsReadReturning({'IPTC-NAA': {value: [1, 2, 3]}});
                swapIptcTagsReadBySource();
                const png = getPngWithChunks(
                    getRawProfileTextChunk(EXIF_TIFF),
                    getPngChunk('tEXt', 'Raw profile type iptc\x00not a raw profile')
                );

                const tags = ExifReader.loadView(getDataView(png), {expanded: true});

                expect(tags.iptc).to.deep.equal({Headline: {value: 'exif'}});
            });

            it('should read ApplicationNotes XMP of zTXt raw profiles up to the brob XMP size bound in total', async () => {
                const getPng = () => getPngWithChunks(getRawProfileZtxtChunk(EXIF_TIFF), getRawProfileZtxtChunk(EXIF_TIFF));
                const bound = 4 * getPng().length + 64 * 1024;
                const applicationNotesLength = Math.floor(bound / 2) + 1;
                swapTagsReadReturning({ApplicationNotes: {value: new Array(applicationNotesLength).fill(0x20)}});
                const readXmpStrings = swapXmpTagsReadRecording();

                await ExifReader.loadView(getDataView(getPng()), {async: true});

                expect(readXmpStrings).to.have.lengthOf(1);
                expect(readXmpStrings[0]).to.have.lengthOf(applicationNotesLength);
            });

            it('should not read the groups of Exif tags that the tag filter leaves out', () => {
                swapTagsReadReturning({'IPTC-NAA': {id: 0x83bb, value: [1, 2, 3]}, Model: {id: 0x0110, value: 'model'}});
                swapIptcTagsReadBySource();
                const png = getPngWithChunks(getRawProfileTextChunk(EXIF_TIFF));

                const tags = ExifReader.loadView(getDataView(png), {expanded: true, excludeTags: {exif: ['IPTC-NAA']}});

                expect(tags).to.not.have.property('iptc');
                expect(tags.exif.Model).to.deep.equal({id: 0x0110, value: 'model'});
            });

            function swapTagsReadReturning(exifTags) {
                swap(Tags, {
                    read() {
                        return {tags: structuredClone(exifTags), byteOrder: ByteOrder.LITTLE_ENDIAN, makerNoteOffset: OFFSET_TEST_VALUE_MAKER_NOTE};
                    }
                });
            }

            function swapCanonTagsReadRecording(canonTags) {
                const calls = [];
                swap(CanonTags, {
                    read(...args) {
                        calls.push(args);
                        return canonTags;
                    }
                });
                return calls;
            }

            function swapIptcTagsReadBySource() {
                swap(IptcTags, {
                    read(data) {
                        return {Headline: {value: Array.isArray(data) ? 'exif' : 'profile'}};
                    }
                });
            }

            function getRawProfileZtxtChunk(tiff) {
                const COMPRESSION_METHOD_DEFLATE = '\x00';
                const compressedProfile = deflateSync(Buffer.from(getRawProfile(tiff), 'latin1')).toString('latin1');
                return getPngChunk('zTXt', 'Raw profile type exif\x00' + COMPRESSION_METHOD_DEFLATE + compressedProfile);
            }
        });

        function getRawProfileTextChunk(tiff) {
            return getPngChunk('tEXt', 'Raw profile type exif\x00' + getRawProfile(tiff));
        }

        function getRawProfile(tiff) {
            return getRawProfileOfType('exif', 'Exif\x00\x00' + tiff);
        }

        function getRawProfileOfType(type, data) {
            return `\n${type}\n${String(data.length).padStart(8, ' ')}\n${Buffer.from(data, 'latin1').toString('hex')}`;
        }

        // IFD0 holds Model 'abc' and links to an IFD1 holding the thumbnail offset and length.
        function getExifRawProfileWithThumbnailIfd() {
            const IFD_TYPE_ASCII = 2;
            const IFD1_OFFSET = 26;
            const tiff = 'MM\x00\x2a' + getByteStringFromNumber(8, 4)
                + getByteStringFromNumber(1, 2)
                + getIfdEntry(0x0110, IFD_TYPE_ASCII, 4, 'abc\x00')
                + getByteStringFromNumber(IFD1_OFFSET, 4)
                + getByteStringFromNumber(2, 2)
                + getIfdEntry(0x0201, IFD_TYPE_LONG, 1, getByteStringFromNumber(0, 4))
                + getIfdEntry(0x0202, IFD_TYPE_LONG, 1, getByteStringFromNumber(0, 4))
                + getByteStringFromNumber(0, 4);
            const exif = 'Exif\x00\x00' + tiff;
            return `\nexif\n${String(exif.length).padStart(8, ' ')}\n${Buffer.from(exif, 'latin1').toString('hex')}`;
        }

        // An IPTC-NAA resource block holding one IIM record, Headline 'abc'.
        function getIptcRawProfileWithHeadline() {
            const HEADLINE_RECORD = '\x1c\x02\x69';
            const iim = HEADLINE_RECORD + getByteStringFromNumber(3, 2) + 'abc';
            const iptc = '8BIM\x04\x04\x00\x00' + getByteStringFromNumber(iim.length, 4) + iim;
            return `\niptc\n${String(iptc.length).padStart(8, ' ')}\n${Buffer.from(iptc, 'latin1').toString('hex')}`;
        }
    });

    describe('keys the library computes itself', () => {
        it('should keep the Object.prototype methods of the result when PNG text tags are named after them', () => {
            const png = getPngWithChunks(
                getPngChunk('tEXt', 'hasOwnProperty\x00fake-has-own-property'),
                getPngChunk('tEXt', 'toString\x00fake-to-string'),
                getPngChunk('tEXt', 'Other\x00fake-other')
            );

            const tags = ExifReader.loadView(getDataView(png));

            expect(tags.hasOwnProperty('Other')).to.be.true; // eslint-disable-line no-prototype-builtins
            expect(String(tags)).to.equal('[object Object]');
            expect(tags.hasOwnProperty_.value).to.equal('fake-has-own-property');
            expect(tags.toString_.value).to.equal('fake-to-string');
        });

        it('should keep the Object.prototype methods of the group when PNG text tags are named after them', () => {
            const png = getPngWithChunks(
                getPngChunk('tEXt', 'hasOwnProperty\x00fake-has-own-property'),
                getPngChunk('tEXt', 'toString\x00fake-to-string'),
                getPngChunk('tEXt', 'Other\x00fake-other')
            );

            const tags = ExifReader.loadView(getDataView(png), {expanded: true});

            expect(tags.png.hasOwnProperty('Other')).to.be.true; // eslint-disable-line no-prototype-builtins
            expect(String(tags.png)).to.equal('[object Object]');
            expect(tags.png.hasOwnProperty_.value).to.equal('fake-has-own-property');
            expect(tags.png.toString_.value).to.equal('fake-to-string');
        });

        it('should not return a PNG text tag named Thumbnail as the thumbnail', () => {
            const png = getPngWithChunks(
                getPngChunk('tEXt', 'Thumbnail\x00fake-thumbnail'),
                getPngChunk('tEXt', 'Other\x00fake-other')
            );

            const tags = ExifReader.loadView(getDataView(png));

            expect(tags).to.not.have.property('Thumbnail');
            expect(tags.Other.value).to.equal('fake-other');
        });

        it('should not return a compressed PNG text tag named Thumbnail as the thumbnail when loading asynchronously', async () => {
            const COMPRESSION_METHOD_DEFLATE = '\x00';
            const deflate = (text) => deflateSync(Buffer.from(text, 'latin1')).toString('latin1');
            const png = getPngWithChunks(
                getPngChunk('zTXt', 'Thumbnail\x00' + COMPRESSION_METHOD_DEFLATE + deflate('fake-thumbnail')),
                getPngChunk('zTXt', 'Other\x00' + COMPRESSION_METHOD_DEFLATE + deflate('fake-other'))
            );

            const tags = await ExifReader.loadView(getDataView(png), {async: true});

            expect(tags).to.not.have.property('Thumbnail');
            expect(tags.Other.value).to.equal('fake-other');
        });

        it('should not return an XMP tag named Thumbnail as the thumbnail when there is no thumbnail IFD', () => {
            swapImageHeader({blocks: [{kind: 'xmp', chunks: [{dataOffset: OFFSET_TEST_VALUE, length: XMP_FIELD_LENGTH_TEST_VALUE}]}]});
            swapXmpTagsRead({
                Thumbnail: {value: 'fake-thumbnail', attributes: {}, description: 'fake-thumbnail'},
                MyXmpTag: {value: 42}
            });

            const tags = ExifReader.loadView();

            expect(tags).to.not.have.property('Thumbnail');
            expect(tags.MyXmpTag.value).to.equal(42);
        });

        it('should not return a PNG text tag named FileType when the file type is excluded', () => {
            const png = getPngWithChunks(
                getPngChunk('tEXt', 'FileType\x00fake-filetype'),
                getPngChunk('tEXt', 'Other\x00fake-other')
            );

            const tags = ExifReader.loadView(getDataView(png), {excludeTags: {file: ['FileType']}});

            expect(tags).to.not.have.property('FileType');
            expect(tags.Other.value).to.equal('fake-other');
        });

        it('should return the library file type over a PNG text tag named FileType', () => {
            const png = getPngWithChunks(getPngChunk('tEXt', 'FileType\x00fake-filetype'));

            const tags = ExifReader.loadView(getDataView(png));

            expect(tags.FileType.value).to.equal('png');
        });

        it('should not return an XMP tag named FileType when only XMP tags are included', () => {
            swapImageHeader({
                fileType: {value: 'jpeg', description: 'JPEG'},
                blocks: [
                    {kind: 'xmp', chunks: [{dataOffset: OFFSET_TEST_VALUE, length: XMP_FIELD_LENGTH_TEST_VALUE}]},
                ],
            });
            swapXmpTagsRead({
                FileType: {value: 'fake-filetype', attributes: {}, description: 'fake-filetype'},
                MyXmpTag: {value: 42}
            });

            const tags = ExifReader.loadView(undefined, {includeTags: {xmp: true}});

            expect(tags).to.not.have.property('FileType');
            expect(tags.MyXmpTag.value).to.equal(42);
        });
    });

    describe('the default composition', () => {
        const ALL_FORMAT_ENTRIES = [
            'tiff',
            'jpeg', 'jpeg:file', 'jpeg:jfif',
            'png', 'png:pngFile', 'png:pngText', 'png:pngChunk',
            'heic', 'heic:isoBmffFile',
            'avif', 'avif:isoBmffFile',
            'jxl', 'jxl:jxlFile',
            'webp', 'webp:riff',
            'gif', 'gif:gif',
            'xml',
        ];
        const DEFAULT_HEADERS = [
            Formats.tiff.header, jpegHeader, pngHeader, Formats.heic.header, Formats.avif.header,
            Formats.jxl.header, Formats.webp.header, Formats.gif.header, Formats.xml.header,
        ];
        const ALL_GROUP_ENTRIES = ['exif', 'iptc', 'xmp', 'icc', 'mpf', 'photoshop', 'makerNotes', 'thumbnail', 'gps', 'composite'];
        const DROPPED_ENTRIES = {
            USE_TIFF: ['tiff'],
            USE_JPEG: ['jpeg', 'jpeg:file', 'jpeg:jfif'],
            USE_FILE: ['jpeg:file'],
            USE_JFIF: ['jpeg:jfif'],
            USE_PNG: ['png', 'png:pngFile', 'png:pngText', 'png:pngChunk'],
            USE_PNG_FILE: ['png:pngFile'],
            USE_HEIC: ['heic', 'heic:isoBmffFile'],
            USE_AVIF: ['avif', 'avif:isoBmffFile'],
            USE_JXL: ['jxl', 'jxl:jxlFile'],
            USE_WEBP: ['webp', 'webp:riff'],
            USE_GIF: ['gif', 'gif:gif'],
            USE_XMP: ['xml', 'xmp'],
            USE_EXIF: ['exif', 'thumbnail', 'gps'],
            USE_THUMBNAIL: ['thumbnail'],
            USE_IPTC: ['iptc'],
            USE_ICC: ['icc'],
            USE_MPF: ['mpf'],
            USE_PHOTOSHOP: ['photoshop'],
            USE_MAKER_NOTES: ['makerNotes'],
        };

        it('should compose every format and group of the tables', () => {
            const tables = captureDefaultTables();

            expect(getEntries(tables)).to.deep.equal(ALL_FORMAT_ENTRIES.concat(ALL_GROUP_ENTRIES));
            expect(tables.formats.map((format) => format.header)).to.deep.equal(DEFAULT_HEADERS);
            const {tiff, heic, avif, jxl, webp, gif, xml} = Formats;
            expect(tables.formats.filter((format) => [tiff, heic, avif, jxl, webp, gif, xml].includes(format))).to.have.lengthOf(7);
            // The group modules' own objects, which carry no link to the Exif tag descriptors.
            expect(tables.groups).to.have.ordered.members([
                exifGroup, iptcGroup, xmpGroup, iccGroup, mpfGroup, photoshopGroup, makerNotesGroup, thumbnailGroup, gpsGroup, compositeGroup,
            ]);
        });

        for (const flag of Object.keys(DROPPED_ENTRIES)) {
            it(`should drop exactly ${DROPPED_ENTRIES[flag].join(', ')} without ${flag}`, () => {
                swap(Constants, {[flag]: false});

                const entries = getEntries(captureDefaultTables());

                expect(entries).to.deep.equal(ALL_FORMAT_ENTRIES.concat(ALL_GROUP_ENTRIES).filter((entry) => !DROPPED_ENTRIES[flag].includes(entry)));
            });
        }

        for (const flag of ['USE_EXIF', 'USE_THUMBNAIL']) {
            it(`should keep the core thumbnail mode without ${flag}`, () => {
                swap(Constants, {[flag]: false});

                expect(captureComposition().mergeModes.thumbnail).to.equal(undefined);
            });
        }

        it('should have no cycle or too deep a chain in the default entry\'s own composition', () => {
            expect(() => validateComposition(captureComposition())).to.not.throw();
        });

        it('should hand the composed formats to the format detection', () => {
            let receivedFormats;
            swap(ImageHeader, {
                parseAppMarkers(_dataView, _includeRanges, formats) {
                    receivedFormats = formats;
                    return {fileType: {value: 'jpeg', description: 'JPEG'}, blocks: []};
                }
            });

            ExifReader.loadView(getDataView(''));

            expect(receivedFormats.map((format) => format.header)).to.deep.equal(DEFAULT_HEADERS);
        });

        it('should compose once for loads with the same tables', () => {
            loadWithOtherTables();
            const compositions = countCompositions();

            loadIgnoringFormatErrors();
            loadIgnoringFormatErrors();

            expect(compositions()).to.equal(1);
        });

        it('should compose again when a flag changes the tables', () => {
            loadIgnoringFormatErrors();
            swap(Constants, {USE_TIFF: false});
            const compositions = countCompositions();

            loadIgnoringFormatErrors();

            expect(compositions()).to.equal(1);
        });

        it('should compose again when a flag drops the last entries of the tables', () => {
            const gifFile = getDataView('GIF89a' + '\x00'.repeat(7));
            swap(Constants, {USE_EXIF: false, USE_IPTC: false, USE_XMP: false, USE_ICC: false, USE_MPF: false, USE_PHOTOSHOP: false, USE_MAKER_NOTES: false});
            expect(ExifReader.loadView(gifFile).FileType.value).to.equal('gif');

            swap(Constants, {USE_GIF: false});

            expect(() => ExifReader.loadView(gifFile)).to.throw('Invalid image format');
        });

        // The entry keeps its composition while the tables stay the same, so
        // a load with other tables first makes the next load compose.
        function loadWithOtherTables() {
            const restore = swapProperties(Constants, {USE_TIFF: !Constants.USE_TIFF});
            try {
                loadIgnoringFormatErrors();
            } finally {
                restore();
            }
        }

        function countCompositions() {
            let count = 0;
            const originalCreateComposition = Composition.createComposition;
            swap(Composition, {
                createComposition(tables) {
                    count++;
                    return originalCreateComposition(tables);
                }
            });
            return () => count;
        }

        function captureDefaultTables() {
            loadWithOtherTables();
            const tables = [];
            const originalCreateComposition = Composition.createComposition;
            swap(Composition, {
                createComposition(composedTables) {
                    tables.push(composedTables);
                    return originalCreateComposition(composedTables);
                }
            });
            loadIgnoringFormatErrors();
            return tables[0];
        }

        function captureComposition() {
            loadWithOtherTables();
            const compositions = [];
            const originalCreateComposition = Composition.createComposition;
            swap(Composition, {
                createComposition(composedTables) {
                    const composition = originalCreateComposition(composedTables);
                    compositions.push(composition);
                    return composition;
                }
            });
            loadIgnoringFormatErrors();
            return compositions[0];
        }

        function loadIgnoringFormatErrors() {
            try {
                ExifReader.loadView(getDataView(getJpeg(getExifSegment(getTiff()))));
            } catch (error) {
                expect(error.message).to.equal('Invalid image format');
            }
        }

        function getEntries({formats, groups}) {
            const entries = [];
            for (const format of formats) {
                entries.push(format.header.fileType.value);
                for (const reader of format.readers.filter(Boolean)) {
                    entries.push(`${format.header.fileType.value}:${reader.consumes[0]}`);
                }
            }
            return entries.concat(groups.map((group) => group.key));
        }
    });

    describe('the environment handed to the engine', () => {
        it('should hand over the DOM parser getter and the base64 helper by default', () => {
            const environment = captureEnvironment();

            expect(environment.getDomParser).to.equal(DOMParser.get);
            expect(environment.getBase64Image).to.equal(getBase64Image);
        });

        it('should hand over no DOM parser getter without USE_XMP', () => {
            swap(Constants, {USE_XMP: false});

            expect(captureEnvironment().getDomParser).to.equal(undefined);
        });

        it('should hand over no base64 helper without USE_THUMBNAIL and USE_MPF', () => {
            swap(Constants, {USE_THUMBNAIL: false, USE_MPF: false});

            expect(captureEnvironment().getBase64Image).to.equal(undefined);
        });

        it('should hand over no base64 helper without USE_EXIF and USE_MPF', () => {
            swap(Constants, {USE_EXIF: false, USE_MPF: false});

            expect(captureEnvironment().getBase64Image).to.equal(undefined);
        });

        for (const flag of ['USE_THUMBNAIL', 'USE_MPF', 'USE_EXIF']) {
            it(`should still hand over the base64 helper without ${flag} alone`, () => {
                swap(Constants, {[flag]: false});

                expect(captureEnvironment().getBase64Image).to.equal(getBase64Image);
            });
        }

        function captureEnvironment() {
            const environments = [];
            for (const group of [exifGroup, xmpGroup]) {
                const originalRead = group.read;
                swap(group, {
                    read(block, ctx) {
                        environments.push({getDomParser: ctx.getDomParser, getBase64Image: ctx.getBase64Image});
                        return originalRead(block, ctx);
                    }
                });
            }

            const warnSpy = getConsoleWarnSpy();
            try {
                ExifReader.loadView(getDataView(getWebpWithMetadata()));
            } finally {
                warnSpy.reset();
            }

            return environments[0];
        }
    });

    describe('decompression through the default entry', () => {
        const brotliIsSupported = brotliStreamIsSupported();
        let constructed;
        let warnSpy;
        let restoreDecompressionStream;

        beforeEach(() => {
            constructed = 0;
            warnSpy = getConsoleWarnSpy();
            const OriginalDecompressionStream = globalThis.DecompressionStream;
            restoreDecompressionStream = swapProperties(globalThis, {
                DecompressionStream: class extends OriginalDecompressionStream {
                    constructor(format) {
                        super(format);
                        constructed++;
                    }
                }
            });
        });

        afterEach(() => {
            restoreDecompressionStream();
            warnSpy.reset();
        });

        it('should decompress the one compressed block of test.png', async () => {
            await loadFixture('test.png');

            expect(constructed).to.equal(1);
        });

        it('should decompress the two brob boxes of test-brotli.jxl', async function () {
            if (!brotliIsSupported) {
                this.skip();
            }

            await loadFixture('test-brotli.jxl');

            expect(constructed).to.equal(2);
        });

        it('should decompress nothing for test.jxl', async () => {
            await loadFixture('test.jxl');

            expect(constructed).to.equal(0);
        });

        function loadFixture(fileName) {
            const bytes = fs.readFileSync(fileURLToPath(new URL(`../fixtures/images/${fileName}`, import.meta.url)));
            return ExifReader.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), {async: true, expanded: true});
        }

        function brotliStreamIsSupported() {
            try {
                new DecompressionStream('brotli');
                return true;
            } catch (error) {
                return false;
            }
        }
    });
});

async function loadWithoutNodeModules(fileOrUrl) {
    const restoreGlobals = swapProperties(globalThis, {__non_webpack_require__: undefined});
    const restoreProcess = swapProperties(process, {getBuiltinModule: undefined, mainModule: undefined});
    try {
        await ExifReader.load(fileOrUrl);
        return undefined;
    } catch (error) {
        return error;
    } finally {
        restoreProcess();
        restoreGlobals();
    }
}

// Shaped like a Buffer from the `buffer` package: a Uint8Array subclass with
// the Node.js read methods, which Buffer.isBuffer() does not recognize.
class BufferPolyfillView extends Uint8Array {
    readUInt8(offset) {
        return this[offset];
    }

    readUInt16LE(offset) {
        return this[offset] | (this[offset + 1] << 8);
    }

    readUInt16BE(offset) {
        return (this[offset] << 8) | this[offset + 1];
    }

    readUInt32LE(offset) {
        return ((this[offset]) | (this[offset + 1] << 8) | (this[offset + 2] << 16) | (this[offset + 3] << 24)) >>> 0;
    }

    readUInt32BE(offset) {
        return ((this[offset] << 24) | (this[offset + 1] << 16) | (this[offset + 2] << 8) | this[offset + 3]) >>> 0;
    }

    readInt32LE(offset) {
        return (this[offset]) | (this[offset + 1] << 8) | (this[offset + 2] << 16) | (this[offset + 3] << 24);
    }

    readInt32BE(offset) {
        return (this[offset] << 24) | (this[offset + 1] << 16) | (this[offset + 2] << 8) | this[offset + 3];
    }
}

function swapForLoadView(appMarkersValue, tagsModule, tagsValue, makerNoteOffset = undefined) {
    swapImageHeader(appMarkersValue);
    swapTagsRead(tagsModule, tagsValue, makerNoteOffset);
}

// Swaps the method of every module for a stub returning `result()` and gives
// back a function that reports the number of calls.
function countReadCalls(modules, result, method = 'read') {
    let calls = 0;
    for (const module of modules) {
        swap(module, {
            [method]() {
                calls++;
                return result();
            }
        });
    }
    return () => calls;
}

// A stub without `blocks` stands for a finder that found nothing.
function swapImageHeader(appMarkersValue) {
    swap(ImageHeader, {
        parseAppMarkers() {
            return {blocks: [], ...appMarkersValue};
        }
    });
}

// A PNG tEXt block as the finder reports it, for tests that fake the text reader.
function getTextBlock(valueOffset) {
    return {kind: 'pngText', text: {chunkType: 'tEXt', name: 'Comment', valueOffset, valueLength: 0}};
}

function swapImageHeaderDynamic(parseAppMarkersImpl) {
    swap(ImageHeader, {parseAppMarkers: parseAppMarkersImpl});
}

// `makerNoteOffset` is what Tags.read reports for a MakerNote in the tags.
function swapTagsRead(tagsModule, tagsValue, makerNoteOffset = undefined) {
    swap(tagsModule, {
        read(dataView, offset) {
            if (Array.isArray(dataView) || (offset === OFFSET_TEST_VALUE)) {
                if (tagsModule === Tags) {
                    return {tags: tagsValue, byteOrder: ByteOrder.BIG_ENDIAN, makerNoteOffset};
                }
                return tagsValue;
            }
            if (tagsModule === Tags) {
                return {tags: {}, byteOrder: ByteOrder.BIG_ENDIAN};
            }
            return {};
        },
    });
}

function swapIsoBmffFileTagsRead(tagsValue) {
    swap(IsoBmffFileTags, {
        read(dataView, offsets) {
            if (offsets.imageDimensionsOffset === OFFSET_TEST_VALUE) {
                return tagsValue;
            }
            return {};
        }
    });
}

function swapMpfTagsRead(tagsValue) {
    swap(MpfTags, {
        read(dataView, offset) {
            if (Array.isArray(dataView) || (offset === OFFSET_TEST_VALUE)) {
                return tagsValue;
            }
            return {};
        }
    });
}

function captureDecodedValueBudgets(exifTags) {
    const capturedBudgets = {};
    swapImageHeader({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}, {kind: 'mpf', dataOffset: OFFSET_TEST_VALUE}]});
    swap(Tags, {
        read(dataView, tiffHeaderOffset, includeUnknown, computed, tagFilter, valueBudget) {
            capturedBudgets.exif = valueBudget;
            return {tags: exifTags, byteOrder: ByteOrder.BIG_ENDIAN, makerNoteOffset: OFFSET_TEST_VALUE_MAKER_NOTE};
        }
    });
    swap(CanonTags, {
        read(dataView, tiffHeaderOffset, offset, byteOrder, includeUnknown, computed, tagFilter, valueBudget) {
            capturedBudgets.makerNotes = valueBudget;
            return {};
        }
    });
    swap(PentaxTags, {
        read(dataView, tiffHeaderOffset, offset, includeUnknown, computed, tagFilter, valueBudget) {
            capturedBudgets.makerNotes = valueBudget;
            return {};
        }
    });
    swap(MpfTags, {
        read(dataView, dataOffset, includeUnknown, computed, tagFilter, valueBudget) {
            capturedBudgets.mpf = valueBudget;
            return {};
        }
    });
    return capturedBudgets;
}

// Records the budget given to every Tags.read call: the main Exif block's and
// each raw profile's.
function captureTagsReadBudgets() {
    const budgets = [];
    swap(Tags, {
        read(dataView, tiffHeaderOffset, includeUnknown, computed, tagFilter, valueBudget) {
            budgets.push(valueBudget);
            return {tags: {}, byteOrder: ByteOrder.BIG_ENDIAN};
        }
    });
    return budgets;
}

function swapXmpTagsRead(tagsValue) {
    swap(XmpTags, {
        read(dataView, xmpData) {
            if (typeof dataView === 'string') {
                return tagsValue;
            }
            if ((xmpData[0].dataOffset === OFFSET_TEST_VALUE) && (xmpData[0].length === XMP_FIELD_LENGTH_TEST_VALUE)) {
                return tagsValue;
            }
            return {};
        }
    });
}

function getXmpStringReadFromApplicationNotes(myExifTags) {
    swapForLoadView({blocks: [{kind: 'exif', tiffHeaderOffset: OFFSET_TEST_VALUE}]}, Tags, myExifTags);
    const readXmpStrings = swapXmpTagsReadRecording();
    ExifReader.loadView();
    return readXmpStrings[0];
}

function swapXmpTagsReadRecording() {
    const readXmpStrings = [];
    swap(XmpTags, {
        read(xmpString) {
            readXmpStrings.push(xmpString);
            return {};
        }
    });
    return readXmpStrings;
}

function getXmpStringsReadFromTiff(tiff) {
    const readXmpStrings = swapXmpTagsReadRecording();
    ExifReader.loadView(getDataView(tiff));
    return readXmpStrings;
}

function swapIccTagsRead(tagsValue, async = false) {
    swap(IccTags, {
        read(dataView, iccData) {
            if (async && iccData.length === 1 && iccData[0] === OFFSET_TEST_VALUE_ICC2_3) {
                return Promise.resolve(tagsValue);
            }
            if (((iccData.length === 2) && (iccData[0] === OFFSET_TEST_VALUE_ICC2_1) && (iccData[1] === OFFSET_TEST_VALUE_ICC2_2))
                || (iccData.length === 1) && (iccData[0].offset === 0) && (iccData[0].length === dataView.length)) {
                return tagsValue;
            }
            return {};
        }
    });
}

function swapMakerNoteTagsRead(tagsValue, makerNoteModule) {
    swap(makerNoteModule, {
        read(dataView, tiffHeaderOffset, makerNoteOffset) {
            if (tiffHeaderOffset === OFFSET_TEST_VALUE && makerNoteOffset === OFFSET_TEST_VALUE_MAKER_NOTE) {
                return tagsValue;
            }
            return {};
        }
    });
}

// The first block gives its tags at once, the second through a promise.
function swapPngTextTagsRead(tagsValue, asyncTagsValue) {
    swap(PngTextTags, {
        read(block) {
            if (block.text.valueOffset === OFFSET_TEST_VALUE) {
                return {tags: tagsValue};
            }
            if (block.text.valueOffset === SECOND_OFFSET_TEST_VALUE) {
                return Promise.resolve({tags: asyncTagsValue});
            }
            return undefined;
        }
    });
}

function swapPngTagsRead(tagsValue) {
    swap(PngTags, {
        read(dataView, pngChunkOffsets) {
            if (pngChunkOffsets[0] === OFFSET_TEST_VALUE) {
                return tagsValue;
            }
            return {};
        }
    });
}

function swapVp8xTagsRead(tagsValue) {
    swap(Vp8xTags, {
        read(dataView, vp8xChunkOffset) {
            if (vp8xChunkOffset === OFFSET_TEST_VALUE) {
                return tagsValue;
            }
            return {};
        }
    });
}

function swapThumbnail(thumbnailTags) {
    swap(Thumbnail, {
        get(dataView, tags) {
            expect(tags).to.deep.equal(thumbnailTags);
            return {image: '<image data>', ...thumbnailTags};
        }
    });
}

function swapForCustomBuild(appMarkersValue, useFlags) {
    swapImageHeader(appMarkersValue);
    // Constants is a shared module object, so swapping properties on it
    // reaches exif-reader, which recomposes the default reader from the flags.
    swap(Constants, useFlags);
}

// A HEIC whose meta box points at an Exif item and an XMP item after it and
// carries an ICC profile in iprp > ipco > colr.
function getHeic() {
    const EXIF_ITEM_ID = 1;
    const XMP_ITEM_ID = 2;
    const exifItem = getByteStringFromNumber(6, 4) + 'Exif\x00\x00' + getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]});
    const xmpItem = getXmpPacket({Label: 'heic'});
    const ftyp = getBox('ftyp', 'heic' + '\x00\x00\x00\x00' + 'mif1heic');
    const getMeta = (exifOffset, xmpOffset) => getIsoBmffFullBox('meta', 0,
        getIsoBmffFullBox('iinf', 0, getByteStringFromNumber(2, 2)
            + getIsoBmffFullBox('infe', 2, getByteStringFromNumber(EXIF_ITEM_ID, 2) + '\x00\x00' + 'Exif' + '\x00')
            + getIsoBmffFullBox('infe', 2, getByteStringFromNumber(XMP_ITEM_ID, 2) + '\x00\x00' + 'mime' + '\x00' + 'application/rdf+xml\x00'))
        + getBox('iprp', getBox('ipco', getBox('colr', 'prof' + getIccProfile('TEST'))))
        + getIsoBmffFullBox('iloc', 0, '\x44\x40' + getByteStringFromNumber(2, 2)
            + getIlocItem(EXIF_ITEM_ID, exifOffset, exifItem.length)
            + getIlocItem(XMP_ITEM_ID, xmpOffset, xmpItem.length))
    );
    const metaLength = getMeta(0, 0).length;
    const exifOffset = ftyp.length + metaLength;
    return ftyp + getMeta(exifOffset, exifOffset + exifItem.length) + exifItem + xmpItem;
}

function getIsoBmffFullBox(type, version, content) {
    return getBox(type, String.fromCharCode(version) + '\x00\x00\x00' + content);
}

function getIlocItem(itemId, offset, length) {
    const DATA_REFERENCE_INDEX = '\x00\x00';
    const BASE_OFFSET = getByteStringFromNumber(0, 4);
    const EXTENT_COUNT = getByteStringFromNumber(1, 2);
    return getByteStringFromNumber(itemId, 2) + DATA_REFERENCE_INDEX + BASE_OFFSET + EXTENT_COUNT
        + getByteStringFromNumber(offset, 4) + getByteStringFromNumber(length, 4);
}

// A WebP with a VP8X chunk, then EXIF, XMP and ICCP chunks.
function getWebpWithMetadata() {
    const chunks = getWebpChunk('VP8X', '\x00'.repeat(10))
        + getWebpChunk('EXIF', getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]}))
        + getWebpChunk('XMP ', getXmpPacket({Label: 'webp'}))
        + getWebpChunk('ICCP', getIccProfile('TEST'));
    return 'RIFF' + getLittleEndianByteString(4 + chunks.length) + 'WEBP' + chunks;
}

// A WebP whose VP8X chunk declares Exif and XMP, an image chunk of the given data length, then EXIF and XMP chunks.
function getWebpWithImageData(imageDataLength) {
    const chunks = getWebpChunk('VP8X', '\x0c' + '\x00'.repeat(9))
        + getWebpChunk('VP8 ', '\x00'.repeat(imageDataLength))
        + getWebpChunk('EXIF', getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]}))
        + getWebpChunk('XMP ', getXmpPacket({Label: 'webp'}));
    return 'RIFF' + getLittleEndianByteString(4 + chunks.length) + 'WEBP' + chunks;
}

// An animated WebP whose VP8X chunk declares neither Exif nor XMP, with two frames of the given data length.
function getAnimatedWebpWithoutMetadata(frameDataLength) {
    const chunks = getWebpChunk('VP8X', '\x02' + '\x00'.repeat(9))
        + getWebpChunk('ANIM', '\x00'.repeat(6))
        + getWebpChunk('ANMF', '\x00'.repeat(frameDataLength))
        + getWebpChunk('ANMF', '\x00'.repeat(frameDataLength));
    return 'RIFF' + getLittleEndianByteString(4 + chunks.length) + 'WEBP' + chunks;
}

// An animated WebP whose VP8X chunk declares Exif and XMP, with frames of the given data length, then EXIF and XMP chunks.
function getAnimatedWebpWithMetadata(frameCount, frameDataLength) {
    const chunks = getWebpChunk('VP8X', '\x0e' + '\x00'.repeat(9))
        + getWebpChunk('ANIM', '\x00'.repeat(6))
        + getWebpChunk('ANMF', '\x00'.repeat(frameDataLength)).repeat(frameCount)
        + getWebpChunk('EXIF', getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]}))
        + getWebpChunk('XMP ', getXmpPacket({Label: 'webp'}));
    return 'RIFF' + getLittleEndianByteString(4 + chunks.length) + 'WEBP' + chunks;
}

// A WebP whose VP8X chunk declares Exif, an image chunk, chunks of an unknown id with the given data lengths, then an EXIF chunk.
function getWebpWithUnknownChunks(imageDataLength, unknownChunkDataLengths) {
    const chunks = getWebpChunk('VP8X', '\x08' + '\x00'.repeat(9))
        + getWebpChunk('VP8 ', '\x00'.repeat(imageDataLength))
        + unknownChunkDataLengths.map((length) => getWebpChunk('abcd', '\x00'.repeat(length))).join('')
        + getWebpChunk('EXIF', getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]}));
    return 'RIFF' + getLittleEndianByteString(4 + chunks.length) + 'WEBP' + chunks;
}

// A WebP with no VP8X chunk: an image chunk of the given data length, then an EXIF chunk unless left out, then
// an unknown chunk when unknownChunkLength is given. The RIFF header declares missingLength bytes more than the file holds.
function getWebpWithoutVp8x(imageDataLength, {withExif = true, unknownChunkLength, missingLength = 0} = {}) {
    const chunks = getWebpChunk('VP8 ', '\x00'.repeat(imageDataLength))
        + (withExif ? getWebpChunk('EXIF', getTiff({ifd0: [ascii(TAG_MAKE, 'Make')]})) : '')
        + (unknownChunkLength !== undefined ? getWebpChunk('ABCD', '\x00'.repeat(unknownChunkLength)) : '');
    return 'RIFF' + getLittleEndianByteString(4 + chunks.length + missingLength) + 'WEBP' + chunks;
}

function getWebpChunk(id, data) {
    return id + getLittleEndianByteString(data.length) + data + (data.length % 2 === 1 ? '\x00' : '');
}

function getLittleEndianByteString(number) {
    return getByteStringFromNumber(number, 4).split('').reverse().join('');
}

function swap(target, replacement) {
    restoreFunctions.push(swapProperties(target, replacement));
}

function loadExpectingRejection(data, options) {
    let result;
    expect(() => {
        result = ExifReader.load(data, options);
    }).to.not.throw();
    expect(result).to.be.a('promise');
    return result.then(() => {
        throw new Error('Expected load() to reject.');
    }, (error) => error);
}

function getAsciiPrefix(dataView, length) {
    let prefix = '';
    for (let i = 0; i < length && i < dataView.byteLength; i++) {
        prefix += String.fromCharCode(dataView.getUint8(i));
    }
    return prefix;
}

function getBufferLikeData(data) {
    // Exposes the Node Buffer read API without being a Buffer, a typed array
    // or an ArrayBuffer, like a Buffer polyfill from before 2015.
    const buffer = Buffer.from(data, 'binary');
    return {
        length: buffer.length,
        readUInt8: buffer.readUInt8.bind(buffer),
        readUInt16LE: buffer.readUInt16LE.bind(buffer),
        readUInt16BE: buffer.readUInt16BE.bind(buffer),
        readUInt32LE: buffer.readUInt32LE.bind(buffer),
        readUInt32BE: buffer.readUInt32BE.bind(buffer),
        readInt32LE: buffer.readInt32LE.bind(buffer),
        readInt32BE: buffer.readInt32BE.bind(buffer),
    };
}

const IFD_TYPE_ASCII = 2;
const IFD_TYPE_SHORT = 3;
const IFD_TYPE_LONG = 4;
const IFD_TYPE_UNDEFINED = 7;

function getExifJpegWithThumbnail(thumbnail, declaredThumbnailLength = thumbnail.length) {
    return '\xff\xd8' + getAppSegment('\xff\xe1', 'Exif\x00\x00' + getTiffWithThumbnail(thumbnail, declaredThumbnailLength)) + '\xff\xd9';
}

function getTiffWithThumbnail(thumbnail, declaredThumbnailLength = thumbnail.length) {
    const IFD0_OFFSET = 8;
    const IFD1_OFFSET = 26;
    const THUMBNAIL_OFFSET = 68;
    return 'MM\x00\x2a' + getByteStringFromNumber(IFD0_OFFSET, 4)
        + getByteStringFromNumber(1, 2)
        + getIfdEntry(0x0100, IFD_TYPE_SHORT, 1, getByteStringFromNumber(1, 2) + '\x00\x00')
        + getByteStringFromNumber(IFD1_OFFSET, 4)
        + getByteStringFromNumber(3, 2)
        + getIfdEntry(0x0103, IFD_TYPE_SHORT, 1, getByteStringFromNumber(6, 2) + '\x00\x00')
        + getIfdEntry(0x0201, IFD_TYPE_LONG, 1, getByteStringFromNumber(THUMBNAIL_OFFSET, 4))
        + getIfdEntry(0x0202, IFD_TYPE_LONG, 1, getByteStringFromNumber(declaredThumbnailLength, 4))
        + getByteStringFromNumber(0, 4)
        + thumbnail;
}

function getIfdEntry(tag, type, count, value) {
    return getByteStringFromNumber(tag, 2)
        + getByteStringFromNumber(type, 2)
        + getByteStringFromNumber(count, 4)
        + value;
}

function getAppSegment(marker, content) {
    return marker + getByteStringFromNumber(content.length + 2, 2) + content;
}

function getMpfJpeg(mpfImage) {
    const IFD0_OFFSET = 8;
    const MP_ENTRY_OFFSET = 26;
    const MP_ENTRY_LENGTH = 32;
    const MPF_IMAGE_OFFSET = MP_ENTRY_OFFSET + MP_ENTRY_LENGTH;
    // The first entry's offset is forced to zero by the parser, so the offset
    // under test has to sit in the second entry.
    const mpEntries = getMpEntry(0x20030000, 0, 0)
        + getMpEntry(0x00030000, mpfImage.length, MPF_IMAGE_OFFSET);
    const tiffBlock = 'MM\x00\x2a' + getByteStringFromNumber(IFD0_OFFSET, 4)
        + getByteStringFromNumber(1, 2)
        + getIfdEntry(0xb002, IFD_TYPE_UNDEFINED, MP_ENTRY_LENGTH, getByteStringFromNumber(MP_ENTRY_OFFSET, 4))
        + getByteStringFromNumber(0, 4)
        + mpEntries
        + mpfImage;
    return '\xff\xd8' + getAppSegment('\xff\xe2', 'MPF\x00' + tiffBlock) + '\xff\xd9';
}

function getMpEntry(attributes, imageSize, imageOffset) {
    return getByteStringFromNumber(attributes, 4)
        + getByteStringFromNumber(imageSize, 4)
        + getByteStringFromNumber(imageOffset, 4)
        + getByteStringFromNumber(0, 2)
        + getByteStringFromNumber(0, 2);
}

// Each group gets enough tags claiming the whole body that it alone would use
// up a budget of 4 times the whole file.
const LARGE_VALUE_TAG_COUNT = 5;
const LARGE_VALUE_SIZE = 8000;
const IFD_TYPE_BYTE = 1;

// An Exif IFD whose MakerNote comes first, then large BYTE values; a Pentax
// maker note with large BYTE values; and an MPF block with large BYTE values
// followed by the body that all of them point at.
function getJpegWithLargeExifPentaxAndMpfValues() {
    const EXIF_TIFF_OFFSET = 12; // SOI + APP1 marker and length + 'Exif\0\0'.
    const EXIF_IFD_OFFSET = 26; // TIFF header + 0th IFD with one entry.
    const exifIfdLength = 2 + (1 + LARGE_VALUE_TAG_COUNT) * 12 + 4;
    const makerNoteOffset = EXIF_IFD_OFFSET + exifIfdLength;
    const makerNoteLength = 'PENTAX \x00MM'.length + 2 + LARGE_VALUE_TAG_COUNT * 12 + 4;
    const mpfTiffOffset = EXIF_TIFF_OFFSET + makerNoteOffset + makerNoteLength + 8; // APP2 marker and length + 'MPF\0'.
    const bodyOffset = mpfTiffOffset + 8 + 2 + LARGE_VALUE_TAG_COUNT * 12 + 4;

    const makerNote = 'PENTAX \x00MM'
        + getLargeValueIfd(0x7000, bodyOffset - (EXIF_TIFF_OFFSET + makerNoteOffset));
    const exifIfd = getByteStringFromNumber(1 + LARGE_VALUE_TAG_COUNT, 2)
        + getIfdEntry(0x927c, IFD_TYPE_UNDEFINED, makerNoteLength, getByteStringFromNumber(makerNoteOffset, 4))
        + getLargeValueIfd(0x7100, bodyOffset - EXIF_TIFF_OFFSET).slice(2);
    const exifTiff = 'MM\x00\x2a' + getByteStringFromNumber(8, 4)
        + getByteStringFromNumber(1, 2)
        + getIfdEntry(0x8769, IFD_TYPE_LONG, 1, getByteStringFromNumber(EXIF_IFD_OFFSET, 4))
        + getByteStringFromNumber(0, 4)
        + exifIfd
        + makerNote;
    const mpfTiff = 'MM\x00\x2a' + getByteStringFromNumber(8, 4) + getLargeValueIfd(0x7200, bodyOffset - mpfTiffOffset);

    return getJpegWithExifAndMpf(exifTiff, mpfTiff, bodyOffset);
}

// A 0th IFD and an MPF block, each with large BYTE values, followed by the
// body that all of them point at.
function getJpegWithLargeExifAndMpfValues() {
    const EXIF_TIFF_OFFSET = 12; // SOI + APP1 marker and length + 'Exif\0\0'.
    const exifTiffLength = 8 + 2 + LARGE_VALUE_TAG_COUNT * 12 + 4;
    const mpfTiffOffset = EXIF_TIFF_OFFSET + exifTiffLength + 8; // APP2 marker and length + 'MPF\0'.
    const bodyOffset = mpfTiffOffset + 8 + 2 + LARGE_VALUE_TAG_COUNT * 12 + 4;

    const exifTiff = 'MM\x00\x2a' + getByteStringFromNumber(8, 4) + getLargeValueIfd(0x7100, bodyOffset - EXIF_TIFF_OFFSET);
    const mpfTiff = 'MM\x00\x2a' + getByteStringFromNumber(8, 4) + getLargeValueIfd(0x7200, bodyOffset - mpfTiffOffset);

    return getJpegWithExifAndMpf(exifTiff, mpfTiff, bodyOffset);
}

function getLargeValueIfd(firstTag, valueOffset) {
    return getByteStringFromNumber(LARGE_VALUE_TAG_COUNT, 2)
        + getLargeValueEntries(firstTag, valueOffset)
        + getByteStringFromNumber(0, 4);
}

function getLargeValueEntries(firstTag, valueOffset) {
    let entries = '';
    for (let i = 0; i < LARGE_VALUE_TAG_COUNT; i++) {
        entries += getIfdEntry(firstTag + i, IFD_TYPE_BYTE, LARGE_VALUE_SIZE, getByteStringFromNumber(valueOffset, 4));
    }
    return entries;
}

function getJpegWithExifAndMpf(exifTiff, mpfTiff, bodyOffset) {
    const exifSegment = getAppSegment('\xff\xe1', 'Exif\x00\x00' + exifTiff);
    const mpfSegment = getAppSegment('\xff\xe2', 'MPF\x00' + mpfTiff + 'x'.repeat(LARGE_VALUE_SIZE));
    const actualBodyOffset = 2 + exifSegment.length + 4 + 4 + mpfTiff.length;
    if (actualBodyOffset !== bodyOffset) {
        throw new Error(`Body lands at ${actualBodyOffset}, not ${bodyOffset}.`);
    }
    return '\xff\xd8' + exifSegment + mpfSegment + '\xff\xd9';
}

// A tiny PNG with a zTXt "Raw profile type exif" chunk that decompresses to an
// Exif block whose large BYTE values all start at its TIFF header.
function getPngWithCompressedLargeValueExif() {
    return getPngWithCompressedExifChunks(1, getLargeValueTiff(DECOMPRESSED_EXIF_SIZE - 6));
}

// A PNG with chunkCount zTXt "Raw profile type exif" chunks, each holding the
// same TIFF block.
function getPngWithCompressedExifChunks(chunkCount, tiff) {
    const COMPRESSION_METHOD_DEFLATE = '\x00';
    const exif = 'Exif\x00\x00' + tiff;
    const rawProfile = `\nexif\n${String(exif.length).padStart(8, ' ')}\n${Buffer.from(exif, 'latin1').toString('hex')}`;
    const compressedProfile = deflateSync(Buffer.from(rawProfile, 'latin1')).toString('latin1');
    const exifChunk = getPngChunk('zTXt', 'Raw profile type exif\x00' + COMPRESSION_METHOD_DEFLATE + compressedProfile);
    return getPngWithChunks(...new Array(chunkCount).fill(exifChunk));
}

// A TIFF block whose 0th IFD holds entryCount in-slot SHORT fields of tag 0x4711.
function getInSlotEntriesTiff(entryCount) {
    return 'MM\x00\x2a' + getByteStringFromNumber(8, 4)
        + getByteStringFromNumber(entryCount, 2)
        + getIfdEntry(0x4711, IFD_TYPE_SHORT, 1, getByteStringFromNumber(42, 2) + '\x00\x00').repeat(entryCount)
        + getByteStringFromNumber(0, 4);
}

// An NAA resource block of datasetCount empty Keywords datasets.
function getEmptyKeywordsNaaBlock(datasetCount) {
    const iim = '\x1c\x02\x19\x00\x00'.repeat(datasetCount);
    return '8BIM\x04\x04\x00\x00' + getByteStringFromNumber(iim.length, 4) + iim;
}

// A PNG with a zTXt "Raw profile type iptc" chunk of datasetCount empty
// Keywords datasets.
function getPngWithCompressedEmptyKeywords(datasetCount) {
    const COMPRESSION_METHOD_DEFLATE = '\x00';
    const iptc = getEmptyKeywordsNaaBlock(datasetCount);
    const rawProfile = `\niptc\n${String(iptc.length).padStart(8, ' ')}\n${Buffer.from(iptc, 'latin1').toString('hex')}`;
    const compressedProfile = deflateSync(Buffer.from(rawProfile, 'latin1')).toString('latin1');
    return getPngWithChunks(getPngChunk('zTXt', 'Raw profile type iptc\x00' + COMPRESSION_METHOD_DEFLATE + compressedProfile));
}

// A JPEG whose APP13 segment holds datasetCount empty Keywords datasets.
function getJpegWithEmptyKeywords(datasetCount) {
    return '\xff\xd8' + getAppSegment('\xff\xed', 'Photoshop 3.0\x00' + getEmptyKeywordsNaaBlock(datasetCount)) + '\xff\xd9';
}

function getRawExifProfile(tiff) {
    const data = 'Exif\x00\x00' + tiff;
    return `\nexif\n${String(data.length).padStart(8, ' ')}\n${Buffer.from(data, 'latin1').toString('hex')}`;
}

function getPngWithChunks(...chunks) {
    const PNG_SIGNATURE = '\x89PNG\r\n\x1a\n';
    return PNG_SIGNATURE
        + getPngChunk('IHDR', getByteStringFromNumber(1, 4) + getByteStringFromNumber(1, 4) + '\x08\x02\x00\x00\x00')
        + chunks.join('')
        + getPngChunk('IEND', '');
}

// A PNG with a tEXt Comment chunk before (or after) an IDAT chunk of PNG_IDAT_LENGTH bytes.
function getPngWithLargeIdat({textAfterIdat = false, withIend = true} = {}) {
    const text = getPngChunk('tEXt', 'Comment\x00hello');
    const idat = getPaddingChunk(PNG_IDAT_LENGTH);
    const png = textAfterIdat ? getPngWithChunks(idat, text) : getPngWithChunks(text, idat);
    return withIend ? png : png.slice(0, -PNG_IEND_CHUNK_LENGTH);
}

function expectSameResultAsFullParse(tags, fullBuffer) {
    const {metadataRange: {start, end, complete, blocks}, ...groups} = tags;
    const {metadataRange: fullRange, ...fullGroups} = ExifReader.load(fullBuffer, {expanded: true, includeOffsets: true});
    expect(groups).to.deep.equal(fullGroups);
    expect({start, end, complete, blocks}).to.deep.equal({
        start: fullRange.start,
        end: fullRange.end,
        complete: fullRange.complete,
        blocks: fullRange.blocks
    });
}

// Large enough that 4 times it exceeds the 1 MiB decompressed value allowance.
const DECOMPRESSED_EXIF_SIZE = 320 * 1024;
const MAX_DECOMPRESSED_VALUE_ALLOWANCE = 1024 * 1024;
const DECOMPRESSED_EXIF_TAG_COUNT = 8;

function getLargeValueTiff(length) {
    let entries = '';
    for (let i = 0; i < DECOMPRESSED_EXIF_TAG_COUNT; i++) {
        entries += getIfdEntry(0x7000 + i, IFD_TYPE_BYTE, length, getByteStringFromNumber(0, 4));
    }
    const tiff = 'MM\x00\x2a' + getByteStringFromNumber(8, 4)
        + getByteStringFromNumber(DECOMPRESSED_EXIF_TAG_COUNT, 2)
        + entries
        + getByteStringFromNumber(0, 4);
    return tiff + '\x00'.repeat(length - tiff.length);
}

const APPLICATION_NOTES_LENGTH = 4000;
const IFD_TYPE_RATIONAL = 5;

// A TIFF block whose 0th IFD holds a zero-filled BYTE ApplicationNotes and a
// pointer to an Exif IFD whose RATIONAL ExposureTime of 1/250 is stored after it.
function getApplicationNotesThenExposureTimeTiff() {
    const IFD0_OFFSET = 8;
    const EXIF_IFD_OFFSET = IFD0_OFFSET + 2 + 2 * 12 + 4;
    const APPLICATION_NOTES_OFFSET = EXIF_IFD_OFFSET + 2 + 12 + 4;
    const EXPOSURE_TIME_OFFSET = APPLICATION_NOTES_OFFSET + APPLICATION_NOTES_LENGTH;
    return 'MM\x00\x2a' + getByteStringFromNumber(IFD0_OFFSET, 4)
        + getByteStringFromNumber(2, 2)
        + getIfdEntry(0x02bc, IFD_TYPE_BYTE, APPLICATION_NOTES_LENGTH, getByteStringFromNumber(APPLICATION_NOTES_OFFSET, 4))
        + getIfdEntry(0x8769, IFD_TYPE_LONG, 1, getByteStringFromNumber(EXIF_IFD_OFFSET, 4))
        + getByteStringFromNumber(0, 4)
        + getByteStringFromNumber(1, 2)
        + getIfdEntry(0x829a, IFD_TYPE_RATIONAL, 1, getByteStringFromNumber(EXPOSURE_TIME_OFFSET, 4))
        + getByteStringFromNumber(0, 4)
        + '\x00'.repeat(APPLICATION_NOTES_LENGTH)
        + getByteStringFromNumber(1, 4) + getByteStringFromNumber(250, 4);
}

// A TIFF block whose 0th IFD holds only an ApplicationNotes tag, its value
// stored after the IFD.
function getApplicationNotesTiff(type, count, value) {
    const IFD0_OFFSET = 8;
    const VALUE_OFFSET = IFD0_OFFSET + 2 + 12 + 4;
    return 'MM\x00\x2a' + getByteStringFromNumber(IFD0_OFFSET, 4)
        + getByteStringFromNumber(1, 2)
        + getIfdEntry(0x02bc, type, count, getByteStringFromNumber(VALUE_OFFSET, 4))
        + getByteStringFromNumber(0, 4)
        + value;
}

function getPngChunk(type, data) {
    const UNCHECKED_CRC = getByteStringFromNumber(0, 4);
    return getByteStringFromNumber(data.length, 4) + type + data + UNCHECKED_CRC;
}

// A JPEG XL container whose only metadata is a brob box holding Exif.
function getJxlWithBrobExif() {
    return getJxlWithBrob('Exif', 'BROTLI_EXIF_DATA');
}

// A JPEG XL container whose only metadata is one brob box. The box header
// declares boxLength, which can differ from the bytes that follow it.
function getJxlWithBrob(originalType, compressedData, boxLength = 8 + originalType.length + compressedData.length) {
    const JXL_SIGNATURE = '\x00\x00\x00\x0CJXL \x0D\x0A\x87\x0A';
    const FTYP_BOX = '\x00\x00\x00\x14ftypjxl \x00\x00\x00\x00jxl ';
    return JXL_SIGNATURE + FTYP_BOX + getByteStringFromNumber(boxLength, 4) + 'brob' + originalType + compressedData;
}
