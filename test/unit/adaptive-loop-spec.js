/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {adaptiveLoop, bufferByteLength} from '../../src/adaptive-loop.js';
import {swapProperties} from './test-utils.js';

const INITIAL_LENGTH = 128 * 1024;
const UNSUPPORTED_MESSAGE = 'length: "auto" could not locate metadata in this file '
    + '(no metadata blocks found after reading the file — e.g. plain TIFF, '
    + 'bare JPEG XL codestream, or a file with no recognizable metadata).';
const TIFF_LITTLE_ENDIAN = [0x49, 0x49, 0x2a, 0x00];
const TIFF_BIG_ENDIAN = [0x4d, 0x4d, 0x00, 0x2a];
const JXL_CODESTREAM = [0xff, 0x0a];
const JXL_CONTAINER = [0x00, 0x00, 0x00, 0x0c, 0x4a, 0x58, 0x4c, 0x20, 0x0d, 0x0a, 0x87, 0x0a];
// An 'ftyp' box of 24 bytes with the major brand 'heic'.
const ISO_BMFF = [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63];

describe('adaptive-loop', () => {
    describe('adaptiveLoop', () => {
        let restore;

        afterEach(() => {
            if (restore) {
                restore();
                restore = undefined;
            }
        });

        it('should parse the bytes read and attach buffer, fetched and requests', async () => {
            const file = createFile(INITIAL_LENGTH * 4);
            const parsed = [];

            const tags = await adaptiveLoop({
                readRange: file.readRange,
                parse: (buffer) => {
                    parsed.push(buffer);
                    return {metadataRange: {end: 100, complete: true}};
                },
                concat,
                sliceToEnd
            });

            expect(file.reads).to.deep.equal([[0, INITIAL_LENGTH, {totalSize: undefined}]]);
            expect(parsed).to.have.lengthOf(1);
            expect(parsed[0].byteLength).to.equal(INITIAL_LENGTH);
            expect(tags.metadataRange.fetched).to.equal(INITIAL_LENGTH);
            expect(tags.metadataRange.requests).to.equal(1);
            expect(Array.from(new Uint8Array(tags.metadataRange.buffer))).to.deep.equal(file.bytesOf(0, 100));
        });

        it('should resolve what parse resolves', async () => {
            const file = createFile(1000);
            const parsed = {metadataRange: {end: 10, complete: true}};

            const tags = await adaptiveLoop({readRange: file.readRange, parse: () => Promise.resolve(parsed), concat, sliceToEnd});

            expect(tags).to.equal(parsed);
        });

        it('should use the concat and sliceToEnd it is given', async () => {
            const file = createFile(INITIAL_LENGTH * 4);
            const concatCalls = [];
            const sliceCalls = [];

            const tags = await adaptiveLoop({
                readRange: file.readRange,
                parse: (buffer) => ({metadataRange: {end: INITIAL_LENGTH + 10, complete: buffer.joined === 2}}),
                concat: (a, b) => {
                    concatCalls.push([a, b]);
                    const joined = concat(a, b);
                    joined.joined = concatCalls.length;
                    return joined;
                },
                sliceToEnd: (buffer, end) => {
                    sliceCalls.push([buffer, end]);
                    return 'sliced';
                }
            });

            expect(concatCalls).to.have.lengthOf(2);
            expect(concatCalls[0][0]).to.equal(null);
            expect(file.reads.map((read) => read.slice(0, 2))).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, INITIAL_LENGTH * 2]]);
            expect(file.reads[1][2]).to.deep.equal({totalSize: INITIAL_LENGTH * 4});
            expect(sliceCalls).to.have.lengthOf(1);
            expect(sliceCalls[0][1]).to.equal(INITIAL_LENGTH + 10);
            expect(sliceCalls[0][0].byteLength).to.equal(INITIAL_LENGTH * 2);
            expect(tags.metadataRange.buffer).to.equal('sliced');
            expect(tags.metadataRange.requests).to.equal(2);
        });

        it('should fall back to a full read on a 416 to the first read', async () => {
            const file = createFile(5000);
            const reads = [];
            const readRange = (start, end, context) => {
                reads.push([start, end, context]);
                if (reads.length === 1) {
                    return Promise.resolve({buffer: new ArrayBuffer(0), totalSize: undefined, status: 416});
                }
                return Promise.resolve({buffer: file.slice(0, 5000), totalSize: 5000, status: 200});
            };

            const tags = await adaptiveLoop({readRange, parse: () => ({metadataRange: {end: 40, complete: true}}), concat, sliceToEnd});

            expect(reads).to.deep.equal([[0, INITIAL_LENGTH, {totalSize: undefined}], [0, Infinity, {totalSize: undefined}]]);
            expect(tags.metadataRange.fetched).to.equal(5000);
            expect(tags.metadataRange.requests).to.equal(2);
            expect(tags.metadataRange.buffer.byteLength).to.equal(40);
        });

        it('should reject after a 416 fallback that finds no metadata', async () => {
            let calls = 0;
            const readRange = () => {
                calls++;
                if (calls === 1) {
                    return Promise.resolve({buffer: new ArrayBuffer(0), totalSize: undefined, status: 416});
                }
                return Promise.resolve({buffer: new ArrayBuffer(10), totalSize: undefined, status: 200});
            };

            const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
        });

        it('should replace the buffer when a server answers a later range with the whole file', async () => {
            const file = createFile(INITIAL_LENGTH * 3);
            const reads = [];
            const readRange = (start, end) => {
                reads.push([start, end]);
                if (start === 0) {
                    return Promise.resolve({buffer: file.slice(0, end), totalSize: undefined, status: 206});
                }
                return Promise.resolve({buffer: file.slice(0, file.size), totalSize: file.size, status: 200});
            };
            const parsed = [];

            const tags = await adaptiveLoop({
                readRange,
                parse: (buffer) => {
                    parsed.push(buffer.byteLength);
                    return {metadataRange: {end: INITIAL_LENGTH + 5, complete: buffer.byteLength > INITIAL_LENGTH}};
                },
                concat,
                sliceToEnd
            });

            expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, INITIAL_LENGTH * 2]]);
            expect(parsed).to.deep.equal([INITIAL_LENGTH, INITIAL_LENGTH * 3]);
            expect(tags.metadataRange.fetched).to.equal(INITIAL_LENGTH * 3);
            expect(Array.from(new Uint8Array(tags.metadataRange.buffer))).to.deep.equal(file.bytesOf(0, INITIAL_LENGTH + 5));
        });

        it('should take a 200 shorter than the read as the whole file when it gives no size', async () => {
            const file = createFile(1000);
            const reads = [];
            const readRange = (start, end) => {
                reads.push([start, end]);
                return Promise.resolve({buffer: file.slice(0, 1000), totalSize: undefined, status: 200});
            };

            const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
            expect(reads).to.deep.equal([[0, INITIAL_LENGTH]]);
        });

        it('should not take a 200 as long as the read as the whole file', async () => {
            const reads = [];
            const readRange = (start, end) => {
                reads.push([start, end]);
                const size = end === Infinity ? 10 : end - start;
                return Promise.resolve({buffer: new ArrayBuffer(size), totalSize: undefined, status: start === 0 ? 200 : 206});
            };

            const tags = await adaptiveLoop({
                readRange,
                parse: (buffer) => ({metadataRange: {end: 50, complete: buffer.byteLength > INITIAL_LENGTH}}),
                concat,
                sliceToEnd
            });

            expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, INITIAL_LENGTH * 2]]);
            expect(tags.metadataRange.fetched).to.equal(INITIAL_LENGTH * 2);
        });

        it('should confirm the end of the file when a later read answers 416', async () => {
            const file = createFile(INITIAL_LENGTH + 100);
            const reads = [];
            const readRange = (start, end, context) => {
                reads.push([start, end, context]);
                if (start === 0) {
                    return Promise.resolve({buffer: file.slice(0, end), totalSize: undefined, status: 206});
                }
                if (end !== Infinity) {
                    return Promise.resolve({buffer: new ArrayBuffer(0), totalSize: undefined, status: 416});
                }
                return Promise.resolve({buffer: file.slice(start, file.size), totalSize: undefined, status: 206});
            };

            const tags = await adaptiveLoop({
                readRange,
                parse: (buffer) => ({metadataRange: {end: INITIAL_LENGTH + 50, complete: buffer.byteLength >= INITIAL_LENGTH + 50}}),
                concat,
                sliceToEnd
            });

            expect(reads).to.deep.equal([
                [0, INITIAL_LENGTH, {totalSize: undefined}],
                [INITIAL_LENGTH, INITIAL_LENGTH * 2, {totalSize: undefined}],
                [INITIAL_LENGTH, Infinity, {totalSize: undefined}]
            ]);
            expect(tags.metadataRange.fetched).to.equal(INITIAL_LENGTH + 100);
            expect(tags.metadataRange.requests).to.equal(3);
        });

        it('should stop at the bytes read when the read to the end also answers 416', async () => {
            const reads = [];
            const readRange = (start, end) => {
                reads.push([start, end]);
                if (start === 0) {
                    return Promise.resolve({buffer: new ArrayBuffer(end), totalSize: undefined, status: 206});
                }
                return Promise.resolve({buffer: new ArrayBuffer(0), totalSize: undefined, status: 416});
            };

            const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
            expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, INITIAL_LENGTH * 2], [INITIAL_LENGTH, Infinity]]);
        });

        it('should read to the end of the file once the iteration cap is reached', async () => {
            const warnings = [];
            restore = swapProperties(console, {warn: (message) => warnings.push(message)});
            const reads = [];
            const readRange = (start, end) => {
                reads.push([start, end]);
                const size = end === Infinity ? 7 : end - start;
                return Promise.resolve({buffer: new ArrayBuffer(size), totalSize: undefined, status: 206});
            };

            const tags = await adaptiveLoop({
                readRange,
                parse: (buffer) => ({metadataRange: {end: buffer.byteLength + 1, complete: false}}),
                concat,
                sliceToEnd
            });

            expect(reads).to.deep.equal([
                [0, INITIAL_LENGTH],
                [INITIAL_LENGTH, INITIAL_LENGTH * 2],
                [INITIAL_LENGTH * 2, INITIAL_LENGTH * 4],
                [INITIAL_LENGTH * 4, INITIAL_LENGTH * 8],
                [INITIAL_LENGTH * 8, Infinity]
            ]);
            expect(warnings).to.deep.equal(['ExifReader: length:"auto" did not converge in 4 iterations; falling back to full read.']);
            expect(tags.metadataRange.fetched).to.equal(INITIAL_LENGTH * 8 + 7);
            expect(tags.metadataRange.requests).to.equal(5);
        });

        it('should read up to the known size once the iteration cap is reached', async () => {
            restore = swapProperties(console, {warn: () => undefined});
            const file = createFile(INITIAL_LENGTH * 10);

            const tags = await adaptiveLoop({
                readRange: file.readRange,
                parse: (buffer) => ({metadataRange: {end: buffer.byteLength + 1, complete: false}}),
                concat,
                sliceToEnd
            });

            expect(file.reads[file.reads.length - 1].slice(0, 2)).to.deep.equal([INITIAL_LENGTH * 8, INITIAL_LENGTH * 10]);
            expect(tags.metadataRange.fetched).to.equal(INITIAL_LENGTH * 10);
        });

        it('should reject when the fallback read finds no metadata', async () => {
            restore = swapProperties(console, {warn: () => undefined});
            const file = createFile(INITIAL_LENGTH * 10);
            let parses = 0;

            const error = await rejectionOf(adaptiveLoop({
                readRange: file.readRange,
                parse: (buffer) => {
                    parses++;
                    return parses <= 4 ? {metadataRange: {end: buffer.byteLength + 1, complete: false}} : {};
                },
                concat,
                sliceToEnd
            }));

            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
        });

        it('should reject when the whole file has been read and holds no metadata', async () => {
            const file = createFile(1000);

            const error = await rejectionOf(adaptiveLoop({readRange: file.readRange, parse: () => ({}), concat, sliceToEnd}));

            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
            expect(file.reads).to.have.lengthOf(1);
        });

        it('should jump to the end of a file of known size when no metadata was found yet', async () => {
            const file = createFile(INITIAL_LENGTH * 6);

            const tags = await adaptiveLoop({
                readRange: file.readRange,
                parse: (buffer) => (buffer.byteLength === file.size ? {metadataRange: {end: 5, complete: true}} : {}),
                concat,
                sliceToEnd
            });

            expect(file.reads.map((read) => read.slice(0, 2))).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, INITIAL_LENGTH * 6]]);
            expect(tags.metadataRange.requests).to.equal(2);
        });

        describe('with an open end', () => {
            const SIZE = INITIAL_LENGTH * 5;
            let warnings;

            beforeEach(() => {
                warnings = [];
                restore = swapProperties(console, {warn: (message) => warnings.push(message)});
            });

            it('should read the rest of a file of known size in one request', async () => {
                const file = createFile(SIZE);

                const tags = await adaptiveLoop({readRange: file.readRange, parse: parseUntilWhole, concat, sliceToEnd});

                expect(file.reads.map((read) => read.slice(0, 2))).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, SIZE]]);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(warnings).to.deep.equal([]);
            });

            it('should read the rest of a file with no total size in one request', async () => {
                const reads = [];
                const readRange = getReadRangeWithoutTotal(createFile(SIZE), reads);

                const tags = await adaptiveLoop({readRange, parse: parseUntilWhole, concat, sliceToEnd});

                expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, Infinity]]);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(warnings).to.deep.equal([]);
            });

            it('should stop at the known size of a file whose end never closes', async () => {
                const file = createFile(SIZE);

                const tags = await adaptiveLoop({readRange: file.readRange, parse: parseNeverClosed, concat, sliceToEnd});

                expect(file.reads.map((read) => read.slice(0, 2))).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, SIZE]]);
                expect(tags.metadataRange.requests).to.equal(2);
                expect(tags.metadataRange.complete).to.equal(false);
                expect(tags.metadataRange.fetched).to.equal(SIZE);
                expect(warnings).to.deep.equal([]);
            });

            it('should take an empty answer to an open-ended read as the end of a file with no total size', async () => {
                const reads = [];
                const readRange = getReadRangeWithoutTotal(createFile(SIZE), reads);

                const tags = await adaptiveLoop({readRange, parse: parseNeverClosed, concat, sliceToEnd});

                expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, Infinity], [SIZE, Infinity]]);
                expect(tags.metadataRange.requests).to.equal(3);
                expect(tags.metadataRange.complete).to.equal(false);
                expect(warnings).to.deep.equal([]);
            });

            it('should keep reading open-ended after an open-ended read and reject at the end of a file with no metadata', async () => {
                const reads = [];
                const readRange = getReadRangeWithoutTotal(createFile(SIZE), reads);

                const error = await rejectionOf(adaptiveLoop({readRange, parse: parseOpenUntilWhole, concat, sliceToEnd}));

                expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
                expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, Infinity], [SIZE, Infinity]]);
                expect(warnings).to.deep.equal([]);
            });

            it('should read open-ended once the range is gone and reject at the end of a file with no metadata', async () => {
                const reads = [];
                const readRange = getReadRangeWithoutTotal(createFile(SIZE), reads);
                const parse = (buffer) => (buffer.byteLength === SIZE ? {} : {metadataRange: {end: SIZE, complete: false}});

                const error = await rejectionOf(adaptiveLoop({readRange, parse, concat, sliceToEnd}));

                expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
                expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, SIZE], [SIZE, Infinity]]);
                expect(warnings).to.deep.equal([]);
            });

            function parseUntilWhole(buffer) {
                return buffer.byteLength === SIZE ? {metadataRange: {end: 58, complete: true}} : parseNeverClosed();
            }

            function parseOpenUntilWhole(buffer) {
                return buffer.byteLength === SIZE ? {} : parseNeverClosed();
            }

            function parseNeverClosed() {
                return {metadataRange: {end: Infinity, complete: false}};
            }

            function getReadRangeWithoutTotal(file, reads) {
                return (start, end) => {
                    reads.push([start, end]);
                    return Promise.resolve({buffer: file.slice(start, end), totalSize: undefined, status: 206});
                };
            }
        });

        [
            {name: 'a little-endian TIFF', signature: TIFF_LITTLE_ENDIAN},
            {name: 'a big-endian TIFF', signature: TIFF_BIG_ENDIAN},
            {name: 'a bare JPEG XL codestream', signature: JXL_CODESTREAM}
        ].forEach(({name, signature}) => {
            it(`should reject ${name} after the first read when no metadata was found`, async () => {
                const file = createFile(INITIAL_LENGTH * 6, signature);

                const error = await rejectionOf(adaptiveLoop({readRange: file.readRange, parse: () => ({}), concat, sliceToEnd}));

                expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
                expect(file.reads).to.deep.equal([[0, INITIAL_LENGTH, {totalSize: undefined}]]);
            });
        });

        it('should reject a TIFF after the first read when the file size is unknown', async () => {
            const file = createFile(INITIAL_LENGTH * 6, TIFF_LITTLE_ENDIAN);
            const reads = [];
            const readRange = (start, end) => {
                reads.push([start, end]);
                return Promise.resolve({buffer: file.slice(start, end), totalSize: undefined, status: 206});
            };

            const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
            expect(reads).to.deep.equal([[0, INITIAL_LENGTH]]);
        });

        it('should look for the TIFF signature in the bytes of a view, not at the start of its backing buffer', async () => {
            const backing = Buffer.alloc(INITIAL_LENGTH + 64);
            const view = backing.subarray(64);
            view.set(TIFF_LITTLE_ENDIAN);
            const reads = [];
            const readRange = (start, end) => {
                reads.push([start, end]);
                return Promise.resolve({buffer: view, totalSize: INITIAL_LENGTH * 6, status: 206});
            };

            const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

            expect(view.byteOffset).to.not.equal(0);
            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
            expect(reads).to.deep.equal([[0, INITIAL_LENGTH]]);
        });

        [
            {name: 'an ISO BMFF file', signature: ISO_BMFF},
            {name: 'a JPEG XL container', signature: JXL_CONTAINER},
            {name: 'a file starting II without the rest of a TIFF header', signature: [0x49, 0x49, 0x00, 0x2a]},
            {name: 'a file starting MM without the rest of a TIFF header', signature: [0x4d, 0x4d, 0x2a, 0x00]}
        ].forEach(({name, signature}) => {
            it(`should read on to the end of ${name} whose metadata is not in the first read`, async () => {
                const file = createFile(INITIAL_LENGTH * 6, signature);

                const tags = await adaptiveLoop({
                    readRange: file.readRange,
                    parse: (buffer) => (buffer.byteLength === file.size ? {metadataRange: {end: 5, complete: true}} : {}),
                    concat,
                    sliceToEnd
                });

                expect(file.reads.map((read) => read.slice(0, 2))).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, INITIAL_LENGTH * 6]]);
                expect(tags.metadataRange.requests).to.equal(2);
            });
        });

        it('should follow a metadataRange whatever the file starts with', async () => {
            const file = createFile(INITIAL_LENGTH * 6, TIFF_LITTLE_ENDIAN);

            const tags = await adaptiveLoop({
                readRange: file.readRange,
                parse: (buffer) => ({metadataRange: {end: INITIAL_LENGTH + 10, complete: buffer.byteLength > INITIAL_LENGTH}}),
                concat,
                sliceToEnd
            });

            expect(file.reads.map((read) => read.slice(0, 2))).to.deep.equal([[0, INITIAL_LENGTH], [INITIAL_LENGTH, INITIAL_LENGTH * 2]]);
            expect(tags.metadataRange.complete).to.equal(true);
        });

        [
            {name: '1 byte of a TIFF header', bytes: TIFF_LITTLE_ENDIAN.slice(0, 1)},
            {name: '3 bytes of a TIFF header', bytes: TIFF_LITTLE_ENDIAN.slice(0, 3)},
            {name: '1 byte of a JPEG XL codestream signature', bytes: JXL_CODESTREAM.slice(0, 1)}
        ].forEach(({name, bytes}) => {
            it(`should read on after a first read of ${name} when the file size is unknown`, async () => {
                const reads = [];
                const readRange = (start, end) => {
                    reads.push([start, end]);
                    return Promise.resolve({buffer: new Uint8Array(start === 0 ? bytes : []).buffer, totalSize: undefined, status: 206});
                };

                const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

                expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
                expect(reads).to.deep.equal([[0, INITIAL_LENGTH], [bytes.length, bytes.length * 2], [bytes.length, Infinity]]);
            });
        });

        [
            {name: 'a TIFF header', signature: TIFF_LITTLE_ENDIAN},
            {name: 'a JPEG XL codestream signature', signature: JXL_CODESTREAM}
        ].forEach(({name, signature}) => {
            it(`should reject after a first read that is exactly ${name}`, async () => {
                const reads = [];
                const readRange = (start, end) => {
                    reads.push([start, end]);
                    return Promise.resolve({buffer: new Uint8Array(signature).buffer, totalSize: undefined, status: 206});
                };

                const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

                expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
                expect(reads).to.deep.equal([[0, INITIAL_LENGTH]]);
            });
        });

        it('should reject when the first read gives no buffer and no size', async () => {
            const readRange = () => Promise.resolve({buffer: null, totalSize: undefined, status: 206});

            const error = await rejectionOf(adaptiveLoop({readRange, parse: () => ({}), concat, sliceToEnd}));

            expect(error.message).to.equal(UNSUPPORTED_MESSAGE);
        });

        it('should keep an incomplete range when the whole file has been read', async () => {
            const file = createFile(1000);

            const tags = await adaptiveLoop({
                readRange: file.readRange,
                parse: () => ({metadataRange: {end: 2000, complete: false}}),
                concat,
                sliceToEnd
            });

            expect(tags.metadataRange.complete).to.equal(false);
            expect(tags.metadataRange.fetched).to.equal(1000);
            expect(file.reads).to.have.lengthOf(1);
        });
    });

    describe('bufferByteLength', () => {
        it('should give the byte length of a buffer or view', () => {
            expect(bufferByteLength(new ArrayBuffer(3))).to.equal(3);
            expect(bufferByteLength(new Uint8Array(5))).to.equal(5);
        });

        it('should give the length of an array-like with no byteLength', () => {
            expect(bufferByteLength({length: 4})).to.equal(4);
        });

        it('should give 0 for a nullish or shapeless value', () => {
            expect(bufferByteLength(null)).to.equal(0);
            expect(bufferByteLength(undefined)).to.equal(0);
            expect(bufferByteLength({})).to.equal(0);
        });
    });
});

function createFile(size, signature = []) {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
        bytes[i] = i % 251;
    }
    bytes.set(signature);
    const reads = [];
    return {
        size,
        reads,
        readRange(start, end, context) {
            reads.push([start, end, context]);
            const stop = Math.min(end, size);
            return Promise.resolve({buffer: bytes.slice(start, stop).buffer, totalSize: size, status: 206});
        },
        slice(start, end) {
            return bytes.slice(start, end).buffer;
        },
        bytesOf(start, end) {
            return Array.from(bytes.subarray(start, end));
        }
    };
}

function concat(a, b) {
    if (!a) {
        return b;
    }
    const out = new Uint8Array(a.byteLength + b.byteLength);
    out.set(new Uint8Array(a), 0);
    out.set(new Uint8Array(b), a.byteLength);
    return out.buffer;
}

function sliceToEnd(buffer, end) {
    return buffer.slice(0, end);
}

async function rejectionOf(promise) {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error('Expected the promise to reject');
}
