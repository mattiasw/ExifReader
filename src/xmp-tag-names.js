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
    getYCbCrPositioningDescription,
    getYCbCrSubSamplingDescription
} from './tag-names-0th-ifd-descriptions.js';
import {
    getCompositeImageDescription,
    getCorrectionDescription,
    getDigitalZoomRatioDescription,
    getFileSourceDescription,
    getGainControlDescription,
    getNoiseReductionDescription,
    getSceneTypeDescription,
    getSensingMethodDescription,
    getSensitivityTypeDescription,
    getSubjectDistanceRangeDescription
} from './tag-names-exif-ifd-descriptions.js';
import {
    getGPSAltitudeRefDescription,
    getGPSDestBearingRefDescription,
    getGPSDestDistanceRefDescription,
    getGPSDifferentialDescription,
    getGPSImgDirectionRefDescription,
    getGPSMeasureModeDescription,
    getGPSSpeedRefDescription,
    getGPSStatusDescription,
    getGPSTrackRefDescription
} from './tag-names-gps-ifd-descriptions.js';
import {getInteroperabilityIndexDescription} from './tag-names-interoperability-ifd-descriptions.js';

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
    'tiff:YCbCrPositioning': (value) => listed('12', Number, getYCbCrPositioningDescription, value),
    'tiff:ResolutionUnit': (value) => integer(getResolutionUnitDescription, value),
    'tiff:XResolution': (value) => fraction(getXResolutionDescription, value),
    'tiff:YResolution': (value) => fraction(getYResolutionDescription, value),
    'exif:ApertureValue': (value) => fraction(getApertureValueDescription, value),
    'exif:GPSLatitude': calculateGPSValue,
    'exif:GPSLongitude': calculateGPSValue,
    'exif:GPSDestLatitude': calculateGPSValue,
    'exif:GPSDestLongitude': calculateGPSValue,
    'exif:GPSAltitudeRef': (value) => listed('0123', Number, getGPSAltitudeRefDescription, value),
    'exif:GPSStatus': (value) => listed('AV', toCharacters, getGPSStatusDescription, value),
    'exif:GPSMeasureMode': (value) => listed('23', toCharacters, getGPSMeasureModeDescription, value),
    'exif:GPSSpeedRef': (value) => listed('KMN', toCharacters, getGPSSpeedRefDescription, value),
    'exif:GPSTrackRef': (value) => listed('TM', toCharacters, getGPSTrackRefDescription, value),
    'exif:GPSImgDirectionRef': (value) => listed('TM', toCharacters, getGPSImgDirectionRefDescription, value),
    'exif:GPSDestBearingRef': (value) => listed('TM', toCharacters, getGPSDestBearingRefDescription, value),
    'exif:GPSDestDistanceRef': (value) => listed('KMN', toCharacters, getGPSDestDistanceRefDescription, value),
    'exif:GPSDifferential': (value) => listed('01', Number, getGPSDifferentialDescription, value),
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
    'exif:DigitalZoomRatio': (value) => (hasZeroNumerator(value) ? getDigitalZoomRatioDescription([0]) : value),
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
    'exif:WhiteBalance': (value) => integer(getWhiteBalanceDescription, value),
    'exif:SensitivityType': (value) => listed('01234567', Number, getSensitivityTypeDescription, value),
    'exifEX:SensitivityType': (value) => listed('01234567', Number, getSensitivityTypeDescription, value),
    'exifEX:CompositeImage': (value) => listed('0123', Number, getCompositeImageDescription, value),
    'exifEX:LightSource': (value) => integer(getLightSourceDescription, value),
    'exifEX:NoiseReduction': (value) => listed('0123', Number, getNoiseReductionDescription, value),
    'exifEX:DistortionCorrection': (value) => listed('01', Number, getCorrectionDescription, value),
    'exifEX:ChromaticAberrationCorrection': (value) => listed('01', Number, getCorrectionDescription, value),
    'exifEX:ShadingCorrection': (value) => listed('01', Number, getCorrectionDescription, value),
    'exifEX:GPSAltitudeRef': (value) => listed('0123', Number, getEllipsoidGPSAltitudeRefDescription, value),
    'exifEX:InteroperabilityIndex': describeInteroperabilityIndex,
    'exif:InteroperabilityIndex': describeInteroperabilityIndex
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

// Describes only a one-character code the specification lists, so that any other text is kept.
function listed(codes, toExifValue, func, value) {
    const code = value.trim();
    if (code.length === 1 && codes.indexOf(code) !== -1) {
        return func(toExifValue(code));
    }
    return value;
}

function toCharacters(code) {
    return [code];
}

// Exif 3.0 made 0 and 1 heights above and below the ellipsoid. The Exif tag keeps its earlier texts for them.
function getEllipsoidGPSAltitudeRefDescription(value) {
    if (value === 0) {
        return 'Positive ellipsoidal height (at or above ellipsoidal surface)';
    }
    if (value === 1) {
        return 'Negative ellipsoidal height (below ellipsoidal surface)';
    }
    return getGPSAltitudeRefDescription(value);
}

function describeInteroperabilityIndex(value) {
    return getInteroperabilityIndexDescription(value.trim()) || value;
}

function hasZeroNumerator(value) {
    return isFraction(value) && Number(value.split('/')[0]) === 0;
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
