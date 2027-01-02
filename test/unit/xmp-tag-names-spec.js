/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import TagNames0thIfd from '../../src/tag-names-0th-ifd.js';
import TagNamesExifIfd from '../../src/tag-names-exif-ifd.js';
import TagNamesGpsIfd from '../../src/tag-names-gps-ifd.js';
import TagNamesInteroperabilityIfd from '../../src/tag-names-interoperability-ifd.js';
import XmpTagNames from '../../src/xmp-tag-names.js';

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('xmp-tag-names', () => {
    it('should import the shared descriptions by name and not the default object', () => {
        const source = fs.readFileSync(path.join(REPO_ROOT, 'src', 'xmp-tag-names.js'), 'utf8');

        expect(source).to.not.match(/^import \w+[ ,]/m);
        expect(source).to.not.include('TagNamesCommon');
    });

    it('should report correct description for tiff:Orientation', () => {
        expect(XmpTagNames['tiff:Orientation']('1')).to.equal('Horizontal (normal)');
        expect(XmpTagNames['tiff:Orientation']('2')).to.equal('Mirror horizontal');
        expect(XmpTagNames['tiff:Orientation']('3')).to.equal('Rotate 180');
        expect(XmpTagNames['tiff:Orientation']('4')).to.equal('Mirror vertical');
        expect(XmpTagNames['tiff:Orientation']('5')).to.equal('Mirror horizontal and rotate 270 CW');
        expect(XmpTagNames['tiff:Orientation']('6')).to.equal('Rotate 90 CW');
        expect(XmpTagNames['tiff:Orientation']('7')).to.equal('Mirror horizontal and rotate 90 CW');
        expect(XmpTagNames['tiff:Orientation']('8')).to.equal('Rotate 270 CW');
        expect(XmpTagNames['tiff:Orientation']('42')).to.equal('42');
    });

    it('should report correct description for exif:GPSLatitude', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,28.800000N')).to.equal('48.48N');
        expect(XmpTagNames['exif:GPSLatitude']('48,28.800000S')).to.equal('48.48S');
    });

    it('should include seconds and direction in exif:GPSLatitude descriptions', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36N')).to.equal('48.51N');
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36S')).to.equal('48.51S');
        expect(XmpTagNames['exif:GPSLatitude']('0,0,0N')).to.equal('0N');
    });

    it('should handle faulty value for exif:GPSLatitude', () => {
        expect(XmpTagNames['exif:GPSLatitude']('faulty')).to.equal('faulty');
        expect(XmpTagNames['exif:GPSLatitude']('faulty0,faulty1')).to.equal('faulty0,faulty1');
        expect(XmpTagNames['exif:GPSLatitude']('48,30,faultyN')).to.equal('48,30,faultyN');
    });

    it('should report correct description for exif:GPSLongitude', () => {
        expect(XmpTagNames['exif:GPSLongitude']('17,18.600000E')).to.equal('17.31E');
        expect(XmpTagNames['exif:GPSLongitude']('17,18.600000W')).to.equal('17.31W');
    });

    it('should include seconds and direction in exif:GPSLongitude descriptions', () => {
        expect(XmpTagNames['exif:GPSLongitude']('17,15,0E')).to.equal('17.25E');
        expect(XmpTagNames['exif:GPSLongitude']('17,15,0W')).to.equal('17.25W');
    });

    it('should handle faulty value for exif:GPSLongitude', () => {
        expect(XmpTagNames['exif:GPSLongitude']('faulty')).to.equal('faulty');
        expect(XmpTagNames['exif:GPSLongitude']('faulty0,faulty1')).to.equal('faulty0,faulty1');
        expect(XmpTagNames['exif:GPSLongitude']('17,15,')).to.equal('17,15,');
    });

    it('should keep the fractions of degrees and seconds in exif:GPSLatitude descriptions', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36.5N')).to.equal('48.51013888888889N');
        expect(XmpTagNames['exif:GPSLatitude']('48.5,0N')).to.equal('48.5N');
    });

    it('should return an exif:GPSLatitude value without a direction unchanged', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,28.8')).to.equal('48,28.8');
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36')).to.equal('48,30,36');
    });

    it('should return a GPS coordinate value with four parts unchanged', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36,99N')).to.equal('48,30,36,99N');
        expect(XmpTagNames['exif:GPSLongitude'](' 9, 30, 38,15')).to.equal(' 9, 30, 38,15');
    });

    it('should ignore whitespace around an exif:GPSLatitude value', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36N ')).to.equal('48.51N');
        expect(XmpTagNames['exif:GPSLatitude'](' 48,30,36N')).to.equal('48.51N');
    });

    it('should describe a lower-case GPS coordinate direction in upper case', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36n')).to.equal('48.51N');
        expect(XmpTagNames['exif:GPSLongitude']('17,15,0w')).to.equal('17.25W');
    });

    it('should return an exif:GPSLatitude value that does not end in a direction unchanged', () => {
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36X')).to.equal('48,30,36X');
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36N5')).to.equal('48,30,36N5');
        expect(XmpTagNames['exif:GPSLatitude']('48,30,36NE')).to.equal('48,30,36NE');
    });

    it('should return an exif:GPSLatitude value with parts that are not plain decimals unchanged', () => {
        const values = [
            '-48,30,36N',
            '1,2,3e5N',
            '0x10,0x20,0x30N',
            '48,30,1e999N',
            '48, 30, 36N',
            '48,30.,36N',
            '.5,30,36N',
            '48.,30,36N',
            '48,.5N',
            '48,30,.5N',
            '48,30,36.N',
            ',30,36N'
        ];
        for (const value of values) {
            expect(XmpTagNames['exif:GPSLatitude'](value), value).to.equal(value);
        }
    });

    it('should return an exif:GPSLatitude value that is not a finite number unchanged', () => {
        const value = '1' + '0'.repeat(400) + ',0N';
        expect(XmpTagNames['exif:GPSLatitude'](value)).to.equal(value);
    });

    it('should report correct description for exif:GPSDestLatitude', () => {
        expect(XmpTagNames['exif:GPSDestLatitude']('48,28.8N')).to.equal('48.48N');
        expect(XmpTagNames['exif:GPSDestLatitude']('faulty')).to.equal('faulty');
        expect(XmpTagNames['exif:GPSDestLatitude']('17,15,30')).to.equal('17,15,30');
    });

    it('should report correct description for exif:GPSDestLongitude', () => {
        expect(XmpTagNames['exif:GPSDestLongitude']('17,15,30W')).to.equal('17.258333333333333W');
        expect(XmpTagNames['exif:GPSDestLongitude']('faulty')).to.equal('faulty');
        expect(XmpTagNames['exif:GPSDestLongitude']('17,15,30')).to.equal('17,15,30');
    });

    it('should report correct description for exif:FNumber', () => {
        expect(XmpTagNames['exif:FNumber']('71/10')).to.equal('f/7.1');
    });

    it('should report correct description for exif:FocalLength', () => {
        expect(XmpTagNames['exif:FocalLength']('250/1')).to.equal('250 mm');
    });

    it('should report correct description for exif:FocalPlaneResolutionUnit', () => {
        expect(XmpTagNames['exif:FocalPlaneResolutionUnit']('1')).to.equal('Unknown');
        expect(XmpTagNames['exif:FocalPlaneResolutionUnit']('2')).to.equal('inches');
        expect(XmpTagNames['exif:FocalPlaneResolutionUnit']('3')).to.equal('centimeters');
        expect(XmpTagNames['exif:FocalPlaneResolutionUnit']('4')).to.equal('millimeters');
    });

    it('should report correct description for exif:ApertureValue', () => {
        expect(XmpTagNames['exif:ApertureValue']('633985/100000')).to.equal('9.00');
        expect(XmpTagNames['exif:ApertureValue']('633985/0')).to.equal('633985/0');
    });

    it('should report correct description for exif:ColorSpace', () => {
        expect(XmpTagNames['exif:ColorSpace']('1')).to.equal('sRGB');
        expect(XmpTagNames['exif:ColorSpace']('0xffff')).to.equal('Uncalibrated');
        expect(XmpTagNames['exif:ColorSpace']('4711')).to.equal('Unknown');
    });

    it('should describe a hexadecimal number for exif:ColorSpace', () => {
        expect(XmpTagNames['exif:ColorSpace']('0x1')).to.equal('sRGB');
        expect(XmpTagNames['exif:ColorSpace']('0xFFFF')).to.equal('Uncalibrated');
        expect(XmpTagNames['exif:ColorSpace'](' \n0xffff\n ')).to.equal('Uncalibrated');
    });

    it('should keep a value of exif:ColorSpace that only starts like a hexadecimal number', () => {
        expect(XmpTagNames['exif:ColorSpace']('0x')).to.equal('0x');
        expect(XmpTagNames['exif:ColorSpace']('0xfffg')).to.equal('0xfffg');
        expect(XmpTagNames['exif:ColorSpace']('Uncalibrated (0xffff)')).to.equal('Uncalibrated (0xffff)');
    });

    it('should report correct description for exif:Contrast', () => {
        expect(XmpTagNames['exif:Contrast']('0')).to.equal('Normal');
        expect(XmpTagNames['exif:Contrast']('1')).to.equal('Soft');
        expect(XmpTagNames['exif:Contrast']('2')).to.equal('Hard');
        expect(XmpTagNames['exif:Contrast']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:CustomRendered', () => {
        expect(XmpTagNames['exif:CustomRendered']('0')).to.equal('Normal process');
        expect(XmpTagNames['exif:CustomRendered']('1')).to.equal('Custom process');
        expect(XmpTagNames['exif:CustomRendered']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:ExposureMode', () => {
        expect(XmpTagNames['exif:ExposureMode']('0')).to.equal('Auto exposure');
        expect(XmpTagNames['exif:ExposureMode']('1')).to.equal('Manual exposure');
        expect(XmpTagNames['exif:ExposureMode']('2')).to.equal('Auto bracket');
        expect(XmpTagNames['exif:ExposureMode']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:ExposureProgram', () => {
        expect(XmpTagNames['exif:ExposureProgram']('0')).to.equal('Undefined');
        expect(XmpTagNames['exif:ExposureProgram']('1')).to.equal('Manual');
        expect(XmpTagNames['exif:ExposureProgram']('2')).to.equal('Normal program');
        expect(XmpTagNames['exif:ExposureProgram']('3')).to.equal('Aperture priority');
        expect(XmpTagNames['exif:ExposureProgram']('4')).to.equal('Shutter priority');
        expect(XmpTagNames['exif:ExposureProgram']('5')).to.equal('Creative program');
        expect(XmpTagNames['exif:ExposureProgram']('6')).to.equal('Action program');
        expect(XmpTagNames['exif:ExposureProgram']('7')).to.equal('Portrait mode');
        expect(XmpTagNames['exif:ExposureProgram']('8')).to.equal('Landscape mode');
        expect(XmpTagNames['exif:ExposureProgram']('9')).to.equal('Bulb');
        expect(XmpTagNames['exif:ExposureProgram']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:ExposureTime', () => {
        expect(XmpTagNames['exif:ExposureTime']('4/1000')).to.equal('1/250');
        expect(XmpTagNames['exif:ExposureTime']('6/1')).to.equal('6');
        expect(XmpTagNames['exif:ExposureTime']('1/1')).to.equal('1');
        expect(XmpTagNames['exif:ExposureTime']('0/1000')).to.equal('0/1000');
        expect(XmpTagNames['exif:ExposureTime']('24/25')).to.equal('1');
    });

    it('should report correct description for exif:FileSource', () => {
        expect(XmpTagNames['exif:FileSource']('0')).to.equal('Others');
        expect(XmpTagNames['exif:FileSource']('1')).to.equal('Scanner of transparent type');
        expect(XmpTagNames['exif:FileSource']('2')).to.equal('Scanner of reflex type');
        expect(XmpTagNames['exif:FileSource']('3')).to.equal('DSC');
        expect(XmpTagNames['exif:FileSource']('4711')).to.equal('Unknown');
    });

    it('should describe a whole number with surrounding whitespace for exif:FileSource', () => {
        expect(XmpTagNames['exif:FileSource'](' 3 ')).to.equal('DSC');
        expect(XmpTagNames['exif:FileSource']('\n3\n')).to.equal('DSC');
    });

    it('should describe a signed whole number for exif:FileSource', () => {
        expect(XmpTagNames['exif:FileSource']('+3')).to.equal('DSC');
        expect(XmpTagNames['exif:FileSource']('-1')).to.equal('Unknown');
    });

    it('should report correct description for exif:GainControl', () => {
        expect(XmpTagNames['exif:GainControl']('0')).to.equal('None');
        expect(XmpTagNames['exif:GainControl']('1')).to.equal('Low gain up');
        expect(XmpTagNames['exif:GainControl']('2')).to.equal('High gain up');
        expect(XmpTagNames['exif:GainControl']('3')).to.equal('Low gain down');
        expect(XmpTagNames['exif:GainControl']('4')).to.equal('High gain down');
        expect(XmpTagNames['exif:GainControl']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:LightSource', () => {
        expect(XmpTagNames['exif:LightSource']('1')).to.equal('Daylight');
        expect(XmpTagNames['exif:LightSource']('3')).to.equal('Tungsten (incandescent light)');
        expect(XmpTagNames['exif:LightSource']('10')).to.equal('Cloudy weather');
        expect(XmpTagNames['exif:LightSource']('16')).to.equal('Warm white fluorescent (L 2600 – 3250K)');
        expect(XmpTagNames['exif:LightSource']('24')).to.equal('ISO studio tungsten');
        expect(XmpTagNames['exif:LightSource']('25')).to.equal('Daylight light source (D 5700 – 7100K)');
        expect(XmpTagNames['exif:LightSource']('26')).to.equal('Day white light source (N 4600 – 5500K)');
        expect(XmpTagNames['exif:LightSource']('27')).to.equal('Cool white light source (W 3800 – 4500K)');
        expect(XmpTagNames['exif:LightSource']('28')).to.equal('White light source (WW 3250 – 3800K)');
        expect(XmpTagNames['exif:LightSource']('29')).to.equal('Warm white light source (L 2600 – 3250K)');
        expect(XmpTagNames['exif:LightSource']('30')).to.equal('Daylight LED (D 5700 – 7100K)');
        expect(XmpTagNames['exif:LightSource']('31')).to.equal('Day white LED (N 4600 – 5500K)');
        expect(XmpTagNames['exif:LightSource']('32')).to.equal('Cool white LED (W 3800 – 4500K)');
        expect(XmpTagNames['exif:LightSource']('33')).to.equal('White LED (WW 3250 – 3800K)');
        expect(XmpTagNames['exif:LightSource']('34')).to.equal('Warm white LED (L 2600 – 3250K)');
        expect(XmpTagNames['exif:LightSource']('35')).to.equal('Unknown');
        expect(XmpTagNames['exif:LightSource']('255')).to.equal('Other light source');
        expect(XmpTagNames['exif:LightSource']('0')).to.equal('Unknown');
        expect(XmpTagNames['exif:LightSource']('4711')).to.equal('Unknown');
    });

    it('should report correct description for tiff:Compression', () => {
        expect(XmpTagNames['tiff:Compression']('1')).to.equal('Uncompressed');
        expect(XmpTagNames['tiff:Compression']('5')).to.equal('LZW');
        expect(XmpTagNames['tiff:Compression']('6')).to.equal('JPEG compression (thumbnails only)');
        expect(XmpTagNames['tiff:Compression'](' 6 ')).to.equal('JPEG compression (thumbnails only)');
    });

    it('should report correct description for tiff:PhotometricInterpretation', () => {
        expect(XmpTagNames['tiff:PhotometricInterpretation']('0')).to.equal('WhiteIsZero');
        expect(XmpTagNames['tiff:PhotometricInterpretation']('2')).to.equal('RGB');
        expect(XmpTagNames['tiff:PhotometricInterpretation']('6')).to.equal('YCbCr');
    });

    it('should report correct description for tiff:PlanarConfiguration', () => {
        expect(XmpTagNames['tiff:PlanarConfiguration']('1')).to.equal('Chunky format');
        expect(XmpTagNames['tiff:PlanarConfiguration']('2')).to.equal('Planar format');
    });

    for (const name of ['tiff:Compression', 'tiff:PhotometricInterpretation', 'tiff:PlanarConfiguration']) {
        it(`should keep a number of ${name} that the specification does not define`, () => {
            expect(XmpTagNames[name]('7')).to.equal('7');
            expect(XmpTagNames[name]('9')).to.equal('9');
            expect(XmpTagNames[name](' 9 ')).to.equal(' 9 ');
            expect(XmpTagNames[name]('34892')).to.equal('34892');
        });
    }

    it('should report correct description for tiff:YCbCrSubSampling', () => {
        expect(XmpTagNames['tiff:YCbCrSubSampling']([], '2, 1')).to.equal('YCbCr4:2:2');
        expect(XmpTagNames['tiff:YCbCrSubSampling']([], '2, 2')).to.equal('YCbCr4:2:0');
        expect(XmpTagNames['tiff:YCbCrSubSampling']('2, 1')).to.equal('YCbCr4:2:2');
    });

    it('should keep a value of tiff:YCbCrSubSampling that is not a defined pair', () => {
        for (const text of ['1, 1', '2', '2, 1, 1', '12, 1', '2, 10', '2,1', 'YCbCr4:2:0', '']) {
            expect(XmpTagNames['tiff:YCbCrSubSampling']([], text), text).to.equal(text);
            expect(XmpTagNames['tiff:YCbCrSubSampling'](text), text).to.equal(text);
        }
    });

    it('should report correct description for tiff:YCbCrPositioning', () => {
        expect(XmpTagNames['tiff:YCbCrPositioning']('1')).to.equal('centered');
        expect(XmpTagNames['tiff:YCbCrPositioning']('2')).to.equal('co-sited');
        expect(XmpTagNames['tiff:YCbCrPositioning'](' 2 ')).to.equal('co-sited');
    });

    it('should keep a value of tiff:YCbCrPositioning that the specification does not list', () => {
        expectUnchanged('tiff:YCbCrPositioning', ['3', ' 3 ', '0', '12', '1.0', 'Co-sited', 'Zentriert', '']);
    });

    for (const name of [
        'tiff:Compression',
        'tiff:PhotometricInterpretation',
        'tiff:PlanarConfiguration',
        'tiff:ResolutionUnit',
        'tiff:YCbCrPositioning',
        'exif:GPSAltitudeRef',
        'exif:GPSDifferential',
        'exif:ColorSpace',
        'exif:Contrast',
        'exif:CustomRendered',
        'exif:ExposureMode',
        'exif:ExposureProgram',
        'exif:FileSource',
        'exif:FocalPlaneResolutionUnit',
        'exif:GainControl',
        'exif:LightSource',
        'exif:MeteringMode',
        'exif:Saturation',
        'exif:SceneCaptureType',
        'exif:SceneType',
        'exif:SensingMethod',
        'exif:Sharpness',
        'exif:SubjectDistanceRange',
        'exif:WhiteBalance',
        'exif:SensitivityType',
        'exifEX:SensitivityType',
        'exifEX:CompositeImage',
        'exifEX:LightSource',
        'exifEX:NoiseReduction',
        'exifEX:DistortionCorrection',
        'exifEX:ChromaticAberrationCorrection',
        'exifEX:ShadingCorrection',
        'exifEX:GPSAltitudeRef'
    ]) {
        it(`should keep a value of ${name} that is not a whole number`, () => {
            expect(XmpTagNames[name]('Fluorescent')).to.equal('Fluorescent');
            expect(XmpTagNames[name]('2-chip sensor')).to.equal('2-chip sensor');
            expect(XmpTagNames[name]('1.5')).to.equal('1.5');
            expect(XmpTagNames[name]('')).to.equal('');
        });
    }

    it('should report correct description for exif:MeteringMode', () => {
        expect(XmpTagNames['exif:MeteringMode']('1')).to.equal('Average');
        expect(XmpTagNames['exif:MeteringMode']('2')).to.equal('CenterWeightedAverage');
        expect(XmpTagNames['exif:MeteringMode']('3')).to.equal('Spot');
        expect(XmpTagNames['exif:MeteringMode']('4')).to.equal('MultiSpot');
        expect(XmpTagNames['exif:MeteringMode']('5')).to.equal('Pattern');
        expect(XmpTagNames['exif:MeteringMode']('6')).to.equal('Partial');
        expect(XmpTagNames['exif:MeteringMode']('255')).to.equal('Other');
        expect(XmpTagNames['exif:MeteringMode']('4711')).to.equal('Unknown');
    });

    it('should describe only a whole number for exif:MeteringMode', () => {
        expect(XmpTagNames['exif:MeteringMode'](' 5 ')).to.equal('Pattern');
        expect(XmpTagNames['exif:MeteringMode']('5.0')).to.equal('5.0');
    });

    it('should report correct description for exif:Saturation', () => {
        expect(XmpTagNames['exif:Saturation']('0')).to.equal('Normal');
        expect(XmpTagNames['exif:Saturation']('1')).to.equal('Low saturation');
        expect(XmpTagNames['exif:Saturation']('2')).to.equal('High saturation');
        expect(XmpTagNames['exif:Saturation']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:SceneCaptureType', () => {
        expect(XmpTagNames['exif:SceneCaptureType']('0')).to.equal('Standard');
        expect(XmpTagNames['exif:SceneCaptureType']('1')).to.equal('Landscape');
        expect(XmpTagNames['exif:SceneCaptureType']('2')).to.equal('Portrait');
        expect(XmpTagNames['exif:SceneCaptureType']('3')).to.equal('Night scene');
        expect(XmpTagNames['exif:SceneCaptureType']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:SceneType', () => {
        expect(XmpTagNames['exif:SceneType']('1')).to.equal('A directly photographed image');
        expect(XmpTagNames['exif:SceneType']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:SensingMethod', () => {
        expect(XmpTagNames['exif:SensingMethod']('1')).to.equal('Undefined');
        expect(XmpTagNames['exif:SensingMethod']('2')).to.equal('One-chip color area sensor');
        expect(XmpTagNames['exif:SensingMethod']('3')).to.equal('Two-chip color area sensor');
        expect(XmpTagNames['exif:SensingMethod']('4')).to.equal('Three-chip color area sensor');
        expect(XmpTagNames['exif:SensingMethod']('5')).to.equal('Color sequential area sensor');
        expect(XmpTagNames['exif:SensingMethod']('7')).to.equal('Trilinear sensor');
        expect(XmpTagNames['exif:SensingMethod']('8')).to.equal('Color sequential linear sensor');
        expect(XmpTagNames['exif:SensingMethod']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:Sharpness', () => {
        expect(XmpTagNames['exif:Sharpness']('0')).to.equal('Normal');
        expect(XmpTagNames['exif:Sharpness']('1')).to.equal('Soft');
        expect(XmpTagNames['exif:Sharpness']('2')).to.equal('Hard');
        expect(XmpTagNames['exif:Sharpness']('4711')).to.equal('Unknown');
    });

    it('should describe a fraction with a zero denominator as its text', () => {
        for (const name of ['tiff:XResolution', 'tiff:YResolution', 'exif:ApertureValue', 'exif:ExposureTime', 'exif:FNumber', 'exif:FocalLength', 'exif:ShutterSpeedValue']) {
            expect(XmpTagNames[name]('0/0'), name).to.equal('0/0');
            expect(XmpTagNames[name]('5/0'), name).to.equal('5/0');
        }
    });

    it('should report correct description for exif:ShutterSpeedValue', () => {
        expect(XmpTagNames['exif:ShutterSpeedValue']('46435/9999')).to.equal('1/25');
        expect(XmpTagNames['exif:ShutterSpeedValue']('-2584963/1000000')).to.equal('6');
        expect(XmpTagNames['exif:ShutterSpeedValue']('0/1')).to.equal('1');
        expect(XmpTagNames['exif:ShutterSpeedValue']('2000/0')).to.equal('2000/0');
        expect(XmpTagNames['exif:ShutterSpeedValue']('321928/1000000')).to.equal('0.8');
        expect(XmpTagNames['exif:ShutterSpeedValue']('-584963/1000000')).to.equal('1.5');
    });

    it('should report correct description for exif:SubjectDistanceRange', () => {
        expect(XmpTagNames['exif:SubjectDistanceRange']('1')).to.equal('Macro');
        expect(XmpTagNames['exif:SubjectDistanceRange']('2')).to.equal('Close view');
        expect(XmpTagNames['exif:SubjectDistanceRange']('3')).to.equal('Distant view');
        expect(XmpTagNames['exif:SubjectDistanceRange']('0')).to.equal('Unknown');
        expect(XmpTagNames['exif:SubjectDistanceRange']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:WhiteBalance', () => {
        expect(XmpTagNames['exif:WhiteBalance']('0')).to.equal('Auto white balance');
        expect(XmpTagNames['exif:WhiteBalance']('1')).to.equal('Manual white balance');
        expect(XmpTagNames['exif:WhiteBalance']('4711')).to.equal('Unknown');
    });

    it('should report correct description for exif:ComponentsConfiguration', () => {
        expect(XmpTagNames['exif:ComponentsConfiguration']({}, '4, 5, 6, 0')).to.equal('RGB');
        expect(XmpTagNames['exif:ComponentsConfiguration']({}, '1, 2, 3, 0')).to.equal('YCbCr');
        expect(XmpTagNames['exif:ComponentsConfiguration']({}, 'YCbCr')).to.equal('YCbCr');
    });

    it('should report correct description for tiff:ResolutionUnit', () => {
        expect(XmpTagNames['tiff:ResolutionUnit']('1')).to.equal('No absolute unit');
        expect(XmpTagNames['tiff:ResolutionUnit']('2')).to.equal('inches');
        expect(XmpTagNames['tiff:ResolutionUnit']('3')).to.equal('centimeters');
        expect(XmpTagNames['tiff:ResolutionUnit']('4711')).to.equal('Unknown');
    });

    it('should report correct description for tiff:XResolution', () => {
        expect(XmpTagNames['tiff:XResolution']('300000/1000')).to.equal('300');
        expect(XmpTagNames['tiff:XResolution']('300/0')).to.equal('300/0');
    });

    it('should report correct description for tiff:YResolution', () => {
        expect(XmpTagNames['tiff:YResolution']('300000/1000')).to.equal('300');
        expect(XmpTagNames['tiff:YResolution']('300/0')).to.equal('300/0');
    });

    it('should report correct description for exif:GPSAltitudeRef', () => {
        expect(XmpTagNames['exif:GPSAltitudeRef']('0')).to.equal('Sea level');
        expect(XmpTagNames['exif:GPSAltitudeRef']('1')).to.equal('Sea level reference (negative value)');
        expect(XmpTagNames['exif:GPSAltitudeRef']('2')).to.equal('Positive sea level value (at or above sea level reference)');
        expect(XmpTagNames['exif:GPSAltitudeRef']('3')).to.equal('Negative sea level value (below sea level reference)');
    });

    it('should keep a value of exif:GPSAltitudeRef that the specification does not list', () => {
        expectUnchanged('exif:GPSAltitudeRef', ['4', '7', '01', '+0', 'Sea level', 'Normalnull', '']);
    });

    it('should report correct description for exif:GPSDifferential', () => {
        expect(XmpTagNames['exif:GPSDifferential']('0')).to.equal('Measurement without differential correction');
        expect(XmpTagNames['exif:GPSDifferential']('1')).to.equal('Differential correction applied');
    });

    it('should keep a value of exif:GPSDifferential that the specification does not list', () => {
        expectUnchanged('exif:GPSDifferential', ['2', '01', 'Differential correction applied', '']);
    });

    it('should report correct description for exif:GPSStatus', () => {
        expect(XmpTagNames['exif:GPSStatus']('A')).to.equal('Measurement in progress');
        expect(XmpTagNames['exif:GPSStatus']('V')).to.equal('Measurement interrupted');
    });

    it('should report correct description for exif:GPSMeasureMode', () => {
        expect(XmpTagNames['exif:GPSMeasureMode']('2')).to.equal('2-dimensional measurement');
        expect(XmpTagNames['exif:GPSMeasureMode']('3')).to.equal('3-dimensional measurement');
    });

    it('should report correct description for exif:GPSSpeedRef', () => {
        expect(XmpTagNames['exif:GPSSpeedRef']('K')).to.equal('Kilometers per hour');
        expect(XmpTagNames['exif:GPSSpeedRef']('M')).to.equal('Miles per hour');
        expect(XmpTagNames['exif:GPSSpeedRef']('N')).to.equal('Knots');
    });

    for (const name of ['exif:GPSTrackRef', 'exif:GPSImgDirectionRef', 'exif:GPSDestBearingRef']) {
        it(`should report correct description for ${name}`, () => {
            expect(XmpTagNames[name]('T')).to.equal('True direction');
            expect(XmpTagNames[name]('M')).to.equal('Magnetic direction');
        });
    }

    it('should report correct description for exif:GPSDestDistanceRef', () => {
        expect(XmpTagNames['exif:GPSDestDistanceRef']('K')).to.equal('Kilometers');
        expect(XmpTagNames['exif:GPSDestDistanceRef']('M')).to.equal('Miles');
        expect(XmpTagNames['exif:GPSDestDistanceRef']('N')).to.equal('Nautical miles');
    });

    it('should describe a one-letter code with surrounding whitespace', () => {
        expect(XmpTagNames['exif:GPSSpeedRef'](' K ')).to.equal('Kilometers per hour');
        expect(XmpTagNames['exif:GPSSpeedRef']('\nK\n')).to.equal('Kilometers per hour');
    });

    for (const [name, unlistedCodes] of [
        ['exif:GPSStatus', ['X', 'a', 'AV', 'Measurement in progress']],
        ['exif:GPSMeasureMode', ['4', '0', '23', '3D', '2-dimensional measurement']],
        ['exif:GPSSpeedRef', ['X', 'T', 'k', ' k ', 'KM', 'km/h']],
        ['exif:GPSTrackRef', ['X', 'K', 't', 'TM', 'True direction']],
        ['exif:GPSImgDirectionRef', ['X', 'K', 't', 'TM', 'True direction']],
        ['exif:GPSDestBearingRef', ['X', 'K', 't', 'TM', 'True direction']],
        ['exif:GPSDestDistanceRef', ['X', 'T', 'k', 'KM', 'Kilometers']],
        ['exifEX:SensitivityType', ['8', '12', '01', 'ISO Speed']],
        ['exifEX:CompositeImage', ['4', '12', '01', 'General Composite Image']],
        ['exifEX:NoiseReduction', ['4', '12', '01', 'Low strength noise reduction']],
        ['exifEX:DistortionCorrection', ['2', '10', '01', 'Applied']],
        ['exifEX:ChromaticAberrationCorrection', ['2', '10', '01', 'Applied']],
        ['exifEX:ShadingCorrection', ['2', '10', '01', 'Applied']],
        ['exifEX:GPSAltitudeRef', ['4', '12', '01', 'Sea level']]
    ]) {
        it(`should keep a value of ${name} that the specification does not list`, () => {
            expectUnchanged(name, unlistedCodes.concat(['', ' ']));
        });
    }

    for (const name of ['exif:SensitivityType', 'exifEX:SensitivityType']) {
        it(`should report correct description for ${name}`, () => {
            expect(XmpTagNames[name]('0')).to.equal('Unknown');
            expect(XmpTagNames[name]('1')).to.equal('Standard Output Sensitivity');
            expect(XmpTagNames[name]('2')).to.equal('Recommended Exposure Index');
            expect(XmpTagNames[name]('3')).to.equal('ISO Speed');
            expect(XmpTagNames[name]('4')).to.equal('Standard Output Sensitivity and Recommended Exposure Index');
            expect(XmpTagNames[name]('5')).to.equal('Standard Output Sensitivity and ISO Speed');
            expect(XmpTagNames[name]('6')).to.equal('Recommended Exposure Index and ISO Speed');
            expect(XmpTagNames[name]('7')).to.equal('Standard Output Sensitivity, Recommended Exposure Index and ISO Speed');
        });
    }

    it('should report correct description for exifEX:CompositeImage', () => {
        expect(XmpTagNames['exifEX:CompositeImage']('0')).to.equal('Unknown');
        expect(XmpTagNames['exifEX:CompositeImage']('1')).to.equal('Not a Composite Image');
        expect(XmpTagNames['exifEX:CompositeImage']('2')).to.equal('General Composite Image');
        expect(XmpTagNames['exifEX:CompositeImage']('3')).to.equal('Composite Image Captured While Shooting');
    });

    it('should describe exifEX:LightSource as exif:LightSource', () => {
        expect(XmpTagNames['exifEX:LightSource']('10')).to.equal('Cloudy weather');
        expect(XmpTagNames['exifEX:LightSource']('34')).to.equal('Warm white LED (L 2600 – 3250K)');
        expect(XmpTagNames['exifEX:LightSource']('255')).to.equal('Other light source');
        expect(XmpTagNames['exifEX:LightSource'](' 10 ')).to.equal('Cloudy weather');
        expect(XmpTagNames['exifEX:LightSource']('5')).to.equal('Unknown');
        for (const value of ['0', '5', '10', '100', '010', '+3', 'Fluorescent', '']) {
            expect(XmpTagNames['exifEX:LightSource'](value), value).to.equal(XmpTagNames['exif:LightSource'](value));
        }
    });

    it('should report correct description for exifEX:NoiseReduction', () => {
        expect(XmpTagNames['exifEX:NoiseReduction']('2')).to.equal('Normal strength noise reduction');
    });

    for (const name of ['exifEX:DistortionCorrection', 'exifEX:ChromaticAberrationCorrection', 'exifEX:ShadingCorrection']) {
        it(`should report correct description for ${name}`, () => {
            expect(XmpTagNames[name]('0')).to.equal('Not applied');
            expect(XmpTagNames[name]('1')).to.equal('Applied');
        });
    }

    it('should report correct description for exifEX:GPSAltitudeRef', () => {
        expect(XmpTagNames['exifEX:GPSAltitudeRef']('0')).to.equal('Positive ellipsoidal height (at or above ellipsoidal surface)');
        expect(XmpTagNames['exifEX:GPSAltitudeRef']('1')).to.equal('Negative ellipsoidal height (below ellipsoidal surface)');
        expect(XmpTagNames['exifEX:GPSAltitudeRef']('2')).to.equal('Positive sea level value (at or above sea level reference)');
        expect(XmpTagNames['exifEX:GPSAltitudeRef']('3')).to.equal('Negative sea level value (below sea level reference)');
        expect(XmpTagNames['exifEX:GPSAltitudeRef'](' 0 ')).to.equal('Positive ellipsoidal height (at or above ellipsoidal surface)');
    });

    for (const name of ['exifEX:InteroperabilityIndex', 'exif:InteroperabilityIndex']) {
        it(`should report correct description for ${name}`, () => {
            expect(XmpTagNames[name]('R98')).to.equal('Exif R98 file or DCF basic file');
            expect(XmpTagNames[name]('THM')).to.equal('DCF thumbnail file');
            expect(XmpTagNames[name]('R03')).to.equal('DCF option file');
            expect(XmpTagNames[name](' R98 ')).to.equal('Exif R98 file or DCF basic file');
            expect(XmpTagNames[name]('\nR98\n')).to.equal('Exif R98 file or DCF basic file');
        });

        it(`should keep a value of ${name} that the specification does not list`, () => {
            expectUnchanged(name, ['N', 'r98', 'R9', 'R98X', 'R98 THM', 'constructor', 'toString', '__proto__', 'Exif R98 file or DCF basic file', '', ' ']);
        });
    }

    it('should keep a value of exif:SensitivityType that the specification does not list', () => {
        expectUnchanged('exif:SensitivityType', ['8', '12', 'ISO Speed', '']);
    });

    it('should describe a zero numerator of exif:DigitalZoomRatio', () => {
        expect(XmpTagNames['exif:DigitalZoomRatio']('0/100')).to.equal('Digital zoom was not used');
        expect(XmpTagNames['exif:DigitalZoomRatio']('0/1')).to.equal('Digital zoom was not used');
        expect(XmpTagNames['exif:DigitalZoomRatio']('0/0')).to.equal('Digital zoom was not used');
    });

    it('should keep any other value of exif:DigitalZoomRatio', () => {
        expectUnchanged('exif:DigitalZoomRatio', ['1/1', '3648/3648', '100/0', '10/100', '01/100', ' 1', '1,00000', '0', '0/', '0/100 x', '']);
    });

    for (const [name, exifValues, tag] of [
        ['tiff:YCbCrPositioning', [1, 2], TagNames0thIfd[0x0213]],
        ['exif:GPSAltitudeRef', [0, 1, 2, 3], TagNamesGpsIfd[0x0005]],
        ['exif:GPSDifferential', [0, 1], TagNamesGpsIfd[0x001e]],
        ['exif:GPSStatus', [['A'], ['V']], TagNamesGpsIfd[0x0009]],
        ['exif:GPSMeasureMode', [['2'], ['3']], TagNamesGpsIfd[0x000a]],
        ['exif:GPSSpeedRef', [['K'], ['M'], ['N']], TagNamesGpsIfd[0x000c]],
        ['exif:GPSTrackRef', [['T'], ['M']], TagNamesGpsIfd[0x000e]],
        ['exif:GPSImgDirectionRef', [['T'], ['M']], TagNamesGpsIfd[0x0010]],
        ['exif:GPSDestBearingRef', [['T'], ['M']], TagNamesGpsIfd[0x0017]],
        ['exif:GPSDestDistanceRef', [['K'], ['M'], ['N']], TagNamesGpsIfd[0x0019]],
        ['exif:SensitivityType', [0, 1, 2, 3, 4, 5, 6, 7], TagNamesExifIfd[0x8830]],
        ['exifEX:SensitivityType', [0, 1, 2, 3, 4, 5, 6, 7], TagNamesExifIfd[0x8830]],
        ['exifEX:CompositeImage', [0, 1, 2, 3], TagNamesExifIfd[0xa460]],
        ['exifEX:LightSource', [0, 1, 2, 3, 4, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 255], TagNamesExifIfd[0x9208]],
        ['exifEX:NoiseReduction', [0, 1, 2, 3], TagNamesExifIfd[0xa412]],
        ['exifEX:DistortionCorrection', [0, 1], TagNamesExifIfd[0xa40f]],
        ['exifEX:ChromaticAberrationCorrection', [0, 1], TagNamesExifIfd[0xa410]],
        ['exifEX:ShadingCorrection', [0, 1], TagNamesExifIfd[0xa411]],
        ['exifEX:InteroperabilityIndex', [['R98'], ['THM'], ['R03']], TagNamesInteroperabilityIfd[0x0001]],
        ['exif:InteroperabilityIndex', [['R98'], ['THM'], ['R03']], TagNamesInteroperabilityIfd[0x0001]]
    ]) {
        it(`should describe ${name} as the Exif tag of the same name`, () => {
            expect(tag.name).to.equal(name.split(':')[1]);
            for (const exifValue of exifValues) {
                expect(XmpTagNames[name](String(exifValue)), exifValue).to.equal(tag.description(exifValue));
            }
        });
    }
});

function expectUnchanged(name, values) {
    for (const value of values) {
        expect(XmpTagNames[name](value), value).to.equal(value);
    }
}
