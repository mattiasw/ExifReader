/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import TagNamesCommon, * as TagNamesCommonExports from '../../src/tag-names-common.js';

describe('tag-names-common', () => {
    it('should export every default object member as its named description function', () => {
        const namedExports = Object.keys(TagNamesCommonExports).filter((name) => name !== 'default');

        expect(namedExports.sort()).to.deep.equal(Object.keys(TagNamesCommon).map(getExportName).sort());
        for (const name of Object.keys(TagNamesCommon)) {
            expect(TagNamesCommon[name], name).to.be.a('function');
            expect(TagNamesCommonExports[getExportName(name)] === TagNamesCommon[name], name).to.equal(true);
        }
    });

    it('should report correct values for LightSource', () => {
        expect(TagNamesCommon['LightSource'](1)).to.equal('Daylight');
        expect(TagNamesCommon['LightSource'](2)).to.equal('Fluorescent');
        expect(TagNamesCommon['LightSource'](3)).to.equal('Tungsten (incandescent light)');
        expect(TagNamesCommon['LightSource'](4)).to.equal('Flash');
        expect(TagNamesCommon['LightSource'](9)).to.equal('Fine weather');
        expect(TagNamesCommon['LightSource'](10)).to.equal('Cloudy weather');
        expect(TagNamesCommon['LightSource'](11)).to.equal('Shade');
        expect(TagNamesCommon['LightSource'](12)).to.equal('Daylight fluorescent (D 5700 – 7100K)');
        expect(TagNamesCommon['LightSource'](13)).to.equal('Day white fluorescent (N 4600 – 5500K)');
        expect(TagNamesCommon['LightSource'](14)).to.equal('Cool white fluorescent (W 3800 – 4500K)');
        expect(TagNamesCommon['LightSource'](15)).to.equal('White fluorescent (WW 3250 – 3800K)');
        expect(TagNamesCommon['LightSource'](16)).to.equal('Warm white fluorescent (L 2600 – 3250K)');
        expect(TagNamesCommon['LightSource'](17)).to.equal('Standard light A');
        expect(TagNamesCommon['LightSource'](18)).to.equal('Standard light B');
        expect(TagNamesCommon['LightSource'](19)).to.equal('Standard light C');
        expect(TagNamesCommon['LightSource'](20)).to.equal('D55');
        expect(TagNamesCommon['LightSource'](21)).to.equal('D65');
        expect(TagNamesCommon['LightSource'](22)).to.equal('D75');
        expect(TagNamesCommon['LightSource'](23)).to.equal('D50');
        expect(TagNamesCommon['LightSource'](24)).to.equal('ISO studio tungsten');
        expect(TagNamesCommon['LightSource'](25)).to.equal('Daylight light source (D 5700 – 7100K)');
        expect(TagNamesCommon['LightSource'](26)).to.equal('Day white light source (N 4600 – 5500K)');
        expect(TagNamesCommon['LightSource'](27)).to.equal('Cool white light source (W 3800 – 4500K)');
        expect(TagNamesCommon['LightSource'](28)).to.equal('White light source (WW 3250 – 3800K)');
        expect(TagNamesCommon['LightSource'](29)).to.equal('Warm white light source (L 2600 – 3250K)');
        expect(TagNamesCommon['LightSource'](30)).to.equal('Daylight LED (D 5700 – 7100K)');
        expect(TagNamesCommon['LightSource'](31)).to.equal('Day white LED (N 4600 – 5500K)');
        expect(TagNamesCommon['LightSource'](32)).to.equal('Cool white LED (W 3800 – 4500K)');
        expect(TagNamesCommon['LightSource'](33)).to.equal('White LED (WW 3250 – 3800K)');
        expect(TagNamesCommon['LightSource'](34)).to.equal('Warm white LED (L 2600 – 3250K)');
        expect(TagNamesCommon['LightSource'](35)).to.equal('Unknown');
        expect(TagNamesCommon['LightSource'](255)).to.equal('Other light source');
        expect(TagNamesCommon['LightSource'](4711)).to.equal('Unknown');
    });

    describe('ComponentsConfiguration', () => {
        it('should describe YCbCr and RGB components', () => {
            expect(TagNamesCommon.ComponentsConfiguration([1, 2, 3, 0])).to.equal('YCbCr');
            expect(TagNamesCommon.ComponentsConfiguration([4, 5, 6, 0])).to.equal('RGB');
        });

        it('should describe the components in byte order', () => {
            expect(TagNamesCommon.ComponentsConfiguration([0, 3, 2, 1])).to.equal('CrCbY');
        });

        it('should ignore unknown bytes', () => {
            expect(TagNamesCommon.ComponentsConfiguration([1, 0, 7, 6])).to.equal('YB');
        });

        it('should not describe ASCII digits as components', () => {
            expect(TagNamesCommon.ComponentsConfiguration([0x31, 0x32, 0x33, 0x30])).to.equal('');
        });

        it('should describe a value of strings as its text', () => {
            expect(TagNamesCommon.ComponentsConfiguration(['YCbCr'])).to.equal('YCbCr');
        });

        it('should describe strings of control characters like bytes that name no component', () => {
            expect(TagNamesCommon.ComponentsConfiguration(['\x01\x02\x03'])).to.equal('');
            expect(TagNamesCommon.ComponentsConfiguration(['\x01', '\x02'])).to.equal('');
        });

        it('should join several strings and skip a hole before them', () => {
            const value = [];
            value[1] = '1';
            value[2] = '2';
            expect(TagNamesCommon.ComponentsConfiguration(value)).to.equal('1, 2');
        });

        it('should throw for a value that is not an array', () => {
            expect(() => TagNamesCommon.ComponentsConfiguration(1)).to.throw(TypeError);
            expect(() => TagNamesCommon.ComponentsConfiguration('<faulty value>')).to.throw(TypeError);
        });
    });
});

function getExportName(member) {
    return 'get' + member + 'Description';
}
