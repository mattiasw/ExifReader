/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {getCharacterArray} from '../../src/utils.js';
import {getStringValue, getEncodedString, getVersionString, isArrayWithoutCharacterCodes, getStringsText, getPrintableStringsText, getTableDescription, findTableDescription, getGpsCoordinateDescription} from '../../src/tag-names-utils.js';
import {swapProperties} from './test-utils.js';

describe('tag-names-utils', () => {
    let restoreFromCharCode;

    afterEach(() => {
        if (restoreFromCharCode) {
            restoreFromCharCode();
            restoreFromCharCode = undefined;
        }
    });

    it('should get string from character values', () => {
        expect(getStringValue([65, 66])).to.equal('AB');
    });

    it('should get correct ASCII encoded text', () => {
        const characterArray = getCharacterArray('ASCII\x00\x00\x00AB');
        expect(getEncodedString(characterArray)).to.equal('AB');
    });

    it('should get correct message about JIS encoded text', () => {
        const characterArray = getCharacterArray('JIS\x00\x00\x00\x00\x00XYZ');
        expect(getEncodedString(characterArray)).to.equal('[JIS encoded text]');
    });

    it('should get correct message about Unicode encoded text', () => {
        const characterArray = getCharacterArray('UNICODE\x00XYZ');
        expect(getEncodedString(characterArray)).to.equal('[Unicode encoded text]');
    });

    it('should decode text with undefined encoding as ASCII when it contains printable characters', () => {
        const characterArray = getCharacterArray('\x00\x00\x00\x00\x00\x00\x00\x00Created with GIMP');
        expect(getEncodedString(characterArray)).to.equal('Created with GIMP');
    });

    it('should return undefined encoding message when undefined encoding text has no printable content', () => {
        const characterArray = getCharacterArray('\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00');
        expect(getEncodedString(characterArray)).to.equal('[Undefined encoding]');
    });

    it('should convert long ASCII encoded text in chunks', () => {
        const text = getPrintableText(10000);
        const {result, calls} = getResultCountingFromCharCode(getEncodedString, getCharacterArray('ASCII\x00\x00\x00' + text));
        expect(result).to.equal(text);
        expect(calls).to.be.at.most(10);
    });

    it('should convert long text with undefined encoding in chunks', () => {
        const text = getPrintableText(10000);
        const {result, calls} = getResultCountingFromCharCode(getEncodedString, getCharacterArray('\x00'.repeat(8) + text));
        expect(result).to.equal(text);
        expect(calls).to.be.at.most(10);
    });

    it('should keep character codes wider than a byte in encoded text', () => {
        const value = getCharacterArray('ASCII\x00\x00\x00').concat([0x263a]);
        expect(getEncodedString(value)).to.equal('\u263a');
    });

    it('should describe a value of strings as its strings joined', () => {
        expect(getEncodedString(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'A'])).to.equal('a, b, c, d, e, f, g, h, A');
    });

    it('should describe a sparse value of strings without converting character codes', () => {
        const value = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
        value[1024 * 1024] = 'A';
        const {result, calls} = getResultCountingFromCharCode(getEncodedString, value);
        expect(result).to.equal('a, b, c, d, e, f, g, h, A');
        expect(calls).to.equal(0);
    });

    it('should describe a value of strings with a hole at the start as its strings', () => {
        const value = [];
        value[1] = 'x';
        value[3] = 'y';
        value.length = 8;
        expect(getEncodedString(value)).to.equal('x, y');
    });

    it('should skip the holes between the strings of a value', () => {
        const value = ['ASCII'];
        value[3] = 'hello';
        expect(getEncodedString(value)).to.equal('ASCII, hello');
    });

    it('should describe a value of rational pairs as undefined without converting character codes', () => {
        const {result, calls} = getResultCountingFromCharCode(getEncodedString, new Array(9).fill([0, 1]));
        expect(result).to.equal('Undefined');
        expect(calls).to.equal(0);
    });

    it('should describe an empty value as undefined', () => {
        expect(getEncodedString([])).to.equal('Undefined');
    });

    it('should get version string from character values', () => {
        expect(getVersionString([0x30, 0x32, 0x32, 0x30])).to.equal('0220');
    });

    it('should get version string from a single byte as the byte value as a string', () => {
        expect(getVersionString(0x30)).to.equal('48');
    });

    it('should keep a faulty version value as it is', () => {
        expect(getVersionString('<faulty value>')).to.equal('<faulty value>');
    });

    it('should get version string from a value of strings', () => {
        expect(getVersionString(['0220'])).to.equal('0220');
        expect(getVersionString(['0100'])).to.equal('0100');
    });

    it('should get version string from a value of strings with a hole before the string', () => {
        const value = [];
        value[1] = '0230';
        expect(getVersionString(value)).to.equal('0230');
    });

    it('should keep the strings of a NUL-separated version value apart', () => {
        expect(getVersionString(['02', '20'])).to.equal('02, 20');
    });

    it('should get version string from a sparse value of strings without converting character codes', () => {
        const value = ['02'];
        value[1024 * 1024] = '20';
        const {result, calls} = getResultCountingFromCharCode(getVersionString, value);
        expect(result).to.equal('02, 20');
        expect(calls).to.equal(0);
    });

    it('should get an empty version string from a value of rational pairs', () => {
        expect(getVersionString(new Array(4).fill([0, 1]))).to.equal('');
    });

    it('should convert a long version value in chunks', () => {
        const text = getPrintableText(10000);
        const {result, calls} = getResultCountingFromCharCode(getVersionString, getCharacterArray(text));
        expect(result).to.equal(text);
        expect(calls).to.be.at.most(10);
    });

    describe('isArrayWithoutCharacterCodes', () => {
        it('should be true for a value of strings', () => {
            expect(isArrayWithoutCharacterCodes(['a'])).to.equal(true);
        });

        it('should be true for a value of strings with a hole at the start', () => {
            const value = [];
            value[1] = 'x';
            expect(isArrayWithoutCharacterCodes(value)).to.equal(true);
        });

        it('should be true for a value of rational pairs', () => {
            expect(isArrayWithoutCharacterCodes([[1, 2], [3, 4]])).to.equal(true);
        });

        it('should be false for a value of character codes', () => {
            expect(isArrayWithoutCharacterCodes([65, 66])).to.equal(false);
        });

        it('should be false for a value that is not an array', () => {
            expect(isArrayWithoutCharacterCodes(65)).to.equal(false);
            expect(isArrayWithoutCharacterCodes('<faulty value>')).to.equal(false);
        });
    });

    describe('getStringsText', () => {
        it('should join the strings with a comma', () => {
            expect(getStringsText(['a', 'b'])).to.equal('a, b');
        });

        it('should skip holes, the one at the start included', () => {
            const value = [];
            value[1] = 'a';
            value[3] = 'b';
            expect(getStringsText(value)).to.equal('a, b');
        });

        it('should give an empty string for a value without strings', () => {
            expect(getStringsText([])).to.equal('');
            expect(getStringsText([[1, 2], [3, 4]])).to.equal('');
        });
    });

    describe('getPrintableStringsText', () => {
        it('should join the strings with a comma when one holds a printable character', () => {
            expect(getPrintableStringsText(['YCbCr'])).to.equal('YCbCr');
            expect(getPrintableStringsText(['a', 'b'])).to.equal('a, b');
            expect(getPrintableStringsText(['\x01', 'Y'])).to.equal('\x01, Y');
        });

        it('should skip a hole before the strings', () => {
            const value = [];
            value[1] = '2.3.0.0';
            expect(getPrintableStringsText(value)).to.equal('2.3.0.0');
        });

        it('should give an empty string for strings of control characters', () => {
            expect(getPrintableStringsText(['\x01\x02\x03'])).to.equal('');
            expect(getPrintableStringsText(['\x01', '\x02'])).to.equal('');
            expect(getPrintableStringsText(['\x7f'])).to.equal('');
        });

        it('should give an empty string for a value without strings', () => {
            expect(getPrintableStringsText([])).to.equal('');
            expect(getPrintableStringsText([[1, 2], [3, 4]])).to.equal('');
            expect(getPrintableStringsText([89, 67])).to.equal('');
            expect(getPrintableStringsText(89)).to.equal('');
            expect(getPrintableStringsText('<faulty value>')).to.equal('');
        });
    });

    describe('getTableDescription', () => {
        const table = {1: 'One', 2: 'Two'};

        it('should describe an own key given as a number, a string or a one-element array', () => {
            expect(getTableDescription(table, 1)).to.equal('One');
            expect(getTableDescription(table, '1')).to.equal('One');
            expect(getTableDescription(table, [1])).to.equal('One');
            expect(getTableDescription(table, ['1'])).to.equal('One');
        });

        it('should describe an own string key given as a string or a one-element array', () => {
            expect(getTableDescription({C: 'Confidential'}, 'C')).to.equal('Confidential');
            expect(getTableDescription({C: 'Confidential'}, ['C'])).to.equal('Confidential');
        });

        it('should describe a value that is not a key as unknown', () => {
            expect(getTableDescription(table, 3)).to.equal('Unknown');
            expect(getTableDescription(table, ['3'])).to.equal('Unknown');
        });

        it('should describe a value named after an Object.prototype member as unknown', () => {
            for (const value of ['constructor', '__proto__', 'toString', 'hasOwnProperty', ['constructor'], ['__proto__']]) {
                expect(getTableDescription(table, value), String(value)).to.equal('Unknown');
            }
        });

        it('should describe a falsy own key', () => {
            expect(getTableDescription({0: 'Zero'}, 0)).to.equal('Zero');
            expect(getTableDescription({0: 'Zero'}, -0)).to.equal('Zero');
        });
    });

    describe('findTableDescription', () => {
        const table = {1: 'One', '2,1': 'Two and one', C: 'Confidential'};

        it('should find the description of an own key', () => {
            expect(findTableDescription(table, 1)).to.equal('One');
            expect(findTableDescription(table, ['C'])).to.equal('Confidential');
            expect(findTableDescription(table, [2, 1])).to.equal('Two and one');
        });

        it('should give undefined for a value that is not a key', () => {
            expect(findTableDescription(table, 3)).to.equal(undefined);
            expect(findTableDescription(table, [1, 2])).to.equal(undefined);
        });

        it('should give undefined for a value named after an Object.prototype member', () => {
            for (const value of ['constructor', ['constructor'], '__proto__', ['__proto__']]) {
                expect(findTableDescription(table, value), String(value)).to.equal(undefined);
            }
        });
    });

    describe('getGpsCoordinateDescription', () => {
        it('should describe three rational pairs as the decimal coordinate', () => {
            expect(getGpsCoordinateDescription([[74, 2], [13, 1], [550878, 10000]])).to.be.closeTo(37.231969, 0.000001);
        });

        it('should describe a missing value as NaN', () => {
            expect(getGpsCoordinateDescription(undefined)).to.be.NaN;
            expect(getGpsCoordinateDescription(null)).to.be.NaN;
        });

        it('should describe four or more pairs by the first three', () => {
            expect(getGpsCoordinateDescription([[20, 1], [15, 1], [0, 1], [7, 1]])).to.equal(20.25);
            expect(getGpsCoordinateDescription([[20, 1], [15, 1], [0, 1], [7, 1], [9, 1]])).to.equal(20.25);
        });

        it('should describe four values whose first three are not all pairs as NaN', () => {
            for (let position = 0; position < 3; position++) {
                const value = [[1, 1], [1, 1], [1, 1], [1, 1]];
                value[position] = [1, 1, 9];
                expect(getGpsCoordinateDescription(value), `position ${position}`).to.be.NaN;
            }
        });

        it('should describe three values with one that is not a pair as NaN', () => {
            for (let position = 0; position < 3; position++) {
                const value = [[1, 1], [1, 1], [1, 1]];
                value[position] = [1, 1, 9];
                expect(getGpsCoordinateDescription(value), `position ${position}`).to.be.NaN;
            }
            expect(getGpsCoordinateDescription([null, [0, 1], [0, 1]])).to.be.NaN;
        });

        it('should describe a pair whose numerator or denominator is not a number as NaN', () => {
            expect(getGpsCoordinateDescription([['1', 1], [0, 1], [0, 1]])).to.be.NaN;
            expect(getGpsCoordinateDescription([[1, '1'], [0, 1], [0, 1]])).to.be.NaN;
        });

        it('should describe the other shapes the reader can give as NaN', () => {
            for (const value of [[31, 1], [[1, 1], [2, 1]], [], [1, 2, 3], 5, '<faulty value>']) {
                expect(getGpsCoordinateDescription(value), JSON.stringify(value)).to.be.NaN;
            }
        });

        it('should describe a zero denominator in three pairs as Infinity', () => {
            expect(getGpsCoordinateDescription([[1, 0], [0, 1], [0, 1]])).to.equal(Infinity);
        });
    });

    function getPrintableText(length) {
        let text = '';
        for (let i = 0; i < length; i++) {
            text += String.fromCharCode(0x20 + (i % 95));
        }
        return text;
    }

    function getResultCountingFromCharCode(convert, value) {
        const originalFromCharCode = String.fromCharCode;
        let fromCharCodeCalls = 0;
        restoreFromCharCode = swapProperties(String, {
            fromCharCode(...charCodes) {
                fromCharCodeCalls++;
                return originalFromCharCode.apply(String, charCodes);
            }
        });
        const result = convert(value);
        return {result, calls: fromCharCodeCalls};
    }
});
