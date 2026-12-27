/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {findTableDescription} from './tag-names-utils.js';

export function getInteroperabilityIndexDescription(value) {
    return findTableDescription({
        R98: 'Exif R98 file or DCF basic file',
        THM: 'DCF thumbnail file',
        R03: 'DCF option file'
    }, value);
}
