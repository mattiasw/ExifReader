/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// A block's position in each mode is the index of its slot. Expanded output
// takes its key order from the first block of each group: discovery order,
// with the groups an Exif block carries just before it. In flat output a later
// block wins a key clash, so Exif wins over the groups it carries except an
// ApplicationNotes XMP packet.
export const MERGE_ORDER = {
    expanded: [
        'file', 'jfif',
        'carriedIptc', 'carriedXmp', 'carriedPhotoshop', 'carriedIcc', 'carriedMakerNotes', 'exif',
        'iptc', 'xmp', 'brobExif', 'brobXmp', 'icc', 'mpf',
        'pngFile', 'pngText', 'deferredPngText', 'pngChunk', 'riff', 'gif', 'jxlFile', 'isoBmffFile',
        'gps', 'composite', 'thumbnail', 'fileType', 'metadataRange',
    ],
    flat: [
        'file', 'jfif',
        'carriedIptc', 'carriedPhotoshop', 'carriedIcc', 'carriedMakerNotes', 'exif', 'carriedXmp',
        'iptc', 'xmp', 'brobExif', 'brobXmp', 'icc', 'mpf',
        'pngFile', 'pngText', 'deferredPngText', 'pngChunk', 'riff', 'gif', 'jxlFile', 'isoBmffFile',
        'gps', 'composite', 'thumbnail', 'fileType', 'metadataRange',
    ],
};

export const CORE_MERGE_MODES = {
    assign: assignGroupTags,
    merge: mergeGroupTags,
    nested: mergeNestedBlocks,
    thumbnail: removeThumbnailTag,
    fileType: addFileType,
    metadataRange: addMetadataRange,
};

/**
 * Merges the blocks into the returned tags, in the order MERGE_ORDER gives the
 * current mode, whatever order they were pushed in.
 *
 * A block has a `slot` (its place in MERGE_ORDER) and a `mode` (a key of
 * `modes` or of CORE_MERGE_MODES). A tag block also has the `group` it merges
 * into and its parsed `tags`; a `nested` container has `blocks`, merged among
 * themselves in slot order at the container's position. A metadataRange block
 * carries `metadataBlocks`, `metadataTruncated` and, when the finder reported
 * one, `metadataResumeEnd`.
 *
 * `modes` holds the modes the composed formats and groups bring, each
 * `(tags, block, context) => tags`; one of them wins over a core mode of the
 * same name.
 *
 * The top level merges in place, so a PNG with thousands of text chunk blocks
 * stays linear.
 *
 * `tagFilterIsReadCap` says the tag filter is active only because includeTags
 * caps what is read; flat Composite then reads every parsed tag block, returned
 * or not, merged in flat order as an unfiltered load merges them.
 *
 * @returns {object} The tags.
 */
export function buildTagsFromMergeBlocks({
    mergeBlocks,
    parsedGroups,
    expanded,
    tagFilter,
    tagFilterIsReadCap,
    dataView,
    fileType,
    modes = {},
    deps,
}) {
    const context = {
        parsedGroups,
        expanded,
        tagFilter,
        compositeInput: tagFilterIsReadCap && !expanded && tagFilter.shouldReturnGroup('composite') ? {} : undefined,
        dataView,
        fileType,
        thumbnails: [],
        modes,
        deps,
        merge: createInPlaceMerge(deps),
    };
    const orderedBlocks = getBlocksInMergeOrder(mergeBlocks, expanded);
    let tags = {};

    for (let i = 0; i < orderedBlocks.length; i++) {
        tags = applyMergeMode(tags, orderedBlocks[i], context);
    }

    return tags;
}

// Sorts by position, then push order, without relying on a stable sort.
function getBlocksInMergeOrder(blocks, expanded) {
    const order = expanded ? MERGE_ORDER.expanded : MERGE_ORDER.flat;

    return blocks
        .map((block, index) => ({block, index, position: order.indexOf(block.slot)}))
        .sort((a, b) => (a.position - b.position) || (a.index - b.index))
        .map((entry) => entry.block);
}

function applyMergeMode(tags, block, context) {
    const mode = context.modes[block.mode] || CORE_MERGE_MODES[block.mode];
    return mode(tags, block, context);
}

/**
 * Merges one block into the tags with the function its mode names.
 *
 * @param {object} context The block, the tags so far and the merge state; see
 * buildTagsFromMergeBlocks for the block shape and `modes`. `merge` defaults
 * to a copying merge and `thumbnails` to a new list.
 * @returns {object} The tags, which flat output replaces rather than mutates.
 */
export function mergeBlock({
    block,
    tags,
    parsedGroups,
    expanded,
    tagFilter,
    dataView,
    fileType,
    thumbnails = [],
    modes = {},
    deps,
    merge = createCopyingMerge(deps),
}) {
    return applyMergeMode(tags, block, {
        parsedGroups,
        expanded,
        tagFilter,
        dataView,
        fileType,
        thumbnails,
        modes,
        deps,
        merge,
    });
}

/**
 * Merges a tag block by assigning its group: it writes the parsed group
 * whether or not the group is returned, since gps, composite and metadataRange
 * read it, adds the tags to the Composite input and merges the returned tags.
 *
 * @returns {object} The tags.
 */
export function assignGroupTags(tags, block, context) {
    context.parsedGroups[block.group] = block.tags;
    addToCompositeInput(block.tags, context);
    if (!context.tagFilter.shouldReturnGroup(block.group)) {
        return tags;
    }
    const returnedTags = context.deps.filterTagsForReturn(block.group, block.tags, context.tagFilter);

    return mergeAssignGroup(tags, block.group, returnedTags, context.expanded, context.deps);
}

/**
 * Adds a block's parsed tags to the flat Composite input, when the merge
 * collects one (see tagFilterIsReadCap in buildTagsFromMergeBlocks).
 */
export function addToCompositeInput(blockTags, context) {
    if (context.compositeInput) {
        context.deps.objectAssign(context.compositeInput, blockTags);
    }
}

export function mergeAssignGroup(tags, groupKey, returnedTags, expanded, deps) {
    if (expanded) {
        tags[groupKey] = returnedTags;

        return tags;
    }

    return deps.objectAssign({}, tags, getTagsForFlat(groupKey, returnedTags, deps));
}

// Every XMP block drops the raw packet in flat output.
function getTagsForFlat(groupKey, returnedTags, deps) {
    if (groupKey !== 'xmp') {
        return returnedTags;
    }
    const xmpTagsWithoutRaw = deps.objectAssign({}, returnedTags);
    delete xmpTagsWithoutRaw._raw;

    return xmpTagsWithoutRaw;
}

function mergeGroupTags(tags, block, context) {
    context.merge.group(context.parsedGroups, block.group, block.tags);
    addToCompositeInput(block.tags, context);
    if (!context.tagFilter.shouldReturnGroup(block.group)) {
        return tags;
    }
    const returnedTags = context.deps.filterTagsForReturn(block.group, block.tags, context.tagFilter);

    if (context.expanded) {
        context.merge.group(tags, block.group, returnedTags);

        return tags;
    }

    return context.merge.topLevel(tags, getTagsForFlat(block.group, returnedTags, context.deps));
}

// The blocks of one container (an Exif block with the groups it carries, or
// the uncompressed text chunks of a PNG) merge among themselves in slot order.
function mergeNestedBlocks(tags, block, context) {
    return mergeEmbeddedBlocks(tags, block.blocks, context);
}

function mergeEmbeddedBlocks(tags, blocks, context) {
    const orderedBlocks = getBlocksInMergeOrder(blocks, context.expanded);

    for (let i = 0; i < orderedBlocks.length; i++) {
        tags = applyMergeMode(tags, orderedBlocks[i], context);
    }

    return tags;
}

/**
 * The core thumbnail mode, which the thumbnail group's mode also runs.
 *
 * @returns {object} The tags without a top-level Thumbnail tag.
 */
export function removeThumbnailTag(tags) {
    // Flat output can already hold an XMP or PNG text tag named Thumbnail.
    delete tags.Thumbnail;
    return tags;
}

function addFileType(tags, block, context) {
    // Flat output can already hold an XMP or PNG text tag named FileType.
    delete tags.FileType;

    if (
        context.fileType
        && context.tagFilter.shouldReturnGroup('file')
        && context.tagFilter.shouldReturnTag('file', 'FileType')
    ) {
        if (context.expanded) {
            if (!tags.file) {
                tags.file = {};
            }
            tags.file.FileType = context.fileType;
        } else {
            tags.FileType = context.fileType;
        }
    }

    return tags;
}

// Expanded output only.
function addMetadataRange(tags, block, context) {
    if (!context.expanded) {
        return tags;
    }
    const metadataRange = buildMetadataRange(
        block.metadataBlocks,
        block.metadataTruncated,
        block.metadataResumeEnd,
        context.dataView,
        context.parsedGroups
    );
    if (metadataRange) {
        tags.metadataRange = metadataRange;
    }
    return tags;
}

function createCopyingMerge(deps) {
    return {
        group(holder, key, source) {
            holder[key] = !holder[key] ? source : deps.objectAssign({}, holder[key], source);
        },
        topLevel(tags, source) {
            return deps.objectAssign({}, tags, source);
        },
    };
}

function createInPlaceMerge(deps) {
    const ownedContainers = [];

    return {
        group(holder, key, source) {
            holder[key] = own(holder[key]);
            deps.objectAssign(holder[key], source);
        },
        topLevel(tags, source) {
            return deps.objectAssign(own(tags), source);
        },
    };

    // Earlier blocks can share these containers (tags.png can be tags.pngFile or the
    // synchronous text chunks' tags), so each is copied once before merging in place.
    function own(container) {
        if (ownedContainers.indexOf(container) !== -1) {
            return container;
        }
        const copy = deps.objectAssign({}, container);
        ownedContainers.push(copy);
        return copy;
    }
}

function buildMetadataRange(metadataBlocks, metadataTruncated, metadataResumeEnd, dataView, parsedGroups) {
    const blocks = (metadataBlocks || []).slice();
    const finderTruncated = !!metadataTruncated;

    if (parsedGroups && parsedGroups.mpf && Array.isArray(parsedGroups.mpf.Images)) {
        for (let i = 0; i < parsedGroups.mpf.Images.length; i++) {
            const image = parsedGroups.mpf.Images[i];
            if (!image || !image.ImageOffset || !image.ImageSize) {
                continue;
            }
            const offset = image.ImageOffset.value;
            const size = image.ImageSize.value;
            // Skip the primary self-reference (offset 0), malformed entries,
            // and zero-length entries.
            if (typeof offset !== 'number' || offset <= 0
                || typeof size !== 'number' || size <= 0) {
                continue;
            }
            blocks.push({
                type: 'mpfImage',
                start: offset,
                end: offset + size,
            });
        }
    }

    blocks.sort((a, b) => a.start - b.start);

    const first = blocks[0];
    // With no block listed yet, the finder's resume end alone says how far to read.
    let end = (finderTruncated && metadataResumeEnd) || 0;
    for (let i = 0; i < blocks.length; i++) {
        if (blocks[i].end > end) {
            end = blocks[i].end;
        }
    }
    if (!first && !end) {
        return undefined;
    }

    const byteLength = dataView && typeof dataView.byteLength === 'number' ? dataView.byteLength : 0;
    const complete = !finderTruncated && end <= byteLength;

    return {start: first ? first.start : 0, end, complete, blocks};
}
