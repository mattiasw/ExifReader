/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

export const HTTP_STATUS_OK = 200;
export const HTTP_STATUS_SUCCESS_MAX = 299;
export const HTTP_STATUS_RANGE_NOT_SATISFIABLE = 416;

/**
 * The range a numeric `length` option selects.
 *
 * @param {{length?: number}} [options] A fractional `length` is rounded down.
 * @returns {{start: number, end?: number, maxBytes?: number}|undefined} The whole file for an `undefined` or `null`
 *          length, the first `length` bytes for a finite non-negative number, and undefined for any other value.
 */
export function legacyRange(options) {
    const length = options ? options.length : undefined;
    if (length === undefined || length === null) {
        return {start: 0};
    }
    if (Number.isFinite(length) && length >= 0) {
        const end = Math.floor(length);
        return {start: 0, end, maxBytes: end};
    }
    return undefined;
}

/**
 * @returns {Promise<never>} The rejection for a `length` that `legacyRange` refuses.
 */
export function rejectInvalidLength() {
    return Promise.reject(new Error('The length option must be a finite non-negative number or "auto".'));
}

/**
 * Range-aware `fetch`. Sets an HTTP `Range` header when the
 * requested range is not the whole file.
 *
 * @param {function(string, object): Promise<Response>} fetchFunction Called as a plain function,
 *        `fetchFunction(url, init)`, never as a method of an object.
 * @param {string} url
 * @param {{start?: number, end?: number, maxBytes?: number}} [range] `end` is exclusive. Omit (or pass `Infinity`)
 *        to read to EOF. With `maxBytes` (a non-negative integer) at most that many body bytes are kept on a 2xx
 *        response; where the response body is a `ReadableStream` the transfer is stopped once they have arrived,
 *        otherwise the whole body is read and cut.
 * @returns {Promise<{buffer: ArrayBuffer, totalSize: number|undefined, status: number|undefined}>}
 *          `totalSize` is taken from the `Content-Range` total, or from `Content-Length` on a 200 response, when present.
 *          Rejects with `Could not fetch file: <status>` on non-2xx responses, except 416 which the
 *          `length: 'auto'` loop consumes and which resolves with an empty buffer.
 *          The body of a 416 or a rejected status is never read; a `ReadableStream` body is cancelled.
 *          An empty range (`end <= start`) resolves with an empty buffer without a request.
 *          Mirrors `nodeGetRange`.
 */
export function fetchRange(fetchFunction, url, {start = 0, end, maxBytes} = {}) {
    if (isEmptyRange(start, end)) {
        return Promise.resolve({buffer: new ArrayBuffer(0), totalSize: undefined, status: undefined});
    }
    const options = {method: 'GET'};
    if (start > 0 || (end !== undefined && end !== Infinity)) {
        options.headers = {range: buildRangeHeader(start, end)};
    }
    return fetchFunction(url, options).then((response) => {
        const status = response && typeof response.status === 'number' ? response.status : undefined;
        if (status !== undefined && !isAcceptableFetchStatus(status)) {
            cancelQuietly(response.body);
            const statusText = response.statusText || '';
            return Promise.reject(new Error(`Could not fetch file: ${status} ${statusText}`.trim()));
        }
        const totalSize = totalSizeFromFetchResponse(response);
        if (status === HTTP_STATUS_RANGE_NOT_SATISFIABLE) {
            cancelQuietly(response.body);
            return {buffer: new ArrayBuffer(0), totalSize, status};
        }
        return readFetchBody(response, maxBytes).then((buffer) => ({buffer, totalSize, status}));
    });
}

function readFetchBody(response, maxBytes) {
    if (!isByteLimit(maxBytes)) {
        return Promise.resolve(response.arrayBuffer());
    }
    if (response.body && typeof response.body.getReader === 'function') {
        return readStreamUpTo(response.body.getReader(), maxBytes);
    }
    return Promise.resolve(response.arrayBuffer()).then((buffer) => buffer.slice(0, maxBytes));
}

/**
 * @param {*} maxBytes
 * @returns {boolean} Whether `maxBytes` caps a read: a non-negative integer.
 */
export function isByteLimit(maxBytes) {
    return Number.isInteger(maxBytes) && maxBytes >= 0;
}

function readStreamUpTo(reader, maxBytes) {
    return new Promise((resolve, reject) => {
        const collector = createByteCollector(maxBytes);
        readNextChunk();

        // Not returning the inner promise keeps memory constant per chunk;
        // a returned chain would retain every link until the stream ends.
        function readNextChunk() {
            if (collector.isFull()) {
                resolve(collector.toArrayBuffer());
                cancelQuietly(reader);
                return;
            }
            reader.read().then(onChunk).then(undefined, onFailure);
        }

        function onChunk(result) {
            if (result.done) {
                resolve(collector.toArrayBuffer());
                return;
            }
            collector.add(result.value);
            readNextChunk();
        }

        function onFailure(error) {
            reject(error);
            cancelQuietly(reader);
        }
    });
}

function cancelQuietly(cancellable) {
    Promise.resolve().then(() => cancellable.cancel()).then(undefined, () => undefined);
}

/**
 * Collects the first `maxBytes` bytes of a sequence of chunks into one
 * growable array, so memory stays O(maxBytes) however the body is chunked.
 * Capacity grows with the data rather than being preallocated, since a
 * caller may pass a large `length` for a small file.
 *
 * @param {number} maxBytes
 * @returns {{add: function(Uint8Array): void, isFull: function(): boolean, toArrayBuffer: function(): ArrayBuffer}}
 */
export function createByteCollector(maxBytes) {
    let bytes = new Uint8Array(0);
    let count = 0;

    return {
        add(chunk) {
            const size = Math.min(chunk.byteLength, maxBytes - count);
            if (count + size > bytes.length) {
                grow(count + size);
            }
            bytes.set(chunk.subarray(0, size), count);
            count += size;
        },
        isFull() {
            return count >= maxBytes;
        },
        toArrayBuffer() {
            if (bytes.length === count) {
                return bytes.buffer;
            }
            const exact = new Uint8Array(count);
            exact.set(bytes.subarray(0, count));
            return exact.buffer;
        },
    };

    function grow(needed) {
        const larger = new Uint8Array(Math.min(maxBytes, Math.max(needed, 2 * bytes.length)));
        larger.set(bytes.subarray(0, count));
        bytes = larger;
    }
}

/**
 * @param {number} start
 * @param {number} [end] Exclusive; `undefined` or `Infinity` reads to EOF.
 * @returns {boolean} Whether the range holds no byte, so no request is needed.
 */
export function isEmptyRange(start, end) {
    return end !== undefined && end !== Infinity && end <= start;
}

/**
 * @param {number} start
 * @param {number} [end] Exclusive; `undefined` or `Infinity` reads to EOF.
 * @returns {string} The value of an HTTP `Range` header, whose end is inclusive.
 */
export function buildRangeHeader(start, end) {
    if (end === undefined || end === Infinity) {
        return `bytes=${start}-`;
    }
    return `bytes=${start}-${end - 1}`;
}

function totalSizeFromFetchResponse(response) {
    if (!response || !response.headers || typeof response.headers.get !== 'function') {
        return undefined;
    }
    return totalSizeFromRangeHeaders(
        response.status,
        response.headers.get('Content-Range'),
        response.headers.get('Content-Length')
    );
}

function isAcceptableFetchStatus(status) {
    if ((status >= HTTP_STATUS_OK) && (status <= HTTP_STATUS_SUCCESS_MAX)) {
        return true;
    }
    // 416 is consumed by the `length: 'auto'` adaptive loop (on its first
    // read it means a full read, on a later read a read to the end, and on
    // that read the end of the file), so it must not be surfaced as a fetch
    // error.
    return status === HTTP_STATUS_RANGE_NOT_SATISFIABLE;
}

/**
 * The size of the whole file a response gives.
 *
 * @param {number} status
 * @param {string|null|undefined} contentRange
 * @param {string|null|undefined} contentLength
 * @returns {number|undefined} The total of the `Content-Range` header, else the `Content-Length` of a 200 response.
 */
export function totalSizeFromRangeHeaders(status, contentRange, contentLength) {
    if (contentRange) {
        const match = /\/(\d+|\*)$/.exec(contentRange);
        if (match && match[1] !== '*') {
            const total = parseInt(match[1], 10);
            if (Number.isFinite(total)) {
                return total;
            }
        }
    }
    // On a 206 or a 416 `Content-Length` is the size of the part or of the error body, not of the file.
    if (status === HTTP_STATUS_OK && contentLength) {
        const n = parseInt(contentLength, 10);
        if (Number.isFinite(n)) {
            return n;
        }
    }
    return undefined;
}
