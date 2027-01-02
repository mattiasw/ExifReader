/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {getStringValueFromArray as getStringValue, getByteString} from './utils.js';

export {getStringValue};

const PRINTABLE_ASCII = /[\x20-\x7e]/;

export function getEncodedString(value) {
    if (isArrayWithoutCharacterCodes(value)) {
        return getStringsText(value) || 'Undefined';
    }
    if (value.length >= 8) {
        const encoding = getStringValue(value.slice(0, 8));

        if (encoding === 'ASCII\x00\x00\x00') {
            return getByteString(value, 8);
        } else if (encoding === 'JIS\x00\x00\x00\x00\x00') {
            return '[JIS encoded text]';
        } else if (encoding === 'UNICODE\x00') {
            return '[Unicode encoded text]';
        } else if (encoding === '\x00\x00\x00\x00\x00\x00\x00\x00') {
            const text = getByteString(value, 8);
            if (PRINTABLE_ASCII.test(text)) {
                return text;
            }
            return '[Undefined encoding]';
        }
    }

    return 'Undefined';
}

/**
 * Converts the bytes of a version tag, such as ExifVersion, to a string. A
 * value of strings (an ASCII-typed tag) is returned as its strings joined
 * with ', ', as for other ASCII tags. A value that is not an array (a single
 * byte, or '<faulty value>') is returned as its string.
 * @param {number[]|string[]|number|string} value
 * @returns {string}
 */
export function getVersionString(value) {
    if (Array.isArray(value)) {
        if (isArrayWithoutCharacterCodes(value)) {
            return getStringsText(value);
        }
        return getByteString(value);
    }
    return String(value);
}

/**
 * Describes an ASCII-typed value of a tag whose bytes are numbers in the
 * specification. Such bytes stored with the ASCII type come out as strings of
 * control characters, which are not text.
 * @param {*} value
 * @returns {string} The strings joined with ', ' when one of them holds a
 *     printable ASCII character, otherwise ''.
 */
export function getPrintableStringsText(value) {
    if (isArrayWithoutCharacterCodes(value) && PRINTABLE_ASCII.test(value.filter(isString).join(''))) {
        return getStringsText(value);
    }
    return '';
}

/**
 * An ASCII-typed value holds strings, with a hole where an empty piece was,
 * index 0 included, and a rational value holds number pairs.
 * @param {*} value
 * @returns {boolean} True for an array whose element 0 is not a number.
 */
export function isArrayWithoutCharacterCodes(value) {
    return Array.isArray(value) && typeof value[0] !== 'number';
}

/**
 * Describes an ASCII-typed value as its strings.
 * @param {Array} value
 * @returns {string} The strings joined with ', ', holes and non-strings
 *     skipped, or '' when there are none.
 */
export function getStringsText(value) {
    return value.filter(isString).join(', ');
}

function isString(item) {
    return typeof item === 'string';
}

/**
 * Describes a tag value by a table of descriptions.
 * @param {Object} table Descriptions keyed by tag value.
 * @param {*} value The tag value, used as a property key.
 * @returns {string} The description, or 'Unknown' when the value is not a key.
 */
export function getTableDescription(table, value) {
    const description = findTableDescription(table, value);
    return description === undefined ? 'Unknown' : description;
}

/**
 * Looks a tag value up in a table of descriptions, own properties only, so a
 * value such as 'constructor' or ['__proto__'] does not find a member of
 * Object.prototype.
 * @param {Object} table Descriptions keyed by tag value.
 * @param {*} value The tag value, used as a property key.
 * @returns {string|undefined} The description, or undefined when the value is
 *     not a key.
 */
export function findTableDescription(table, value) {
    const key = String(value);
    return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/**
 * Describes a GPS coordinate as its unsigned decimal value.
 *
 * @param {*} value The tag value, [numerator, denominator] pairs for the
 *     degrees, minutes and seconds. Pairs after the third are ignored.
 * @returns {number} The decimal coordinate, or NaN when the value does not
 *     start with three pairs.
 */
export function getGpsCoordinateDescription(value) {
    if (!startsWithThreeRationalPairs(value)) {
        return NaN;
    }
    return getCalculatedGpsValue(value);
}

function startsWithThreeRationalPairs(value) {
    return Array.isArray(value)
        && isRationalPair(value[0]) && isRationalPair(value[1]) && isRationalPair(value[2]);
}

function isRationalPair(value) {
    return Array.isArray(value) && value.length === 2
        && typeof value[0] === 'number' && typeof value[1] === 'number';
}

export function getCalculatedGpsValue(value) {
    return (value[0][0] / value[0][1]) + (value[1][0] / value[1][1]) / 60 + (value[2][0] / value[2][1]) / 3600;
}

/**
 * Describes one of the rationals of a tag that has several.
 * @param {Array} value A [numerator, denominator] pair.
 * @returns {string} The quotient, or n/d if the denominator is zero.
 * @throws {TypeError} For a plain number, so that the tag is described as its
 *     plain values.
 */
export function getQuotientText(value) {
    if (typeof value === 'number') {
        throw new TypeError('Expected a rational.');
    }
    return describeQuotient(value, String) || 'n/d';
}

/**
 * Describes the quotient of a rational. It returns undefined for a zero
 * denominator, and a rational tag whose description function returns undefined
 * is described as n/d.
 * @param {Array} value A [numerator, denominator] pair.
 * @param {function(number): string} describe Gets the quotient.
 * @returns {string|undefined} The description, or undefined if the denominator is zero.
 */
export function describeQuotient(value, describe) {
    return hasZeroDenominator(value) ? undefined : describe(value[0] / value[1]);
}

export function hasZeroDenominator(value) {
    return value[1] === 0;
}
