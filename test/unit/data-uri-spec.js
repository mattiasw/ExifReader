/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import {decodeDataUri} from '../../src/data-uri.js';
import {swapProperties} from './test-utils.js';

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
