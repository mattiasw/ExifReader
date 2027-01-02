/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {describeQuotient, getPrintableStringsText, getQuotientText} from './tag-names-utils.js';

export function getGPSVersionIDDescription(value) {
    const text = getPrintableStringsText(value);
    if (text) {
        return text;
    }
    if (value[0] === 2 && value[1] === 2 && value[2] === 0 && value[3] === 0) {
        return 'Version 2.2';
    }
    if (value[0] === 2 && value[1] === 3 && value[2] === 0 && value[3] === 0) {
        return 'Version 2.3';
    }
    if (value[0] === 2 && value[1] === 4 && value[2] === 0 && value[3] === 0) {
        return 'Version 2.4';
    }
    return 'Unknown';
}

export function getGPSLatitudeRefDescription(value) {
    const ref = value.join('');
    if (ref === 'N') {
        return 'North latitude';
    } else if (ref === 'S') {
        return 'South latitude';
    }
    return 'Unknown';
}

export function getGPSLongitudeRefDescription(value) {
    const ref = value.join('');
    if (ref === 'E') {
        return 'East longitude';
    } else if (ref === 'W') {
        return 'West longitude';
    }
    return 'Unknown';
}

export function getGPSAltitudeRefDescription(value) {
    if (value === 0) {
        return 'Sea level';
    } else if (value === 1) {
        return 'Sea level reference (negative value)';
    } else if (value === 2) {
        return 'Positive sea level value (at or above sea level reference)';
    } else if (value === 3) {
        return 'Negative sea level value (below sea level reference)';
    }
    return 'Unknown';
}

export function getGPSAltitudeDescription(value) {
    return describeQuotient(value, (quotient) => quotient + ' m');
}

export function getGPSTimeStampDescription(values) {
    return values.map((value) => {
        const text = getQuotientText(value);
        if (/^\d(\.|$)/.test(text)) {
            return `0${text}`;
        }
        return text;
    }).join(':');
}

export function getGPSStatusDescription(value) {
    const status = value.join('');
    if (status === 'A') {
        return 'Measurement in progress';
    } else if (status === 'V') {
        return 'Measurement interrupted';
    }
    return 'Unknown';
}

export function getGPSMeasureModeDescription(value) {
    const mode = value.join('');
    if (mode === '2') {
        return '2-dimensional measurement';
    } else if (mode === '3') {
        return '3-dimensional measurement';
    }
    return 'Unknown';
}

export function getGPSSpeedRefDescription(value) {
    const ref = value.join('');
    if (ref === 'K') {
        return 'Kilometers per hour';
    } else if (ref === 'M') {
        return 'Miles per hour';
    } else if (ref === 'N') {
        return 'Knots';
    }
    return 'Unknown';
}

export function getGPSTrackRefDescription(value) {
    const ref = value.join('');
    if (ref === 'T') {
        return 'True direction';
    } else if (ref === 'M') {
        return 'Magnetic direction';
    }
    return 'Unknown';
}

export function getGPSImgDirectionRefDescription(value) {
    const ref = value.join('');
    if (ref === 'T') {
        return 'True direction';
    } else if (ref === 'M') {
        return 'Magnetic direction';
    }
    return 'Unknown';
}

export function getGPSDestLatitudeRefDescription(value) {
    const ref = value.join('');
    if (ref === 'N') {
        return 'North latitude';
    } else if (ref === 'S') {
        return 'South latitude';
    }
    return 'Unknown';
}

export function getGPSDestLongitudeRefDescription(value) {
    const ref = value.join('');
    if (ref === 'E') {
        return 'East longitude';
    } else if (ref === 'W') {
        return 'West longitude';
    }
    return 'Unknown';
}

export function getGPSDestBearingRefDescription(value) {
    const ref = value.join('');
    if (ref === 'T') {
        return 'True direction';
    } else if (ref === 'M') {
        return 'Magnetic direction';
    }
    return 'Unknown';
}

export function getGPSDestDistanceRefDescription(value) {
    const ref = value.join('');
    if (ref === 'K') {
        return 'Kilometers';
    } else if (ref === 'M') {
        return 'Miles';
    } else if (ref === 'N') {
        return 'Nautical miles';
    }
    return 'Unknown';
}

export function getGPSDifferentialDescription(value) {
    if (value === 0) {
        return 'Measurement without differential correction';
    } else if (value === 1) {
        return 'Differential correction applied';
    }
    return 'Unknown';
}
