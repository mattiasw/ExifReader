/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {HTTP_STATUS_OK, HTTP_STATUS_RANGE_NOT_SATISFIABLE} from './fetch-range.js';
import {getDataViewFromBytes} from './utils.js';

const AUTO_INITIAL_LENGTH = 128 * 1024;
const AUTO_MAX_ITERATIONS = 4;
const AUTO_UNSUPPORTED_ERROR =
    'length: "auto" could not locate metadata in this file '
    + '(no metadata blocks found after reading the file — e.g. plain TIFF, '
    + 'bare JPEG XL codestream, or a file with no recognizable metadata).';
const TIFF_LITTLE_ENDIAN_SIGNATURE = 0x49492a00;
const TIFF_BIG_ENDIAN_SIGNATURE = 0x4d4d002a;
const JXL_CODESTREAM_SIGNATURE = 0xff0a;

/**
 * The `length: 'auto'` loop: reads growing ranges until the parsed
 * `metadataRange` is complete, then attaches `buffer`, `fetched` and
 * `requests` to it.
 *
 * @param {{
 *     readRange: function(number, number, {totalSize: (number|undefined)}): Promise<{buffer: *, totalSize: (number|undefined), status: (number|undefined)}>,
 *     parse: function(*): (object|Promise<object>),
 *     concat: function(*, *): *,
 *     sliceToEnd: function(*, number): *
 * }} io `readRange(start, end, {totalSize})` reads `[start, end)`, `end` possibly `Infinity`; `parse(buffer)`
 *     resolves the tags of the bytes read so far; `concat(a, b)` joins two buffers, either possibly nullish;
 *     `sliceToEnd(buffer, end)` cuts the bytes read at `metadataRange.end`.
 * @returns {Promise<object>} The tags of the last parse. Rejects when the whole file gave no `metadataRange`,
 *     or the first read of a file that starts as a plain TIFF or a bare JPEG XL codestream gave none.
 */
export function adaptiveLoop({readRange, parse, concat, sliceToEnd}) {
    return runAdaptiveIteration({
        buffer: null,
        fetched: 0,
        requests: 0,
        totalSize: undefined,
        need: AUTO_INITIAL_LENGTH,
        iter: 0,
        hadRange: false,
    });

    function runAdaptiveIteration(state) {
        if (state.iter >= AUTO_MAX_ITERATIONS) {
            return runAdaptiveFallback(state);
        }
        if (state.totalSize !== undefined) {
            state.need = Math.min(state.need, state.totalSize);
        }
        if (state.need <= state.fetched) {
            return runAdaptiveFallback(state);
        }
        return readRange(state.fetched, state.need, {totalSize: state.totalSize})
            .then((chunk) => {
                state.requests++;
                if (isAnswerPastEndOfFile(state, chunk)) {
                    if (state.need === Infinity) {
                        // An open-ended read has no end to be past, so this answer is the end of the file.
                        state.totalSize = state.fetched;
                        return parseAndDecide(state);
                    }
                    // A server may answer 416 to a range whose end, not start, is past the file.
                    return confirmEndOfFile(state).then(() => parseAndDecide(state));
                }
                if (chunk.status === HTTP_STATUS_RANGE_NOT_SATISFIABLE) {
                    // A 416 on the first read: the server refuses ranges,
                    // so fall back to a full GET.
                    return handleAdaptive416(state);
                }
                mergeAdaptiveChunk(state, chunk, state.need);
                return parseAndDecide(state);
            });
    }

    function confirmEndOfFile(state) {
        return readRange(state.fetched, Infinity, {totalSize: state.totalSize})
            .then((chunk) => {
                state.requests++;
                if (isAnswerPastEndOfFile(state, chunk)) {
                    state.totalSize = state.fetched;
                    return;
                }
                mergeAdaptiveChunk(state, chunk, Infinity);
                if (chunk.totalSize === undefined) {
                    state.totalSize = state.fetched;
                }
            });
    }

    function parseAndDecide(state) {
        return Promise.resolve(parse(state.buffer))
            .then((tags) => decideAdaptiveNext(state, tags));
    }

    function decideAdaptiveNext(state, tags) {
        const range = tags && tags.metadataRange;
        if (range && range.complete) {
            return attachAdaptiveFields(tags, state.buffer, state.fetched, state.requests);
        }

        // No metadataRange yet does not mean unsupported: the ISO-BMFF `meta` box may be past the buffer.
        // Reject only after a full-file read, or at once for a format that never gets a metadataRange.
        const reachedEnd = state.totalSize !== undefined && state.fetched >= state.totalSize;
        if (!range && (reachedEnd || startsWithoutMetadataContainer(state.buffer))) {
            throw new Error(AUTO_UNSUPPORTED_ERROR);
        }

        state.hadRange = state.hadRange || Boolean(range);
        const nextNeed = pickNextNeed({range, totalSize: state.totalSize, fetched: state.fetched, hadRange: state.hadRange});
        if (nextNeed <= state.fetched) {
            if (range) {
                return attachAdaptiveFields(tags, state.buffer, state.fetched, state.requests);
            }
            throw new Error(AUTO_UNSUPPORTED_ERROR);
        }
        state.need = nextNeed;
        state.iter++;
        return runAdaptiveIteration(state);
    }

    function handleAdaptive416(state) {
        return readRange(0, Infinity, {totalSize: undefined})
            .then((full) => {
                state.requests++;
                state.buffer = full.buffer;
                state.fetched = bufferByteLength(state.buffer);
                if (full.totalSize !== undefined) {
                    state.totalSize = full.totalSize;
                }
                return Promise.resolve(parse(state.buffer));
            })
            .then((tags) => {
                if (!tags || !tags.metadataRange) {
                    throw new Error(AUTO_UNSUPPORTED_ERROR);
                }
                return attachAdaptiveFields(tags, state.buffer, state.fetched, state.requests);
            });
    }

    function runAdaptiveFallback(state) {
        // Iteration cap reached. Fall back to full read for correctness.
        console.warn( // eslint-disable-line no-console
            `ExifReader: length:"auto" did not converge in ${AUTO_MAX_ITERATIONS} iterations; falling back to full read.`
        );
        let chunkPromise;
        if (state.totalSize !== undefined && state.fetched < state.totalSize) {
            chunkPromise = readFallbackChunk(state, state.totalSize);
        } else if (state.totalSize === undefined) {
            chunkPromise = readFallbackChunk(state, Infinity);
        } else {
            chunkPromise = Promise.resolve();
        }
        return chunkPromise
            .then(() => Promise.resolve(parse(state.buffer)))
            .then((tags) => {
                if (!tags || !tags.metadataRange) {
                    throw new Error(AUTO_UNSUPPORTED_ERROR);
                }
                return attachAdaptiveFields(tags, state.buffer, state.fetched, state.requests);
            });
    }

    function readFallbackChunk(state, end) {
        return readRange(state.fetched, end, {totalSize: state.totalSize})
            .then((chunk) => {
                state.requests++;
                if (!isAnswerPastEndOfFile(state, chunk)) {
                    mergeAdaptiveChunk(state, chunk, end);
                }
            });
    }

    function mergeAdaptiveChunk(state, chunk, requestedEnd) {
        // HTTP 200 on a Range request means the server ignored Range and
        // sent the full body. Replace the buffer instead of concatenating to
        // avoid corrupting offsets.
        if (chunk.status === HTTP_STATUS_OK && state.fetched > 0) {
            state.buffer = chunk.buffer;
            state.fetched = bufferByteLength(state.buffer);
            if (chunk.totalSize !== undefined) {
                state.totalSize = chunk.totalSize;
            }
        } else {
            if (chunk.totalSize !== undefined && state.totalSize === undefined) {
                state.totalSize = chunk.totalSize;
            }
            state.buffer = concat(state.buffer, chunk.buffer);
            state.fetched = bufferByteLength(state.buffer);
        }
        if (isWholeBodyWithNoSize(chunk, requestedEnd)) {
            state.totalSize = state.fetched;
        }
    }

    function attachAdaptiveFields(tags, buffer, fetched, requests) {
        const end = tags.metadataRange.end;
        // `buffer` = minimal slice for re-extraction. `fetched` = bytes
        // actually read (may exceed `end` due to fixed-size chunks).
        tags.metadataRange.buffer = sliceToEnd(buffer, end);
        tags.metadataRange.fetched = fetched;
        tags.metadataRange.requests = requests;
        return tags;
    }
}

function isWholeBodyWithNoSize(chunk, requestedEnd) {
    // The body was cut at `requestedEnd`, so a shorter 200 is the whole file.
    return chunk.status === HTTP_STATUS_OK
        && chunk.totalSize === undefined
        && bufferByteLength(chunk.buffer) < requestedEnd;
}

function isAnswerPastEndOfFile(state, chunk) {
    if (state.fetched === 0) {
        return false;
    }
    return chunk.status === HTTP_STATUS_RANGE_NOT_SATISFIABLE || bufferByteLength(chunk.buffer) === 0;
}

// A plain TIFF or a bare JPEG XL codestream, told by its first bytes. A JPEG XL container is neither.
function startsWithoutMetadataContainer(buffer) {
    const length = bufferByteLength(buffer);
    if (length < 2) {
        return false;
    }
    const dataView = getDataViewFromBytes(buffer);
    if (dataView.getUint16(0) === JXL_CODESTREAM_SIGNATURE) {
        return true;
    }
    if (length < 4) {
        return false;
    }
    const signature = dataView.getUint32(0);
    return signature === TIFF_LITTLE_ENDIAN_SIGNATURE || signature === TIFF_BIG_ENDIAN_SIGNATURE;
}

function pickNextNeed({range, totalSize, fetched, hadRange}) {
    if (range) {
        return Math.min(
            Math.max(range.end, fetched * 2),
            totalSize !== undefined ? totalSize : Infinity
        );
    }
    // No blocks yet. Jump straight to EOF if known. Avoids burning the
    // iteration cap on ISO-BMFF where `meta` sits near EOF.
    if (totalSize !== undefined) {
        return totalSize;
    }
    // A range that is gone means the finder walked to its end, so read the rest: a bounded read
    // past the end of the file would be answered 416 and need a confirming read.
    return hadRange ? Infinity : fetched * 2;
}

/**
 * @param {*} buffer
 * @returns {number} The byte length of a buffer, view or Node Buffer, and 0 for a nullish one.
 */
export function bufferByteLength(buffer) {
    if (!buffer) {
        return 0;
    }
    if (typeof buffer.byteLength === 'number') {
        return buffer.byteLength;
    }
    if (typeof buffer.length === 'number') {
        return buffer.length;
    }
    return 0;
}
