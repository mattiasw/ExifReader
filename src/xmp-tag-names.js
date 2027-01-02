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
    getCompressionDescription,
    getPhotometricInterpretationDescription,
    getPlanarConfigurationDescription,
    getYCbCrSubSamplingDescription
} from './tag-names-0th-ifd-descriptions.js';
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
    'tiff:Compression': (value) => integer(getCompressionDescription, value) || value,
    'tiff:PhotometricInterpretation': (value) => integer(getPhotometricInterpretationDescription, value) || value,
    'tiff:PlanarConfiguration': (value) => integer(getPlanarConfigurationDescription, value) || value,
    'tiff:YCbCrSubSampling'(value, description = value) {
        if (/^\d+, \d+$/.test(description)) {
            return getYCbCrSubSamplingDescription(description.split(', ')) || description;
        }
        return description;
    },
    'tiff:ResolutionUnit': (value) => integer(getResolutionUnitDescription, value),
    'tiff:XResolution': (value) => fraction(getXResolutionDescription, value),
    'tiff:YResolution': (value) => fraction(getYResolutionDescription, value),
    'exif:ApertureValue': (value) => fraction(getApertureValueDescription, value),
    'exif:GPSLatitude': calculateGPSValue,
    'exif:GPSLongitude': calculateGPSValue,
    'exif:GPSDestLatitude': calculateGPSValue,
    'exif:GPSDestLongitude': calculateGPSValue,
    'exif:FNumber': (value) => fraction(getFNumberDescription, value),
    'exif:FocalLength': (value) => fraction(getFocalLengthDescription, value),
    'exif:FocalPlaneResolutionUnit': (value) => integer(getFocalPlaneResolutionUnitDescription, value),
    'exif:ColorSpace'(value) {
        if (/^\s*0x[\da-f]+\s*$/i.test(value)) {
            return getColorSpaceDescription(parseInt(value, 16));
        }
        return integer(getColorSpaceDescription, value);
    },
    'exif:ComponentsConfiguration'(value, description = value) {
        if (/^\d, \d, \d, \d$/.test(description)) {
            const numbers = description.split(', ').map((number) => parseInt(number, 10));
            return getComponentsConfigurationDescription(numbers);
        }
        return description;
    },
    'exif:Contrast': (value) => integer(getContrastDescription, value),
    'exif:CustomRendered': (value) => integer(getCustomRenderedDescription, value),
    'exif:ExposureMode': (value) => integer(getExposureModeDescription, value),
    'exif:ExposureProgram': (value) => integer(getExposureProgramDescription, value),
    'exif:ExposureTime'(value) {
        if (isFraction(value)) {
            return getExposureTimeDescription(value.split('/').map((number) => parseInt(number, 10))) || value;
        }
        return value;
    },
    'exif:FileSource': (value) => integer(getFileSourceDescription, value),
    'exif:GainControl': (value) => integer(getGainControlDescription, value),
    'exif:LightSource': (value) => integer(getLightSourceDescription, value),
    'exif:MeteringMode': (value) => integer(getMeteringModeDescription, value),
    'exif:Saturation': (value) => integer(getSaturationDescription, value),
    'exif:SceneCaptureType': (value) => integer(getSceneCaptureTypeDescription, value),
    'exif:SceneType': (value) => integer(getSceneTypeDescription, value),
    'exif:SensingMethod': (value) => integer(getSensingMethodDescription, value),
    'exif:Sharpness': (value) => integer(getSharpnessDescription, value),
    'exif:ShutterSpeedValue': (value) => fraction(getShutterSpeedValueDescription, value),
    'exif:SubjectDistanceRange': (value) => integer(getSubjectDistanceRangeDescription, value),
    'exif:WhiteBalance': (value) => integer(getWhiteBalanceDescription, value)
};

function fraction(func, value) {
    if (isFraction(value)) {
        return func(value.split('/').map(Number)) || value;
    }
    return value;
}

function integer(func, value) {
    if (/^\s*[+-]?\d+\s*$/.test(value)) {
        return func(parseInt(value, 10));
    }
    return value;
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
