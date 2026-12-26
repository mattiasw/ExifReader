/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {
    getApertureValueDescription,
    getColorSpaceDescription,
    getComponentsConfigurationDescription,
    getContrastDescription,
    getCustomRenderedDescription,
    getExposureModeDescription,
    getExposureProgramDescription,
    getExposureTimeDescription,
    getFNumberDescription,
    getFocalLengthDescription,
    getFocalPlaneResolutionUnitDescription,
    getLightSourceDescription,
    getMeteringModeDescription,
    getResolutionUnitDescription,
    getSaturationDescription,
    getSceneCaptureTypeDescription,
    getSharpnessDescription,
    getShutterSpeedValueDescription,
    getWhiteBalanceDescription,
    getXResolutionDescription,
    getYResolutionDescription
} from './tag-names-common.js';
import {
    getFileSourceDescription,
    getGainControlDescription,
    getSceneTypeDescription,
    getSensingMethodDescription,
    getSubjectDistanceRangeDescription
} from './tag-names-exif-ifd-descriptions.js';

export default {
    'tiff:Orientation'(value) {
        if (value === '1') {
            return 'Horizontal (normal)';
        }
        if (value === '2') {
            return 'Mirror horizontal';
        }
        if (value === '3') {
            return 'Rotate 180';
        }
        if (value === '4') {
            return 'Mirror vertical';
        }
        if (value === '5') {
            return 'Mirror horizontal and rotate 270 CW';
        }
        if (value === '6') {
            return 'Rotate 90 CW';
        }
        if (value === '7') {
            return 'Mirror horizontal and rotate 90 CW';
        }
        if (value === '8') {
            return 'Rotate 270 CW';
        }
        return value;
    },
    'tiff:ResolutionUnit': (value) => getResolutionUnitDescription(parseInt(value, 10)),
    'tiff:XResolution': (value) => fraction(getXResolutionDescription, value),
    'tiff:YResolution': (value) => fraction(getYResolutionDescription, value),
    'exif:ApertureValue': (value) => fraction(getApertureValueDescription, value),
    'exif:GPSLatitude': calculateGPSValue,
    'exif:GPSLongitude': calculateGPSValue,
    'exif:GPSDestLatitude': calculateGPSValue,
    'exif:GPSDestLongitude': calculateGPSValue,
    'exif:FNumber': (value) => fraction(getFNumberDescription, value),
    'exif:FocalLength': (value) => fraction(getFocalLengthDescription, value),
    'exif:FocalPlaneResolutionUnit': (value) => getFocalPlaneResolutionUnitDescription(parseInt(value, 10)),
    'exif:ColorSpace': (value) => getColorSpaceDescription(parseNumber(value)),
    'exif:ComponentsConfiguration'(value, description) {
        if (/^\d, \d, \d, \d$/.test(description)) {
            const numbers = description.split(', ').map((number) => parseInt(number, 10));
            return getComponentsConfigurationDescription(numbers);
        }
        return description;
    },
    'exif:Contrast': (value) => getContrastDescription(parseInt(value, 10)),
    'exif:CustomRendered': (value) => getCustomRenderedDescription(parseInt(value, 10)),
    'exif:ExposureMode': (value) => getExposureModeDescription(parseInt(value, 10)),
    'exif:ExposureProgram': (value) => getExposureProgramDescription(parseInt(value, 10)),
    'exif:ExposureTime'(value) {
        if (isFraction(value)) {
            return getExposureTimeDescription(value.split('/').map((number) => parseInt(number, 10)));
        }
        return value;
    },
    'exif:FileSource': (value) => integer(getFileSourceDescription, value),
    'exif:GainControl': (value) => integer(getGainControlDescription, value),
    'exif:LightSource': (value) => integer(getLightSourceDescription, value),
    'exif:MeteringMode': (value) => getMeteringModeDescription(parseInt(value, 10)),
    'exif:Saturation': (value) => getSaturationDescription(parseInt(value, 10)),
    'exif:SceneCaptureType': (value) => getSceneCaptureTypeDescription(parseInt(value, 10)),
    'exif:SceneType': (value) => integer(getSceneTypeDescription, value),
    'exif:SensingMethod': (value) => integer(getSensingMethodDescription, value),
    'exif:Sharpness': (value) => getSharpnessDescription(parseInt(value, 10)),
    'exif:ShutterSpeedValue': (value) => fraction(getShutterSpeedValueDescription, value),
    'exif:SubjectDistanceRange': (value) => integer(getSubjectDistanceRangeDescription, value),
    'exif:WhiteBalance': (value) => getWhiteBalanceDescription(parseInt(value, 10))
};

function fraction(func, value) {
    if (isFraction(value)) {
        return func(value.split('/'));
    }
    return value;
}

function integer(func, value) {
    if (/^\s*[+-]?\d+\s*$/.test(value)) {
        return func(parseInt(value, 10));
    }
    return value;
}

function parseNumber(value) {
    if (value.substring(0, 2) === '0x') {
        return parseInt(value.substring(2), 16);
    }
    return parseInt(value, 10);
}

function isFraction(value) {
    return /^-?\d+\/-?\d+$/.test(value);
}

function calculateGPSValue(value) {
    // XMP GPSCoordinate: DDD,MM,SSk or DDD,MM.mmk, with k one of N, S, E or W.
    const match = /^(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?))?([NSEW])$/i.exec(value.trim());
    if (match) {
        const degrees = parseFloat(match[1]);
        const minutes = parseFloat(match[2]);
        const seconds = match[3] === undefined ? 0 : parseFloat(match[3]);
        const decimal = degrees + minutes / 60 + seconds / 3600;
        if (Number.isFinite(decimal)) {
            return '' + decimal + match[4].toUpperCase();
        }
    }
    return value;
}
