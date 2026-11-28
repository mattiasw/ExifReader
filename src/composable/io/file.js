/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {rangedLoad} from './ranged-load.js';
import NodeRequire from '../../node-require.js';

const NAME = 'loadFromFile';

/**
 * Reads the metadata of a local file with a reader made by createReader,
 * through `fs.openAsBlob` (Node 22.17 or later on Node 22, or Node 24 or
 * later). Any path node:fs reads is read: validate a path you did not choose
 * before passing it.
 *
 * @param {{load: function}} reader
 * @param {string|URL} path A path as node:fs reads it, or a file: URL object.
 * @param {object} [options] The reader's load options, checked by `reader.load` after the read, plus `length`
 *     (`undefined` or `null` for the whole file, a finite non-negative number for the first bytes, or `'auto'`
 *     with `includeOffsets: true`).
 * @returns {Promise<object>} What `reader.load` resolves for the bytes read. Never throws.
 */
export function loadFromFile(reader, path, options) {
    return rangedLoad(NAME, reader, options, [], () => openFile(path));
}

function openFile(path) {
    const fsPath = getFsPath(path);
    const fs = NodeRequire.builtin('fs');
    if (!fs) {
        throw new Error('Node file system support is not available.');
    }
    if (typeof fs.openAsBlob !== 'function') {
        throw new Error(NAME + ' needs fs.openAsBlob: Node 22.17 or later on Node 22, or Node 24 or later');
    }
    return Promise.resolve()
        .then(() => fs.openAsBlob(fsPath))
        .then(getBlobSource, (error) => {
            throw getOpenError(fsPath, error);
        });
}

function getFsPath(path) {
    if (typeof path === 'string') {
        return path;
    }
    // Not any object that stringifies to a URL: node:fs refuses an array, which a query string parser can give.
    if (!(path instanceof URL)) {
        throw new TypeError(NAME + ': path must be a string or a file: URL');
    }
    // Our own URL, so what node:fs gets is the URL that was checked.
    const url = new URL(path);
    if (url.protocol !== 'file:') {
        throw new TypeError(NAME + ': ' + url.protocol + ' URLs are not files: read them with loadFromUrl from exifreader/io');
    }
    return url;
}

function getBlobSource(blob) {
    return {
        // Always a slice: arrayBuffer() of the Blob of a FIFO itself blocks the thread until a writer comes.
        read: (range) => blob.slice(0, range.end === undefined ? blob.size : range.end).arrayBuffer(),
        // slice(start, Infinity) is empty, so a read to the end needs the size.
        readRange: (start, end) => blob.slice(start, end === Infinity ? blob.size : end).arrayBuffer()
            .then((buffer) => ({buffer, totalSize: blob.size, status: undefined}))
    };
}

// Node's own message for a file it cannot open names neither the file nor the reason.
function getOpenError(fsPath, cause) {
    const error = new Error(NAME + ': could not open \'' + fsPath + '\'' + (cause instanceof Error ? ': ' + cause.message : ''));
    error.cause = cause;
    return error;
}
