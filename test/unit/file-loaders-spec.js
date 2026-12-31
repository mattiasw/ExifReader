/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect} from 'chai';
import {
    concatBuffers,
    dataUriToBuffer,
    fetchRange,
    loadFile,
    loadFileObject,
    nodeGetRange,
    readFileObjectRange,
    readLocalFileRange
} from '../../src/file-loaders.js';
import {HTTP_STATUS_RANGE_NOT_SATISFIABLE} from '../../src/fetch-range.js';
import {swapProperties} from './test-utils.js';

describe('file-loaders', () => {
    describe('nodeGetRange', () => {
        let originalRequire;

        beforeEach(() => {
            originalRequire = global.__non_webpack_require__;
        });

        afterEach(() => {
            global.__non_webpack_require__ = originalRequire;
        });

        function stubHttp(response) {
            let delivered;
            const delivery = new Promise((resolve) => {
                delivered = resolve;
            });
            global.__non_webpack_require__ = (moduleName) => {
                if (/^https?$/.test(moduleName)) {
                    return {
                        get(url, options, callback) {
                            setTimeout(() => {
                                callback(response);
                                delivered();
                            }, 0);
                            return {on: () => undefined};
                        }
                    };
                }
                return undefined;
            };
            return delivery;
        }

        function createStreamingResponse() {
            const response = new EventEmitter();
            response.statusCode = 200;
            response.headers = {};
            response.destroyCalls = 0;
            response.destroy = () => {
                response.destroyCalls++;
            };
            return response;
        }

        it('should resolve with every chunk of the body without maxBytes', async () => {
            const response = createStreamingResponse();
            const delivery = stubHttp(response);
            const pending = nodeGetRange('https://domain.com/image.jpg');
            await delivery;

            response.emit('data', Buffer.from([1, 2, 3]));
            response.emit('data', Buffer.from([4, 5]));
            response.emit('end');
            const result = await pending;

            expect(Array.from(result.buffer)).to.deep.equal([1, 2, 3, 4, 5]);
            expect(result.status).to.equal(200);
            expect(response.destroyCalls).to.equal(0);
        });

        it('should reject when the response errors without maxBytes', async () => {
            const response = createStreamingResponse();
            const delivery = stubHttp(response);
            const pending = nodeGetRange('https://domain.com/image.jpg');
            await delivery;
            const responseError = new Error('connection reset');

            response.emit('error', responseError);
            let error;
            try {
                await pending;
            } catch (e) {
                error = e;
            }

            expect(error).to.equal(responseError);
        });

        it('should ignore events that arrive after maxBytes was reached', async () => {
            const response = createStreamingResponse();
            const delivery = stubHttp(response);
            const pending = nodeGetRange('https://domain.com/image.jpg', {maxBytes: 4});
            await delivery;

            response.emit('data', Buffer.from([1, 2, 3, 4, 5, 6]));
            response.emit('data', Buffer.from([7, 8]));
            response.emit('end');
            response.emit('error', new Error('late error'));
            const result = await pending;

            expect(Array.from(result.buffer)).to.deep.equal([1, 2, 3, 4]);
            expect(response.destroyCalls).to.equal(1);
        });

        it('should reject when a capped response errors before maxBytes is reached', async () => {
            const response = createStreamingResponse();
            const delivery = stubHttp(response);
            const pending = nodeGetRange('https://domain.com/image.jpg', {maxBytes: 4});
            await delivery;
            const responseError = new Error('aborted');

            response.emit('data', Buffer.from([1, 2]));
            response.emit('error', responseError);
            let error;
            try {
                await pending;
            } catch (e) {
                error = e;
            }

            expect(error).to.equal(responseError);
        });

        it('should resolve with status 416 and destroy the response without reading its body', async () => {
            let destroyCalls = 0;
            stubHttp({
                statusCode: HTTP_STATUS_RANGE_NOT_SATISFIABLE,
                statusMessage: 'Range Not Satisfiable',
                headers: {'content-range': 'bytes */5000'},
                on: () => undefined,
                destroy: () => {
                    destroyCalls++;
                },
            });

            const result = await nodeGetRange('https://domain.com/image.jpg', {start: 100, end: 200});

            expect(result.status).to.equal(HTTP_STATUS_RANGE_NOT_SATISFIABLE);
            expect(Buffer.isBuffer(result.buffer)).to.equal(true);
            expect(result.buffer.length).to.equal(0);
            expect(result.totalSize).to.equal(5000);
            expect(destroyCalls).to.equal(1);
        });

        describe('totalSize', () => {
            async function nodeTotalSize(statusCode, headers) {
                const response = createStreamingResponse();
                response.statusCode = statusCode;
                response.headers = headers;
                const delivery = stubHttp(response);
                const pending = nodeGetRange('https://domain.com/image.jpg', {start: 0, end: 10});
                await delivery;
                response.emit('end');
                return (await pending).totalSize;
            }

            it('should not take the Content-Length of a 206 as the total when there is no Content-Range', async () => {
                expect(await nodeTotalSize(206, {'content-length': '10'})).to.equal(undefined);
            });

            it('should not take the Content-Length of a 206 as the total when the Content-Range total is unknown', async () => {
                expect(await nodeTotalSize(206, {'content-range': 'bytes 0-9/*', 'content-length': '10'})).to.equal(undefined);
            });

            it('should take the Content-Range total of a 206', async () => {
                expect(await nodeTotalSize(206, {'content-range': 'bytes 0-9/5000', 'content-length': '10'})).to.equal(5000);
            });

            it('should take the Content-Length of a 200 as the total', async () => {
                expect(await nodeTotalSize(200, {'content-length': '5000'})).to.equal(5000);
            });

            it('should not take the Content-Length of a 416 as the total', async () => {
                expect(await nodeTotalSize(HTTP_STATUS_RANGE_NOT_SATISFIABLE, {'content-length': '120'})).to.equal(undefined);
            });
        });

        it('should reject with an Error containing the status on other non-2xx responses and destroy the response', async () => {
            let destroyCalls = 0;
            stubHttp({
                statusCode: 500,
                statusMessage: 'Server Error',
                headers: {},
                on: () => undefined,
                destroy: () => {
                    destroyCalls++;
                },
            });

            let error;
            try {
                await nodeGetRange('https://domain.com/image.jpg', {start: 100, end: 200});
            } catch (e) {
                error = e;
            }

            expect(error).to.be.an('error');
            expect(error.message).to.equal('Could not fetch file: 500 Server Error');
            expect(destroyCalls).to.equal(1);
        });

        it('should make no request and resolve with an empty buffer for an empty range', async () => {
            const requests = stubRecordingHttp([]);

            const result = await nodeGetRange('https://domain.com/image.jpg', {start: 0, end: 0, maxBytes: 0});

            expect(requests).to.have.length(0);
            expect(Buffer.isBuffer(result.buffer)).to.equal(true);
            expect(result.buffer.length).to.equal(0);
            expect(result.totalSize).to.equal(undefined);
            expect(result.status).to.equal(undefined);
        });

        it('should make no request for a range that ends before it starts', async () => {
            const requests = stubRecordingHttp([]);

            const result = await nodeGetRange('https://domain.com/image.jpg', {start: 10, end: 5});

            expect(requests).to.have.length(0);
            expect(result.buffer.length).to.equal(0);
        });

        it('should send the range header for a one-byte range', async () => {
            const requests = stubRecordingHttp([Buffer.from([7])]);

            const result = await nodeGetRange('https://domain.com/image.jpg', {start: 0, end: 1});

            expect(requests).to.have.length(1);
            expect(requests[0].headers.range).to.equal('bytes=0-0');
            expect(Array.from(result.buffer)).to.deep.equal([7]);
        });

        function stubRecordingHttp(chunks) {
            const requests = [];
            global.__non_webpack_require__ = (moduleName) => {
                if (/^https?$/.test(moduleName)) {
                    return {
                        get(url, options, callback) {
                            requests.push(options);
                            const response = createStreamingResponse();
                            setTimeout(() => {
                                callback(response);
                                chunks.forEach((chunk) => response.emit('data', chunk));
                                response.emit('end');
                            }, 0);
                            return {on: () => undefined};
                        }
                    };
                }
                return undefined;
            };
            return requests;
        }
    });

    describe('fetchRange', () => {
        let restore;

        afterEach(() => {
            restore();
        });

        it('should call the global fetch looked up at call time, detached, with the range', async () => {
            const calls = [];
            restore = swapProperties(globalThis, {
                fetch(url, init) {
                    calls.push({self: this, url, init});
                    return Promise.resolve({status: 206, headers: {get: () => null}, arrayBuffer: () => new ArrayBuffer(4)});
                }
            });

            const result = await fetchRange('https://domain.com/image.jpg', {start: 4, end: 8, maxBytes: 8});

            expect(calls).to.deep.equal([{
                self: undefined,
                url: 'https://domain.com/image.jpg',
                init: {method: 'GET', headers: {range: 'bytes=4-7'}}
            }]);
            expect(result.status).to.equal(206);
            expect(result.buffer.byteLength).to.equal(4);
        });
    });

    describe('against a local HTTP server', function () {
        const PATTERN_PERIOD = 251;
        const CHUNK_SIZE = 64 * 1024;
        const SAFETY_CAP = 64 * 1024 * 1024;
        const LENGTH = 1024;

        let originalFetch;
        let originalRequire;
        let server;

        this.timeout(10000);

        beforeEach(() => {
            originalFetch = global.fetch;
            originalRequire = global.__non_webpack_require__;
        });

        afterEach(async () => {
            global.fetch = originalFetch;
            global.__non_webpack_require__ = originalRequire;
            if (server) {
                server.closeAllConnections();
                await new Promise((resolve) => server.close(resolve));
                server = undefined;
            }
        });

        describe('a numeric length against a server that ignores Range', () => {
            it('should stop the fetch transfer after length bytes', async () => {
                const transfer = await startServer(SAFETY_CAP);

                const buffer = await loadFile(transfer.url, {length: LENGTH});

                expect(buffer.byteLength).to.equal(LENGTH);
                expect(Buffer.from(buffer).equals(patternBytes(0, LENGTH))).to.equal(true);
                expect(transfer.rangeHeader).to.equal('bytes=0-1023');
                await expectTransferStopped(transfer);
            });

            it('should stop the Node http transfer after length bytes', async () => {
                delete global.fetch;
                global.__non_webpack_require__ = createRequire(import.meta.url);
                const transfer = await startServer(SAFETY_CAP);

                const buffer = await loadFile(transfer.url, {length: LENGTH});

                expect(Buffer.isBuffer(buffer)).to.equal(true);
                expect(buffer.equals(patternBytes(0, LENGTH))).to.equal(true);
                await expectTransferStopped(transfer);
            });

            it('should resolve with the whole body over Node http when it is shorter than maxBytes', async () => {
                global.__non_webpack_require__ = createRequire(import.meta.url);
                const bodySize = 100;
                const transfer = await startServer(bodySize);

                const result = await nodeGetRange(transfer.url, {maxBytes: LENGTH});

                expect(result.status).to.equal(200);
                expect(result.buffer.equals(patternBytes(0, bodySize))).to.equal(true);
            });

            it('should stop the Node http transfer without reading when maxBytes is 0', async () => {
                global.__non_webpack_require__ = createRequire(import.meta.url);
                const transfer = await startServer(SAFETY_CAP);

                const result = await nodeGetRange(transfer.url, {maxBytes: 0});

                expect(Buffer.isBuffer(result.buffer)).to.equal(true);
                expect(result.buffer.length).to.equal(0);
                await expectTransferStopped(transfer);
            });
        });

        describe('a 416 or other non-2xx response with an endless body', () => {
            it('should resolve a Node http 416 empty and stop the transfer', async () => {
                delete global.fetch;
                global.__non_webpack_require__ = createRequire(import.meta.url);
                const transfer = await startServer(SAFETY_CAP, HTTP_STATUS_RANGE_NOT_SATISFIABLE);

                const result = await nodeGetRange(transfer.url, {start: 0, end: LENGTH, maxBytes: LENGTH});

                expect(result.status).to.equal(HTTP_STATUS_RANGE_NOT_SATISFIABLE);
                expect(Buffer.isBuffer(result.buffer)).to.equal(true);
                expect(result.buffer.length).to.equal(0);
                await expectTransferStopped(transfer);
            });

            it('should reject a Node http 500 and stop the transfer', async () => {
                delete global.fetch;
                global.__non_webpack_require__ = createRequire(import.meta.url);
                const transfer = await startServer(SAFETY_CAP, 500);

                let error;
                try {
                    await nodeGetRange(transfer.url, {start: 0, end: LENGTH, maxBytes: LENGTH});
                } catch (e) {
                    error = e;
                }

                expect(error.message).to.equal('Could not fetch file: 500 Internal Server Error');
                await expectTransferStopped(transfer);
            });

            it('should resolve a fetch 416 empty without maxBytes and stop the transfer', async () => {
                const transfer = await startServer(SAFETY_CAP, HTTP_STATUS_RANGE_NOT_SATISFIABLE);

                const result = await fetchRange(transfer.url, {start: 0, end: LENGTH});

                expect(result.status).to.equal(HTTP_STATUS_RANGE_NOT_SATISFIABLE);
                expect(result.buffer).to.be.an.instanceOf(ArrayBuffer);
                expect(result.buffer.byteLength).to.equal(0);
                await expectTransferStopped(transfer);
            });

            it('should reject a fetch 500 and stop the transfer', async () => {
                const transfer = await startServer(SAFETY_CAP, 500);

                let error;
                try {
                    await fetchRange(transfer.url, {start: 0, end: LENGTH});
                } catch (e) {
                    error = e;
                }

                expect(error.message).to.equal('Could not fetch file: 500 Internal Server Error');
                await expectTransferStopped(transfer);
            });
        });

        describe('a numeric length that selects an empty range', () => {
            it('should make no fetch request for length 0', async () => {
                const transfer = await startServer(SAFETY_CAP);

                const buffer = await loadFile(transfer.url, {length: 0});

                expect(buffer).to.be.an.instanceOf(ArrayBuffer);
                expect(buffer.byteLength).to.equal(0);
                expect(transfer.requestCount).to.equal(0);
            });

            it('should make no Node http request for length 0', async () => {
                delete global.fetch;
                global.__non_webpack_require__ = createRequire(import.meta.url);
                const transfer = await startServer(SAFETY_CAP);

                const buffer = await loadFile(transfer.url, {length: 0});

                expect(Buffer.isBuffer(buffer)).to.equal(true);
                expect(buffer.length).to.equal(0);
                expect(transfer.requestCount).to.equal(0);
            });

            it('should still send a one-byte range header for length 1', async () => {
                const transfer = await startServer(SAFETY_CAP);

                const buffer = await loadFile(transfer.url, {length: 1});

                expect(buffer.byteLength).to.equal(1);
                expect(transfer.requestCount).to.equal(1);
                expect(transfer.rangeHeader).to.equal('bytes=0-0');
                await expectTransferStopped(transfer);
            });
        });

        async function startServer(bodySize, status = 200) {
            const source = patternBytes(0, CHUNK_SIZE + PATTERN_PERIOD);
            const transfer = {bytesWritten: 0, reachedEnd: false, requestCount: 0};
            let resolveClosed;
            transfer.closed = new Promise((resolve) => {
                resolveClosed = resolve;
            });

            server = http.createServer((request, response) => {
                transfer.requestCount++;
                transfer.rangeHeader = request.headers.range;
                response.on('close', resolveClosed);
                response.writeHead(status, {'content-type': 'application/octet-stream'});
                writeChunks();

                function writeChunks() {
                    while (transfer.bytesWritten < bodySize) {
                        if (response.destroyed) {
                            return;
                        }
                        const size = Math.min(CHUNK_SIZE, bodySize - transfer.bytesWritten);
                        const offset = transfer.bytesWritten % PATTERN_PERIOD;
                        const drained = response.write(source.subarray(offset, offset + size));
                        transfer.bytesWritten += size;
                        if (!drained) {
                            response.once('drain', writeChunks);
                            return;
                        }
                    }
                    transfer.reachedEnd = true;
                    response.end();
                }
            });
            await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
            transfer.url = `http://127.0.0.1:${server.address().port}/image.jpg`;
            return transfer;
        }

        function patternBytes(offset, length) {
            const bytes = Buffer.alloc(length);
            for (let i = 0; i < length; i++) {
                bytes[i] = (offset + i) % PATTERN_PERIOD;
            }
            return bytes;
        }

        async function expectTransferStopped(transfer) {
            await transfer.closed;
            expect(transfer.reachedEnd).to.equal(false);
            expect(transfer.bytesWritten).to.be.below(SAFETY_CAP);
        }
    });

    describe('loadFile with a local file', () => {
        const FILE_SIZE = 32;

        let originalRequire;
        let directory;
        let filename;
        let fileBytes;

        beforeEach(() => {
            originalRequire = global.__non_webpack_require__;
            global.__non_webpack_require__ = createRequire(import.meta.url);
            directory = fs.mkdtempSync(path.join(os.tmpdir(), 'exifreader-'));
            filename = path.join(directory, 'image.jpg');
            fileBytes = Buffer.from(Array.from({length: FILE_SIZE}, (_, index) => index));
            fs.writeFileSync(filename, fileBytes);
        });

        afterEach(() => {
            global.__non_webpack_require__ = originalRequire;
            fs.rmSync(directory, {recursive: true, force: true});
        });

        it('should complete a local range across short reads', async () => {
            global.__non_webpack_require__ = () => ({
                ...fs,
                read(fd, options, callback) {
                    fs.read(fd, {...options, length: Math.min(options.length, 3)}, callback);
                }
            });

            const {buffer} = await readLocalFileRange(filename, {start: 5, end: 15});

            expect(buffer).to.deep.equal(fileBytes.subarray(5, 15));
        });

        it('should read a file of more than 1 GiB in several requests', async () => {
            const GIB = 2 ** 30;
            const requests = [];
            global.__non_webpack_require__ = () => ({
                ...fs,
                stat(_, callback) {
                    callback(null, {size: GIB + 1});
                },
                read(fd, {length, position}, callback) {
                    requests.push({length, position});
                    callback(null, length);
                }
            });
            const restoreAlloc = swapProperties(Buffer, {
                alloc: (length) => ({length, subarray: (start, end) => ({length: end - start})})
            });

            try {
                const {buffer, totalSize} = await readLocalFileRange(filename);

                expect(requests).to.deep.equal([{length: GIB, position: 0}, {length: 1, position: GIB}]);
                expect(buffer.length).to.equal(GIB + 1);
                expect(totalSize).to.equal(GIB + 1);
            } finally {
                restoreAlloc();
            }
        });

        it('should reject with the error of a failing stat and close the file', async () => {
            const statError = new Error('EIO');
            let closeCount = 0;
            global.__non_webpack_require__ = () => ({
                ...fs,
                stat(_, callback) {
                    callback(statError);
                },
                close(fd, callback) {
                    closeCount++;
                    fs.close(fd, callback);
                }
            });

            const error = await readLocalFileRange(filename).catch((rejection) => rejection);

            expect(error).to.equal(statError);
            expect(closeCount).to.equal(1);
        });

        it('should reject and close the file when it does not fit in a Buffer', async () => {
            let closeCount = 0;
            global.__non_webpack_require__ = () => ({
                ...fs,
                stat(_, callback) {
                    callback(null, {size: 2 ** 53});
                },
                close(fd, callback) {
                    closeCount++;
                    fs.close(fd, callback);
                }
            });

            const error = await readLocalFileRange(filename).catch((rejection) => rejection);

            expect(error).to.be.an.instanceOf(RangeError);
            expect(closeCount).to.equal(1);
        });

        it('should reject and close the file when a read after the first throws', async () => {
            const readError = new Error('ERR_OUT_OF_RANGE');
            let readCount = 0;
            let closeCount = 0;
            global.__non_webpack_require__ = () => ({
                ...fs,
                read(fd, options, callback) {
                    readCount++;
                    if (readCount === 2) {
                        throw readError;
                    }
                    fs.read(fd, {...options, length: 3}, callback);
                },
                close(fd, callback) {
                    closeCount++;
                    fs.close(fd, callback);
                }
            });

            const error = await readLocalFileRange(filename).catch((rejection) => rejection);

            expect(error).to.equal(readError);
            expect(closeCount).to.equal(1);
        });

        it('should stop at EOF without padding if the file has shrunk', async () => {
            fs.truncateSync(filename, 12);

            const {buffer, totalSize} = await readLocalFileRange(filename, {start: 5, totalSize: FILE_SIZE});

            expect(buffer).to.deep.equal(fileBytes.subarray(5, 12));
            expect(totalSize).to.equal(12);
        });

        it('should reject and close the file when a read after the first fails', async () => {
            const readError = new Error('EIO');
            let readCount = 0;
            let closeCount = 0;
            global.__non_webpack_require__ = () => ({
                ...fs,
                read(fd, options, callback) {
                    readCount++;
                    if (readCount === 2) {
                        callback(readError, 0, options.buffer);
                    } else {
                        fs.read(fd, {...options, length: 3}, callback);
                    }
                },
                close(fd, callback) {
                    closeCount++;
                    fs.close(fd, callback);
                }
            });

            let error;
            try {
                await readLocalFileRange(filename);
            } catch (rejection) {
                error = rejection;
            }

            expect(error).to.equal(readError);
            expect(closeCount).to.equal(1);
        });

        it('should read the first bytes up to a fractional length rounded down', async () => {
            const buffer = await loadFile(filename, {length: 10.7});

            expect(buffer.equals(fileBytes.subarray(0, 10))).to.equal(true);
        });

        it('should read nothing for a length of 0', async () => {
            const buffer = await loadFile(filename, {length: 0});

            expect(buffer.length).to.equal(0);
        });

        for (const [description, options] of [
            ['an undefined length', {length: undefined}],
            ['a null length', {length: null}],
            ['no options', undefined]
        ]) {
            it(`should read the whole file for ${description}`, async () => {
                const buffer = await loadFile(filename, options);

                expect(buffer.equals(fileBytes)).to.equal(true);
            });
        }
    });

    describe('loadFile without the webpack require', () => {
        const FIXTURE_PATH = fileURLToPath(new URL('../fixtures/images/test-iptc.jpg', import.meta.url));

        let restores;

        beforeEach(() => {
            restores = [
                swapProperties(globalThis, {__non_webpack_require__: undefined}),
                swapProperties(process, {mainModule: undefined})
            ];
        });

        afterEach(() => {
            restores.reverse().forEach((restore) => restore());
        });

        it('should read a local file through process.getBuiltinModule', async () => {
            const buffer = await loadFile(FIXTURE_PATH);

            expect(buffer.equals(fs.readFileSync(FIXTURE_PATH))).to.equal(true);
        });
    });

    describe('loadFile with a data URI', () => {
        it('should resolve with the decoded bytes', async () => {
            const buffer = await loadFile('data:,abc');

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal([0x61, 0x62, 0x63]);
        });

        it('should reject instead of throwing when the data URI cannot be decoded', async () => {
            let promise;
            expect(() => {
                promise = loadFile('data:image/jpeg;base64,!!!!');
            }).to.not.throw();

            let error;
            try {
                await promise;
            } catch (rejection) {
                error = rejection;
            }
            expect(error).to.have.property('name', 'InvalidCharacterError');
        });

        it('should resolve a URL-encoded payload that is not valid UTF-8 with its raw bytes', async () => {
            const buffer = await loadFile('data:image/jpeg,%FF%D8%FF%E1');

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal([0xff, 0xd8, 0xff, 0xe1]);
        });

        it('should resolve a percent-encoded base64 payload with its decoded bytes', async () => {
            const buffer = await loadFile('data:image/png;base64,iVBORw0KGgo%3D');

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        });

        [
            'data:image/png;base64,QUJD#x',
            'data:image/png;base64,QU%4AD#a,b',
            '\u0000 data:image/png;base64,QUJD \u001f',
            '\u0000 data:,abc \u001f',
            'data:image/png;BASE64,QUJD',
            'data:image/png; base64,QUJD',
            'data:image/png;base64 ,QUJD',
            'data:image/png;charset=utf-8;base64,QUJD',
            'data:image/png;base64;x=y,QUJD',
            'data:image/png;base64x,QUJD',
            'DATA:,abc',
            'data:,ab#cd',
            'data:,ab #cd'
        ].forEach((dataUri) => {
            it(`should resolve ${JSON.stringify(dataUri)} with the bytes fetch gives`, async () => {
                const buffer = await loadFile(dataUri);

                expect(Array.from(new Uint8Array(buffer)))
                    .to.deep.equal(Array.from(new Uint8Array(await (await fetch(dataUri)).arrayBuffer())));
            });
        });
    });

    describe('loadFileObject', () => {
        let restoreGlobals;
        let readerCalls;
        let sliceCalls;
        let file;

        beforeEach(() => {
            ({readerCalls, restoreGlobals} = stubFileReader());
            ({file, sliceCalls} = createStubFile());
        });

        afterEach(() => {
            restoreGlobals();
        });

        it('should read a slice up to a fractional length rounded down', async () => {
            const buffer = await loadFileObject(file, {length: 10.7});

            expect(sliceCalls).to.deep.equal([[0, 10]]);
            expect(readerCalls).to.deep.equal([file.sliceResult]);
            expect(buffer.byteLength).to.equal(10);
        });
    });

    describe('readFileObjectRange with stub files', () => {
        let restoreGlobals;
        let readerCalls;
        let sliceCalls;
        let file;

        beforeEach(() => {
            ({readerCalls, restoreGlobals} = stubFileReader());
            ({file, sliceCalls} = createStubFile());
        });

        afterEach(() => {
            restoreGlobals();
        });

        it('should slice up to the file size when only a start is given', async () => {
            await readFileObjectRange(file, {start: 20});

            expect(sliceCalls).to.deep.equal([[20, 32]]);
        });

        it('should slice up to the file size when the end is Infinity', async () => {
            await readFileObjectRange(file, {start: 20, end: Infinity});

            expect(sliceCalls).to.deep.equal([[20, 32]]);
        });

        it('should read the file whole when it has no slice method', async () => {
            const wholeBuffer = new ArrayBuffer(8);
            const sliceless = {size: 8, arrayBuffer: () => Promise.resolve(wholeBuffer)};

            const {buffer, totalSize} = await readFileObjectRange(sliceless, {start: 2, end: 6});

            expect(buffer).to.equal(wholeBuffer);
            expect(totalSize).to.equal(8);
        });

        it('should read a slice through FileReader when the slice lacks arrayBuffer', async () => {
            file.arrayBuffer = () => Promise.reject(new Error('arrayBuffer called on the whole file'));

            const {buffer} = await readFileObjectRange(file, {start: 0, end: 10});

            expect(readerCalls).to.deep.equal([file.sliceResult]);
            expect(buffer.byteLength).to.equal(10);
        });
    });

    describe('reading a real File without FileReader', () => {
        const BYTES = Uint8Array.from({length: 32}, (_, index) => index + 1);
        let restoreGlobals;
        let file;

        beforeEach(() => {
            restoreGlobals = swapProperties(globalThis, {FileReader: undefined});
            file = new File([BYTES], 'test.jpg');
        });

        afterEach(() => {
            restoreGlobals();
        });

        it('should load the whole file', async () => {
            const buffer = await loadFileObject(file);

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from(BYTES));
        });

        it('should load the first bytes up to a numeric length', async () => {
            const buffer = await loadFileObject(file, {length: 10});

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from(BYTES.slice(0, 10)));
        });

        it('should read a bounded range and report the total size', async () => {
            const {buffer, totalSize} = await readFileObjectRange(file, {start: 4, end: 12});

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from(BYTES.slice(4, 12)));
            expect(totalSize).to.equal(file.size);
        });

        it('should read from a start offset to the end of the file', async () => {
            const {buffer, totalSize} = await readFileObjectRange(file, {start: 20});

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from(BYTES.slice(20)));
            expect(totalSize).to.equal(file.size);
        });

        it('should read the whole file for an infinite end', async () => {
            const {buffer} = await readFileObjectRange(file, {start: 0, end: Infinity});

            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from(BYTES));
        });
    });

    describe('reading a File where Blob.prototype.arrayBuffer is missing', () => {
        const BYTES = Uint8Array.from({length: 32}, (_, index) => index + 1);
        let restoreFileReader;
        let restoreArrayBuffer;
        let readerCalls;
        let file;

        beforeEach(() => {
            readerCalls = [];
            file = new File([BYTES], 'test.jpg');
            class ReadingFileReader {
                readAsArrayBuffer(blob) {
                    readerCalls.push(blob);
                    new Response(blob).arrayBuffer().then(
                        (result) => this.onload({target: {result}}),
                        (error) => {
                            this.error = error;
                            this.onerror();
                        }
                    );
                }
            }
            restoreFileReader = swapProperties(globalThis, {FileReader: ReadingFileReader});
            restoreArrayBuffer = swapProperties(Blob.prototype, {arrayBuffer: undefined});
        });

        afterEach(() => {
            restoreArrayBuffer();
            restoreFileReader();
        });

        it('should read the whole file through FileReader', async () => {
            const buffer = await loadFileObject(file);

            expect(readerCalls).to.deep.equal([file]);
            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from(BYTES));
        });

        it('should read a slice through FileReader', async () => {
            const {buffer, totalSize} = await readFileObjectRange(file, {start: 4, end: 12});

            expect(readerCalls).to.have.lengthOf(1);
            expect(readerCalls[0]).to.not.equal(file);
            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(Array.from(BYTES.slice(4, 12)));
            expect(totalSize).to.equal(file.size);
        });
    });

    describe('concatBuffers', () => {
        let restore;

        afterEach(() => {
            if (restore) {
                restore();
                restore = undefined;
            }
        });

        it('should take only the bytes of a DataView window without ArrayBuffer.isView', () => {
            const parent = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
            const dataViewWindow = new DataView(parent.buffer, 2, 4);
            restore = swapProperties(ArrayBuffer, {isView: undefined});

            const result = concatBuffers(new Uint8Array([9]).buffer, dataViewWindow);

            expect(Array.from(new Uint8Array(result))).to.deep.equal([9, 3, 4, 5, 6]);
        });
    });

    describe('an invalid length', () => {
        const INVALID_LENGTH_MESSAGE = 'The length option must be a finite non-negative number or "auto".';

        let originalFetch;
        let originalRequire;

        beforeEach(() => {
            originalFetch = global.fetch;
            originalRequire = global.__non_webpack_require__;
        });

        afterEach(() => {
            global.fetch = originalFetch;
            global.__non_webpack_require__ = originalRequire;
        });

        for (const [description, length] of [
            ['a numeric string', '1024'],
            ['-1', -1],
            ['-0.5', -0.5],
            ['NaN', NaN],
            ['Infinity', Infinity],
            ['-Infinity', -Infinity],
            ['a boolean', true],
            ['an object', {}]
        ]) {
            it(`should reject a local file read for ${description} without opening the file`, async () => {
                const openCalls = [];
                global.__non_webpack_require__ = (moduleName) => {
                    if (moduleName === 'fs') {
                        return {
                            open(filename, callback) {
                                openCalls.push(filename);
                                callback(new Error('open called'));
                            }
                        };
                    }
                    return undefined;
                };

                const promise = loadFile('/some/local/path.jpg', {length});

                await expectInvalidLengthRejection(promise);
                expect(openCalls).to.deep.equal([]);
            });
        }

        it('should reject a fetch URL without fetching', async () => {
            const fetchCalls = [];
            global.fetch = (url) => {
                fetchCalls.push(url);
                return Promise.reject(new Error('fetch called'));
            };

            const promise = loadFile('http://example.invalid/image.jpg', {length: 'abc'});

            await expectInvalidLengthRejection(promise);
            expect(fetchCalls).to.deep.equal([]);
        });

        it('should reject a Node http URL without requesting it', async () => {
            const getCalls = [];
            delete global.fetch;
            global.__non_webpack_require__ = (moduleName) => {
                if (/^https?$/.test(moduleName)) {
                    return {
                        get(url) {
                            getCalls.push(url);
                            throw new Error('http.get called');
                        }
                    };
                }
                return undefined;
            };

            const promise = loadFile('http://example.invalid/image.jpg', {length: -1});

            await expectInvalidLengthRejection(promise);
            expect(getCalls).to.deep.equal([]);
        });

        it('should reject a data URI', async () => {
            const promise = loadFile('data:image/jpeg;base64,/9j/', {length: -1});

            await expectInvalidLengthRejection(promise);
        });

        it('should reject a File object without reading it', async () => {
            const {readerCalls, restoreGlobals} = stubFileReader();
            const {file, sliceCalls} = createStubFile();
            try {
                const promise = loadFileObject(file, {length: NaN});

                await expectInvalidLengthRejection(promise);
                expect(readerCalls).to.deep.equal([]);
                expect(sliceCalls).to.deep.equal([]);
            } finally {
                restoreGlobals();
            }
        });

        async function expectInvalidLengthRejection(promise) {
            let error;
            try {
                await promise;
            } catch (e) {
                error = e;
            }

            expect(error).to.be.an.instanceOf(Error);
            expect(error.message).to.equal(INVALID_LENGTH_MESSAGE);
        }
    });

    function stubFileReader() {
        const readerCalls = [];
        class StubFileReader {
            readAsArrayBuffer(blob) {
                readerCalls.push(blob);
                setTimeout(() => this.onload({target: {result: blob.buffer || new ArrayBuffer(0)}}), 0);
            }
        }
        const restoreGlobals = swapProperties(globalThis, {FileReader: StubFileReader});
        return {readerCalls, restoreGlobals};
    }

    function createStubFile() {
        const sliceCalls = [];
        const file = {
            size: 32,
            sliceResult: undefined,
            slice(start, end) {
                sliceCalls.push([start, end]);
                file.sliceResult = {buffer: new ArrayBuffer(end - start)};
                return file.sliceResult;
            }
        };
        return {file, sliceCalls};
    }

    describe('dataUriToBuffer', () => {
        const ALL_BYTES = Array.from({length: 256}, (_, i) => i);
        const ALL_BYTES_BASE64 = Buffer.from(ALL_BYTES).toString('base64');
        const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
        const PNG_SIGNATURE_URI = 'data:image/png;base64,iVBORw0KGgo%3D';
        const RealBuffer = globalThis.Buffer;

        function decodeWithBufferFrom(dataUri) {
            const restore = swapProperties(globalThis, {atob: undefined});
            try {
                return dataUriToBuffer(dataUri);
            } finally {
                restore();
            }
        }

        function decodeWithLegacyBuffer(dataUri) {
            function LegacyBuffer(data, encoding) {
                return RealBuffer.from(data, encoding);
            }
            const restore = swapProperties(globalThis, {atob: undefined, Buffer: LegacyBuffer});
            try {
                return dataUriToBuffer(dataUri);
            } finally {
                restore();
            }
        }

        it('should decode the payload as base64 through atob, as an ArrayBuffer', () => {
            const buffer = dataUriToBuffer(PNG_SIGNATURE_URI);

            expect(buffer).to.be.an.instanceof(ArrayBuffer);
            expect(Array.from(new Uint8Array(buffer))).to.deep.equal(PNG_SIGNATURE);
        });

        it('should percent-decode the payload without atob', () => {
            const buffer = decodeWithBufferFrom(PNG_SIGNATURE_URI);

            expect(RealBuffer.isBuffer(buffer)).to.equal(true);
            expect(Array.from(buffer)).to.deep.equal(PNG_SIGNATURE);
        });

        it('should percent-decode the payload with a Buffer that has no Buffer.from', () => {
            const buffer = decodeWithLegacyBuffer(PNG_SIGNATURE_URI);

            expect(RealBuffer.isBuffer(buffer)).to.equal(true);
            expect(Array.from(buffer)).to.deep.equal(PNG_SIGNATURE);
        });

        it('should prefer Buffer.from over the deprecated Buffer constructor', () => {
            function BufferWithFrom() {
                throw new Error('new Buffer');
            }
            BufferWithFrom.from = (data, encoding) => RealBuffer.from(data, encoding);
            const restore = swapProperties(globalThis, {atob: undefined, Buffer: BufferWithFrom});
            let buffer;
            try {
                buffer = dataUriToBuffer(PNG_SIGNATURE_URI);
            } finally {
                restore();
            }

            expect(Array.from(buffer)).to.deep.equal(PNG_SIGNATURE);
        });

        it('should decode escaped base64 symbols in upper and lower case', () => {
            const upperCaseUri = `data:image/jpeg;base64,${ALL_BYTES_BASE64.replace(/\+/g, '%2B').replace(/\//g, '%2F').replace(/=/g, '%3D')}`;
            const lowerCaseUri = upperCaseUri.replace(/%2B/g, '%2b').replace(/%2F/g, '%2f').replace(/%3D/g, '%3d');

            expect(Array.from(new Uint8Array(dataUriToBuffer(upperCaseUri)))).to.deep.equal(ALL_BYTES);
            expect(Array.from(new Uint8Array(dataUriToBuffer(lowerCaseUri)))).to.deep.equal(ALL_BYTES);
            expect(Array.from(decodeWithBufferFrom(upperCaseUri))).to.deep.equal(ALL_BYTES);
            expect(Array.from(decodeWithLegacyBuffer(lowerCaseUri))).to.deep.equal(ALL_BYTES);
        });

        it('should return undefined without atob and Buffer for a payload with a percent sign and a lone surrogate', () => {
            const restore = swapProperties(globalThis, {atob: undefined, Buffer: undefined});
            let result = null;
            try {
                result = dataUriToBuffer('data:image/png;base64,YWJj%3D\ud800');
            } finally {
                restore();
            }
            expect(result).to.equal(undefined);
        });
    });
});
