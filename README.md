ExifReader
==========

ExifReader is a JavaScript library that parses image files and extracts the
metadata. It can also extract an embedded thumbnail. It can be used either in a
browser or from Node. Supports JPEG, JPEG XL, TIFF, PNG, HEIC, AVIF, WebP, and
GIF files with Exif, IPTC, XMP, ICC, MPF, and more metadata (depending on file
type).

If you use the `length: 'auto'` option, ExifReader reads only the bytes
that contain metadata, **well under 1 ms per file** for typical phone JPEGs
and **over 95% less bandwidth**.

You can compose a reader from only the formats, groups and tags you read. A
reader of the date and the GPS position of JPEG files bundles to
**about 12 KiB** (esbuild, minified, Brotli). See [the composable
API](#composable-api).

ExifReader supports module formats ESM, AMD, CommonJS, and globals and can
therefore easily be used from Webpack, RequireJS, Browserify, Node etc.

You can try it out on the
[examples site](https://mattiasw.github.io/ExifReader/).

**Support table**

| File type              | Exif    | IPTC                         | XMP     | ICC                          | MPF     | Photoshop     | MakerNote          | Thumbnail | Image details |
| -----------------------|---------|------------------------------|---------|------------------------------|---------|---------------|--------------------|-----------|---------------|
| JPEG                   | **yes** | **yes**                      | **yes** | **yes**                      | **yes** | **some**&ast; | **some**&ast;&ast; | **yes**   | **yes**       |
| JPEG XL&ast;&ast;&ast; | **yes** | **yes**&ast;&ast;&ast;&ast;  | **yes** | **some**&ast;&ast;&ast;&ast; | N/A     | **some**&ast; | **some**&ast;&ast; | **yes**   | **yes**       |
| TIFF                   | **yes** | **yes**                      | **yes** | **yes**                      | N/A     | **some**&ast; | **some**&ast;&ast; | **yes**   | N/A           |
| PNG                    | **yes** | **yes**                      | **yes** | **yes**                      | N/A     | **some**&ast; | **some**&ast;&ast; | **yes**   | **yes**       |
| HEIC/HEIF              | **yes** | **yes**&ast;&ast;&ast;&ast;  | **yes** | **yes**                      | N/A     | **some**&ast; | **some**&ast;&ast; | **yes**   | **yes**       |
| AVIF                   | **yes** | **yes**&ast;&ast;&ast;&ast;  | **yes** | **yes**                      | N/A     | **some**&ast; | **some**&ast;&ast; | **yes**   | **yes**       |
| WebP                   | **yes** | **yes**&ast;&ast;&ast;&ast;  | **yes** | **yes**                      | N/A     | **some**&ast; | **some**&ast;&ast; | **yes**   | **yes**       |
| GIF                    | N/A     | N/A                          | N/A     | N/A                          | N/A     | N/A           | N/A                | N/A       | **yes**       |

- `MakerNote` = Manufacturers' proprietary MakerNote tags.
- `Image details` = image width, height, etc. read from image header.
- `N/A` = The feature is not applicable to this file type.
- `*` = A draft implementation of Photoshop tags have been added with
    `ClippingPathName` and `PathInformation` currently supported. Photoshop tags
    are very different from other tags and need a lot of extra code so they have
    deliberately not been fully implemented. File an issue if there is something
    you think should really be supported.
- `**` = Some of the Canon-specific and Pentax-specific tags have been added.
    File an issue if you think something more should be supported.
- `***` = Metadata in JPEG XL are often (but not always) encoded with Brotli
    compression. This is supported in some environments when using
    `async: true`. See the [Asynchronous tags](#asynchronous-tags) and
    [Custom decompression](#custom-decompression) sections for details.
    JPEG XL defines no MPF block. A JPEG recompressed to JPEG XL keeps its MPF
    segment only in its JPEG reconstruction data, which ExifReader does not
    read.
- `****` = Read from the Exif data, where the `IPTC-NAA` and `ICC_Profile`
    tags can carry them, in the same way as for TIFF files. The HEIC/HEIF,
    AVIF and WebP formats define no IPTC block of their own. The ICC profile
    inside a JPEG XL codestream is not read.

If you're missing something that you think should be supported, file an issue
with an attached example image and I'll see what I can do.

Table of Contents
-----------------

1. [Support](#support)
2. [Installation](#installation)
3. [Usage](#usage)
    - [Composable API](#composable-api)
    - [Migrating to the composable API](#migrating-to-the-composable-api)
4. [Configure a Custom Build (deprecated)](#configure-a-custom-build)
5. [Notes](#notes)
6. [Client/Browser Support](#clientbrowser-support)
7. [Examples](#examples)
8. [Tips](#tips)
9. [Known Limitations](#known-limitations)
10. [Contributing](#contributing)
11. [Code of Conduct](#code-of-conduct)
12. [License](#license)
13. [Changelog](#changelog)

Support
-------

Monetary support is not necessary for me to continue working on this, but in
case you like this library and want to support its development you are very
welcome to click the button below. You can also use GitHub's sponsor feature on
the right-hand side on the repository's main page.

<a href="https://www.buymeacoffee.com/mattiasw" target="_blank">
    <img src="https://cdn.buymeacoffee.com/buttons/v2/default-violet.png" alt="Buy me a coffee" width="181" height="50">
</a>

Installation
------------

Easiest is through npm or Bower:

```bash
npm install exifreader --save
```

```bash
bower install exifreader --save
```

If you want to clone the git repository instead:

```bash
git clone git@github.com:mattiasw/ExifReader.git
cd ExifReader
npm install
```

After that, the transpiled, concatenated and minified ES5 file will be in the
`dist` folder together with a sourcemap file.

### Type definitions

Type definitions for TypeScript are included in the package. Each subpath of
the [composable API](#composable-api) (`exifreader/core`, `exifreader/formats`,
`exifreader/groups`, `exifreader/io`, `exifreader/tags/exif` and
`exifreader/tags/iptc`) ships
its own definitions next to its module, which TypeScript finds with
`moduleResolution` set to `bundler`, `node16` or `nodenext`. A CommonJS file
can import them only with `module` set to `nodenext` or `node20` (see
Toolchains in [the composable API](#composable-api)). `exifreader/core` also
exports the types of the arguments to `load`, `LoadInput` and `LoadOptions`, and
of its result, `Tags` and `ExpandedTags`.

The TypeScript types of the flat result are not exact for tags they do not
name: `value` is typed as a string, but an XMP list or structure, or an ICC
text in several languages, is an array or an object. The grouped result types
these correctly, so read such tags from `tags.xmp` or `tags.icc` with
`expanded: true`. A tag that [`includeUnknown: true`](#unknown-tags) adds can
be a number or an array, and the types of the grouped result do not name it
either.

Usage
-----

### Importing

*NOTE: See React Native instructions below.*

ES module syntax:

```javascript
import ExifReader from 'exifreader';
```

**NOTE:** TypeScript/Angular seems to sometimes have problems when using the
default export. If you're seeing issues, use this syntax instead:

```javascript
import * as ExifReader from 'exifreader';
```

CommonJS/Node modules:

```javascript
const ExifReader = require('exifreader');
```

AMD modules:

```javascript
requirejs(['/path/to/exif-reader.js'], function (ExifReader) {
    ...
});
```

`script` tag:

```html
<script src="/path/to/exif-reader.js"></script>
```

> **In a browser app?** If you only need a few tags, compose a reader with only
> what you read. This one reads the date and the GPS position of JPEG files:
>
> ```javascript
> import {createReader} from 'exifreader/core';
> import {jpeg} from 'exifreader/formats';
> import {gps} from 'exifreader/groups';
> import {DateTimeOriginal} from 'exifreader/tags/exif';
>
> const reader = createReader({formats: [jpeg], groups: [gps], tags: [DateTimeOriginal]});
> const tags = await reader.load(file);
> // tags.exif.DateTimeOriginal, tags.gps.Latitude, tags.gps.Longitude
> ```
>
> It bundles to about 12 KiB, against about 44 KiB for the default entry
> (esbuild, minified, Brotli). See [the composable API](#composable-api) for the
> rest. For everything else, start with the default entry as shown above.

### Loading tags

There are two ways to load the tags. Either have ExifReader do the loading of
the image file, or load the file yourself first and pass in the file buffer. The
main difference is that the first one is asynchronous and the second one is
synchronous unless specified.

#### Let ExifReader load the file (asynchronous API)

```javascript
const tags = await ExifReader.load(file);
const imageDate = tags['DateTimeOriginal'].description; // e.g. '2011:03:01 10:53:40'
const unprocessedTagValue = tags['DateTimeOriginal'].value; // e.g. ['2011:03:01 10:53:40']
```

Where `file` is one of

*  File object, the result of a form file upload (browser)
*  File path on a local file system (Node.js)
*  URL (browser or Node.js; remember that in a browser context the remote server
   has to set CORS headers that allow for remote loading of the file)
*  Data URI. It is decoded as it is written: the fragment and outer spaces are
   dropped, but the other rewrites a URL parser makes (tabs and newlines
   removed, a `?` or a path starting with `/` percent-encoded) are not applied,
   so a few unusual data URIs decode differently than `fetch` decodes them.

For an Exif tag, `value` keeps the form the tag is stored in. ASCII text is an
array of strings, so `DateTimeOriginal` is `['2011:03:01 10:53:40']`. A
rational is a `[numerator, denominator]` pair and a tag with several rationals
is an array of such pairs, so `GPSLatitude` is `[[32, 1], [3, 1], [3780, 100]]`
(degrees, minutes and seconds). `description` is display text, except for
`GPSLatitude` and `GPSLongitude`, where it is the unsigned decimal coordinate
as a number (`32.0605`). For plain strings and numbers, pass
[`computed: true`](#computed-tag-values-opt-in) and read `computed`
(`'2011:03:01 10:53:40'` and `[32, 3, 37.8]`), or, for signed decimal
coordinates, use the [`gps` group](#gps) of `expanded: true`. In the flat
result an XMP tag of the same name replaces the Exif one, and the `value` of an
XMP `DateTimeOriginal` or `GPSLatitude` is a string; with
[`expanded: true`](#grouping) the Exif tags stay in `tags.exif`. When a tag's
value lies outside the file's bytes, as in a damaged file, `value`, `computed`
and `description` are the string `'<faulty value>'` whatever type the tag has,
except that the `value` of ASCII text is `['<faulty value>']` and that the
`description` of a decimal GPS coordinate (`GPSLatitude`, `GPSLongitude`,
`GPSDestLatitude`, `GPSDestLongitude`) stays a number, `NaN`. The TypeScript
types do not include the string.

**Security:** When the argument is a string, ExifReader treats it as a URL or a
local file path and will make a network request or read from the file system.
Never pass an untrusted or user-controlled string to `load()`. Doing so lets an
attacker make the process fetch arbitrary URLs (server-side request forgery) or
open arbitrary local files. For untrusted image data, always pass the bytes
themselves (an `ArrayBuffer`, a typed array such as `Uint8Array` or `Buffer`, or
a browser `File`), never a string.

**Tip:** To read metadata from an `HTMLImageElement`, wait for its `load` event
and call `ExifReader.load(image.src)`. The browser should reuse the cached file.

#### Load the file yourself (synchronous API)

```javascript
const tags = ExifReader.load(fileBuffer);
```

Where `fileBuffer` is one of

*  `ArrayBuffer` or `SharedArrayBuffer` (browser, Node.js)
*  any typed array such as `Uint8Array`, or a `DataView` (browser, Node.js)
*  `Buffer` (Node.js)

See the [examples site](https://mattiasw.github.io/ExifReader/) for more
directions on how to use the library.

**Security:** Treat all returned metadata as untrusted input. Tag values,
descriptions, and the raw XMP packet (`xmp._raw` when using `expanded: true`)
come straight from the image and can contain arbitrary text, including HTML-like
markup. Never insert them into a page as HTML (for example through `innerHTML`)
without escaping or sanitizing them first, otherwise a crafted image could lead
to cross-site scripting. Use `textContent`, your framework's escaping, or a
sanitizer such as DOMPurify when displaying metadata.

The property names inside a tag value come from the image too, and a tag whose
name is `__proto__` is kept under that name as a regular property, so it does
not replace the prototype of the object holding it. A tag whose name comes from
the image and is the name of an `Object.prototype` method, such as
`hasOwnProperty`, `toString` or `constructor`, is returned under that name with
`_` appended (`hasOwnProperty_`), so it does not hide the method on the result
object or on a group object, and `includeTags` and `excludeTags` match it by
that returned name. The same applies to the property names inside an XMP tag
value (structure members, members of list items and children of `rdf:value`)
and to the keys of an XMP tag's `attributes`. A value parsed from an XMP
`rdf:value` element that holds child elements other than a list is returned as
an object without a prototype. An XMP qualifier in `attributes` that holds
child elements is returned as its element tree, with the element and attribute
names unchanged and kept in objects without a prototype. Such an object has no
inherited methods, and copying it into an object of your own with
`Object.assign` or a deep merge helper without filtering the keys could let a
crafted image replace that object's prototype.

#### Grouping

By default, Exif, IPTC and XMP tags are grouped together. This means that if
e.g. `Orientation` exists in both Exif and XMP, the first value (Exif) will be
overwritten by the second (XMP). If you need to separate between these values,
pass in an options object with the property `expanded` set to `true`:

```javascript
const tags = ExifReader.load(fileBuffer, {expanded: true});
```

#### Filtering tags (includeTags / excludeTags)

You can filter which tags are returned by using `includeTags` and/or
`excludeTags`.

- If `includeTags` is provided, it uses an **include-pattern**: only the groups
  you specify will be included in the output.
- `excludeTags` can be used alone to remove tags/groups while keeping everything
  else.
- If a group is specified in both `includeTags` and `excludeTags`, `excludeTags`
  for that group will be ignored.
- An empty selector array (e.g. `includeTags: { xmp: [] }`) is treated as
  excluding that group. The group will not be returned and ExifReader will skip
  parsing it.
- A group's value can be `true`, an array of selectors, or `false` to leave the
  group out. That is useful with a boolean variable, e.g.
  `includeTags: { exif: true, xmp: includeXmp }`.

**Examples**

Exclude a few tags in the Exif group:

```javascript
const tags = ExifReader.load(fileBuffer, {
    excludeTags: {
        exif: ['MakerNote', 0x9286],
    }
});
```

Only return XMP tags (and exclude everything else):

```javascript
const tags = ExifReader.load(fileBuffer, {
    includeTags: {
        xmp: true,
    }
});
```

**Filtering groups**

The group keys follow the same concept as the output when `expanded: true` is
used. (The `thumbnail` group controls the top-level `thumbnail` value.)

For PNG, filtering is done with the `png` group only. (The `pngFile` and
`pngText` groups exist in `expanded` output today, but `png` is the filtering
key and those groups will be deprecated later.)

| Group key     | Description                                                                   | Supports IDs |
| ------------- | ----------------------------------------------------------------------------- | ------------ |
| `exif`        | Exif tags (including GPS IFD, interoperability).                              | yes          |
| `iptc`        | IPTC tags.                                                                    | yes          |
| `xmp`         | XMP tags.                                                                     | no           |
| `icc`         | ICC profile tags.                                                             | no           |
| `photoshop`   | Photoshop resource tags.                                                      | yes          |
| `makerNotes`  | MakerNote tags (e.g. Canon/Pentax).                                           | yes          |
| `mpf`         | MPF tags.                                                                     | yes          |
| `file`        | JPEG file details, image details of JPEG XL, HEIC/HEIF and AVIF, and `FileType`. | no           |
| `jfif`        | JFIF tags.                                                                    | no           |
| `png`         | PNG header, chunk, and text tags.                                             | no           |
| `riff`        | WebP (RIFF) tags.                                                             | no           |
| `gif`         | GIF tags.                                                                     | no           |
| `gps`         | Computed GPS group (only when `expanded: true`).                              | no           |
| `composite`   | Composite tags (e.g. FieldOfView).                                            | no           |
| `thumbnail`   | Top-level `thumbnail` output.                                                 | no           |

**Important: dependency tags**

Some tags act as pointers or containers to other metadata. Excluding them can
cause other tags or entire groups to disappear. Some important examples:

- `Exif IFD Pointer`, `GPS Info IFD Pointer`, `Interoperability IFD Pointer`
- `IPTC-NAA` (Exif embedded IPTC), `ApplicationNotes` (Exif embedded XMP),
  `ICC_Profile` (Exif embedded ICC)
- `MakerNote` and `Make` (maker note parsing)
- `ImageSourceData` and `PhotoshopSettings` (Photoshop parsing)
- `JPEGInterchangeFormat` and `JPEGInterchangeFormatLength` (thumbnails)

**NOTE:** When using `includeTags`, you **do not** have to list these dependency
tags. ExifReader will automatically include the required pointer/container tags
needed to find and parse the groups you requested. This section mainly matters
when using `excludeTags`.

Note that XMP and ICC tags are parsed from full metadata blocks, so ExifReader
cannot skip parsing individual XMP/ICC tags based on selectors. The returned
output is still filtered.

Filtering removes parsed tags only, not the raw data they were parsed from.
Some tags hold such data, for example `xmp._raw` (with `expanded: true`), the
Exif `ApplicationNotes` and `IPTC-NAA` tags, the MPF `Images`, PNG text tags
and `thumbnail`. When filtering for privacy, list the tags you want in
`includeTags` (by name, not `true`) instead of excluding the ones you do not.

#### Unknown tags

Tags that are unknown, either because they have been excluded by making a custom
build or they are yet to be added into ExifReader, are by default not included
in the output. If you need to see them there is an option that can be passed in:

```javascript
const tags = ExifReader.load(fileBuffer, {includeUnknown: true});
```

If you discover an unknown tag that should be handled by ExifReader, please
reach out by filing an issue.

#### Computed tag values (opt-in)

ExifReader exposes three different values per Exif tag:

- **`value`**: A stable, raw-ish value that mirrors how the tag is stored in the
  file.
- **`description`**: A human-friendly value meant for display.
- **`computed`**: An opt-in, type-aware value. This will often be the same as
  `value` except for RATIONAL/SRATIONAL and ASCII tags.

Enable the `computed` value by passing `computed: true` in the options:

```javascript
const tags = ExifReader.load(fileBuffer, {computed: true});

const make = tags['Make'].computed; // e.g. "Apple"
const xResolution = tags['XResolution'].computed; // e.g. 72
```

`computed` is only added for tags parsed from TIFF IFD structures (Exif/GPS/etc,
including maker notes, MPF, and the Thumbnail IFD). It is not currently added to
XMP/IPTC/ICC tags or PNG text tags.

The `computed` conversion rules are based on the TIFF tag type:

- **ASCII**: If `value` contains a single string, `computed` is that string.
  Otherwise `computed` is a string array.
- **RATIONAL / SRATIONAL**: `computed` is a number (or an array of numbers).
  Division by zero yields `null`.
- **All other types**: `computed` equals `value`.

Note that `computed` may evolve in minor versions as the feature matures. If you
need a value with the strongest stability guarantees, prefer `value`.

#### Read only part of file

If you only want to read part of the image file you can use the `length` option:

```javascript
const tags = await ExifReader.load(filename, {length: 128 * 1024});
```

This will load only the first 128 KiB of the file. This could be useful if you
know the metadata is located at the beginning of the file. Just be aware that
it's common for the metadata to be spread out over a larger area so please try
it out on your set of files to know if it's suitable for your situation.

One thing to look out for is ICC profiles, which are often large. If the profile
does not fit inside the part you read, no ICC tags are returned for it. Use
`length: 'auto'` (see below) if you need the ICC tags without picking a size
yourself.

Note that this option only works when ExifReader handles the loading of the
file. If e.g. an already loaded ArrayBuffer, typed array or Buffer is passed
into ExifReader, the whole file will already have been loaded into memory and
it's too late.
More specifically the length option will work for 1. local files when running
through Node.js, 2. remote files when passing a URL, and 3. browser File objects
(e.g., from form file fields). For remote files accessed through a web browser,
make sure the remote server is either on the same origin (domain) as your script
or that the server is passing correct CORS headers, specifically allowing the
`Range` header. With `length: 'auto'` the server should also list
`Content-Range` in `Access-Control-Expose-Headers`. Without it the browser
hides the file size, so when ExifReader cannot locate the metadata from the
first part (as in a HEIC or AVIF file with the `meta` box near the end), it
reads in doubling steps instead of jumping to the end of the file, which takes
more requests and can end in the 4-iteration fallback described below.

For those inputs a fractional `length` is rounded down, and a `length` that is
not a finite non-negative number or `'auto'` (such as the string `'1024'`,
`NaN`, `Infinity` or a negative number) makes `load()` reject before anything
is read.

#### Read only the metadata bytes (`length: 'auto'`)

When you want to download or store just enough of an image to extract its
metadata, without guessing a fixed `length`, pass `length: 'auto'`:

```javascript
const tags = await ExifReader.load(url, {
    length: 'auto',
    expanded: true,
    includeOffsets: true,
    excludeTags: {mpf: true},  // skip embedded preview; see note below
});

tags.metadataRange.end       // exact byte count needed for the metadata
tags.metadataRange.buffer    // bytes [0, end), sliced from what we read.
                             //   Same kind as the input (ArrayBuffer,
                             //   SharedArrayBuffer or Node Buffer). For a
                             //   typed array or DataView input it is an
                             //   ArrayBuffer (a SharedArrayBuffer when the
                             //   view is over one) holding only the view's
                             //   bytes. Save this to disk to keep only the
                             //   metadata-bearing prefix.
tags.metadataRange.fetched   // bytes actually read. May be greater than
                             //   `end` because the loop reads in fixed-size
                             //   chunks and so may read a little past `end`.
tags.metadataRange.requests  // number of IO calls performed
```

ExifReader fetches an initial 128 KiB prefix and parses it. Only if the
metadata extends further does it issue an HTTP `Range` request (or a
follow-up filesystem read / `File.slice`) for exactly the additional bytes
needed. Most files finish in a single request. HEIC/AVIF files where the
Exif/XMP `iloc` entries point near the end of the file typically take two.

`length: 'auto'` is supported for the four IO inputs:

- URL via browser `fetch` (uses HTTP `Range`)
- URL via Node `http(s)` (uses HTTP `Range`)
- Local file path via Node `fs`
- Browser `File` object via `File.slice`

It is also accepted for in-memory inputs (`ArrayBuffer`, `SharedArrayBuffer`,
Node.js `Buffer`, any other typed array and `DataView`) as a convenience. There
is no IO loop to run in that case, but `metadataRange.buffer` is still attached
as the trimmed slice of what you passed in.

Requirements and caveats:

- `expanded: true` and `includeOffsets: true` are required. Passing
  `length: 'auto'` without them throws a clear error (at runtime, and also a
  type error in TypeScript).
- The return is always a `Promise` because the loop is asynchronous.
- Not supported for plain TIFF or bare JPEG XL codestreams. They have no
  leading metadata container, so the loop has no convergence signal and
  rejects with an error after its first read (at most 128 KiB, one request).
- A WebP file stores Exif and XMP after the image data, so for a WebP with
  metadata `length: 'auto'` reads the whole file, in at most two requests. The
  same goes for an AVIF or HEIC file whose metadata lies after the image data.
- A PNG file can store text, Exif and XMP chunks after the image data, and
  only IEND, its last chunk, shows that none follow, so `length: 'auto'`
  reads a PNG whole, usually in two requests.
- For WebP, `length: 'auto'` looks for metadata up to the end the RIFF
  header declares, which takes at most two requests when that end is the
  end of the file. It can miss a chunk past that end, from a writer that
  appended it without updating the RIFF size. A full read finds such a
  chunk.
- If the loop fails to converge in 4 iterations (very rare, defensive
  bound for unknown-size HTTP responses or files whose parsers can't
  bootstrap from a small prefix), ExifReader reads the rest of the file
  and emits a single `console.warn`. Correctness is preserved. The
  bandwidth savings are forfeit.

**Why `excludeTags: {mpf: true}` is in the example.** Most modern phone
cameras (and many DSLRs) emit JPEGs with a Multi-Picture-Format sub-image
preview embedded a few MB into the file. Without `excludeTags: {mpf:
true}` ExifReader treats those sub-images as part of the metadata range,
so `metadataRange.end` lands near EOF and `length: 'auto'` ends up
reading most of the file anyway. On a corpus of about 1.5 GiB of phone
photos this single option took `length: 'auto'` from a ~17% slowdown vs
a regular full read to a **6× speedup with 98% of bytes saved**. The
regular `tags.exif`, `tags.xmp`, `tags.icc`, `tags.gps` and the rest are
unaffected. Drop the option only if you actually need the
`tags.mpf.Images` array.

#### Locating metadata in the file (`includeOffsets`)

Pass `includeOffsets: true` together with `expanded: true` to learn where in
the file the metadata sits. Useful for persisting only the metadata-bearing
prefix of an image rather than the whole file. The resulting slice is enough
for re-extracting metadata with ExifReader, not for opening the slice as an
image.

```javascript
const tags = ExifReader.load(fileBuffer, {expanded: true, includeOffsets: true});

tags.metadataRange.start    // lowest block start (informational, can be deep
                            //   into the file for HEIC/AVIF; do NOT use as a
                            //   slice boundary, always slice from 0)
tags.metadataRange.end      // exclusive end. Store bytes 0..end to keep all metadata
tags.metadataRange.complete // false when the input was truncated before all metadata
tags.metadataRange.blocks   // [{type, start, end}, ...] sorted by start
```

Offsets are byte indices into the data you passed in. `metadataRange` is
attached only when both `expanded: true` and `includeOffsets: true` are set,
so default and flat-mode output are unchanged.

Block `type` reuses the filtering-group vocabulary (`exif`, `iptc`, `xmp`,
`icc`, `mpf`, `jfif`, `file`, `png`, `riff`, `gif`), plus `mpfImage` for the
sub-images of an MPF Multi-Picture JPEG. The same type may appear more than
once (multi-chunk ICC, extended XMP), one entry per physical container.
ExifReader records at most 4,096 of the containers it finds while scanning
the file; in a file with more, the last one recorded keeps its own type and is
widened to cover all the rest, so `start`, `end` and the `0..end` slice still
cover every metadata byte. `mpfImage` blocks come on top of these.

Typical workflow:

```javascript
const headChunk = await fetchFirstNBytes(url, 256 * 1024);
const tags = ExifReader.load(headChunk, {expanded: true, includeOffsets: true});

if (!tags.metadataRange.complete) {
    // 256 KiB was not enough, fetch more
} else {
    const minimalSlice = headChunk.slice(0, tags.metadataRange.end);
    await uploadMetadata(minimalSlice);
}
```

Notes and limitations:

- Not supported for plain TIFF or bare JPEG XL codestreams (no leading
  metadata container). `metadataRange` is omitted in both cases.
- For JPEG XL containers, blocks cover the `Exif` and `xml ` boxes but not
  the `jxlc`/`jxlp` codestream box (encoded image data, not metadata).
- `complete: true` means ExifReader did not detect truncation. For JPEG and
  PNG it observed `SOS` or `IEND`, for standalone XMP it observed an
  `<?xpacket end=?>`, `</x:xmpmeta>` or `</x:xapmeta>` token, for WebP it
  walked the chunks up to the end the RIFF header declares or the VP8X chunk
  declares no Exif or XMP. For other formats it is
  best-effort, a buffer ending cleanly between metadata segments can still
  report `complete: true`. Non-standard trailers (JPEG-XT, post-SOS markers)
  are never detected. Note the converse: re-parsing a slice produced by
  `buffer.slice(0, metadataRange.end)` may report `complete: false` for
  JPEG/PNG/WebP even though every metadata segment is intact, because the
  slice ends before `SOS`/`IEND` or before the end the RIFF header
  declares. The block list and `tags.exif` etc. are still complete in that
  case.
- For a PNG whose chunk walk does not reach IEND (a cut file, or a chunk
  whose length runs past the end of the file), `metadataRange.end` is
  `Infinity` and `complete` is false, because metadata chunks can follow the
  image data up to the end of the file.
- `blocks` can be empty: when the data ends before the first block but the
  format tells how far metadata can follow, `start` is 0, `complete` is false
  and `end` says how far to read.
- Only the metadata segments ExifReader actively parses are present in
  `blocks`. JPEG segments ExifReader does not currently extract tags from
  (APP3-APP12, `COM` comments, JPEG-XT extensions) do not appear and are
  not guaranteed to be preserved by a `0..end` slice. The slice is
  enough to re-extract everything ExifReader itself reads, not to
  preserve every byte a third-party tool might care about.
- For HEIC/AVIF, metadata can sit near the end of the file, so
  `metadataRange.end` often lands close to the file size and trimming
  saves little. The `icc` block here covers just the ICC profile bytes;
  for JPEG/PNG/WebP it covers the full container wrapper.
- For MPF JPEGs, sub-images appear as `mpfImage` blocks and push `end`
  toward the file size. If MPF parsing is suppressed by a tag filter (any
  `excludeTags: {mpf: ...}` or `includeTags` that does not include `mpf`),
  the `mpfImage` blocks are not emitted and `metadataRange.end` shrinks.
  The parent `mpf` segment block always remains, since it is a real
  metadata segment found during the header scan.
- Offsets come from length fields in the file. Treat `metadataRange.end`
  and `block.end` as untrusted input. Clamp to your buffer length before
  slicing, allocating, or issuing remote range requests.

#### Asynchronous tags

Some tags need to be parsed asynchronously. Currently this is the case for some
PNG tags (compressed tags in zTXt, iTXt, and iCCP chunks) and JPEG XL files with
Brotli-compressed metadata (very common). To enable this, either use the
asynchronous API mentioned above or pass in `async: true` in the options
parameter:

```javascript
const tags = await ExifReader.load(file);
// or
const tags = await ExifReader.load(fileBuffer, {async: true});
```

For the compressed PNG tags to work, the environment needs to support the
[Compression Streams API](https://developer.mozilla.org/en-US/docs/Web/API/Compression_Streams_API#browser_compatibility).
Most modern browsers support deflate decompression through this API.

For JPEG XL Brotli decompression, Firefox, Safari, and Node.js have built-in
support through the Compression Streams API. Chrome does not currently support
Brotli in its Compression Streams API (April 2026). For environments without
built-in Brotli support, you can provide a custom decompression function via the
`decompress` option (see below).

The reason for having an option to enable asynchronous parsing is to not break
backwards compatibility. This will probably be the default in the next major
version.

#### Custom decompression

You can provide custom decompression functions for Brotli and/or deflate via the
`decompress` option. This is useful for JPEG XL files with Brotli-compressed
metadata in environments that don't have built-in Brotli support (e.g. Chrome),
or to override the built-in deflate decompression for PNG files. The custom
functions take a `Uint8Array` of compressed data and should return a
`Uint8Array` or `ArrayBuffer` with the decompressed data (or a `Promise` that
resolves to one).

Each function also receives a second argument, `{maxOutputLength}`: the most
bytes it may produce for this block. That is one more than what is left of the
`maxDecompressedSize` total for this `load()` call, so that a result cut off
there still shows the block went over, and at most 1 GiB. The function has to
stop there itself, since ExifReader can only check the result after the
function returns.
A function that stops by throwing an error whose `code` is
`'ERR_BUFFER_TOO_LARGE'`, as Node's `zlib` does, counts as going over the total
(see [Limiting decompressed metadata size](#limiting-decompressed-metadata-size));
any other error skips that block. Wrap a library function in an arrow
function that passes on only what it understands instead of passing the library
function itself, since its own second parameter may mean something else.

```javascript
const tags = await ExifReader.load(file, {
    async: true,
    decompress: {
        brotli: async (compressedData, {maxOutputLength}) => myBrotliDecompress(compressedData, maxOutputLength),
    }
});
```

If a custom function is provided for a compression type, it takes priority over
the built-in Compression Streams API. If not provided, the library falls back to
the Compression Streams API when available.

In Node, `zlib` takes the limit directly:

```javascript
import zlib from 'node:zlib';

const tags = await ExifReader.load(file, {
    async: true,
    decompress: {
        deflate: (data, {maxOutputLength}) => zlib.inflateSync(data, {maxOutputLength}),
        brotli: (data, {maxOutputLength}) => zlib.brotliDecompressSync(data, {maxOutputLength}),
    }
});
```

A lightweight browser-compatible Brotli decompression library is
[brotli-dec-wasm](https://www.npmjs.com/package/brotli-dec-wasm), though it is
not widely used. A more popular alternative is
[brotli-wasm](https://www.npmjs.com/package/brotli-wasm), but it&apos;s also
larger:

```javascript
import brotliPromise from 'brotli-wasm';
const brotli = await brotliPromise;

const tags = await ExifReader.load(file, {
    async: true,
    decompress: {
        brotli: async (data) => brotli.decompress(data),
    }
});
```

As written, this example does not pass `maxOutputLength` on, so a crafted file
can make it allocate beyond the limit before ExifReader sees the result.

#### Limiting decompressed metadata size

To avoid excessive memory use from pathological compressed inputs, ExifReader
caps the total decompressed size of the compressed metadata blocks in a file.
The limit covers all blocks decompressed in one `load()` call together, not
each block on its own. The default limit is 128 MiB, which is well above any
realistic legitimate value. You can override it via the `maxDecompressedSize`
field on the `decompress` option (in bytes):

```javascript
const tags = await ExifReader.load(file, {
    async: true,
    decompress: {
        maxDecompressedSize: 16 * 1024 * 1024 // 16 MiB
    }
});
```

If a compressed block would take the total beyond the limit, that block and
every later compressed block are skipped, one warning is logged via
`console.warn`, and the rest of the tags are returned as usual. Blocks that
are decompressed at the same time, such as several PNG text chunks, can all be
skipped when together they go beyond the limit. The built-in Compression
Streams paths stop at the limit. A custom `brotli`/`deflate` function receives
its limit as `maxOutputLength` and has to stop there itself, because
ExifReader can only check its result after it returns. With `length: 'auto'`,
each read attempt parses the bytes fetched so far and has its own total.

With `async: true`, ExifReader decompresses at most the first 255 compressed
PNG text chunks (zTXt and compressed iTXt) of a file and skips later ones.
Uncompressed text chunks are not limited.

#### Parsing XMP tags when not in a DOM environment

When using for example Node.js or a web worker, there is no native
[`DOMParser`](https://developer.mozilla.org/en-US/docs/Web/API/DOMParser)
available for parsing the XML used in XMP. In this case – and if XMP support is
important to you – you can pass in a third-party parser to ExifReader. The
parser needs to have a `parseFromString` method with the same API as the
[`parseFromString` from the DOMParser Web
API](https://developer.mozilla.org/en-US/docs/Web/API/DOMParser/parseFromString).

Use [`xmldom`](https://www.npmjs.com/package/@xmldom/xmldom) 0.9.12 or later.
ExifReader limits how deeply XMP elements can nest and how many markup nodes a
packet can have, and it checks those limits the way `xmldom` reads markup.
Older versions of `xmldom` read some markup differently, well-formed markup
included, so with them a crafted file can get past the limits and make parsing
slow.

[`linkedom`](https://www.npmjs.com/package/linkedom) also parses XMP correctly,
but use it only for files you trust. ExifReader's limits do not hold with it: a
crafted 1 MB file can block parsing for about a minute, and a larger one for
longer. `linkedom` can also get stuck on some XML (see below). Other parsers
may work if they follow the spec, with the same caveat.

Here is an example using `xmldom`:

```javascript
import {DOMParser, onErrorStopParsing} from '@xmldom/xmldom';
// ...
const tags = ExifReader.load(fileBuffer, {domParser: new DOMParser({onError: onErrorStopParsing})});
```

The `onError` option is needed to avoid a [seemingly infinite loop for some
XMLs](https://github.com/xmldom/xmldom/issues/501). Unfortunately `linkedom` has
the same problem but does not have this option and will therefore get stuck on
these XMLs. If this happens to you, switch to `xmldom` and pass in the `onError`
option. (NOTE: The native `DOMParser` that a web browser uses does not seem to
have this issue.)

ExifReader skips an XMP packet that has a DOCTYPE or another markup
declaration, since a parser such as a browser's native `DOMParser` can expand
the entities declared in a DOCTYPE into markup the limits do not see.

If you pass no `domParser` and there is no global `DOMParser`, the built file
`dist/exif-reader.js`, which `import` and `require` of `exifreader` give in
Node, tries to load `@xmldom/xmldom` itself. It then skips XMP, with a warning,
if the copy it finds is older than 0.9.12 or its version cannot be read. That
copy can be the one at the top of your `node_modules` instead of ExifReader's
own, for example when ExifReader is installed without optional dependencies, or
when an npm override, a Yarn resolution or a pnpm override pins
`@xmldom/xmldom` below 0.9.12. Install `@xmldom/xmldom` 0.9.12 or later, or
pass a parser in the `domParser` option. The ES module source
(`src/exif-reader.js`), which `exifreader/src/exif-reader` and
[some bundlers](#configure-a-custom-build) give, loads no parser itself unless
webpack builds it for Node. Where there is no global `DOMParser`, such as in
Node or a web worker, pass it a parser in the `domParser` option, or it skips
XMP with a warning.

#### Using React Native

React Native 0.79 and later (Metro 0.82 and later) resolve the subpaths of the
[composable API](#composable-api), so you can import `exifreader/core` and the
other subpaths directly and pass the same buffer as below to
`await reader.load(fileBuffer)`. React Native has no `DOMParser`, so a reader
with `xmp` needs a parser passed to `createReader` in its `domParser` key (see
[Parsing XMP tags when not in a DOM
environment](#parsing-xmp-tags-when-not-in-a-dom-environment)).

Metro does not tree shake, so it loads every format and group the imported
subpaths reference. Under Metro 0.88, a reader of JPEG files with `gps` and two
tags is over 230 KiB raw and 60 KiB gzip. That is still smaller than the
default entry under Metro (over 250 KiB and 75 KiB), but esbuild bundles the
one-tag `Single tags` example of the [composable API](#composable-api) to about
39 KiB and 13 KiB.

With the default entry, or an older Metro, import ExifReader like this:

```javascript
import ExifReader from './node_modules/exifreader/src/exif-reader.js';
```

Make sure to update the path to point to where your `node_modules` is located.

For local files on the device you need to load the file yourself first, then
pass in the buffer to ExifReader. Here is a template from user @hungdev:

```javascript
import RNFS from 'react-native-fs';
import {decode} from 'base64-arraybuffer';
import ExifReader from 'exifreader';

const b64Buffer = await RNFS.readFile('YOUR IMAGE URI', 'base64') // Where the URI looks like this: "file:///path/to/image/IMG_0123.HEIC"
const fileBuffer = decode(b64Buffer)
const tags = ExifReader.load(fileBuffer, {expanded: true});
```

If you're having trouble getting the GPS location, see [this comment and
thread](https://github.com/mattiasw/ExifReader/issues/177#issuecomment-1172228225)
and the [GPS section below](#gps) for more details.

### GPS

If `expanded: true` is specified in the options, there will be a `gps` group.
This group currently contains `Latitude`, `Longitude`, and `Altitude` which will
be negative for values that are south of the equator, west of the IRM, or below
sealevel. These are often more convenient values for regular use. For some
elaboration or if you need the original values, see [Notes](#notes) below.

If you're having trouble getting the GPS values on Android (and possibly also
IOS) and are using a `type="file"` input to upload the image, make sure you are
**not** setting `accept="image/*"` on the input element. Apparently
setting the `accept` attribute to this value [will strip the GPS
values](https://github.com/mattiasw/ExifReader/issues/378#issuecomment-2302705983).

### Using the thumbnail

The thumbnail and its details will be accessible through `tags['thumbnail']`.
There is information about e.g. width and height, and the thumbnail image data
is stored in `tags['thumbnail'].image`.

How you use it is going to depend on your environment. For a web browser you can
either use the raw byte data in `tags['thumbnail'].image` and use it the way you
want, or you can use the helper property `tags['thumbnail'].base64` that is a
base64 representation of the image. It can be used for a data URI like this:

```javascript
const tags = ExifReader.load(fileBuffer);
imageElement.src = 'data:image/jpg;base64,' + tags['thumbnail'].base64;
```

If you're using node, you can store it as a new file like this:

```javascript
const fs = require('fs');
const tags = ExifReader.load(fileBuffer);
fs.writeFileSync('/path/to/new/thumbnail.jpg', Buffer.from(tags['thumbnail'].image));
```

On `ExifReader.load` and `loadView`, `tags['Thumbnail']` is the old name of the
same value and is removed in v5. Until then it is the one that `Object.keys` and
`JSON.stringify` list, since `thumbnail` is not enumerable there, so a copy of
the result (spread, `Object.assign`, `structuredClone` or a JSON round trip)
keeps only `Thumbnail`. When a file has a PNG text or XMP tag named
`thumbnail`, that tag keeps the key in the flat result, so code that has to
handle such files reads `Thumbnail` until v5. A reader from the
[composable API](#composable-api) returns only `thumbnail`.

See the [examples site](https://mattiasw.github.io/ExifReader/) for more
details.

### Optimizing build size

#### Composable API

Import only the formats, groups and tags you read, and your bundler leaves out
the rest.

**Whole groups.** This reader reads the Exif and XMP tags of JPEG and HEIC
files:

```javascript
import {createReader} from 'exifreader/core';
import {jpeg, heic} from 'exifreader/formats';
import {exif, xmp} from 'exifreader/groups';

const reader = createReader({formats: [jpeg, heic], groups: [exif, xmp]});
const tags = await reader.load(file);
```

**Single tags.** This one reads only the date and the GPS position of JPEG
files:

```javascript
import {createReader} from 'exifreader/core';
import {jpeg} from 'exifreader/formats';
import {gps} from 'exifreader/groups';
import {DateTimeOriginal} from 'exifreader/tags/exif';

const reader = createReader({formats: [jpeg], groups: [gps], tags: [DateTimeOriginal]});
const tags = await reader.load(file);
// tags.exif.DateTimeOriginal, tags.gps.Latitude, tags.gps.Longitude
```

The output is grouped, since a reader is built from groups. `expanded: false`
gives flat output, for code that moves over from `ExifReader.load` (see
[Migrating to the composable API](#migrating-to-the-composable-api) for what
differs). In flat output the name `thumbnail` is reserved for the
thumbnail, so a PNG text or XMP tag of that name is read from the grouped
output (`tags.png.thumbnail`, `tags.xmp.thumbnail`). `tags.gps` (`Latitude`,
`Longitude` and `Altitude`) is only in the grouped output. In a flat load, `gps`
therefore adds no GPS values at all: a reader composed with `gps` alone returns
only the `file` and `jfif` tags for a JPEG file. For GPS values in flat output,
import `GPSLatitude`, `GPSLatitudeRef`, `GPSLongitude`, `GPSLongitudeRef`,
`GPSAltitude` and `GPSAltitudeRef` from `exifreader/tags/exif` and pass them in
`tags`. A flat load then has `GPSLatitude` with its unsigned decimal
description, and the `Ref` tags carry the hemisphere and whether the altitude is
below sea level (see [Notes](#notes) and the [GPS section](#gps)).

A group or tag the file does not hold is absent from the result, so
`tags.exif?.DateTimeOriginal?.description` covers every case.

**What a group brings.** Each group reads the Exif tags it needs: `gps` the six
GPS tags its values come from, `xmp` `ApplicationNotes`, `iptc` `IPTC-NAA`,
`icc` `ICC_Profile`, `photoshop` `ImageSourceData` and `PhotoshopSettings`,
`makerNotes`, `canon`, `pentax` and a decoder from `createMakerNoteDecoder`
`MakerNote`, `Make` and `Model`, `thumbnail` `JPEGInterchangeFormat` and
`JPEGInterchangeFormatLength`, and `composite` the focal length and pixel
dimension tags it computes its values from. The reader
reads those tags but returns them only when they are also in `tags` or the
whole `exif` group is composed: with `makerNotes`, for example, add `Make` to
`tags` to get `exif.Make`. A format brings its own tags: every format gives
`file` (`FileType`, and the image details where the format has them), and
`jpeg` adds `jfif`, `png` adds `png`, `webp` adds `riff` and `gif` adds `gif`.
The grouped output of a composed reader has `png` alone, which holds every tag
of `pngFile` and `pngText`, not those two groups.

**Tags.** `tags` takes Exif and IPTC tags, imported from `exifreader/tags/exif`
and `exifreader/tags/iptc`. With `iptc` not in `groups`, a reader composed with
IPTC tags returns only those, and it reads the block's `Coded Character Set`
for the text encoding even when that tag is not in `tags`. MPF tags come only
with the whole `mpf` group. Three IPTC tags come only with the whole `iptc`
group: `ObjectData Preview File Format` and `Record 2 destination` (dataset
2:200), whose name depends on the length of the value, so no import can select
it, and `ObjectData Preview File Format Version` (2:201), whose description is
read from dataset 2:200. A tag's import name differs from its key in the result
when its name has characters a JavaScript name cannot hold, so `ByLine` is read
as `tags.iptc['By-line']` and `SubLocation` as `tags.iptc['Sub-location']`.
The keys in the result are the same as in `ExifReader.load`.
On a composed reader, a repeatable IPTC dataset such as `Keywords` is always an
array of tag objects, also when the file holds it once. In the flat output an
XMP tag of the same name replaces it, as it does in `ExifReader.load`.

**Subpaths.**

| Subpath | Exports |
|---|---|
| `exifreader/core` | `createReader`, `errors` (`UnsupportedFormatError`), `tagFilter` |
| `exifreader/formats` | `tiff`, `jpeg`, `png`, `heic`, `avif`, `jxl`, `webp`, `gif`, `xml` (XMP sidecar files; returns only `FileType` without `xmp` in `groups`), `allFormats` |
| `exifreader/groups` | `exif`, `iptc`, `xmp`, `icc`, `photoshop`, `mpf`, `makerNotes`, `canon`, `pentax`, `gps`, `composite`, `thumbnail`, `allGroups`, `createMakerNoteDecoder` |
| `exifreader/io` | `loadFromUrl`, `loadFromFile` (see **Reading a URL or a file**) |
| `exifreader/tags/exif`, `exifreader/tags/iptc` | One export per tag, named after the tag with every character that cannot be in a JavaScript name removed and the letter after it upper-cased (`By-line` becomes `ByLine`, `GPS Info IFD Pointer` becomes `GPSInfoIFDPointer`) |

`makerNotes` holds every maker note decoder and grows with new releases.
`canon` and `pentax` hold one each.

Pass these values as they are imported, and a maker note decoder of your own as
`createMakerNoteDecoder` returns it. A copy or an altered copy of a format,
group or tag is not supported.

**Maker note decoders.** `createMakerNoteDecoder` from `exifreader/groups`
makes a decoder for a maker note that `canon` and `pentax` do not read. Pass it
in `groups` like them:

```javascript
import {createReader} from 'exifreader/core';
import {jpeg, tiff} from 'exifreader/formats';
import {createMakerNoteDecoder} from 'exifreader/groups';

// A made-up camera whose maker note starts with a 16-bit version number.
const exampleCam = createMakerNoteDecoder({
    matches: ({make, bytes}) => make === 'ExampleCam' && bytes.length >= 2,
    read: ({tiffView, tiffHeaderOffset, makerNoteOffset, byteOrder}) => {
        const version = tiffView.getUint16(tiffHeaderOffset + makerNoteOffset, byteOrder === 0x4949);
        return {ExampleVersion: {value: version, description: `Version ${version}`}};
    },
});

const reader = createReader({formats: [jpeg, tiff], groups: [exampleCam]});
const tags = await reader.load(file);
// tags.makerNotes.ExampleVersion
```

`createMakerNoteDecoder` takes an object with two functions and nothing else:

- `matches({make, model, bytes})` returns `true` to claim the maker note. It
  must be synchronous and cheap. `make` and `model` are the first string of the
  `Make` and `Model` tags, or `undefined`. A tag that `excludeTags` leaves out
  is `undefined` here too. `bytes` is the `MakerNote` value as an array of
  numbers from 0 to 255, empty when the value holds anything else, such as
  text. Leave it unchanged: later decoders and the returned `MakerNote` tag
  share it. A `matches` that throws counts as no match.
- `read({tiffView, tiffHeaderOffset, makerNoteOffset, byteOrder, context})`
  returns the tags, an object of `{Name: {value, description}}`, or a Promise
  of one. `tiffView` is the `DataView` the TIFF data was found in, often the
  whole file, with the TIFF header at byte `tiffHeaderOffset`. The maker note
  starts at byte `tiffHeaderOffset + makerNoteOffset`, and offsets inside an
  IFD-style maker note usually count from the TIFF header. `byteOrder` is
  `0x4949` (`II`, little-endian) or `0x4d4d` (`MM`, big-endian), so
  `tiffView.getUint16(offset, byteOrder === 0x4949)` reads in the file's
  order. `context.includeUnknown` and `context.computed` are the load's
  options of those names.

Both functions are called without a `this`. Each tag keeps its `value`,
`description`, a numeric `id` and `computed`; entries that are not objects are
left out, and a name such as `constructor` gets `_` appended, as for names read
from a file. `includeTags` and `excludeTags` apply to `makerNotes`. A `read`
that throws, or a Promise from it that rejects, leaves the maker note out, and
the rest of the file still loads. The bytes come from the file, so check each
offset and count read from them before using it.

Decoders from `createMakerNoteDecoder` are tried first, in the order of
`groups`, then `canon` and `pentax`, so a decoder of your own can take over a
make the built-in ones read. A reader composed with only a decoder of your own
returns only that decoder's tags under `makerNotes`. The first decoder that
matches reads the maker note alone, so a decoder that also wants the tags
`canon` or `pentax` read has to read them itself.

**Everything.** `createReader({formats: allFormats, groups: allGroups})` reads
everything (`allGroups` has `makerNotes`, not `canon` or `pentax`). Filtering
these arrays skips parsing but does not shrink the bundle, since the bundler
cannot see which entries you keep. Import by name instead. Composing `heic`
without `avif` saves little (under 0.1 KiB).

**Loading.** `reader.load` takes the image bytes or a `Blob` or `File`, and
the two functions of `exifreader/io` read a URL or a file with a reader:

| You have | Call |
|---|---|
| A `File` from `<input type="file">` | `reader.load(file)`; for the first n bytes, `reader.load(file.slice(0, n))` |
| A path or a `file:` URL in Node, Bun or Deno | `loadFromFile(reader, path)` (Node 22.17 or later on Node 22, or Node 24 or later); or `reader.load(await readFile(path))` (`readFile` from `node:fs/promises`); in Bun, `reader.load(Bun.file(path))` |
| An http, https or blob: URL | `loadFromUrl(reader, url, {fetch})` (`fetch` is optional); or `reader.load(await (await fetch(url)).arrayBuffer())` |
| A URL in a worker runtime (Cloudflare Workers and the like) | `loadFromUrl(reader, url)`; `loadFromFile` rejects there with `Node file system support is not available.` |
| A `Response` | `reader.load(await response.arrayBuffer())` |
| A `ReadableStream` | `reader.load(await new Response(stream).arrayBuffer())` |
| Bytes: an `ArrayBuffer`, `SharedArrayBuffer`, `DataView`, typed array such as `Uint8Array`, or Node `Buffer` | `reader.load(bytes)` |

`reader.load` always returns a Promise and never throws: every failure is a
rejection. It does not take strings or URLs, and it has no `length` or `async`
option (both reject). Passing `domParser` or `decompress` to `reader.load`
rejects too, as both go to `createReader`. The options it takes are `expanded`,
`includeUnknown`, `computed`, `includeOffsets`, `includeTags` and `excludeTags`;
the first four take only `true`, `false` or `undefined`, and any other value
rejects.
`expanded: false` gives the flat output, and `includeOffsets` needs no
`expanded` (it does nothing with `expanded: false`).

**Reading a URL or a file (`exifreader/io`).** `reader.load` never turns a
string into a request or a file read. The two functions of `exifreader/io` do,
and take the reader first:

```javascript
import {createReader} from 'exifreader/core';
import {jpeg, heic} from 'exifreader/formats';
import {exif} from 'exifreader/groups';
import {loadFromUrl, loadFromFile} from 'exifreader/io';

const reader = createReader({formats: [jpeg, heic], groups: [exif]});
const fromUrl = await loadFromUrl(reader, 'https://example.com/image.jpg');
const fromFile = await loadFromFile(reader, '/path/to/image.jpg');
```

`loadFromUrl(reader, url, options)` takes a string or a `URL`, resolved as
`fetch` resolves it (in a browser against the page's URL). It fetches http,
https and blob: URLs and decodes data: URLs itself. A file: URL rejects:
read it with `loadFromFile`, as a `URL` object (`new URL(url)`), since a string
there is a path. `loadFromFile(reader, path, options)` takes a path as `node:fs`
reads it, or a file: `URL`, and reads it with `fs.openAsBlob`, so it needs
Node 22.17 or later on Node 22, or Node 24 or later.

Both take the options of `reader.load`, plus `length`, and `loadFromUrl` also
takes `fetch` and `maxBytes` (both below). They return a Promise of
what `reader.load` returns: grouped output by default, flat with
`expanded: false`. They never throw; every failure is a rejection. `reader.load`
checks its own options after the bytes are read, so an option it does not take
rejects only then.

- Without `length`, or with `length: null`, the whole file is read.
- `length: n`, a finite number of 0 or more, reads the first n bytes (rounded
  down). A data: URL is decoded and parsed whole whatever `length` says.
- `length: 'auto'` reads only as much of the file as its metadata needs, as in
  [`ExifReader.load`](#read-only-the-metadata-bytes-length-auto). It needs
  `includeOffsets: true`, and `expanded` left out or `true`. The result's
  `metadataRange` then also has `buffer` (an `ArrayBuffer` of the bytes up to
  `metadataRange.end`), `fetched` and `requests`.

`loadFromUrl` reads at most `maxBytes` bytes from a server with
`length: 'auto'` or without `length`: 134217728 (128 MiB) unless you pass
another non-negative integer, or `Infinity` for no limit. Without `length` it
rejects when the file is larger. With `length: 'auto'` it looks for the
metadata in those bytes: it rejects when it would have to read past them, or,
when its last request stops there, resolves with what they give
(`metadataRange.complete` is then false if the metadata runs past them). A
numeric `length` is its own limit, and a data: URL or a file has no limit beyond
what you pass. Where the response body is not a stream (a `fetch` option whose
response has no `body.getReader`), the whole body is read before the rejection.

In Node 20 and 22, `fetch` answers each ranged read of a blob: URL with one
byte too few, so there `length: n` reads one byte less of a blob: URL and
`length: 'auto'` can reject. Read a blob: URL whole in those versions, or pass
the `Blob` itself to `reader.load`.

**Validate what you did not choose.** `loadFromUrl` fetches any http, https or
blob: URL it gets, as `fetch(url)` would, and refuses no host, so an
application must validate URLs it did not choose. In the same way,
`loadFromFile` reads any path `node:fs` can read (`..`, absolute paths,
symbolic links and, on Windows, network paths such as `\\server\share\a.jpg`
or `new URL('file://server/share/a.jpg')` included), so an application must
validate paths it did not choose.

The `fetch` option of `loadFromUrl` is a function called as
`fetch(url, init)` for every request, never for a data: URL; without it the
global `fetch` is used. It is where such a check goes. This wrapper allows only
some host names and refuses redirects (which could lead to another host):

```javascript
const allowedHosts = ['images.example.com', 'cdn.example.com'];

function fetchAllowedHosts(url, init) {
    if (!allowedHosts.includes(new URL(url).hostname)) {
        return Promise.reject(new Error(`Host not allowed: ${url}`));
    }
    return fetch(url, {...init, redirect: 'error'});
}

const tags = await loadFromUrl(reader, url, {fetch: fetchAllowedHosts, length: 'auto', includeOffsets: true});
```

Pass `init` on as above. If you set headers of your own, merge `init.headers`
into them (`headers: {...init.headers, ...yours}`): replacing them drops the
`Range` header, and each read of `length: 'auto'` then starts again from the
first byte of the file, without an error. A host name allowlist does not see
what the name resolves to, so an allowed name that resolves to a private
address still passes it.

`loadFromUrl` has no timeout of its own: while a server keeps a response open,
its Promise stays pending. Pass a signal in the wrapper to set one, for example
`fetch(url, {...init, signal: AbortSignal.timeout(10000)})`.

In Node, the IP address a request connects to can be checked with
[node-fetch](https://github.com/node-fetch/node-fetch) and
[request-filtering-agent](https://github.com/azu/request-filtering-agent),
which by default refuses a connection to a private or meta IP address (such as
`10.0.0.1` or `0.0.0.0`), checked after the DNS lookup:

```javascript
import nodeFetch from 'node-fetch';
import {RequestFilteringHttpAgent, RequestFilteringHttpsAgent} from 'request-filtering-agent';

const httpAgent = new RequestFilteringHttpAgent();
const httpsAgent = new RequestFilteringHttpsAgent();
// A function of the URL, so a redirect to the other protocol is filtered too.
const agent = (parsedUrl) => (parsedUrl.protocol === 'http:' ? httpAgent : httpsAgent);

const tags = await loadFromUrl(reader, url, {fetch: (requestUrl, init) => nodeFetch(requestUrl, {...init, agent})});
```

request-filtering-agent does not work with Node's built-in `fetch`, since that
`fetch` (undici) ignores `agent`. A `fetch` whose `Response` body is not a web
`ReadableStream`, such as node-fetch's Node stream, makes `length: n` read the
whole body and then cut it.

**Errors.** Input that no composed format recognizes rejects with
`UnsupportedFormatError`, so a reader of JPEG files only rejects a PNG file
that way. The message names the formats of the reader in detection order: the
JPEG-only reader below rejects with `reader.load: none of this reader's formats
(jpeg) recognizes the input: it is in another format or is not an image`. Check
for it with `error instanceof errors.UnsupportedFormatError`,
using the `errors` of the entry the reader came from (`exifreader/core` for
`createReader`, `ExifReader.errors` for the default entry, which under Node is
the bundled `dist` file with its own copy of the class), or with
`error.name === 'UnsupportedFormatError'`:

```javascript
import {createReader, errors} from 'exifreader/core';
import {jpeg} from 'exifreader/formats';
import {exif} from 'exifreader/groups';

const reader = createReader({formats: [jpeg], groups: [exif]});
try {
    const tags = await reader.load(file);
} catch (error) {
    if (error instanceof errors.UnsupportedFormatError) {
        // Not a JPEG file.
    }
}
```

**XMP outside browsers.** Node, Bun, Deno, web workers and React Native have no
`DOMParser`. With `xmp` composed, pass one to `createReader` in its `domParser`
key (see [Parsing XMP tags when not in a DOM
environment](#parsing-xmp-tags-when-not-in-a-dom-environment)):

```javascript
import {createReader} from 'exifreader/core';
import {jpeg} from 'exifreader/formats';
import {xmp} from 'exifreader/groups';
import {DOMParser, onErrorStopParsing} from '@xmldom/xmldom';

const reader = createReader({formats: [jpeg], groups: [xmp], domParser: new DOMParser({onError: onErrorStopParsing})});
const tags = await reader.load(data);
```

Without one, `reader.load` rejects with a message naming `domParser`. The check
runs at load, so creating the reader where there is no `DOMParser`, such as
during server rendering, does not throw. A composed reader never loads
`@xmldom/xmldom` by itself.

**Decompression.** Custom Brotli or deflate functions and `maxDecompressedSize`
go to `createReader` in its `decompress` key, the object that [Custom
decompression](#custom-decompression) and [Limiting decompressed metadata
size](#limiting-decompressed-metadata-size) describe for `ExifReader.load`. The
limit applies to each `reader.load` call on its own:

```javascript
import zlib from 'node:zlib';
import {createReader} from 'exifreader/core';
import {jxl} from 'exifreader/formats';
import {exif} from 'exifreader/groups';

const reader = createReader({
    formats: [jxl],
    groups: [exif],
    decompress: {
        brotli: (data, {maxOutputLength}) => zlib.brotliDecompressSync(data, {maxOutputLength}),
        maxDecompressedSize: 16 * 1024 * 1024
    }
});
```

**Filtering.** `includeTags` and `excludeTags` need `tagFilter`, imported from
`exifreader/core`, in `createReader`. Without it, `reader.load` rejects with a
message naming the option. With it, `reader.load` also rejects an option that
is not an object keyed by group, a key that is not a group (a misspelt one such
as `exiff`), and a group value other than `true`, `false` or an array of tag
names or ids. A group the reader does not compose is not an error: it is absent
from the result. The options narrow what the reader composes and never
add to it. See [Filtering tags](#filtering-tags-includetags--excludetags) for
their shapes.

```javascript
import {createReader, tagFilter} from 'exifreader/core';
import {jpeg} from 'exifreader/formats';
import {exif, mpf} from 'exifreader/groups';

const reader = createReader({formats: [jpeg], groups: [exif, mpf], tagFilter});
const tags = await reader.load(file, {excludeTags: {mpf: true}});
```

**Types.** In TypeScript, the grouped result of `reader.load` has only the
groups and tags the reader composes, so `tags.gps` does not compile on a reader
without `gps`. Each group has only its own tag names, so `tags.exif?.Headline`,
an IPTC name, does not compile either. `includeTags` and `excludeTags` compile
only on a reader created with `tagFilter` (type options built before the call
as `LoadOptions<false>` for a reader without it). A table whose contents
TypeScript cannot see, such as `allFormats`, `allGroups` or an array typed
`Format[]` or `Group[]`, gives every group instead, typed as the `ExpandedTags`
of `exifreader/core`. The flat output is typed `Tags` on every reader.

**Runtime.** The subpaths are published as source, not transpiled. The code is
ES2015, and the `composite` group also uses the ES2016 `**` operator. A reader
uses these platform APIs when it needs them: `Promise` for every load;
`TextDecoder` for text in IPTC, XMP and decompressed data and for the Windows XP
tags; `DecompressionStream` for compressed metadata in PNG and JPEG XL files,
unless `decompress` gives the functions; `DOMParser` for `xmp`, unless
`domParser` is given; `btoa` for the `base64` of a thumbnail or an MPF image;
and `Blob` only when one is passed to `reader.load`.

**Toolchains.** The subpaths are ES modules only, resolved through the
package's `exports` map. They work with webpack 5, Vite, Rollup with
`@rollup/plugin-node-resolve`, esbuild, Parcel 2 with `packageExports` enabled,
Bun, Deno, Metro 0.82 (React Native 0.79), TypeScript with `moduleResolution`
set to `bundler`, `node16` or `nodenext`, and Node with `import` (`require()`
needs Node 20.19 or later on Node 20, or 22.12 or later; `loadFromFile` from
`exifreader/io` needs Node 22.17 or later on Node 22, or Node 24 or later).
Some toolchains need extra setup or have limits:

- **TypeScript.** A CommonJS importer (a `.cts` file, or a `.ts` file in a
  package without `"type": "module"`) gets TS1479 on the subpath imports with
  `module` set to `node16` or `node18`. It needs `module` set to `nodenext`
  (TypeScript 5.8 or later) or `node20` (TypeScript 5.9 or later). An ES module
  importer works with all of them.
- **Jest.** Jest 28 to 30 fail with their default configuration, since Jest
  does not transform `node_modules`. They work with a Babel transform plus
  `transformIgnorePatterns: ['/node_modules/(?!exifreader/)']`, or with
  `--experimental-vm-modules` when the test files are ES modules themselves.
- **eslint-plugin-import.** With its default resolver it reports
  `import/no-unresolved` on the subpaths, since that resolver does not read
  `exports`.
- **Parcel.** Parcel 2.16.4 resolves the subpaths with `packageExports` enabled
  but leaves unreferenced code in the bundle: the `Single tags` example is
  about 20 KiB gzip there against 13 KiB with esbuild.
- **CommonJS-compiled consumers.** A consumer compiled to CommonJS before
  bundling (`require('exifreader/core')`) loses tree shaking under esbuild and
  Vite 8 (a JPEG reader with `DateTimeOriginal`: over 120 KiB raw against
  37 KiB). webpack 5, Rspack and `bun build` keep it.
- **No tree shaking.** Without a tree-shaking bundler (Metro, unbundled Node,
  Deno or Bun), every format and group the imported subpaths reference is
  loaded.

#### Migrating to the composable API

A reader from `createReader` reads the same tags as `ExifReader.load` and
describes them the same way. What differs when you move over from
`ExifReader.load` or from a custom build:

| | `ExifReader.load` | A reader from `createReader` |
|---|---|---|
| Output | Flat by default, grouped with `expanded: true` | Grouped by default, flat with `expanded: false` |
| Return value | The tags, or a Promise when it loads the file or with `async: true` | Always a Promise |
| Input | Bytes, a `File`, a path or a URL | Bytes, a `Blob` or a `File` (see **Loading** for a path or a URL) |
| Part of a file | The `length` option | Slice it first: `reader.load(file.slice(0, n))` |
| A URL | `ExifReader.load(url, {length})` | `loadFromUrl(reader, url, {length})` from `exifreader/io` |
| A path | `ExifReader.load(path, {length})` | `loadFromFile(reader, path, {length})` from `exifreader/io` |
| `length: 'auto'` | Needs `expanded: true` and `includeOffsets: true` | Needs `includeOffsets: true`, in `loadFromUrl` and `loadFromFile` |
| Bytes read from a server | As many as the server sends, with `length: 'auto'` or without `length` | At most `maxBytes` in `loadFromUrl`, 128 MiB by default |
| `domParser` and `decompress` | Options of `load` | Passed to `createReader` |
| XMP outside browsers | Looks for `@xmldom/xmldom` when no `domParser` is given | Needs `domParser`; nothing is looked up |
| `includeTags` and `excludeTags` | Always available | Need `tagFilter` from `exifreader/core` in `createReader` |
| Options | An unknown option is ignored, and any truthy value turns an option on | An unknown option rejects, and so does a value other than `true`, `false` or `undefined` |
| PNG groups | `png`, `pngFile` and `pngText` | `png` |
| A repeatable IPTC dataset such as `Keywords` | A tag when the file holds it once, an array when it holds several | Always an array |
| A group with no tags | `{}` | Absent |
| Thumbnail | `tags.thumbnail`, and `tags.Thumbnail` until v5 | `tags.thumbnail` |
| `base64` of the thumbnail and MPF images | From `Buffer` or `btoa` | From `btoa`; `undefined` where there is none |
| Errors | `ExifReader.errors` | `errors` from `exifreader/core` |
| Published code | A UMD `dist` file, transpiled to ES5 | ES modules, not transpiled (see **Runtime**) |
| Custom build | The `exifreader` key in `package.json` and `npx exifreader build` | Imports; `npx exifreader analyze --imports <images>` prints them |

#### Default entry

The [custom build](#configure-a-custom-build) was the previous way to a smaller
bundle. It still works in v4, but it is deprecated and will be removed in v5, so
use the composable API above instead.

If you use the default entry (`import ExifReader from 'exifreader'`) with
Webpack 4 or lower and are only targeting web browsers, make sure to add this to
your Webpack config (probably the `webpack.config.js` file):

```javascript
    node: {
        Buffer: false
    }
```

`Buffer` is only used in Node.js but if Webpack sees a reference to it it will
include a `Buffer` shim for browsers. This configuration will stop Webpack from
doing that. Webpack 5 does this automatically.

Configure a Custom Build
------------------------

Configuring a custom build can reduce the bundle size significantly.

**NOTE 1:** The custom build was the previous way to a small bundle. It is still
supported in v4, but it is deprecated and will be removed in v5. The
[composable API](#composable-api) replaces it.

**NOTE 2:** This only changes the built file (`exifreader/dist/exif-reader.js`),
not the source code. That means it's not possible to use the ES module (from the
`src` folder) or any tree shaking to get the benefit of a custom build. Tree
shaking has close to no effect on a custom build, so don't rely on it.

Which file a plain `import ExifReader from 'exifreader'` or
`require('exifreader')` resolves to depends on the tool:

- `dist/exif-reader.js`, which picks up a custom build: Node, Bun, Deno, React
  Native's Metro (native platforms), webpack with `target: 'node'` and esbuild
  with `platform: 'node'`.
- `src/exif-reader.js`, which never picks up a custom build: webpack 5, Vite,
  Parcel 2 and Metro when they build for the web, Rollup with
  `@rollup/plugin-node-resolve` and esbuild with `platform: 'browser'`.

If you bundle for the browser and use a custom build, import the built file
directly: `import ExifReader from 'exifreader/dist/exif-reader';`.

This is for npm and yarn users that use the built file. To specify what
functionality you want you can either use include pattern (start with an empty
set and include) or exclude pattern (start with full functionality and exclude).
If an include pattern is set, excludes will not be used.

For Exif and IPTC it's also possible to specify which tags you're interested in.
Those tag groups have huge dictionaries of tags and you may not be interested in
all of them. (Note that it's not possible to specify tags to exclude.)

The configuration is added to your project's `package.json` file.

**Example 1:** Only include JPEG files and Exif tags (this makes the bundle
almost half the size of the full one (non-gzipped)):

```javascript
"exifreader": {
    "include": {
        "jpeg": true,
        "exif": true
    }
}
```

**Example 2:** Only include TIFF files, and the Exif `DateTime` tag and the GPS
tags (resulting bundle will be about a third of a gzipped full build):

```javascript
"exifreader": {
    "include": {
        "tiff": true,
        "exif": [
            "DateTime",
            "GPSLatitude",
            "GPSLatitudeRef",
            "GPSLongitude",
            "GPSLongitudeRef",
            "GPSAltitude",
            "GPSAltitudeRef"
        ]
    }
}
```

**Example 3:** Exclude XMP tags:

```javascript
"exifreader": {
    "exclude": {
        "xmp": true
    }
}
```

Then build the custom bundle. If you haven't installed ExifReader yet:

```bash
npm install exifreader
npx exifreader build
```

If it is already installed, or you just changed the configuration, run:

```bash
npx exifreader build
```

This reads the `exifreader` configuration from your `package.json`, rebuilds the
library, and writes the result to `node_modules/exifreader/dist/exif-reader.js`.
It works the same way with npm, yarn, and pnpm.

**Derive the configuration from your images.** Instead of writing the
configuration by hand, point `analyze` at a directory of sample images (or at
individual files):

```bash
npx exifreader analyze ./samples
```

It reads the images with the full library and prints the smallest `include`
configuration that reads everything found in them: the file formats, the Exif
and IPTC tags, and the XMP, ICC, Photoshop, maker note, MPF and thumbnail
groups. Add `--write` to put it in your `package.json`, replacing any
`include` or `exclude` section there, then run `npx exifreader build`. Add
`--imports` instead to print the equivalent `createReader` imports of the
[composable API](#composable-api) in place of the configuration. When every
maker note in the images is of one make that `canon` or `pentax` decodes, it
imports that group instead of `makerNotes`. To analyze and build in one step,
and then check the result:

```bash
npx exifreader build --auto ./samples --verify
```

`--verify` (which also works without `--auto`) reads the images with both the
full library and the installed custom bundle and exits with an error listing
every difference.

The configuration covers exactly what the sample images contain, so use a
sample that is representative of the images your app reads. A format, tag or
group that is not in the samples is left out of the build. Pass every sample
in one run, since each run replaces the configuration instead of adding to it.
`build --auto` does not save the configuration. A later `npm ci` restores the
full bundle, and a plain `build`, `build --check` or `build --if-needed` reads
the configuration in `package.json` instead. For a lasting setup, run `analyze --write` once and then `build` (or
`build --if-needed` in a script). Use `build --auto` for one-off builds.

**Re-run after every install.** A fresh `npm install`, `npm ci`, or upgrade
restores the full bundle, so run `npx exifreader build` again afterwards. The
most reliable approach is to wire it into your own build step, for example (in
your own `package.json`):

```json
"scripts": {
    "prebuild": "exifreader build --if-needed"
}
```

With `--if-needed` the rebuild is skipped when the installed bundle was already
built from the current configuration and exifreader version. Each custom build
records these in `node_modules/exifreader/dist/.exifreader-custom-build.json`.

To catch a stock or outdated bundle in CI, add a step that runs:

```bash
npx exifreader build --check
```

It never builds anything. It exits with a non-zero code when the installed
bundle is the stock full build or was built from a different configuration or
exifreader version, and with 0 when it is up to date or when no configuration is
found. `--check` and `--if-needed` only see the configuration source they are
given, so pass them the same one as the build: a project that builds with
`--config exifreader.json` checks with
`npx exifreader build --check --config exifreader.json`, since without it no
configuration is found and `--check` exits with 0.

**Deprecated: automatic rebuild on install.** Older versions rebuilt the library
automatically through an npm `postinstall` script, so a plain install or
`npm rebuild exifreader` (or `yarn add exifreader` with yarn 1) produced the
custom bundle. This still works in v4 but is deprecated and will be removed in
v5, because npm is phasing out automatic install scripts. Yarn 4.14 and later
disable dependency build scripts by default (an install prints
`YN0004 ... all build scripts have been disabled`), so there the install-time
build only runs if you enable build scripts, with Yarn's `enableScripts` setting
or the `built` flag in `dependenciesMeta`. Use `npx exifreader build` (or
`yarn exifreader build` with Yarn) instead, which does not depend on build
scripts. With Yarn 2+ it needs a `node_modules` install
(`nodeLinker: node-modules` in `.yarnrc.yml`), not Plug'n'Play.

If you are using `vite`, you will need to [clear the dependency cache](https://vitejs.dev/guide/dep-pre-bundling.html#file-system-cache)
after a rebuild.

**Advanced and monorepos.** Instead of the `package.json` configuration you can
put the same `include`/`exclude` object in a JSON file and pass it with
`npx exifreader build --config <path>` (a relative path is resolved from the
current directory), or pass it as JSON in the `EXIFREADER_CUSTOM_BUILD`
environment variable. `--config` takes priority over `EXIFREADER_CUSTOM_BUILD`,
which takes priority over `package.json`. In a monorepo,
`npx exifreader build` reads the configuration from the package you run it in,
but a hoisted `node_modules/exifreader` (or, with pnpm, the copy in the
workspace root's `node_modules/.pnpm`) is shared by every workspace package, so
there is only one custom bundle and the last build wins. The CLI prints a
warning when you build from a workspace package into such a shared copy.

If you're using the include pattern config, remember to include everything you
want to use. If you want `xmp` and don't specify any file types, you will get
"Invalid image format", and if you specify `jpeg` but don't mention any tag
types no tags will be found.

Possible modules to include or exclude:

| Module        | Description                                            |
| ------------- | -------------------------------------------------------|
| `jpeg`        | JPEG images.                                           |
| `tiff`        | TIFF images.                                           |
| `png`         | PNG images.                                            |
| `heic`        | HEIC/HEIF images.                                      |
| `avif`        | AVIF images.                                           |
| `webp`        | WebP images.                                           |
| `jxl`         | JPEG XL images.                                        |
| `gif`         | GIF images.                                            |
| `file`        | JPEG file details: image width, height etc. The image details of JPEG XL, HEIC/HEIF and AVIF files come with their format module. |
| `jfif`        | JFIF details in JPEG files: resolution, thumbnail etc. |
| `png_file`    | PNG file details: image width, height etc.             |
| `exif`        | Regular Exif tags. If excluded, will also exclude `photoshop`, `maker_notes`, and `thumbnail`. Also excludes the IPTC, XMP and ICC tags that are read from the Exif data, which in TIFF files is all of them. |
| `iptc`        | IPTC tags.                                             |
| `xmp`         | XMP tags.                                              |
| `icc`         | ICC color profile tags.                                |
| `mpf`         | Multi-picture Format tags. Does not need `exif`.       |
| `photoshop`   | Photoshop tags. Needs `exif`.                          |
| `maker_notes` | Proprietary camera maker tags. Needs `exif`.           |
| `thumbnail`   | Thumbnail image. Needs `exif`.                         |

Notes
-----

-   In Exif data, the full GPS information is split into two different tags for
    each direction: the coordinate value (`GPSLatitude`, `GPSLongitude`) and the
    reference value (`GPSLatitudeRef`, `GPSLongitudeRef`). Use the references to
    know whether the coordinate is north/south and east/west. The `description`
    of `GPSLatitude`, `GPSLongitude`, `GPSDestLatitude` and `GPSDestLongitude`
    is the decimal coordinate as a number, unsigned, with the reference tag
    giving the hemisphere. It is `NaN` when the value holds fewer than three
    `[numerator, denominator]` pairs. Often you will see
    north and east represented as positive values, and south and west
    represented as negative values (e.g. in Google Maps). This setup is also
    used for the altitude using `GPSAltitude` and `GPSAltitudeRef` where the
    latter specifies if it's above sea level (positive) or below sea level
    (negative). If you don't want to calculate the final values yourself, see
    [the section on GPS](#gps) for pre-calculated ones.
-   Some XMP tags have processed values as descriptions. That means that e.g. an
    `Orientation` value of `3` will have `Rotate 180` in the `description`
    property. If you would like more XMP tags to have a processed description,
    please file an issue or create a pull request.
-   For HEIC/HEIF and AVIF, the `file` tags `Rotation` and `Mirror` come from
    the primary image's `irot` and `imir` properties, which define how the image
    is displayed. The `Rotation` value is the angle in degrees anticlockwise, as
    `irot` stores it, and its description names the same turn clockwise, so a
    value of `270` is described as `Rotate 90 CW`. `Image Width` and
    `Image Height` are the size before they apply. An Exif `Orientation` in the
    same file may describe the same turn, so applying both rotates the image
    twice (iPhone HEIC files commonly have `irot` and may also carry
    `Orientation`). When a file has both `irot` and `imir`, the order they apply
    in is stored in the file, and these two tags do not carry it.
-   Some text tags use TextDecoder to decode their content. If your specific
    environment does not support it at all or a specific encoding, you will not
    be able to see the decoded value. One example is when [Node.js wasn't
    compiled with support for the specific encoding](https://nodejs.org/api/util.html#util_whatwg_supported_encodings).
-   The `description` property of tags can change in a minor update. If you
    want to process a tag's value somehow, use the `value` property to be sure
    nothing breaks between updates.
-   Some of the composite tags may have values that are very off if e.g. the
    image has been resized.

Client/Browser Support
----------------------

The library makes use of the DataView API which is supported in Chrome 9+,
Firefox 15+, Internet Explorer 10+, Edge, Safari 5.1+, Opera 12.1+. For Node.js
at least version 10 is required if you want to parse XMP tags, otherwise earlier
versions will also work.

Examples
--------

Full HTML example pages and a Node.js example are located on the
[examples site](https://mattiasw.github.io/ExifReader/).

Tips
----

-   After parsing the tags, consider deleting the MakerNote tag if you know you
    will load a lot of files and storing the tags. It can be really large for
    some manufacturers. See the
    [examples site](https://mattiasw.github.io/ExifReader/) to see how you can
    do that. On a reader from the [composable API](#composable-api), leaving
    `makerNotes` out of `groups` skips decoding the maker notes, but a whole
    `exif` group still returns the raw `MakerNote` tag. Compose the Exif tags
    you need by name instead, or drop it with
    `excludeTags: {exif: ['MakerNote']}` on a reader composed with `tagFilter`.
-   In some cases it can make sense to only load the beginning of the image
    file since that is where the metadata is located. It's unfortunately not
    possible to know how big the metadata will be in an image, but if you limit
    yourself to regular Exif tags you can most probably get by with only reading
    the first 128 kB. This may exclude IPTC and XMP metadata though (and
    possibly Exif too if they come in an irregular order) so please check if
    this optimization fits your use case. Use the `length` option to only read
    the beginning of the file. See above for more details on that.
-   Excluding MPF (Multi-Picture Format) makes a big difference for phone
    photos. Modern phone JPEGs embed a sub-image preview a few MB into the
    file. If you do not need it, pass `excludeTags: {mpf: true}`. This is
    especially impactful when combined with `length: 'auto'` (multi-x
    speedup, see that section), but it also lets a numeric `length`
    boundary land well before the sub-image. Regular Exif/XMP/ICC tags are
    unaffected. On a reader from the [composable API](#composable-api), leave
    `mpf` out of `groups`, or pass `excludeTags: {mpf: true}` to a reader
    composed with `mpf` and `tagFilter`.

Known Limitations
-----------------

-   The descriptions for UserComment, GPSProcessingMethod and GPSAreaInformation
    are missing for other encodings than ASCII.
-   For Canon maker notes, `makerNotes.LensType` is currently returned as a raw
    numeric code (for example `48`). If you need a human-readable lens name, see
    ExifTool's Canon LensType mapping list:
    <https://exiftool.org/TagNames/Canon.html#LensType>.

Contributing
------------

Questions, bug reports, suggestions, and pull requests are very much welcome. If
you've been using another Exif package, you probably have some good insights on
what's missing in this one. See [CONTRIBUTING.md](CONTRIBUTING.md) for more
info.

Code of Conduct
---------------

This project is released with a
[Contributor Code of Conduct](CODE_OF_CONDUCT.md). By participating in this
project you agree to abide by its terms.

License
-------

ExifReader uses the Mozilla Public License 2.0 (MPL-2.0). In short that means
you can use this library in your project (open- or closed-source) as long as you
mention the use of ExifReader and make any changes to ExifReader code available
if you would to distribute your project. But please read the
[full license text](https://mozilla.org/MPL/2.0/) to make sure your specific
case is covered.
