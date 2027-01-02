/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import ByteOrder from '../../src/byte-order.js';
import TagNamesExifIfd from '../../src/tag-names-exif-ifd.js';
import TagNamesCommon from '../../src/tag-names-common.js';
import Types from '../../src/types.js';
import {getVersionString} from '../../src/tag-names-utils.js';
import {getCharacterArray} from '../../src/utils.js';

describe('tag-names-exif-ifd', () => {
    it('should report correct name and description for ExposureTime', () => {
        expect(TagNamesExifIfd[0x829a].name).to.equal('ExposureTime');
        expect(TagNamesExifIfd[0x829a].description([4, 1000])).to.equal('1/250');
        expect(TagNamesExifIfd[0x829a].description([6, 1])).to.equal('6');
        expect(TagNamesExifIfd[0x829a].description([1, 1])).to.equal('1');
        expect(TagNamesExifIfd[0x829a].description([0, 1000])).to.equal('0/1000');
        expect(TagNamesExifIfd[0x829a].description([8, 10])).to.equal('0.8');
        expect(TagNamesExifIfd[0x829a].description([1, 4])).to.equal('1/4');
        expect(TagNamesExifIfd[0x829a].description([1, 3])).to.equal('0.3');
        expect(TagNamesExifIfd[0x829a].description([100, 399])).to.equal('0.3');
        expect(TagNamesExifIfd[0x829a].description([13, 10])).to.equal('1.3');
        expect(TagNamesExifIfd[0x829a].description([15, 10])).to.equal('1.5');
        expect(TagNamesExifIfd[0x829a].description([4, 3]).substring(0, 6)).to.equal('1.3');
    });

    it('should describe ExposureTime without a trailing zero decimal', () => {
        expect(TagNamesExifIfd[0x829a].description([24, 25])).to.equal('1');
        expect(TagNamesExifIfd[0x829a].description([749, 25])).to.equal('30');
    });

    it('should describe ExposureTime as 1/4 up to a rounding error above a quarter of a second', () => {
        expect(TagNamesExifIfd[0x829a].description([24039, 96155])).to.equal('1/4');
    });

    it('should have tag FNumber', () => {
        expect(TagNamesExifIfd[0x829d].name).to.equal('FNumber');
        expect(TagNamesExifIfd[0x829d].description([14, 5])).to.equal('f/2.8');
    });

    it('should report correct name and description for ExposureProgram', () => {
        const exposureProgramTag = TagNamesExifIfd[0x8822];
        expect(exposureProgramTag.name).to.equal('ExposureProgram');
        expect(exposureProgramTag.description(0)).to.equal('Undefined');
        expect(exposureProgramTag.description(1)).to.equal('Manual');
        expect(exposureProgramTag.description(2)).to.equal('Normal program');
        expect(exposureProgramTag.description(3)).to.equal('Aperture priority');
        expect(exposureProgramTag.description(4)).to.equal('Shutter priority');
        expect(exposureProgramTag.description(5)).to.equal('Creative program');
        expect(exposureProgramTag.description(6)).to.equal('Action program');
        expect(exposureProgramTag.description(7)).to.equal('Portrait mode');
        expect(exposureProgramTag.description(8)).to.equal('Landscape mode');
        expect(exposureProgramTag.description(9)).to.equal('Bulb');
        expect(exposureProgramTag.description(4711)).to.equal('Unknown');
    });

    it('should have tag SpectralSensitivity', () => {
        expect(TagNamesExifIfd[0x8824]).to.equal('SpectralSensitivity');
    });

    it('should have tag ISOSpeedRatings', () => {
        expect(TagNamesExifIfd[0x8827]).to.equal('ISOSpeedRatings');
    });

    it('should report correct name and description for OECF', () => {
        expect(TagNamesExifIfd[0x8828].name).to.equal('OECF');
        expect(TagNamesExifIfd[0x8828].description(4711)).to.equal('[Raw OECF table data]');
    });

    it('should have tag TimeZoneOffset', () => {
        expect(TagNamesExifIfd[0x882a]).to.equal('TimeZoneOffset');
    });

    it('should have tag SelfTimerMode', () => {
        expect(TagNamesExifIfd[0x882b]).to.equal('SelfTimerMode');
    });

    it('should have tag SensitivityType', () => {
        expect(TagNamesExifIfd[0x8830].name).to.equal('SensitivityType');
        expect(TagNamesExifIfd[0x8830].description(0)).to.equal('Unknown');
        expect(TagNamesExifIfd[0x8830].description(1)).to.equal('Standard Output Sensitivity');
        expect(TagNamesExifIfd[0x8830].description(2)).to.equal('Recommended Exposure Index');
        expect(TagNamesExifIfd[0x8830].description(3)).to.equal('ISO Speed');
        expect(TagNamesExifIfd[0x8830].description(4)).to.equal('Standard Output Sensitivity and Recommended Exposure Index');
        expect(TagNamesExifIfd[0x8830].description(5)).to.equal('Standard Output Sensitivity and ISO Speed');
        expect(TagNamesExifIfd[0x8830].description(6)).to.equal('Recommended Exposure Index and ISO Speed');
        expect(TagNamesExifIfd[0x8830].description(7)).to.equal('Standard Output Sensitivity, Recommended Exposure Index and ISO Speed');
        expect(TagNamesExifIfd[0x8830].description(42)).to.equal('Unknown');
    });

    it('should have tag StandardOutputSensitivity', () => {
        expect(TagNamesExifIfd[0x8831]).to.equal('StandardOutputSensitivity');
    });

    it('should have tag RecommendedExposureIndex', () => {
        expect(TagNamesExifIfd[0x8832]).to.equal('RecommendedExposureIndex');
    });

    it('should have tag ISOSpeed', () => {
        expect(TagNamesExifIfd[0x8833]).to.equal('ISOSpeed');
    });

    it('should have tag ISOSpeedLatitudeyyy', () => {
        expect(TagNamesExifIfd[0x8834]).to.equal('ISOSpeedLatitudeyyy');
    });

    it('should have tag ISOSpeedLatitudezzz', () => {
        expect(TagNamesExifIfd[0x8835]).to.equal('ISOSpeedLatitudezzz');
    });

    it('should have tag ExifVersion', () => {
        expect(TagNamesExifIfd[0x9000].description([0x30, 0x32, 0x32, 0x30])).to.equal('0220');
        expect(TagNamesExifIfd[0x9000].description).to.equal(getVersionString);
    });

    it('should have tag DateTimeOriginal', () => {
        expect(TagNamesExifIfd[0x9003]).to.equal('DateTimeOriginal');
    });

    it('should have tag DateTimeDigitized', () => {
        expect(TagNamesExifIfd[0x9004]).to.equal('DateTimeDigitized');
    });

    it('should have tag GooglePlusUploadCode', () => {
        expect(TagNamesExifIfd[0x9009]).to.equal('GooglePlusUploadCode');
    });

    it('should have tag OffsetTime', () => {
        expect(TagNamesExifIfd[0x9010]).to.equal('OffsetTime');
    });

    it('should have tag OffsetTimeOriginal', () => {
        expect(TagNamesExifIfd[0x9011]).to.equal('OffsetTimeOriginal');
    });

    it('should have tag OffsetTimeDigitized', () => {
        expect(TagNamesExifIfd[0x9012]).to.equal('OffsetTimeDigitized');
    });

    it('should report correct name and description for ComponentsConfiguration', () => {
        expect(TagNamesExifIfd[0x9101].name).to.equal('ComponentsConfiguration');
        expect(TagNamesExifIfd[0x9101].description([4, 5, 6, 0])).to.equal('RGB');
        expect(TagNamesExifIfd[0x9101].description([1, 2, 3, 0])).to.equal('YCbCr');
    });

    it('should have tag CompressedBitsPerPixel', () => {
        expect(TagNamesExifIfd[0x9102]).to.equal('CompressedBitsPerPixel');
    });

    it('should have tag ShutterSpeedValue', () => {
        expect(TagNamesExifIfd[0x9201].name).to.equal('ShutterSpeedValue');
        expect(TagNamesExifIfd[0x9201].description([46435, 9999])).to.equal('1/25');
        expect(TagNamesExifIfd[0x9201].description([-2584963, 1000000])).to.equal('6');
        expect(TagNamesExifIfd[0x9201].description([0, 1])).to.equal('1');
        expect(TagNamesExifIfd[0x9201].description([2000, 0])).to.equal(undefined);
        expect(TagNamesExifIfd[0x9201].description([2, 1])).to.equal('1/4');
        expect(TagNamesExifIfd[0x9201].description([1736966, 1000000])).to.equal('0.3');
        expect(TagNamesExifIfd[0x9201].description([321928, 1000000])).to.equal('0.8');
        expect(TagNamesExifIfd[0x9201].description([-378512, 1000000])).to.equal('1.3');
        expect(TagNamesExifIfd[0x9201].description([-584963, 1000000])).to.equal('1.5');
        expect(TagNamesExifIfd[0x9201].description([-1321928, 1000000])).to.equal('2.5');
    });

    it('should describe ShutterSpeedValue as 1/4 up to a rounding error above a quarter of a second', () => {
        expect(TagNamesExifIfd[0x9201].description([131071, 65536])).to.equal('1/4');
        expect(TagNamesExifIfd[0x9201].description([199, 100])).to.equal('0.3');
    });

    it('should have tag ApertureValue', () => {
        expect(TagNamesExifIfd[0x9202].name).to.equal('ApertureValue');
        expect(TagNamesExifIfd[0x9202].description([633985, 100000])).to.equal('9.00');
        expect(TagNamesExifIfd[0x9202].description([633985, 0])).to.equal(undefined);
    });

    it('should have tag BrightnessValue', () => {
        expect(TagNamesExifIfd[0x9203].name).to.equal('BrightnessValue');
    });

    it('should describe a BrightnessValue with numerator 0xFFFFFFFF as unknown', () => {
        expect(TagNamesExifIfd[0x9203].description([-1, 1])).to.equal('Unknown');
        expect(TagNamesExifIfd[0x9203].description([-1, 100])).to.equal('Unknown');
        expect(TagNamesExifIfd[0x9203].description([0xffffffff, 1])).to.equal('Unknown');
    });

    it('should leave any other BrightnessValue to the default description', () => {
        expect(TagNamesExifIfd[0x9203].description([-150, 100])).to.equal(undefined);
        expect(TagNamesExifIfd[0x9203].description([0, 1])).to.equal(undefined);
    });

    it('should have tag ExposureBiasValue', () => {
        expect(TagNamesExifIfd[0x9204]).to.equal('ExposureBiasValue');
    });

    it('should have tag MaxApertureValue', () => {
        expect(TagNamesExifIfd[0x9205].name).to.equal('MaxApertureValue');
        expect(TagNamesExifIfd[0x9205].description([633985, 100000])).to.equal('9.00');
        expect(TagNamesExifIfd[0x9205].description([633985, 0])).to.equal(undefined);
    });

    it('should have tag SubjectDistance', () => {
        expect(TagNamesExifIfd[0x9206].name).to.equal('SubjectDistance');
        expect(TagNamesExifIfd[0x9206].description([3, 2])).to.equal('1.5 m');
    });

    it('should describe a SubjectDistance with numerator 0 as unknown', () => {
        expect(TagNamesExifIfd[0x9206].description([0, 100])).to.equal('Unknown');
        expect(TagNamesExifIfd[0x9206].description([0, 0])).to.equal('Unknown');
    });

    it('should describe a SubjectDistance with numerator 0xFFFFFFFF as infinity', () => {
        expect(TagNamesExifIfd[0x9206].description([0xffffffff, 1])).to.equal('Infinity');
    });

    it('should report correct name and description for MeteringMode', () => {
        expect(TagNamesExifIfd[0x9207].name).to.equal('MeteringMode');
        expect(TagNamesExifIfd[0x9207].description(1)).to.equal('Average');
        expect(TagNamesExifIfd[0x9207].description(2)).to.equal('CenterWeightedAverage');
        expect(TagNamesExifIfd[0x9207].description(3)).to.equal('Spot');
        expect(TagNamesExifIfd[0x9207].description(4)).to.equal('MultiSpot');
        expect(TagNamesExifIfd[0x9207].description(5)).to.equal('Pattern');
        expect(TagNamesExifIfd[0x9207].description(6)).to.equal('Partial');
        expect(TagNamesExifIfd[0x9207].description(255)).to.equal('Other');
        expect(TagNamesExifIfd[0x9207].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for LightSource', () => {
        expect(TagNamesExifIfd[0x9208].name).to.equal('LightSource');
        expect(TagNamesExifIfd[0x9208].description).to.equal(TagNamesCommon['LightSource']);
    });

    it('should report correct name and description for Flash', () => {
        expect(TagNamesExifIfd[0x9209].name).to.equal('Flash');
        expect(TagNamesExifIfd[0x9209].description(0x00)).to.equal('Flash did not fire');
        expect(TagNamesExifIfd[0x9209].description(0x01)).to.equal('Flash fired');
        expect(TagNamesExifIfd[0x9209].description(0x05)).to.equal('Strobe return light not detected');
        expect(TagNamesExifIfd[0x9209].description(0x07)).to.equal('Strobe return light detected');
        expect(TagNamesExifIfd[0x9209].description(0x08)).to.equal('Flash did not fire, compulsory flash firing mode');
        expect(TagNamesExifIfd[0x9209].description(0x09)).to.equal('Flash fired, compulsory flash mode');
        expect(TagNamesExifIfd[0x9209].description(0x0d)).to.equal('Flash fired, compulsory flash mode, return light not detected');
        expect(TagNamesExifIfd[0x9209].description(0x0f)).to.equal('Flash fired, compulsory flash mode, return light detected');
        expect(TagNamesExifIfd[0x9209].description(0x10)).to.equal('Flash did not fire, compulsory flash suppression mode');
        expect(TagNamesExifIfd[0x9209].description(0x14)).to.equal('Flash did not fire, compulsory flash suppression mode, return light not detected');
        expect(TagNamesExifIfd[0x9209].description(0x18)).to.equal('Flash did not fire, auto mode');
        expect(TagNamesExifIfd[0x9209].description(0x19)).to.equal('Flash fired, auto mode');
        expect(TagNamesExifIfd[0x9209].description(0x1d)).to.equal('Flash fired, auto mode, return light not detected');
        expect(TagNamesExifIfd[0x9209].description(0x1f)).to.equal('Flash fired, auto mode, return light detected');
        expect(TagNamesExifIfd[0x9209].description(0x20)).to.equal('No flash function');
        expect(TagNamesExifIfd[0x9209].description(0x30)).to.equal('Flash did not fire, compulsory flash suppression mode, no flash function');
        expect(TagNamesExifIfd[0x9209].description(0x40)).to.equal('Flash did not fire, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x41)).to.equal('Flash fired, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x45)).to.equal('Flash fired, red-eye reduction mode, return light not detected');
        expect(TagNamesExifIfd[0x9209].description(0x47)).to.equal('Flash fired, red-eye reduction mode, return light detected');
        expect(TagNamesExifIfd[0x9209].description(0x48)).to.equal('Flash did not fire, compulsory flash firing mode, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x49)).to.equal('Flash fired, compulsory flash mode, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x4d)).to.equal('Flash fired, compulsory flash mode, red-eye reduction mode, return light not detected');
        expect(TagNamesExifIfd[0x9209].description(0x4f)).to.equal('Flash fired, compulsory flash mode, red-eye reduction mode, return light detected');
        expect(TagNamesExifIfd[0x9209].description(0x50)).to.equal('Flash did not fire, compulsory flash suppression mode, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x58)).to.equal('Flash did not fire, auto mode, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x59)).to.equal('Flash fired, auto mode, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x5d)).to.equal('Flash fired, auto mode, return light not detected, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(0x5f)).to.equal('Flash fired, auto mode, return light detected, red-eye reduction mode');
        expect(TagNamesExifIfd[0x9209].description(4711)).to.equal('Unknown');
    });

    it('should describe the combinations of the Flash fields that name no mode', () => {
        expectFlashDescriptions({
            0x04: 'Flash did not fire, return light not detected',
            0x06: 'Flash did not fire, return light detected',
            0x21: 'Flash fired, no flash function',
            0x24: 'Flash did not fire, no flash function, return light not detected',
            0x25: 'Flash fired, no flash function, return light not detected',
            0x26: 'Flash did not fire, no flash function, return light detected',
            0x27: 'Flash fired, no flash function, return light detected',
            0x44: 'Flash did not fire, red-eye reduction mode, return light not detected',
            0x46: 'Flash did not fire, red-eye reduction mode, return light detected',
            0x60: 'Flash did not fire, no flash function, red-eye reduction mode',
            0x61: 'Flash fired, no flash function, red-eye reduction mode',
            0x64: 'Flash did not fire, no flash function, red-eye reduction mode, return light not detected',
            0x65: 'Flash fired, no flash function, red-eye reduction mode, return light not detected',
            0x66: 'Flash did not fire, no flash function, red-eye reduction mode, return light detected',
            0x67: 'Flash fired, no flash function, red-eye reduction mode, return light detected'
        });
    });

    it('should describe the combinations of the Flash fields with compulsory firing', () => {
        expectFlashDescriptions({
            0x0c: 'Flash did not fire, compulsory flash firing mode, return light not detected',
            0x0e: 'Flash did not fire, compulsory flash firing mode, return light detected',
            0x28: 'Flash did not fire, compulsory flash firing mode, no flash function',
            0x29: 'Flash fired, compulsory flash mode, no flash function',
            0x2c: 'Flash did not fire, compulsory flash firing mode, no flash function, return light not detected',
            0x2d: 'Flash fired, compulsory flash mode, no flash function, return light not detected',
            0x2e: 'Flash did not fire, compulsory flash firing mode, no flash function, return light detected',
            0x2f: 'Flash fired, compulsory flash mode, no flash function, return light detected',
            0x4c: 'Flash did not fire, compulsory flash firing mode, red-eye reduction mode, return light not detected',
            0x4e: 'Flash did not fire, compulsory flash firing mode, red-eye reduction mode, return light detected',
            0x68: 'Flash did not fire, compulsory flash firing mode, no flash function, red-eye reduction mode',
            0x69: 'Flash fired, compulsory flash mode, no flash function, red-eye reduction mode',
            0x6c: 'Flash did not fire, compulsory flash firing mode, no flash function, red-eye reduction mode, return light not detected',
            0x6d: 'Flash fired, compulsory flash mode, no flash function, red-eye reduction mode, return light not detected',
            0x6e: 'Flash did not fire, compulsory flash firing mode, no flash function, red-eye reduction mode, return light detected',
            0x6f: 'Flash fired, compulsory flash mode, no flash function, red-eye reduction mode, return light detected'
        });
    });

    it('should describe the combinations of the Flash fields with compulsory suppression', () => {
        expectFlashDescriptions({
            0x11: 'Flash fired, compulsory flash suppression mode',
            0x15: 'Flash fired, compulsory flash suppression mode, return light not detected',
            0x16: 'Flash did not fire, compulsory flash suppression mode, return light detected',
            0x17: 'Flash fired, compulsory flash suppression mode, return light detected',
            0x31: 'Flash fired, compulsory flash suppression mode, no flash function',
            0x34: 'Flash did not fire, compulsory flash suppression mode, no flash function, return light not detected',
            0x35: 'Flash fired, compulsory flash suppression mode, no flash function, return light not detected',
            0x36: 'Flash did not fire, compulsory flash suppression mode, no flash function, return light detected',
            0x37: 'Flash fired, compulsory flash suppression mode, no flash function, return light detected',
            0x51: 'Flash fired, compulsory flash suppression mode, red-eye reduction mode',
            0x54: 'Flash did not fire, compulsory flash suppression mode, red-eye reduction mode, return light not detected',
            0x55: 'Flash fired, compulsory flash suppression mode, red-eye reduction mode, return light not detected',
            0x56: 'Flash did not fire, compulsory flash suppression mode, red-eye reduction mode, return light detected',
            0x57: 'Flash fired, compulsory flash suppression mode, red-eye reduction mode, return light detected',
            0x70: 'Flash did not fire, compulsory flash suppression mode, no flash function, red-eye reduction mode',
            0x71: 'Flash fired, compulsory flash suppression mode, no flash function, red-eye reduction mode',
            0x74: 'Flash did not fire, compulsory flash suppression mode, no flash function, red-eye reduction mode, return light not detected',
            0x75: 'Flash fired, compulsory flash suppression mode, no flash function, red-eye reduction mode, return light not detected',
            0x76: 'Flash did not fire, compulsory flash suppression mode, no flash function, red-eye reduction mode, return light detected',
            0x77: 'Flash fired, compulsory flash suppression mode, no flash function, red-eye reduction mode, return light detected'
        });
    });

    it('should describe the combinations of the Flash fields with auto mode', () => {
        expectFlashDescriptions({
            0x1c: 'Flash did not fire, auto mode, return light not detected',
            0x1e: 'Flash did not fire, auto mode, return light detected',
            0x38: 'Flash did not fire, auto mode, no flash function',
            0x39: 'Flash fired, auto mode, no flash function',
            0x3c: 'Flash did not fire, auto mode, no flash function, return light not detected',
            0x3d: 'Flash fired, auto mode, no flash function, return light not detected',
            0x3e: 'Flash did not fire, auto mode, no flash function, return light detected',
            0x3f: 'Flash fired, auto mode, no flash function, return light detected',
            0x5c: 'Flash did not fire, auto mode, return light not detected, red-eye reduction mode',
            0x5e: 'Flash did not fire, auto mode, return light detected, red-eye reduction mode',
            0x78: 'Flash did not fire, auto mode, no flash function, red-eye reduction mode',
            0x79: 'Flash fired, auto mode, no flash function, red-eye reduction mode',
            0x7c: 'Flash did not fire, auto mode, no flash function, return light not detected, red-eye reduction mode',
            0x7d: 'Flash fired, auto mode, no flash function, return light not detected, red-eye reduction mode',
            0x7e: 'Flash did not fire, auto mode, no flash function, return light detected, red-eye reduction mode',
            0x7f: 'Flash fired, auto mode, no flash function, return light detected, red-eye reduction mode'
        });
    });

    it('should describe a Flash value with the reserved return light status as unknown', () => {
        const reservedValues = [
            0x02, 0x03, 0x0a, 0x0b, 0x12, 0x13, 0x1a, 0x1b,
            0x22, 0x23, 0x2a, 0x2b, 0x32, 0x33, 0x3a, 0x3b,
            0x42, 0x43, 0x4a, 0x4b, 0x52, 0x53, 0x5a, 0x5b,
            0x62, 0x63, 0x6a, 0x6b, 0x72, 0x73, 0x7a, 0x7b
        ];
        for (const value of reservedValues) {
            expect(TagNamesExifIfd[0x9209].description(value), `0x${value.toString(16)}`).to.equal('Unknown');
        }
    });

    it('should describe a Flash value that is not a whole number from 0 to 127 as unknown', () => {
        for (const value of [0x80, 0x89, 0x10009, -1, 9.5, NaN, [9], [9, 9], '9', '<faulty value>', undefined]) {
            expect(TagNamesExifIfd[0x9209].description(value), JSON.stringify(value)).to.equal('Unknown');
        }
    });

    it('should have tag FocalLength', () => {
        expect(TagNamesExifIfd[0x920a].name).to.equal('FocalLength');
        expect(TagNamesExifIfd[0x920a].description([13, 2])).to.equal('6.5 mm');
    });

    it('should have tag ImageNumber', () => {
        expect(TagNamesExifIfd[0x9211]).to.equal('ImageNumber');
    });

    it('should report correct name and description for SecurityClassification', () => {
        expect(TagNamesExifIfd[0x9212].name).to.equal('SecurityClassification');
        expect(TagNamesExifIfd[0x9212].description('C')).to.equal('Confidential');
        expect(TagNamesExifIfd[0x9212].description('R')).to.equal('Restricted');
        expect(TagNamesExifIfd[0x9212].description('S')).to.equal('Secret');
        expect(TagNamesExifIfd[0x9212].description('T')).to.equal('Top Secret');
        expect(TagNamesExifIfd[0x9212].description('U')).to.equal('Unclassified');
        expect(TagNamesExifIfd[0x9212].description('Z')).to.equal('Unknown');
    });

    it('should describe an ASCII-typed SecurityClassification by its text', () => {
        expect(TagNamesExifIfd[0x9212].description(['C'])).to.equal('Confidential');
    });

    it('should describe a lookup-table value named after an Object.prototype member as unknown', () => {
        for (const id of [0x8830, 0x9212, 0xa460]) {
            for (const value of [['constructor'], ['__proto__'], ['toString']]) {
                expect(TagNamesExifIfd[id].description(value), `0x${id.toString(16)} ${value}`).to.equal('Unknown');
            }
        }
    });

    it('should have tag ImageHistory', () => {
        expect(TagNamesExifIfd[0x9213]).to.equal('ImageHistory');
    });

    it('should report correct name and description for SubjectArea', () => {
        expect(TagNamesExifIfd[0x9214].name).to.equal('SubjectArea');
        expect(TagNamesExifIfd[0x9214].description([0x4711, 0x4812])).to.equal('Location; X: 18193, Y: 18450');
        expect(TagNamesExifIfd[0x9214].description([0x4711, 0x4812, 0x42])).to.equal('Circle; X: 18193, Y: 18450, diameter: 66');
        expect(TagNamesExifIfd[0x9214].description([0x4711, 0x4812, 0x42, 0x43])).to.equal('Rectangle; X: 18193, Y: 18450, width: 66, height: 67');
        expect(TagNamesExifIfd[0x9214].description([])).to.equal('Unknown');
    });

    it('should report correct name and description for MakerNote', () => {
        expect(TagNamesExifIfd[0x927c].name).to.equal('MakerNote');
        expect(TagNamesExifIfd[0x927c].description()).to.equal('[Raw maker note data]');
    });

    it('should report correct name and description for UserComment', () => {
        expect(TagNamesExifIfd[0x9286].name).to.equal('UserComment');
        expect(TagNamesExifIfd[0x9286].description(getCharacterArray('ASCII\x00\x00\x00ABC'))).to.equal('ABC');
        expect(TagNamesExifIfd[0x9286].description(getCharacterArray('JIS\x00\x00\x00\x00\x00'))).to.equal('[JIS encoded text]');
        expect(TagNamesExifIfd[0x9286].description(getCharacterArray('UNICODE\x00'))).to.equal('[Unicode encoded text]');
        expect(TagNamesExifIfd[0x9286].description(getCharacterArray('\x00\x00\x00\x00\x00\x00\x00\x00'))).to.equal('[Undefined encoding]');
    });

    describe('LearningOptOutIn', () => {
        const NOT_SPECIFIED = 'All / Individual usage is not specified';
        const FIGURE_17_SETS = [3, 0, 2, 1, 1, 4, 0];
        const FIGURE_17_DESCRIPTION = 'All / Individual usage is not specified: Unspecified; '
            + 'Non-Generative AI/ML Training: Opt-in; '
            + 'Input to Foundation Model (Trained AI/ML Model) (Purpose of inferring a result): Opt-out';

        it('should have the tag name', () => {
            expect(TagNamesExifIfd[0x9287].name).to.equal('LearningOptOutIn');
        });

        it('should describe the example of the specification the same in both byte orders', () => {
            expect(describeSets(FIGURE_17_SETS, ByteOrder.BIG_ENDIAN)).to.equal(FIGURE_17_DESCRIPTION);
            expect(describeSets(FIGURE_17_SETS, ByteOrder.LITTLE_ENDIAN)).to.equal(FIGURE_17_DESCRIPTION);
        });

        it('should read a value in the byte order it is given', () => {
            expect(describeBytes(toBytes(FIGURE_17_SETS, ByteOrder.BIG_ENDIAN), ByteOrder.LITTLE_ENDIAN)).to.equal('Invalid');
            expect(describeBytes(toBytes(FIGURE_17_SETS, ByteOrder.LITTLE_ENDIAN), ByteOrder.BIG_ENDIAN)).to.equal('Invalid');
        });

        it('should describe a single set', () => {
            expect(describeSets([1, 0, 0])).to.equal('All / Individual usage is not specified: Opt-out');
            expect(describeSets([1, 0, 1])).to.equal('All / Individual usage is not specified: Opt-in');
        });

        it('should describe every defined usage in file order', () => {
            expect(describeSets([5, 0, 0, 3, 1, 2, 2, 1, 0, 4, 1])).to.equal(
                'All / Individual usage is not specified: Opt-out; '
                + 'Data Mining: Opt-in; '
                + 'Generative AI/ML Training: Unspecified; '
                + 'Non-Generative AI/ML Training: Opt-out; '
                + 'Input to Foundation Model (Trained AI/ML Model) (Purpose of inferring a result): Opt-in'
            );
        });

        it('should describe a reserved usage and a reserved intention as unknown in their places', () => {
            expect(describeSets([3, 0, 3, 5, 1, 3, 0])).to.equal(`${NOT_SPECIFIED}: Unknown; Unknown: Opt-in; Data Mining: Opt-out`);
        });

        it('should accept two different reserved usages', () => {
            expect(describeSets([3, 0, 2, 5, 1, 0xffff, 0])).to.equal(`${NOT_SPECIFIED}: Unspecified; Unknown: Opt-in; Unknown: Opt-out`);
        });

        it('should ignore bytes after the last set', () => {
            expect(describeBytes([0, 1, 0, 0, 0, 1, 9, 9, 9])).to.equal(`${NOT_SPECIFIED}: Opt-in`);
            expect(describeBytes([0, 1, 0, 0, 0, 1, 0, 0, 0, 1])).to.equal(`${NOT_SPECIFIED}: Opt-in`);
        });

        it('should be invalid without a set', () => {
            expect(describeBytes([0, 0])).to.equal('Invalid');
            expect(describeSets([0, 0, 0])).to.equal('Invalid');
        });

        it('should be invalid when it is too short for its number of sets', () => {
            expect(describeBytes([0, 1])).to.equal('Invalid');
            expect(describeBytes([0, 1, 0, 0, 0])).to.equal('Invalid');
            expect(describeBytes(toBytes(FIGURE_17_SETS).slice(0, -1))).to.equal('Invalid');
            expect(describeSets([0xffff, 0, 0])).to.equal('Invalid');
        });

        it('should be invalid when the usage of the first set is not 0', () => {
            expect(describeSets([1, 1, 0])).to.equal('Invalid');
            expect(describeSets([2, 1, 0, 0, 0])).to.equal('Invalid');
            expect(describeSets([1, 0x0100, 0])).to.equal('Invalid');
        });

        it('should be invalid when a usage is repeated', () => {
            expect(describeSets([2, 0, 0, 0, 1])).to.equal('Invalid');
            expect(describeSets([3, 0, 2, 1, 1, 1, 1])).to.equal('Invalid');
            expect(describeSets([4, 0, 2, 9, 1, 2, 0, 9, 0])).to.equal('Invalid');
        });

        it('should be invalid when the value is not an array of bytes', () => {
            for (const value of [
                7,
                [],
                [1],
                '<faulty value>',
                ['0', '1', '0', '0', '0', '0'],
                [0, 1, 0, 0, 0, '0'],
                [0, 1, 256, 256, 256, 256],
                [0, 1, 0, 0, 0, -1],
                [0, 1, 0, 0, 0, 0.5],
                [[0, 1], [0, 0], [0, 0]]
            ]) {
                expect(describeBytes(value), JSON.stringify(value)).to.equal('Invalid');
            }
        });

        for (const type of ['BYTE', 'SBYTE', 'UNDEFINED']) {
            it(`should describe a value of type ${type}, whose items are the bytes of the sets`, () => {
                expect(describeBytes([0, 1, 0, 0, 0, 1], ByteOrder.BIG_ENDIAN, type)).to.equal(`${NOT_SPECIFIED}: Opt-in`);
            });
        }

        for (const type of ['SHORT', 'LONG', 'SSHORT', 'SLONG', 'FLOAT', 'DOUBLE', 'IFD']) {
            it(`should be invalid for a value of type ${type}, whose items are not bytes`, () => {
                expect(describeBytes([0, 1, 0, 0, 0, 1], ByteOrder.BIG_ENDIAN, type)).to.equal('Invalid');
            });
        }

        function describeSets(shorts, byteOrder = ByteOrder.BIG_ENDIAN) {
            return describeBytes(toBytes(shorts, byteOrder), byteOrder);
        }

        function toBytes(shorts, byteOrder = ByteOrder.BIG_ENDIAN) {
            return shorts.flatMap((short) => {
                const bigEndian = [short >> 8, short & 0xff];
                return byteOrder === ByteOrder.LITTLE_ENDIAN ? bigEndian.reverse() : bigEndian;
            });
        }

        function describeBytes(value, byteOrder = ByteOrder.BIG_ENDIAN, type = 'UNDEFINED') {
            return TagNamesExifIfd[0x9287].description(value, byteOrder, Types.tagTypes[type]);
        }
    });

    it('should have tag SubSecTime', () => {
        expect(TagNamesExifIfd[0x9290]).to.equal('SubSecTime');
    });

    it('should have tag SubSecTimeOriginal', () => {
        expect(TagNamesExifIfd[0x9291]).to.equal('SubSecTimeOriginal');
    });

    it('should have tag SubSecTimeDigitized', () => {
        expect(TagNamesExifIfd[0x9292]).to.equal('SubSecTimeDigitized');
    });

    it('should have tag ImageSourceData', () => {
        expect(TagNamesExifIfd[0x935c]).to.equal('ImageSourceData');
    });

    it('should have tag AmbientTemperature', () => {
        expect(TagNamesExifIfd[0x9400].name).to.equal('AmbientTemperature');
        expect(TagNamesExifIfd[0x9400].description([6, 5])).to.equal('1.2 °C');
    });

    it('should have tag Humidity', () => {
        expect(TagNamesExifIfd[0x9401].name).to.equal('Humidity');
        expect(TagNamesExifIfd[0x9401].description([165, 2])).to.equal('82.5 %');
    });

    it('should have tag Pressure', () => {
        expect(TagNamesExifIfd[0x9402].name).to.equal('Pressure');
        expect(TagNamesExifIfd[0x9402].description([2003, 2])).to.equal('1001.5 hPa');
    });

    it('should have tag WaterDepth', () => {
        expect(TagNamesExifIfd[0x9403].name).to.equal('WaterDepth');
        expect(TagNamesExifIfd[0x9403].description([-13, 2])).to.equal('-6.5 m');
    });

    it('should have tag Acceleration', () => {
        expect(TagNamesExifIfd[0x9404].name).to.equal('Acceleration');
        expect(TagNamesExifIfd[0x9404].description([61, 2])).to.equal('30.5 mGal');
    });

    it('should have tag CameraElevationAngle', () => {
        expect(TagNamesExifIfd[0x9405].name).to.equal('CameraElevationAngle');
        expect(TagNamesExifIfd[0x9405].description([89, 2])).to.equal('44.5 °');
    });

    it('should describe ambient values with denominator 0xFFFFFFFF as unknown', () => {
        // The file decides if a rational is signed, so every tag can get both forms.
        for (const tag of [0x9400, 0x9401, 0x9402, 0x9403, 0x9404, 0x9405]) {
            for (const value of [[215, 0xffffffff], [215, -1], [0, 0xffffffff], [0, -1]]) {
                const input = TagNamesExifIfd[tag].name + ' ' + JSON.stringify(value);
                expect(TagNamesExifIfd[tag].description(value), input).to.equal('Unknown');
            }
        }
    });

    it('should report correct name and description for FlashpixVersion', () => {
        expect(TagNamesExifIfd[0xa000].name).to.equal('FlashpixVersion');
        expect(TagNamesExifIfd[0xa000].description([0x30, 0x31, 0x30, 0x30])).to.equal('0100');
        expect(TagNamesExifIfd[0xa000].description).to.equal(getVersionString);
    });

    it('should report correct name and description for ColorSpace', () => {
        expect(TagNamesExifIfd[0xa001].name).to.equal('ColorSpace');
        expect(TagNamesExifIfd[0xa001].description(1)).to.equal('sRGB');
        expect(TagNamesExifIfd[0xa001].description(0xffff)).to.equal('Uncalibrated');
        expect(TagNamesExifIfd[0xa001].description(4711)).to.equal('Unknown');
    });

    it('should have tag PixelXDimension', () => {
        expect(TagNamesExifIfd[0xa002]).to.equal('PixelXDimension');
    });

    it('should have tag PixelYDimension', () => {
        expect(TagNamesExifIfd[0xa003]).to.equal('PixelYDimension');
    });

    it('should have tag RelatedSoundFile', () => {
        expect(TagNamesExifIfd[0xa004]).to.equal('RelatedSoundFile');
    });

    it('should have tag Interoperability IFD Pointer', () => {
        expect(TagNamesExifIfd[0xa005]).to.equal('Interoperability IFD Pointer');
    });

    it('should have tag FlashEnergy', () => {
        expect(TagNamesExifIfd[0xa20b]).to.equal('FlashEnergy');
    });

    it('should report correct name and description for SpatialFrequencyResponse', () => {
        expect(TagNamesExifIfd[0xa20c].name).to.equal('SpatialFrequencyResponse');
        expect(TagNamesExifIfd[0xa20c].description()).to.equal('[Raw SFR table data]');
    });

    it('should have tag FocalPlaneXResolution', () => {
        expect(TagNamesExifIfd[0xa20e]).to.equal('FocalPlaneXResolution');
    });

    it('should have tag FocalPlaneYResolution', () => {
        expect(TagNamesExifIfd[0xa20f]).to.equal('FocalPlaneYResolution');
    });

    it('should report correct name and description for FocalPlaneResolutionUnit', () => {
        expect(TagNamesExifIfd[0xa210].name).to.equal('FocalPlaneResolutionUnit');
        expect(TagNamesExifIfd[0xa210].description(2)).to.equal('inches');
        expect(TagNamesExifIfd[0xa210].description(3)).to.equal('centimeters');
        expect(TagNamesExifIfd[0xa210].description(4)).to.equal('millimeters');
        expect(TagNamesExifIfd[0xa210].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for SubjectLocation', () => {
        expect(TagNamesExifIfd[0xa214].name).to.equal('SubjectLocation');
        expect(TagNamesExifIfd[0xa214].description([0x4711, 0x4812])).to.equal('X: 18193, Y: 18450');
    });

    it('should have tag ExposureIndex', () => {
        expect(TagNamesExifIfd[0xa215]).to.equal('ExposureIndex');
    });

    it('should report correct name and description for SensingMethod', () => {
        expect(TagNamesExifIfd[0xa217].name).to.equal('SensingMethod');
        expect(TagNamesExifIfd[0xa217].description(1)).to.equal('Undefined');
        expect(TagNamesExifIfd[0xa217].description(2)).to.equal('One-chip color area sensor');
        expect(TagNamesExifIfd[0xa217].description(3)).to.equal('Two-chip color area sensor');
        expect(TagNamesExifIfd[0xa217].description(4)).to.equal('Three-chip color area sensor');
        expect(TagNamesExifIfd[0xa217].description(5)).to.equal('Color sequential area sensor');
        expect(TagNamesExifIfd[0xa217].description(7)).to.equal('Trilinear sensor');
        expect(TagNamesExifIfd[0xa217].description(8)).to.equal('Color sequential linear sensor');
        expect(TagNamesExifIfd[0xa217].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for FileSource', () => {
        expect(TagNamesExifIfd[0xa300].name).to.equal('FileSource');
        expect(TagNamesExifIfd[0xa300].description(0)).to.equal('Others');
        expect(TagNamesExifIfd[0xa300].description(1)).to.equal('Scanner of transparent type');
        expect(TagNamesExifIfd[0xa300].description(2)).to.equal('Scanner of reflex type');
        expect(TagNamesExifIfd[0xa300].description(3)).to.equal('DSC');
        expect(TagNamesExifIfd[0xa300].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for SceneType', () => {
        expect(TagNamesExifIfd[0xa301].name).to.equal('SceneType');
        expect(TagNamesExifIfd[0xa301].description(1)).to.equal('A directly photographed image');
        expect(TagNamesExifIfd[0xa301].description(4711)).to.equal('Unknown');
    });

    describe('CFAPattern', () => {
        const RAW_DESCRIPTION = '[Raw CFA pattern table data]';

        it('should have the tag name', () => {
            expect(TagNamesExifIfd[0xa302].name).to.equal('CFAPattern');
        });

        it('should describe the example of the specification the same in both byte orders', () => {
            expect(describePattern([0, 2, 0, 2, 1, 0, 2, 1], ByteOrder.BIG_ENDIAN)).to.equal('Green, Red; Blue, Green');
            expect(describePattern([2, 0, 2, 0, 1, 0, 2, 1], ByteOrder.LITTLE_ENDIAN)).to.equal('Green, Red; Blue, Green');
        });

        it('should read the horizontal repeat unit before the vertical one', () => {
            expect(describePattern([0, 3, 0, 2, 0, 1, 2, 3, 4, 5])).to.equal('Red, Green, Blue; Cyan, Magenta, Yellow');
            expect(describePattern([0, 2, 0, 3, 0, 1, 2, 3, 4, 5])).to.equal('Red, Green; Blue, Cyan; Magenta, Yellow');
        });

        it('should describe a reserved color as unknown in its place', () => {
            expect(describePattern([0, 2, 0, 1, 6, 7])).to.equal('White, Unknown');
        });

        it('should ignore bytes after the last color', () => {
            expect(describePattern([0, 1, 0, 1, 1, 2, 2])).to.equal('Green');
        });

        it('should ignore items after the last color that are not bytes', () => {
            const manyBytes = new Array(1000).fill(3);

            for (const followingItems of [[256], ['1'], [...manyBytes, 256], [...manyBytes, '1']]) {
                expect(describePattern([0, 2, 0, 2, 1, 0, 2, 1, ...followingItems])).to.equal('Green, Red; Blue, Green');
            }
        });

        it('should describe a pattern of 256 colors', () => {
            const row = new Array(16).fill('Green').join(', ');

            expect(describePattern([0, 16, 0, 16, ...new Array(256).fill(1)])).to.equal(new Array(16).fill(row).join('; '));
        });

        it('should keep the raw description for a pattern of more than 256 colors', () => {
            expect(describePattern([0, 1, 1, 1, ...new Array(257).fill(1)])).to.equal(RAW_DESCRIPTION);
        });

        it('should keep the raw description for more than 256 colors that would be fewer in the other byte order', () => {
            expect(describePattern([1, 0, 1, 0, ...new Array(256 * 256).fill(1)])).to.equal(RAW_DESCRIPTION);
        });

        it('should keep the raw description when the value is not a complete pattern', () => {
            for (const value of [
                undefined,
                7,
                '<faulty value>',
                [],
                [0, 2, 0],
                [0, 2, 0, 2, 1, 0, 2],
                [0, 0, 0, 2, 1, 0, 2, 1],
                [0, 2, 0, 0, 1, 0, 2, 1],
                [0xff, 0xff, 0xff, 0xff, 1, 0, 2, 1],
                [0, 2, 0, 2, 1, 0, 2, 256],
                [0, 2, 0, 2, 1, 0, 2, '1'],
                [256, 2, 0, 2, 1, 0, 2, 1],
                ['0', 2, 0, 2, 1, 0, 2, 1]
            ]) {
                expect(describePattern(value), JSON.stringify(value)).to.equal(RAW_DESCRIPTION);
            }
        });

        it('should describe a pattern whose repeat units do not have the byte order of the file', () => {
            expect(describePattern([2, 0, 2, 0, 1, 0, 2, 1], ByteOrder.BIG_ENDIAN)).to.equal('Green, Red; Blue, Green');
            expect(describePattern([0, 2, 0, 2, 1, 0, 2, 1], ByteOrder.LITTLE_ENDIAN)).to.equal('Green, Red; Blue, Green');
        });

        it('should use the byte order of the file when the value is a pattern in both', () => {
            const value = [0, 1, 1, 0, ...new Array(256).fill(1)];
            const colors = new Array(256).fill('Green');

            expect(describePattern(value, ByteOrder.BIG_ENDIAN)).to.equal(colors.join('; '));
            expect(describePattern(value, ByteOrder.LITTLE_ENDIAN)).to.equal(colors.join(', '));
        });

        for (const type of ['BYTE', 'SBYTE', 'UNDEFINED']) {
            it(`should describe a value of type ${type}, whose items are the bytes of the pattern`, () => {
                expect(describePattern([0, 2, 0, 2, 1, 0, 2, 1], ByteOrder.BIG_ENDIAN, type)).to.equal('Green, Red; Blue, Green');
            });
        }

        for (const type of ['SHORT', 'LONG', 'SSHORT', 'SLONG', 'FLOAT', 'DOUBLE', 'IFD']) {
            it(`should keep the raw description for a value of type ${type}, whose items are not bytes`, () => {
                expect(describePattern([0, 2, 0, 2, 1, 0, 2, 1], ByteOrder.BIG_ENDIAN, type)).to.equal(RAW_DESCRIPTION);
            });
        }

        function describePattern(value, byteOrder = ByteOrder.BIG_ENDIAN, type = 'UNDEFINED') {
            return TagNamesExifIfd[0xa302].description(value, byteOrder, Types.tagTypes[type]);
        }
    });

    it('should report correct name and description for CustomRendered', () => {
        expect(TagNamesExifIfd[0xa401].name).to.equal('CustomRendered');
        expect(TagNamesExifIfd[0xa401].description(0)).to.equal('Normal process');
        expect(TagNamesExifIfd[0xa401].description(1)).to.equal('Custom process');
        expect(TagNamesExifIfd[0xa401].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for ExposureMode', () => {
        expect(TagNamesExifIfd[0xa402].name).to.equal('ExposureMode');
        expect(TagNamesExifIfd[0xa402].description(0)).to.equal('Auto exposure');
        expect(TagNamesExifIfd[0xa402].description(1)).to.equal('Manual exposure');
        expect(TagNamesExifIfd[0xa402].description(2)).to.equal('Auto bracket');
        expect(TagNamesExifIfd[0xa402].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for WhiteBalance', () => {
        expect(TagNamesExifIfd[0xa403].name).to.equal('WhiteBalance');
        expect(TagNamesExifIfd[0xa403].description(0)).to.equal('Auto white balance');
        expect(TagNamesExifIfd[0xa403].description(1)).to.equal('Manual white balance');
        expect(TagNamesExifIfd[0xa403].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for DigitalZoomRatio', () => {
        expect(TagNamesExifIfd[0xa404].name).to.equal('DigitalZoomRatio');
        expect(TagNamesExifIfd[0xa404].description([0, 2])).to.equal('Digital zoom was not used');
        expect(TagNamesExifIfd[0xa404].description([9, 2])).to.equal('4.5');
    });

    it('should report correct name and description for FocalLengthIn35mmFilm', () => {
        expect(TagNamesExifIfd[0xa405].name).to.equal('FocalLengthIn35mmFilm');
        expect(TagNamesExifIfd[0xa405].description(0)).to.equal('Unknown');
        expect(TagNamesExifIfd[0xa405].description(4711)).to.equal('4711 mm');
    });

    it('should report correct name and description for SceneCaptureType', () => {
        expect(TagNamesExifIfd[0xa406].name).to.equal('SceneCaptureType');
        expect(TagNamesExifIfd[0xa406].description(0)).to.equal('Standard');
        expect(TagNamesExifIfd[0xa406].description(1)).to.equal('Landscape');
        expect(TagNamesExifIfd[0xa406].description(2)).to.equal('Portrait');
        expect(TagNamesExifIfd[0xa406].description(3)).to.equal('Night scene');
        expect(TagNamesExifIfd[0xa406].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for GainControl', () => {
        expect(TagNamesExifIfd[0xa407].name).to.equal('GainControl');
        expect(TagNamesExifIfd[0xa407].description(0)).to.equal('None');
        expect(TagNamesExifIfd[0xa407].description(1)).to.equal('Low gain up');
        expect(TagNamesExifIfd[0xa407].description(2)).to.equal('High gain up');
        expect(TagNamesExifIfd[0xa407].description(3)).to.equal('Low gain down');
        expect(TagNamesExifIfd[0xa407].description(4)).to.equal('High gain down');
        expect(TagNamesExifIfd[0xa407].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for Contrast', () => {
        expect(TagNamesExifIfd[0xa408].name).to.equal('Contrast');
        expect(TagNamesExifIfd[0xa408].description(0)).to.equal('Normal');
        expect(TagNamesExifIfd[0xa408].description(1)).to.equal('Soft');
        expect(TagNamesExifIfd[0xa408].description(2)).to.equal('Hard');
        expect(TagNamesExifIfd[0xa408].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for Saturation', () => {
        expect(TagNamesExifIfd[0xa409].name).to.equal('Saturation');
        expect(TagNamesExifIfd[0xa409].description(0)).to.equal('Normal');
        expect(TagNamesExifIfd[0xa409].description(1)).to.equal('Low saturation');
        expect(TagNamesExifIfd[0xa409].description(2)).to.equal('High saturation');
        expect(TagNamesExifIfd[0xa409].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for Sharpness', () => {
        expect(TagNamesExifIfd[0xa40a].name).to.equal('Sharpness');
        expect(TagNamesExifIfd[0xa40a].description(0)).to.equal('Normal');
        expect(TagNamesExifIfd[0xa40a].description(1)).to.equal('Soft');
        expect(TagNamesExifIfd[0xa40a].description(2)).to.equal('Hard');
        expect(TagNamesExifIfd[0xa40a].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for DeviceSettingDescription', () => {
        expect(TagNamesExifIfd[0xa40b].name).to.equal('DeviceSettingDescription');
        expect(TagNamesExifIfd[0xa40b].description()).to.equal('[Raw device settings table data]');
    });

    it('should report correct name and description for SubjectDistanceRange', () => {
        expect(TagNamesExifIfd[0xa40c].name).to.equal('SubjectDistanceRange');
        expect(TagNamesExifIfd[0xa40c].description(1)).to.equal('Macro');
        expect(TagNamesExifIfd[0xa40c].description(2)).to.equal('Close view');
        expect(TagNamesExifIfd[0xa40c].description(3)).to.equal('Distant view');
        expect(TagNamesExifIfd[0xa40c].description(4711)).to.equal('Unknown');
    });

    it('should report correct name and description for DevelopmentType', () => {
        expect(TagNamesExifIfd[0xa40d].name).to.equal('DevelopmentType');
        expect(TagNamesExifIfd[0xa40d].description(0x0101)).to.equal(
            'Development characteristic: For the sameness with the image at the time of capture; '
            + 'Difference from factory default development: Not Different'
        );
        expect(TagNamesExifIfd[0xa40d].description(0x0202)).to.equal(
            'Development characteristic: Not for the sameness with the image at the time of capture, but without extreme difference; '
            + 'Difference from factory default development: Different'
        );
        expect(TagNamesExifIfd[0xa40d].description(0x0404)).to.equal(
            'Development characteristic: To make the extreme difference to the image at the time of capture; '
            + 'Difference from factory default development: unknown'
        );
        expect(TagNamesExifIfd[0xa40d].description(0x0104)).to.equal(
            'Development characteristic: For the sameness with the image at the time of capture; '
            + 'Difference from factory default development: unknown'
        );
    });

    it('should describe one reserved index of DevelopmentType as unknown in its place', () => {
        expect(TagNamesExifIfd[0xa40d].description(0x0301)).to.equal(
            'Development characteristic: Unknown; Difference from factory default development: Not Different'
        );
        expect(TagNamesExifIfd[0xa40d].description(0x0004)).to.equal(
            'Development characteristic: Unknown; Difference from factory default development: unknown'
        );
        expect(TagNamesExifIfd[0xa40d].description(0x0103)).to.equal(
            'Development characteristic: For the sameness with the image at the time of capture; '
            + 'Difference from factory default development: Unknown'
        );
    });

    it('should describe a DevelopmentType with two reserved indexes or of another type as unknown', () => {
        for (const value of [0, 0x0303, [0x0101], '257', 0x10101, 257.5, '<faulty value>']) {
            expect(TagNamesExifIfd[0xa40d].description(value), JSON.stringify(value)).to.equal('Unknown');
        }
    });

    it('should have tag DevelopmentTypeDescription', () => {
        expect(TagNamesExifIfd[0xa40e]).to.equal('DevelopmentTypeDescription');
    });

    it('should report correct name and description for DistortionCorrection', () => {
        expect(TagNamesExifIfd[0xa40f].name).to.equal('DistortionCorrection');
        expect(TagNamesExifIfd[0xa40f].description(0)).to.equal('Not applied');
        expect(TagNamesExifIfd[0xa40f].description(1)).to.equal('Applied');
        expect(TagNamesExifIfd[0xa40f].description(2)).to.equal('Unknown');
    });

    it('should report correct name and description for ChromaticAberrationCorrection', () => {
        expect(TagNamesExifIfd[0xa410].name).to.equal('ChromaticAberrationCorrection');
        expect(TagNamesExifIfd[0xa410].description(0)).to.equal('Not applied');
        expect(TagNamesExifIfd[0xa410].description(1)).to.equal('Applied');
        expect(TagNamesExifIfd[0xa410].description(2)).to.equal('Unknown');
    });

    it('should report correct name and description for ShadingCorrection', () => {
        expect(TagNamesExifIfd[0xa411].name).to.equal('ShadingCorrection');
        expect(TagNamesExifIfd[0xa411].description(0)).to.equal('Not applied');
        expect(TagNamesExifIfd[0xa411].description(1)).to.equal('Applied');
        expect(TagNamesExifIfd[0xa411].description(2)).to.equal('Unknown');
    });

    it('should report correct name and description for NoiseReduction', () => {
        expect(TagNamesExifIfd[0xa412].name).to.equal('NoiseReduction');
        expect(TagNamesExifIfd[0xa412].description(0)).to.equal('Not Applied');
        expect(TagNamesExifIfd[0xa412].description(1)).to.equal('Low strength noise reduction');
        expect(TagNamesExifIfd[0xa412].description(2)).to.equal('Normal strength noise reduction');
        expect(TagNamesExifIfd[0xa412].description(3)).to.equal('High strength noise reduction');
        expect(TagNamesExifIfd[0xa412].description(4)).to.equal('Unknown');
    });

    it('should have tag ImageUniqueID', () => {
        expect(TagNamesExifIfd[0xa420]).to.equal('ImageUniqueID');
    });

    it('should have tag CameraOwnerName', () => {
        expect(TagNamesExifIfd[0xa430]).to.equal('CameraOwnerName');
    });

    it('should have tag BodySerialNumber', () => {
        expect(TagNamesExifIfd[0xa431]).to.equal('BodySerialNumber');
    });

    it('should have tag LensSpecification', () => {
        expect(TagNamesExifIfd[0xa432].name).to.equal('LensSpecification');
        expect(TagNamesExifIfd[0xa432].description([[700, 10], [2000, 10], [40, 10], [40, 10]])).to.equal('70-200 mm f/4');
        expect(TagNamesExifIfd[0xa432].description([[17, 1], [85, 1], [0, 1], [0, 1]])).to.equal('17-85 mm f/0');
        expect(TagNamesExifIfd[0xa432].description([[24, 1], [105, 1], [0, 0], [0, 0]])).to.equal('24-105 mm f/?');
        expect(TagNamesExifIfd[0xa432].description([[160, 10], [500, 10], [350, 100], [630, 100]])).to.equal('16-50 mm f/3.5-6.3');
        expect(TagNamesExifIfd[0xa432].description([[18, 1], [55, 1], [35, 10], [56, 10]])).to.equal('18-55 mm f/3.5-5.6');
        expect(TagNamesExifIfd[0xa432].description([[4183519, 1048501], [4183519, 1048501], [9, 5], [9, 5]])).to.equal('3.99 mm f/1.8');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [50, 1], [14, 10], [14, 10]])).to.equal('50 mm f/1.4');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [500, 10], [14, 10], [14, 10]])).to.equal('50 mm f/1.4');
        expect(TagNamesExifIfd[0xa432].description([[24, 1], [70, 1], [0, 0], [28, 10]])).to.equal('24-70 mm f/?-2.8');
        expect(TagNamesExifIfd[0xa432].description([[24, 1], [70, 1], [28, 10], [0, 0]])).to.equal('24-70 mm f/2.8-?');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [0, 1], [14, 10], [14, 10]])).to.equal('50 mm f/1.4');
        expect(TagNamesExifIfd[0xa432].description([[18, 1], [55, 1], [35, 10], [0, 1]])).to.equal('18-55 mm f/3.5');
        expect(TagNamesExifIfd[0xa432].description([[700, 10], [2000, 10], [4, 1], [40, 10]])).to.equal('70-200 mm f/4');
        expect(TagNamesExifIfd[0xa432].description([[2800, 100], [2800, 100], [392, 256], [421, 256]])).to.equal('28 mm f/1.53125-1.64453');
        expect(TagNamesExifIfd[0xa432].description([[18, 1], [55, 1], [0, 0], [56, 10]])).to.equal('18-55 mm f/?-5.6');
        expect(TagNamesExifIfd[0xa432].description([[18, 1], [55, 1], [35, 10], [0, 0]])).to.equal('18-55 mm f/3.5-?');
        expect(TagNamesExifIfd[0xa432].description([[18, 1], [55, 1], [0, 0], [0, 1]])).to.equal('18-55 mm f/?');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [50, 1], [0, 0], [14, 10]])).to.equal('50 mm f/1.4');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [50, 1], [14, 10], [0, 0]])).to.equal('50 mm f/1.4');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [0, 1], [0, 0], [14, 10]])).to.equal('50 mm f/1.4');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [50, 1], [0, 0], [0, 1]])).to.equal('50 mm f/0');
        expect(TagNamesExifIfd[0xa432].description([[50, 1], [50, 1], [0, 0], [0, 0]])).to.equal('50 mm f/?');
        expect(TagNamesExifIfd[0xa432].description([[0, 0], [0, 0], [0, 0], [0, 0]])).to.equal('? mm f/?');
        expect(TagNamesExifIfd[0xa432].description([[0, 0], [55, 1], [35, 10], [56, 10]])).to.equal('?-55 mm f/3.5-5.6');
        expect(TagNamesExifIfd[0xa432].description([[0, 0], [0, 0], [0, 0], [56, 10]])).to.equal('? mm f/?-5.6');
        expect(TagNamesExifIfd[0xa432].description([[0, 0], [0, 0], [35, 10], [0, 0]])).to.equal('? mm f/3.5-?');
        expect(TagNamesExifIfd[0xa432].description([[0, 0], [0, 1], [0, 0], [56, 10]])).to.equal('? mm f/5.6');
    });

    it('should have tag LensMake', () => {
        expect(TagNamesExifIfd[0xa433]).to.equal('LensMake');
    });

    it('should have tag LensModel', () => {
        expect(TagNamesExifIfd[0xa434]).to.equal('LensModel');
    });

    it('should have tag LensSerialNumber', () => {
        expect(TagNamesExifIfd[0xa435]).to.equal('LensSerialNumber');
    });

    it('should have tag ImageTitle', () => {
        expect(TagNamesExifIfd[0xa436]).to.equal('ImageTitle');
    });

    it('should have tag Photographer', () => {
        expect(TagNamesExifIfd[0xa437]).to.equal('Photographer');
    });

    it('should have tag ImageEditor', () => {
        expect(TagNamesExifIfd[0xa438]).to.equal('ImageEditor');
    });

    it('should have tag CameraFirmware', () => {
        expect(TagNamesExifIfd[0xa439]).to.equal('CameraFirmware');
    });

    it('should have tag RAWDevelopingSoftware', () => {
        expect(TagNamesExifIfd[0xa43a]).to.equal('RAWDevelopingSoftware');
    });

    it('should have tag ImageEditingSoftware', () => {
        expect(TagNamesExifIfd[0xa43b]).to.equal('ImageEditingSoftware');
    });

    it('should have tag MetadataEditingSoftware', () => {
        expect(TagNamesExifIfd[0xa43c]).to.equal('MetadataEditingSoftware');
    });

    it('should have tag CompositeImage', () => {
        expect(TagNamesExifIfd[0xa460].name).to.equal('CompositeImage');
        expect(TagNamesExifIfd[0xa460].description(0)).to.equal('Unknown');
        expect(TagNamesExifIfd[0xa460].description(1)).to.equal('Not a Composite Image');
        expect(TagNamesExifIfd[0xa460].description(2)).to.equal('General Composite Image');
        expect(TagNamesExifIfd[0xa460].description(3)).to.equal('Composite Image Captured While Shooting');
        expect(TagNamesExifIfd[0xa460].description(42)).to.equal('Unknown');
    });

    it('should have tag SourceImageNumberOfCompositeImage', () => {
        expect(TagNamesExifIfd[0xa461]).to.equal('SourceImageNumberOfCompositeImage');
    });

    it('should have tag SourceExposureTimesOfCompositeImage', () => {
        expect(TagNamesExifIfd[0xa462]).to.equal('SourceExposureTimesOfCompositeImage');
    });

    it('should have tag Gamma', () => {
        expect(TagNamesExifIfd[0xa500]).to.equal('Gamma');
    });

    it('should have tag Padding', () => {
        expect(TagNamesExifIfd[0xea1c]).to.equal('Padding');
    });

    it('should have tag OffsetSchema', () => {
        expect(TagNamesExifIfd[0xea1d]).to.equal('OffsetSchema');
    });

    it('should have tag OwnerName', () => {
        expect(TagNamesExifIfd[0xfde8]).to.equal('OwnerName');
    });

    it('should have tag SerialNumber', () => {
        expect(TagNamesExifIfd[0xfde9]).to.equal('SerialNumber');
    });

    it('should have tag Lens', () => {
        expect(TagNamesExifIfd[0xfdea]).to.equal('Lens');
    });

    it('should have tag RawFile', () => {
        expect(TagNamesExifIfd[0xfe4c]).to.equal('RawFile');
    });

    it('should have tag Converter', () => {
        expect(TagNamesExifIfd[0xfe4d]).to.equal('Converter');
    });

    it('should have tag WhiteBalance', () => {
        expect(TagNamesExifIfd[0xfe4e]).to.equal('WhiteBalance');
    });

    it('should have tag Exposure', () => {
        expect(TagNamesExifIfd[0xfe51]).to.equal('Exposure');
    });

    it('should have tag Shadows', () => {
        expect(TagNamesExifIfd[0xfe52]).to.equal('Shadows');
    });

    it('should have tag Brightness', () => {
        expect(TagNamesExifIfd[0xfe53]).to.equal('Brightness');
    });

    it('should have tag Contrast', () => {
        expect(TagNamesExifIfd[0xfe54]).to.equal('Contrast');
    });

    it('should have tag Saturation', () => {
        expect(TagNamesExifIfd[0xfe55]).to.equal('Saturation');
    });

    it('should have tag Sharpness', () => {
        expect(TagNamesExifIfd[0xfe56]).to.equal('Sharpness');
    });

    it('should have tag Smoothness', () => {
        expect(TagNamesExifIfd[0xfe57]).to.equal('Smoothness');
    });

    it('should have tag MoireFilter', () => {
        expect(TagNamesExifIfd[0xfe58]).to.equal('MoireFilter');
    });

    function expectFlashDescriptions(descriptions) {
        for (const value of Object.keys(descriptions)) {
            expect(TagNamesExifIfd[0x9209].description(Number(value)), `0x${Number(value).toString(16)}`).to.equal(descriptions[value]);
        }
    }
});
