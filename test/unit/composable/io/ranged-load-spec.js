/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {rangedLoad, concat, sliceToEnd} from '../../../../src/composable/io/ranged-load.js';

const NAME = 'loadFromTest';
const LENGTH_MESSAGE = 'The length option must be a finite non-negative number or "auto".';
const AUTO_MESSAGE = NAME + ': length: "auto" needs includeOffsets: true, and expanded true or left out';
const NO_METADATA_MESSAGE = 'no metadata in the test bytes';

describe('composable io ranged-load', () => {
    describe('rangedLoad', () => {
        it('should read the whole file for no length and pass the bytes to reader.load', async () => {
            const reader = createReader();
            const source = createSource(1000);

            const tags = await rangedLoad(NAME, reader, undefined, [], source.open);

            expect(source.reads).to.deep.equal([{start: 0}]);
            expect(reader.calls).to.have.lengthOf(1);
            expect(reader.calls[0].buffer.byteLength).to.equal(1000);
            expect(reader.calls[0].options).to.deep.equal({});
            expect(reader.calls[0].self).to.equal(reader);
            expect(tags).to.equal(reader.result);
        });

        it('should read the whole file for a null length', async () => {
            const source = createSource(1000);

            await rangedLoad(NAME, createReader(), {length: null}, [], source.open);

            expect(source.reads).to.deep.equal([{start: 0}]);
        });

        it('should read the first bytes of a length rounded down', async () => {
            const reader = createReader();
            const source = createSource(1000);

            await rangedLoad(NAME, reader, {length: 12.7}, [], source.open);

            expect(source.reads).to.deep.equal([{start: 0, end: 12, maxBytes: 12}]);
            expect(reader.calls[0].buffer.byteLength).to.equal(12);
        });

        it('should read no byte for a length of 0', async () => {
            const source = createSource(1000);

            await rangedLoad(NAME, createReader(), {length: 0}, [], source.open);

            expect(source.reads).to.deep.equal([{start: 0, end: 0, maxBytes: 0}]);
        });

        [
            ['-1', -1],
            ['NaN', NaN],
            ['Infinity', Infinity],
            ['a string', '100'],
            ['true', true]
        ].forEach(([description, length]) => {
            it(`should reject a length of ${description} without opening the source`, async () => {
                const source = createSource(1000);

                const error = await rejectionOf(rangedLoad(NAME, createReader(), {length}, [], source.open));

                expect(error).to.be.an.instanceof(Error);
                expect(error.message).to.equal(LENGTH_MESSAGE);
                expect(source.opens).to.deep.equal([]);
            });
        });

        it('should forward every option but length and the io keys to reader.load, without changing the caller\'s', async () => {
            const reader = createReader();
            const options = {length: 10, fetch: 'not forwarded', includeUnknown: true, expanded: false};

            await rangedLoad(NAME, reader, options, ['fetch'], createSource(100).open);

            expect(reader.calls[0].options).to.deep.equal({includeUnknown: true, expanded: false});
            expect(options).to.deep.equal({length: 10, fetch: 'not forwarded', includeUnknown: true, expanded: false});
        });

        it('should open the source with the values of length and the io keys', async () => {
            const source = createSource(100);
            const fetchOption = () => undefined;

            await rangedLoad(NAME, createReader(), {length: 10, fetch: fetchOption, other: 1}, ['fetch'], source.open);

            expect(source.opens).to.deep.equal([{length: 10, fetch: fetchOption}]);
        });

        it('should forward an option that is not an io key of this function', async () => {
            const reader = createReader();

            await rangedLoad(NAME, reader, {fetch: 'forwarded'}, [], createSource(100).open);

            expect(reader.calls[0].options).to.deep.equal({fetch: 'forwarded'});
        });

        it('should honour a getter length, read once, and not forward it', async () => {
            const reader = createReader();
            const source = createSource(100);
            let reads = 0;
            const options = {
                get length() {
                    reads++;
                    return reads === 1 ? 10 : 'not a length';
                }
            };

            await rangedLoad(NAME, reader, options, [], source.open);

            expect(source.reads).to.deep.equal([{start: 0, end: 10, maxBytes: 10}]);
            expect(reader.calls[0].options).to.deep.equal({});
        });

        it('should honour an inherited length and a non-enumerable one, and forward neither', async () => {
            const inheritedReader = createReader();
            const inheritedSource = createSource(100);
            const hiddenReader = createReader();
            const hiddenSource = createSource(100);
            const hidden = {};
            Object.defineProperty(hidden, 'length', {value: 20, enumerable: false});

            await rangedLoad(NAME, inheritedReader, Object.create({length: 10}), [], inheritedSource.open);
            await rangedLoad(NAME, hiddenReader, hidden, [], hiddenSource.open);

            expect(inheritedSource.reads).to.deep.equal([{start: 0, end: 10, maxBytes: 10}]);
            expect(inheritedReader.calls[0].options).to.deep.equal({});
            expect(hiddenSource.reads).to.deep.equal([{start: 0, end: 20, maxBytes: 20}]);
            expect(hiddenReader.calls[0].options).to.deep.equal({});
        });

        it('should pass an inherited option on to reader.load', async () => {
            const reader = createReader();

            await rangedLoad(NAME, reader, Object.create({includeUnknown: true}), [], createSource(100).open);

            expect(reader.calls[0].options).to.deep.equal({includeUnknown: true});
        });

        [
            ['undefined', undefined],
            ['null', null],
            ['an object without load', {}],
            ['an object whose load is not a function', {load: 1}],
            ['a function', Object.assign(() => undefined, {load: () => undefined})]
        ].forEach(([description, reader]) => {
            it(`should reject a reader that is ${description} without throwing`, async () => {
                const source = createSource(100);
                let result;

                expect(() => {
                    result = rangedLoad(NAME, reader, {length: -1}, [], source.open);
                }).to.not.throw();
                const error = await rejectionOf(result);

                expect(error).to.be.an.instanceof(TypeError);
                expect(error.message).to.equal(NAME + ': reader must be a reader made by createReader');
                expect(source.opens).to.deep.equal([]);
            });
        });

        it('should read reader.load once and call it on the reader', async () => {
            const calls = [];
            let reads = 0;
            const reader = {
                get load() {
                    reads++;
                    return function (buffer) {
                        calls.push(this);
                        return Promise.resolve({metadataRange: {end: 10, complete: buffer.byteLength >= 1}});
                    };
                }
            };

            await rangedLoad(NAME, reader, {length: 'auto', includeOffsets: true}, [], createSource(300 * 1024).open);

            expect(reads).to.equal(1);
            expect(calls).to.deep.equal([reader]);
        });

        [
            ['null', null],
            ['a string', 'options'],
            ['a number', 1],
            ['a function', () => undefined]
        ].forEach(([description, options]) => {
            it(`should reject options that are ${description} without throwing`, async () => {
                const source = createSource(100);
                let result;

                expect(() => {
                    result = rangedLoad(NAME, createReader(), options, [], source.open);
                }).to.not.throw();
                const error = await rejectionOf(result);

                expect(error).to.be.an.instanceof(TypeError);
                expect(error.message).to.equal(NAME + ': options must be an object');
                expect(source.opens).to.deep.equal([]);
            });
        });

        it('should check the reader before the options', async () => {
            const error = await rejectionOf(rangedLoad(NAME, undefined, null, [], createSource(100).open));

            expect(error.message).to.equal(NAME + ': reader must be a reader made by createReader');
        });

        it('should check the options before the length', async () => {
            const options = Object.defineProperty(() => undefined, 'length', {value: -1});

            const error = await rejectionOf(rangedLoad(NAME, createReader(), options, [], createSource(100).open));

            expect(error.message).to.equal(NAME + ': options must be an object');
        });

        [
            ['without includeOffsets', {length: 'auto'}],
            ['with includeOffsets false', {length: 'auto', includeOffsets: false}],
            ['with includeOffsets 1', {length: 'auto', includeOffsets: 1}],
            ['with expanded false', {length: 'auto', includeOffsets: true, expanded: false}]
        ].forEach(([description, options]) => {
            it(`should reject length: "auto" ${description} without opening the source`, async () => {
                const source = createSource(100);

                const error = await rejectionOf(rangedLoad(NAME, createReader(), options, [], source.open));

                expect(error).to.be.an.instanceof(TypeError);
                expect(error.message).to.equal(AUTO_MESSAGE);
                expect(source.opens).to.deep.equal([]);
            });
        });

        it('should read growing ranges for length: "auto" and attach buffer, fetched and requests', async () => {
            const source = createSource(400 * 1024);
            const reader = createReader((buffer) => ({
                metadataRange: {start: 0, end: 200 * 1024, complete: buffer.byteLength >= 200 * 1024}
            }));
            const options = {length: 'auto', includeOffsets: true};

            const tags = await rangedLoad(NAME, reader, options, [], source.open);

            expect(source.ranges).to.deep.equal([[0, 128 * 1024], [128 * 1024, 256 * 1024]]);
            expect(reader.calls.map((call) => call.buffer.byteLength)).to.deep.equal([128 * 1024, 256 * 1024]);
            expect(reader.calls[0].options).to.equal(reader.calls[1].options);
            expect(reader.calls[0].options).to.deep.equal({includeOffsets: true});
            expect(tags.metadataRange.buffer).to.be.an.instanceof(ArrayBuffer);
            expect(Array.from(new Uint8Array(tags.metadataRange.buffer))).to.deep.equal(source.bytesOf(0, 200 * 1024));
            expect(tags.metadataRange.fetched).to.equal(256 * 1024);
            expect(tags.metadataRange.requests).to.equal(2);
        });

        it('should take length: "auto" with expanded true', async () => {
            const reader = createReader();

            const tags = await rangedLoad(NAME, reader, {length: 'auto', includeOffsets: true, expanded: true}, [], createSource(100).open);

            expect(tags.metadataRange.requests).to.equal(1);
            expect(reader.calls[0].options).to.deep.equal({includeOffsets: true, expanded: true});
        });

        it('should parse bytes in memory whole whatever a numeric length says', async () => {
            const reader = createReader();
            const bytes = new Uint8Array([1, 2, 3, 4]).buffer;

            await rangedLoad(NAME, reader, {length: 2}, [], () => ({bytes, noMetadataMessage: NO_METADATA_MESSAGE}));

            expect(reader.calls[0].buffer).to.equal(bytes);
        });

        it('should parse bytes in memory once for length: "auto" and attach the bytes up to the end', async () => {
            const reader = createReader(() => ({metadataRange: {start: 0, end: 3, complete: true}}));
            const bytes = new Uint8Array([1, 2, 3, 4, 5]).buffer;

            const tags = await rangedLoad(
                NAME,
                reader,
                {length: 'auto', includeOffsets: true},
                [],
                () => Promise.resolve({bytes, noMetadataMessage: NO_METADATA_MESSAGE})
            );

            expect(reader.calls).to.have.lengthOf(1);
            expect(reader.calls[0].buffer).to.equal(bytes);
            expect(Array.from(new Uint8Array(tags.metadataRange.buffer))).to.deep.equal([1, 2, 3]);
            expect(tags.metadataRange.fetched).to.equal(3);
            expect(tags.metadataRange.requests).to.equal(0);
        });

        it('should reject length: "auto" on bytes in memory with no metadataRange', async () => {
            const reader = createReader(() => ({file: {}}));
            const bytes = new ArrayBuffer(5);

            const error = await rejectionOf(rangedLoad(
                NAME,
                reader,
                {length: 'auto', includeOffsets: true},
                [],
                () => ({bytes, noMetadataMessage: NO_METADATA_MESSAGE})
            ));

            expect(error.message).to.equal(NO_METADATA_MESSAGE);
        });

        it('should reject length: "auto" on bytes in memory when reader.load resolves nothing', async () => {
            const reader = createReader(() => undefined);

            const error = await rejectionOf(rangedLoad(
                NAME,
                reader,
                {length: 'auto', includeOffsets: true},
                [],
                () => ({bytes: new ArrayBuffer(5), noMetadataMessage: NO_METADATA_MESSAGE})
            ));

            expect(error.message).to.equal(NO_METADATA_MESSAGE);
        });

        it('should reject with what opening the source throws', async () => {
            const thrown = new Error('cannot open');

            const error = await rejectionOf(rangedLoad(NAME, createReader(), undefined, [], () => {
                throw thrown;
            }));

            expect(error).to.equal(thrown);
        });

        it('should reject with what reader.load rejects with', async () => {
            const rejected = new TypeError('reader.load: unknown option \'madeUp\'');
            const reader = createReader(() => Promise.reject(rejected));

            const error = await rejectionOf(rangedLoad(NAME, reader, {madeUp: true}, [], createSource(10).open));

            expect(error).to.equal(rejected);
        });
    });

    describe('concat', () => {
        it('should return the other buffer when one is nullish', () => {
            const buffer = new ArrayBuffer(2);

            expect(concat(null, buffer)).to.equal(buffer);
            expect(concat(undefined, buffer)).to.equal(buffer);
            expect(concat(buffer, null)).to.equal(buffer);
            expect(concat(buffer, undefined)).to.equal(buffer);
        });

        it('should return one ArrayBuffer of both, in order', () => {
            const joined = concat(new Uint8Array([1, 2]).buffer, new Uint8Array([3, 4, 5]).buffer);

            expect(joined).to.be.an.instanceof(ArrayBuffer);
            expect(Array.from(new Uint8Array(joined))).to.deep.equal([1, 2, 3, 4, 5]);
        });
    });

    describe('sliceToEnd', () => {
        it('should cut the buffer at end', () => {
            const sliced = sliceToEnd(new Uint8Array([1, 2, 3, 4]).buffer, 2);

            expect(Array.from(new Uint8Array(sliced))).to.deep.equal([1, 2]);
        });

        it('should keep the whole buffer for an end past it, in a copy', () => {
            const buffer = new Uint8Array([1, 2, 3]).buffer;

            const sliced = sliceToEnd(buffer, 10);

            expect(sliced).to.not.equal(buffer);
            expect(Array.from(new Uint8Array(sliced))).to.deep.equal([1, 2, 3]);
        });

        it('should cut at 0 for an end of 0', () => {
            expect(sliceToEnd(new ArrayBuffer(3), 0).byteLength).to.equal(0);
        });

        it('should return a nullish buffer unchanged', () => {
            expect(sliceToEnd(null, 2)).to.equal(null);
            expect(sliceToEnd(undefined, 2)).to.equal(undefined);
        });

        it('should return the buffer unchanged for an end that is not a non-negative number', () => {
            const buffer = new ArrayBuffer(3);

            expect(sliceToEnd(buffer, undefined)).to.equal(buffer);
            expect(sliceToEnd(buffer, '2')).to.equal(buffer);
            expect(sliceToEnd(buffer, -1)).to.equal(buffer);
        });
    });
});

function createReader(getResult) {
    const reader = {
        calls: [],
        result: {metadataRange: {start: 0, end: 10, complete: true}},
        load(buffer, options) {
            reader.calls.push({buffer, options, self: this});
            return Promise.resolve(getResult ? getResult(buffer) : reader.result);
        }
    };
    return reader;
}

function createSource(size) {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
        bytes[i] = i % 251;
    }
    const source = {
        opens: [],
        reads: [],
        ranges: [],
        bytesOf: (start, end) => Array.from(bytes.subarray(start, end)),
        open(ioOptions) {
            source.opens.push(ioOptions);
            return {
                read(range) {
                    source.reads.push(range);
                    const end = range.end === undefined ? size : range.end;
                    return Promise.resolve(bytes.slice(0, end).buffer);
                },
                readRange(start, end) {
                    source.ranges.push([start, end]);
                    return Promise.resolve({buffer: bytes.slice(start, Math.min(end, size)).buffer, totalSize: size, status: 206});
                }
            };
        }
    };
    return source;
}

function rejectionOf(promise) {
    return promise.then(
        () => {
            throw new Error('Expected a rejection.');
        },
        (error) => error
    );
}
