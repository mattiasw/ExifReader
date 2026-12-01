/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {Readable} from 'node:stream';
import {expect} from 'chai';
import {
    fetchRange, legacyRange, rejectInvalidLength, totalSizeFromRangeHeaders, HTTP_STATUS_RANGE_NOT_SATISFIABLE
} from '../../src/fetch-range.js';

describe('legacyRange', () => {
    for (const [description, options] of [
        ['no options', undefined],
        ['an undefined length', {length: undefined}],
        ['a null length', {length: null}]
    ]) {
        it(`should select the whole file for ${description}`, () => {
            expect(legacyRange(options)).to.deep.equal({start: 0});
        });
    }

    it('should select the first bytes up to a fractional length rounded down', () => {
        expect(legacyRange({length: 12.7})).to.deep.equal({start: 0, end: 12, maxBytes: 12});
    });

    it('should select no byte for a length of 0', () => {
        expect(legacyRange({length: 0})).to.deep.equal({start: 0, end: 0, maxBytes: 0});
    });

    for (const [description, length] of [
        ['a numeric string', '100'],
        ['-1', -1],
        ['NaN', NaN],
        ['Infinity', Infinity],
        ['a boolean', true]
    ]) {
        it(`should refuse ${description}`, () => {
            expect(legacyRange({length})).to.equal(undefined);
        });
    }
});

describe('rejectInvalidLength', () => {
    it('should reject with the length message', async () => {
        let error;
        try {
            await rejectInvalidLength();
        } catch (rejection) {
            error = rejection;
        }

        expect(error).to.be.an.instanceOf(Error);
        expect(error.message).to.equal('The length option must be a finite non-negative number or "auto".');
    });
});

describe('fetchRange', () => {
    let fetchFunction;

    function stubFetch(response) {
        fetchFunction = () => Promise.resolve(response);
    }

    function stubRecordingFetch(response) {
        const requests = [];
        fetchFunction = (url, options) => {
            requests.push(options);
            return Promise.resolve(response);
        };
        return requests;
    }

    it('should call the fetch function detached with only the method when unranged', async () => {
        const calls = [];
        const response = {status: 200, headers: {get: () => null}, arrayBuffer: () => new ArrayBuffer(8)};

        await fetchRange(function (url, init) {
            calls.push({self: this, url, init});
            return Promise.resolve(response);
        }, 'https://domain.com/image.jpg');

        expect(calls).to.deep.equal([{self: undefined, url: 'https://domain.com/image.jpg', init: {method: 'GET'}}]);
    });

    it('should call the fetch function with a range header when ranged', async () => {
        const requests = stubRecordingFetch({status: 206, headers: {get: () => null}, arrayBuffer: () => new ArrayBuffer(8)});

        await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 8, end: 16, maxBytes: 16});
        await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 8});
        await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 8, end: Infinity});

        expect(requests).to.deep.equal([
            {method: 'GET', headers: {range: 'bytes=8-15'}},
            {method: 'GET', headers: {range: 'bytes=8-'}},
            {method: 'GET', headers: {range: 'bytes=8-'}}
        ]);
    });

    it('should read a Node stream body, which has no getReader, whole and cut it to maxBytes', async () => {
        let arrayBufferCalls = 0;
        stubFetch({
            status: 200,
            headers: {get: () => null},
            body: Readable.from([Buffer.from(bytesFrom(0, 64))]),
            arrayBuffer: () => {
                arrayBufferCalls++;
                return Promise.resolve(bytesFrom(0, 64).buffer);
            },
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 10, maxBytes: 10});

        expect(arrayBufferCalls).to.equal(1);
        expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
        expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal(Array.from(bytesFrom(0, 10)));
    });

    it('should make no request and resolve with an empty buffer for an empty range', async () => {
        const requests = stubRecordingFetch({status: 200, headers: {get: () => null}, arrayBuffer: () => new ArrayBuffer(8)});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 0, maxBytes: 0});

        expect(requests).to.have.length(0);
        expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
        expect(result.buffer.byteLength).to.equal(0);
        expect(result.totalSize).to.equal(undefined);
        expect(result.status).to.equal(undefined);
    });

    it('should make no request for a range that ends before it starts', async () => {
        const requests = stubRecordingFetch({status: 200, headers: {get: () => null}, arrayBuffer: () => new ArrayBuffer(8)});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 10, end: 5});

        expect(requests).to.have.length(0);
        expect(result.buffer.byteLength).to.equal(0);
    });

    it('should send the range header for a one-byte range', async () => {
        const requests = stubRecordingFetch({status: 206, headers: {get: () => null}, arrayBuffer: () => new Uint8Array([7]).buffer});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 1});

        expect(requests).to.have.length(1);
        expect(requests[0].headers.range).to.equal('bytes=0-0');
        expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal([7]);
    });

    it('should reject with an Error containing the status on a 404 response and cancel the body', async () => {
        const stream = stubStreamBody([bytesFrom(0, 8)]);
        stubFetch({
            status: 404,
            statusText: 'Not Found',
            headers: {get: () => null},
            body: stream.body,
        });

        const error = await rejectionOf(fetchRange(fetchFunction, 'https://domain.com/missing.jpg'));
        await new Promise(setImmediate);

        expect(error).to.be.an('error');
        expect(error.message).to.equal('Could not fetch file: 404 Not Found');
        expect(stream.state.cancelled).to.equal(true);
        expect(stream.state.reads).to.equal(0);
    });

    it('should reject on a 500 response, trimming an empty statusText, and cancel the body', async () => {
        const stream = stubStreamBody([bytesFrom(0, 8)]);
        stubFetch({
            status: 500,
            statusText: '',
            headers: {get: () => null},
            body: stream.body,
        });

        const error = await rejectionOf(fetchRange(fetchFunction, 'https://domain.com/image.jpg'));
        await new Promise(setImmediate);

        expect(error).to.be.an('error');
        expect(error.message).to.equal('Could not fetch file: 500');
        expect(stream.state.cancelled).to.equal(true);
        expect(stream.state.reads).to.equal(0);
    });

    it('should reject with the status error when a rejected response has no body', async () => {
        stubFetch({
            status: 503,
            statusText: 'Service Unavailable',
            headers: {get: () => null},
        });

        const error = await rejectionOf(fetchRange(fetchFunction, 'https://domain.com/image.jpg'));

        expect(error.message).to.equal('Could not fetch file: 503 Service Unavailable');
    });

    it('should reject with the status error when cancelling the body throws', async () => {
        const stream = stubStreamBody([bytesFrom(0, 8)], {
            cancel: () => {
                throw new Error('cancel failed');
            },
        });
        stubFetch({status: 500, statusText: 'Internal Server Error', headers: {get: () => null}, body: stream.body});

        const error = await rejectionOf(fetchRange(fetchFunction, 'https://domain.com/image.jpg'));
        await new Promise(setImmediate);

        expect(error.message).to.equal('Could not fetch file: 500 Internal Server Error');
        expect(stream.state.cancelled).to.equal(true);
    });

    it('should reject with the status error when cancelling the body rejects', async () => {
        const stream = stubStreamBody([bytesFrom(0, 8)], {cancel: () => Promise.reject(new Error('cancel failed'))});
        stubFetch({status: 500, statusText: 'Internal Server Error', headers: {get: () => null}, body: stream.body});
        let unhandled;
        const onUnhandled = (reason) => {
            unhandled = reason;
        };
        process.once('unhandledRejection', onUnhandled);

        try {
            const error = await rejectionOf(fetchRange(fetchFunction, 'https://domain.com/image.jpg'));
            await new Promise(setImmediate);

            expect(error.message).to.equal('Could not fetch file: 500 Internal Server Error');
            expect(stream.state.cancelled).to.equal(true);
            expect(unhandled).to.equal(undefined);
        } finally {
            process.removeListener('unhandledRejection', onUnhandled);
        }
    });

    it('should resolve with status 416 so the adaptive loop can fall back', async () => {
        stubFetch({
            status: HTTP_STATUS_RANGE_NOT_SATISFIABLE,
            statusText: 'Range Not Satisfiable',
            headers: {get: () => null},
            arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 100, end: 200});

        // 416 must resolve (not reject) and surface the status so the
        // adaptive loop can fall back to a full read. The body is not read.
        expect(result.status).to.equal(HTTP_STATUS_RANGE_NOT_SATISFIABLE);
        expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
        expect(result.buffer.byteLength).to.equal(0);
    });

    it('should resolve with the body on a 2xx response', async () => {
        stubFetch({
            status: 206,
            statusText: 'Partial Content',
            headers: {get: () => null},
            arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)),
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 16});

        expect(result.status).to.equal(206);
        expect(result.buffer.byteLength).to.equal(16);
    });

    it('should resolve when the response has no numeric status', async () => {
        stubFetch({
            arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg');

        expect(result.status).to.equal(undefined);
        expect(result.buffer.byteLength).to.equal(8);
    });

    it('should cap a 206 body longer than maxBytes and cancel the stream', async () => {
        const stream = stubStreamBody([bytesFrom(0, 6), bytesFrom(6, 6)]);
        stubFetch({status: 206, headers: {get: () => null}, body: stream.body});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 8, maxBytes: 8});

        expect(result.status).to.equal(206);
        expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal(Array.from(bytesFrom(0, 8)));
        expect(stream.state.cancelled).to.equal(true);
    });

    it('should cap a body that has no stream to the first maxBytes bytes', async () => {
        stubFetch({status: 200, headers: {get: () => null}, arrayBuffer: () => Promise.resolve(bytesFrom(0, 64).buffer)});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 10});

        expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
        expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal(Array.from(bytesFrom(0, 10)));
    });

    it('should resolve with the whole stream body when it is shorter than maxBytes', async () => {
        const stream = stubStreamBody([bytesFrom(0, 5)]);
        stubFetch({status: 200, headers: {get: () => null}, body: stream.body});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 10});

        expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal(Array.from(bytesFrom(0, 5)));
        expect(result.buffer.byteLength).to.equal(5);
        expect(stream.state.cancelled).to.equal(false);
    });

    it('should reassemble many small chunks in order up to maxBytes', async () => {
        const sizes = [1, 2, 3, 5000, 7, 4000, 2000];
        const chunks = [];
        let offset = 0;
        for (const size of sizes) {
            chunks.push(bytesFrom(offset, size));
            offset += size;
        }
        const stream = stubStreamBody(chunks);
        stubFetch({status: 200, headers: {get: () => null}, body: stream.body});

        const partial = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 10000});

        expect(partial.buffer.byteLength).to.equal(10000);
        expect(Array.from(new Uint8Array(partial.buffer))).to.deep.equal(Array.from(bytesFrom(0, 10000)));

        const shorter = stubStreamBody(chunks.slice(0, 5));
        stubFetch({status: 200, headers: {get: () => null}, body: shorter.body});

        const whole = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 10000});

        expect(whole.buffer.byteLength).to.equal(5013);
        expect(Array.from(new Uint8Array(whole.buffer))).to.deep.equal(Array.from(bytesFrom(0, 5013)));
    });

    it('should resolve with the capped bytes when cancelling the stream rejects', async () => {
        const stream = stubStreamBody([bytesFrom(0, 16)], {cancel: () => Promise.reject(new Error('cancel failed'))});
        stubFetch({status: 200, headers: {get: () => null}, body: stream.body});
        let unhandled;
        const onUnhandled = (reason) => {
            unhandled = reason;
        };
        process.once('unhandledRejection', onUnhandled);

        try {
            const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 4});
            await new Promise(setImmediate);

            expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal(Array.from(bytesFrom(0, 4)));
            expect(stream.state.cancelled).to.equal(true);
            expect(unhandled).to.equal(undefined);
        } finally {
            process.removeListener('unhandledRejection', onUnhandled);
        }
    });

    it('should resolve with the capped bytes when cancelling the stream throws', async () => {
        const stream = stubStreamBody([bytesFrom(0, 16)], {
            cancel: () => {
                throw new Error('cancel failed');
            },
        });
        stubFetch({status: 200, headers: {get: () => null}, body: stream.body});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 4});

        expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal(Array.from(bytesFrom(0, 4)));
        expect(stream.state.cancelled).to.equal(true);
    });

    it('should reject and cancel the stream when a read fails', async () => {
        const readError = new Error('read failed');
        const stream = stubStreamBody([bytesFrom(0, 2), readError]);
        stubFetch({status: 200, headers: {get: () => null}, body: stream.body});

        let error;
        try {
            await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 10});
        } catch (e) {
            error = e;
        }

        expect(error).to.equal(readError);
        expect(stream.state.cancelled).to.equal(true);
    });

    it('should cancel the stream without reading when maxBytes is 0', async () => {
        const stream = stubStreamBody([bytesFrom(0, 16)]);
        stubFetch({status: 200, headers: {get: () => null}, body: stream.body});

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: 0});

        expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
        expect(result.buffer.byteLength).to.equal(0);
        expect(stream.state.cancelled).to.equal(true);
        expect(stream.state.reads).to.equal(0);
    });

    it('should resolve a 416 empty and cancel its body without reading it when maxBytes is set', async () => {
        const stream = stubStreamBody([bytesFrom(0, 32)]);
        let arrayBufferCalls = 0;
        stubFetch({
            status: HTTP_STATUS_RANGE_NOT_SATISFIABLE,
            headers: {get: (name) => (name.toLowerCase() === 'content-range' ? 'bytes */5000' : null)},
            body: stream.body,
            arrayBuffer: () => {
                arrayBufferCalls++;
                return Promise.resolve(bytesFrom(0, 32).buffer);
            },
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 4, maxBytes: 4});
        await new Promise(setImmediate);

        expect(result.status).to.equal(HTTP_STATUS_RANGE_NOT_SATISFIABLE);
        expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
        expect(result.buffer.byteLength).to.equal(0);
        expect(result.totalSize).to.equal(5000);
        expect(stream.state.cancelled).to.equal(true);
        expect(stream.state.reads).to.equal(0);
        expect(arrayBufferCalls).to.equal(0);
    });

    it('should resolve a 416 empty and cancel its body without reading it when maxBytes is not set', async () => {
        const stream = stubStreamBody([bytesFrom(0, 32)]);
        let arrayBufferCalls = 0;
        stubFetch({
            status: HTTP_STATUS_RANGE_NOT_SATISFIABLE,
            headers: {get: () => null},
            body: stream.body,
            arrayBuffer: () => {
                arrayBufferCalls++;
                return Promise.resolve(bytesFrom(0, 32).buffer);
            },
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 4});
        await new Promise(setImmediate);

        expect(result.status).to.equal(HTTP_STATUS_RANGE_NOT_SATISFIABLE);
        expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
        expect(result.buffer.byteLength).to.equal(0);
        expect(result.totalSize).to.equal(undefined);
        expect(stream.state.cancelled).to.equal(true);
        expect(stream.state.reads).to.equal(0);
        expect(arrayBufferCalls).to.equal(0);
    });

    describe('totalSize', () => {
        async function fetchTotalSize(status, headers) {
            stubFetch({
                status,
                headers: {get: (name) => headers[name.toLowerCase()] || null},
                arrayBuffer: () => Promise.resolve(new ArrayBuffer(10)),
            });
            return (await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: 10})).totalSize;
        }

        it('should not take the Content-Length of a 206 as the total when there is no Content-Range', async () => {
            expect(await fetchTotalSize(206, {'content-length': '10'})).to.equal(undefined);
        });

        it('should not take the Content-Length of a 206 as the total when the Content-Range total is unknown', async () => {
            expect(await fetchTotalSize(206, {'content-range': 'bytes 0-9/*', 'content-length': '10'})).to.equal(undefined);
        });

        it('should take the Content-Range total of a 206', async () => {
            expect(await fetchTotalSize(206, {'content-range': 'bytes 0-9/5000', 'content-length': '10'})).to.equal(5000);
        });

        it('should take the Content-Length of a 200 as the total', async () => {
            expect(await fetchTotalSize(200, {'content-length': '5000'})).to.equal(5000);
        });

        it('should not take the Content-Length of a 416 as the total', async () => {
            expect(await fetchTotalSize(HTTP_STATUS_RANGE_NOT_SATISFIABLE, {'content-length': '120'})).to.equal(undefined);
        });

        it('should ignore a Content-Range total too long to be a number', async () => {
            const contentRange = 'bytes 0-9/' + '9'.repeat(400);
            expect(await fetchTotalSize(206, {'content-range': contentRange, 'content-length': '10'})).to.equal(undefined);
        });
    });

    describe('totalSizeFromRangeHeaders', () => {
        const NOT_A_NUMBER_TOTAL = '9'.repeat(400);

        it('should give no total for a 206 whose Content-Range total is too long to be a number', () => {
            expect(totalSizeFromRangeHeaders(206, 'bytes 0-131071/' + NOT_A_NUMBER_TOTAL, '131072')).to.equal(undefined);
        });

        it('should fall through to the Content-Length of a 200 when the Content-Range total is not a number', () => {
            expect(totalSizeFromRangeHeaders(200, 'bytes 0-9/' + NOT_A_NUMBER_TOTAL, '10')).to.equal(10);
        });
    });

    describe('a read to the end with maxBytes', () => {
        it('should send no Range header and keep maxBytes bytes of a longer stream body', async () => {
            const stream = stubStreamBody([bytesFrom(0, 100000), bytesFrom(100000, 100000), bytesFrom(200000, 100000)]);
            const requests = stubRecordingFetch({status: 200, headers: {get: () => null}, body: stream.body});

            const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: Infinity, maxBytes: 131072});
            await new Promise(setImmediate);

            expect(requests).to.deep.equal([{method: 'GET'}]);
            expect(result.buffer.byteLength).to.equal(131072);
            expect(stream.state.reads).to.equal(2);
            expect(stream.state.cancelled).to.equal(true);
        });

        it('should send no Range header and keep maxBytes bytes of a longer body that has no stream', async () => {
            const requests = stubRecordingFetch({
                status: 200,
                headers: {get: () => null},
                arrayBuffer: () => Promise.resolve(new ArrayBuffer(300000)),
            });

            const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0, end: Infinity, maxBytes: 131072});

            expect(requests).to.deep.equal([{method: 'GET'}]);
            expect(result.buffer.byteLength).to.equal(131072);
        });
    });

    it('should read the whole body without maxBytes even when a stream is present', async () => {
        const stream = stubStreamBody([bytesFrom(0, 8)]);
        stubFetch({
            status: 200,
            headers: {get: () => null},
            body: stream.body,
            arrayBuffer: () => Promise.resolve(bytesFrom(0, 64).buffer),
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {start: 0});

        expect(Array.from(new Uint8Array(result.buffer))).to.deep.equal(Array.from(bytesFrom(0, 64)));
        expect(stream.state.reads).to.equal(0);
    });

    it('should read the whole body when maxBytes is Infinity', async () => {
        const stream = stubStreamBody([bytesFrom(0, 8)]);
        stubFetch({
            status: 200,
            headers: {get: () => null},
            body: stream.body,
            arrayBuffer: () => Promise.resolve(bytesFrom(0, 64).buffer),
        });

        const result = await fetchRange(fetchFunction, 'https://domain.com/image.jpg', {maxBytes: Infinity});

        expect(result.buffer.byteLength).to.equal(64);
        expect(stream.state.reads).to.equal(0);
    });

    function stubStreamBody(chunks, {cancel} = {}) {
        const pending = chunks.slice();
        const state = {reads: 0, cancelled: false};
        const reader = {
            read() {
                state.reads++;
                if (pending.length === 0) {
                    return Promise.resolve({done: true, value: undefined});
                }
                const next = pending.shift();
                if (next instanceof Error) {
                    return Promise.reject(next);
                }
                return Promise.resolve({done: false, value: next});
            },
            cancel() {
                state.cancelled = true;
                return cancel ? cancel() : Promise.resolve();
            },
        };
        return {state, body: {getReader: () => reader, cancel: () => reader.cancel()}};
    }

    async function rejectionOf(promise) {
        try {
            await promise;
        } catch (error) {
            return error;
        }
        throw new Error('Expected the promise to reject');
    }

    function bytesFrom(offset, length) {
        const bytes = new Uint8Array(length);
        for (let i = 0; i < length; i++) {
            bytes[i] = (offset + i) % 251;
        }
        return bytes;
    }
});
