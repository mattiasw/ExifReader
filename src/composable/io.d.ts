/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type {Reader, LoadOptions} from './core.js';
import type {MetadataRange} from '../../exif-reader.js';

type AnyReader = Reader<any, any, any, any>;
type GroupedOf<R> = R extends Reader<infer Grouped, any, any, any> ? Grouped : never;
type FlatOf<R> = R extends Reader<any, infer Flat, any, any> ? Flat : never;
type HasFilterOf<R> = R extends Reader<any, any, infer HasFilter extends boolean, any> ? HasFilter : never;
type GroupedWithOffsetsOf<R> = R extends Reader<any, any, any, infer GroupedWithOffsets> ? GroupedWithOffsets : never;

type Length = {length?: number | null};
type AutoOptions = {length: 'auto', expanded?: true, includeOffsets: true};
type AutoResult<R> = Omit<GroupedWithOffsetsOf<R>, 'metadataRange'> & {
    metadataRange: MetadataRange & {buffer: ArrayBuffer, fetched: number, requests: number}
};

// What loadFromUrl passes to and reads from `fetch`, so that the fetch of another library, such as node-fetch, fits.
type FetchInit = {method: 'GET', headers?: {range: string}};
type FetchResponse = {
    status: number,
    statusText?: string,
    headers: {get(name: string): string | null},
    arrayBuffer(): Promise<ArrayBuffer>
};
type UrlOptions = {fetch?: (url: string, init?: FetchInit) => Promise<FetchResponse>, maxBytes?: number};
type FileOptions = {fetch?: never, maxBytes?: never};

/**
 * Reads the metadata of the file at a URL with a reader made by createReader.
 *
 * @param reader A reader made by createReader.
 * @param url An http:, https:, blob: or data: URL, resolved as fetch resolves
 *     it. No host is refused: validate a URL you did not choose.
 * @param options The reader's load options, checked by `reader.load` after
 *     the read, plus `length`, `fetch` and `maxBytes`. `length` is a number
 *     for the first bytes, or `'auto'` with `includeOffsets: true` for the
 *     metadata bytes. `fetch` is called as `fetch(url, init)` for every
 *     request. `maxBytes` caps the bytes read from a server with
 *     `length: 'auto'` or without `length`: 128 MiB by default, `Infinity`
 *     for no limit.
 * @returns A Promise of what `reader.load` returns: grouped tags unless
 *     `expanded` is false. Every failure is a rejection.
 */
export declare function loadFromUrl<R extends AnyReader>(reader: R, url: string | URL): Promise<GroupedOf<R>>;
export declare function loadFromUrl<R extends AnyReader>(reader: R, url: string | URL, options: LoadOptions<HasFilterOf<R>> & AutoOptions & UrlOptions): Promise<AutoResult<R>>;
export declare function loadFromUrl<R extends AnyReader>(reader: R, url: string | URL, options: LoadOptions<HasFilterOf<R>> & {expanded?: true, includeOffsets?: false} & Length & UrlOptions): Promise<GroupedOf<R>>;
export declare function loadFromUrl<R extends AnyReader>(reader: R, url: string | URL, options: LoadOptions<HasFilterOf<R>> & {expanded?: true, includeOffsets?: boolean} & Length & UrlOptions): Promise<GroupedWithOffsetsOf<R>>;
export declare function loadFromUrl<R extends AnyReader>(reader: R, url: string | URL, options: LoadOptions<HasFilterOf<R>> & {expanded: false, includeOffsets?: false} & Length & UrlOptions): Promise<FlatOf<R>>;
export declare function loadFromUrl<R extends AnyReader>(reader: R, url: string | URL, options: LoadOptions<HasFilterOf<R>> & Length & UrlOptions): Promise<FlatOf<R> | GroupedWithOffsetsOf<R>>;

/**
 * Reads the metadata of a local file with a reader made by createReader,
 * through `fs.openAsBlob` (Node 22.17 or later on Node 22, or Node 24 or
 * later).
 *
 * @param reader A reader made by createReader.
 * @param path A path as node:fs reads it, or a file: URL object. Any path
 *     node:fs reads is read: validate a path you did not choose.
 * @param options The reader's load options, checked by `reader.load` after
 *     the read, plus `length`: a number for the first bytes, or `'auto'` with
 *     `includeOffsets: true` for the metadata bytes.
 * @returns A Promise of what `reader.load` returns: grouped tags unless
 *     `expanded` is false. Every failure is a rejection.
 */
export declare function loadFromFile<R extends AnyReader>(reader: R, path: string | URL): Promise<GroupedOf<R>>;
export declare function loadFromFile<R extends AnyReader>(reader: R, path: string | URL, options: LoadOptions<HasFilterOf<R>> & AutoOptions & FileOptions): Promise<AutoResult<R>>;
export declare function loadFromFile<R extends AnyReader>(reader: R, path: string | URL, options: LoadOptions<HasFilterOf<R>> & {expanded?: true, includeOffsets?: false} & Length & FileOptions): Promise<GroupedOf<R>>;
export declare function loadFromFile<R extends AnyReader>(reader: R, path: string | URL, options: LoadOptions<HasFilterOf<R>> & {expanded?: true, includeOffsets?: boolean} & Length & FileOptions): Promise<GroupedWithOffsetsOf<R>>;
export declare function loadFromFile<R extends AnyReader>(reader: R, path: string | URL, options: LoadOptions<HasFilterOf<R>> & {expanded: false, includeOffsets?: false} & Length & FileOptions): Promise<FlatOf<R>>;
export declare function loadFromFile<R extends AnyReader>(reader: R, path: string | URL, options: LoadOptions<HasFilterOf<R>> & Length & FileOptions): Promise<FlatOf<R> | GroupedWithOffsetsOf<R>>;

export {};
