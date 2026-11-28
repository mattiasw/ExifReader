/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';
import {DOMParser} from '@xmldom/xmldom';
import {loadFromFile} from '../../../../src/composable/io/file.js';
import {createReader} from '../../../../src/composable/core.js';
import {allFormats} from '../../../../src/composable/formats.js';
import {allGroups} from '../../../../src/composable/groups.js';
import ExifReader from '../../../../src/exif-reader.js';
import NodeRequire from '../../../../src/node-require.js';
import {swapProperties} from '../../test-utils.js';

const IMAGES_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'fixtures', 'images');
const JPEG_PATH = path.resolve(IMAGES_PATH, 'test.jpg');
const JPEG_BYTES = fs.readFileSync(JPEG_PATH);
const AUTO_OPTIONS = {length: 'auto', includeOffsets: true};
const EQUIVALENCE_FIXTURES = ['test.jpg', 'test-iptc.jpg', 'test.png', 'test.heic'];

describe('composable io loadFromFile', function () {
    this.timeout(20000);

    const domParser = new DOMParser();
    const reader = createReader({formats: allFormats, groups: allGroups, domParser});
    let restore;
    let tempDir;

    before(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exifreader-io-file-'));
    });

    after(() => {
        fs.rmSync(tempDir, {recursive: true, force: true});
    });

    afterEach(() => {
        if (restore) {
            restore();
            restore = undefined;
        }
    });

    it('should read a string path whole', async () => {
        expect(await loadFromFile(reader, JPEG_PATH)).to.deep.equal(await reader.load(JPEG_BYTES));
    });

    it('should read a file: URL', async () => {
        expect(await loadFromFile(reader, pathToFileURL(JPEG_PATH))).to.deep.equal(await reader.load(JPEG_BYTES));
    });

    it('should read only the first bytes of a numeric length', async () => {
        const loads = [];
        const recordingReader = {load: (buffer, options) => {
            loads.push(buffer);
            return reader.load(buffer, options);
        }};

        const tags = await loadFromFile(recordingReader, JPEG_PATH, {length: 2000.5});

        expect(loads[0].byteLength).to.equal(2000);
        expect(tags).to.deep.equal(await reader.load(JPEG_BYTES.subarray(0, 2000)));
    });

    it('should read a file whole through a slice of its size, not through the Blob itself', async () => {
        // In Node, arrayBuffer() of the Blob of a FIFO blocks the thread; a slice of that Blob does not.
        const slices = [];
        const blob = {
            size: JPEG_BYTES.length,
            arrayBuffer: () => Promise.reject(new Error('read through the Blob itself')),
            slice(start, end) {
                slices.push([start, end]);
                return new Blob([JPEG_BYTES.subarray(start, end)]);
            }
        };
        restore = swapProperties(NodeRequire, {builtin: () => ({openAsBlob: () => Promise.resolve(blob)})});

        const tags = await loadFromFile(reader, 'photo.jpg');

        expect(slices).to.deep.equal([[0, JPEG_BYTES.length]]);
        expect(tags).to.deep.equal(await reader.load(JPEG_BYTES));
    });

    it('should give flat tags with expanded: false', async () => {
        expect(await loadFromFile(reader, JPEG_PATH, {expanded: false})).to.deep.equal(await reader.load(JPEG_BYTES, {expanded: false}));
    });

    it('should read the metadata bytes for length: "auto"', async () => {
        const tags = await loadFromFile(reader, JPEG_PATH, AUTO_OPTIONS);

        expect(tags.metadataRange.requests).to.equal(1);
        expect(tags.metadataRange.fetched).to.equal(JPEG_BYTES.length);
        expect(tags.metadataRange.buffer).to.be.an.instanceof(ArrayBuffer);
    });

    it('should read to the end of a file past the first length: "auto" read', async () => {
        const filePath = path.resolve(tempDir, 'padded.jpg');
        const padded = Buffer.concat([JPEG_BYTES, Buffer.alloc(300 * 1024)]);
        fs.writeFileSync(filePath, padded);
        const reads = [];
        const sizedReader = {load: (buffer) => {
            reads.push(buffer.byteLength);
            return Promise.resolve({metadataRange: {start: 0, end: padded.length, complete: buffer.byteLength === padded.length}});
        }};

        const tags = await loadFromFile(sizedReader, filePath, AUTO_OPTIONS);

        expect(reads).to.deep.equal([128 * 1024, padded.length]);
        expect(tags.metadataRange.fetched).to.equal(padded.length);
        expect(tags.metadataRange.requests).to.equal(2);
        expect(Buffer.from(tags.metadataRange.buffer).equals(padded)).to.equal(true);
    });

    it('should read the size of the file into the readRange result', async () => {
        const filePath = path.resolve(tempDir, 'endless.jpg');
        const bytes = Buffer.concat([JPEG_BYTES, Buffer.alloc(200 * 1024)]);
        fs.writeFileSync(filePath, bytes);
        const reads = [];
        const neverCompleteReader = {load: (buffer) => {
            reads.push(buffer.byteLength);
            return Promise.resolve({metadataRange: {start: 0, end: 10, complete: false}});
        }};

        const tags = await loadFromFile(neverCompleteReader, filePath, AUTO_OPTIONS);

        // A known size stops the loop at the end of the file, with no read past it.
        expect(reads).to.deep.equal([128 * 1024, bytes.length]);
        expect(tags.metadataRange.requests).to.equal(2);
    });

    it('should read to the size of the Blob when the length: "auto" loop reads to the end', async () => {
        // A Blob of a file that became shorter than its size, so a read finds no byte and the loop reads to the end.
        const slices = [];
        const blob = {
            size: 1000,
            slice(start, end) {
                slices.push([start, end]);
                return new Blob([new Uint8Array(Math.max(0, Math.min(end, 100) - start))]);
            }
        };
        restore = swapProperties(NodeRequire, {builtin: () => ({openAsBlob: () => Promise.resolve(blob)})});
        const incompleteReader = {load: () => Promise.resolve({metadataRange: {start: 0, end: 150, complete: false}})};

        const tags = await loadFromFile(incompleteReader, 'shrunk.jpg', AUTO_OPTIONS);

        expect(slices).to.deep.equal([[0, 128 * 1024], [100, 200], [100, 1000]]);
        expect(tags.metadataRange.fetched).to.equal(100);
    });

    it('should reject a missing file with a message that names the path, and the error of fs as its cause', async () => {
        const missingPath = path.resolve(tempDir, 'missing.jpg');

        const error = await rejectionOf(loadFromFile(reader, missingPath));

        // Node 24 throws ERR_INVALID_ARG_VALUE from openAsBlob for a missing file.
        expect(error).to.be.an.instanceof(Error);
        expect(error.cause.code).to.be.a('string');
        expect(error.message).to.equal(`loadFromFile: could not open '${missingPath}': ${error.cause.message}`);
    });

    it('should reject a directory', async () => {
        const error = await rejectionOf(loadFromFile(reader, tempDir));

        expect(error).to.be.an.instanceof(Error);
    });

    it('should reject an empty file with the rejection of reader.load', async () => {
        const filePath = path.resolve(tempDir, 'empty.jpg');
        fs.writeFileSync(filePath, Buffer.alloc(0));
        const expected = await rejectionOf(reader.load(new ArrayBuffer(0)));

        const error = await rejectionOf(loadFromFile(reader, filePath));

        expect(error.message).to.equal(expected.message);
    });

    [
        ['an http: URL', new URL('http://example.test/a.jpg'), 'loadFromFile: http: URLs are not files: read them with loadFromUrl from exifreader/io'],
        ['a data: URL', new URL('data:image/jpeg;base64,/9j/'), 'loadFromFile: data: URLs are not files: read them with loadFromUrl from exifreader/io'],
        ['a number', 42, 'loadFromFile: path must be a string or a file: URL'],
        ['undefined', undefined, 'loadFromFile: path must be a string or a file: URL'],
        ['null', null, 'loadFromFile: path must be a string or a file: URL'],
        ['an object that is no URL', {}, 'loadFromFile: path must be a string or a file: URL'],
        ['an array holding a file: URL', [pathToFileURL(JPEG_PATH).href], 'loadFromFile: path must be a string or a file: URL'],
        ['an object whose string is a file: URL', {toString: () => pathToFileURL(JPEG_PATH).href}, 'loadFromFile: path must be a string or a file: URL']
    ].forEach(([description, filePath, message]) => {
        it(`should reject ${description} without throwing`, async () => {
            let result;

            expect(() => {
                result = loadFromFile(reader, filePath);
            }).to.not.throw();
            const error = await rejectionOf(result);

            expect(error).to.be.an.instanceof(TypeError);
            expect(error.message).to.equal(message);
        });
    });

    it('should give fs.openAsBlob its own URL for a URL path, and a string path unchanged', async () => {
        const opened = [];
        restore = swapProperties(NodeRequire, {builtin: () => ({openAsBlob: (filePath) => {
            opened.push(filePath);
            return Promise.resolve(new Blob([JPEG_BYTES]));
        }})});
        const fileUrl = pathToFileURL(JPEG_PATH);

        await loadFromFile(reader, fileUrl);
        await loadFromFile(reader, 'relative/test.jpg');

        expect(opened[0]).to.be.an.instanceof(URL);
        expect(opened[0]).to.not.equal(fileUrl);
        expect(opened[0].href).to.equal(fileUrl.href);
        expect(opened[1]).to.equal('relative/test.jpg');
    });

    it('should check a URL path once, and open the URL that was checked', async () => {
        const opened = [];
        restore = swapProperties(NodeRequire, {builtin: () => ({openAsBlob: (filePath) => {
            opened.push(filePath);
            return Promise.resolve(new Blob([JPEG_BYTES]));
        }})});
        let calls = 0;
        class ChangingUrl extends URL {
            toString() {
                calls++;
                return calls === 1 ? 'file:///images/test.jpg' : 'http://example.test/a.jpg';
            }
        }

        await loadFromFile(reader, new ChangingUrl('file:///images/test.jpg'));

        expect(calls).to.equal(1);
        expect(opened[0].href).to.equal('file:///images/test.jpg');
    });

    it('should reject with a rejection, not a throw, when fs.openAsBlob throws', async () => {
        const thrown = new TypeError('bad path');
        restore = swapProperties(NodeRequire, {builtin: () => ({openAsBlob: () => {
            throw thrown;
        }})});

        const error = await rejectionOf(loadFromFile(reader, 'a.jpg'));

        expect(error.message).to.equal('loadFromFile: could not open \'a.jpg\': bad path');
        expect(error.cause).to.equal(thrown);
    });

    it('should name a file: URL as its href when fs.openAsBlob rejects', async () => {
        const rejected = new Error('gone');
        restore = swapProperties(NodeRequire, {builtin: () => ({openAsBlob: () => Promise.reject(rejected)})});

        const error = await rejectionOf(loadFromFile(reader, new URL('file:///images/test.jpg')));

        expect(error.message).to.equal('loadFromFile: could not open \'file:///images/test.jpg\': gone');
        expect(error.cause).to.equal(rejected);
    });

    it('should leave out the reason when fs.openAsBlob fails with something that is not an Error', async () => {
        restore = swapProperties(NodeRequire, {builtin: () => ({openAsBlob: () => Promise.reject('gone')})});

        const error = await rejectionOf(loadFromFile(reader, 'a.jpg'));

        expect(error.message).to.equal('loadFromFile: could not open \'a.jpg\'');
        expect(error.cause).to.equal('gone');
    });

    it('should reject where there is no fs', async () => {
        const names = [];
        restore = swapProperties(NodeRequire, {builtin: (name) => {
            names.push(name);
            return undefined;
        }});

        const error = await rejectionOf(loadFromFile(reader, JPEG_PATH));

        expect(error.message).to.equal('Node file system support is not available.');
        expect(names).to.deep.equal(['fs']);
    });

    it('should reject where fs has no openAsBlob, naming the Node versions that have it', async () => {
        restore = swapProperties(NodeRequire, {builtin: () => ({readFile: () => undefined})});

        const error = await rejectionOf(loadFromFile(reader, JPEG_PATH));

        expect(error.message).to.equal('loadFromFile needs fs.openAsBlob: Node 22.17 or later on Node 22, or Node 24 or later');
    });

    it('should check the path before looking for fs', async () => {
        restore = swapProperties(NodeRequire, {builtin: () => undefined});

        const error = await rejectionOf(loadFromFile(reader, 42));

        expect(error.message).to.equal('loadFromFile: path must be a string or a file: URL');
    });

    it('should reject the fetch option, which is not its own, through reader.load', async () => {
        const error = await rejectionOf(loadFromFile(reader, JPEG_PATH, {fetch: () => undefined}));

        expect(error.message).to.equal('reader.load: unknown option \'fetch\'');
    });

    it('should reject a bad reader and bad options without throwing', async () => {
        let readerResult;
        let optionsResult;

        expect(() => {
            readerResult = loadFromFile({load: 1}, JPEG_PATH);
            optionsResult = loadFromFile(reader, JPEG_PATH, 1);
        }).to.not.throw();

        expect((await rejectionOf(readerResult)).message).to.equal('loadFromFile: reader must be a reader made by createReader');
        expect((await rejectionOf(optionsResult)).message).to.equal('loadFromFile: options must be an object');
    });

    describe('equivalence with ExifReader.load', () => {
        EQUIVALENCE_FIXTURES.forEach((fixture) => {
            it(`should give length: "auto" on ${fixture} the metadataRange fields of ExifReader.load, comparing the bytes of its Buffer`, async () => {
                const filePath = path.resolve(IMAGES_PATH, fixture);

                const tags = await loadFromFile(reader, filePath, AUTO_OPTIONS);
                const expected = await ExifReader.load(filePath, {length: 'auto', expanded: true, includeOffsets: true, domParser});

                expect(pickAutoFields(tags.metadataRange)).to.deep.equal(pickAutoFields(expected.metadataRange));
            });
        });

        it('should reject length: "auto" on test.tiff, which has no metadataRange, as ExifReader.load does', async () => {
            const filePath = path.resolve(IMAGES_PATH, 'test.tiff');

            const error = await rejectionOf(loadFromFile(reader, filePath, AUTO_OPTIONS));
            const expected = await rejectionOf(ExifReader.load(filePath, {length: 'auto', expanded: true, includeOffsets: true, domParser}));

            expect(error.message).to.equal(expected.message);
        });
    });
});

function pickAutoFields(metadataRange) {
    return {
        start: metadataRange.start,
        end: metadataRange.end,
        complete: metadataRange.complete,
        fetched: metadataRange.fetched,
        requests: metadataRange.requests,
        buffer: Array.from(new Uint8Array(metadataRange.buffer.buffer || metadataRange.buffer,
            metadataRange.buffer.byteOffset || 0, metadataRange.buffer.byteLength))
    };
}

function rejectionOf(promise) {
    return promise.then(
        () => {
            throw new Error('Expected a rejection.');
        },
        (error) => error
    );
}
