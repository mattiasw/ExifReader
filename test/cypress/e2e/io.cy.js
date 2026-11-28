/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// The page calls loadFromUrl with the browser's own fetch. The fixture is
// served with cy.intercept rather than by stubbing fetch, since a stub would
// hide an 'Illegal invocation' from a fetch called as a method.
const FIXTURE_PATH = '/io-fixture/test.jpg';

const modes = [
    {value: 'default', name: 'the global fetch'},
    {value: 'explicit-fetch', name: 'window.fetch as the fetch option'},
    {value: 'auto', name: 'length: \'auto\'', requests: 'Requests: 1'}
];

describe('exifreader/io loadFromUrl', function () {
    for (const mode of modes) {
        it(`loads the tags of a same-origin URL with ${mode.name}`, function () {
            cy.readFile('test/fixtures/images/test.jpg', null).then((bytes) => {
                const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
                cy.intercept({method: 'GET', pathname: FIXTURE_PATH}, {
                    statusCode: 200,
                    headers: {'content-type': 'image/jpeg'},
                    body
                });
            });
            cy.visit('/io/');
            cy.get('html[data-initialized]');
            cy.get(`input[name="mode"][value="${mode.value}"]`).check();
            // A relative URL, so loadFromUrl resolves it against the page.
            cy.get('#url').invoke('val', FIXTURE_PATH);
            cy
                .get('input[value="Load file"]')
                .click();
            cy
                .contains('tr', 'DateTimeDigitized')
                .contains('2011:06:28 12:06:14');
            cy.get('.error').should('have.class', 'hidden');
            if (mode.requests) {
                cy.get('#requests').should('have.text', mode.requests);
            } else {
                cy.get('#requests').should('have.class', 'hidden');
            }
        });
    }
});
