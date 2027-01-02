# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The description of `CFAPattern` names the colors of the color filter array row
  by row, as in `Green, Red; Blue, Green`. It was always
  `[Raw CFA pattern table data]`, which is now only used for a value that is not
  a complete pattern, is stored with a type wider than a byte, or holds a
  pattern of more than 256 colors.
- The values that TIFF 6.0 defines for `Compression` and
  `PhotometricInterpretation` are described in words instead of by their
  number: `Compression` `2`, `3`, `4`, `5` and `32773`, and
  `PhotometricInterpretation` `0`, `1`, `3`, `4`, `5` and `8`. An LZW compressed
  image has `LZW` where it had `5`. It is the same for the XMP tags
  `tiff:Compression` and `tiff:PhotometricInterpretation`.
- More XMP tags are described in words, as the Exif tags of the same names are:
  `tiff:YCbCrPositioning`, `exif:GPSAltitudeRef`, `exif:GPSStatus`,
  `exif:GPSMeasureMode`, `exif:GPSSpeedRef`, `exif:GPSTrackRef`,
  `exif:GPSImgDirectionRef`, `exif:GPSDestBearingRef`,
  `exif:GPSDestDistanceRef`, `exif:GPSDifferential`, `exifEX:CompositeImage`,
  `exifEX:NoiseReduction`, `exifEX:DistortionCorrection`,
  `exifEX:ChromaticAberrationCorrection`, `exifEX:ShadingCorrection`,
  `exifEX:InteroperabilityIndex`, `exifEX:SensitivityType`, and
  `exif:SensitivityType` and `exif:InteroperabilityIndex`, the names some
  files use instead of the `exifEX:` ones. An `exif:GPSAltitudeRef` of `0` is
  described as `Sea level` where it was `0`, and an
  `exifEX:InteroperabilityIndex` of `R98` as `Exif R98 file or DCF basic file`
  where it was `R98`. Any other value, such as a description that a writer
  stored instead of the code, is kept as it is.
- The XMP tag `exifEX:LightSource` is described as `exif:LightSource` is.
  The XMP tag `exifEX:GPSAltitudeRef` is described as Exif 3.0 defines its
  values: `0` and `1` as `Positive ellipsoidal height (at or above ellipsoidal
  surface)` and `Negative ellipsoidal height (below ellipsoidal surface)`, and
  `2` and `3` as the Exif tag `GPSAltitudeRef` is.
- `Predictor` `1` and `2` are described as in TIFF 6.0, as
  `No prediction scheme used before coding` and `Horizontal differencing`. An
  image with horizontal differencing has `Horizontal differencing` where it had
  `2`.
- `ColorimetricReference` `0` and `1` are described as `Scene-referred` and
  `Output-referred`, as in version 1.6.0.0 of the DNG specification.
- The XMP tag `exif:DigitalZoomRatio` is described as
  `Digital zoom was not used` when its numerator is 0, as the Exif tag is. It
  was described as the fraction, such as `0/100`.

### Fixed

- Reading a local file in Node.js no longer replaces missing bytes with zeros
  when the file system returns fewer bytes than requested in one read.
- The descriptions of the IPTC tags `Max Subfile Size`,
  `ObjectData Size Announced` and `Maximum ObjectData Size` are correct for
  values of 2147483648 or more. They were negative or too small.
- `GrayResponseUnit` values `2` to `5` are described as `0.01`, `0.001`,
  `0.0001` and `0.00001`, as in TIFF 6.0. Each description was ten times too
  small.
- The XMP tags are read when the XMP is wrapped in `x:xapmeta`, the name that
  the XMP specification of 2001 has for `x:xmpmeta` and that files saved by
  Photoshop 7 use. No XMP tag was returned for such a file. As for other XMP,
  a tag from it replaces an Exif or IPTC tag of the same name unless
  `expanded: true` is passed. A standalone XMP file without an xpacket trailer
  is reported as complete in `metadataRange` when it has `</x:xapmeta>`.
- The description of the IPTC tag `Subject Reference` is the stored text if the
  value has no names, as in `IPTC:15000000`. It was `undefined`, or empty for
  `IPTC:15000000:::`. An empty name is skipped, so `IPTC:15054000::Soccer` is
  described as `Soccer` instead of `/Soccer`.
- Loading a local file of 2 GiB or more by its path in Node.js no longer ends
  the process with an error that could not be caught, or gives only part of
  the file. If a `Buffer` for the file cannot be allocated, the promise is
  rejected.
- `ImageSize` and `ImageOffset` of the MPF `Images` are read as unsigned
  numbers. A value of 2 GiB or more could be negative, which gave an empty or
  wrong `image` and left the image out of `metadataRange`.
- `OldSubfileType` values `1`, `2` and `3` are described as in TIFF 6.0. Each
  description was one value off: `1`, a full-resolution image, was described as
  `Reduced-resolution image`. The value `0`, which TIFF 6.0 does not define, is
  `Unknown`.
- `ResolutionUnit` with the value `1` is described as `No absolute unit`, as in
  TIFF 6.0, instead of `Unknown`. It is the same for the XMP tag.
- Rational tags with a description function of their own are described as `n/d`
  when the denominator is zero, as other rational tags already were. `FNumber`
  and `GPSAltitude` of `0/0` were `f/NaN` and `NaN m`, `XResolution` of `300/0`
  was `Infinity`, and `ExposureTime` of `0/0` was `0/0`. In a tag with several
  values it is the value concerned, as in `n/d:n/d:n/d` for `GPSTimeStamp`. An
  unknown focal length in `LensSpecification` is `?`, as an unknown F number
  already was. The XMP tags are described as their text, such as `0/0`, except
  `exif:DigitalZoomRatio` with a numerator of 0. The descriptions that
  `SubjectDistance` and `DigitalZoomRatio` have for a numerator that Exif
  reserves, such as 0, are unchanged, and so are the decimal GPS coordinates.
- `YCbCrCoefficients` and `ReferenceBlackWhite` stored as integers or
  floating-point numbers are described as those numbers instead of `NaN`.
- `BrightnessValue` is described as `Unknown` for numerator 0xFFFFFFFF, as the
  Exif specification defines it, instead of as a number such as `-1`. That is
  the numerator -1 in a signed rational, so a brightness stored as `-1/1` or
  `-1/100` is also `Unknown`. `value` is unchanged.

## [4.60.1] - 2026-12-28

### Fixed

- The `Altitude` value in the `gps` group is negative if `GPSAltitudeRef` is
  `3`, which Exif 3.0 added for an altitude below sea level. `GPSAltitudeRef`
  values `2` and `3` are described instead of being `Unknown`.
- `ICC Profile Date` is an empty string if the date field of the ICC profile
  is all zeros. It was `1899-11-30T00:00:00.000Z`.
- The company code `SGI ` in ICC profiles is described as `Silicon Graphics`.
  The code has a space at the end, which the lookup did not have.

### Security

- Fixed a denial-of-service vulnerability where a crafted PNG image could make
  ExifReader use excessive memory
  ([GHSA-wgqm-245v-77hp](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-wgqm-245v-77hp)).
  Reported by @konde212.

## [4.60.0] - 2026-12-27

### Added

- The tags new in Exif 3.0: `ImageTitle`, `Photographer`, `ImageEditor`,
  `CameraFirmware`, `RAWDevelopingSoftware`, `ImageEditingSoftware` and
  `MetadataEditingSoftware`.
- The tags new in Exif 3.1: `LearningOptOutIn`, `DevelopmentType`,
  `DevelopmentTypeDescription`, `DistortionCorrection`,
  `ChromaticAberrationCorrection`, `ShadingCorrection` and `NoiseReduction`.
  The description of `LearningOptOutIn` lists each usage with its intention,
  for example
  `All / Individual usage is not specified: Unspecified; Data Mining: Opt-out`,
  and is `Invalid` for a tag that breaks the rules of the specification.
- The `LightSource` values 25 to 34, new in Exif 3.1, are described in words,
  for example 30 as `Daylight LED (D 5700 – 7100K)`, also for
  `CalibrationIlluminant1` and `CalibrationIlluminant2` in DNG files. They were
  described as `Unknown`. In XMP, `exif:LightSource` has the same descriptions.
- The `GPSVersionID` value 2.4.0.0, new in Exif 3.0, is described as
  `Version 2.4` instead of `Unknown`.

### Changed

- The descriptions of the Exif `LightSource` values 13, 14 and 15 give the
  color temperature ranges of Exif 2.3 and later:
  `Day white fluorescent (N 4600 – 5500K)`,
  `Cool white fluorescent (W 3800 – 4500K)` and
  `White fluorescent (WW 3250 – 3800K)`. They gave the ranges of Exif 2.2. The
  same applies to `CalibrationIlluminant1` and `CalibrationIlluminant2` in DNG
  files.
- In XMP, `exif:LightSource`, `exif:FileSource`, `exif:SensingMethod`,
  `exif:SceneType`, `exif:GainControl` and `exif:SubjectDistanceRange` are
  described like the Exif tags of the same names. For example, the
  `exif:FileSource` value `3` is described as `DSC` instead of `3`. A value that
  is not a whole number is still described by its text.
- The Exif tags `Compression`, `PhotometricInterpretation`,
  `PlanarConfiguration`, `YCbCrSubSampling` and `InteroperabilityIndex` are
  described in words for the values the Exif specification defines, also in the
  thumbnail tags. For example, `Compression` 6 is described as
  `JPEG compression (thumbnails only)` instead of `6`, and
  `InteroperabilityIndex` `R98` as `Exif R98 file or DCF basic file` instead of
  `R98`. Any other value is still described by the value itself.
- In XMP, `tiff:Compression`, `tiff:PhotometricInterpretation`,
  `tiff:PlanarConfiguration` and `tiff:YCbCrSubSampling` are described like the
  Exif tags of the same names. A text, or a number the specification does not
  define, is still described by itself.

### Fixed

- In XMP, `exif:ColorSpace`, `exif:Contrast`, `exif:CustomRendered`,
  `exif:ExposureMode`, `exif:ExposureProgram`, `exif:MeteringMode`,
  `exif:Saturation`, `exif:SceneCaptureType`, `exif:Sharpness`,
  `exif:WhiteBalance`, `tiff:ResolutionUnit` and
  `exif:FocalPlaneResolutionUnit` keep a text that is not a whole number as
  their description, for example `Spot` for `exif:MeteringMode`, instead of
  `Unknown`. A decimal number such as `5.0`, which was described like `5`, is
  kept as well. A list of values is described by its items.
- The Exif `LightSource` value 16 is described as
  `Warm white fluorescent (L 2600 – 3250K)` instead of `Unknown`. The same
  applies to `CalibrationIlluminant1` and `CalibrationIlluminant2` in DNG
  files, which use the same values.
- The Exif `FileSource` values 0, 1 and 2 are described as `Others`,
  `Scanner of transparent type` and `Scanner of reflex type`, as the Exif
  specification says, instead of `Unknown`.
- The Exif tags `AmbientTemperature`, `Humidity`, `Pressure`, `WaterDepth`,
  `Acceleration` and `CameraElevationAngle` are described as `Unknown` if the
  denominator is `0xffffffff` (`-1` in a signed rational), as the Exif
  specification says. They were described as the result of the division, an
  unknown temperature for example as `-215 °C`.
- JPEG images with extended sequential, lossless or arithmetic coding, for
  example sequential images with 12 bits per sample, get the `file` tags such
  as `Image Width`, and the segments after the frame header are read.
  `length: 'auto'` no longer reads such an image whole, and no longer rejects
  one that has no metadata before the frame header.
- The Exif `ComponentsConfiguration` and `GPSVersionID` tags stored as ASCII
  text are described as that text, like an `ExifVersion` stored that way,
  instead of as an empty text and `Unknown`.
- The 67 remaining Exif `Flash` values that the specification defines are
  described instead of being `Unknown`. For example, `0x0c` is described as
  `Flash did not fire, compulsory flash firing mode, return light not detected`.
- The Exif `Flash` values `0x10`, `0x14`, `0x30` and `0x50` are described with
  `compulsory flash suppression mode` instead of `compulsory flash mode`, which
  is the text for compulsory firing.
- The Exif `Thresholding` value 2 is described as
  `Ordered dither or halftone` instead of `Ordered dither or halfton`.
- In XMP, an `exif:ComponentsConfiguration` with a plain text instead of a list
  has a description. It was `undefined`.
- The Exif `LensSpecification` description shows an unknown F number (`0/0`) at
  one end of a zoom lens as `?`, for example `18-55 mm f/?-5.6` instead of
  `18-55 mm f/5.6` and `18-55 mm f/3.5-?` instead of `18-55 mm f/3.5`. It read
  like a lens with one constant F number.

### Security

- Fixed a denial-of-service vulnerability where a crafted PNG image could make
  reading its metadata take excessive time
  ([GHSA-224x-h37v-v237](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-224x-h37v-v237)).
  Reported by Chris Purcell (@chrisdpurcell).

## [4.59.0] - 2026-12-25

### Fixed

- The Exif `GPSVersionID` value `[2, 3, 0, 0]` is described as `Version 2.3`
  instead of `Unknown`.
- The Exif `GPSStatus` value `V` is described as `Measurement interrupted`, as
  the Exif specification says, instead of `Measurement Interoperability`.
- The Exif `GPSDestDistanceRef` value `N` is described as `Nautical miles`, as
  the Exif specification says, instead of `Knots`.
- Negative coordinates in the Photoshop `PathInformation` tag, which paths
  extending above or to the left of the image have, are decoded as two's
  complement, as the Photoshop file format specification says. For example,
  -0.5 was returned as -127.5.
- The Exif `Flash` values `0x08`, `0x14`, `0x30`, `0x40`, `0x48`, `0x50` and
  `0x58`, all for a flash that did not fire, are described instead of being
  `Unknown`.
- `ShutterSpeedValue`, and `exif:ShutterSpeedValue` in XMP, is described in
  seconds with at most one decimal when the exposure is longer than a quarter
  of a second, as `ExposureTime` already is. It used to be rounded, so 0.8
  seconds was described as `1/1` and 1.5 seconds as `2`. Half a second is now
  `0.5` instead of `1/2`.
- `ExposureTime`, and `exif:ExposureTime` in XMP, is described without a
  trailing `.0`, so 0.96 seconds is `1` instead of `1.0`, the same as
  `ShutterSpeedValue`. An exposure at most 0.00001 seconds longer than a
  quarter of a second is described as `1/4` instead of `0.3`.

## [4.58.0] - 2026-12-09

### Added

- `exifreader/io` for the composable API, with `loadFromUrl(reader, url,
  options)` and `loadFromFile(reader, path, options)`. They take a reader from
  `createReader` and its load options, plus `length` (a number, or `'auto'`
  with `includeOffsets: true`). `loadFromUrl` reads http, https, blob: and
  data: URLs, with a `fetch` option for a fetch function of your own, for
  example one that checks the URL, and a `maxBytes` option that limits the
  bytes it reads from a server, 128 MiB by default (`Infinity` removes the
  limit). `loadFromFile` reads a path or a file: URL with `fs.openAsBlob`, so
  it needs Node 22.17 or later on Node 22, or Node 24 or later. See the README
  section on reading a URL or a file.

### Changed

- `metadataRange.end` is now `Infinity` for a PNG whose IEND chunk is not
  reached (a cut file, or a chunk length past the end of the file), since
  text, Exif and XMP chunks can follow the image data up to the end of the
  file. It used to be the end of the last metadata chunk found.
- `metadataRange.blocks` can now be empty. When the data ends before the first
  block but the format tells how far metadata can follow (some cut WebP files
  without a VP8X chunk, for example), `metadataRange` has `start` 0,
  `complete: false` and the `end` to read up to. It used to be omitted, and
  `length: 'auto'` rejected such data where it now resolves.

### Fixed

- `ExifReader.load` now reads a data URI with a `#fragment`, with control
  characters (U+0000 to U+001F) or spaces before or after it, with `data:` or
  `;base64` in upper or mixed case, with spaces around `;base64`, or with
  other media type parameters before `;base64`. Such data URIs failed to
  decode or were read as a file path.
- `length: 'auto'` now rejects a plain TIFF or a bare JPEG XL codestream from a
  URL, a file path or a `File` after its first read of at most 128 KiB, instead
  of reading the whole file before it rejects.
- `length: 'auto'` now usually reads a PNG from a URL, a file path or a `File`
  in two requests instead of up to five, and no longer warns that it did not
  converge.
- `length: 'auto'` now reads a WebP that has no VP8X chunk and stores Exif or
  XMP after the image data in two requests from a server that sends no total
  size, instead of up to five, and no longer warns that it did not converge.

### Security

- With `length: 'auto'`, a `Content-Range` total with too many digits to be a
  number (more than about 300) is now ignored, as a `*` total is. Before, it
  was taken as an infinite file size, and the next request asked for the rest
  of the file with no limit.

## [4.57.0] - 2026-11-28

### Added

- Maker note decoders of your own for the composable API:
  `createMakerNoteDecoder` in `exifreader/groups` takes a `matches` and a
  `read` function and returns a decoder to pass in `groups`, typed as
  `Decoder` in `exifreader/core`. Such decoders are tried before `canon` and
  `pentax`, in the order of `groups`, and their tags go to `makerNotes`. See
  the README section on maker note decoders.

## [4.56.0] - 2026-11-26

### Added

- The DNG tag `DNGVersion`, described as a dotted version such as `1.4.0.0`,
  and its descriptor in `exifreader/tags/exif`.
- The `file` tags `Rotation` and `Mirror` for HEIC/HEIF and AVIF, read from
  the primary image's `irot` and `imir` properties. They are not merged with
  an Exif `Orientation`.

### Changed

- `DNGBackwardVersion` is described as a dotted version such as `1.4.0.0`
  instead of `1, 4, 0, 0`.
- The descriptions that were still not strings, apart from the decimal
  `GPSLatitude` and `GPSLongitude`, are strings now. A tag the build has no
  name for (`undefined-<id>`, with `includeUnknown` or in a custom
  build that leaves its tag names out) is described like a named tag without a
  description function: its values separated by commas, rationals as their
  quotients, so `undefined-282` with the value `[72, 1]` is described as `72`,
  and an IPTC dataset as its text. An ICC tag with texts in several languages,
  such as `dscm`, is described by its `en-US` text, else its first English
  text, else its first text. Its value is still the object of all of them. An
  ICC `Rendering Intent` other than the four the specification defines is
  described as its number in a string, and an unknown Photoshop resource, which
  had no description, is described as its value.
- `npx exifreader analyze --imports` imports `canon` or `pentax` instead of
  `makerNotes` when every maker note in the images is of that one make, and
  says in a comment that the group decodes no other make.
- The XMP `GPSDestLatitude` and `GPSDestLongitude` are described like the XMP
  `GPSLatitude` and `GPSLongitude`, as the decimal coordinate with its
  direction (`17.258333333333333W` for `17,15,30W`), instead of as their text.

### Fixed

- The XMP `GPSLatitude` and `GPSLongitude` in degrees, minutes and seconds are
  described with the seconds and the compass direction, such as `48.51N` for
  `48,30,36N`. The description was a number with the last digit of the minutes
  appended (`48.50`). A value in neither form of the XMP GPS coordinate
  (`DDD,MM,SSk` or `DDD,MM.mmk`, with `k` one of `N`, `S`, `E` or `W`), such as
  one with no direction or with four parts, is now described as its text. It
  was a number with a digit of the value appended, which read as another
  coordinate. A lower-case direction is accepted and described in upper case.
- Rational tags without a description function of their own are no longer
  described as `NaN`. A tag with several values, such as the DNG tags
  `ColorMatrix1` and `AsShotNeutral`, is described as its quotients separated
  by commas, a zero denominator as `n/d`, and a value that runs past the data
  as `<faulty value>`.
- A tag whose value runs past the data is now described as `<faulty value>`, as
  its value is, also when the tag has a description function of its own. Such
  tags were described as the text their function made of it, such as `NaN`,
  `1/NaN`, `f/NaN`, `NaN mm` or `Unknown`. The decimal GPS coordinates, whose
  description is a number, keep the number `NaN`.
- `SubjectDistance` is described as `Unknown` for numerator 0 and as `Infinity`
  for numerator 0xFFFFFFFF, as the Exif specification defines them, instead of
  `0 m` (`NaN m` for 0/0) and `4294967295 m`.
- A PNG, GIF or JPEG file cut off inside its image header, a JPEG whose frame
  header is shorter than its fields, and a PNG `pHYs` or `tIME` chunk shorter
  than its fields no longer give the tags they lack as keys with an undefined
  value. The tags are left out of the result.
- A PNG whose `IHDR` chunk declares fewer than its 13 bytes no longer gives the
  header fields the chunk does not hold, such as `Bit Depth` and `Color Type`,
  with values read from the bytes after the chunk. They are left out of the
  result.
- The TypeScript type of the ICC `Rendering Intent` value is a number, and that
  of an ICC tag with texts in several languages, such as `ICC Description` or,
  with `expanded: true`, `dscm`, admits an object of locale to text as well as
  a string, as they are read. Both were typed as strings. The ICC tags with a
  name, such as these two and `Profile Version`, are now typed as optional,
  like the named tags of the other groups, so code compiled with `strict`
  reads one with `?.` or after checking that it is there.
- The TypeScript types of the flat `ImageWidth`, `Compression` and `LensModel`
  now admit each tag that can hold the name: the Exif tag, the RIFF, PNG or
  Canon tag, or an XMP tag of the same name, which replaces the Exif one in the
  flat result. The key holds one of these tags, but it was typed as the RIFF,
  PNG and Canon tags combined with the Exif one, so
  `tags.LensModel?.value.join()` compiled and threw on an XMP `LensModel`, and
  the description of an Exif `Compression`, its number as text, was typed as
  `'Deflate/Inflate'` or `'Unknown'`. TypeScript code now narrows `value` (with
  `typeof`, or by checking for `id`) before using it as a number or an array,
  or reads `tags.exif` with `expanded: true`.
- With `length: 'auto'`, the Exif and XMP of a WebP whose image data runs past
  the first read are now read. They were left out, with
  `metadataRange.complete` true. A WebP whose VP8X chunk declares Exif or XMP
  and that is cut off before a chunk its RIFF header still declares now
  reports `metadataRange.complete` false, with `metadataRange.end` at the
  end the RIFF header declares, so the next read reaches the Exif and XMP
  whatever chunks come before them.
- An ICC profile in a HEIC/HEIF or AVIF `colr` box that declares more bytes
  than the box and the rest of the data hold now ends with the box. Its
  declared size was taken as is, so the profile could run past the data, and
  `metadataRange` could end far past the end of the file, with `complete`
  false.
- `length: 'auto'` over a URL no longer takes the `Content-Length` of a partial
  (206) response as the size of the file. When the server sent no total in
  `Content-Range` or, from another origin, did not expose `Content-Range`,
  that made it stop after its first read: metadata past it was missing, and a
  file with no metadata in that read was rejected with the `could not locate
  metadata` error. When such a server answers a read past the end of a short
  file with a 416 or an empty 206, `length: 'auto'` then asks once more for
  everything after the bytes it has, and takes a second such answer as the
  end of the file, with no warning.
- With `length: 'auto'` over a URL, a server that ignores `Range` and sends no
  `Content-Length` no longer gets the same file asked for again, ending in the
  `did not converge` warning, when its 200 is shorter than the read: that
  body is taken as the whole file. An empty 200 to a read past the bytes
  already read is taken as the end of the file as well once a request for
  everything after them gets no bytes either, instead of dropping the metadata
  read so far and rejecting the file as an invalid image.

## [4.55.1] - 2026-11-23

### Fixed

- `createReader` now accepts formats and groups bundled apart from it, as
  jsDelivr's `+esm` bundles each of `exifreader/core`, `exifreader/formats` and
  `exifreader/groups` on its own. It also accepts the `tagFilter` of another
  copy of `exifreader/core`. Before, it threw a `TypeError` such as
  `createReader: formats[0] is not a value imported from 'exifreader/formats'`.

## [4.55.0] - 2026-11-22

### Added

- `errors.UnsupportedFormatError`, thrown when no supported format recognizes
  the input.
- The `exifreader/core`, `exifreader/formats`, `exifreader/groups`,
  `exifreader/tags/exif` and `exifreader/tags/iptc` subpaths, ES modules only,
  with their TypeScript definitions. Their modules name no `Buffer`.
  `createReader` from `exifreader/core` takes Exif and IPTC tags in `tags`, and
  its `reader.load` always returns a Promise of the tags, grouped by default
  and flat with `expanded: false`. Its TypeScript type of the grouped result
  has only the groups and tags the reader composes. See
  [the composable API](https://github.com/mattiasw/ExifReader#composable-api).
- `npx exifreader analyze --imports`, which prints the `createReader` imports
  that read everything found in the given images, in place of the custom build
  configuration.
- `ExifReader.load` and `loadView` also return the thumbnail as `thumbnail`,
  the same value as `Thumbnail`. It is not enumerable, so `Object.keys` and
  `JSON.stringify` give what they gave before.

### Changed

- Input that no supported format recognizes now throws an
  `errors.UnsupportedFormatError`. It is still an `Error` with the message
  `Invalid image format`, but its `name` is now `UnsupportedFormatError`, so
  `String(error)` changes to `UnsupportedFormatError: Invalid image format`.
- The `description` of a tag read from the Exif data, its thumbnail, MPF and
  maker note tags included, is now a string where it was a number. This
  includes a numeric tag with no description of its own: the `description` of
  `PixelXDimension` is now `'640'` rather than `640`. The descriptions of
  `GPSLatitude`, `GPSLongitude`, `GPSDestLatitude` and `GPSDestLongitude` stay
  the decimal coordinate as a number. When their value holds fewer than three
  `[numerator, denominator]` pairs, the `description` is now `NaN`. Before, it
  was a string such as `'31, 1'`.

### Deprecated

- The custom build is deprecated and will be removed in v5. The composable
  subpaths (`exifreader/core` and the others) replace it;
  [Migrating to the composable API](https://github.com/mattiasw/ExifReader#migrating-to-the-composable-api)
  lists what differs. Removed in v5: the
  `exifreader` key in `package.json`, `npx exifreader build`, the `postinstall`
  rebuild (already deprecated), the string-replace pass in `webpack.config.js`
  and the Babel tag filter (`bin/TagFilterPlugin.js`). `npx exifreader build`
  now prints a pointer to the composable API.
- The `Thumbnail` key in the result of `ExifReader.load` and `loadView`. Read
  `thumbnail` instead. Removed in v5.

### Fixed

- Bundling `exifreader/dist/exif-reader.js` for the browser with webpack 5 no
  longer fails on `http` and `https`: `package.json` now maps `fs`, `http` and
  `https` to `false` for browser builds.
- TypeScript now finds the type definitions for `exifreader/dist/exif-reader`
  and `exifreader/dist/exif-reader.js`, the import the README gives for a
  custom build in a browser bundle. A `strict` project failed on it with
  TS7016.
- TypeScript now finds the type definitions for `exifreader/src/exif-reader`,
  `exifreader/src/exif-reader.js` and the
  `./node_modules/exifreader/src/exif-reader.js` import the README gives for
  React Native. A `strict` project failed on them with TS7016.
- IPTC text is now decoded with the block's `Coded Character Set` also when
  that tag is left out by `includeTags` or `excludeTags` (in `ExifReader.load`
  or in `reader.load` on a reader composed with `tagFilter`) or by a custom
  build. Before, ISO-8859 text such as a Cyrillic `Headline` came out as the
  wrong characters.
- `includeTags`: a group set to `false` is now left out. Before,
  `includeTags: {exif: true, gps: false}` still returned `gps`.
- TypeScript now declares the `mpf` group of the expanded result of `load` and
  `loadView` (`tags.mpf.Images`, `tags.mpf.MPFVersion` and the other MPF tags).
  Reading `tags.mpf` failed with TS2339.
- TypeScript now declares every Exif tag the library reads, among them
  `LensSpecification`, `HostComputer` and `ApplicationNotes`. They can now be
  read without a cast from the expanded result of `load` and `loadView` and
  from a `createReader` reader whose `tags` ask for them. In the flat result
  these names were typed through its index signatures, always present and
  with a string `value`. Like the other Exif tags they are now optional and
  typed by the shapes the library returns, so a read such as
  `tags.Rating.value` may need a check for `undefined` and a narrowing.
- TypeScript now types these Exif tags as the library returns them: the
  `value` of `WhitePoint`, `PrimaryChromaticities`, `YCbCrCoefficients`,
  `ReferenceBlackWhite`, `GPSTimeStamp`, `GPSDestLatitude`,
  `GPSDestLongitude`, `FlashEnergy`, `GPSHPositioningError`, `GPSDOP`,
  `GPSSpeed`, `GPSTrack`, `GPSDestBearing` and `GPSDestDistance` as
  `[numerator, denominator]` pairs, of `GPSVersionID` as an array of numbers,
  of `BitsPerSample`, `StripOffsets`, `StripByteCounts`,
  `ComponentsConfiguration` and `FlashpixVersion` also as a single number
  when one value is stored, and of `ExifVersion`, `FlashpixVersion`,
  `MPFVersion` and `SceneType` also as strings when a writer stores them as
  ASCII. The descriptions of `GPSLatitude`, `GPSLongitude`, `GPSDestLatitude`
  and `GPSDestLongitude` are now typed as numbers, the decimal coordinate the
  library returns, and their values also as a single pair or any number of
  pairs, which the library returns when a file does not store three. A read of
  these tags may now need a narrowing.

### Security

- `ExifReader.load` and `loadView` now treat a `decompress.maxDecompressedSize`
  of `NaN` as the default limit of 128 MiB. Before, `NaN` removed the limit:
  compressed metadata was decompressed with no bound on its total size, and a
  custom `brotli` or `deflate` function was given a `maxOutputLength` of `NaN`,
  which Node's zlib reads as no limit.

## [4.54.0] - 2026-11-03

### Changed

- A PNG's text chunks (tEXt, iTXt and zTXt) are read up to the first 4096;
  the rest are left out of the tags but still covered by `metadataRange`.
  Real files carry a few text chunks, a few dozen at most; the bound keeps
  a crafted file with hundreds of thousands of them from exhausting memory.
- A metadata part whose reader throws is now left out on its own, whichever
  part it is. Before, a throwing reader made `load` throw, and for an Exif
  block embedded in a PNG raw profile or a JPEG XL brob box it dropped every
  group that block carried.

## [4.53.0] - 2026-11-02

### Added

- Tags stored with the Exif 3.0 UTF-8 field type, or with the TIFF SBYTE,
  SSHORT, FLOAT or DOUBLE types, are now read instead of being left out.

### Changed

- A custom build with `png` and without `exif` no longer lists a PNG's eXIf
  chunk in `metadataRange`, a chunk such a build does not parse.
  `metadataRange.end` can be smaller as a result, and `length: 'auto'` rejects
  a PNG whose only listed chunk was that one.

### Fixed

- `metadataRange.buffer` from `ExifReader.load` with `length: 'auto'` is now
  trimmed to the metadata for an ArrayBuffer or SharedArrayBuffer created in
  another realm, such as an iframe, instead of holding the whole input.
- The README now says that Yarn 4.14 and later disable dependency build
  scripts by default, so with those versions the deprecated install-time
  custom build runs only with build scripts enabled. It no longer claims that
  `npx exifreader build` avoids the `node_modules` install that Yarn 2+ needs
  (`nodeLinker: node-modules`, not Plug'n'Play).

### Security

- The README now says that, for a parser you pass in `domParser` or set as
  the global `DOMParser`, the limits on XMP element nesting (256 levels) and
  markup nodes (250,000) hold only with `@xmldom/xmldom` 0.9.12 or later.
  `linkedom` and other parsers read some markup differently from
  `@xmldom/xmldom` 0.9, well-formed markup included, so with them a crafted
  file can get past these limits. With `linkedom` 0.18.13 a crafted 1 MB
  packet blocked `load()` for about a minute. The README no longer presents
  `linkedom` as an equal choice to `@xmldom/xmldom` and says to use it only
  for files you trust. ExifReader's behavior has not changed.
- An ASCII-typed UserComment, GPSProcessingMethod, GPSAreaInformation,
  XPTitle, XPComment, XPAuthor, XPKeywords or XPSubject tag is now described
  as its text (its strings joined with `, `), and its description no longer
  reads the whole value as character codes or copies it into a byte buffer.
- When there is no `domParser` option and no global `DOMParser`, ExifReader
  now skips XMP with a warning if the `@xmldom/xmldom` it loads is older than
  0.9.12 or its version cannot be read. That copy can be the one at the top of
  `node_modules` instead of ExifReader's own, when ExifReader is installed
  without optional dependencies or when an npm override, a Yarn resolution or
  a pnpm override pins `@xmldom/xmldom` below 0.9.12. ExifReader checks the
  limits on XMP element nesting and markup nodes the way 0.9.12 reads markup,
  so with an older copy a crafted file could make parsing slow: with 0.8.15 a
  crafted 1 MB packet blocked `load()` for about 27 seconds. To keep parsing
  XMP, have `@xmldom/xmldom` 0.9.12 or later where Node resolves it, or pass a
  parser in the `domParser` option.
- XMP packets with a DOCTYPE or another markup declaration are now left out
  before parsing. A browser's native `DOMParser` expands the internal entities
  declared in a DOCTYPE into elements, which got past the limits on XMP
  element nesting (256 levels) and markup nodes (250,000).

## [4.52.0] - 2026-10-23

### Changed

- Custom builds now install their build toolchain with `--ignore-scripts`, so
  the install scripts of the toolchain packages and their dependencies no
  longer run during a custom build.

### Security

- A custom `brotli` or `deflate` function without a limit of its own could be
  made to decompress far beyond `maxDecompressedSize` by a small crafted PNG or
  JPEG XL file, because ExifReader could only check the result afterwards.
  Every custom `brotli` or `deflate` function now receives the most bytes it
  may produce as `{maxOutputLength}` in a second argument. Passing it on to a
  decompressor that takes the same option, such as Node's `zlib.inflateSync`,
  makes decompression stop there.
- Every failure of a custom `brotli` or `deflate` function after the first in
  one `load()` or `loadView()` call now counts against `maxDecompressedSize`,
  so a file of many corrupt compressed blocks no longer makes it decompress up
  to the limit for each block.
- A custom `brotli` or `deflate` function that returns a Promise is now called
  for the next compressed block only after its previous call has settled, so
  blocks started together can no longer each be told the whole remaining
  `maxDecompressedSize`.
- The README and the type definitions now say that tag filtering removes
  parsed tags only, not the raw data they came from, such as `xmp._raw`. The
  output itself has not changed.

## [4.51.0] - 2026-10-21

### Added

- `ExifReader.load` accepts any typed array, such as a `Uint8Array`, and a
  `DataView`, including a window into a larger buffer (GitHub issue #532).

### Changed

- A Node `Buffer` that spans its whole underlying `ArrayBuffer` is no longer
  copied before parsing (a pooled or sliced `Buffer` still is), so, as with an
  `ArrayBuffer`, a typed array or a `DataView`, it must not be modified while an
  async load runs.
- An unsupported input to `load` throws a `TypeError` that names the accepted
  types instead of `Error: DataView: Passed buffer type is unsupported.`
- Custom builds now contain the format detection code for every metadata kind
  the included file formats can carry. Measured on six configurations,
  including the README examples, custom builds are between about 2.2 KB
  smaller and 0.6 KB larger than in 4.50.0 (minified, before gzip).
- A custom build with `png` and without `xmp` no longer returns a PNG's XMP
  iTXt chunk as the PNG text tag `XML:com.adobe.xmp` (nor a `pngText` group made
  from that chunk alone), and no longer lists it in `metadataRange`, so
  `length: 'auto'` rejects a PNG whose only listed chunk was that one.
- A custom build can now print the warnings the full build prints while
  locating metadata: the HEIC/AVIF warning about 64-bit `iloc` fields in
  builds with none of `exif`, `xmp` and `icc`, the HEIC/AVIF warning about
  `iloc` construction method 2 for an Exif item in builds without `exif` and
  for an XMP item in builds without `xmp`, and the warning about several Exif
  segments in a JPEG in builds without `exif`.
- Objects that only imitate a Node `Buffer`, with `readUInt8` and the other read
  methods but without being a typed array, are no longer accepted. A Node
  `Buffer` is a `Uint8Array` and still works. In 4.50.0 such objects worked
  only for TIFF and GIF files, and every other format threw a `TypeError` from
  inside the parser.
- Internal function signatures under `src/` changed (`Tags.read` and `readIfd`
  take the tag dictionaries as an argument) and the internal module
  `src/dataview.js` no longer exists. `src/exif-reader.js` is the only
  documented deep import.

### Fixed

- `ExifReader.load(file)` with a `File` in Node and Bun no longer rejects with
  `ReferenceError: FileReader is not defined`. A `File` is now read with
  `Blob.prototype.arrayBuffer`, and browsers without that method still use
  `FileReader`. A `Blob` that is not a `File`, such as one from Node's
  `fs.openAsBlob` or from `response.blob()`, is still rejected: wrap it as
  `new File([blob], 'name')`.
- Custom builds that leave out `exif` or `thumbnail` no longer include the
  thumbnail module.

## [4.50.0] - 2026-10-12

### Changed

- The package now declares an `exports` map. `exifreader`,
  `exifreader/package.json`, `exifreader/src/*` and `exifreader/dist/*` resolve
  as before, including the extension-less `exifreader/src/exif-reader` and
  `exifreader/dist/exif-reader`, which now also resolve for ES module imports
  in Node and Deno.
- With Node, Deno, esbuild and Rollup, any other `src/` path now needs its
  `.js` extension: `exifreader/src/tags.js` resolves, `exifreader/src/tags` no
  longer does.
- `bin/`, `webpack.config.js`, `babel.config.json` and `exif-reader.d.ts` can
  no longer be imported by bare specifier. Nothing in the package resolves
  them that way, and the CLI reads them by file path. TypeScript users still
  get `exif-reader.d.ts` through the `types` condition and field.
- The map has a `browser` condition that points at the ES module source, so
  tools that apply the `browser` condition without the `module` condition keep
  getting it: esbuild with an explicit `conditions` list, which is what
  Cloudflare's Wrangler runs, bundles the source as before. Metro resolving for
  the web platform now gets the source instead of the UMD file, with identical
  behavior.
- The map has a `node` condition that points at the UMD file, so bundlers that
  target Node (esbuild with `platform: 'node'`, webpack with `target: 'node'`,
  Bun's bundler with `--target=bun`, and other tools that apply the `node`
  condition) bundle the same file Node loads. For webpack's default Node
  configuration and for `bun build --target=bun` this changes the bundled file
  from the ES module source to the UMD file. It parses images the same way, and
  the bundler includes `@xmldom/xmldom` in the bundle when that package is
  installed, instead of loading it from `node_modules` at run time. When
  `@xmldom/xmldom` is not installed, webpack reports a missing optional module
  and the build still works. Like any CommonJS file, the UMD file needs the
  bundler to support CommonJS: Rollup needs `@rollup/plugin-commonjs`, and
  Vite's development server needs exifreader left out of `ssr.noExternal`.

### Fixed

- Bundling `require('exifreader')` for the browser with esbuild now works.
  esbuild now bundles the ES module source, as webpack, Vite, Rollup and Parcel
  already did, instead of picking the UMD file and failing on its `http` and
  `https` requires.
- Loading a file path or a URL in Node now works when exifreader is in an ES
  module bundle made by a tool other than webpack (esbuild with
  `format: 'esm'`, Vite's SSR build with exifreader in `ssr.noExternal`, and
  the tools built on them), and when the ES module source is loaded directly by
  Node, Bun or Deno. Before, only the UMD file loaded by Node itself and
  webpack bundles could do this. On Node, those setups need 20.16 or later on
  the 20 line, or 22.3 or later. The UMD file loaded by Node itself keeps
  working on every supported version. The UMD file finds `@xmldom/xmldom` as
  before, and bundlers include it when it is installed. Outside webpack the ES
  module source gets no implicit `@xmldom/xmldom`: for XMP, pass the
  `domParser` option as described in
  [Parsing XMP tags when not in a DOM environment](https://github.com/mattiasw/ExifReader#parsing-xmp-tags-when-not-in-a-dom-environment).

## [4.49.0] - 2026-10-11

### Added

- JPEG XL files with a Brotli-compressed Exif box return the thumbnail, the
  IPTC, XMP, ICC and Photoshop tags and the Canon and Pentax maker notes that
  the Exif data carries, as files with an uncompressed Exif box do.
- PNG files with Exif in a `Raw profile type exif` text chunk return the
  Photoshop tags, the Canon and Pentax maker notes and the IPTC, XMP and ICC
  tags that the Exif data carries, as files with an `eXIf` chunk do. A
  `Raw profile type iptc` chunk in the same file takes precedence over IPTC
  tags in the Exif data.
- HEIC/HEIF and AVIF files return the image width and height, as `Image Width`
  and `Image Height` in the `file` group, and the number of color components
  and their bit depth, as `Color Components` and `Bits Per Sample`.
  `Bits Per Sample` is left out when the components differ in bit depth. These
  describe the primary image, so an iPhone photo reports the full photo size
  rather than that of one of its tiles or its thumbnail.

### Fixed

- The support table in the README no longer marks any cell as untested. MPF is
  a JPEG APP2 structure with no place in TIFF, PNG, HEIC/HEIF, AVIF, WebP or
  JPEG XL, so those cells now say not applicable. Photoshop tags are read from
  the Exif data of PNG, HEIC/HEIF, AVIF, WebP and JPEG XL files just as they
  are from TIFF, so those cells now say partially supported.
- The support table in the README now says that IPTC tags are read from the
  Exif data of HEIC/HEIF, AVIF, WebP and JPEG XL files, and that ICC tags are
  read from the Exif data of JPEG XL files, instead of marking them as not
  supported. The custom build and tag filtering sections of the README no
  longer say that only TIFF files read IPTC, XMP and ICC tags from the Exif
  data.
- The Exif `ExifVersion` and `FlashpixVersion`, the `InteroperabilityVersion`
  and the MPF `MPFVersion` tags written as ASCII text, as some cameras do, now
  have that text as their description, such as `0220`, instead of a single
  wrong character.
- An Exif tag whose description is looked up in a fixed list of values, such
  as `SampleFormat`, `InkSet` or `SecurityClassification`, and that was stored
  as ASCII text naming an `Object.prototype` member, such as `constructor`,
  was described as that member, for example the `Object` function, or as its
  source text. Such a value is now described as `Unknown`.
- The IPTC `ObjectData Preview File Format Version` tag, which the IIM
  specification stores as a 2-octet number, was described as its raw bytes,
  and a text value naming an `Object.prototype` member, such as `constructor`,
  was described as that member, for example the `Object` function. It is now
  described as the version name for its preview file format, such as `1.02`
  for JFIF version 1, as the version number when the format and version pair
  is unknown, or as its own text when it is text that names no known version.
- The Exif `SampleFormat` tag of an image with one sample per pixel, such as a
  grayscale TIFF, now has its format as its description, such as `Unsigned`,
  instead of `Unknown`.
- The Exif `ComponentsConfiguration` tag now has its components as its
  description, such as `YCbCr`, instead of an empty text. The description read
  the component bytes as ASCII digits, which files do not store.
- A box in a JPEG XL, HEIC/HEIF or AVIF file with too few bytes for its own
  header, or in JPEG XL for the 4-byte field its content starts with, had the
  missing bytes read from the data after it. A JPEG XL file with such an
  `Exif` or `jxlp` box could then return Exif tags or an image width and
  height read from there. The content of such a box is no longer read, or
  reading stops at that box.

### Security

- The thumbnails in the Exif data of compressed PNG text chunks are read only
  up to twice the file size plus 64 KiB in total. A small file could otherwise
  make the library copy out thumbnails many times its own size. The thumbnail
  of a JPEG XL Brotli Exif box has the same bound.
- The text of an IPTC dataset in a block without a `Coded Character Set`
  dataset was converted one character at a time: a crafted JPEG with about
  8 MiB of IPTC `Caption/Abstract` text blocked `load()` for about 0.42
  seconds and raised peak memory to about 130 MB. The text is now converted
  in chunks, so the same file takes about 0.17 seconds and peaks at about
  120 MB.
- The descriptions of IPTC datasets such as `Date Created` built their text
  one character at a time, whatever the `Coded Character Set`: a crafted JPEG
  with about 8 MiB of `Date Created` blocked `load()` for about 0.4 seconds
  and raised peak memory to about 129 MB. The text is now converted in chunks,
  so the same file takes about 0.16 seconds and peaks at about 110 MB.
- The descriptions of the Exif `ComponentsConfiguration`, `WhitePoint` and
  `PrimaryChromaticities` tags built a separate text for every element of the
  value before joining them: a crafted TIFF with an 8 MiB
  `ComponentsConfiguration` value raised peak memory to about 290 MB and
  blocked `load()` for about 0.4 seconds. The description is now built in
  chunks, so the same file peaks at about 235 MB and takes about 0.35
  seconds. An 8 MiB list of fractions in `WhitePoint` or
  `PrimaryChromaticities` now peaks at about 290 MB instead of about 365 MB.
- A `WhitePoint` or `PrimaryChromaticities` value that was not a list of
  fractions, such as 8 MiB of bytes, was described as `undefined/undefined`
  for every element: a description of about 176 million characters that
  raised peak memory to about 1,260 MB and blocked `load()` for about 2.3
  seconds. Such a value is now described as its values joined with `, `, as
  other tags are, so the same file peaks at about 450 MB and takes about 0.6
  seconds.

## [4.48.1] - 2026-10-10

### Fixed

- The TypeScript type for Pentax maker notes now names the K-3 III camera
  orientation `CameraOrientation`, as the library returns it, instead of
  `Orientation`, so `Orientation` in the flat result is optional again. It
  also marks `PentaxVersion`, `PentaxModelID`, `CameraOrientation`,
  `RollAngle` and `PitchAngle` optional, since a file may lack any of them.
- The TypeScript type for Canon maker notes now marks `AutoRotate` optional,
  since the library returns it only when the Canon `ShotInfo` tag holds it.
  Reading `AutoRotate.value` without a check no longer type-checks.
- A Canon maker note whose `ShotInfo` tag is stored with a type other than
  SHORT could return an `AutoRotate` value that is not a number, such as an
  array for RATIONAL. Such a value is now left out.
- In environments without `TextDecoder`, a PNG `tEXt` or `iTXt` chunk with
  empty text made `load()` fail. The tag now gets an empty value, as it does
  with `TextDecoder`.
- An XMP structure member, list item member, `rdf:value` child or qualifier
  whose name is the name of an `Object.prototype` method, such as
  `hasOwnProperty` or `toString`, is now returned with `_` appended, as
  top-level XMP properties are since 4.48.0. Under its own name it could hide
  that method on the tag value or on its `attributes` object, so calling
  `hasOwnProperty()` on it, or converting it to a string, could throw. The
  attribute names inside a qualifier that holds child elements are now kept
  in objects without a prototype, for the same reason.
- `includeTags.exif` with a numeric GPS or Interoperability tag id, such as
  `2` for `GPSLatitude` or `0x1001` for `RelatedImageWidth`, returned none of
  those tags, because only a tag name added the `GPS Info IFD Pointer` or
  `Interoperability IFD Pointer` dependency that makes the sub-IFD get read.
- The `LensSpecification` description showed only the long-end maximum
  aperture, so an 18-55 mm f/3.5-5.6 lens read `18-55 mm f/5.6`. It now shows
  both apertures, `18-55 mm f/3.5-5.6`, and a single focal length for a prime
  lens, `50 mm f/1.4` instead of `50-50 mm f/1.4`.

### Security

- Nothing limited how many Photoshop image resources ExifReader read from
  the Exif `PhotoshopSettings` tag: a crafted TIFF whose 4 MiB
  `PhotoshopSettings` value held about 300,000 tiny resources raised peak
  memory to about 385 MB and blocked `load()` for about 2 seconds, against
  about 167 MB for one plain 4 MiB tag value. At most the first 4,096
  Photoshop image resources in the `PhotoshopSettings` value are now read, so
  the same file peaks at about 220 MB and takes under 0.4 seconds. Real files
  carry a few dozen resources.
- Reading `Thumbnail.base64`, or `base64` of an MPF image, used memory far
  above the image size: for an 8 MiB thumbnail it took about 0.8 seconds and
  raised peak memory about 355 MB above loading the file. The image is now
  converted to base64 with `Buffer` in Node.js and in chunks elsewhere. The
  same read now takes about 6 ms and raises peak memory by about 11 MB in
  Node.js, and by about 45 MB in a browser-like environment without `Buffer`.
- The descriptions of the Exif `UserComment` and the GPS
  `GPSProcessingMethod` and `GPSAreaInformation` tags converted their text
  one character at a time: a crafted TIFF with an 8 MiB `UserComment` raised
  peak memory to about 550 MB and blocked `load()` for about 0.75 seconds.
  The text is now converted in chunks, so the same file peaks at about
  230 MB and takes about 0.3 seconds.
- The descriptions of the Exif `ExifVersion` and `FlashpixVersion`, the
  `InteroperabilityVersion` and the MPF `MPFVersion` tags converted their
  value one character at a time: a crafted TIFF with an 8 MiB `ExifVersion`
  raised peak memory to about 485 MB and blocked `load()` for about 0.65
  seconds. The value is now converted in chunks, so the same file peaks at
  about 235 MB and takes about 0.3 seconds.
- In environments without `TextDecoder`, the text of an uncompressed PNG
  `tEXt` or `iTXt` chunk was converted one character at a time and used
  memory far above its size: an 8 MiB `tEXt` chunk raised peak memory to
  about 565 MB and took about 0.7 seconds. It is now converted in chunks, so
  the same file peaks at about 105 MB and takes about 0.05 seconds.
- A PNG made of many small text chunks used memory far above the file size:
  8 MiB of empty `tEXt` chunks raised peak memory to about 265 MB with
  `async: true`. This applied to `tEXt`, `iTXt` and `zTXt` chunks alike.
  Less is now kept per text chunk while the file is read, and the same file
  now peaks at about 126 MB.
- An Exif `ApplicationNotes` tag stored as ASCII text or as two or more
  rational numbers was converted to XMP, although XMP writers store the
  packet in this tag as bytes: a crafted TIFF with an 8 MiB ASCII
  `ApplicationNotes` value blocked `load()` for about 0.5 seconds. Such a tag
  is no longer converted to XMP, so the same file takes about 0.24 seconds,
  and with `expanded: true` it no longer leaves an empty `xmp` group.
- With `includeOffsets: true`, a crafted file made of many small metadata
  segments (PNG chunks, JPEG APP segments, WebP chunks, JPEG XL boxes, HEIC
  and AVIF item extents) made `metadataRange.blocks` grow without bound: 8 MiB
  of nine-byte JPEG APP0 segments raised peak memory to about 225 MB, against
  about 84 MB without `includeOffsets`. `metadataRange.blocks` now records at
  most 4,096 of the metadata containers found in the file, the last one
  widened to cover the rest, so the same file peaks at about 86 MB.
- 4.48.0 said that `@xmldom/xmldom` 0.8.15 or later on the 0.8 line was
  enough for the `domParser` option. It is not enough for the limits 4.48.0
  added on XMP element nesting (256 levels) and markup nodes (250,000):
  ExifReader checks them the way `@xmldom/xmldom` 0.9 reads the markup, and
  0.8 reads some malformed markup differently, so with 0.8 these limits do
  not stop a crafted packet from making parsing slow or using a lot of
  memory. With 0.8.15 a 1 MB packet blocked `load()` for about 27 seconds.
  Use 0.9.12 or later for a parser you pass in `domParser`, and for the
  `@xmldom/xmldom` at the top of your `node_modules` if you install without
  optional dependencies or bundle ExifReader for Node.js with webpack, since
  ExifReader then loads that copy.

## [4.48.0] - 2026-10-09

### Added

- The Exif thumbnail is now returned as `Thumbnail` for PNG files whose Exif
  is stored in a `Raw profile type exif` text chunk, as ImageMagick writes it.
  This works for tEXt and uncompressed iTXt chunks, and for zTXt and
  compressed iTXt chunks with `async: true`. When the PNG also has an eXIf
  chunk with a thumbnail, the eXIf thumbnail is returned.

### Changed

- `load()` now rejects for a file path, URL or `File` object when `length` is
  not a finite non-negative number or `'auto'`, such as the string `'1024'`,
  `NaN`, `Infinity` or a negative number. Such a value was ignored and the
  whole file was read.
- In browsers and wherever `Buffer` is not defined, a URL-encoded data URI
  that writes a byte above 0x7F as the character with that code, either
  literally or as its UTF-8 escapes such as `%C2%89` for 0x89 (what
  `encodeURIComponent` of a binary string gives), now decodes to the UTF-8
  bytes of that character, as it already did in Node.js. Write such a byte as
  a single escape (`%89`) or use base64.

### Fixed

- In the default flat output, an XMP or PNG text tag named `Thumbnail` no
  longer takes the `Thumbnail` key when the image has no Exif thumbnail, and
  one named `FileType` no longer takes the `FileType` key when `FileType` is
  filtered out. In expanded output, `xmp._raw` is always the raw XMP packet
  string, even when the XMP has an element or attribute named `_raw`.
- An XMP property, PNG text keyword or Photoshop resource name that is the
  name of an `Object.prototype` method, such as `hasOwnProperty`, `toString`
  or `constructor`, is now returned with `_` appended (`hasOwnProperty_`).
  Under its own name it hid that method on the result object and on its
  group, so calling `tags.hasOwnProperty()` or converting the result to a
  string threw.
- A Photoshop resource that ExifReader does not know, returned as
  `undefined-<id>` with `includeUnknown`, is now kept when `includeTags` lists
  `undefined-<id>`. It was dropped when the resource had a name in the file.
  `excludeTags` no longer drops such a resource when it lists that name from
  the file, since the resource is not returned under it.
- A custom build no longer rewrites the bundle in other projects that share it
  through a hardlink. When exifreader's postinstall is allowed to run (by
  default in pnpm 9, and in pnpm 10 when exifreader is listed in
  `onlyBuiltDependencies`), pnpm hardlinks the `dist/` files of the second and
  later projects to one copy in its store, and the build wrote through that
  link. The build now gives the project its own copy of the bundle first.
- Loading a URL now stops the download as soon as the server answers 416 or
  another error status, instead of reading the rest of the response body or
  leaving the connection open. With a numeric `length`, a 416 answer now gives
  an empty buffer with `fetch` too, as it already did over Node's `http`
  module, instead of the start of the error body.
- The README no longer lists `DataView` among the in-memory inputs that
  `length: 'auto'` accepts. For in-memory data, `load()` takes an
  `ArrayBuffer`, `SharedArrayBuffer` or Node.js `Buffer`, as its type
  definitions already said.
- `load()` no longer throws synchronously in async mode for a JPEG XL file with
  a `brob` box when the input is a Buffer that ExifReader does not detect as a
  Node.js Buffer, such as one from the `buffer` package or a Node.js Buffer
  from another vm context. Its `brob` Exif and XMP data is now read as for any
  other input.
- IPTC tags are no longer all lost when the last IPTC dataset in the image is
  truncated. The datasets before it are now returned.
- A PNG zTXt or compressed iTXt chunk whose text cannot be decompressed
  (unknown compression method, truncated data, a failing custom decompress
  function, or the decompressed-size limit reached) now gives the placeholder
  `<text using unknown compression>` as a string. It was an array of
  characters, and for iTXt the description was a run of NUL characters. A
  `Raw profile type exif` or `Raw profile type iptc` chunk that fails this way
  now also gives the placeholder instead of being left out.
- A fractional numeric `length`, such as a computed `size / 3`, is now rounded
  down. It was ignored, so the whole file or URL was read with no size limit.
- `load()` with a URL and `length: 0` no longer sends the malformed header
  `Range: bytes=0--1`. It now makes no request and rejects with
  `Invalid image format`, since zero bytes hold no metadata.
- A custom `decompress.brotli` function is no longer called for a PNG zTXt or
  iTXt chunk whose compression method is not 0, the only method PNG defines.
  Such a chunk now gives the `<text using unknown compression>` placeholder.
- A compressed PNG iTXt chunk that ends right after its compression flag no
  longer takes its compression method from the byte after the chunk. It now
  gives an empty text value, whatever follows it.
- `load()` now returns a rejected promise instead of throwing when a data URI
  cannot be decoded, such as one with invalid base64. A data URI is now
  treated as base64 only when `;base64` is in its header, not when it appears
  in a URL-encoded payload.
- A URL-encoded data URI, one without `;base64`, is now decoded byte for byte
  as browsers do, so `%FF` is the byte 0xFF. One that holds a JPEG or PNG now
  loads instead of failing with `URIError`, and the result is the same with
  and without `Buffer`.
- A base64 data URI whose payload is also percent-encoded, such as
  `data:image/png;base64,iVBORw0KGgo%3D`, is now percent-decoded before the
  base64 decode, as browsers do. It no longer fails with
  `InvalidCharacterError`, and without `atob` it no longer decodes to wrong
  bytes.
- A Canon maker note or a Pentax K-3 III `LevelInfo` value of 4 bytes or
  fewer, which the IFD entry stores in place of an offset, is now parsed from
  where it is stored instead of from a position further into the file.
- A Pentax K-3 III `LevelInfo` value shorter than 7 bytes no longer reports
  `CameraOrientation`, `RollAngle` or `PitchAngle` from the bytes that follow
  it; only the fields stored inside the value are read.
- An Exif, GPS or Interoperability IFD pointer that is negative, has no value
  or points into the 8-byte TIFF header is now skipped, and the other Exif
  tags are kept. A negative pointer made ExifReader drop all Exif tags, or
  read that sub-IFD from bytes before the TIFF header. The other two made it
  read the TIFF header as that sub-IFD, which could give made-up tags.
- A 0th IFD, MPF IFD or thumbnail (next IFD) offset that points into the
  8-byte TIFF or MPF header is now ignored. ExifReader read the header as
  that IFD, which could give made-up tags.
- XMP elements and attributes without a namespace prefix, such as properties
  in a default namespace, are now read under their own name. They were all
  read under the name `undefined`, so only the last one was kept.
- Composite tags are no longer computed from non-numeric XMP or PNG text
  values, which gave `NaN` or the raw text. Numeric XMP strings and `n/d`
  rationals are now converted, so `FocalLength35efl.value` is always a number
  and an XMP `FocalLength` such as `850/10` no longer gives a wrong
  `ScaleFactorTo35mmEquivalent`. An input of zero, a zero denominator, or a
  result that overflows or underflows the number range no longer gives a
  `FocalLength35efl`, `ScaleFactorTo35mmEquivalent` or `FieldOfView` of 0,
  `Infinity` or a meaningless value: the tag is left out instead.
- `FocalLength35efl` computed from the focal plane resolution, for images
  without `FocalLengthIn35mmFilm`, is now correct when the resolution unit is
  inches or centimeters. It was 645 or 100 times too large, which also made
  `ScaleFactorTo35mmEquivalent` too large and `FieldOfView` too small.
- `FocalLength35efl` computed from the focal plane resolution now uses the
  original pixel dimensions (`PixelXDimension` and `PixelYDimension`) instead
  of the image's stored width and height. For an image downscaled after
  capture it was far too large, which also made `ScaleFactorTo35mmEquivalent`
  too large and `FieldOfView` too small. It is now also computed for TIFF,
  HEIC and WebP images with those tags, and for PNG in expanded output, where
  it was missing. Images without those tags are unchanged.
- An ImageMagick `Raw profile type exif` or `Raw profile type iptc` profile in
  an uncompressed PNG text chunk (tEXt, or iTXt without compression) is now
  parsed into Exif or IPTC tags in every mode, as one in a compressed chunk
  already was with `async: true`. It was returned as a PNG text tag holding
  the hex dump of the profile. As with a compressed chunk, a tag found both in
  the profile and in an `eXIf` chunk now gets its value from the profile.
- With `expanded: true`, Exif from a PNG text raw profile no longer gives an
  `exif.Thumbnail` holding the thumbnail IFD tags with no thumbnail image.
  Flat output already left them out.
- Exif in compressed PNG text chunks (`Raw profile type exif`) and JPEG XL
  `brob` boxes of small files could lose tag values, such as the exposure
  time, f-number and lens model, because it shared the limit on decoded tag
  values, which is sized from the file. Each such block now adds 4 times its
  decompressed size to the limit, up to 1 MiB per file in total.
- `Thumbnail` is no longer left out when IFD0 ends exactly at the end of the
  file. When the file ends partway through an IFD0 entry, the bytes of that
  entry are no longer read as the offset to the thumbnail IFD, which could
  give made-up `Thumbnail` tags.
- `MakerNote` in Exif read from a JPEG XL `brob` box or a PNG raw profile text
  chunk, and the Pentax `LevelInfo` maker note tag from cameras other than the
  K-3 III, no longer carry an internal `__offset` property.

### Security

- A PNG iCCP chunk with a long color profile name used memory far above the
  file size: an 8 MiB iCCP chunk with no terminator raised peak memory to
  about 277 MB with `async: true`. An iCCP chunk whose profile name is longer
  than 79 bytes, or whose profile name and compression method do not fit
  inside the chunk, is now skipped.
- A PNG made of many small iCCP chunks used memory far above the file size:
  8 MiB of minimal iCCP chunks raised peak memory to about 195 MB with
  `async: true`. Only the first valid iCCP chunk was ever used, as the PNG
  spec allows only one, and later ones are no longer kept. The same file now
  peaks at about 80 MB.
- A PNG text chunk with a long keyword, iTXt language tag or iTXt translated
  keyword used memory far above the file size: an 8 MiB tEXt chunk with no
  terminator raised peak memory to about 300 MB. A PNG text chunk whose
  keyword or iTXt language tag is longer than 79 bytes is now skipped, and the
  translated keyword, which is not part of the result, is no longer collected.
- The minimum version of `@xmldom/xmldom` is now 0.9.12. With 0.9.10 or
  0.9.11, reading an XMP packet whose elements carry many attributes took
  time quadratic in their number: a 509 KB packet blocked `load()` for about
  3 seconds. A packet with many undeclared namespace prefixes took quadratic
  time as well, because ExifReader declares them on the root element before
  it retries the parse. This affects Node.js with `@xmldom/xmldom` installed
  as the default `optionalDependency`. If your lockfile pins an older 0.9.x
  version, update it, for example with `npm update @xmldom/xmldom`. If you
  pass your own `@xmldom/xmldom` parser in the `domParser` option, update
  that dependency to 0.9.12 or later (0.8.15 or later on the 0.8 line) as
  well.
- An XMP packet that was not valid UTF-8, for example because of a single
  stray byte, took about 35 times its size in memory to read: a 16 MiB packet
  took about 630 MB and one second. The same packet now takes about 150 MB
  and a quarter of a second.
- Reading a standalone XMP file with `includeOffsets`, which `length: 'auto'`
  needs, took memory far above the file size: an 8 MiB file took about 310 MB
  and almost half a second, against about 96 MB without `includeOffsets`. The
  check for the closing XMP marker now scans the bytes directly, so the file
  takes about as much memory as without `includeOffsets`.
- XMP values nested deeper than 16 levels are now left out, where the limit
  was 32 levels. Each level repeats the description of everything below it,
  so this halves the description text a crafted packet with deeply nested
  values can produce. An 8 MiB value at the deepest allowed level could raise
  peak memory to about 600 MB, and now to about 340 MB.
- An Exif text value made of many short strings separated by NUL bytes took
  more memory per byte of the file than any other kind of tag value: a
  crafted 4 MiB file of such values raised peak memory to about 450 MB,
  against about 365 MB for one whose values are plain bytes. Each string
  after the first in an Exif text value now counts against the limit on
  decoded tag values, so such a file now peaks at about 320 MB, below the
  file of plain bytes. A text value that reaches the limit keeps the strings
  read before it. This affects every format that carries Exif.
- Exif in compressed PNG text chunks (`Raw profile type exif`) and JPEG XL
  `brob` boxes could make ExifReader read IFD entries in proportion to the
  decompressed size rather than the file size: a crafted 315 KB PNG blocked
  `load()` for about 6 seconds and raised peak memory to about 330 MB. The
  number of IFD entries read from one file is now limited in proportion to its
  size, and the tags past the limit are left out, so the same file now takes
  about 2.4 seconds and 155 MB.
- In HEIC and AVIF files, a string in an item information entry (`infe` box)
  with no terminating NUL byte was read past the end of its box, up to the
  next NUL byte or the end of the file, and used memory far above the file
  size: an 8 MiB file whose item name has no terminator raised peak memory to
  about 276 MB. Each such string (item name, content type, content encoding
  and item URI) now stops at the end of its box and after at most 64 KiB, so
  the same file peaks at about 76 MB, against about 73 MB for one whose item
  name is terminated.
- An XMP packet whose elements were nested one inside the next, each
  declaring a namespace prefix, took time quadratic in the nesting depth with
  `@xmldom/xmldom` 0.9.12: a 1 MB packet blocked `load()` for about 8
  seconds. XMP packets with elements nested deeper than 256 levels are now
  left out without being parsed. Any packet nested about 2,000 levels deep
  already lost all its XMP tags to a stack overflow in ExifReader's own code.
- A base64 data URI passed to `load()` used memory far above its size: an
  8 MiB data URI holding a 6 MiB XMP packet raised peak memory to about
  445 MB and took about 0.65 seconds. The same data URI now peaks at about
  116 MB and takes about 0.09 seconds.
- A JPEG whose MPF `MPEntry` table held many entries made ExifReader build
  one MPF `Images` entry per 16 bytes of the table: an 8 MiB file whose table
  fills it raised peak memory to about 1,000 MB and blocked `load()` for about
  1.9 seconds. The MPF `Images` array now holds at most the first 256 entries
  of the table, so the same file peaks at about 280 to 340 MB and takes about
  0.4 seconds. Real MPF files carry a handful of images.
- A Photoshop `PathInformation` resource in the Exif `PhotoshopSettings` tag
  had every one of its path records decoded: a crafted 4 MiB TIFF whose
  resource held about 160,000 records raised peak memory to about 400 MB and
  blocked `load()` for about 1.7 seconds, against about 167 MB for one plain
  4 MiB tag value. At most 32,768 path records are now decoded per image,
  shared by all its `PathInformation` resources, and the records past that are
  left out of the description. The same file now peaks at about 330 MB and
  takes about 0.65 seconds, also when its records are split across two
  resources.
- Nothing limited how many elements, attributes and other markup nodes an XMP
  packet handed to the XML parser, and each one takes about 2 KB of memory in
  `@xmldom/xmldom`: a 16 MiB packet of empty elements ran a default Node.js
  heap out of memory, and so did a 308-byte JPEG XL file whose `brob` box held
  32 MiB of them compressed. XMP packets with more than 250,000 markup nodes
  (elements, attributes, comments, processing instructions, CDATA sections
  and DOCTYPE declarations), counted the way `@xmldom/xmldom` 0.9 reads the
  markup, are now left out without being parsed, so the 16 MiB packet peaks
  at about 160 MB. XMP in a JPEG XL `brob` box that decompresses to more than
  4 times the file size plus 64 KiB is left out as well, so the 308-byte file
  peaks at about 150 MB.
- A JPEG made of many small APP1 XMP segments used memory far above the file
  size: an 8 MiB file of empty XMP segments raised peak memory to about
  290 MB. Only the first 1024 XMP segments of a JPEG file, standard and
  extended counted together, are now read, far more than real files use, and
  the same file now peaks at about 85 MB.
- XMP stored in the Exif `ApplicationNotes` tag, as in TIFF files, was
  converted to text one character at a time: an 8 MiB tag took about 74 MB of
  memory and 0.15 seconds more than reading the same file without XMP, and
  now takes about 15 MB and 0.046 seconds more.
- IPTC in compressed PNG text chunks (`Raw profile type iptc`) could make
  ExifReader read IPTC datasets in proportion to the decompressed size rather
  than the file size: a crafted 446 KB PNG blocked `load()` for about 4
  seconds and raised peak memory to about 1.3 GB. An 8 MB JPEG of empty IPTC
  datasets raised it to about 380 MB. The number of IPTC datasets read from
  one file is now limited in proportion to its size, and the datasets past the
  limit are left out, so the same PNG now takes about 2.4 seconds and 580 MB,
  and the JPEG about 120 MB.
- Decoding a PNG `Raw profile type exif` or `Raw profile type iptc` profile
  copied its hex text and parsed it one byte at a time: a 348 KB PNG holding
  48 MiB of IPTC in a zTXt chunk took about 2.3 seconds and peaked at about
  580 MB. The hex text is now decoded in place, and the same PNG takes about
  1.4 seconds and 450 MB. Characters other than hex digits in the profile
  data, such as spaces or carriage returns, are now skipped.
- With `length: 'auto'`, loading a URL now stops reading each response once it
  has as many bytes as the end offset of the range that request asked for,
  when the server ignores the Range request or sends more than was asked for.
  Before, a server could answer the first request, for 128 KiB, with a
  response of any size, and all of it was kept in memory. This applies
  wherever `fetch` supports streaming response bodies, as in current browsers
  and Node.js, and in Node.js when no global `fetch` is defined. Requests that
  ask for the whole file still read all of it: after a 416 answer, and after 4
  requests that did not reach the end of the metadata. The next request can
  also still ask for up to the file size the server reports when the first
  128 KiB holds no metadata, or up to where the metadata says it ends.

## [4.47.0] - 2026-10-08

### Added

- `npx exifreader build --check` exits with an error when the installed bundle
  is the stock full build or was built from a different configuration or
  exifreader version, for use in CI. `npx exifreader build --if-needed` skips
  the rebuild when the bundle is already up to date, which makes it a good fit
  for a `prebuild` script. `npx exifreader build --config <path>` reads the
  custom build configuration from a JSON file and takes priority over
  `EXIFREADER_CUSTOM_BUILD` and `package.json`. The CLI also warns when a
  workspace package builds into an exifreader copy shared with other workspace
  packages (a hoisted `node_modules/exifreader` or pnpm's workspace root store),
  since the last build wins there. Each custom build now records its
  configuration and version in `dist/.exifreader-custom-build.json`.
- `npx exifreader analyze <paths...>` reads sample images and directories with
  the full library and prints the smallest `include` configuration that reads
  everything found in them. `--write` puts it in `package.json`.
  `npx exifreader build --auto <paths...>` analyzes and builds in one step, and
  `npx exifreader build --verify <paths...>` compares the installed bundle with
  the full library on those images and exits with an error on any difference.

### Fixed

- Custom builds with an `exif` tag list no longer lose the value descriptions
  of included tags that use a lookup table. Tags such as FillOrder or
  SensitivityType described every value as 'Unknown'.
- XMP element text is no longer lost when it spans several DOM nodes. With
  `linkedom`, text containing an entity or character reference such as
  `&amp;` came out as an empty object. A CDATA section, an XML comment or a
  processing instruction inside `rdf:RDF` dropped the whole XMP group except
  `_raw`. CDATA text is now read, and comments and processing instructions
  are ignored.
- With `linkedom`, reading XMP took time quadratic in the number of child
  nodes or attributes of an element, so a small packet (for example an
  element with thousands of `&amp;` references, about 60 KB) could take tens
  of seconds.
- `includeTags: {composite: true}`, or a list of composite tag names,
  returned no composite tags (`FocalLength35efl`, `ScaleFactorTo35mmEquivalent`
  and `FieldOfView`) for any image since the include filters were added in
  4.36.0, because the Exif sub-IFD holding the tags they are computed from was
  not read.
- An XMP list whose items are structures with a member named `value`, such as
  `xmpDM:cuePointParams`, was described as
  `value: undefined; attributes: undefined; description: undefined` per item
  instead of by the members of each item.

### Security

- Decoding the XPTitle, XPComment, XPAuthor, XPKeywords and XPSubject tags
  took time quadratic in the length of a run of NUL characters in the value,
  so a small file (for example an 80 KB TIFF) could block `load()` for
  seconds. An XP tag stored as a single number was also decoded as that many
  zero bytes, so a TIFF of a few hundred bytes could block `load()` for
  seconds and use over a gigabyte of memory. Such a tag now gets an empty
  description.
- A PNG with thousands of compressed text chunks (zTXt or compressed iTXt)
  read with `async: true` took time quadratic in the number of chunks and
  memory far above the file size: a 223 KB file took about 8 seconds and
  500 MB. Decompressions now run a few at a time, their results are merged in
  linear time, and at most 255 compressed text chunks are decompressed per
  file.
- Fixed a denial-of-service vulnerability where a crafted XMP packet in any
  image format, or a standalone XMP file, could block `load()` for minutes to
  hours. Two steps took super-linear time: trimming the end of the packet
  before parsing (cubic), and, when the packet failed to parse, checking
  whether the error was a missing namespace (quadratic in the length of the
  error message, which can repeat part of the packet). Both are now linear.
  This affects environments where a DOM parser is available: web browsers, and
  Node.js when the `domParser` option is used or when `@xmldom/xmldom` is
  installed (which it is by default, as an `optionalDependency`).
- A long text value in an XMP packet took time and memory far above its size
  to read: an 8 MB value took about 3 seconds and 800 MB. Text directly inside
  an element with `rdf:parseType="Resource"`, or inside an `rdf:Description`
  nested in a property, took about 7 seconds per MB. Values like these fit in
  formats that allow large XMP packets, such as PNG, WebP and JPEG with
  extended XMP.
- The `maxDecompressedSize` limit applied to each compressed metadata block
  separately, so a PNG with many small compressed text chunks, or a file with
  several compressed blocks in other formats, could make `load()` with
  `async: true` keep many times the limit: a 131 KB PNG kept 128 Mi
  characters with a 17 MiB limit. The limit now applies to the total
  decompressed size of all compressed blocks in the file, and once a block
  would go over it, that block and the remaining compressed blocks are
  skipped.
- With a numeric `length`, loading a URL now stops reading after `length`
  bytes when the server ignores the Range request and sends the whole file,
  so a large or endless response no longer uses up all memory. This applies
  wherever `fetch` supports streaming response bodies, as in current browsers
  and Node.js, and in Node.js when no global `fetch` is defined.
- With `async: true` and a custom `decompress.deflate` or `decompress.brotli`
  function, a PNG zTXt or compressed iTXt chunk with no compressed text after
  its header, or a custom decompression function that throws (for PNG text, a
  compressed PNG ICC profile, or JPEG XL `brob` Exif and XMP boxes), made
  `load()` and `loadView()` throw synchronously instead of returning a
  promise, so a caller handling errors with `.catch()` got an uncaught
  exception. Such a text chunk now gets the usual placeholder value, such an
  ICC profile or `brob` box is skipped, and the other tags are returned.
- XMP values nested many levels deep took time and memory far above their
  size to read, because every level built the descriptions of all levels below
  it again: a 248 KB WebP with a value nested 1000 levels deep took about 43
  seconds and 1.1 GB. Each description is now built once, and a tag whose
  value would nest deeper than 32 levels is left out.
- A HEIC or AVIF file whose iloc box used 8-byte offset, length or index
  fields logged one console warning per such field, so a crafted 8 MB file
  logged over a million warnings (about 125 MB) and blocked `load()` for
  seconds. The warning is now logged once instead of once per field.
- A tag name taken from the file that was `__proto__` (a Photoshop image
  resource name, an uncompressed PNG text chunk keyword, or any XMP tag when
  `includeTags` or `excludeTags` is used) replaced the prototype of the object
  holding the tags instead of becoming a tag, so the tag was lost and its
  fields (such as `value` and `description`) showed up as keys of the group.
  It is now kept under its own name. A PNG text chunk with the keyword
  `__exif` or `__iptc` is now read as a PNG text tag instead of being merged
  into the Exif or IPTC group.
- Reading an Exif ASCII tag value built several intermediate values per
  character, so a crafted file with long ASCII tags pointing into its own data
  made `load()` use memory far above the file size: a 2 MB JPEG took about
  600 MB and one second. ASCII values are now decoded without per-character
  intermediate data. This affects every format that carries Exif.
- The decoded tag values of the Canon and Pentax maker notes and of the MPF
  block in a JPEG each had their own size limit, separate from the one for the
  Exif data, so one crafted file could decode about 12 times its size in tag
  values. They now share one limit with the Exif data.
- An Exif text value made of many short strings that are not valid UTF-8 took
  about 2.5 microseconds per string to read, so a crafted 2 MB file in any
  format that carries Exif could block `load()` for about 11 seconds, most of
  it spent throwing and catching an error for each string. Such strings are
  now recognized without trying to decode them. The same applies to IPTC
  values and to XMP values read from a packet that is not valid UTF-8.
- The Exif data in a compressed PNG text chunk ("Raw profile type exif") and
  in a JPEG XL `brob` box had a decoded tag value limit sized from the
  decompressed data instead of the file, so a crafted 2 KB PNG could decode
  about 4 MB of tag values. They now share the file's limit with the rest of
  the Exif data.

## [4.46.0] - 2026-09-26

### Fixed

- XMP packets are now decoded as UTF-8 before they are parsed, so non-ASCII
  text comes out correctly in tag values, attributes and `xmp._raw`. A packet
  that is not valid UTF-8 is parsed with one character per byte and each value
  is then decoded on its own where it is valid UTF-8, as before. Previously
  the whole packet was parsed as one character per byte and each value was
  decoded afterwards, which left `value` (but not `description`) as mojibake
  for element text. With the `@xmldom/xmldom` parser (the default in Node.js)
  it also broke any character whose UTF-8 encoding contains the byte 0x85,
  such as `Å`, some Cyrillic and Arabic letters, and many CJK characters: the
  parser turned that byte into a line break before parsing, so element text
  was corrupted in both `value` and `description`, and in attribute values
  the decoding then threw and the whole XMP group was dropped except for
  `_raw`. A numeric character reference above U+00FF, or single-byte encoded
  text, in an attribute value dropped the group in the same way under every
  parser. If you worked around this by decoding `value` yourself, remove that
  step, since `decodeURIComponent(escape(...))` throws `URIError` on decoded
  non-ASCII text.

## [4.45.2] - 2026-09-21

### Changed

- A custom build that excludes the `exif` module is now a little smaller. It
  no longer carries the code that computes the `gps` group of the expanded
  result (`Latitude`, `Longitude` and `Altitude`), which is derived from Exif
  GPS tags and so could never be produced in such a build. A build with only
  PNG support (`{"include": {"png": true}}`) goes from 35459 to 34666 bytes,
  around 0.2 KiB gzipped. A custom build that includes `exif` produces a
  byte-identical bundle.

### Fixed

- ICC text tags, such as the copyright notice in older profiles, no longer
  have up to six characters cut off at the end.
- An ICC profile with a large text or description tag, over 64 KB in some
  JavaScript engines, no longer loses all of its ICC tags.
- Reading the text metadata (tEXt, zTXt or iTXt chunks) of a PNG image no
  longer throws an error when the image is passed in as a `Buffer` from the
  `buffer` package, the Buffer polyfill used in browser bundles.
- Reading the ICC profile (iCCP chunk) of a PNG image with `async: true` no
  longer throws an error when the image is passed in as a `Buffer` from the
  `buffer` package, the Buffer polyfill used in browser bundles.
- A malformed ICC profile whose description or localized-text tag starts in its
  last few bytes no longer loses every ICC tag.

### Security

- Fixed an information disclosure vulnerability where `length: 'auto'` could
  put bytes from outside the data being parsed into `metadataRange.buffer`.
  This happened when the data was a `Buffer` from the `buffer` package, the
  Buffer polyfill used in browser bundles, that is a view into a larger
  buffer, and the metadata of the image extended past the end of the data, as
  in a truncated or crafted file. The buffer now stops at the end of the data.

## [4.45.1] - 2026-09-18

### Security

- Fixed a denial-of-service vulnerability where a crafted image could make ICC
  profile parsing use excessive memory and time. The number of tags read from
  a profile and the total amount of data decoded from them now have limits
  well above what real profiles use
  ([GHSA-wr98-5fqg-jwf3](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-wr98-5fqg-jwf3)).
  Reported by @manus-pi.

## [4.45.0] - 2026-09-10

### Changed

- A custom build that includes neither the `exif` nor the `xmp` module is now
  smaller. It no longer carries the code that computes the composite tags
  (`FocalLength35efl`, `ScaleFactorTo35mmEquivalent` and `FieldOfView`), which
  are derived from tags in those two groups and so could never be produced in
  such a build. A build with only PNG support (`{"include": {"png": true}}`)
  goes from 36002 to 34694 bytes, around 0.5 KiB gzipped. A custom build that
  includes either module produces a byte-identical bundle and returns the same
  tags.
- A custom build that excludes the `exif` module no longer carries the 0th,
  Exif, GPS and interoperability tag name tables. They came in whenever
  anything imported the shared tag name module, so a build that kept `mpf`
  carried them even though it could never read an Exif tag. Leaving them out
  takes a build configured with `{"exclude": {"exif": true}}` from 117324 down
  to 96920 bytes, around 5 KiB gzipped, and one configured with
  `{"include": {"jpeg": true, "mpf": true}}` from 54329 down to 32383 bytes,
  around 6 KiB gzipped. A custom build that includes `exif` produces a
  byte-identical bundle and returns the same tags.

### Fixed

- A custom build whose include pattern names the `thumbnail` module but not
  `exif` now gets the `exif` module too, so it returns the `Thumbnail` tag.
  The build already meant to do this, but the condition could never be true,
  so such a build read no Exif data at all, with no warning and no error.
- The custom build module table no longer claims that `mpf` needs `exif`. MPF
  tags are read from their own JPEG segment, so an include pattern naming
  `mpf` without `exif` has always worked, and such a build stays smaller
  without the `exif` module.
- A custom build that excludes the `exif` module now keeps the `mpf` module
  instead of dropping it. Such a build gets bigger, since the MPF parser brings
  back the shared IFD reading code. It also copies out the sub-images that
  phone JPEGs embed, which costs time and memory, and with `length: 'auto'` it
  reads more of the file. A build that wants none of that can exclude `mpf`,
  and a build that already excludes `mpf` was never affected.
- The custom build module table now says that the `photoshop` module needs
  `exif`. Photoshop tags are read from Exif tags, so an include pattern naming
  `photoshop` without `exif` returns nothing.
- A custom build that includes the `thumbnail` module but neither `jpeg` nor
  `webp`, for example one paired with `heic` or `avif`, now returns the
  `Thumbnail` tag. The thumbnail was found in the Exif data and parsed and then
  dropped, so it was missing with no warning and no error. A build that also
  includes `jpeg` or `webp` was never affected.
- A custom build that includes the `iptc`, `xmp`, or `icc` module together with
  `exif` but without `tiff` now returns those tags when they are stored inside
  an Exif tag. Any format can carry them that way, not only TIFF, but they were
  only parsed when the `tiff` module was included, so such a build was missing
  them with no warning and no error. For IPTC in a HEIC, AVIF, WebP, or JPEG XL
  file it is the only route there is, so such a build returned no IPTC tags at
  all. A build that asks for `iptc` without `jpeg` or `png` gets bigger, since
  the IPTC parser it asks for is now included. A build that includes `tiff` was
  never affected.
- A custom build whose include pattern names the `maker_notes` module but not
  `exif` now gets the `exif` module too, so it returns the maker note tags.
  Maker notes are read from an Exif tag, and such a build read no Exif data at
  all, so it returned none of them, with no warning and no error. A custom
  build that excludes `exif` now also excludes `maker_notes`. The Canon and
  Pentax tag name tables it kept could never be reached without the `exif`
  module, so dropping them takes 231 bytes off a build configured with
  `{"exclude": {"exif": true}}`.
- A custom build whose include pattern names the `photoshop` module but not
  `exif` now gets the `exif` module too, so it returns the Photoshop tags
  instead of nothing. A custom build that excludes `exif` now also excludes
  `photoshop`, but this does not change the size of a build configured with
  `{"exclude": {"exif": true}}`: the Photoshop parser and its tag name table
  had no other way into the bundle, so they were already left out.
- A PNG file read with `async: true` no longer gets a top-level `Thumbnail` tag
  holding the bare tags of the thumbnail IFD with no thumbnail image in it. It
  came from Exif data embedded in a PNG text chunk, where the thumbnail image
  is never read, so there was nothing the tag could be used for, and whether it
  turned up depended on the tag filter rather than on the file: a filter that
  left the thumbnail group out removed it already. Reading with
  `expanded: true` is unaffected, since those tags were never at the top level
  there.
- The support table in the README marked thumbnails as not applicable to TIFF
  files. A TIFF whose 1st IFD describes a JPEG-compressed thumbnail does return
  it, image included, so the table now lists them as supported.

### Security

- Fixed an information disclosure vulnerability where several readers could
  return bytes from outside the data being parsed: the JFIF thumbnail, a PNG
  text value (`tEXt`, `iTXt`, `zTXt`), the Exif thumbnail, MPF sub-images, ICC
  profile chunks, and XMP chunks. They sliced the underlying buffer with
  offsets meant for the `DataView`, so when the data was a view that starts
  partway into a larger buffer, the bytes came from the wrong region of that
  buffer, which for a `DataView` over a Node.js `Buffer` is whatever else
  happens to share the pool. No crafted file was needed for this, an ordinary
  one was enough, and `ArrayBuffer.prototype.slice` clamps instead of throwing,
  so nothing failed along the way. Such a view reaches the parsers from the
  public `loadView()`, and for XMP also through the regular `load()` path, from
  a custom `decompress` function that returns bytes starting partway into a
  larger buffer, which is what Node's `zlib` returns for a small result. That
  last case also dropped the XMP tags of a JPEG XL file whose metadata box is
  Brotli compressed. The readers now slice relative to the view's own position,
  and a `DataView` that is a window into a larger buffer is copied before it
  is parsed
  ([GHSA-67g5-g9ch-x4fj](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-67g5-g9ch-x4fj)).
- Fixed an information disclosure vulnerability where a crafted image could put
  bytes from outside the data being parsed into the Exif thumbnail. The offset
  and the length of the thumbnail are declared by the file and were used
  unchecked, and a thumbnail IFD can declare the offset with a signed type and
  make it negative, which is then read relative to the end of the underlying
  buffer. When the data handed to `loadView()` is a view into a larger buffer,
  which is what a `DataView` over a Node.js `Buffer` is, since small buffers
  share a pool, the thumbnail could hold bytes from elsewhere in that buffer,
  including data another part of the program had put there. Passing a `Buffer`
  or an `ArrayBuffer` to `load()` was not affected, because the thumbnail is
  then bounded by the data itself. A declared range that does not lie inside
  the data now leaves the thumbnail out, with no `image`, `base64`, or `type`.
  That also covers a thumbnail cut off by the end of the data, for example when
  the `length` option reads only the first part of a file, which is how a JFIF
  thumbnail has been handled since 4.44.1.
- Fixed a denial-of-service vulnerability where a crafted JPEG could make the
  scan for its metadata segments retain far more memory, and make reading the
  ICC profile take far longer, than the size of the file warrants. One ICC
  chunk descriptor was retained per APP2 `ICC_PROFILE` segment with nothing
  bounding how many, and such a segment can be as small as 16 bytes, so a file
  packed with them produced around 65000 descriptors per MiB, all before any
  ICC parsing began. A 10 MiB file retained more than 40 MiB of them. The step
  that assembles the profile searches the whole list once per chunk, so a file
  that puts the chunk numbers it needs at the end of the list also made that
  search linear in the descriptor count, more than a third of a second for a
  file of 4 MiB. The count is now bounded to 255, which is the widest the
  format can express, since both the chunk number and the chunk total are
  single bytes. Segments past that are left out and everything else in the
  file is parsed as before, so a file that pads out ICC segments in front of
  its other metadata still returns that metadata. A file with more than 255
  ICC segments whose first 255 hold a complete profile now returns that
  profile, where the whole ICC group used to be discarded.

## [4.44.1] - 2026-09-05

### Changed

- A JFIF thumbnail that is cut off by the end of the data, for example when
  the `length` option reads only the first part of a file, is now left out
  instead of being returned with fewer bytes than its declared size.

### Fixed

- A custom build that includes the `icc` module together with `heic`, `avif`,
  or `png`, but without `jpeg` or `webp`, now returns the ICC tags. The ICC
  data was found while reading the image header and then never parsed, so the
  tags were missing with no warning and no error. For `png` this applies to an
  asynchronous parse, since that is the only kind that reads the `iCCP` chunk.
  Such a build gets bigger, since the ICC parser it asks for is now included.
  A build that also includes `jpeg` or `webp` was never affected, and neither
  was `tiff`, which reads its ICC data from an Exif tag instead.

### Security

- Fixed a denial-of-service vulnerability where a truncated or crafted image
  file could make `load()` throw an uncaught exception instead of returning
  the metadata the file holds
  ([GHSA-cw75-mh4g-4h2j](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-cw75-mh4g-4h2j)).
  Reported by @zikk090.

## [4.44.0] - 2026-08-21

### Changed

- The value of an XMP tag that comes from an `rdf:value` element with child
  elements is now an object of regular tags instead of the parser's internal
  nodes. Each child is keyed by its local name (`Inner` instead of `my:Inner`)
  and has `value`, `attributes`, and `description` like any other tag, which is
  what the TypeScript definitions have described all along. The description of
  the tag itself follows the new names, for example `Inner: 42` where it used
  to be `my:Inner: 42`.
- The content of an `rdf:value` element is now parsed much as the content of
  the tag element itself would have been. A list written directly inside
  `rdf:value` is therefore a list tag now, so a qualified value written as an
  `rdf:Alt` with `xml:lang` keeps both its text and its language where it used
  to come back as raw parser nodes. Such a list also takes the place of any
  sibling elements inside the same `rdf:value`.
- Two further consequences of that parsing, if you read these values: a child
  without a namespace prefix lands under the name `undefined`, as an element
  without a prefix does everywhere else in the output, so two such children
  collapse into one; and a child that holds elements of its own, without being
  marked `rdf:parseType="Resource"` itself, is kept without them.
- The value object of such a tag still has no prototype, as it has since 4.43.0.
  A child of it named `__proto__` is kept under that name, and so is one nested
  further down, which is new (see the entry below).

### Fixed

- An XMP element or attribute named `__proto__` is now kept as a tag under that
  name. Such a name was used in a plain property assignment, which JavaScript
  takes as a request to replace the prototype of the object holding the tag, so
  the tag was lost and the fields of the tag object (`value`, `attributes`, and
  `description`) showed up as properties of the object it should have been
  stored in, including among the top level XMP tags, where the image had no such
  tags. The value of an `rdf:value` element with child elements was the only
  place already protected, since 4.43.0.
- The description of an XMP tag written as a list is now always a string. When
  ExifReader has a description function for the tag that neither handles a list
  nor throws on one, for example `tiff:Orientation` or `tiff:XResolution`, the
  function handed the list back unchanged and the list itself became the
  description, where the TypeScript definitions promise a string. The
  descriptions of the list items joined together are used instead, which is
  what a list without a description function gets. Together with the entry
  below about a description function that throws, a list description is now a
  string whatever the function does with it.
- An XMP tag with more than one `rdf:value` child element is no longer lost or
  returned without a value. The repeated elements were collected into a list
  that the value parser did not recognize, which left the tag with a `value` of
  `undefined` and the description `"undefined"`, and which threw for an item of
  an `rdf:Bag`, `rdf:Seq`, or `rdf:Alt`, dropping the whole list tag. The last
  `rdf:value` now wins, which is how a repeated tag is handled.
- An XMP tag with more than one `rdf:Bag`, `rdf:Seq`, or `rdf:Alt` element is
  no longer dropped from the output. Reading the list items threw because the
  repeated elements were collected into a list of their own. The last one now
  wins, as it does for any other repeated element.
- An XMP packet in need of a namespace repair no longer loses all of its tags
  when a comment, processing instruction, or CDATA section before the root
  element contains something that looks like a tag. The synthesized
  declarations were inserted at the first tag-like text instead of into the
  root element, so the retried parse failed too. The repair now also places
  the declarations correctly in a self-closing root element and no longer
  cuts the root tag short at a `>` inside a quoted attribute value.
- An XMP packet in need of a namespace repair no longer loses all of its tags
  when its root element declares one of its prefixes with an empty namespace
  URI, as in `xmlns:p=""`, and that prefix also appears somewhere other than
  as an element or attribute name. The scan that finds the declared prefixes
  required a URI of at least one character, so the repair added a second
  declaration for a prefix the packet already declares, and the parse retry
  then failed on the duplicate attribute, which discarded every tag in the
  packet. A packet where such a prefix names an element or an attribute is
  still rejected by `@xmldom/xmldom`. A browser's XML parser rejects the empty
  declaration itself, with an error the repair does not act on, so in a
  browser such a packet is lost either way.
- An XMP packet in need of a namespace repair no longer loses all of its tags
  when an attribute value on its root element contains text that looks like a
  namespace declaration, as in `note='xmlns:p="urn:z"'`, and the prefix it
  names is used in the packet without a real declaration. The scan that finds
  the declared prefixes could not tell a declaration from the same characters
  inside another attribute's quoted value, so the prefix counted as declared,
  no declaration was added for it, and the retried parse failed on the same
  unbound prefix. Such text could also hide the genuine declaration that
  followed it from the scan, and that prefix was then declared a second time,
  which failed the retry on the duplicate attribute.
- An XMP tag written as a list (`rdf:Bag`, `rdf:Seq`, or `rdf:Alt`) is no
  longer dropped from the output when ExifReader has a description function for
  the tag that throws on a list, for example `exif:GPSLatitude`,
  `exif:GPSLongitude`, or `exif:ColorSpace`. Such a tag is now returned with
  its list value, and its description is the descriptions of the list items
  joined together, which is what a list without a description function gets.

## [4.43.0] - 2026-08-16

### Changed

- An XMP tag value that comes from an `rdf:value` element with child elements
  is now an object without a prototype, so that a child element named
  `__proto__` can be kept under its own name. Such an object has no inherited
  methods, so e.g. `hasOwnProperty` cannot be called on it.

### Fixed

- A PNG `tIME` chunk with a date field too wide for its zero-padded width,
  e.g. a month byte of 200, no longer makes `load()` throw a `RangeError`
  that also discards all other metadata in the file. The field is now
  rendered at its natural width in the `Modify Date` description, and the
  date formatting no longer uses an ES2015 string method that the oldest
  supported runtimes lack.
- A Photoshop 8BIM resource whose declared size runs past the end of the
  available data no longer makes `load()` throw. The resource value is
  truncated to the bytes that are present, and the walk now also stops
  cleanly when the data ends in the middle of a resource header, so the
  resources that precede a malformed or truncated one are still returned.
- A namespace prefix named after a JavaScript object property, for example
  `__proto__` or `constructor`, is now handled like any other prefix when a
  missing namespace declaration is repaired. Such a prefix previously got a
  declaration with a nonsensical namespace URI. An XMP element or attribute
  without a namespace prefix and named after such a property, for example
  `<constructor>`, is now handled like any other one too. Such an element was
  previously mistaken for a repeat of an element that was never there, which
  gave its tag a wrong value, e.g. a list collapsed into its last item, and an
  element named `__proto__` was lost altogether while its content replaced the
  prototype of the object holding it. The description of such an element or
  attribute was also made by calling an inherited object property, which put a
  JavaScript value where the description text should be, e.g. `false` for a
  name of `hasOwnProperty`.
- An XMP packet no longer loses all of its tags when three things coincide: its
  root element declares a namespace prefix containing a dot, such as
  `xmlns:xmp.iid="..."`; that name also appears before a colon somewhere in the
  packet (a value like `xmp.iid:F77F1174` is enough); and some other prefix is
  used where it is not declared. A dot is legal anywhere but first in an XML
  namespace prefix, so the declaration is valid, but the repair that runs for
  the undeclared prefix did not recognize it. The repair therefore added a
  second declaration for a prefix that was already declared, and the parse
  retry then failed on the duplicate attribute, which discarded every tag in
  the packet. A prefix of any shape was lost the same way when its declaration
  put whitespace around the equals sign, as in `xmlns:xmp = "..."`, which XML
  permits just as it permits the dot.

### Security

- Fixed a denial-of-service vulnerability where a crafted HEIC or AVIF file could
  make metadata parsing allocate far more memory, and take far longer, than the
  size of the file warrants. The item list of an `iloc` box was bounded by the
  size of the whole file rather than by the length the box itself declares, so a
  tiny `iloc` box could walk everything that followed it, and a file packed with
  such boxes made each of them walk it again. Items and their extents are now
  bounded by the length their own box declares, or by the end of the available
  data when that comes first, so a truncated file still returns what it holds.
- Fixed a second denial-of-service vulnerability of the same class as the `iloc`
  bound above, one level up in the generic box walk. A HEIC or AVIF box was only
  checked for where it started inside its container, never for how far it read,
  so a small well-formed container holding a box that over-declared its length
  still let that box run to the end of the file. That made the `iloc` bound
  bypassable by wrapping each `iloc` in a container, and packing a file with such
  containers was again quadratic in the file size. A box is now bounded by the
  container that declares it, and one that over-declares is read only as far as
  its container reaches instead of being discarded, so truncated files keep
  degrading gracefully.
- Fixed a denial-of-service vulnerability where a crafted image or XMP file
  could make ExifReader spend quadratic time repairing an undeclared XML
  namespace prefix before parsing. The repair step was quadratic in two
  independent ways: de-duplicating the found prefixes, which a packet using a
  large number of distinct prefixes could exploit, and scanning the packet for
  prefix usages, where a long colon-free run of prefix-like characters made
  the scan re-read the rest of the run from each position in it that could
  start a prefix. Both are now linear. This affects environments where a DOM
  parser is available: web browsers, and Node.js when the `domParser` option is
  used or when `@xmldom/xmldom` is installed (which it is by default, as an
  `optionalDependency`).
- Fixed a denial-of-service vulnerability where a crafted image could make Exif
  parsing decode far more tag data than the file actually contains. Each tag
  value was bounded against the available data on its own, but nothing bounded
  their sum, so an IFD declaring many tags whose values all point at the same
  bytes could multiply memory use and parsing time by several thousand. The
  decoded values of an IFD and the sub-IFDs it points to are now bounded
  together by a small multiple of the size of the data being parsed, which
  real files stay well below.
- Fixed a denial-of-service vulnerability where a crafted JPEG could make MPF
  (Multi-Picture Format) parsing allocate far more memory than the size of the
  file warrants. Each declared sub-image is copied out of the file, and while a
  single copy was already clamped to the file size, nothing bounded the number
  of copies or their sum, so an MPF index declaring many entries that each claim
  the whole file made the parser retain a copy per entry. A file of around
  128 KiB could retain more than a gigabyte. The total size of the extracted
  sub-images is now bounded to a small multiple of the input size, which real
  multi-image files stay well below. A declared offset or size of 2 GiB or
  more, which the parser reads as a negative number that would otherwise be
  interpreted relative to the end of the buffer, is also handled: such an
  offset is now clamped to the start of the file, and such a size yields an
  empty image.

## [4.42.0] - 2026-08-05

### Changed

- An ICC profile whose declared size is larger than all the data available for
  the file no longer produces ICC tags. This affects files truncated to fewer
  bytes than the ICC profile declares, and partial reads using the `length`
  option, which could previously still return tags for such a profile.

### Security

- Fixed a denial-of-service vulnerability where a crafted WebP, HEIC, or AVIF
  file could trigger excessive memory allocation during ICC metadata parsing
  ([GHSA-wx94-r5p4-hx2f](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-wx94-r5p4-hx2f)).
  Reported by @arpitjain099.

## [4.41.4] - 2026-08-05

### Security

- Documented that passing a string to `load()` makes ExifReader treat it as a
  URL or a local file path and perform a network request or a file read, so an
  untrusted string must never be passed to it. Passing the image bytes instead
  avoids server-side request forgery and local file access
  ([GHSA-mjwm-rcx3-79hc](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-mjwm-rcx3-79hc)).
- Documented that all returned metadata is untrusted input. Tag values and the
  raw XMP packet come from the image unchanged and can contain HTML-like markup,
  so they must be escaped or sanitized before being inserted into a page as HTML
  to avoid cross-site scripting
  ([GHSA-hhgj-2jxm-r7x6](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-hhgj-2jxm-r7x6)).
- Fixed a denial-of-service vulnerability where a crafted image could declare an
  XMP metadata block far larger than the file itself and make the synchronous
  parser allocate memory proportional to that declared size instead of to the
  actual data. The XMP block size is now bounded to the bytes that are really
  present
  ([GHSA-q53f-v5gx-7j78](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-q53f-v5gx-7j78)).

## [4.41.3] - 2026-07-18

### Fixed

- Custom builds no longer include the modules that were excluded from them,
  and consumer bundlers can again tree-shake the source modules. A regression
  in 4.41.1 made the new `src/package.json` hide the root `sideEffects`
  declaration from bundlers, which roughly doubled the size of custom builds.

## [4.41.2] - 2026-07-18

### Fixed

- A HEIC or AVIF file whose `iloc` box is cut off in the middle of an item
  header now returns the metadata items that are fully present, instead of
  discarding the whole box. This matters for truncated files and for partial
  reads with the `length` option.

## [4.41.1] - 2026-07-18

### Fixed

- The `src` directory is now correctly declared as ES modules through a nested
  `package.json` type marker that ships with the npm package. Node-native ESM
  deep imports such as `import 'exifreader/src/exif-reader.js'` work now
  instead of crashing, and `require()` of the same files works on Node 22.12
  and later. The default entry points are unchanged.

### Security

- Fixed a denial-of-service vulnerability where a crafted HEIC or AVIF file
  could trigger excessive memory allocation and crash the process during
  metadata parsing
  ([GHSA-pj96-35fp-cfcc](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-pj96-35fp-cfcc)).
  Reported by @alienkeric.

## [4.41.0] - 2026-06-08

### Added

- `npx exifreader build` command to (re)build a custom bundle from the
  `exifreader` configuration in your `package.json`. This is the supported
  replacement for the automatic postinstall rebuild and works the same way with
  npm, yarn, and pnpm.

### Changed

- Custom builds that exclude image formats or metadata groups are now smaller.
  The metadata merge pipeline no longer carries the merge handlers for excluded
  PNG, JPEG XL, ICC, and XMP data, so for example a JPEG plus Exif build drops
  by around 0.8 KiB gzipped.

### Deprecated

- The automatic custom build via the npm `postinstall` script is deprecated and
  will be removed in v5. Use `npx exifreader build` instead.

### Fixed

- Custom builds now transpile to ES5 even when run with `NODE_ENV=production`.
  `@babel/preset-env` is applied unconditionally in `babel.config.json` instead
  of only under Babel's default env.
- Custom builds now install their build toolchain in a unique OS temporary
  directory instead of temporarily moving `exifreader`'s own `node_modules` aside,
  so an interrupted or concurrent build can no longer strand or corrupt the install.

## [4.40.5] - 2026-06-03

### Security

- Cap `mluc` record count to prevent DoS from crafted ICC profiles with huge
  numRecords.

## [4.40.4] - 2026-06-03

### Fixed

- Malformed ICC profiles whose declared length is too small to hold the tag
  table, or that contain a tag offset pointing past the end of the profile,
  now return the header tags parsed so far instead of nothing. Three internal
  bounds checks compared against `ArrayBuffer.length` (which is always
  `undefined`) rather than the data's byte length, so they never fired; such
  a profile ran past its end, threw an out-of-bounds `DataView` read, and the
  surrounding try/catch discarded all the tags.

### Security

- Prevent a denial-of-service (excessive memory use) from crafted ICC `mluc`
  tags by bounding the decoded text to each tag's bounds and the total profile
  size.

## [4.40.3] - 2026-05-31

### Fixed

- The browser `fetch` loader now rejects with `Could not fetch file: <status>`
  on 4xx/5xx HTTP responses (except `416`, which the `length: 'auto'` loop
  still consumes as a fall-back signal) instead of feeding the error body to
  the parser and surfacing a misleading `Invalid image format` error. This
  brings the browser path in line with the Node path. Both the browser and
  Node loaders now reject with an `Error` object (the Node path previously
  rejected with a plain string).

## [4.40.2] - 2026-05-30

### Changed

- Upgrade @xmldom/xmldom to version 0.9.10.

## [4.40.1] - 2026-05-30

### Fixed

- Truncated or malformed metadata no longer throws an uncaught error out of
  `load`/`loadView`. Fixed several crashes on crafted input: a short WebP
  `VP8X` chunk, a truncated PNG `iCCP` chunk (async mode), a HEIC/AVIF Exif
  item whose TIFF header offset points outside the file, a truncated JPEG
  MPF segment, and a unicode string whose region ends on an odd byte
  (reachable via ICC `multiLocalizedUnicode`).
- HEIC/AVIF files that store Exif or XMP via iloc `construction_method 1`
  (the `idat` box) are now read at the correct offset. The `idat` box was
  parsed as a full box, shifting its content offset by 4 bytes.
- Capped the buffer assembled for multi-extent HEIC/AVIF items to the source
  file size, preventing a memory-amplification path from overlapping extents.
- `length: 'auto'` over a URL no longer corrupts the buffer when a
  Range-ignoring server returns a full `200` response during the fallback
  read, and the Node (non-`fetch`) path now falls back correctly on a `416`
  response instead of rejecting.

### Security

- Fix denial-of-service from an uncaught exception when parsing crafted
  HEIC/AVIF files with malformed ISO-BMFF boxes
  ([GHSA-g77h-45rf-hcx4](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-g77h-45rf-hcx4)).
  Reported by @YHalo-wyh.

## [4.40.0] - 2026-05-29

### Added

- `includeOffsets` option which, together with `expanded: true`, returns a
  `metadataRange` object describing where metadata sits in the file:
  `{start, end, complete, blocks: [{type, start, end}, ...]}`. Useful for
  persisting only the metadata-bearing prefix of an image instead of the
  whole file. Supports JPEG, PNG, WebP, HEIC, AVIF, JPEG XL (container),
  GIF, and standalone XMP/XML; plain TIFF and bare JPEG XL codestreams are
  not supported in this version because they lack a leading metadata
  container.
  [#121](https://github.com/mattiasw/ExifReader/issues/121)
- `bin/profile.js`: profiler script that parses images in a folder and
  reports per-format timing stats. Supports `--iterations`, `--warmup`,
  `--type`, `--dir`, `--include-io`, and `--probe-bytes` (bisects the
  minimum prefix length needed to extract metadata equivalent to the full
  file, useful for I/O-optimization work).
- `length: 'auto'` option to `load()` adaptively fetches only the bytes
  that contain metadata, using HTTP `Range` requests (or filesystem
  reads / `File.slice` for local inputs). The minimal byte slice is
  returned as `metadataRange.buffer`, the number of bytes read as
  `metadataRange.fetched`, and the IO-call count as
  `metadataRange.requests`. Requires `expanded: true` and `includeOffsets:
  true`. Not supported for plain TIFF or bare JPEG XL codestreams.
- `bin/profile.js --length-auto` and `bin/profile-diff.js` to measure the
  bandwidth/time savings of `length: 'auto'` against a baseline run.

### Fixed

- HEIC/AVIF: correctly read Exif and XMP from `iloc` items that use
  `constructionMethod` 1 (idat). Previously these were read from the wrong
  file offset, producing garbage tags or none at all. Items using
  `constructionMethod` 2 (item_offset) are still not supported but are
  now skipped cleanly with a `console.warn` instead of returning garbage.
- HEIC/AVIF: multi-extent Exif and XMP items are now parsed end-to-end.
  Previously only the first extent was read, so any tags whose bytes
  spilled into a second extent were lost.

## [4.39.1] - 2026-05-19

### Fixed

- IPTC text tags without a `Coded Character Set` declaration now fall back to
  Windows-1252 when the bytes are not valid UTF-8. Captions written by
  Photoshop/exiftool that include en dashes, em dashes, ellipsis or smart
  quotes (bytes 0x80–0x9F) no longer come back as C1 control characters.
  [#635](https://github.com/mattiasw/ExifReader/issues/635)

## [4.39.0] - 2026-05-15

### Added

- `decompress.maxDecompressedSize` option to bound the size of any single
  decompressed metadata block (default 128 MiB). Blocks that would exceed the
  limit are skipped with a `console.warn`; remaining tags are returned as usual.

### Fixed

- Parse UserComment value when encoding is undefined but contains printable text.

### Security

- Fix denial-of-service when parsing crafted ICC `mluc` tags
  ([CVE-2026-8813](https://www.cve.org/CVERecord?id=CVE-2026-8813),
  [GHSA-h64w-w9pr-82m4](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-h64w-w9pr-82m4)).
  Reported by Yuki Matsuhashi (@yuki-matsuhashi).
- Fix denial-of-service via unbounded decompression of compressed image metadata
  ([CVE-2026-8814](https://www.cve.org/CVERecord?id=CVE-2026-8814),
  [GHSA-rr89-w3h9-m66j](https://github.com/mattiasw/ExifReader/security/advisories/GHSA-rr89-w3h9-m66j)).
  Reported by Yuki Matsuhashi (@yuki-matsuhashi).

## [4.38.1] - 2026-04-09

### Changed

- Bump @xmldom/xmldom range to ^0.9.9.

## [4.38.0] - 2026-04-07

### Added

- Support for JPEG XL images (Exif, XMP, MakerNote, image details).
- `decompress` option for providing custom Brotli/deflate decompression
  functions (needed for JPEG XL in environments without native support).

## [4.37.1] - 2026-04-05

### Fixed

- Handle truncated EXIF segment without crashing.

## [4.37.0] - 2026-03-11

### Added

- Canon proprietary tags `LensModel` and `LensType`.

## [4.36.2] - 2026-02-19

### Fixed

- Handle broken additional APP13 segment.

## [4.36.1] - 2026-01-25

### Fixed

- Decode UTF-8 iTXt components properly when no compression is set.

## [4.36.0] - 2026-01-11

### Added

- `includeTags` and `excludeTags` options for filtering returned tags by group
  and tag name/ID.

### Fixed

- Correct the `FileType` type in TypeScript definitions.

## [4.35.0] - 2026-01-09

### Added

- Handle when an image has multiple Exif segments.

## [4.34.0] - 2026-01-05

### Added

- `computed` tag value: an opt-in, type-aware value per Exif tag. Enable with
  `computed: true` in options.

## [4.33.1] - 2025-12-05

### Fixed

- Add missing built files from 4.33.0.

## [4.33.0] - 2025-12-05

### Added

- Support for the `length` option with browser `File` objects (e.g., from form
  file fields).

## [4.32.0] - 2025-09-20

### Changed

- Correct repeatable IPTC tag types.

## [4.31.2] - 2025-08-29

### Added

- `domParser` option in TypeScript type definitions.

## [4.31.1] - 2025-06-17

### Fixed

- Allow for IPTC Keywords to be scalar or array.
- Fix ICC profile length check.

## [4.31.0] - 2025-05-27

### Added

- Better `FieldOfView` calculation with alternative method when
  `FocalPlaneResolution` is available.
- New composite tag `FocalLength35efl` (FocalLengthIn35mmFilm equivalent).

## [4.30.1] - 2025-05-08

### Fixed

- Fix type error for Photoshop tags when `PhotoshopSettings` is unset.

## [4.30.0] - 2025-05-01

### Added

- Support for some Pentax MakerNote tags.

## [4.29.0] - 2025-04-21

### Changed

- Round aperture values to 1 decimal point.

## [4.28.1] - 2025-04-09

### Added

- TypeScript type definitions for composite tags.

## [4.28.0] - 2025-04-07

### Added

- New composite tags `ScaleFactorTo35mmEquivalent` and `FieldOfView`.

## [4.27.0] - 2025-03-24

### Added

- Allow passing in a custom DOM parser via the `domParser` option for
  environments without a native `DOMParser` (e.g. Node.js, web workers).

### Fixed

- Auto-correct when XMP is using a prefix with an undefined namespace.

## [4.26.2] - 2025-03-05

### Fixed

- Support using `File` objects in non-DOM environments (e.g. web workers).

## [4.26.1] - 2025-01-26

### Fixed

- Handle non-empty resource names in IPTC resource block.

## [4.26.0] - 2024-12-25

### Added

- Decoded content for XP tags (XPTitle, XPComment, XPAuthor, XPKeywords,
  XPSubject).

## [4.25.0] - 2024-10-28

### Added

- Basic support for Canon maker notes.

### Fixed

- Fix missing handling of some modules in custom builds.
- Handle photoshop module in custom builds.

## [4.24.0] - 2024-10-25

### Changed

- Auto-add required tags when enabling thumbnails in custom builds.
- Respect the `includeUnknown` config param for thumbnail tags too.
- Upgrade to xmldom 0.9.

## [4.23.7] - 2024-10-07

### Fixed

- Fix custom builds on Windows by also using `\` in file matchers.

## [4.23.6] - 2024-10-04

### Fixed

- Fix faulty TypeScript types.
- For custom builds, use package versions from `package.json`.

## [4.23.5] - 2024-09-05

### Fixed

- Use correct types for GPS tags.

## [4.23.4] - 2024-09-05

### Fixed

- Make custom build script more robust by requiring `webpack-cli` in the npx
  command.

## [4.23.3] - 2024-06-12

### Fixed

- Avoid extra decimals in `LensSpecification`.

## [4.23.2] - 2024-05-29

### Fixed

- Decode compressed zTXt and tEXt tags using latin1 encoding.

## [4.23.1] - 2024-05-04

### Fixed

- Add missing built files from 4.23.0.

## [4.23.0] - 2024-05-04

### Added

- Add XML-containing XMP data to supported file types.

## [4.22.1] - 2024-04-08

### Fixed

- Use base offset in ISO-BMFF files to get real offset, fixing some AVIF files.

## [4.22.0] - 2024-04-06

### Added

- Support for AVIF files (Exif, XMP, ICC).
- `FileType` tag in TypeScript type definitions.

## [4.21.1] - 2024-03-10

### Fixed

- Ensure accurate JPEG offset retrieval by accounting for the length of SOF
  marker segments.

## [4.21.0] - 2024-02-04

### Changed

- Don't use fraction for exposure times > 0.25s; round to one decimal.

## [4.20.0] - 2023-12-28

### Added

- Support for compressed tags in PNG files (in zTXt, iTXt, and iCCP chunks),
  including Exif, IPTC, and ICC. Pass in `async: true` in the options parameter
  to enable.
- Support for ICC in PNG files.

## [4.19.1] - 2023-12-18

### Added

- TypeScript type definitions for GIF tags.

## [4.19.0] - 2023-12-17

### Added

- Basic support for GIF images (image dimensions, bit depths).

## [4.18.0] - 2023-12-16

### Added

- Support for extracting Photoshop paths (`ClippingPathName`,
  `PathInformation`).

## [4.17.0] - 2023-11-19

### Fixed

- Make sure no extra packages are installed when making a custom build.
- Fix custom build with yarn 2+.

## [4.16.0] - 2023-10-31

### Added

- Allow all protocols (not just http/https) in remote file loading.

## [4.15.0] - 2023-10-26

### Changed

- Extract MPF code to lower custom bundle size.

### Fixed

- Handle duplicate or empty XMP tags.

## [4.14.1] - 2023-10-21

### Added

- TypeScript type definitions for extended WebP tags.

## [4.14.0] - 2023-10-21

### Added

- Support for extended WebP metadata (Exif, XMP, ICC via RIFF VP8X).
- New `FileType` tag indicating the detected image format.

## [4.13.2] - 2023-10-07

### Fixed

- Handle faulty next IFD pointers.

## [4.13.1] - 2023-10-03

### Fixed

- Add missing file for replacing custom build constants (fixes excluding
  thumbnail in custom builds).

## [4.13.0] - 2023-07-06

### Fixed

- Retry failed XMP parse with combined standard+extended chunks.
- Stop XMP parsing on non-well-formed XML instead of crashing.

## [4.12.1] - 2023-06-08

### Changed

- Upgrade xmldom dependency.

## [4.12.0] - 2023-03-28

### Fixed

- Fix TypeScript types of combined tags.

## [4.11.1] - 2023-03-17

### Fixed

- Fix faulty TypeScript typings.

## [4.11.0] - 2023-03-13

### Added

- Support for PNG Exif tags.
- Support for PNG iTXt (uncompressed), tIME, and pHYs chunks.
- Support for passing in data URIs.
- Decode PNG iTXt strings as UTF-8.

## [4.10.0] - 2023-03-10

### Added

- Support for PNG tEXt textual data tags.

## [4.9.2] - 2023-02-26

### Fixed

- Fix wrong type on `GPSImgDirection`.
- Fix `XmpTag` type.

## [4.9.1] - 2022-12-19

### Added

- TypeScript type definitions for the `length` and `includeUnknown` options.

## [4.9.0] - 2022-12-12

### Added

- `length` option to only load the first N bytes of a file.

## [4.8.1] - 2022-11-08

### Fixed

- Handle Exif fill bytes.

## [4.8.0] - 2022-11-07

### Added

- TypeScript types for `GPSHPositioningError`, `OffsetTime`,
  `OffsetTimeDigitized`, and `OffsetTimeOriginal` tags.

## [4.7.0] - 2022-11-04

### Fixed

- Add support for Node 17+ (fix for `Blob` constructor changes).

## [4.6.0] - 2022-10-01

### Added

- Translated descriptions for more XMP tag values.

## [4.5.1] - 2022-08-02

### Added

- XMP raw string type to `ExpandedTags["xmp"]` TypeScript type.

### Fixed

- Present `ExposureTime` and `ShutterSpeedValue` correctly when value is more
  than 1 second.

## [4.5.0] - 2022-04-12

### Added

- `Thumbnail` property to the un-expanded return TypeScript type definition.

## [4.4.0] - 2022-03-12

### Changed

- Updated TypeScript type definitions for `load()` function.

## [4.3.1] - 2022-03-11

### Changed

- Add React Native import instructions to the README.

## [4.3.0] - 2022-03-04

### Added

- XMP raw string in output.

## [4.2.0] - 2022-01-23

### Added

- Description in README on how to use with React Native.

### Fixed

- Adjust check for `fetch` function availability.

## [4.1.1] - 2021-12-30

### Fixed

- Handle `undefined` input value in `loadView` function.

## [4.1.0] - 2021-11-21

### Added

- JFIF tag support.

## [4.0.0] - 2021-10-31

### Changed

- Correctly parse complex XMP array items (e.g. `Regions`). This may be a
  breaking change if you relied on the previous (incorrect) parsing.
- Upgrade to @xmldom/xmldom (from xmldom). Requires Node.js 10+ for XMP tags.
- Upgrade to Webpack 5.
- Unknown tags are no longer included by default. Use `includeUnknown: true` to
  get the previous behavior.

## [3.16.0] - 2021-06-06

### Added

- Directly pass in file path, URL, or `File` object to `ExifReader.load()`.

## [3.15.0] - 2021-04-25

### Fixed

- Handle non-standard `MicrosoftPhoto:Rating` XMP tag clashing with standard
  tags.

## [3.14.1] - 2021-03-13

### Added

- TypeScript typings for lens make and model.

## [3.14.0] - 2021-01-31

### Changed

- Mark properties as optional in TypeScript type definitions.

## [3.13.0] - 2020-12-30

### Added

- Multi-Picture Format (MPF) support.

## [3.12.6] - 2020-11-23

### Fixed

- Fix crash on faulty GPS values.

## [3.12.5] - 2020-11-21

### Fixed

- Make sure dev deps are always installed during custom build.

## [3.12.4] - 2020-11-21

### Fixed

- Make the Windows custom build fail the run when a command fails.

## [3.12.3] - 2020-10-10

### Fixed

- Handle when custom build property key is identifier instead of string, fixing
  missing tags in custom builds.

## [3.12.2] - 2020-08-19

### Added

- `DocumentName` added to TypeScript type definitions.

## [3.12.1] - 2020-08-17

### Added

- More TypeScript type info for thumbnails.

### Changed

- TypeScript fixes and documentation updates.

## [3.12.0] - 2020-06-01

### Added

- New JPEG compression codes.

## [3.11.2] - 2020-05-09

### Fixed

- TypeScript fix for `Keywords` tag (now typed as array).

## [3.11.1] - 2020-05-08

### Fixed

- Better parsing of faulty WebP images with incorrect Exif chunk prefix.

## [3.11.0] - 2020-05-02

### Added

- Refined GPS values (pre-calculated `Latitude`, `Longitude`, `Altitude` in
  `gps` group when using `expanded: true`).
- ICC support for HEIC/HEIF files.
- ICC support for TIFF images.
- WebP support in custom builds.

## [3.10.0] - 2020-05-01

### Added

- Support for WebP files (Exif, XMP, ICC).

## [3.9.0] - 2020-04-19

### Changed

- Reduced bundle size.

## [3.8.0] - 2020-04-14

### Added

- Customizable tags to reduce bundle size (specify individual Exif/IPTC tags in
  the custom build config).

## [3.7.0] - 2020-04-11

### Added

- IPTC support in TIFF images.
- XMP support in TIFF images.

## [3.6.1] - 2020-04-10

### Fixed

- Fix for some PNG images when parsed in a browser (trimming garbage chars
  before/after XMP XML, adjusting PNG XMP data start offset).

## [3.6.0] - 2020-04-06

### Added

- Custom build functionality to include/exclude specific formats and tag groups,
  reducing bundle size.

## [3.5.0] - 2020-04-01

### Removed

- Revert custom build functionality added in 3.4.0 (re-added properly in
  3.6.0).

## [3.4.0] - 2020-03-31

### Added

- Custom build functionality (initial implementation, reverted in 3.5.0 and
  re-added in 3.6.0).

## [3.3.0] - 2020-03-28

### Changed

- Faster HEIC/HEIF parsing by extracting HEIC parsing code.

## [3.2.0] - 2020-03-22

### Added

- Support for extracting JPEG thumbnails.

## [3.1.0] - 2020-03-14

### Added

- Support for PNG files.

## [3.0.0] - 2020-03-13

### Changed

- Rational tag values (e.g. `XResolution`, `ExposureTime`) now keep their
  original numerator/denominator pair instead of being calculated into a float.
  Descriptions have also been improved, e.g. ExposureTime now looks like `1/200`
  instead of `0.005`. **Breaking change** if you use `.value` on rational tags.
- Move xmldom to `optionalDependencies`.
- Move @types/node to `devDependencies`.

## [2.13.1] - 2020-01-24

### Fixed

- Replace IE11-incompatible functionality.

## [2.13.0] - 2019-12-15

### Added

- HEIC/HEIF image support for Exif metadata.

## [2.12.0] - 2019-11-23

### Added

- Extended XMP support.

## [2.11.0] - 2019-11-17

### Added

- More tag definitions for Exif, 0th, and GPS IFDs.
- Support for non-standard field type IFD offset (13).

## [2.10.0] - 2019-11-04

### Added

- JPEG APP2 ICC color profile parsing.

## [2.9.0] - 2019-11-01

### Added

- TIFF image support.

## [2.8.5] - 2019-11-01

### Fixed

- Handle when dynamic tag description throws because of faulty tag value.

## [2.8.4] - 2019-09-14

### Security

- Fix npm audit vulnerability.

## [2.8.3] - 2019-08-05

### Fixed

- Make sure empty XMP array values are taken care of.

### Security

- npm security updates.

## [2.8.2] - 2019-04-07

### Fixed

- Make sure `exif-reader.d.ts` is included in npm package.

## [2.8.1] - 2019-03-18

### Added

- Non-Exif image metadata tags (file data tags).

### Fixed

- Fix running test suite on Windows.

### Security

- Fix npm audit warning.

## [2.7.0] - 2019-02-01

### Added

- TypeScript type definitions.

### Removed

- Explicit dependency on jDataView (for Node.js).
- Explicit dependency on XMLDOM (for Node.js).

## [2.6.0] - 2019-01-23

### Added

- Extended IPTC support (records 1 and 7, character set decoding from 1:90).
- Decode XMP attribute values.
- Export errors on the ExifReader object.

## [2.5.0] - 2018-06-13

### Added

- `MetadataMissingError` custom error type.

## [2.4.0] - 2018-04-10

### Added

- Default export.

### Fixed

- Handle faulty tag count values that exceed the file size.
- Handle empty `rdf:Description` element in XMP.
- Decode strings in IPTC tags that have non-ASCII, non-UTF-8 chars.

## [2.3.0] - 2018-02-10

### Changed

- Change license to Mozilla Public License 2.0 (MPL-2.0).

## [2.2.0] - 2018-01-04

### Added

- Option to expand Exif, IPTC and XMP tags into separate parts
  (`expanded: true`).
- Translated description for XMP GPS values.
- Translated description for XMP `tiff:Orientation` tag.

## [2.1.2] - 2017-10-31

### Fixed

- Decode strings that have non-ASCII, non-UTF-8 chars.
- Handle Electron environment.

## [2.1.1] - 2017-05-09

### Fixed

- Handle ASCII tag values of length 1 (zero-length ASCII fields bug).

## [2.1.0] - 2017-02-26

### Added

- Support for XMP tags.

## [2.0.2] - 2016-12-28

### Fixed

- Fix support for Bower.

## [2.0.1] - 2016-12-28

### Fixed

- Fix `.npmignore` to include necessary files.

## [2.0.0] - 2016-12-28

### Added

- Support for IPTC tags.
- UMD support (CommonJS, AMD, and global).
- Published as npm package.

### Changed

- Convert project from CoffeeScript to JavaScript (ECMAScript 2015),
  transpiling to ES5 using Babel.
- Remove need to instantiate the ExifReader object before use.

### Removed

- Component package manager support (`component.json`).

## [1.1.1] - 2014-10-20

### Fixed

- Make parsing of types and GPS tags more robust.

## [1.1.0] - 2014-09-17

### Added

- `deleteTag` method to be able to delete tags that use a lot of memory (e.g.
  MakerNote).

### Changed

- Lower memory usage by unsetting the file data object after parsing.

## [1.0.1] - 2014-08-06

### Added

- Bower package (`bower.json`).

## [0.1.2] - 2013-09-09

### Added

- Accept unknown high-number APP markers.

## [0.1.1] - 2013-09-08

### Changed

- Make parsing of APP markers more robust.
- Throw `Error` instead of just strings.

### Fixed

- Support hybrid JFIF-EXIF image files.

## [0.1.0] - 2013-04-22

### Added

- Registered with Bower and Component.

## 0.0.0 - 2012-01-01

First release. CoffeeScript library for parsing Exif metadata from JPEG files
in the browser.

### Added

- Parse Exif tags from JPEG files using the FileReader API.
- Text descriptions for the 0th IFD, Exif IFD, and GPS IFD tags.

[Unreleased]: https://github.com/mattiasw/ExifReader/compare/v4.60.1...HEAD
[4.60.1]: https://github.com/mattiasw/ExifReader/compare/v4.60.0...v4.60.1
[4.60.0]: https://github.com/mattiasw/ExifReader/compare/v4.59.0...v4.60.0
[4.59.0]: https://github.com/mattiasw/ExifReader/compare/v4.58.0...v4.59.0
[4.58.0]: https://github.com/mattiasw/ExifReader/compare/v4.57.0...v4.58.0
[4.57.0]: https://github.com/mattiasw/ExifReader/compare/v4.56.0...v4.57.0
[4.56.0]: https://github.com/mattiasw/ExifReader/compare/v4.55.1...v4.56.0
[4.55.1]: https://github.com/mattiasw/ExifReader/compare/v4.55.0...v4.55.1
[4.55.0]: https://github.com/mattiasw/ExifReader/compare/v4.54.0...v4.55.0
[4.54.0]: https://github.com/mattiasw/ExifReader/compare/v4.53.0...v4.54.0
[4.53.0]: https://github.com/mattiasw/ExifReader/compare/v4.52.0...v4.53.0
[4.52.0]: https://github.com/mattiasw/ExifReader/compare/v4.51.0...v4.52.0
[4.51.0]: https://github.com/mattiasw/ExifReader/compare/v4.50.0...v4.51.0
[4.50.0]: https://github.com/mattiasw/ExifReader/compare/v4.49.0...v4.50.0
[4.49.0]: https://github.com/mattiasw/ExifReader/compare/v4.48.1...v4.49.0
[4.48.1]: https://github.com/mattiasw/ExifReader/compare/v4.48.0...v4.48.1
[4.48.0]: https://github.com/mattiasw/ExifReader/compare/v4.47.0...v4.48.0
[4.47.0]: https://github.com/mattiasw/ExifReader/compare/v4.46.0...v4.47.0
[4.46.0]: https://github.com/mattiasw/ExifReader/compare/v4.45.2...v4.46.0
[4.45.2]: https://github.com/mattiasw/ExifReader/compare/v4.45.1...v4.45.2
[4.45.1]: https://github.com/mattiasw/ExifReader/compare/v4.45.0...v4.45.1
[4.45.0]: https://github.com/mattiasw/ExifReader/compare/v4.44.1...v4.45.0
[4.44.1]: https://github.com/mattiasw/ExifReader/compare/v4.44.0...v4.44.1
[4.44.0]: https://github.com/mattiasw/ExifReader/compare/v4.43.0...v4.44.0
[4.43.0]: https://github.com/mattiasw/ExifReader/compare/v4.42.0...v4.43.0
[4.42.0]: https://github.com/mattiasw/ExifReader/compare/v4.41.4...v4.42.0
[4.41.4]: https://github.com/mattiasw/ExifReader/compare/v4.41.3...v4.41.4
[4.41.3]: https://github.com/mattiasw/ExifReader/compare/v4.41.2...v4.41.3
[4.41.2]: https://github.com/mattiasw/ExifReader/compare/v4.41.1...v4.41.2
[4.41.1]: https://github.com/mattiasw/ExifReader/compare/v4.41.0...v4.41.1
[4.41.0]: https://github.com/mattiasw/ExifReader/compare/v4.40.5...v4.41.0
[4.40.5]: https://github.com/mattiasw/ExifReader/compare/v4.40.4...v4.40.5
[4.40.4]: https://github.com/mattiasw/ExifReader/compare/v4.40.3...v4.40.4
[4.40.3]: https://github.com/mattiasw/ExifReader/compare/v4.40.2...v4.40.3
[4.40.2]: https://github.com/mattiasw/ExifReader/compare/v4.40.1...v4.40.2
[4.40.1]: https://github.com/mattiasw/ExifReader/compare/v4.40.0...v4.40.1
[4.40.0]: https://github.com/mattiasw/ExifReader/compare/v4.39.1...v4.40.0
[4.39.1]: https://github.com/mattiasw/ExifReader/compare/v4.39.0...v4.39.1
[4.39.0]: https://github.com/mattiasw/ExifReader/compare/v4.38.1...v4.39.0
[4.38.1]: https://github.com/mattiasw/ExifReader/compare/v4.38.0...v4.38.1
[4.38.0]: https://github.com/mattiasw/ExifReader/compare/v4.37.1...v4.38.0
[4.37.1]: https://github.com/mattiasw/ExifReader/compare/v4.37.0...v4.37.1
[4.37.0]: https://github.com/mattiasw/ExifReader/compare/v4.36.2...v4.37.0
[4.36.2]: https://github.com/mattiasw/ExifReader/compare/v4.36.1...v4.36.2
[4.36.1]: https://github.com/mattiasw/ExifReader/compare/v4.36.0...v4.36.1
[4.36.0]: https://github.com/mattiasw/ExifReader/compare/v4.35.0...v4.36.0
[4.35.0]: https://github.com/mattiasw/ExifReader/compare/v4.34.0...v4.35.0
[4.34.0]: https://github.com/mattiasw/ExifReader/compare/v4.33.1...v4.34.0
[4.33.1]: https://github.com/mattiasw/ExifReader/compare/v4.33.0...v4.33.1
[4.33.0]: https://github.com/mattiasw/ExifReader/compare/v4.32.0...v4.33.0
[4.32.0]: https://github.com/mattiasw/ExifReader/compare/v4.31.2...v4.32.0
[4.31.2]: https://github.com/mattiasw/ExifReader/compare/v4.31.1...v4.31.2
[4.31.1]: https://github.com/mattiasw/ExifReader/compare/v4.31.0...v4.31.1
[4.31.0]: https://github.com/mattiasw/ExifReader/compare/v4.30.1...v4.31.0
[4.30.1]: https://github.com/mattiasw/ExifReader/compare/v4.30.0...v4.30.1
[4.30.0]: https://github.com/mattiasw/ExifReader/compare/v4.29.0...v4.30.0
[4.29.0]: https://github.com/mattiasw/ExifReader/compare/v4.28.1...v4.29.0
[4.28.1]: https://github.com/mattiasw/ExifReader/compare/v4.28.0...v4.28.1
[4.28.0]: https://github.com/mattiasw/ExifReader/compare/v4.27.0...v4.28.0
[4.27.0]: https://github.com/mattiasw/ExifReader/compare/v4.26.2...v4.27.0
[4.26.2]: https://github.com/mattiasw/ExifReader/compare/v4.26.1...v4.26.2
[4.26.1]: https://github.com/mattiasw/ExifReader/compare/v4.26.0...v4.26.1
[4.26.0]: https://github.com/mattiasw/ExifReader/compare/v4.25.0...v4.26.0
[4.25.0]: https://github.com/mattiasw/ExifReader/compare/v4.24.0...v4.25.0
[4.24.0]: https://github.com/mattiasw/ExifReader/compare/v4.23.7...v4.24.0
[4.23.7]: https://github.com/mattiasw/ExifReader/compare/v4.23.6...v4.23.7
[4.23.6]: https://github.com/mattiasw/ExifReader/compare/v4.23.5...v4.23.6
[4.23.5]: https://github.com/mattiasw/ExifReader/compare/v4.23.4...v4.23.5
[4.23.4]: https://github.com/mattiasw/ExifReader/compare/v4.23.3...v4.23.4
[4.23.3]: https://github.com/mattiasw/ExifReader/compare/v4.23.2...v4.23.3
[4.23.2]: https://github.com/mattiasw/ExifReader/compare/v4.23.1...v4.23.2
[4.23.1]: https://github.com/mattiasw/ExifReader/compare/v4.23.0...v4.23.1
[4.23.0]: https://github.com/mattiasw/ExifReader/compare/v4.22.1...v4.23.0
[4.22.1]: https://github.com/mattiasw/ExifReader/compare/v4.22.0...v4.22.1
[4.22.0]: https://github.com/mattiasw/ExifReader/compare/v4.21.1...v4.22.0
[4.21.1]: https://github.com/mattiasw/ExifReader/compare/v4.21.0...v4.21.1
[4.21.0]: https://github.com/mattiasw/ExifReader/compare/v4.20.0...v4.21.0
[4.20.0]: https://github.com/mattiasw/ExifReader/compare/v4.19.1...v4.20.0
[4.19.1]: https://github.com/mattiasw/ExifReader/compare/v4.19.0...v4.19.1
[4.19.0]: https://github.com/mattiasw/ExifReader/compare/v4.18.0...v4.19.0
[4.18.0]: https://github.com/mattiasw/ExifReader/compare/v4.17.0...v4.18.0
[4.17.0]: https://github.com/mattiasw/ExifReader/compare/v4.16.0...v4.17.0
[4.16.0]: https://github.com/mattiasw/ExifReader/compare/v4.15.0...v4.16.0
[4.15.0]: https://github.com/mattiasw/ExifReader/compare/v4.14.1...v4.15.0
[4.14.1]: https://github.com/mattiasw/ExifReader/compare/v4.14.0...v4.14.1
[4.14.0]: https://github.com/mattiasw/ExifReader/compare/4.13.2...v4.14.0
[4.13.2]: https://github.com/mattiasw/ExifReader/compare/4.13.1...4.13.2
[4.13.1]: https://github.com/mattiasw/ExifReader/compare/v4.13.0...4.13.1
[4.13.0]: https://github.com/mattiasw/ExifReader/compare/4.12.1...v4.13.0
[4.12.1]: https://github.com/mattiasw/ExifReader/compare/v4.12.0...4.12.1
[4.12.0]: https://github.com/mattiasw/ExifReader/compare/v4.11.1...v4.12.0
[4.11.1]: https://github.com/mattiasw/ExifReader/compare/v4.11.0...v4.11.1
[4.11.0]: https://github.com/mattiasw/ExifReader/compare/v4.10.0...v4.11.0
[4.10.0]: https://github.com/mattiasw/ExifReader/compare/v4.9.2...v4.10.0
[4.9.2]: https://github.com/mattiasw/ExifReader/compare/v4.9.1...v4.9.2
[4.9.1]: https://github.com/mattiasw/ExifReader/compare/v4.9.0...v4.9.1
[4.9.0]: https://github.com/mattiasw/ExifReader/compare/v4.8.1...v4.9.0
[4.8.1]: https://github.com/mattiasw/ExifReader/compare/v4.8.0...v4.8.1
[4.8.0]: https://github.com/mattiasw/ExifReader/compare/v4.7.0...v4.8.0
[4.7.0]: https://github.com/mattiasw/ExifReader/compare/v4.6.0...v4.7.0
[4.6.0]: https://github.com/mattiasw/ExifReader/compare/v4.5.1...v4.6.0
[4.5.1]: https://github.com/mattiasw/ExifReader/compare/v4.5.0...v4.5.1
[4.5.0]: https://github.com/mattiasw/ExifReader/compare/v4.4.0...v4.5.0
[4.4.0]: https://github.com/mattiasw/ExifReader/compare/v4.3.1...v4.4.0
[4.3.1]: https://github.com/mattiasw/ExifReader/compare/v4.3.0...v4.3.1
[4.3.0]: https://github.com/mattiasw/ExifReader/compare/v4.2.0...v4.3.0
[4.2.0]: https://github.com/mattiasw/ExifReader/compare/v4.1.1...v4.2.0
[4.1.1]: https://github.com/mattiasw/ExifReader/compare/v4.1.0...v4.1.1
[4.1.0]: https://github.com/mattiasw/ExifReader/compare/v4.0.0...v4.1.0
[4.0.0]: https://github.com/mattiasw/ExifReader/compare/v3.16.0...v4.0.0
[3.16.0]: https://github.com/mattiasw/ExifReader/compare/v3.15.0...v3.16.0
[3.15.0]: https://github.com/mattiasw/ExifReader/compare/v3.14.1...v3.15.0
[3.14.1]: https://github.com/mattiasw/ExifReader/compare/v3.14.0...v3.14.1
[3.14.0]: https://github.com/mattiasw/ExifReader/compare/v3.13.0...v3.14.0
[3.13.0]: https://github.com/mattiasw/ExifReader/compare/v3.12.6...v3.13.0
[3.12.6]: https://github.com/mattiasw/ExifReader/compare/v3.12.5...v3.12.6
[3.12.5]: https://github.com/mattiasw/ExifReader/compare/v3.12.4...v3.12.5
[3.12.4]: https://github.com/mattiasw/ExifReader/compare/v3.12.3...v3.12.4
[3.12.3]: https://github.com/mattiasw/ExifReader/compare/v3.12.2...v3.12.3
[3.12.2]: https://github.com/mattiasw/ExifReader/compare/3.12.1...v3.12.2
[3.12.1]: https://github.com/mattiasw/ExifReader/compare/v3.12.0...3.12.1
[3.12.0]: https://github.com/mattiasw/ExifReader/compare/v3.11.2...v3.12.0
[3.11.2]: https://github.com/mattiasw/ExifReader/compare/v3.11.1...v3.11.2
[3.11.1]: https://github.com/mattiasw/ExifReader/compare/v3.11.0...v3.11.1
[3.11.0]: https://github.com/mattiasw/ExifReader/compare/v3.10.0...v3.11.0
[3.10.0]: https://github.com/mattiasw/ExifReader/compare/v3.9.0...v3.10.0
[3.9.0]: https://github.com/mattiasw/ExifReader/compare/v3.8.0...v3.9.0
[3.8.0]: https://github.com/mattiasw/ExifReader/compare/v3.7.0...v3.8.0
[3.7.0]: https://github.com/mattiasw/ExifReader/compare/v3.6.1...v3.7.0
[3.6.1]: https://github.com/mattiasw/ExifReader/compare/3.6.0...v3.6.1
[3.6.0]: https://github.com/mattiasw/ExifReader/compare/454ec8c...3.6.0
[3.5.0]: https://github.com/mattiasw/ExifReader/compare/3.4.0...454ec8c
[3.4.0]: https://github.com/mattiasw/ExifReader/compare/3.3.0...3.4.0
[3.3.0]: https://github.com/mattiasw/ExifReader/compare/3.2.0...3.3.0
[3.2.0]: https://github.com/mattiasw/ExifReader/compare/3.1.0...3.2.0
[3.1.0]: https://github.com/mattiasw/ExifReader/compare/3.0.0...3.1.0
[3.0.0]: https://github.com/mattiasw/ExifReader/compare/2.13.1...3.0.0
[2.13.1]: https://github.com/mattiasw/ExifReader/compare/2.13.0...2.13.1
[2.13.0]: https://github.com/mattiasw/ExifReader/compare/2.12.0...2.13.0
[2.12.0]: https://github.com/mattiasw/ExifReader/compare/2.11.0...2.12.0
[2.11.0]: https://github.com/mattiasw/ExifReader/compare/2.10.0...2.11.0
[2.10.0]: https://github.com/mattiasw/ExifReader/compare/2.9.0...2.10.0
[2.9.0]: https://github.com/mattiasw/ExifReader/compare/2.8.5...2.9.0
[2.8.5]: https://github.com/mattiasw/ExifReader/compare/2.8.4...2.8.5
[2.8.4]: https://github.com/mattiasw/ExifReader/compare/2.8.3...2.8.4
[2.8.3]: https://github.com/mattiasw/ExifReader/compare/2.8.2...2.8.3
[2.8.2]: https://github.com/mattiasw/ExifReader/compare/2.8.1...2.8.2
[2.8.1]: https://github.com/mattiasw/ExifReader/compare/2.7.0...2.8.1
[2.7.0]: https://github.com/mattiasw/ExifReader/compare/2.6.0...2.7.0
[2.6.0]: https://github.com/mattiasw/ExifReader/compare/2.5.0...2.6.0
[2.5.0]: https://github.com/mattiasw/ExifReader/compare/2.4.0...2.5.0
[2.4.0]: https://github.com/mattiasw/ExifReader/compare/2.3.0...2.4.0
[2.3.0]: https://github.com/mattiasw/ExifReader/compare/2.2.0...2.3.0
[2.2.0]: https://github.com/mattiasw/ExifReader/compare/2.1.2...2.2.0
[2.1.2]: https://github.com/mattiasw/ExifReader/compare/2.1.1...2.1.2
[2.1.1]: https://github.com/mattiasw/ExifReader/compare/2.1.0...2.1.1
[2.1.0]: https://github.com/mattiasw/ExifReader/compare/2.0.2...2.1.0
[2.0.2]: https://github.com/mattiasw/ExifReader/compare/2.0.1...2.0.2
[2.0.1]: https://github.com/mattiasw/ExifReader/compare/2.0.0...2.0.1
[2.0.0]: https://github.com/mattiasw/ExifReader/compare/v1.1.1...2.0.0
[1.1.1]: https://github.com/mattiasw/ExifReader/compare/41789ef...v1.1.1
[1.1.0]: https://github.com/mattiasw/ExifReader/compare/122fdc7...41789ef
[1.0.1]: https://github.com/mattiasw/ExifReader/compare/e2c43cb...122fdc7
[0.1.2]: https://github.com/mattiasw/ExifReader/compare/aff21fa...e2c43cb
[0.1.1]: https://github.com/mattiasw/ExifReader/compare/66199b4...aff21fa
[0.1.0]: https://github.com/mattiasw/ExifReader/commit/66199b4
