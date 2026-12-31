/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {packEntries} from '../../packaging/pack-tarball.js';

describe('pack-tarball', () => {
    it('keeps the array that npm 11 and earlier return from pack --json', () => {
        const entries = [{filename: 'exifreader-4.60.1.tgz'}];

        expect(packEntries(entries)).to.equal(entries);
    });

    it('unwraps the object keyed by package name that npm 12 returns', () => {
        const entry = {filename: 'exifreader-4.60.1.tgz'};

        expect(packEntries({exifreader: entry})).to.deep.equal([entry]);
    });
});
