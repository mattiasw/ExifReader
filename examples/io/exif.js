/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {createReader} from '../src/composable/core.js';
import {allFormats} from '../src/composable/formats.js';
import {allGroups} from '../src/composable/groups.js';
import {loadFromUrl} from '../src/composable/io.js';

const reader = createReader({formats: allFormats, groups: allGroups});

document.querySelector('form').addEventListener('submit', handleSubmit);

// >>> IGNORE: Helper code for interactive example.
document.querySelector('html').setAttribute('data-initialized', '');
// <<<

async function handleSubmit(event) {
    // >>> IGNORE: Helper code for interactive example.
    window.exifReaderClear();
    const requests = document.getElementById('requests');
    requests.classList.add('hidden');
    requests.textContent = '';
    // <<<
    event.preventDefault();

    const mode = event.target.elements.mode.value;
    const url = event.target.elements.url.value;

    try {
        const tags = await loadFromUrl(reader, url, getOptions(mode));

        // >>> IGNORE: Helper code for interactive example.
        for (const group of Object.keys(tags)) {
            if (group !== 'metadataRange') {
                window.exifReaderListTags(tags[group]);
            }
        }
        if (tags.metadataRange) {
            requests.textContent = `Requests: ${tags.metadataRange.requests}`;
            requests.classList.remove('hidden');
        }
        // <<<
    } catch (error) {
        // >>> IGNORE: Helper code for interactive example.
        window.exifReaderError(error.toString());
        // <<<
    }
}

function getOptions(mode) {
    if (mode === 'explicit-fetch') {
        // Passed as it is, not bound: loadFromUrl calls it detached.
        return {fetch: window.fetch};
    }
    if (mode === 'auto') {
        return {length: 'auto', includeOffsets: true};
    }
    return {};
}
