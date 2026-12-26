/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {getTableDescription} from './tag-names-utils.js';

export function getOECFDescription() {
    return '[Raw OECF table data]';
}

export function getSensitivityTypeDescription(value) {
    return getTableDescription({
        1: 'Standard Output Sensitivity',
        2: 'Recommended Exposure Index',
        3: 'ISO Speed',
        4: 'Standard Output Sensitivity and Recommended Exposure Index',
        5: 'Standard Output Sensitivity and ISO Speed',
        6: 'Recommended Exposure Index and ISO Speed',
        7: 'Standard Output Sensitivity, Recommended Exposure Index and ISO Speed'
    }, value);
}

export function getMaxApertureValueDescription(value) {
    return Math.pow(Math.sqrt(2), value[0] / value[1]).toFixed(2);
}

export function getSubjectDistanceDescription(value) {
    // The Exif specification reserves these two numerators.
    if (value[0] === 0) {
        return 'Unknown';
    }
    if (value[0] === 0xffffffff) {
        return 'Infinity';
    }
    return (value[0] / value[1]) + ' m';
}

export function getFlashDescription(value) {
    const returnLight = value & 0x06;
    // Bitwise operators convert their operand, so [9] and '9' are rejected here.
    if ((value & 0x7f) !== value || returnLight === 0x02) {
        return 'Unknown';
    }
    if (value === 0x05) {
        return 'Strobe return light not detected';
    }
    if (value === 0x07) {
        return 'Strobe return light detected';
    }
    if (value === 0x20) {
        return 'No flash function';
    }

    const fired = value & 0x01;
    const mode = value & 0x18;
    const modeText = {
        0x08: fired ? 'compulsory flash mode' : 'compulsory flash firing mode',
        0x10: 'compulsory flash suppression mode',
        0x18: 'auto mode'
    }[mode];
    const returnLightText = {0x04: 'return light not detected', 0x06: 'return light detected'}[returnLight];
    const redEyeText = value & 0x40 && 'red-eye reduction mode';

    return [fired ? 'Flash fired' : 'Flash did not fire', modeText, value & 0x20 && 'no flash function']
        .concat(mode === 0x18 ? [returnLightText, redEyeText] : [redEyeText, returnLightText])
        .filter(Boolean)
        .join(', ');
}

export function getSecurityClassificationDescription(value) {
    return getTableDescription({
        'C': 'Confidential',
        'R': 'Restricted',
        'S': 'Secret',
        'T': 'Top Secret',
        'U': 'Unclassified'
    }, value);
}

export function getSubjectAreaDescription(value) {
    if (value.length === 2) {
        return `Location; X: ${value[0]}, Y: ${value[1]}`;
    } else if (value.length === 3) {
        return `Circle; X: ${value[0]}, Y: ${value[1]}, diameter: ${value[2]}`;
    } else if (value.length === 4) {
        return `Rectangle; X: ${value[0]}, Y: ${value[1]}, width: ${value[2]}, height: ${value[3]}`;
    }
    return 'Unknown';
}

export function getMakerNoteDescription() {
    return '[Raw maker note data]';
}

export function getAmbientTemperatureDescription(value) {
    return getAmbientValueDescription(value, ' °C');
}

export function getHumidityDescription(value) {
    return getAmbientValueDescription(value, ' %');
}

export function getPressureDescription(value) {
    return getAmbientValueDescription(value, ' hPa');
}

export function getWaterDepthDescription(value) {
    return getAmbientValueDescription(value, ' m');
}

export function getAccelerationDescription(value) {
    return getAmbientValueDescription(value, ' mGal');
}

export function getCameraElevationAngleDescription(value) {
    return getAmbientValueDescription(value, ' °');
}

function getAmbientValueDescription(value, unit) {
    // The Exif specification reserves the denominator 0xffffffff, which is -1 in a signed rational.
    if (value[1] === 0xffffffff || value[1] === -1) {
        return 'Unknown';
    }
    return (value[0] / value[1]) + unit;
}

export function getSpatialFrequencyResponseDescription() {
    return '[Raw SFR table data]';
}

export function getSubjectLocationDescription([x, y]) {
    return `X: ${x}, Y: ${y}`;
}

export function getSensingMethodDescription(value) {
    if (value === 1) {
        return 'Undefined';
    } else if (value === 2) {
        return 'One-chip color area sensor';
    } else if (value === 3) {
        return 'Two-chip color area sensor';
    } else if (value === 4) {
        return 'Three-chip color area sensor';
    } else if (value === 5) {
        return 'Color sequential area sensor';
    } else if (value === 7) {
        return 'Trilinear sensor';
    } else if (value === 8) {
        return 'Color sequential linear sensor';
    }
    return 'Unknown';
}

export function getFileSourceDescription(value) {
    if (value === 0) {
        return 'Others';
    } else if (value === 1) {
        return 'Scanner of transparent type';
    } else if (value === 2) {
        return 'Scanner of reflex type';
    } else if (value === 3) {
        return 'DSC';
    }
    return 'Unknown';
}

export function getSceneTypeDescription(value) {
    if (value === 1) {
        return 'A directly photographed image';
    }
    return 'Unknown';
}

export function getCFAPatternDescription() {
    return '[Raw CFA pattern table data]';
}

export function getDigitalZoomRatioDescription(value) {
    if (value[0] === 0) {
        return 'Digital zoom was not used';
    }
    return '' + (value[0] / value[1]);
}

export function getGainControlDescription(value) {
    if (value === 0) {
        return 'None';
    } else if (value === 1) {
        return 'Low gain up';
    } else if (value === 2) {
        return 'High gain up';
    } else if (value === 3) {
        return 'Low gain down';
    } else if (value === 4) {
        return 'High gain down';
    }
    return 'Unknown';
}

export function getDeviceSettingDescriptionDescription() {
    return '[Raw device settings table data]';
}

export function getSubjectDistanceRangeDescription(value) {
    if (value === 1) {
        return 'Macro';
    } else if (value === 2) {
        return 'Close view';
    } else if (value === 3) {
        return 'Distant view';
    }
    return 'Unknown';
}

export function getLensSpecificationDescription(value) {
    const focalLengthFrom = getRoundedRational(value[0]);
    const focalLengthTo = getRoundedRational(value[1]);
    const isOneFocalLength = isOneNumber(focalLengthFrom, focalLengthTo);
    return `${getLensRange(focalLengthFrom, focalLengthTo)} mm f/${getLensApertures(value[2], value[3], isOneFocalLength)}`;
}

export function getCompositeImageDescription(value) {
    return getTableDescription({
        1: 'Not a Composite Image',
        2: 'General Composite Image',
        3: 'Composite Image Captured While Shooting',
    }, value);
}

function isOneNumber(from, to) {
    return to === 0 || to === from;
}

function getLensRange(from, to) {
    return isOneNumber(from, to) ? `${from}` : `${from}-${to}`;
}

function getLensApertures(wide, long, isOneFocalLength) {
    const apertureWide = getLensAperture(wide);
    const apertureLong = getLensAperture(long);
    // Both F numbers are for the same focal length, so a known one is enough.
    if (isOneFocalLength && (apertureWide === '?' || apertureLong === '?')) {
        return `${apertureWide === '?' ? apertureLong : apertureWide}`;
    }
    return getLensRange(apertureWide, apertureLong);
}

function getLensAperture(rational) {
    return isKnownRational(rational) ? getRoundedRational(rational) : '?';
}

function getRoundedRational(rational) {
    return parseFloat((rational[0] / rational[1]).toFixed(5));
}

function isKnownRational(rational) {
    return rational[1] !== 0;
}
