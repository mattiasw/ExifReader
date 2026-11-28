/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {rangedLoad} from './ranged-load.js';
import {fetchRange} from '../../fetch-range.js';
import {decodeDataUri} from '../../data-uri.js';

const NAME = 'loadFromUrl';
// As fetch decides it: the media type ends in ";base64", in any case, spaces allowed.
const BASE64_MEDIA_TYPE = /; *base64 *$/i;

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
 *     with `includeOffsets: true`) and `fetch`, a function called as `fetch(url, init)`.
 * @returns {Promise<object>} What `reader.load` resolves for the bytes read. Never throws.
 */
export function loadFromUrl(reader, url, options) {
    return rangedLoad(NAME, reader, options, ['fetch'], (ioOptions) => openUrl(url, ioOptions.fetch));
}

function openUrl(url, fetchOption) {
    if (fetchOption !== undefined && typeof fetchOption !== 'function') {
        throw new TypeError(NAME + ': the fetch option must be a function');
    }
    const href = resolveUrl(url);
    const protocol = new URL(href).protocol;
    if (protocol === 'data:') {
        return openDataUrl(href);
    }
    if (protocol === 'http:' || protocol === 'https:' || protocol === 'blob:') {
        return openFetchedUrl(href, fetchOption !== undefined ? fetchOption : getGlobalFetch());
    }
    if (protocol === 'file:') {
        throw new TypeError(NAME + ': a file: URL is read with loadFromFile from exifreader/io: pass it as a URL object,'
            + ' new URL(url), since a string there is a path');
    }
    throw new TypeError(NAME + ': unsupported URL scheme ' + protocol + ' (use an http:, https:, blob: or data: URL)');
}

// Request resolves a relative URL against the document's base URL, as fetch does.
function resolveUrl(url) {
    if (typeof Request !== 'undefined') {
        return new Request(url).url;
    }
    return new URL(url).href;
}

function openDataUrl(href) {
    const fragmentIndex = href.indexOf('#');
    const dataUrl = fragmentIndex === -1 ? href : href.substring(0, fragmentIndex);
    const commaIndex = dataUrl.indexOf(',');
    if (commaIndex === -1) {
        throw new TypeError(NAME + ': the data: URL has no comma');
    }
    const header = BASE64_MEDIA_TYPE.test(dataUrl.substring('data:'.length, commaIndex)) ? 'data:;base64,' : 'data:,';
    return {
        bytes: decodeDataUri(header + dataUrl.substring(commaIndex + 1), throwWithoutAtob),
        noMetadataMessage: NAME + ': length: "auto" found no metadata in the data: URL'
    };
}

function throwWithoutAtob() {
    throw new Error(NAME + ': decoding a base64 data: URL needs atob');
}

function getGlobalFetch() {
    return typeof fetch === 'function' ? fetch : undefined;
}

function openFetchedUrl(href, fetchFunction) {
    if (fetchFunction === undefined) {
        throw new Error(NAME + ': there is no global fetch: pass the fetch option');
    }
    return {
        read: (range) => fetchRange(fetchFunction, href, range).then((result) => result.buffer),
        // Capped at `end`, not `end - start`: a 200 replaces the buffer from byte 0.
        readRange: (start, end) => fetchRange(fetchFunction, href, {start, end, maxBytes: end})
    };
}
