/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {legacyRange, rejectInvalidLength} from '../../fetch-range.js';
import {adaptiveLoop} from '../../adaptive-loop.js';
import {concatChunks, objectAssign} from '../../utils.js';

/**
 * What loadFromUrl and loadFromFile share: checks the reader and the options,
 * splits the io options off the ones `reader.load` gets, and reads the source
 * the caller opens as the `length` option says. The forwarded options are
 * checked by `reader.load` itself, so a bad one rejects after the read.
 *
 * @param {string} name The io function's name, which starts the messages of the checks.
 * @param {*} reader A reader made by createReader.
 * @param {*} options `undefined` or an object.
 * @param {Array<string>} ioKeys The option names besides `length` that are the io function's own.
 * @param {function(object): (object|Promise<object>)} openSource Called once the checks pass, with the values
 *     of `length` and the `ioKeys` options. Returns, or resolves, either `{bytes, noMetadataMessage}` for bytes
 *     in memory, which are parsed whole whatever a numeric `length` says, or `{read, readRange}`, where
 *     `read(range)` resolves an ArrayBuffer of `{start: 0, end?, maxBytes?}` and `readRange(start, end)`
 *     resolves `{buffer, totalSize, status}` for the `length: 'auto'` loop.
 * @returns {Promise<object>} What `reader.load` resolves; with `length: 'auto'` its `metadataRange` also has
 *     `buffer`, `fetched` and `requests`. Never throws.
 */
export function rangedLoad(name, reader, options, ioKeys, openSource) {
    return Promise.resolve().then(() => {
        const load = getReaderLoad(name, reader);
        const given = getOptions(name, options);
        const ioOptions = {length: given.length};
        for (let i = 0; i < ioKeys.length; i++) {
            ioOptions[ioKeys[i]] = given[ioKeys[i]];
        }
        const forwarded = withoutKeys(given, ['length'].concat(ioKeys));
        const isAuto = ioOptions.length === 'auto';
        const range = isAuto ? undefined : legacyRange(ioOptions);
        if (!isAuto && !range) {
            return rejectInvalidLength();
        }
        if (isAuto) {
            assertAutoOptions(name, forwarded);
        }
        const parse = (buffer) => load.call(reader, buffer, forwarded);
        return Promise.resolve(openSource(ioOptions))
            .then((source) => readSource(source, isAuto, range, parse));
    });
}

function getReaderLoad(name, reader) {
    const load = reader !== null && typeof reader === 'object' ? reader.load : undefined;
    if (typeof load !== 'function') {
        throw new TypeError(name + ': reader must be a reader made by createReader');
    }
    return load;
}

function getOptions(name, options) {
    if (options === undefined) {
        return {};
    }
    if (options === null || typeof options !== 'object') {
        throw new TypeError(name + ': options must be an object');
    }
    return options;
}

function withoutKeys(options, keys) {
    const copy = objectAssign({}, options);
    keys.forEach((key) => {
        delete copy[key];
    });
    return copy;
}

function assertAutoOptions(name, options) {
    if (options.includeOffsets !== true || options.expanded === false) {
        throw new TypeError(name + ': length: "auto" needs includeOffsets: true, and expanded true or left out');
    }
}

function readSource(source, isAuto, range, parse) {
    if (source.bytes !== undefined) {
        return isAuto ? parseInMemory(source, parse) : parse(source.bytes);
    }
    if (isAuto) {
        return adaptiveLoop({readRange: source.readRange, parse, concat, sliceToEnd});
    }
    return Promise.resolve(source.read(range)).then(parse);
}

function parseInMemory(source, parse) {
    return Promise.resolve(parse(source.bytes)).then((tags) => {
        if (!tags || !tags.metadataRange) {
            throw new Error(source.noMetadataMessage);
        }
        tags.metadataRange.buffer = sliceToEnd(source.bytes, tags.metadataRange.end);
        tags.metadataRange.fetched = tags.metadataRange.buffer.byteLength;
        tags.metadataRange.requests = 0;
        return tags;
    });
}

/**
 * @param {ArrayBuffer|null|undefined} a
 * @param {ArrayBuffer|null|undefined} b
 * @returns {ArrayBuffer|null|undefined} The other one when one is nullish, else one ArrayBuffer of `a`, then `b`.
 */
export function concat(a, b) {
    if (a === null || a === undefined) {
        return b;
    }
    if (b === null || b === undefined) {
        return a;
    }
    return concatChunks([new Uint8Array(a), new Uint8Array(b)], a.byteLength + b.byteLength);
}

/**
 * @param {ArrayBuffer|null|undefined} buffer
 * @param {*} end
 * @returns {ArrayBuffer|null|undefined} The first `end` bytes of `buffer`, or `buffer` itself when it is nullish
 *     or `end` is not a non-negative number.
 */
export function sliceToEnd(buffer, end) {
    if (!buffer || typeof end !== 'number' || end < 0) {
        return buffer;
    }
    return buffer.slice(0, Math.min(end, buffer.byteLength));
}
