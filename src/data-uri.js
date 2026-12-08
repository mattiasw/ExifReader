/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {getByteString, getHexDigitValue} from './utils.js';

// As fetch decides it: the media type ends in ";base64", in any case, spaces allowed.
const BASE64_MEDIA_TYPE = /; *base64 *$/i;

/**
 * Tells whether a string is a data: URL, as the URL parser reads one: the scheme in any case,
 * leading and trailing C0 control or space characters ignored, and a comma before any fragment.
 *
 * @param {string} string
 * @returns {boolean}
 */
export function isDataUri(string) {
    return /^data:[^,#]*,/i.test(trimC0ControlOrSpace(string));
}

/**
 * Decodes the payload of a data: URL as the data: URL processor does: leading and trailing C0
 * control or space characters and the fragment are dropped first.
 *
 * @param {string} dataUri A string that `isDataUri` accepts.
 * @param {function(string): *} decodeBase64WithoutAtob Decodes a base64 payload where there is no `atob`.
 * @returns {ArrayBuffer|*} The payload's bytes, or what `decodeBase64WithoutAtob` returns.
 * @throws {Error} `atob`'s own error for a payload that is not base64, and what `decodeBase64WithoutAtob` throws.
 */
export function decodeDataUri(dataUri, decodeBase64WithoutAtob) {
    const trimmedUri = trimC0ControlOrSpace(dataUri);
    const fragmentIndex = trimmedUri.indexOf('#');
    const dataUrl = fragmentIndex === -1 ? trimmedUri : trimmedUri.substring(0, fragmentIndex);
    const commaIndex = dataUrl.indexOf(',');
    const header = dataUrl.substring(0, commaIndex);
    const data = dataUrl.substring(commaIndex + 1);

    if (BASE64_MEDIA_TYPE.test(header)) {
        const base64 = percentDecodeBase64Payload(data);
        if (typeof atob !== 'undefined') {
            return binaryStringToArrayBuffer(atob(base64));
        }
        return decodeBase64WithoutAtob(base64);
    }

    return percentDecodeToBytes(data).buffer;
}

// The URL parser's set, U+0000 to U+0020, which is not String.prototype.trim's. Index loops, since a
// regex anchored at the end backtracks quadratically over a long inner run of these characters.
function trimC0ControlOrSpace(string) {
    let start = 0;
    let end = string.length;
    while (start < end && string.charCodeAt(start) <= 0x20) {
        start++;
    }
    while (end > start && string.charCodeAt(end - 1) <= 0x20) {
        end--;
    }
    return string.substring(start, end);
}

// WHATWG data: URL processing percent-decodes the body before the forgiving-base64 decode.
// A non-ASCII payload can never be valid base64, so it goes to the decoder unchanged.
function percentDecodeBase64Payload(data) {
    if (data.indexOf('%') === -1 || /[\u0080-\uffff]/.test(data)) {
        return data;
    }
    return getByteString(percentDecodeToBytes(data));
}

function binaryStringToArrayBuffer(string) {
    const bytes = new Uint8Array(string.length);
    for (let i = 0; i < string.length; i++) {
        bytes[i] = string.charCodeAt(i);
    }
    return bytes.buffer;
}

// WHATWG URL "string percent-decode" (used for data: URLs, RFC 2397): UTF-8 encode, then each %XX is one byte.
function percentDecodeToBytes(string) {
    const byteString = /[\u0080-\uffff]/.test(string) ? unescape(encodeURIComponent(string)) : string;
    const bytes = new Uint8Array(byteString.length - 2 * countPercentEscapes(byteString));
    let byteIndex = 0;
    for (let i = 0; i < byteString.length; i++) {
        if (isPercentEscape(byteString, i)) {
            bytes[byteIndex++] = getHexDigitValue(byteString.charCodeAt(i + 1)) * 16 + getHexDigitValue(byteString.charCodeAt(i + 2));
            i += 2;
        } else {
            bytes[byteIndex++] = byteString.charCodeAt(i);
        }
    }
    return bytes;
}

function countPercentEscapes(byteString) {
    let count = 0;
    for (let i = 0; i < byteString.length; i++) {
        if (isPercentEscape(byteString, i)) {
            count++;
            i += 2;
        }
    }
    return count;
}

function isPercentEscape(byteString, index) {
    return byteString.charCodeAt(index) === 0x25
        && index + 2 < byteString.length
        && getHexDigitValue(byteString.charCodeAt(index + 1)) !== -1
        && getHexDigitValue(byteString.charCodeAt(index + 2)) !== -1;
}
