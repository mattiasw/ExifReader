/**
 * ExifReader
 * http://github.com/mattiasw/exifreader
 * Copyright (C) 2011-2026  Mattias Wallander <mattias@wallander.eu>
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/* global Buffer */

import {isArrayBufferViewLike} from './utils.js';
import NodeRequire from './node-require.js';
import {decodeDataUri, isDataUri} from './data-uri.js';
import {
    fetchRange as fetchRangeThrough, legacyRange, rejectInvalidLength, isEmptyRange, buildRangeHeader, isByteLimit,
    createByteCollector, totalSizeFromRangeHeaders,
    HTTP_STATUS_OK, HTTP_STATUS_SUCCESS_MAX, HTTP_STATUS_RANGE_NOT_SATISFIABLE,
} from './fetch-range.js';

// fs.read keeps its length as a signed 32-bit integer.
const MAX_READ_LENGTH = 1024 * 1024 * 1024;

export function isFilePathOrURL(data) {
    return typeof data === 'string';
}

export function isBrowserFileObject(data) {
    return (typeof File !== 'undefined') && (data instanceof File);
}

/**
 * Routes URL / data-URI / file path to the right range-aware primitive and
 * resolves with a plain buffer. Used by the numeric-`length` code path
 * in `load()`.
 *
 * @param {string} filename URL, data URI, or local file path.
 * @param {{length?: number}} [options] A fractional `length` is rounded down.
 * @returns {Promise<ArrayBuffer|Buffer>} The whole file, or its first `length` bytes if specified. Rejects when
 *          `length` is not `undefined`, `null` or a finite non-negative number, and with the decoder's error when a
 *          data URI cannot be decoded.
 */
export function loadFile(filename, options) {
    const range = legacyRange(options);
    if (!range) {
        return rejectInvalidLength();
    }

    if (/^\w+:\/\//.test(filename)) {
        if (typeof fetch !== 'undefined') {
            return fetchRange(filename, range).then((r) => r.buffer);
        }

        return nodeGetRange(filename, range).then((r) => r.buffer);
    }

    if (isDataUri(filename)) {
        return Promise.resolve().then(() => dataUriToBuffer(filename));
    }

    return readLocalFileRange(filename, range).then((r) => r.buffer);
}

export function dataUriToBuffer(dataUri) {
    return decodeDataUri(dataUri, decodeBase64WithBuffer);
}

function decodeBase64WithBuffer(base64) {
    if (typeof Buffer === 'undefined') {
        return undefined;
    }
    if (typeof Buffer.from !== 'undefined') {
        return Buffer.from(base64, 'base64');
    }
    return new Buffer(base64, 'base64');
}

/**
 * Browser `File` equivalent of `loadFile`. Used by the numeric-`length`
 * code path in `load()`.
 *
 * @param {File} file
 * @param {{length?: number}} [options] A fractional `length` is rounded down.
 * @returns {Promise<ArrayBuffer>} Rejects when `length` is not `undefined`, `null` or a finite non-negative number.
 */
export function loadFileObject(file, options) {
    const range = legacyRange(options);
    if (!range) {
        return rejectInvalidLength();
    }

    return readFileObjectRange(file, range).then((r) => r.buffer);
}

/**
 * `fetchRange` through the global `fetch`, looked up at each call.
 *
 * @param {string} url
 * @param {{start?: number, end?: number, maxBytes?: number}} [range]
 * @returns {Promise<{buffer: ArrayBuffer, totalSize: number|undefined, status: number|undefined}>}
 */
export function fetchRange(url, range) {
    return fetchRangeThrough(fetch, url, range);
}

/**
 * Range-aware Node `http(s).get`. Same contract as `fetchRange`. Rejects
 * on non-2xx responses with the status line in the error message, except
 * 416 which resolves with an empty buffer. The body of a 416 or a rejected
 * status is not read: the response is destroyed.
 *
 * @param {string} url
 * @param {{start?: number, end?: number, maxBytes?: number}} [range] `end` is exclusive. Omit (or pass `Infinity`)
 *        to read to EOF. With `maxBytes` (a non-negative integer) at most that many body bytes are read on a 2xx
 *        response, 200 or 206, and the transfer is stopped once they have arrived.
 * @returns {Promise<{buffer: Buffer, totalSize: number|undefined, status: number|undefined}>}
 */
export function nodeGetRange(url, {start = 0, end, maxBytes} = {}) {
    if (isEmptyRange(start, end)) {
        return Promise.resolve({buffer: Buffer.alloc(0), totalSize: undefined, status: undefined});
    }
    return new Promise((resolve, reject) => {
        const options = {};
        if (start > 0 || (end !== undefined && end !== Infinity)) {
            options.headers = {range: buildRangeHeader(start, end)};
        }

        const get = requireNodeGet(url);
        if (!get) {
            return reject(new Error('Node http support is not available.'));
        }
        get(url, options, (response) => {
            if ((response.statusCode >= HTTP_STATUS_OK) && (response.statusCode <= HTTP_STATUS_SUCCESS_MAX)) {
                const totalSize = totalSizeFromNodeResponse(response);
                if (isByteLimit(maxBytes)) {
                    readNodeResponseUpTo(response, maxBytes, (buffer) => resolve({
                        buffer,
                        totalSize,
                        status: response.statusCode,
                    }), reject);
                } else {
                    const data = [];
                    response.on('data', (chunk) => data.push(Buffer.from(chunk)));
                    response.on('error', (error) => reject(error));
                    response.on('end', () => resolve({
                        buffer: Buffer.concat(data),
                        totalSize,
                        status: response.statusCode,
                    }));
                }
            } else if (response.statusCode === HTTP_STATUS_RANGE_NOT_SATISFIABLE) {
                // Resolve (rather than reject) so the adaptive `length: 'auto'`
                // loop can consume it, mirroring the fetch path.
                const totalSize = totalSizeFromNodeResponse(response);
                response.destroy();
                resolve({buffer: Buffer.alloc(0), totalSize, status: response.statusCode});
            } else {
                reject(new Error(`Could not fetch file: ${response.statusCode} ${response.statusMessage}`));
                response.destroy();
            }
        }).on('error', (error) => reject(error));
    });
}

function readNodeResponseUpTo(response, maxBytes, onBuffer, onError) {
    const collector = createByteCollector(maxBytes);
    let finished = false;

    response.on('error', onError);
    if (collector.isFull()) {
        finish();
        response.destroy();
    } else {
        response.on('data', onData);
        response.on('end', finish);
    }

    function onData(chunk) {
        if (finished) {
            return;
        }
        collector.add(chunk);
        if (collector.isFull()) {
            finish();
            response.destroy();
        }
    }

    function finish() {
        finished = true;
        onBuffer(Buffer.from(collector.toArrayBuffer()));
    }
}

function totalSizeFromNodeResponse(response) {
    if (!response || !response.headers) {
        return undefined;
    }
    return totalSizeFromRangeHeaders(
        response.statusCode,
        response.headers['content-range'],
        response.headers['content-length']
    );
}

function requireNodeGet(url) {
    const http = NodeRequire.builtin(/^https:\/\//.test(url) ? 'https' : 'http');
    return http && http.get;
}

/**
 * Range-aware local file reader (Node `fs`). Opens, reads `[start, end)`,
 * closes.
 *
 * @param {string} filename
 * @param {{start?: number, end?: number, totalSize?: number}} [options]
 *        Pass `totalSize` (a previously-`stat`-ed size) to skip the
 *        `fs.stat` call on subsequent reads of the same file.
 * @returns {Promise<{buffer: Buffer, totalSize: number}>} If the file ends before the range does, `buffer` holds
 *          only the bytes that were there and `totalSize` is the position where the read stopped. Rejects when the range
 *          does not fit in a `Buffer`.
 */
export function readLocalFileRange(filename, {start = 0, end, totalSize} = {}) {
    return new Promise((resolve, reject) => {
        const fs = NodeRequire.builtin('fs');
        if (!fs) {
            return reject(new Error('Node file system support is not available.'));
        }
        fs.open(filename, (openErr, fd) => {
            if (openErr) {
                return reject(openErr);
            }
            const closeAndReject = (error) => fs.close(fd, () => reject(error));
            resolveTotalSize(fs, filename, totalSize, (statErr, total) => {
                if (statErr) {
                    return closeAndReject(statErr);
                }
                const effectiveEnd = (end === undefined || end === Infinity || end > total) ? total : end;
                const effectiveStart = Math.min(Math.max(0, start), effectiveEnd);
                const size = effectiveEnd - effectiveStart;
                let buffer;
                try {
                    buffer = Buffer.alloc(size);
                } catch (error) {
                    return closeAndReject(error);
                }
                if (size === 0) {
                    return fs.close(fd, (closeErr) => finishLocalRead(filename, closeErr, buffer, total, resolve));
                }
                readRange(fs, fd, buffer, effectiveStart, (readErr, bytesRead) => {
                    if (readErr) {
                        return closeAndReject(readErr);
                    }
                    const actualSize = bytesRead < size ? effectiveStart + bytesRead : total;
                    fs.close(fd, (closeErr) => finishLocalRead(filename, closeErr, buffer.subarray(0, bytesRead), actualSize, resolve));
                });
            });
        });
    });
}

function readRange(fs, fd, buffer, start, callback, offset = 0) {
    const length = Math.min(buffer.length - offset, MAX_READ_LENGTH);
    try {
        fs.read(fd, {buffer, offset, length, position: start + offset}, onRead);
    } catch (error) {
        callback(error);
    }

    function onRead(err, bytesRead) {
        if (err) {
            return callback(err);
        }
        const nextOffset = offset + bytesRead;
        if (bytesRead === 0 || nextOffset === buffer.length) {
            return callback(null, nextOffset);
        }
        readRange(fs, fd, buffer, start, callback, nextOffset);
    }
}

function resolveTotalSize(fs, filename, totalSize, cb) {
    if (totalSize !== undefined) {
        return cb(null, totalSize);
    }
    fs.stat(filename, (err, stat) => cb(err, err ? undefined : stat.size));
}

function finishLocalRead(filename, closeErr, buffer, total, resolve) {
    if (closeErr) {
        console.warn(`Could not close file ${filename}:`, closeErr); // eslint-disable-line no-console
    }
    resolve({buffer, totalSize: total});
}

/**
 * Range-aware `File`/`Blob` reader. Slices with `file.slice(start, end)` for a
 * partial range, then reads with `Blob.prototype.arrayBuffer`, falling back to
 * `FileReader.readAsArrayBuffer`.
 *
 * @param {File} file
 * @param {{start?: number, end?: number}} [range]
 * @returns {Promise<{buffer: ArrayBuffer, totalSize: number|undefined}>}
 */
export function readFileObjectRange(file, {start = 0, end} = {}) {
    return new Promise((resolve) => {
        const totalSize = typeof file.size === 'number' ? file.size : undefined;
        const blob = sliceFileObject(file, start, end, totalSize);
        resolve(readBlob(blob).then((buffer) => ({buffer, totalSize})));
    });
}

function sliceFileObject(file, start, end, totalSize) {
    const hasSlice = file && typeof file.slice === 'function';
    if (hasSlice && (start > 0 || (end !== undefined && end !== Infinity))) {
        const sliceEnd = (end === undefined || end === Infinity) ? totalSize : end;
        return file.slice(start, sliceEnd);
    }
    return file;
}

function readBlob(blob) {
    if (typeof blob.arrayBuffer === 'function') {
        return Promise.resolve(blob.arrayBuffer());
    }

    // IE, Safari before 14, Chrome before 76 and Firefox before 69 lack Blob.prototype.arrayBuffer.
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (readerEvent) => resolve(readerEvent.target.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(blob);
    });
}

/**
 * Concatenate two buffers. Returns a Node `Buffer` when both arguments
 * are Buffers, otherwise an `ArrayBuffer`. Either argument may be
 * nullish, in which case the other is returned as-is.
 *
 * @param {ArrayBuffer|Buffer|null|undefined} a
 * @param {ArrayBuffer|Buffer|null|undefined} b
 * @returns {ArrayBuffer|Buffer}
 */
export function concatBuffers(a, b) {
    if (!a) {
        return b;
    }
    if (!b) {
        return a;
    }
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(a) && Buffer.isBuffer(b)) {
        return Buffer.concat([a, b]);
    }
    const aBytes = bufferToBytes(a);
    const bBytes = bufferToBytes(b);
    const out = new Uint8Array(aBytes.byteLength + bBytes.byteLength);
    out.set(aBytes, 0);
    out.set(bBytes, aBytes.byteLength);
    return out.buffer;
}

function bufferToBytes(b) {
    if (b instanceof ArrayBuffer) {
        return new Uint8Array(b);
    }
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(b)) {
        return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    }
    if (isArrayBufferViewLike(b)) {
        return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    }
    return new Uint8Array(b);
}
