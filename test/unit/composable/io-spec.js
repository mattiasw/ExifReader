/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import * as Io from '../../../src/composable/io.js';
import {loadFromUrl} from '../../../src/composable/io/url.js';
import {loadFromFile} from '../../../src/composable/io/file.js';

describe('composable io', () => {
    it('exports loadFromUrl and loadFromFile and nothing else', () => {
        expect(Object.keys(Io).sort()).to.deep.equal(['loadFromFile', 'loadFromUrl']);
        expect(Io.loadFromUrl).to.equal(loadFromUrl);
        expect(Io.loadFromFile).to.equal(loadFromFile);
    });
});
