/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {createRequire} from 'module';
import parseConfig from '../../bin/parse-config.js';

const require = createRequire(import.meta.url);
const {assertMarkersAreUnique, assertProbeTableIsConsistent, getUnaccountedModules} = require('../bundle-size/markers.js');

describe('bundle-size markers', () => {
    it('uses markers that occur in exactly one source file', () => {
        assertMarkersAreUnique();
    });

    it('keeps the probe table consistent with the build modules', () => {
        assertProbeTableIsConsistent(Object.keys(parseConfig({include: {}})));
    });

    it('accounts for every source file', () => {
        expect(getUnaccountedModules()).to.deep.equal([]);
    });
});
