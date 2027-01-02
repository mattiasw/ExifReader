/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import TagNamesGpsIfd from '../../src/tag-names-gps-ifd.js';
import {getCharacterArray} from '../../src/utils.js';

describe('tag-names-gps-ifd', () => {
    it('should report correct name and description for GPSVersionID', () => {
        expect(TagNamesGpsIfd[0x0000].name).to.equal('GPSVersionID');
        expect(TagNamesGpsIfd[0x0000].description([2, 2, 0, 0])).to.equal('Version 2.2');
        expect(TagNamesGpsIfd[0x0000].description([2, 3, 0, 0])).to.equal('Version 2.3');
        expect(TagNamesGpsIfd[0x0000].description([2, 4, 0, 0])).to.equal('Version 2.4');
        expect(TagNamesGpsIfd[0x0000].description([2, 4, 0, 1])).to.equal('Unknown');
        expect(TagNamesGpsIfd[0x0000].description([2, 4, 1, 0])).to.equal('Unknown');
        expect(TagNamesGpsIfd[0x0000].description([4, 7, 1, 1])).to.equal('Unknown');
    });

    it('should handle empty GPSVersionID', () => {
        expect(TagNamesGpsIfd[0x0000].description(0)).to.equal('Unknown');
    });

    it('should describe a GPSVersionID of strings as its text', () => {
        expect(TagNamesGpsIfd[0x0000].description(['2.2.0.0'])).to.equal('2.2.0.0');
    });

    it('should describe a GPSVersionID of control characters as unknown', () => {
        expect(TagNamesGpsIfd[0x0000].description(['\x02\x02'])).to.equal('Unknown');
        expect(TagNamesGpsIfd[0x0000].description(['\x02', '\x03'])).to.equal('Unknown');
    });

    it('should skip a hole before a GPSVersionID string', () => {
        const value = [];
        value[1] = '2.3.0.0';
        expect(TagNamesGpsIfd[0x0000].description(value)).to.equal('2.3.0.0');
    });

    it('should describe a GPSVersionID array without strings as unknown', () => {
        expect(TagNamesGpsIfd[0x0000].description([])).to.equal('Unknown');
        expect(TagNamesGpsIfd[0x0000].description([[2, 1], [2, 1], [0, 1], [0, 1]])).to.equal('Unknown');
    });

    it('should report correct name and description for GPSLatitudeRef', () => {
        expect(TagNamesGpsIfd[0x0001].name).to.equal('GPSLatitudeRef');
        expect(TagNamesGpsIfd[0x0001].description(['N'])).to.equal('North latitude');
        expect(TagNamesGpsIfd[0x0001].description(['S'])).to.equal('South latitude');
        expect(TagNamesGpsIfd[0x0001].description(['Z'])).to.equal('Unknown');
    });

    it('should report correct name and description for GPSLatitude', () => {
        // 37.231969, 115.811119 (37° 13' 55.0878", 115° 48' 40.0284")
        expect(TagNamesGpsIfd[0x0002].name).to.equal('GPSLatitude');
        expect(TagNamesGpsIfd[0x0002].description([[74, 2], [13, 1], [550878, 10000]])).to.be.closeTo(37.231969, 0.000001);
    });

    it('should report correct name and description for GPSLongitudeRef', () => {
        expect(TagNamesGpsIfd[0x0003].name).to.equal('GPSLongitudeRef');
        expect(TagNamesGpsIfd[0x0003].description(['E'])).to.equal('East longitude');
        expect(TagNamesGpsIfd[0x0003].description(['W'])).to.equal('West longitude');
        expect(TagNamesGpsIfd[0x0003].description(['Z'])).to.equal('Unknown');
    });

    it('should report correct name and description for GPSLongitude', () => {
        // 37.231969, 115.811119 (37° 13' 55.0878", 115° 48' 40.0284")
        expect(TagNamesGpsIfd[0x0004].name).to.equal('GPSLongitude');
        expect(TagNamesGpsIfd[0x0004].description([[230, 2], [48, 1], [400284, 10000]])).to.be.closeTo(115.811119, 0.000001);
    });

    for (const [tagId, name] of [[0x0002, 'GPSLatitude'], [0x0004, 'GPSLongitude'], [0x0014, 'GPSDestLatitude'], [0x0016, 'GPSDestLongitude']]) {
        it(`should describe ${name} as NaN when the value holds fewer than three rational pairs`, () => {
            for (const value of [[31, 1], [[1, 1], [2, 1]], [], [1, 2, 3], 5]) {
                expect(TagNamesGpsIfd[tagId].description(value), JSON.stringify(value)).to.be.NaN;
            }
        });

        it(`should describe ${name} with four rational pairs by the first three`, () => {
            expect(TagNamesGpsIfd[tagId].description([[20, 1], [15, 1], [0, 1], [7, 1]])).to.equal(20.25);
        });

        it(`should describe ${name} with a zero denominator as Infinity`, () => {
            expect(TagNamesGpsIfd[tagId].description([[1, 0], [0, 1], [0, 1]])).to.equal(Infinity);
        });
    }

    it('should report correct name and description for GPSAltitudeRef', () => {
        expect(TagNamesGpsIfd[0x0005].name).to.equal('GPSAltitudeRef');
        expect(TagNamesGpsIfd[0x0005].description(0)).to.equal('Sea level');
        expect(TagNamesGpsIfd[0x0005].description(1)).to.equal('Sea level reference (negative value)');
        expect(TagNamesGpsIfd[0x0005].description(2)).to.equal('Positive sea level value (at or above sea level reference)');
        expect(TagNamesGpsIfd[0x0005].description(3)).to.equal('Negative sea level value (below sea level reference)');
        expect(TagNamesGpsIfd[0x0005].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for GPSAltitude', () => {
        expect(TagNamesGpsIfd[0x0006].name).to.equal('GPSAltitude');
        expect(TagNamesGpsIfd[0x0006].description([84, 2])).to.equal('42 m');
    });

    it('should report correct name and description for GPSTimeStamp', () => {
        expect(TagNamesGpsIfd[0x0007].name).to.equal('GPSTimeStamp');
        expect(TagNamesGpsIfd[0x0007].description([[12, 2], [17, 1], [3248, 100]])).to.equal('06:17:32.48');
        expect(TagNamesGpsIfd[0x0007].description([[24, 2], [7, 1], [3248, 100]])).to.equal('12:07:32.48');
        expect(TagNamesGpsIfd[0x0007].description([[12, 2], [0, 1], [3248, 100]])).to.equal('06:00:32.48');
        expect(TagNamesGpsIfd[0x0007].description([[12, 2], [0, 1], [248, 100]])).to.equal('06:00:02.48');
        expect(TagNamesGpsIfd[0x0007].description([[12, 2], [0, 1], [200, 100]])).to.equal('06:00:02');
        expect(TagNamesGpsIfd[0x0007].description([[12, 2], [7, 1], [0, 0]])).to.equal('06:07:n/d');
        expect(TagNamesGpsIfd[0x0007].description([[0, 0], [0, 0], [0, 0]])).to.equal('n/d:n/d:n/d');
    });

    it('should have tag GPSSatellites', () => {
        expect(TagNamesGpsIfd[0x0008]).to.equal('GPSSatellites');
    });

    it('should report correct name and description for GPSStatus', () => {
        expect(TagNamesGpsIfd[0x0009].name).to.equal('GPSStatus');
        expect(TagNamesGpsIfd[0x0009].description(['A'])).to.equal('Measurement in progress');
        expect(TagNamesGpsIfd[0x0009].description(['V'])).to.equal('Measurement interrupted');
        expect(TagNamesGpsIfd[0x0009].description(['Z'])).to.equal('Unknown');
    });

    it('should report correct name and description for GPSMeasureMode', () => {
        expect(TagNamesGpsIfd[0x000a].name).to.equal('GPSMeasureMode');
        expect(TagNamesGpsIfd[0x000a].description(['2'])).to.equal('2-dimensional measurement');
        expect(TagNamesGpsIfd[0x000a].description(['3'])).to.equal('3-dimensional measurement');
        expect(TagNamesGpsIfd[0x000a].description(['9'])).to.equal('Unknown');
    });

    it('should have tag GPSDOP', () => {
        expect(TagNamesGpsIfd[0x000b]).to.equal('GPSDOP');
    });

    it('should report correct name and description for GPSSpeedRef', () => {
        expect(TagNamesGpsIfd[0x000c].name).to.equal('GPSSpeedRef');
        expect(TagNamesGpsIfd[0x000c].description(['K'])).to.equal('Kilometers per hour');
        expect(TagNamesGpsIfd[0x000c].description(['M'])).to.equal('Miles per hour');
        expect(TagNamesGpsIfd[0x000c].description(['N'])).to.equal('Knots');
        expect(TagNamesGpsIfd[0x000c].description(['Z'])).to.equal('Unknown');
    });

    it('should have tag GPSSpeed', () => {
        expect(TagNamesGpsIfd[0x000d]).to.equal('GPSSpeed');
    });

    it('should report correct name and description for GPSTrackRef', () => {
        expect(TagNamesGpsIfd[0x000e].name).to.equal('GPSTrackRef');
        expect(TagNamesGpsIfd[0x000e].description(['T'])).to.equal('True direction');
        expect(TagNamesGpsIfd[0x000e].description(['M'])).to.equal('Magnetic direction');
        expect(TagNamesGpsIfd[0x000e].description(['Z'])).to.equal('Unknown');
    });

    it('should have tag GPSTrack', () => {
        expect(TagNamesGpsIfd[0x000f]).to.equal('GPSTrack');
    });

    it('should report correct name and description for GPSImgDirectionRef', () => {
        expect(TagNamesGpsIfd[0x0010].name).to.equal('GPSImgDirectionRef');
        expect(TagNamesGpsIfd[0x0010].description(['T'])).to.equal('True direction');
        expect(TagNamesGpsIfd[0x0010].description(['M'])).to.equal('Magnetic direction');
        expect(TagNamesGpsIfd[0x0010].description(['Z'])).to.equal('Unknown');
    });

    it('should have tag GPSImgDirection', () => {
        expect(TagNamesGpsIfd[0x0011]).to.equal('GPSImgDirection');
    });

    it('should have tag GPSMapDatum', () => {
        expect(TagNamesGpsIfd[0x0012]).to.equal('GPSMapDatum');
    });

    it('should report correct name and description for GPSDestLatitudeRef', () => {
        expect(TagNamesGpsIfd[0x0013].name).to.equal('GPSDestLatitudeRef');
        expect(TagNamesGpsIfd[0x0013].description(['N'])).to.equal('North latitude');
        expect(TagNamesGpsIfd[0x0013].description(['S'])).to.equal('South latitude');
        expect(TagNamesGpsIfd[0x0013].description(['Z'])).to.equal('Unknown');
    });

    it('should report correct name and description for GPSDestLatitude', () => {
        // 37.231969, 115.811119 (37° 13' 55.0878", 115° 48' 40.0284")
        expect(TagNamesGpsIfd[0x0014].name).to.equal('GPSDestLatitude');
        const description = TagNamesGpsIfd[0x0014].description([[74, 2], [13, 1], [550878, 10000]]);
        expect(description).to.be.a('number');
        expect(description).to.be.closeTo(37.231969, 0.000001);
    });

    it('should report correct name and description for GPSDestLongitudeRef', () => {
        expect(TagNamesGpsIfd[0x0015].name).to.equal('GPSDestLongitudeRef');
        expect(TagNamesGpsIfd[0x0015].description(['E'])).to.equal('East longitude');
        expect(TagNamesGpsIfd[0x0015].description(['W'])).to.equal('West longitude');
        expect(TagNamesGpsIfd[0x0015].description(['Z'])).to.equal('Unknown');
    });

    it('should report correct name and description for GPSDestLongitude', () => {
        // 37.231969, 115.811119 (37° 13' 55.0878", 115° 48' 40.0284")
        expect(TagNamesGpsIfd[0x0016].name).to.equal('GPSDestLongitude');
        const description = TagNamesGpsIfd[0x0016].description([[230, 2], [48, 1], [400284, 10000]]);
        expect(description).to.be.a('number');
        expect(description).to.be.closeTo(115.811119, 0.000001);
    });

    it('should report correct name and description for GPSDestBearingRef', () => {
        expect(TagNamesGpsIfd[0x0017].name).to.equal('GPSDestBearingRef');
        expect(TagNamesGpsIfd[0x0017].description(['T'])).to.equal('True direction');
        expect(TagNamesGpsIfd[0x0017].description(['M'])).to.equal('Magnetic direction');
    });

    it('should have tag GPSDestBearing', () => {
        expect(TagNamesGpsIfd[0x0018]).to.equal('GPSDestBearing');
    });

    it('should report correct name and description for GPSDestDistanceRef', () => {
        expect(TagNamesGpsIfd[0x0019].name).to.equal('GPSDestDistanceRef');
        expect(TagNamesGpsIfd[0x0019].description(['K'])).to.equal('Kilometers');
        expect(TagNamesGpsIfd[0x0019].description(['M'])).to.equal('Miles');
        expect(TagNamesGpsIfd[0x0019].description(['N'])).to.equal('Nautical miles');
        expect(TagNamesGpsIfd[0x0019].description(['Z'])).to.equal('Unknown');
    });

    it('should have tag GPSDestDistance', () => {
        expect(TagNamesGpsIfd[0x001a]).to.equal('GPSDestDistance');
    });

    it('should report correct name and description for GPSProcessingMethod', () => {
        expect(TagNamesGpsIfd[0x001b].name).to.equal('GPSProcessingMethod');
        expect(TagNamesGpsIfd[0x001b].description(getCharacterArray('ASCII\x00\x00\x00ABC'))).to.equal('ABC');
        expect(TagNamesGpsIfd[0x001b].description(getCharacterArray('JIS\x00\x00\x00\x00\x00'))).to.equal('[JIS encoded text]');
        expect(TagNamesGpsIfd[0x001b].description(getCharacterArray('UNICODE\x00'))).to.equal('[Unicode encoded text]');
        expect(TagNamesGpsIfd[0x001b].description(getCharacterArray('\x00\x00\x00\x00\x00\x00\x00\x00'))).to.equal('[Undefined encoding]');
    });

    it('should handle empty GPSProcessingMethod', () => {
        expect(TagNamesGpsIfd[0x001b].description(0)).to.equal('Undefined');
    });

    it('should report correct name and description for GPSAreaInformation', () => {
        expect(TagNamesGpsIfd[0x001c].name).to.equal('GPSAreaInformation');
        expect(TagNamesGpsIfd[0x001c].description(getCharacterArray('ASCII\x00\x00\x00ABC'))).to.equal('ABC');
        expect(TagNamesGpsIfd[0x001c].description(getCharacterArray('JIS\x00\x00\x00\x00\x00'))).to.equal('[JIS encoded text]');
        expect(TagNamesGpsIfd[0x001c].description(getCharacterArray('UNICODE\x00'))).to.equal('[Unicode encoded text]');
        expect(TagNamesGpsIfd[0x001c].description(getCharacterArray('\x00\x00\x00\x00\x00\x00\x00\x00'))).to.equal('[Undefined encoding]');
    });

    it('should handle empty GPSAreaInformation', () => {
        expect(TagNamesGpsIfd[0x001c].description(0)).to.equal('Undefined');
    });

    it('should have tag GPSDateStamp', () => {
        expect(TagNamesGpsIfd[0x001d]).to.equal('GPSDateStamp');
    });

    it('should report correct name and description for GPSDifferential', () => {
        expect(TagNamesGpsIfd[0x001e].name).to.equal('GPSDifferential');
        expect(TagNamesGpsIfd[0x001e].description(0)).to.equal('Measurement without differential correction');
        expect(TagNamesGpsIfd[0x001e].description(1)).to.equal('Differential correction applied');
        expect(TagNamesGpsIfd[0x001e].description(4711)).to.equal('Unknown');
    });

    it('should have tag GPSHPositioningError', () => {
        expect(TagNamesGpsIfd[0x001f]).to.equal('GPSHPositioningError');
    });
});
