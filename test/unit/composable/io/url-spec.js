/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {DOMParser} from '@xmldom/xmldom';
import {loadFromUrl} from '../../../../src/composable/io/url.js';
import {createReader} from '../../../../src/composable/core.js';
import {allFormats, webp} from '../../../../src/composable/formats.js';
import {allGroups, exif} from '../../../../src/composable/groups.js';
import ExifReader from '../../../../src/exif-reader.js';
import {swapProperties} from '../../test-utils.js';
import {getPng, getTextChunk, getPaddingChunk} from '../../loadview-inventory-images.js';

const IMAGES_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'fixtures', 'images');
const JPEG_BYTES = fs.readFileSync(path.resolve(IMAGES_PATH, 'test.jpg'));
const TIFF_BYTES = fs.readFileSync(path.resolve(IMAGES_PATH, 'test.tiff'));
const HTTP_URL = 'http://example.test/images/test.jpg';
const AUTO_OPTIONS = {length: 'auto', includeOffsets: true};
const AUTO_UNSUPPORTED_MESSAGE = 'length: "auto" could not locate metadata in this file '
    + '(no metadata blocks found after reading the file — e.g. plain TIFF, '
    + 'bare JPEG XL codestream, or a file with no recognizable metadata).';
const FILE_URL_MESSAGE = 'loadFromUrl: a file: URL is read with loadFromFile from exifreader/io: pass it as a URL object,'
    + ' new URL(url), since a string there is a path';
const NO_GLOBAL_FETCH_MESSAGE = 'loadFromUrl: there is no global fetch: pass the fetch option';
const FETCH_OPTION_MESSAGE = 'loadFromUrl: the fetch option must be a function';
const MAX_BYTES_OPTION_MESSAGE = 'loadFromUrl: the maxBytes option must be a non-negative integer or Infinity';
const DEFAULT_MAX_BYTES = 128 * 1024 * 1024;
const HUGE_TOTAL = 1099511627776;
const EQUIVALENCE_FIXTURES = ['test.jpg', 'test-iptc.jpg', 'test.png', 'test.tiff', 'test.heic'];
const NUMERIC_LENGTHS = [1000, 131072];

describe('composable io loadFromUrl', function () {
    this.timeout(20000);

    const domParser = new DOMParser();
    const reader = createReader({formats: allFormats, groups: allGroups, domParser});
    let restores;

    beforeEach(() => {
        // Keeps every test off the network: only loopback, blob: and data: reach the real fetch.
        const realFetch = globalThis.fetch;
        restores = [swapProperties(globalThis, {fetch: (url, init) => {
            if (!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(String(url))) {
                return Promise.reject(new Error('Test fetch of a non-loopback URL: ' + url));
            }
            return realFetch(url, init);
        }})];
    });

    afterEach(() => {
        restores.reverse().forEach((restore) => restore());
    });

    function swap(target, replacement) {
        restores.push(swapProperties(target, replacement));
    }

    describe('schemes', () => {
        it('should fetch an http URL through the fetch option, detached, with only the method', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch});

            expect(stub.calls).to.deep.equal([{url: HTTP_URL, init: {method: 'GET'}, self: undefined}]);
            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should fetch an https URL through the fetch option', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            const tags = await loadFromUrl(reader, 'https://example.test/a.jpg', {fetch: stub.fetch});

            expect(stub.calls.map((call) => call.url)).to.deep.equal(['https://example.test/a.jpg']);
            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should fetch a blob: URL with the global fetch', async () => {
            const blobUrl = URL.createObjectURL(new Blob([JPEG_BYTES]));
            restores.push(() => URL.revokeObjectURL(blobUrl));

            const tags = await loadFromUrl(reader, blobUrl);

            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should fetch a blob: URL with ranges for length: "auto"', async function () {
            if (!(await globalFetchServesBlobRanges())) {
                this.skip();
            }
            const blobUrl = URL.createObjectURL(new Blob([JPEG_BYTES]));
            restores.push(() => URL.revokeObjectURL(blobUrl));

            const tags = await loadFromUrl(reader, blobUrl, AUTO_OPTIONS);

            expect(tags.metadataRange.requests).to.equal(1);
            expect(tags.metadataRange.fetched).to.equal(JPEG_BYTES.length);
        });

        it('should send a blob: URL through the fetch option', async () => {
            const blobUrl = URL.createObjectURL(new Blob([JPEG_BYTES]));
            restores.push(() => URL.revokeObjectURL(blobUrl));
            const stub = createFetchStub(JPEG_BYTES);

            await loadFromUrl(reader, blobUrl, {fetch: stub.fetch});

            expect(stub.calls.map((call) => call.url)).to.deep.equal([blobUrl]);
        });

        it('should decode a base64 data: URL with percent escapes and a fragment, without fetching it', async () => {
            const stub = createFetchStub(JPEG_BYTES);
            const base64 = JPEG_BYTES.toString('base64').replace(/\//g, '%2F').replace(/\+/g, '%2b');
            const dataUrl = 'data:image/jpeg;base64,' + base64 + '#a,fragment';

            const tags = await loadFromUrl(reader, dataUrl, {fetch: stub.fetch});

            expect(stub.calls).to.deep.equal([]);
            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should percent-decode a data: URL without base64', async () => {
            const dataUrl = 'data:image/jpeg,' + Array.from(JPEG_BYTES, (byte) => '%' + byte.toString(16).padStart(2, '0')).join('');

            const tags = await loadFromUrl(reader, dataUrl);

            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should parse the whole data: URL whatever a numeric length says', async () => {
            const tags = await loadFromUrl(reader, toDataUrl(JPEG_BYTES), {length: 10});

            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should give length: "auto" on a data: URL the fields of ExifReader.load', async () => {
            const dataUrl = toDataUrl(JPEG_BYTES);

            const tags = await loadFromUrl(reader, dataUrl, AUTO_OPTIONS);
            const expected = await ExifReader.load(dataUrl, {length: 'auto', expanded: true, includeOffsets: true, domParser});

            expect(pickAutoFields(tags.metadataRange)).to.deep.equal(pickAutoFields(expected.metadataRange));
            expect(tags.metadataRange.requests).to.equal(0);
            expect(tags.metadataRange.buffer).to.be.an.instanceof(ArrayBuffer);
        });

        it('should reject length: "auto" on a data: URL with no metadata', async () => {
            const error = await rejectionOf(loadFromUrl(reader, toDataUrl(TIFF_BYTES), AUTO_OPTIONS));

            expect(error.message).to.equal('loadFromUrl: length: "auto" found no metadata in the data: URL');
        });

        [
            ['no comma', 'data:image/jpeg;base64'],
            ['its only comma in the fragment', 'data:image/jpeg;base64#,/9j/']
        ].forEach(([description, dataUrl]) => {
            it(`should reject a data: URL with ${description}`, async () => {
                const error = await rejectionOf(loadFromUrl(reader, dataUrl));

                expect(error).to.be.an.instanceof(TypeError);
                expect(error.message).to.equal('loadFromUrl: the data: URL has no comma');
            });
        });

        it('should reject a base64 data: URL where there is no atob', async () => {
            swap(globalThis, {atob: undefined});

            const error = await rejectionOf(loadFromUrl(reader, toDataUrl(JPEG_BYTES)));

            expect(error.message).to.equal('loadFromUrl: decoding a base64 data: URL needs atob');
        });

        [
            'data:image/jpeg;BASE64,QUJD',
            'data:;Base64,QUJD',
            'data:image/jpeg; base64,QUJD',
            'data:image/jpeg;base64 ,QUJD',
            'data:image/jpeg;base64,QUJD',
            'data:image/jpeg;base64;x=y,QUJD',
            'data:image/jpeg;base64x,QUJD',
            'data:image/jpeg,QUJD'
        ].forEach((dataUrl) => {
            it(`should decode ${dataUrl} to the bytes fetch gives`, async () => {
                const bytesReader = {load: (buffer) => Promise.resolve(Array.from(new Uint8Array(buffer)))};

                const bytes = await loadFromUrl(bytesReader, dataUrl);

                expect(bytes).to.deep.equal(Array.from(new Uint8Array(await (await fetch(dataUrl)).arrayBuffer())));
            });
        });

        [
            ['a file: URL', 'file:///images/test.jpg'],
            ['an uppercase FILE: URL', 'FILE:///images/test.jpg'],
            ['a file: URL object', new URL('file:///images/test.jpg')]
        ].forEach(([description, url]) => {
            it(`should reject ${description}, pointing to loadFromFile`, async () => {
                const stub = createFetchStub(JPEG_BYTES);

                const error = await rejectionOf(loadFromUrl(reader, url, {fetch: stub.fetch}));

                expect(error).to.be.an.instanceof(TypeError);
                expect(error.message).to.equal(FILE_URL_MESSAGE);
                expect(stub.calls).to.deep.equal([]);
            });
        });

        [
            ['ftp:', 'ftp://example.test/a.jpg'],
            ['javascript:', 'javascript:alert(1)'],
            ['about:', 'about:blank']
        ].forEach(([protocol, url]) => {
            it(`should reject an ${protocol} URL, naming the four schemes`, async () => {
                const stub = createFetchStub(JPEG_BYTES);

                const error = await rejectionOf(loadFromUrl(reader, url, {fetch: stub.fetch}));

                expect(error).to.be.an.instanceof(TypeError);
                expect(error.message).to.equal(`loadFromUrl: unsupported URL scheme ${protocol} (use an http:, https:, blob: or data: URL)`);
                expect(stub.calls).to.deep.equal([]);
            });
        });
    });

    describe('URL resolution', () => {
        it('should fetch the URL the parser normalises an uppercase scheme and leading spaces to', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            await loadFromUrl(reader, '  HTTP://Example.TEST/a/../b.jpg', {fetch: stub.fetch});

            expect(stub.calls.map((call) => call.url)).to.deep.equal(['http://example.test/b.jpg']);
        });

        it('should take a URL object', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            await loadFromUrl(reader, new URL(HTTP_URL), {fetch: stub.fetch});

            expect(stub.calls.map((call) => call.url)).to.deep.equal([HTTP_URL]);
        });

        it('should resolve a relative URL as Request does', async () => {
            const stub = createFetchStub(JPEG_BYTES);
            swap(globalThis, {Request: class {
                constructor(url) {
                    this.url = new URL(url, 'http://example.test/page/').href;
                }
            }});

            await loadFromUrl(reader, 'images/test.jpg', {fetch: stub.fetch});

            expect(stub.calls.map((call) => call.url)).to.deep.equal(['http://example.test/page/images/test.jpg']);
        });

        it('should resolve with URL where there is no Request', async () => {
            const stub = createFetchStub(JPEG_BYTES);
            swap(globalThis, {Request: undefined});

            await loadFromUrl(reader, 'HTTP://Example.TEST/a/../b.jpg', {fetch: stub.fetch});

            expect(stub.calls.map((call) => call.url)).to.deep.equal(['http://example.test/b.jpg']);
        });

        it('should reject a relative URL with no base, with Request\'s error', async () => {
            const error = await rejectionOf(loadFromUrl(reader, '/images/test.jpg', {fetch: createFetchStub(JPEG_BYTES).fetch}));

            expect(error).to.be.an.instanceof(TypeError);
            expect(error.message).to.include('/images/test.jpg');
        });

        it('should reject with what Request throws', async () => {
            const thrown = new TypeError('from Request');
            swap(globalThis, {Request: class {
                constructor() {
                    throw thrown;
                }
            }});

            const error = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: createFetchStub(JPEG_BYTES).fetch}));

            expect(error).to.equal(thrown);
        });

        it('should reject with what URL throws where there is no Request', async () => {
            swap(globalThis, {Request: undefined});

            const error = await rejectionOf(loadFromUrl(reader, '/images/test.jpg', {fetch: createFetchStub(JPEG_BYTES).fetch}));

            expect(error).to.be.an.instanceof(TypeError);
            expect(error.code).to.equal('ERR_INVALID_URL');
        });

        it('should reject a URL with credentials, as fetch does', async () => {
            const error = await rejectionOf(loadFromUrl(reader, 'http://user:secret@example.test/a.jpg', {fetch: createFetchStub(JPEG_BYTES).fetch}));

            expect(error).to.be.an.instanceof(TypeError);
        });

        it('should turn the URL into a string once and fetch that string', async () => {
            const stub = createFetchStub(JPEG_BYTES);
            let calls = 0;
            const url = {
                toString() {
                    calls++;
                    return calls === 1 ? HTTP_URL : 'file:///etc/passwd';
                }
            };

            await loadFromUrl(reader, url, {fetch: stub.fetch});

            expect(calls).to.equal(1);
            expect(stub.calls.map((call) => call.url)).to.deep.equal([HTTP_URL]);
        });

        it('should reject a URL whose toString throws, without throwing', async () => {
            const thrown = new Error('no string');
            let result;

            expect(() => {
                result = loadFromUrl(reader, {toString: () => {
                    throw thrown;
                }});
            }).to.not.throw();

            expect(await rejectionOf(result)).to.equal(thrown);
        });
    });

    describe('arguments', () => {
        [
            ['a bad reader', () => loadFromUrl(undefined, HTTP_URL), 'loadFromUrl: reader must be a reader made by createReader'],
            ['bad options', () => loadFromUrl(reader, HTTP_URL, 'options'), 'loadFromUrl: options must be an object'],
            ['a bad length', () => loadFromUrl(reader, HTTP_URL, {length: -1}), 'The length option must be a finite non-negative number or "auto".'],
            ['length: "auto" without includeOffsets', () => loadFromUrl(reader, HTTP_URL, {length: 'auto'}),
                'loadFromUrl: length: "auto" needs includeOffsets: true, and expanded true or left out'],
            ['a bad fetch option', () => loadFromUrl(reader, HTTP_URL, {fetch: null}), FETCH_OPTION_MESSAGE],
            ['an unsupported scheme', () => loadFromUrl(reader, 'ftp://example.test/a.jpg'),
                'loadFromUrl: unsupported URL scheme ftp: (use an http:, https:, blob: or data: URL)']
        ].forEach(([description, call, message]) => {
            it(`should reject ${description} without throwing`, async () => {
                let result;

                expect(() => {
                    result = call();
                }).to.not.throw();

                expect((await rejectionOf(result)).message).to.equal(message);
            });
        });

        it('should check the fetch option before the URL', async () => {
            const error = await rejectionOf(loadFromUrl(reader, 'ftp://example.test/a.jpg', {fetch: 'fetch'}));

            expect(error.message).to.equal(FETCH_OPTION_MESSAGE);
        });

        it('should reject an option reader.load refuses, after the read', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            const error = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, async: true}));

            expect(error.message).to.equal('reader.load: the async option is not supported: load always returns a Promise');
            expect(stub.calls).to.have.lengthOf(1);
        });

        it('should give flat tags with expanded: false', async () => {
            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: createFetchStub(JPEG_BYTES).fetch, expanded: false});

            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES, {expanded: false}));
        });

        it('should reject with reader.load\'s rejection for an empty body', async () => {
            const expected = await rejectionOf(reader.load(new ArrayBuffer(0)));

            const error = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: createFetchStub(new Uint8Array(0)).fetch}));

            expect(error.message).to.equal(expected.message);
        });
    });

    describe('the fetch option', () => {
        [
            ['null', null],
            ['a string', 'fetch'],
            ['an object', {}]
        ].forEach(([description, fetchOption]) => {
            it(`should reject a fetch option that is ${description}, also for a data: URL`, async () => {
                const httpError = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: fetchOption}));
                const dataError = await rejectionOf(loadFromUrl(reader, toDataUrl(JPEG_BYTES), {fetch: fetchOption}));

                expect(httpError).to.be.an.instanceof(TypeError);
                expect(httpError.message).to.equal(FETCH_OPTION_MESSAGE);
                expect(dataError.message).to.equal(FETCH_OPTION_MESSAGE);
            });
        });

        it('should take a fetch option of undefined as not given', async () => {
            const stub = createFetchStub(JPEG_BYTES);
            swap(globalThis, {fetch: stub.fetch});

            await loadFromUrl(reader, HTTP_URL, {fetch: undefined});

            expect(stub.calls).to.have.lengthOf(1);
        });

        it('should look the global fetch up at call time', async () => {
            const stub = createFetchStub(JPEG_BYTES);
            swap(globalThis, {fetch: stub.fetch});

            await loadFromUrl(reader, HTTP_URL);

            expect(stub.calls).to.deep.equal([{url: HTTP_URL, init: {method: 'GET'}, self: undefined}]);
        });

        it('should honour a getter fetch option, read once, and not forward it', async () => {
            const stub = createFetchStub(JPEG_BYTES);
            let reads = 0;
            const options = {
                get fetch() {
                    reads++;
                    return reads === 1 ? stub.fetch : undefined;
                }
            };

            await loadFromUrl(reader, HTTP_URL, options);

            expect(stub.calls).to.have.lengthOf(1);
        });

        it('should honour a non-enumerable and an inherited fetch option', async () => {
            const hiddenStub = createFetchStub(JPEG_BYTES);
            const inheritedStub = createFetchStub(JPEG_BYTES);

            await loadFromUrl(reader, HTTP_URL, Object.defineProperty({}, 'fetch', {value: hiddenStub.fetch, enumerable: false}));
            await loadFromUrl(reader, HTTP_URL, Object.create({fetch: inheritedStub.fetch}));

            expect(hiddenStub.calls).to.have.lengthOf(1);
            expect(inheritedStub.calls).to.have.lengthOf(1);
        });

        it('should reject an http URL with no fetch option and no global fetch, and still decode a data: URL', async () => {
            swap(globalThis, {fetch: undefined});

            const error = await rejectionOf(loadFromUrl(reader, HTTP_URL));
            const tags = await loadFromUrl(reader, toDataUrl(JPEG_BYTES));

            expect(error.message).to.equal(NO_GLOBAL_FETCH_MESSAGE);
            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should send every length: "auto" request through the fetch option, detached, with its range', async () => {
            const stub = createFetchStub(createWebp(400000));

            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, length: 'auto', includeOffsets: true});

            expect(stub.calls).to.deep.equal([
                {url: HTTP_URL, init: {method: 'GET', headers: {range: 'bytes=0-131071'}}, self: undefined},
                {url: HTTP_URL, init: {method: 'GET', headers: {range: 'bytes=131072-400077'}}, self: undefined}
            ]);
            expect(tags.metadataRange.requests).to.equal(2);
        });
    });

    describe('HTTP', () => {
        it('should read the first bytes of a numeric length with a range header', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, length: 2000});

            expect(stub.calls.map((call) => call.init)).to.deep.equal([{method: 'GET', headers: {range: 'bytes=0-1999'}}]);
            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES.subarray(0, 2000)));
        });

        it('should cut the body of a server that ignores Range to a numeric length', async () => {
            const stub = createFetchStub(JPEG_BYTES, {ignoresRange: true});

            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, length: 2000});

            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES.subarray(0, 2000)));
        });

        it('should make no request for a length of 0', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, length: 0}));

            expect(stub.calls).to.deep.equal([]);
        });

        it('should reject a non-2xx answer with its status', async () => {
            const stub = createFetchStub(JPEG_BYTES, {status: 404, statusText: 'Not Found'});

            const error = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch}));

            expect(error.message).to.equal('Could not fetch file: 404 Not Found');
        });

        it('should fall back to a full read on a 416 to the first length: "auto" read', async () => {
            const stub = createFetchStub(JPEG_BYTES, {refusesRange: true});

            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, length: 'auto', includeOffsets: true});

            expect(stub.calls.map((call) => call.init)).to.deep.equal([
                {method: 'GET', headers: {range: 'bytes=0-131071'}},
                {method: 'GET'}
            ]);
            expect(tags.metadataRange.requests).to.equal(2);
            expect(tags.metadataRange.fetched).to.equal(JPEG_BYTES.length);
        });

        it('should replace the bytes read when a server answers a later range with the whole file', async () => {
            const webpBytes = createWebp(400000);
            const stub = createFetchStub(webpBytes, {ignoresLaterRanges: true});
            const webpReader = createReader({formats: [webp], groups: [exif]});

            const tags = await loadFromUrl(webpReader, HTTP_URL, {fetch: stub.fetch, length: 'auto', includeOffsets: true});

            expect(stub.calls).to.have.lengthOf(2);
            expect(tags.metadataRange.fetched).to.equal(webpBytes.length);
            expect(tags.exif.Make.description).to.equal('Abc');
        });

        it('should read a WebP with a 400000-byte VP8 chunk before EXIF in 2 requests for length: "auto"', async () => {
            const webpBytes = createWebp(400000);
            const stub = createFetchStub(webpBytes);
            const webpReader = createReader({formats: [webp], groups: [exif]});

            const tags = await loadFromUrl(webpReader, HTTP_URL, {fetch: stub.fetch, length: 'auto', includeOffsets: true});

            expect(stub.calls.map((call) => call.init.headers.range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-400077']);
            expect(tags.metadataRange.requests).to.equal(2);
            expect(tags.exif.Make.description).to.equal('Abc');
        });

        it('should read a PNG without IEND in 3 requests for length: "auto" from a server that sends no total size', async () => {
            const IEND_CHUNK_LENGTH = 12;
            const bytes = Buffer.from(getPng(getTextChunk('Comment', 'hello'), getPaddingChunk(1024 * 1024)), 'latin1')
                .subarray(0, -IEND_CHUNK_LENGTH);
            const stub = createScriptedFetch((range) => {
                const [, first, last] = /^bytes=(\d+)-(\d*)$/.exec(range);
                const start = Number(first);
                if (start >= bytes.length) {
                    return new Response(null, {status: 416});
                }
                const end = last === '' ? bytes.length : Math.min(Number(last) + 1, bytes.length);
                return new Response(bytes.subarray(start, end), {status: 206, headers: {'content-range': `bytes ${start}-${end - 1}/*`}});
            });

            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS});

            expect(stub.ranges).to.deep.equal(['bytes=0-131071', 'bytes=131072-', `bytes=${bytes.length}-`]);
            expect(tags.metadataRange.complete).to.equal(false);
            expect(tags.metadataRange.end).to.equal(Infinity);
        });
    });

    describe('the maxBytes option', () => {
        const emptyReader = {load: () => Promise.resolve({})};
        const completeReader = {load: () => Promise.resolve({metadataRange: {start: 0, end: 10, complete: true}})};
        const sizeReader = {load: (buffer) => Promise.resolve({size: buffer.byteLength})};

        [
            ['-1', -1],
            ['1.5', 1.5],
            ['NaN', NaN],
            ['-Infinity', -Infinity],
            ['a string', '1024'],
            ['null', null],
            ['a BigInt', 1n],
            ['a Number object', new Number(5)]
        ].forEach(([description, maxBytes]) => {
            it(`should reject a maxBytes option that is ${description}, also for a data: URL, without a request`, async () => {
                const stub = createFetchStub(JPEG_BYTES);

                const httpError = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, maxBytes}));
                const dataError = await rejectionOf(loadFromUrl(reader, toDataUrl(JPEG_BYTES), {maxBytes}));

                expect(httpError).to.be.an.instanceof(TypeError);
                expect(httpError.message).to.equal(MAX_BYTES_OPTION_MESSAGE);
                expect(dataError).to.be.an.instanceof(TypeError);
                expect(dataError.message).to.equal(MAX_BYTES_OPTION_MESSAGE);
                expect(stub.calls).to.deep.equal([]);
            });
        });

        it('should check the fetch option before maxBytes, and maxBytes before the URL', async () => {
            const fetchError = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: 'fetch', maxBytes: -1}));
            const schemeError = await rejectionOf(loadFromUrl(reader, 'ftp://example.test/a.jpg', {maxBytes: -1}));
            const relativeError = await rejectionOf(loadFromUrl(reader, 'a.jpg', {maxBytes: -1}));

            expect(fetchError.message).to.equal(FETCH_OPTION_MESSAGE);
            expect(schemeError.message).to.equal(MAX_BYTES_OPTION_MESSAGE);
            expect(relativeError.message).to.equal(MAX_BYTES_OPTION_MESSAGE);
        });

        it('should not forward maxBytes to reader.load', async () => {
            const seen = [];
            const recordingReader = {load: (buffer, options) => {
                seen.push(options);
                return Promise.resolve({});
            }};

            await loadFromUrl(recordingReader, HTTP_URL, {fetch: createFetchStub(JPEG_BYTES).fetch, maxBytes: 100000});

            expect(seen).to.deep.equal([{}]);
        });

        [
            ['no maxBytes', {}],
            ['maxBytes: undefined', {maxBytes: undefined}]
        ].forEach(([description, maxBytesOption]) => {
            it(`should read at most 128 MiB with length: "auto" for ${description}`, async () => {
                const stub = createScriptedFetch((range, count) => {
                    if (count === 1) {
                        return partialResponse(131072, `bytes 0-131071/${HUGE_TOTAL}`);
                    }
                    return Promise.reject(new Error('the second request'));
                });

                const error = await rejectionOf(loadFromUrl(emptyReader, HTTP_URL, {
                    fetch: stub.fetch, ...AUTO_OPTIONS, ...maxBytesOption
                }));

                expect(error.message).to.equal('the second request');
                expect(stub.ranges).to.deep.equal(['bytes=0-131071', `bytes=131072-${DEFAULT_MAX_BYTES - 1}`]);
            });
        });

        it('should reject a whole-file read of a larger file without reading the stream to its end', async () => {
            const body = createCountingStream(10000, 1000);
            const stub = createScriptedFetch(() => new Response(body.stream, {status: 200}));

            const error = await rejectionOf(loadFromUrl(sizeReader, HTTP_URL, {fetch: stub.fetch, maxBytes: 4096}));

            expect(error).to.not.be.an.instanceof(TypeError);
            expect(error.message).to.equal(maxBytesMessage(4096));
            expect(stub.ranges).to.deep.equal([undefined]);
            expect(body.state.cancelled).to.equal(true);
            expect(body.state.pulled).to.be.below(10000);
        });

        it('should reject with length: "auto" when the read to the end after four rounds gets more', async () => {
            swap(console, {warn: () => undefined});
            const stub = createScriptedFetch((range) => {
                const start = Number(/^bytes=(\d+)-/.exec(range)[1]);
                const size = /-$/.test(range) ? 5000 : 100;
                return partialResponse(size, `bytes ${start}-${start + size - 1}/*`);
            });

            const error = await rejectionOf(loadFromUrl(emptyReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 4096}));

            expect(error.message).to.equal(maxBytesMessage(4096));
            expect(stub.ranges).to.deep.equal(['bytes=0-4095', 'bytes=100-199', 'bytes=200-399', 'bytes=300-599', 'bytes=400-']);
        });

        it('should stop at maxBytes with length: "auto" when the server gives a huge total, with no request past it', async () => {
            const stub = createScriptedFetch((range, count) => {
                if (count === 1) {
                    return partialResponse(131072, `bytes 0-131071/${HUGE_TOTAL}`);
                }
                return partialResponse(68928, `bytes 131072-199999/${HUGE_TOTAL}`);
            });

            const error = await rejectionOf(loadFromUrl(emptyReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 200000}));

            expect(error.message).to.equal(maxBytesMessage(200000));
            expect(stub.ranges).to.deep.equal(['bytes=0-131071', 'bytes=131072-199999']);
        });

        it('should reject with length: "auto" a PNG whose IEND lies past maxBytes, after one read up to maxBytes', async () => {
            const bytes = Buffer.from(getPng(getTextChunk('Comment', 'hello'), getPaddingChunk(2 * 1024 * 1024)), 'latin1');
            const stub = createFetchStub(bytes);

            const error = await rejectionOf(loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 1500000}));

            expect(error.message).to.equal(maxBytesMessage(1500000));
            expect(stub.calls.map((call) => call.init.headers.range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-1499999']);
        });

        it('should reject with length: "auto" when a 206 sends more than maxBytes', async () => {
            const stub = createScriptedFetch(() => partialResponse(131072, 'bytes 0-131071/300000'));

            const error = await rejectionOf(loadFromUrl(completeReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 100000}));

            expect(error.message).to.equal(maxBytesMessage(100000));
            expect(stub.ranges).to.deep.equal(['bytes=0-99999']);
        });

        it('should reject with length: "auto" when a 200 to the first read runs past maxBytes', async () => {
            const stub = createScriptedFetch(() => new Response(new Uint8Array(10000), {status: 200}));

            const error = await rejectionOf(loadFromUrl(completeReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 4096}));

            expect(error.message).to.equal(maxBytesMessage(4096));
            expect(stub.ranges).to.deep.equal(['bytes=0-4095']);
        });

        it('should reject with length: "auto" when a later read gets a 200 of more than maxBytes', async () => {
            const stub = createScriptedFetch((range, count) => {
                if (count === 1) {
                    return partialResponse(131072, 'bytes 0-131071/300000');
                }
                return new Response(new Uint8Array(300000), {status: 200});
            });

            const error = await rejectionOf(loadFromUrl(createEndReader(150000), HTTP_URL, {
                fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 200000
            }));

            expect(error.message).to.equal(maxBytesMessage(200000));
            expect(stub.ranges).to.deep.equal(['bytes=0-131071', 'bytes=131072-199999']);
        });

        it('should reject with length: "auto" when a later 206 brings the bytes held past maxBytes', async () => {
            const stub = createScriptedFetch((range, count) => {
                if (count === 1) {
                    return partialResponse(131072, 'bytes 0-131071/300000');
                }
                return partialResponse(100000, 'bytes 131072-231071/300000');
            });

            const error = await rejectionOf(loadFromUrl(createEndReader(150000), HTTP_URL, {
                fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 200000
            }));

            expect(error.message).to.equal(maxBytesMessage(200000));
            expect(stub.ranges).to.deep.equal(['bytes=0-131071', 'bytes=131072-199999']);
        });

        it('should resolve with length: "auto" when a later read gets a 200 of a whole file within maxBytes', async () => {
            const stub = createFetchStub(new Uint8Array(180000), {ignoresLaterRanges: true});

            const tags = await loadFromUrl(createEndReader(150000), HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 200000});

            expect(stub.calls.map((call) => call.init.headers.range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-179999']);
            expect(tags.metadataRange.fetched).to.equal(180000);
            expect(tags.metadataRange.complete).to.equal(true);
        });

        it('should clamp a NaN metadata end to maxBytes and not read a 200 to its end', async () => {
            const body = createCountingStream(300000, 10000);
            const nanReader = {load: () => Promise.resolve({metadataRange: {start: 0, end: NaN, complete: false}})};
            const stub = createScriptedFetch((range, count) => {
                if (count === 1) {
                    return partialResponse(131072, 'bytes 0-131071/300000');
                }
                return new Response(body.stream, {status: 200});
            });

            const error = await rejectionOf(loadFromUrl(nanReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 200000}));

            expect(error.message).to.equal(maxBytesMessage(200000));
            expect(stub.ranges).to.deep.equal(['bytes=0-131071', 'bytes=131072-199999']);
            expect(body.state.cancelled).to.equal(true);
            expect(body.state.pulled).to.be.below(300000);
        });

        it('should not read a 200 to its end when the loop asks for a fractional end', async () => {
            const body = createCountingStream(300000, 10000);
            const fractionReader = {load: () => Promise.resolve({metadataRange: {start: 0, end: 263000.5, complete: false}})};
            const stub = createScriptedFetch((range, count) => {
                if (count === 1) {
                    return partialResponse(131072, 'bytes 0-131071/*');
                }
                return new Response(body.stream, {status: 200});
            });

            const error = await rejectionOf(loadFromUrl(fractionReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 265000}));

            expect(error.message).to.equal(maxBytesMessage(265000));
            expect(stub.ranges).to.deep.equal(['bytes=0-131071', 'bytes=131072-262999.5']);
            expect(body.state.cancelled).to.equal(true);
            expect(body.state.pulled).to.be.below(300000);
        });

        it('should keep the loop\'s own end of a 200 when that end is maxBytes', async () => {
            const stub = createScriptedFetch((range, count) => {
                if (count === 1) {
                    return partialResponse(131072, 'bytes 0-131071/200000');
                }
                return new Response(new Uint8Array(300000), {status: 200});
            });

            const tags = await loadFromUrl(createEndReader(150000), HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 200000});

            expect(stub.ranges).to.deep.equal(['bytes=0-131071', 'bytes=131072-199999']);
            expect(tags.metadataRange.fetched).to.equal(200000);
            expect(tags.metadataRange.complete).to.equal(true);
        });

        it('should reject with length: "auto" without a request for a maxBytes of 0', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            const error = await rejectionOf(loadFromUrl(completeReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 0}));

            expect(error.message).to.equal(maxBytesMessage(0));
            expect(stub.calls).to.deep.equal([]);
        });

        it('should resolve with length: "auto" when the metadata ends below maxBytes and the loop asked past it', async () => {
            const stub = createFetchStub(new Uint8Array(300000));

            const tags = await loadFromUrl(createEndReader(190000), HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 200000});

            expect(stub.calls.map((call) => call.init.headers.range)).to.deep.equal(['bytes=0-131071', 'bytes=131072-199999']);
            expect(tags.metadataRange.fetched).to.equal(200000);
            expect(tags.metadataRange.complete).to.equal(true);
        });

        it('should resolve a whole-file read of exactly maxBytes bytes', async () => {
            const stub = createFetchStub(new Uint8Array(4096));

            const tags = await loadFromUrl(sizeReader, HTTP_URL, {fetch: stub.fetch, maxBytes: 4096});

            expect(tags).to.deep.equal({size: 4096});
        });

        it('should resolve with length: "auto" when a 200 to the first read holds exactly maxBytes bytes', async () => {
            const stub = createFetchStub(new Uint8Array(4096), {ignoresRange: true});

            const tags = await loadFromUrl(completeReader, HTTP_URL, {fetch: stub.fetch, ...AUTO_OPTIONS, maxBytes: 4096});

            expect(stub.calls.map((call) => call.init.headers.range)).to.deep.equal(['bytes=0-4095']);
            expect(tags.metadataRange.fetched).to.equal(4096);
        });

        it('should read the whole file with maxBytes: Infinity', async () => {
            const stub = createFetchStub(new Uint8Array(300000));

            const tags = await loadFromUrl(sizeReader, HTTP_URL, {fetch: stub.fetch, maxBytes: Infinity});

            expect(tags).to.deep.equal({size: 300000});
        });

        it('should make the requests of no maxBytes with length: "auto" and maxBytes: Infinity', async () => {
            const webpBytes = createWebp(400000);
            const webpReader = createReader({formats: [webp], groups: [exif]});
            const withoutStub = createFetchStub(webpBytes);
            const infiniteStub = createFetchStub(webpBytes);

            const withoutTags = await loadFromUrl(webpReader, HTTP_URL, {fetch: withoutStub.fetch, ...AUTO_OPTIONS});
            const infiniteTags = await loadFromUrl(webpReader, HTTP_URL, {fetch: infiniteStub.fetch, ...AUTO_OPTIONS, maxBytes: Infinity});

            expect(infiniteStub.calls.map((call) => call.init)).to.deep.equal(withoutStub.calls.map((call) => call.init));
            expect(pickAutoFields(infiniteTags.metadataRange)).to.deep.equal(pickAutoFields(withoutTags.metadataRange));
        });

        it('should read a numeric length above maxBytes', async () => {
            const stub = createFetchStub(JPEG_BYTES);

            const tags = await loadFromUrl(reader, HTTP_URL, {fetch: stub.fetch, length: 2000, maxBytes: 1000});

            expect(stub.calls.map((call) => call.init)).to.deep.equal([{method: 'GET', headers: {range: 'bytes=0-1999'}}]);
            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES.subarray(0, 2000)));
        });

        it('should decode a data: URL larger than maxBytes', async () => {
            const tags = await loadFromUrl(reader, toDataUrl(JPEG_BYTES), {maxBytes: 10});

            expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
        });

        it('should read a file within maxBytes whole in the GET without a Range after a 416', async () => {
            const stub = createFetchStub(new Uint8Array(300000), {refusesRange: true});

            const tags = await loadFromUrl(completeReader, HTTP_URL, {fetch: stub.fetch, maxBytes: 300000, ...AUTO_OPTIONS});

            expect(stub.calls.map((call) => call.init)).to.deep.equal([
                {method: 'GET', headers: {range: 'bytes=0-131071'}},
                {method: 'GET'}
            ]);
            expect(tags.metadataRange.fetched).to.equal(300000);
        });

        it('should reject when the GET without a Range after a 416 sends more than maxBytes', async () => {
            const stub = createFetchStub(new Uint8Array(300000), {refusesRange: true});

            const error = await rejectionOf(loadFromUrl(completeReader, HTTP_URL, {fetch: stub.fetch, maxBytes: 299999, ...AUTO_OPTIONS}));

            expect(error.message).to.equal(maxBytesMessage(299999));
            expect(stub.calls.map((call) => call.init)).to.deep.equal([
                {method: 'GET', headers: {range: 'bytes=0-131071'}},
                {method: 'GET'}
            ]);
        });
    });

    describe('length: "auto" on a large TIFF over a loopback server', () => {
        const tiffBytes = Buffer.alloc(4 * 1024 * 1024);
        tiffBytes.write('II*\x00\x08\x00\x00\x00', 'latin1');
        let server;
        let url;
        let sentLengths;

        before(async () => {
            server = http.createServer((request, response) => sentLengths.push(serveBytes(tiffBytes, request, response)));
            await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
            url = `http://127.0.0.1:${server.address().port}/large.tiff`;
        });

        after(async () => {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        });

        it('should reject after one request for the first 131072 bytes', async () => {
            sentLengths = [];

            const error = await rejectionOf(loadFromUrl(reader, url, AUTO_OPTIONS));

            expect(error.message).to.equal(AUTO_UNSUPPORTED_MESSAGE);
            expect(sentLengths).to.deep.equal([131072]);
        });
    });

    describe('equivalence over a loopback server', () => {
        let server;
        let baseUrl;

        before(async () => {
            server = http.createServer(serveFixture);
            await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
            baseUrl = `http://127.0.0.1:${server.address().port}/`;
        });

        after(async () => {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        });

        EQUIVALENCE_FIXTURES.forEach((fixture) => {
            const bytes = fs.readFileSync(path.resolve(IMAGES_PATH, fixture));

            it(`should give the tags of reader.load for the whole of ${fixture}`, async () => {
                expect(await settle(loadFromUrl(reader, baseUrl + fixture))).to.deep.equal(await settle(reader.load(bytes)));
            });

            NUMERIC_LENGTHS.forEach((length) => {
                it(`should give the tags of reader.load for the first ${length} bytes of ${fixture}`, async () => {
                    expect(await settle(loadFromUrl(reader, baseUrl + fixture, {length})))
                        .to.deep.equal(await settle(reader.load(bytes.subarray(0, length))));
                });
            });

            if (fixture === 'test.tiff') {
                it('should reject length: "auto" on test.tiff, which has no metadataRange, as ExifReader.load does', async () => {
                    const error = await rejectionOf(loadFromUrl(reader, baseUrl + fixture, AUTO_OPTIONS));
                    const expected = await rejectionOf(ExifReader.load(baseUrl + fixture, {length: 'auto', expanded: true, includeOffsets: true, domParser}));

                    expect(error.message).to.equal(AUTO_UNSUPPORTED_MESSAGE);
                    expect(expected.message).to.equal(AUTO_UNSUPPORTED_MESSAGE);
                });
                return;
            }

            it(`should give length: "auto" on ${fixture} the metadataRange fields of ExifReader.load`, async () => {
                const tags = await loadFromUrl(reader, baseUrl + fixture, AUTO_OPTIONS);
                const expected = await ExifReader.load(baseUrl + fixture, {length: 'auto', expanded: true, includeOffsets: true, domParser});

                expect(pickAutoFields(tags.metadataRange)).to.deep.equal(pickAutoFields(expected.metadataRange));
                expect(tags.metadataRange.buffer).to.be.an.instanceof(ArrayBuffer);
            });
        });
    });
});

function serveFixture(request, response) {
    const fileName = decodeURIComponent(new URL(request.url, 'http://127.0.0.1/').pathname.slice(1));
    serveBytes(fs.readFileSync(path.resolve(IMAGES_PATH, fileName)), request, response);
}

// Answers a request for `bytes`, honouring Range, and returns the length of the body sent.
function serveBytes(bytes, request, response) {
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
    if (!range) {
        response.writeHead(200, {'content-length': bytes.length});
        response.end(bytes);
        return bytes.length;
    }
    const start = Number(range[1]);
    if (start >= bytes.length) {
        response.writeHead(416, {'content-range': `bytes */${bytes.length}`});
        response.end();
        return 0;
    }
    const end = range[2] === '' ? bytes.length : Math.min(Number(range[2]) + 1, bytes.length);
    response.writeHead(206, {'content-range': `bytes ${start}-${end - 1}/${bytes.length}`, 'content-length': end - start});
    response.end(bytes.subarray(start, end));
    return end - start;
}

// A fetch that serves `bytes` and honours Range, unless told otherwise.
function createFetchStub(bytes, {status, statusText, ignoresRange, ignoresLaterRanges, refusesRange} = {}) {
    const stub = {calls: []};
    stub.fetch = function (url, init) {
        stub.calls.push({url, init, self: this});
        if (status) {
            return Promise.resolve(new Response('error body', {status, statusText}));
        }
        const range = init.headers && /^bytes=(\d+)-(\d*)$/.exec(init.headers.range);
        if (!range || ignoresRange || (ignoresLaterRanges && Number(range[1]) > 0)) {
            return Promise.resolve(new Response(bytes, {status: 200, headers: {'content-length': String(bytes.length)}}));
        }
        if (refusesRange) {
            return Promise.resolve(new Response(null, {status: 416}));
        }
        const start = Number(range[1]);
        const end = range[2] === '' ? bytes.length : Math.min(Number(range[2]) + 1, bytes.length);
        return Promise.resolve(new Response(bytes.subarray(start, end), {
            status: 206,
            headers: {'content-range': `bytes ${start}-${end - 1}/${bytes.length}`}
        }));
    };
    return stub;
}

// A fetch whose `answer(range, count)` gives the response to each request; `ranges` records the Range headers.
function createScriptedFetch(answer) {
    const stub = {ranges: []};
    stub.fetch = (url, init) => {
        stub.ranges.push(init.headers ? init.headers.range : undefined);
        return Promise.resolve().then(() => answer(stub.ranges[stub.ranges.length - 1], stub.ranges.length));
    };
    return stub;
}

function partialResponse(size, contentRange) {
    return new Response(new Uint8Array(size), {status: 206, headers: {'content-range': contentRange}});
}

// A body of `size` bytes in `chunkSize` chunks that counts the bytes pulled from it and notes a cancel.
function createCountingStream(size, chunkSize) {
    const state = {pulled: 0, cancelled: false};
    const stream = new ReadableStream({
        pull(controller) {
            if (state.pulled >= size) {
                controller.close();
                return;
            }
            const length = Math.min(chunkSize, size - state.pulled);
            state.pulled += length;
            controller.enqueue(new Uint8Array(length));
        },
        cancel() {
            state.cancelled = true;
        }
    }, {highWaterMark: 0});
    return {stream, state};
}

// A reader whose metadata ends at `end` and is complete once the bytes read reach it.
function createEndReader(end) {
    return {load: (buffer) => Promise.resolve({metadataRange: {start: 0, end, complete: buffer.byteLength >= end}})};
}

function maxBytesMessage(limit) {
    return `loadFromUrl: reading the URL needs more than maxBytes (${limit} bytes); pass a larger maxBytes, or Infinity for no limit`;
}

// The fetch of Node 20 and 22 answers a ranged read of a blob: URL with one byte too few.
async function globalFetchServesBlobRanges() {
    const blobUrl = URL.createObjectURL(new Blob([new Uint8Array(2)]));
    try {
        const response = await fetch(blobUrl, {headers: {range: 'bytes=0-0'}});
        return (await response.arrayBuffer()).byteLength === 1;
    } finally {
        URL.revokeObjectURL(blobUrl);
    }
}

// A WebP whose EXIF chunk, holding a TIFF with one Make tag, follows a VP8 chunk of `vp8Size` bytes.
function createWebp(vp8Size) {
    const tiff = Buffer.alloc(26);
    tiff.write('II', 0, 'latin1');
    tiff.writeUInt16LE(42, 2);
    tiff.writeUInt32LE(8, 4);
    tiff.writeUInt16LE(1, 8);
    tiff.writeUInt16LE(0x010f, 10);
    tiff.writeUInt16LE(2, 12);
    tiff.writeUInt32LE(4, 14);
    tiff.write('Abc\0', 18, 'latin1');
    tiff.writeUInt32LE(0, 22);
    const vp8xFlags = Buffer.alloc(10);
    vp8xFlags[0] = 0x08;
    const body = Buffer.concat([
        createRiffChunk('VP8X', vp8xFlags),
        createRiffChunk('VP8 ', Buffer.alloc(vp8Size)),
        createRiffChunk('EXIF', Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]))
    ]);
    const header = Buffer.alloc(12);
    header.write('RIFF', 0, 'latin1');
    header.writeUInt32LE(4 + body.length, 4);
    header.write('WEBP', 8, 'latin1');
    return Buffer.concat([header, body]);
}

function createRiffChunk(id, content) {
    const chunk = Buffer.alloc(8 + content.length + (content.length % 2));
    chunk.write(id, 0, 'latin1');
    chunk.writeUInt32LE(content.length, 4);
    content.copy(chunk, 8);
    return chunk;
}

function toDataUrl(bytes) {
    return 'data:image/jpeg;base64,' + bytes.toString('base64');
}

function pickAutoFields(metadataRange) {
    return {
        start: metadataRange.start,
        end: metadataRange.end,
        complete: metadataRange.complete,
        fetched: metadataRange.fetched,
        requests: metadataRange.requests,
        buffer: Array.from(new Uint8Array(metadataRange.buffer))
    };
}

function settle(promise) {
    return promise.then((value) => ({value}), (error) => ({error: error.message}));
}

function rejectionOf(promise) {
    return promise.then(
        () => {
            throw new Error('Expected a rejection.');
        },
        (error) => error
    );
}
