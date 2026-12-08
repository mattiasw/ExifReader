/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {rangedLoad} from './ranged-load.js';
import {fetchRange, isByteLimit, HTTP_STATUS_OK} from '../../fetch-range.js';
import {decodeDataUri, isDataUri} from '../../data-uri.js';
import {DEFAULT_MAX_DECOMPRESSED_SIZE} from '../../utils.js';

const NAME = 'loadFromUrl';

/**
 * Reads the metadata of the file at a URL with a reader made by createReader.
 * http:, https: and blob: URLs are fetched, through `options.fetch` when it
 * is given, else the global fetch; data: URLs are decoded and never fetched.
 * No host is refused: validate a URL you did not choose before passing it.
 *
 * @param {{load: function}} reader
 * @param {string|URL} url Resolved as fetch resolves it.
 * @param {object} [options] The reader's load options, checked by `reader.load` after the read, plus `length`
 *     (`undefined` or `null` for the whole file, a finite non-negative number for the first bytes, or `'auto'`
 *     with `includeOffsets: true`), `fetch`, a function called as `fetch(url, init)`, and `maxBytes`, the most
 *     bytes read from a server with `length: 'auto'` or without `length` (128 MiB by default, `Infinity` for no
 *     limit).
 * @returns {Promise<object>} What `reader.load` resolves for the bytes read. Never throws.
 */
export function loadFromUrl(reader, url, options) {
    return rangedLoad(NAME, reader, options, ['fetch', 'maxBytes'],
        (ioOptions) => openUrl(url, ioOptions.fetch, ioOptions.maxBytes));
}

function openUrl(url, fetchOption, maxBytesOption) {
    if (fetchOption !== undefined && typeof fetchOption !== 'function') {
        throw new TypeError(NAME + ': the fetch option must be a function');
    }
    const limit = getByteLimit(maxBytesOption);
    const href = resolveUrl(url);
    const protocol = new URL(href).protocol;
    if (protocol === 'data:') {
        return openDataUrl(href);
    }
    if (protocol === 'http:' || protocol === 'https:' || protocol === 'blob:') {
        return openFetchedUrl(href, fetchOption !== undefined ? fetchOption : getGlobalFetch(), limit);
    }
    if (protocol === 'file:') {
        throw new TypeError(NAME + ': a file: URL is read with loadFromFile from exifreader/io: pass it as a URL object,'
            + ' new URL(url), since a string there is a path');
    }
    throw new TypeError(NAME + ': unsupported URL scheme ' + protocol + ' (use an http:, https:, blob: or data: URL)');
}

function getByteLimit(maxBytes) {
    if (maxBytes === undefined) {
        return DEFAULT_MAX_DECOMPRESSED_SIZE;
    }
    if (maxBytes !== Infinity && !isByteLimit(maxBytes)) {
        throw new TypeError(NAME + ': the maxBytes option must be a non-negative integer or Infinity');
    }
    return maxBytes;
}

// Request resolves a relative URL against the document's base URL, as fetch does.
function resolveUrl(url) {
    if (typeof Request !== 'undefined') {
        return new Request(url).url;
    }
    return new URL(url).href;
}

function openDataUrl(href) {
    if (!isDataUri(href)) {
        throw new TypeError(NAME + ': the data: URL has no comma');
    }
    return {
        bytes: decodeDataUri(href, throwWithoutAtob),
        noMetadataMessage: NAME + ': length: "auto" found no metadata in the data: URL'
    };
}

function throwWithoutAtob() {
    throw new Error(NAME + ': decoding a base64 data: URL needs atob');
}

function getGlobalFetch() {
    return typeof fetch === 'function' ? fetch : undefined;
}

function openFetchedUrl(href, fetchFunction, limit) {
    if (fetchFunction === undefined) {
        throw new Error(NAME + ': there is no global fetch: pass the fetch option');
    }
    return {
        read: (range) => readUrl(fetchFunction, href, range, limit),
        readRange: (start, end) => readUrlRange(fetchFunction, href, limit, start, end)
    };
}

function readUrl(fetchFunction, href, range, limit) {
    if (range.end !== undefined) {
        return fetchRange(fetchFunction, href, range).then((result) => result.buffer);
    }
    // One byte over the limit tells a file of more than `limit` bytes from one of exactly `limit`.
    return fetchRange(fetchFunction, href, {start: 0, maxBytes: limit + 1}).then((result) => {
        if (result.buffer.byteLength > limit) {
            throw getOverLimitError(limit);
        }
        return result.buffer;
    });
}

function readUrlRange(fetchFunction, href, limit, start, end) {
    if (start >= limit) {
        return Promise.reject(getOverLimitError(limit));
    }
    return fetchRange(fetchFunction, href, {
        start,
        // An open end stays open: the read after a 416 must go without a Range header.
        // `end < limit` also turns a NaN end into the limit.
        end: end === Infinity ? Infinity : (end < limit ? end : limit),
        // Capped at `end`, not `end - start`: a 200 replaces the bytes held from byte 0.
        maxBytes: isByteLimit(end) && end <= limit ? end : limit + 1
    }).then((chunk) => {
        if ((chunk.status === HTTP_STATUS_OK ? 0 : start) + chunk.buffer.byteLength > limit) {
            throw getOverLimitError(limit);
        }
        return chunk;
    });
}

function getOverLimitError(limit) {
    return new Error(NAME + ': reading the URL needs more than maxBytes (' + limit + ' bytes);'
        + ' pass a larger maxBytes, or Infinity for no limit');
}
