/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import ByteOrder from './byte-order.js';
import Types, {getShortAt} from './types.js';
import {findTableDescription, getTableDescription} from './tag-names-utils.js';

// The description is several times the size of the pattern, so a pattern far
// larger than that of any sensor is left as raw data.
const MAX_CFA_PATTERN_COLORS = 256;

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

export function getBrightnessValueDescription(value) {
    // The Exif specification reserves the numerator 0xffffffff, which is -1 in a signed rational.
    if (value[0] === 0xffffffff || value[0] === -1) {
        return 'Unknown';
    }
    return undefined;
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

export function getLearningOptOutInDescription(value, byteOrder, tagType) {
    // The items of a wider type are not the bytes in the file, also when each is
    // small enough to look like one.
    if (Types.typeSizes[tagType] !== 1 || !Array.isArray(value) || value.length < 2 || !value.every(isByte)) {
        return 'Invalid';
    }

    // DC-008-2026 Figure 16 gives these numbers the type SHORT, so they have
    // the byte order of the TIFF header.
    const dataView = new DataView(new Uint8Array(value).buffer);
    const setCount = getShortAt(dataView, 0, byteOrder);
    if (setCount === 0 || value.length < 2 + 4 * setCount) {
        return 'Invalid';
    }

    const usageTexts = {
        0: 'All / Individual usage is not specified',
        1: 'Non-Generative AI/ML Training',
        2: 'Generative AI/ML Training',
        3: 'Data Mining',
        4: 'Input to Foundation Model (Trained AI/ML Model) (Purpose of inferring a result)'
    };
    const intentionTexts = {
        0: 'Opt-out',
        1: 'Opt-in',
        2: 'Unspecified'
    };
    const seenUsages = {};
    const descriptions = [];
    for (let i = 0; i < setCount; i++) {
        const usage = getShortAt(dataView, 2 + 4 * i, byteOrder);
        const intention = getShortAt(dataView, 4 + 4 * i, byteOrder);
        if ((i === 0 && usage !== 0) || seenUsages[usage]) {
            return 'Invalid';
        }
        seenUsages[usage] = true;
        descriptions.push(`${getTableDescription(usageTexts, usage)}: ${getTableDescription(intentionTexts, intention)}`);
    }
    return descriptions.join('; ');
}

function isByte(item) {
    return (item & 0xff) === item;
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

export function getCFAPatternDescription(value, byteOrder, tagType) {
    const pattern = getCFAPattern(value, byteOrder, tagType);
    if (!pattern) {
        return '[Raw CFA pattern table data]';
    }

    const colors = {
        0: 'Red',
        1: 'Green',
        2: 'Blue',
        3: 'Cyan',
        4: 'Magenta',
        5: 'Yellow',
        6: 'White'
    };
    const descriptions = [];
    for (let i = 0; i < pattern.values.length; i += pattern.columns) {
        const row = pattern.values.slice(i, i + pattern.columns);
        descriptions.push(row.map((color) => getTableDescription(colors, color)).join(', '));
    }
    return descriptions.join('; ');
}

function getCFAPattern(value, byteOrder, tagType) {
    // The items of a wider type are not the bytes in the file, also when each is
    // small enough to look like one.
    if (Types.typeSizes[tagType] !== 1 || !Array.isArray(value) || value.length < 4) {
        return undefined;
    }

    // DC-008 gives the two repeat units the type SHORT, so they have the byte
    // order of the TIFF header. Software that saves a file in the other byte
    // order can leave them as they were, since the type of the tag is UNDEFINED.
    const dataView = new DataView(new Uint8Array(value.slice(0, 4)).buffer);
    const otherByteOrder = byteOrder === ByteOrder.LITTLE_ENDIAN ? ByteOrder.BIG_ENDIAN : ByteOrder.LITTLE_ENDIAN;
    const size = getCFAPatternSize(value, dataView, byteOrder) || getCFAPatternSize(value, dataView, otherByteOrder);
    if (!size || size.colorCount > MAX_CFA_PATTERN_COLORS) {
        return undefined;
    }

    const bytes = value.slice(0, 4 + size.colorCount);
    if (!bytes.every(isByte)) {
        return undefined;
    }
    return {columns: size.columns, values: bytes.slice(4)};
}

function getCFAPatternSize(value, dataView, byteOrder) {
    const columns = getShortAt(dataView, 0, byteOrder);
    const rows = getShortAt(dataView, 2, byteOrder);
    const colorCount = columns * rows;
    if (colorCount === 0 || value.length < 4 + colorCount) {
        return undefined;
    }
    return {columns, colorCount};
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

export function getDevelopmentTypeDescription(value) {
    // Bitwise operators convert their operand, so [257] and '257' are rejected here.
    if ((value & 0xffff) !== value) {
        return 'Unknown';
    }

    const characteristic = findTableDescription({
        1: 'For the sameness with the image at the time of capture',
        2: 'Not for the sameness with the image at the time of capture, but without extreme difference',
        4: 'To make the extreme difference to the image at the time of capture'
    }, value >> 8);
    const difference = findTableDescription({
        1: 'Not Different',
        2: 'Different',
        4: 'unknown'
    }, value & 0xff);
    if (characteristic === undefined && difference === undefined) {
        return 'Unknown';
    }
    return `Development characteristic: ${characteristic || 'Unknown'}; Difference from factory default development: ${difference || 'Unknown'}`;
}

export function getCorrectionDescription(value) {
    return getTableDescription({
        0: 'Not applied',
        1: 'Applied'
    }, value);
}

export function getNoiseReductionDescription(value) {
    return getTableDescription({
        0: 'Not Applied',
        1: 'Low strength noise reduction',
        2: 'Normal strength noise reduction',
        3: 'High strength noise reduction'
    }, value);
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
