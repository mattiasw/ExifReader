/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {getVersionString} from './tag-names-utils.js';
import {getInteroperabilityIndexDescription} from './tag-names-interoperability-ifd-descriptions.js';

export default {
    0x0001: {
        name: 'InteroperabilityIndex',
        description: getInteroperabilityIndexDescription
    },
    0x0002: {
        name: 'InteroperabilityVersion',
        description: getVersionString
    },
    0x1000: 'RelatedImageFileFormat',
    0x1001: 'RelatedImageWidth',
    0x1002: 'RelatedImageHeight'
};
