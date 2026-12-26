/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {expect} from 'chai';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SOURCE_ROOT = path.join(REPO_ROOT, 'src');

describe('source line endings', () => {
    it('keeps every file under src/ at LF', () => {
        const files = fs.readdirSync(SOURCE_ROOT, {recursive: true})
            .filter((file) => fs.statSync(path.join(SOURCE_ROOT, file)).isFile());
        const filesWithCrlf = files
            .filter((file) => fs.readFileSync(path.join(SOURCE_ROOT, file), 'utf8').includes('\r\n'));

        expect(files, 'no files listed under src/').to.not.deep.equal([]);
        expect(
            filesWithCrlf,
            '.gitattributes keeps src/ at LF, but git does not rewrite files it has already checked out; '
            + 'commit your changes, delete src/ and check it out again'
        ).to.deep.equal([]);
    });
});
