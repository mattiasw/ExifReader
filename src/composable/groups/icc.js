/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {isThenable, COMPRESSION_METHOD_NONE} from '../../utils.js';
import IccTags from '../../icc-tags.js';
import {parsedTags, getEmbeddableMergeDescriptor} from '../group-helpers.js';
import {GROUP_BRAND} from '../brand.js';

export const icc = {
    key: 'icc',
    consumes: ['icc'],
    emits: [],
    read: readIccBlock,
    merge: (block) => getEmbeddableMergeDescriptor(block, 'icc', 'carriedIcc'),
    suppressions: [{kind: 'icc', isSuppressed: isCarriedIccSuppressed}],
    fromExif: getIccBlockFromExif,
    brand: GROUP_BRAND,
};

// A compressed iCCP gives a thenable in async mode, which defers the block.
function readIccBlock(block, ctx) {
    if (!hasIccData(block)) {
        return undefined;
    }
    // A compressed profile is read only with the load's budgeted decompression
    // config, which only a png or jxl composition has.
    if (block.chunks[0].compressionMethod !== COMPRESSION_METHOD_NONE && ctx.decompressConfig === undefined) {
        return undefined;
    }
    const readTags = IccTags.read(block.dataView || ctx.dataView, block.chunks, ctx.options.async, ctx.decompressConfig);
    if (isThenable(readTags)) {
        return readTags.then((resolvedTags) => parsedTags('icc', resolvedTags, ctx));
    }
    return parsedTags('icc', readTags, ctx);
}

// The verdict is kept on the context: the finder blocks do not change within a
// load, and a PNG can hold thousands of raw profiles.
function isCarriedIccSuppressed(block, finderBlocks, ctx) {
    if (block.carried === undefined) {
        return false;
    }
    if (ctx.hasFinderIcc === undefined) {
        ctx.hasFinderIcc = finderBlocks.some((finderBlock) => finderBlock.kind === 'icc' && hasIccData(finderBlock));
    }
    return ctx.hasFinderIcc;
}

function hasIccData(iccBlock) {
    return iccBlock !== undefined && iccBlock.chunks.length > 0;
}

function getIccBlockFromExif(parsed, exif) {
    if (!parsed['ICC_Profile']) {
        return undefined;
    }
    const profile = parsed['ICC_Profile'].value;
    return {kind: 'icc', dataView: profile, chunks: [{offset: 0, length: profile.length, chunkNumber: 1, chunksTotal: 1}], carried: exif.carried};
}
