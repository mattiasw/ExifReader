/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {decodeDataUri, isDataUri} from '../../src/data-uri.js';
import {swapProperties, expectTimeRatioBelow, LINEAR_TIME_TIMEOUT_MS} from './test-utils.js';

describe('isDataUri', () => {
    [
        ' \u0001data:,x',
        'DATA:,x',
        'Data:image/png;charset=x;base64,QUJD',
        'data:,a#b'
    ].forEach((string) => {
        it(`should accept ${JSON.stringify(string)}`, () => {
            expect(isDataUri(string)).to.equal(true);
        });
    });

    [
        'data:image/png;base64',
        'data:image/png;base64#,QUJD',
        'image.jpg',
        'x data:,y',
        '\u00a0data:,x',
        '!data:,x',
        '',
        '   '
    ].forEach((string) => {
        it(`should reject ${JSON.stringify(string)}`, () => {
            expect(isDataUri(string)).to.equal(false);
        });
    });

    it('should not slow down quadratically on a long string without a comma', function () {
        this.timeout(LINEAR_TIME_TIMEOUT_MS);
        this.retries(2);
        const baselineString = 'data:' + 'a'.repeat(20000);
        const string = 'data:' + 'a'.repeat(160000);
        expect(expectTimeRatioBelow(
            () => isDataUri(baselineString),
            () => isDataUri(string),
            24
        )).to.equal(false);
    });
});

describe('decodeDataUri', () => {
    const ALL_BYTES = Array.from({length: 256}, (_, i) => i);
    const ALL_BYTES_BASE64 = btoa(String.fromCharCode(...ALL_BYTES));
    const ALL_BYTES_ESCAPED = ALL_BYTES.map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');

    function decodeWithAndWithoutFallback(dataUri) {
        const withFallback = decodeDataUri(dataUri, failingFallback);
        const withoutFallback = decodeDataUri(dataUri);
        expect(withFallback).to.be.an.instanceof(ArrayBuffer);
        expect(withoutFallback).to.be.an.instanceof(ArrayBuffer);
        return [Array.from(new Uint8Array(withFallback)), Array.from(new Uint8Array(withoutFallback))];
    }

    function failingFallback() {
        throw new Error('the fallback was called');
    }

    function expectBothWays(dataUri, bytes) {
        const [withFallback, withoutFallback] = decodeWithAndWithoutFallback(dataUri);
        expect(withFallback, 'with a fallback').to.deep.equal(bytes);
        expect(withoutFallback, 'without a fallback').to.deep.equal(bytes);
    }

    function charCodes(string) {
        return Array.from(string, (char) => char.charCodeAt(0));
    }

    it('should decode the payload as base64 when the header says so', () => {
        const buffer = decodeDataUri('data:image/jpeg;base64,YWJj');

        expect(Array.from(new Uint8Array(buffer))).to.deep.equal([0x61, 0x62, 0x63]);
    });

    it('should URL-decode a payload that contains ";base64" after the header', () => {
        const buffer = decodeDataUri('data:,foo;base64,bar');

        expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from('foo;base64,bar', (char) => char.charCodeAt(0)));
    });

    it('should decode a base64 payload without a per-byte Uint8Array.from callback', () => {
        const restore = swapProperties(Uint8Array, {
            from() {
                throw new Error('Uint8Array.from');
            }
        });

        let buffer;
        try {
            buffer = decodeDataUri(`data:image/jpeg;base64,${ALL_BYTES_BASE64}`);
        } finally {
            restore();
        }
        expect(buffer).to.be.an.instanceof(ArrayBuffer);
        expect(Array.from(new Uint8Array(buffer))).to.deep.equal(ALL_BYTES);
    });

    it('should URL-decode a payload without a per-byte Uint8Array.from callback', () => {
        const restoreFrom = swapProperties(Uint8Array, {
            from() {
                throw new Error('Uint8Array.from');
            }
        });

        let utf8Buffer;
        let allBytesBuffer;
        try {
            utf8Buffer = decodeDataUri('data:,a%20b%E2%82%AC');
            allBytesBuffer = decodeDataUri(`data:,${ALL_BYTES_ESCAPED}`);
        } finally {
            restoreFrom();
        }
        expect(utf8Buffer).to.be.an.instanceof(ArrayBuffer);
        expect(Array.from(new Uint8Array(utf8Buffer))).to.deep.equal([0x61, 0x20, 0x62, 0xe2, 0x82, 0xac]);
        expect(allBytesBuffer).to.be.an.instanceof(ArrayBuffer);
        expect(Array.from(new Uint8Array(allBytesBuffer))).to.deep.equal(ALL_BYTES);
    });

    it('should throw InvalidCharacterError for an invalid base64 payload', () => {
        expect(() => decodeDataUri('data:image/jpeg;base64,!!!!')).to.throw().with.property('name', 'InvalidCharacterError');
    });

    it('should decode a percent escape of every byte value in upper and lower case', () => {
        expectBothWays(`data:,${ALL_BYTES_ESCAPED}`, ALL_BYTES);
        expectBothWays(`data:,${ALL_BYTES_ESCAPED.toLowerCase()}`, ALL_BYTES);
    });

    it('should keep a malformed percent escape as text', () => {
        expectBothWays('data:,%', [0x25]);
        expectBothWays('data:,a%2', [0x61, 0x25, 0x32]);
        expectBothWays('data:,%%41', [0x25, 0x41]);
        expectBothWays('data:,%G1', [0x25, 0x47, 0x31]);
    });

    it('should keep a percent sign followed by a sign, a space or a non-hex digit as text', () => {
        expectBothWays('data:,%+1%-1% 1%4G', charCodes('%+1%-1% 1%4G'));
    });

    it('should decode a percent escape that ends the payload', () => {
        expectBothWays('data:,a%41', [0x61, 0x41]);
    });

    it('should decode an empty payload to an empty ArrayBuffer', () => {
        expectBothWays('data:,', []);
    });

    it('should UTF-8 encode literal non-ASCII characters in the payload', () => {
        expectBothWays('data:,é', [0xc3, 0xa9]);
        expectBothWays('data:,\u{1F600}', [0xf0, 0x9f, 0x98, 0x80]);
        expectBothWays('data:,a%FFé\u{1F600}', [0x61, 0xff, 0xc3, 0xa9, 0xf0, 0x9f, 0x98, 0x80]);
        expectBothWays('data:,\u0080', [0xc2, 0x80]);
        expectBothWays('data:,\uffff', [0xef, 0xbf, 0xbf]);
    });

    it('should throw URIError for a lone surrogate in the payload', () => {
        expect(() => decodeDataUri('data:,\ud800')).to.throw(URIError);
    });

    it('should use the fallback for a base64 payload where there is no atob', () => {
        const calls = [];
        const restore = swapProperties(globalThis, {atob: undefined});
        let result;
        try {
            result = decodeDataUri('data:image/png;base64,iVBORw0KGgo%3D', (base64) => {
                calls.push(base64);
                return 'decoded';
            });
        } finally {
            restore();
        }

        expect(calls).to.deep.equal(['iVBORw0KGgo=']);
        expect(result).to.equal('decoded');
    });

    it('should throw what the fallback throws for a base64 payload where there is no atob', () => {
        const restore = swapProperties(globalThis, {atob: undefined});
        try {
            expect(() => decodeDataUri('data:image/jpeg;base64,YWJj', () => {
                throw new Error('no atob');
            })).to.throw(Error, 'no atob');
        } finally {
            restore();
        }
    });

    it('should URL-decode a payload without atob or a fallback', () => {
        const restore = swapProperties(globalThis, {atob: undefined});
        let buffer;
        try {
            buffer = decodeDataUri('data:,a%20b');
        } finally {
            restore();
        }

        expect(Array.from(new Uint8Array(buffer))).to.deep.equal([0x61, 0x20, 0x62]);
    });

    it('should not UTF-8 encode an ASCII payload', () => {
        const restore = swapProperties(globalThis, {
            encodeURIComponent() {
                throw new Error('encodeURIComponent');
            }
        });

        let buffer;
        try {
            buffer = decodeDataUri('data:,a%20b');
        } finally {
            restore();
        }
        expect(Array.from(new Uint8Array(buffer))).to.deep.equal([0x61, 0x20, 0x62]);
    });

    describe('with a fragment', () => {
        it('should drop the fragment before decoding a base64 payload', () => {
            expectBothWays('data:image/png;base64,QUJD#x', [0x41, 0x42, 0x43]);
            expectBothWays('data:image/png;base64,QU%4AD#a,b', [0x41, 0x42, 0x43]);
        });

        it('should drop the fragment before decoding a text payload', () => {
            expectBothWays('data:,ab#cd', [0x61, 0x62]);
        });

        it('should keep a control character or a space before the fragment', () => {
            expectBothWays('data:,ab\u0001#x', [0x61, 0x62, 0x01]);
            expectBothWays('data:,ab #cd', [0x61, 0x62, 0x20]);
        });
    });

    describe('with leading and trailing C0 control or space characters', () => {
        it('should strip them around a base64 data URI', () => {
            expectBothWays('\u0000 data:image/png;base64,QUJD \u001f', [0x41, 0x42, 0x43]);
        });

        it('should strip them around a text data URI', () => {
            expectBothWays('\u0000 data:,abc \u001f', [0x61, 0x62, 0x63]);
        });

        it('should keep a trailing character above U+0020', () => {
            expectBothWays('data:,a!', [0x61, 0x21]);
        });

        [' ', '\u0001'].forEach((character) => {
            it(`should not slow down quadratically on a long inner run of ${JSON.stringify(character)}`, function () {
                this.timeout(LINEAR_TIME_TIMEOUT_MS);
                this.retries(2);
                const baselineUri = 'data:,a' + character.repeat(20000) + 'b';
                const uri = 'data:,a' + character.repeat(160000) + 'b';
                const bytes = new Uint8Array(expectTimeRatioBelow(
                    () => decodeDataUri(baselineUri),
                    () => decodeDataUri(uri),
                    24
                ));
                expect(bytes.length).to.equal(160002);
                expect(bytes[0]).to.equal(0x61);
                expect(bytes[1]).to.equal(character.charCodeAt(0));
                expect(bytes[160001]).to.equal(0x62);
            });
        });
    });

    describe('with a media type', () => {
        const BASE64_BYTES = [0x41, 0x42, 0x43];
        const TEXT_BYTES = [0x51, 0x55, 0x4a, 0x44];

        [
            ['data:image/png;BASE64,QUJD', BASE64_BYTES],
            ['data:image/png;Base64,QUJD', BASE64_BYTES],
            ['data:image/png; base64,QUJD', BASE64_BYTES],
            ['data:image/png;base64 ,QUJD', BASE64_BYTES],
            ['data:image/png;charset=x;base64,QUJD', BASE64_BYTES],
            ['DATA:image/png;base64,QUJD', BASE64_BYTES],
            ['data:image/png;base64;x=y,QUJD', TEXT_BYTES],
            ['data:image/png;base64x,QUJD', TEXT_BYTES],
            ['data:base64,QUJD', TEXT_BYTES],
            ['data:image/png;ba\u017fe64,QUJD', TEXT_BYTES]
        ].forEach(([dataUri, bytes]) => {
            it(`should decode ${JSON.stringify(dataUri)} to ${bytes === BASE64_BYTES ? 'base64' : 'text'} bytes`, () => {
                expectBothWays(dataUri, bytes);
            });
        });

        it('should not slow down quadratically on a long run of spaces in the media type', function () {
            this.timeout(LINEAR_TIME_TIMEOUT_MS);
            this.retries(2);
            const baselineUri = 'data:;' + ' '.repeat(20000) + ',ab';
            const uri = 'data:;' + ' '.repeat(160000) + ',ab';
            expect(Array.from(new Uint8Array(expectTimeRatioBelow(
                () => decodeDataUri(baselineUri),
                () => decodeDataUri(uri),
                24
            )))).to.deep.equal([0x61, 0x62]);
        });
    });

    describe('with a percent-encoded base64 payload', () => {
        const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
        const PNG_SIGNATURE_URI = 'data:image/png;base64,iVBORw0KGgo%3D';
        it('should percent-decode the payload before decoding it as base64', () => {
            const buffer = decodeDataUri(PNG_SIGNATURE_URI);

            expect(buffer).to.be.an.instanceof(ArrayBuffer);
            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(PNG_SIGNATURE);
        });

        it('should decode escaped base64 symbols in upper and lower case', () => {
            const upperCaseUri = `data:image/jpeg;base64,${ALL_BYTES_BASE64.replace(/\+/g, '%2B').replace(/\//g, '%2F').replace(/=/g, '%3D')}`;
            const lowerCaseUri = upperCaseUri.replace(/%2B/g, '%2b').replace(/%2F/g, '%2f').replace(/%3D/g, '%3d');

            expect(Array.from(new Uint8Array(decodeDataUri(upperCaseUri)))).to.deep.equal(ALL_BYTES);
            expect(Array.from(new Uint8Array(decodeDataUri(lowerCaseUri)))).to.deep.equal(ALL_BYTES);
        });

        it('should decode a payload where every character is escaped', () => {
            const buffer = decodeDataUri('data:image/jpeg;base64,%59%57%4A%6A');

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal([0x61, 0x62, 0x63]);
        });

        it('should throw InvalidCharacterError when the percent-decoded payload is not base64', () => {
            expect(() => decodeDataUri('data:image/jpeg;base64,YWJj%FF')).to.throw().with.property('name', 'InvalidCharacterError');
            expect(() => decodeDataUri('data:image/jpeg;base64,YWJj%')).to.throw().with.property('name', 'InvalidCharacterError');
            expect(() => decodeDataUri('data:image/jpeg;base64,YW%G1')).to.throw().with.property('name', 'InvalidCharacterError');
        });

        it('should throw InvalidCharacterError, not URIError, for a payload with a percent sign and a lone surrogate', () => {
            expect(() => decodeDataUri('data:image/png;base64,YWJj%3D\ud800')).to.throw().with.property('name', 'InvalidCharacterError');
        });

        it('should not percent-decode a payload without a percent sign', () => {
            const restore = swapProperties(String, {
                fromCharCode() {
                    throw new Error('String.fromCharCode');
                }
            });

            let buffer;
            try {
                buffer = decodeDataUri(`data:image/jpeg;base64,${ALL_BYTES_BASE64}`);
            } finally {
                restore();
            }
            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(ALL_BYTES);
        });
    });
});
