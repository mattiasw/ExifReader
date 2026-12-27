/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import TagNamesInteroperabilityIfd from '../../src/tag-names-interoperability-ifd.js';
import {getVersionString} from '../../src/tag-names-utils.js';

describe('tag-names-interoperability-ifd', () => {
    it('should have tag InteroperabilityIndex', () => {
        expect(TagNamesInteroperabilityIfd[0x0001].name).to.equal('InteroperabilityIndex');
        expect(TagNamesInteroperabilityIfd[0x0001].description(['R98'])).to.equal('Exif R98 file or DCF basic file');
        expect(TagNamesInteroperabilityIfd[0x0001].description(['THM'])).to.equal('DCF thumbnail file');
        expect(TagNamesInteroperabilityIfd[0x0001].description(['R03'])).to.equal('DCF option file');
    });

    it('should give no description of an InteroperabilityIndex the specification does not define', () => {
        for (const value of [['R99'], ['r98'], ['R98 '], ['\x01\x02'], ['R98', 'THM'], ['constructor'], ['__proto__'], [], 1]) {
            expect(TagNamesInteroperabilityIfd[0x0001].description(value), String(value)).to.equal(undefined);
        }
    });

    it('should have tag InteroperabilityVersion', () => {
        expect(TagNamesInteroperabilityIfd[0x0002].name).to.equal('InteroperabilityVersion');
        expect(TagNamesInteroperabilityIfd[0x0002].description([48, 49, 48, 48])).to.equal('0100');
        expect(TagNamesInteroperabilityIfd[0x0002].description).to.equal(getVersionString);
    });

    it('should have tag RelatedImageFileFormat', () => {
        expect(TagNamesInteroperabilityIfd[0x1000]).to.equal('RelatedImageFileFormat');
    });

    it('should have tag RelatedImageWidth', () => {
        expect(TagNamesInteroperabilityIfd[0x1001]).to.equal('RelatedImageWidth');
    });

    it('should have tag RelatedImageHeight', () => {
        expect(TagNamesInteroperabilityIfd[0x1002]).to.equal('RelatedImageHeight');
    });
});
