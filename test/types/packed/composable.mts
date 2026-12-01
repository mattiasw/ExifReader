/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Tags, ExpandedTags, NumberArrayTag } from "exifreader";
import { createReader, errors, tagFilter } from "exifreader/core";
import type { Format, Group, TagDescriptor, TagFilter, Reader, Decoder } from "exifreader/core";
import type { Tags as CoreTags, ExpandedTags as CoreExpandedTags, LoadInput, LoadOptions } from "exifreader/core";
// The brand symbols are private.
// @ts-expect-error
import type { formatBrand } from "exifreader/core";
import { jpeg, png, jxl, allFormats } from "exifreader/formats";
import { exif, iptc, xmp, mpf, canon, pentax, makerNotes, gps, thumbnail, allGroups, createMakerNoteDecoder } from "exifreader/groups";
import { DateTimeOriginal, LensSpecification, ApplicationNotes } from "exifreader/tags/exif";
import { ModelVersion, Keywords, Headline } from "exifreader/tags/iptc";
import type * as ExifTagModule from "exifreader/tags/exif";
import type * as IptcTagModule from "exifreader/tags/iptc";
import { loadFromUrl, loadFromFile } from "exifreader/io";

// Plain assignment cannot tell Promise<Tags> from Promise<ExpandedTags>: Tags is assignable to ExpandedTags.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type DescriptorNames<M> = { [K in keyof M]: M[K] extends TagDescriptor<string, infer Name> ? Name : never }[keyof M];

const reader: Reader = createReader({ formats: [jpeg, png], groups: [exif, xmp], tags: [DateTimeOriginal] });
const filteredReader: Reader = createReader({ formats: allFormats, groups: allGroups, tagFilter });
const iptcReader: Reader = createReader({ formats: [jpeg], tags: [ModelVersion] });
const mixedReader: Reader = createReader({ formats: [jpeg], tags: [DateTimeOriginal, ModelVersion] });

const formatValue: Format = jpeg;
const groupValue: Group = exif;
const descriptors: TagDescriptor[] = [DateTimeOriginal, ModelVersion];
const filterValue: TagFilter = tagFilter;
const descriptorReader: Reader = createReader({ formats: [jpeg], tags: descriptors });

const minimalDomParser = {
    parseFromString(xml: string, mimeType: string) {
        return {};
    }
};
const domParserReader: Reader = createReader({ formats: [jpeg], groups: [xmp], domParser: minimalDomParser });
const noDomParserReader: Reader = createReader({ formats: [jpeg], groups: [xmp], domParser: undefined });

// The brotli parameters are typed by DecompressOptions alone, with no node:zlib import.
const decompressReader: Reader = createReader({
    formats: [jxl],
    groups: [exif],
    decompress: {
        brotli: (data, { maxOutputLength }) => data.subarray(0, maxOutputLength),
        maxDecompressedSize: 16 * 1024 * 1024
    }
});
const noDecompressReader: Reader = createReader({ formats: [jpeg], decompress: undefined });
const emptyDecompressReader: Reader = createReader({ formats: [jpeg], decompress: {} });

// A composed reader returns the thumbnail as thumbnail only.
const coreTagsIsTags: Equal<CoreTags, Tags & { Thumbnail?: never }> = true;
const coreTagsAsDefault: Tags = {} as CoreTags;
// A composed reader returns a repeatable IPTC dataset as an array, also when the file holds it once.
const coreExpandedTagsKeywords: Equal<NonNullable<CoreExpandedTags["iptc"]>["Keywords"], NumberArrayTag[] | undefined> = true;
const coreExpandedTagsHeadline: Equal<NonNullable<CoreExpandedTags["iptc"]>["Headline"], NumberArrayTag | undefined> = true;
// Each group has only its own tag names, with the value types of the default entry.
const coreExpandedTagsExif: Equal<keyof NonNullable<CoreExpandedTags["exif"]>, DescriptorNames<typeof ExifTagModule>> = true;
const coreExpandedTagsIptcNames: Equal<
    keyof NonNullable<CoreExpandedTags["iptc"]>,
    DescriptorNames<typeof IptcTagModule> | "ObjectData Preview File Format" | "Record 2 destination" | "ObjectData Preview File Format Version"
> = true;
const coreExpandedTagsMake: Equal<NonNullable<CoreExpandedTags["exif"]>["Make"], NonNullable<ExpandedTags["exif"]>["Make"]> = true;
const coreExpandedTagsGpsLatitude: Equal<
    NonNullable<CoreExpandedTags["exif"]>["GPSLatitude"],
    NonNullable<ExpandedTags["exif"]>["GPSLatitude"]
> = true;
const defaultEntryKeywords: Equal<NonNullable<ExpandedTags["iptc"]>["Keywords"], NumberArrayTag | NumberArrayTag[] | undefined> = true;
const coreExpandedTagsAsDefault: ExpandedTags = {} as CoreExpandedTags;

const noArgument = reader.load(new ArrayBuffer(0));
const noArgumentIsExpandedTags: Equal<typeof noArgument, Promise<CoreExpandedTags>> = true;
const expanded = reader.load(new ArrayBuffer(0), { expanded: true });
const expandedIsExpandedTags: Equal<typeof expanded, Promise<CoreExpandedTags>> = true;
const explicitFlat = reader.load(new ArrayBuffer(0), { expanded: false });
const explicitFlatIsTags: Equal<typeof explicitFlat, Promise<CoreTags>> = true;
const noOptions = reader.load(new ArrayBuffer(0), {});
const noOptionsIsExpandedTags: Equal<typeof noOptions, Promise<CoreExpandedTags>> = true;
const undefinedExpanded = reader.load(new ArrayBuffer(0), { expanded: undefined });
const undefinedExpandedIsExpandedTags: Equal<typeof undefinedExpanded, Promise<CoreExpandedTags>> = true;
const offsets = reader.load(new ArrayBuffer(0), { includeOffsets: true });
const offsetsIsExpandedTags: Equal<typeof offsets, Promise<CoreExpandedTags>> = true;
declare const isExpanded: boolean;
const booleanExpanded = reader.load(new ArrayBuffer(0), { expanded: isExpanded });
const booleanExpandedIsEither: Equal<typeof booleanExpanded, Promise<CoreTags | CoreExpandedTags>> = true;
const prebuiltOptions = { expanded: true };
const prebuilt = reader.load(new ArrayBuffer(0), prebuiltOptions);
const prebuiltIsEither: Equal<typeof prebuilt, Promise<CoreTags | CoreExpandedTags>> = true;
const input: LoadInput = new Uint8Array(0);
const typedOptions: LoadOptions = { expanded: isExpanded };
const typed = reader.load(input, typedOptions);
const typedIsEither: Equal<typeof typed, Promise<CoreTags | CoreExpandedTags>> = true;

const fromBlob: Promise<ExpandedTags> = reader.load(new Blob([]));
const fromTypedArray: Promise<ExpandedTags> = reader.load(new Uint8Array(0));
const fromDataView: Promise<ExpandedTags> = reader.load(new DataView(new ArrayBuffer(0)));
const fromBuffer: Promise<ExpandedTags> = reader.load(Buffer.alloc(0));
const withOptions: Promise<ExpandedTags> = filteredReader.load(new ArrayBuffer(0), {
    expanded: true,
    includeOffsets: true,
    includeUnknown: true,
    computed: true,
    includeTags: { exif: ["DateTimeOriginal"] },
    excludeTags: { xmp: true }
});

declare const includeXmp: boolean;
const withGroupSwitch: Promise<ExpandedTags> = filteredReader.load(new ArrayBuffer(0), {
    includeTags: { exif: true, xmp: includeXmp }
});

const unsupported: Error = new errors.UnsupportedFormatError();

declare const anyGroupDescriptor: TagDescriptor<string>;

// @ts-expect-error
reader.load("image.jpg");
// @ts-expect-error
reader.load(new ArrayBuffer(0), { length: 10 });
// @ts-expect-error
reader.load(new ArrayBuffer(0), { async: true });
// @ts-expect-error
reader.load(new ArrayBuffer(0), { madeUpOption: true });
// Offsets come only with the grouped output.
// @ts-expect-error
reader.load(new ArrayBuffer(0), { expanded: false, includeOffsets: true });
// @ts-expect-error
reader.load(new ArrayBuffer(0), { expanded: isExpanded, includeOffsets: true });
// The parser goes to createReader.
// @ts-expect-error
reader.load(new ArrayBuffer(0), { domParser: minimalDomParser });
// @ts-expect-error
reader.load(new ArrayBuffer(0), { expanded: true, domParser: minimalDomParser });
// @ts-expect-error
const withDomParser: LoadOptions = { domParser: minimalDomParser };
// Also in options built before the call, such as ones shared with ExifReader.load.
const sharedExpandedOptions = { expanded: true as const, domParser: minimalDomParser };
// @ts-expect-error
reader.load(new ArrayBuffer(0), sharedExpandedOptions);
const sharedFlatOptions = { includeUnknown: true, domParser: minimalDomParser };
// @ts-expect-error
reader.load(new ArrayBuffer(0), sharedFlatOptions);
// Decompression goes to createReader too.
// @ts-expect-error
reader.load(new ArrayBuffer(0), { decompress: {} });
// @ts-expect-error
reader.load(new ArrayBuffer(0), { expanded: true, decompress: {} });
// @ts-expect-error
const withDecompress: LoadOptions = { decompress: {} };
const sharedExpandedDecompressOptions = { expanded: true as const, decompress: {} };
// @ts-expect-error
reader.load(new ArrayBuffer(0), sharedExpandedDecompressOptions);
const sharedFlatDecompressOptions = { includeUnknown: true, decompress: {} };
// @ts-expect-error
reader.load(new ArrayBuffer(0), sharedFlatDecompressOptions);
// @ts-expect-error
createReader({ formats: [jpeg], groups: [jpeg] });
// @ts-expect-error
createReader({ formats: [exif] });
// @ts-expect-error
createReader({ formats: [{}] });
// @ts-expect-error
createReader({ formats: [jpeg], groups: [DateTimeOriginal] });
// @ts-expect-error
createReader({ formats: [jpeg], tags: [exif] });
// @ts-expect-error
const syncTags: Tags = reader.load(new ArrayBuffer(0));
// @ts-expect-error
errors.MetadataMissingError;
// @ts-expect-error
createReader({ groups: [exif] });
// @ts-expect-error
createReader({ formats: [jpeg], madeUpTable: [] });
// @ts-expect-error
createReader({ formats: [jpeg], filter: tagFilter });
// @ts-expect-error
createReader({ formats: [jpeg], domParser: 42 });
// @ts-expect-error
createReader({ formats: [jpeg], decompress: { brotli: 42 } });
// @ts-expect-error
createReader({ formats: [jpeg], decompress: { maxDecompressedSize: "16MB" } });
// @ts-expect-error
createReader({ formats: [jpeg], decompress: { maxDecompressSize: 1 } });
// TagDescriptor defaults to the groups createReader accepts, not to any string.
// @ts-expect-error
const narrowedDescriptor: TagDescriptor = anyGroupDescriptor;

// A reader's result has only the keys its formats, groups and tags can return.
const jpegExifReader = createReader({ formats: [jpeg], groups: [exif] });
const jpegExif = await jpegExifReader.load(new ArrayBuffer(0));
const jpegExifKeys: Equal<keyof typeof jpegExif, "file" | "jfif" | "exif"> = true;
const jpegExifHasFullExif: Equal<typeof jpegExif.exif, CoreExpandedTags["exif"]> = true;
// @ts-expect-error
jpegExif.gps;
// @ts-expect-error
jpegExif.xmp;
// @ts-expect-error
jpegExif.metadataRange;
const jpegExifNoOptions = await jpegExifReader.load(new ArrayBuffer(0), {});
const jpegExifNoOptionsKeys: Equal<keyof typeof jpegExifNoOptions, "file" | "jfif" | "exif"> = true;
const jpegExifNoOffsets = await jpegExifReader.load(new ArrayBuffer(0), { includeOffsets: false });
const jpegExifNoOffsetsKeys: Equal<keyof typeof jpegExifNoOffsets, "file" | "jfif" | "exif"> = true;
const jpegExifOffsets = await jpegExifReader.load(new ArrayBuffer(0), { includeOffsets: true });
const jpegExifOffsetsKeys: Equal<keyof typeof jpegExifOffsets, "file" | "jfif" | "exif" | "metadataRange"> = true;
declare const withOffsets: boolean;
const jpegExifMaybeOffsets = await jpegExifReader.load(new ArrayBuffer(0), { includeOffsets: withOffsets });
const jpegExifMaybeOffsetsKeys: Equal<keyof typeof jpegExifMaybeOffsets, "file" | "jfif" | "exif" | "metadataRange"> = true;
const jpegExifFlat = jpegExifReader.load(new ArrayBuffer(0), { expanded: false });
const jpegExifFlatIsTags: Equal<typeof jpegExifFlat, Promise<CoreTags>> = true;

const pngOnly = await createReader({ formats: [png] }).load(new ArrayBuffer(0));
const pngOnlyKeys: Equal<keyof typeof pngOnly, "file" | "png"> = true;
const jpegMpf = await createReader({ formats: [jpeg], groups: [mpf] }).load(new ArrayBuffer(0));
const jpegMpfKeys: Equal<keyof typeof jpegMpf, "file" | "jfif" | "mpf"> = true;
const jpegMpfType: Equal<typeof jpegMpf.mpf, ExpandedTags["mpf"]> = true;
jpegMpf.mpf?.Images?.[0]?.ImageSize.value;
jpegMpf.mpf?.MPFVersion;
// @ts-expect-error
jpegMpf.mpf?.DateTimeOriginal;
const jpegThumbnail = await createReader({ formats: [jpeg], groups: [thumbnail] }).load(new ArrayBuffer(0));
const jpegThumbnailKeys: Equal<keyof typeof jpegThumbnail, "file" | "jfif" | "thumbnail"> = true;
jpegThumbnail.thumbnail?.type;
// @ts-expect-error
jpegThumbnail.Thumbnail;
const jpegThumbnailFlat = await createReader({ formats: [jpeg], groups: [thumbnail] }).load(new ArrayBuffer(0), { expanded: false });
jpegThumbnailFlat.thumbnail?.type;
// @ts-expect-error
jpegThumbnailFlat.Thumbnail?.type;
const jpegXmpFlat = await createReader({ formats: [jpeg], groups: [xmp] }).load(new ArrayBuffer(0), { expanded: false });
const jpegXmpFlatThumbnail: Equal<typeof jpegXmpFlat.thumbnail, Tags["thumbnail"]> = true;

// Tag descriptors narrow their group to their output names.
const dateTimeOriginal = await createReader({ formats: [jpeg], tags: [DateTimeOriginal] }).load(new ArrayBuffer(0));
const dateTimeOriginalKeys: Equal<keyof typeof dateTimeOriginal, "file" | "jfif" | "exif"> = true;
const dateTimeOriginalType: Equal<
    NonNullable<typeof dateTimeOriginal.exif>["DateTimeOriginal"],
    NonNullable<ExpandedTags["exif"]>["DateTimeOriginal"]
> = true;
// @ts-expect-error
dateTimeOriginal.exif?.Make;
const lensTags = await createReader({ formats: [jpeg], tags: [LensSpecification, ApplicationNotes, DateTimeOriginal] })
    .load(new ArrayBuffer(0));
const lensTagsNames: Equal<keyof NonNullable<typeof lensTags.exif>, "LensSpecification" | "ApplicationNotes" | "DateTimeOriginal"> = true;
const lensTagsType: Equal<
    NonNullable<typeof lensTags.exif>["LensSpecification"],
    NonNullable<ExpandedTags["exif"]>["LensSpecification"]
> = true;
lensTags.exif?.ApplicationNotes;
const modelVersion = await createReader({ formats: [jpeg], tags: [ModelVersion] }).load(new ArrayBuffer(0));
const modelVersionNames: Equal<keyof NonNullable<typeof modelVersion.iptc>, "Model Version"> = true;
// The whole group wins over its descriptors.
const exifAndDescriptor = await createReader({ formats: [jpeg], groups: [exif], tags: [DateTimeOriginal] }).load(new ArrayBuffer(0));
const exifAndDescriptorHasFullExif: Equal<typeof exifAndDescriptor.exif, CoreExpandedTags["exif"]> = true;
const iptcAndDescriptors = await createReader({ formats: [jpeg], groups: [iptc], tags: [DateTimeOriginal, ModelVersion] })
    .load(new ArrayBuffer(0));
const iptcAndDescriptorsHasFullIptc: Equal<typeof iptcAndDescriptors.iptc, CoreExpandedTags["iptc"]> = true;
// Every IPTC composition returns a repeatable dataset as an array.
const iptcGroupKeywords: Equal<NonNullable<typeof iptcAndDescriptors.iptc>["Keywords"], NumberArrayTag[] | undefined> = true;
const iptcGroupHeadline: Equal<NonNullable<typeof iptcAndDescriptors.iptc>["Headline"], NumberArrayTag | undefined> = true;
const iptcDescriptors = await createReader({ formats: [jpeg], tags: [Keywords, Headline] }).load(new ArrayBuffer(0));
const iptcDescriptorsNames: Equal<keyof NonNullable<typeof iptcDescriptors.iptc>, "Keywords" | "Headline"> = true;
const iptcDescriptorsKeywords: Equal<NonNullable<typeof iptcDescriptors.iptc>["Keywords"], NumberArrayTag[] | undefined> = true;
const iptcDescriptorsHeadline: Equal<NonNullable<typeof iptcDescriptors.iptc>["Headline"], NumberArrayTag | undefined> = true;
const modelVersionType: Equal<NonNullable<typeof modelVersion.iptc>["Model Version"], NumberArrayTag | undefined> = true;
const iptcAndDescriptorsExifNames: Equal<keyof NonNullable<typeof iptcAndDescriptors.exif>, "DateTimeOriginal"> = true;

// Each maker-note group types makerNotes by its makes.
const canonNotes = await createReader({ formats: [jpeg], groups: [canon] }).load(new ArrayBuffer(0));
canonNotes.makerNotes?.LensModel;
// @ts-expect-error
canonNotes.makerNotes?.PentaxVersion;
const pentaxNotes = await createReader({ formats: [jpeg], groups: [pentax] }).load(new ArrayBuffer(0));
pentaxNotes.makerNotes?.PentaxVersion;
// @ts-expect-error
pentaxNotes.makerNotes?.LensModel;
const allMakerNotes = await createReader({ formats: [jpeg], groups: [makerNotes] }).load(new ArrayBuffer(0));
const allMakerNotesType: Equal<NonNullable<typeof allMakerNotes.makerNotes>, NonNullable<ExpandedTags["makerNotes"]>> = true;
const canonAndPentax = await createReader({ formats: [jpeg], groups: [canon, pentax] }).load(new ArrayBuffer(0));
canonAndPentax.makerNotes?.LensModel;
canonAndPentax.makerNotes?.PentaxVersion;
// A plain array keeps the group that returns more makes.
const makerNoteGroups = [canon, makerNotes];
const makerNoteGroupsNotes = await createReader({ formats: [jpeg], groups: makerNoteGroups }).load(new ArrayBuffer(0));
makerNoteGroupsNotes.makerNotes?.LensModel;
makerNoteGroupsNotes.makerNotes?.PentaxVersion;

// A decoder from createMakerNoteDecoder types makerNotes by the tags its read returns.
const exampleDecoder = createMakerNoteDecoder({
    matches: ({ make, model, bytes }) => make === "ExampleCam" && model !== "Old" && bytes.length >= 2,
    read: ({ tiffView, tiffHeaderOffset, makerNoteOffset, byteOrder, context }) => ({
        ExampleVersion: { value: tiffView.getUint16(tiffHeaderOffset + makerNoteOffset, byteOrder === 0x4949), description: context.computed ? "computed" : "version" },
    }),
});
const exampleDecoderValue: Decoder<{ ExampleVersion: { value: number, description: string } }> = exampleDecoder;
const decoderAsGroup: Group = exampleDecoder;
const decoderNotes = await createReader({ formats: [jpeg], groups: [exampleDecoder] }).load(new ArrayBuffer(0));
const decoderNotesType: Equal<NonNullable<typeof decoderNotes.makerNotes>, { ExampleVersion?: { value: number, description: string } }> = true;
const decoderNotesKeys: Equal<keyof typeof decoderNotes, "file" | "jfif" | "makerNotes"> = true;
// @ts-expect-error
decoderNotes.makerNotes?.LensModel;
const decoderAndCanon = await createReader({ formats: [jpeg], groups: [exampleDecoder, canon] }).load(new ArrayBuffer(0));
const decoderAndCanonVersion: number | undefined = decoderAndCanon.makerNotes?.ExampleVersion?.value;
decoderAndCanon.makerNotes?.LensModel;
// @ts-expect-error
decoderAndCanon.makerNotes?.PentaxVersion;
const canonAndDecoder = await createReader({ formats: [jpeg], groups: [canon, exampleDecoder] }).load(new ArrayBuffer(0));
const canonAndDecoderVersion: number | undefined = canonAndDecoder.makerNotes?.ExampleVersion?.value;
canonAndDecoder.makerNotes?.LensModel;
const asyncDecoder = createMakerNoteDecoder({
    matches: () => true,
    read: () => Promise.resolve({ Later: { value: "later", description: "later" } }),
});
const asyncDecoderNotes = await createReader({ formats: [jpeg], groups: [asyncDecoder, makerNotes] }).load(new ArrayBuffer(0));
const asyncDecoderLater: string | undefined = asyncDecoderNotes.makerNotes?.Later?.value;
asyncDecoderNotes.makerNotes?.PentaxVersion;
// A tag keeps only value, description, computed and a numeric id.
const fieldsDecoder = createMakerNoteDecoder({
    matches: () => true,
    read: () => ({ Numbered: { value: 1, description: "1", id: 7, computed: 1 }, Named: { value: 2, description: "2", id: "8", raw: "2" } }),
});
const fieldsNotes = await createReader({ formats: [jpeg], groups: [fieldsDecoder] }).load(new ArrayBuffer(0));
const fieldsNotesType: Equal<NonNullable<typeof fieldsNotes.makerNotes>, { Numbered?: { value: number, description: string, id: number, computed: number }, Named?: { value: number, description: string } }> = true;
// @ts-expect-error
fieldsNotes.makerNotes?.Named?.raw;
// @ts-expect-error
fieldsNotes.makerNotes?.Named?.id;
// A read may return other tags, or none, on some paths, and its tags may be typed by an interface.
const boundedDecoder = createMakerNoteDecoder({
    matches: () => true,
    read: ({ tiffView, tiffHeaderOffset, makerNoteOffset, byteOrder }) => {
        if (tiffHeaderOffset + makerNoteOffset + 2 > tiffView.byteLength) {
            return {};
        }
        return { ExampleVersion: { value: tiffView.getUint16(tiffHeaderOffset + makerNoteOffset, byteOrder === 0x4949), description: "version" } };
    },
});
const boundedNotes = await createReader({ formats: [jpeg], groups: [boundedDecoder] }).load(new ArrayBuffer(0));
const boundedVersion: number | undefined = boundedNotes.makerNotes?.ExampleVersion?.value;
// @ts-expect-error
boundedNotes.makerNotes?.Other;
const branchDecoder = createMakerNoteDecoder({
    matches: () => true,
    read: ({ byteOrder }) => byteOrder === 0x4949 ? { Little: { value: 1, description: "1" } } : { Big: { value: "2", description: "2" } },
});
const branchNotes = await createReader({ formats: [jpeg], groups: [branchDecoder] }).load(new ArrayBuffer(0));
const branchLittle: number | undefined = branchNotes.makerNotes?.Little?.value;
const branchBig: string | undefined = branchNotes.makerNotes?.Big?.value;
const asyncBoundedDecoder = createMakerNoteDecoder({
    matches: () => true,
    read: async ({ tiffView }) => tiffView.byteLength < 2 ? {} : { Later: { value: "later", description: "later" } },
});
const asyncBoundedNotes = await createReader({ formats: [jpeg], groups: [asyncBoundedDecoder] }).load(new ArrayBuffer(0));
const asyncBoundedLater: string | undefined = asyncBoundedNotes.makerNotes?.Later?.value;
interface InterfaceTags {
    Named: { value: number, description: string };
}
const interfaceDecoder = createMakerNoteDecoder({ matches: () => true, read: (): InterfaceTags => ({ Named: { value: 1, description: "1" } }) });
const interfaceNotes = await createReader({ formats: [jpeg], groups: [interfaceDecoder] }).load(new ArrayBuffer(0));
const interfaceNamed: number | undefined = interfaceNotes.makerNotes?.Named?.value;
// @ts-expect-error
createReader({ formats: [jpeg], groups: [{ key: "makerNotes" }] });
// @ts-expect-error
createMakerNoteDecoder({ matches: () => Promise.resolve(true), read: () => ({}) });
// @ts-expect-error
createMakerNoteDecoder({ matches: () => true, read: () => 5 });
// @ts-expect-error
createMakerNoteDecoder({ matches: () => true, read: () => ({ Foo: 5 }) });
// @ts-expect-error
createMakerNoteDecoder({ matches: () => true });
// @ts-expect-error
const canonAsDecoder: Decoder = canon;

// includeTags and excludeTags need the tag filter.
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { includeTags: { exif: ["Make"] } });
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { excludeTags: { exif: true } });
const undefinedFilterReader = createReader({ formats: [jpeg], groups: [exif], tagFilter: undefined });
// @ts-expect-error
undefinedFilterReader.load(new ArrayBuffer(0), { includeTags: { exif: true } });
// @ts-expect-error
undefinedFilterReader.load(new ArrayBuffer(0), { excludeTags: { exif: true } });
const jpegExifFilterReader = createReader({ formats: [jpeg], groups: [exif], tagFilter });
const jpegExifFiltered = await jpegExifFilterReader.load(new ArrayBuffer(0), { includeTags: { exif: ["Make"] }, excludeTags: { exif: ["Model"] } });
const jpegExifFilteredKeys: Equal<keyof typeof jpegExifFiltered, "file" | "jfif" | "exif"> = true;
declare const maybeFilter: TagFilter | undefined;
const maybeFilterReader = createReader({ formats: [jpeg], groups: [exif], tagFilter: maybeFilter });
const maybeFiltered = await maybeFilterReader.load(new ArrayBuffer(0), { includeTags: { exif: true }, excludeTags: { exif: ["Model"] } });
const maybeFilteredKeys: Equal<keyof typeof maybeFiltered, "file" | "jfif" | "exif"> = true;

// A table whose contents are not known gives the broad tags; includeTags and excludeTags still need the tag filter.
type BroadReader = Reader<CoreExpandedTags, CoreTags, false>;
const allFormatsReader = createReader({ formats: allFormats, groups: [exif] });
const allFormatsIsBroad: Equal<typeof allFormatsReader, BroadReader> = true;
const allFormatsGrouped = allFormatsReader.load(new ArrayBuffer(0));
const allFormatsGroupedIsExpandedTags: Equal<typeof allFormatsGrouped, Promise<CoreExpandedTags>> = true;
const allFormatsOffsets = allFormatsReader.load(new ArrayBuffer(0), { includeOffsets: withOffsets });
const allFormatsOffsetsIsExpandedTags: Equal<typeof allFormatsOffsets, Promise<CoreExpandedTags>> = true;
const allFormatsFlat = allFormatsReader.load(new ArrayBuffer(0), { expanded: false });
const allFormatsFlatIsTags: Equal<typeof allFormatsFlat, Promise<CoreTags>> = true;
const allFormatsAny = allFormatsReader.load(new ArrayBuffer(0), { expanded: isExpanded });
const allFormatsAnyIsBroad: Equal<typeof allFormatsAny, Promise<CoreTags | CoreExpandedTags>> = true;
// @ts-expect-error
allFormatsReader.load(new ArrayBuffer(0), { includeTags: { exif: true } });
const allFormatsFilterReader = createReader({ formats: allFormats, groups: allGroups, tagFilter });
const allFormatsFilterIsBroad: Equal<typeof allFormatsFilterReader, Reader<CoreExpandedTags, CoreTags, true>> = true;
allFormatsFilterReader.load(new ArrayBuffer(0), { includeTags: { exif: true }, excludeTags: { exif: ["Model"] } });
const allGroupsReader = createReader({ formats: [jpeg], groups: allGroups });
// @ts-expect-error
allGroupsReader.load(new ArrayBuffer(0), { excludeTags: { exif: true } });
const allGroupsReaderIsBroad: Equal<typeof allGroupsReader, BroadReader> = true;
const allGroupsTags = await allGroupsReader.load(new ArrayBuffer(0));
const allGroupsKeywords: Equal<NonNullable<typeof allGroupsTags.iptc>["Keywords"], NumberArrayTag[] | undefined> = true;
allGroupsTags.thumbnail?.type;
// @ts-expect-error
allGroupsTags.Thumbnail;
const formatArray: Format[] = [jpeg];
const formatArrayReader = createReader({ formats: formatArray });
const formatArrayReaderIsBroad: Equal<typeof formatArrayReader, BroadReader> = true;
const groupArray: Group[] = [exif];
const groupArrayReader = createReader({ formats: [jpeg], groups: groupArray });
const groupArrayReaderIsBroad: Equal<typeof groupArrayReader, BroadReader> = true;
const descriptorArrayReader = createReader({ formats: [jpeg], tags: descriptors });
const descriptorArrayReaderIsBroad: Equal<typeof descriptorArrayReader, BroadReader> = true;
const spreadReader = createReader({ formats: [jpeg], groups: [exif, ...allGroups] });
const spreadReaderIsBroad: Equal<typeof spreadReader, BroadReader> = true;
const conditionalReader = createReader({ formats: [jpeg], groups: isExpanded ? [exif] : allGroups });
const conditionalReaderIsBroad: Equal<typeof conditionalReader, BroadReader> = true;

// Each group has only its own tag names, on a reader of known groups and on the broad one.
const exifIptcMpf = await createReader({ formats: [jpeg], groups: [exif, iptc, mpf] }).load(new ArrayBuffer(0));
// @ts-expect-error
exifIptcMpf.exif?.MPFVersion;
// @ts-expect-error
exifIptcMpf.exif?.Images;
// @ts-expect-error
exifIptcMpf.exif?.Headline;
// @ts-expect-error
exifIptcMpf.iptc?.Make;
// @ts-expect-error
exifIptcMpf.iptc?.MPFVersion;
exifIptcMpf.exif?.Make;
exifIptcMpf.exif?.GPSLatitude;
exifIptcMpf.exif?.InteroperabilityIndex;
exifIptcMpf.iptc?.Headline;
exifIptcMpf.iptc?.["ObjectData Preview File Format"];
exifIptcMpf.iptc?.["Record 2 destination"];
exifIptcMpf.iptc?.["ObjectData Preview File Format Version"];
const exifIptcMpfByLine: Equal<NonNullable<typeof exifIptcMpf.iptc>["By-line"], NumberArrayTag[] | undefined> = true;
// @ts-expect-error
allGroupsTags.exif?.MPFVersion;
// @ts-expect-error
allGroupsTags.exif?.Images;
// @ts-expect-error
allGroupsTags.exif?.Headline;
// @ts-expect-error
allGroupsTags.iptc?.Make;
// @ts-expect-error
allGroupsTags.iptc?.MPFVersion;
allGroupsTags.exif?.Make;
allGroupsTags.exif?.GPSLatitude;
allGroupsTags.exif?.InteroperabilityIndex;
allGroupsTags.iptc?.Headline;
allGroupsTags.iptc?.["ObjectData Preview File Format"];
allGroupsTags.iptc?.["Record 2 destination"];
allGroupsTags.iptc?.["ObjectData Preview File Format Version"];
const allGroupsByLine: Equal<NonNullable<typeof allGroupsTags.iptc>["By-line"], NumberArrayTag[] | undefined> = true;

// Known elements in a conditional, a spread or an array variable narrow to all their keys.
const knownConditional = await createReader({ formats: [jpeg], groups: isExpanded ? [exif] : [gps] }).load(new ArrayBuffer(0));
const knownConditionalKeys: Equal<keyof typeof knownConditional, "file" | "jfif" | "exif" | "gps"> = true;
const inferredFormats = [jpeg, png];
const inferredFormatsTags = await createReader({ formats: inferredFormats }).load(new ArrayBuffer(0));
const inferredFormatsKeys: Equal<keyof typeof inferredFormatsTags, "file" | "jfif" | "png"> = true;
const someGroups = [exif, gps] as const;
const knownSpread = await createReader({ formats: [jpeg], groups: [...someGroups, xmp] }).load(new ArrayBuffer(0));
const knownSpreadKeys: Equal<keyof typeof knownSpread, "file" | "jfif" | "exif" | "gps" | "xmp"> = true;
const inlineSpread = await createReader({ formats: [jpeg], groups: [...[exif, gps], canon] }).load(new ArrayBuffer(0));
const inlineSpreadKeys: Equal<keyof typeof inlineSpread, "file" | "jfif" | "exif" | "gps" | "makerNotes"> = true;

// A narrowed reader is still a Reader, and its values still Formats and Groups.
const narrowedAsReader: Reader = jpegExifReader;
const filteredAsReader: Reader = jpegExifFilterReader;
const canonAsGroup: Group = canon;

// The type parameters of a Reader can be read from another module.
type GroupedOf<R> = R extends Reader<infer Grouped, any, any, any> ? Grouped : never;
const groupedOfNarrowed: Equal<GroupedOf<typeof jpegExifReader>, typeof jpegExif> = true;
const groupedOfReader: Equal<GroupedOf<Reader>, CoreExpandedTags> = true;

// LoadOptions<false> builds options for a reader without the tag filter.
const unfilteredOptions: LoadOptions<false> = { expanded: isExpanded };
jpegExifReader.load(new ArrayBuffer(0), unfilteredOptions);
// @ts-expect-error
const unfilteredWithIncludeTags: LoadOptions<false> = { includeTags: { exif: true } };
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), typedOptions);
const filteredOptions: LoadOptions = { includeTags: { exif: true } };

// The rejections of the broad reader hold on a narrowed one.
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { async: true });
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { length: 10 });
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { domParser: minimalDomParser });
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { decompress: {} });
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { expanded: false, includeOffsets: true });
// @ts-expect-error
jpegExifReader.load(new ArrayBuffer(0), { madeUpOption: true });

// exifreader/io returns what the reader's load returns: grouped by default, flat with expanded: false.
const urlGrouped = await loadFromUrl(jpegExifReader, "https://example.test/a.jpg");
const urlGroupedIsGrouped: Equal<typeof urlGrouped, typeof jpegExif> = true;
const urlNumeric = await loadFromUrl(jpegExifReader, new URL("https://example.test/a.jpg"), { length: 128 });
const urlNumericIsGrouped: Equal<typeof urlNumeric, typeof jpegExif> = true;
const urlOffsets = await loadFromUrl(jpegExifReader, "https://example.test/a.jpg", { includeOffsets: true });
const urlOffsetsIsOffsets: Equal<typeof urlOffsets, typeof jpegExifOffsets> = true;
const urlFlat = await loadFromUrl(jpegExifReader, "https://example.test/a.jpg", { expanded: false, length: 128 });
const urlFlatIsTags: Equal<typeof urlFlat, CoreTags> = true;
const urlEither = await loadFromUrl(jpegExifReader, "https://example.test/a.jpg", unfilteredOptions);
const urlEitherIsEither: Equal<typeof urlEither, CoreTags | typeof jpegExifOffsets> = true;
const urlAuto = await loadFromUrl(jpegExifReader, "https://example.test/a.jpg", { length: "auto", includeOffsets: true });
const urlAutoKeys: Equal<keyof typeof urlAuto, "file" | "jfif" | "exif" | "metadataRange"> = true;
const urlAutoBuffer: Equal<typeof urlAuto.metadataRange.buffer, ArrayBuffer> = true;
const urlAutoFetched: Equal<typeof urlAuto.metadataRange.fetched, number> = true;
const urlAutoRequests: Equal<typeof urlAuto.metadataRange.requests, number> = true;
const urlAutoEnd: Equal<typeof urlAuto.metadataRange.end, number> = true;
const urlAutoExpanded = await loadFromUrl(reader, "https://example.test/a.jpg", { length: "auto", expanded: true, includeOffsets: true });
const urlAutoExpandedRequests: Equal<typeof urlAutoExpanded.metadataRange.requests, number> = true;
const fileGrouped = await loadFromFile(jpegExifReader, "a.jpg");
const fileGroupedIsGrouped: Equal<typeof fileGrouped, typeof jpegExif> = true;
const fileUrl = await loadFromFile(jpegExifReader, new URL("file:///a.jpg"), { length: 128 });
const fileUrlIsGrouped: Equal<typeof fileUrl, typeof jpegExif> = true;
// A null length reads the whole file, as an undefined one does.
const urlNullLength = await loadFromUrl(jpegExifReader, "https://example.test/a.jpg", { length: null });
const urlNullLengthIsGrouped: Equal<typeof urlNullLength, typeof jpegExif> = true;
const fileNullLength = await loadFromFile(jpegExifReader, "a.jpg", { length: null });
const fileNullLengthIsGrouped: Equal<typeof fileNullLength, typeof jpegExif> = true;
const fileFlat = await loadFromFile(jpegExifReader, "a.jpg", { expanded: false });
const fileFlatIsTags: Equal<typeof fileFlat, CoreTags> = true;
const fileAuto = await loadFromFile(jpegExifReader, "a.jpg", { length: "auto", includeOffsets: true });
const fileAutoBuffer: Equal<typeof fileAuto.metadataRange.buffer, ArrayBuffer> = true;
const fileAutoFetched: Equal<typeof fileAuto.metadataRange.fetched, number> = true;
const fileAutoRequests: Equal<typeof fileAuto.metadataRange.requests, number> = true;
// The fetch option takes the global fetch and a wrapper narrower than it.
const narrowFetch = (url: string, init?: RequestInit): Promise<Response> => fetch(url, init);
loadFromUrl(reader, "https://example.test/a.jpg", { fetch: globalThis.fetch });
loadFromUrl(reader, "https://example.test/a.jpg", { fetch: narrowFetch, length: "auto", includeOffsets: true });
// It takes the fetch of another library, such as node-fetch, whose Response and RequestInit are its own.
declare function libraryFetch(
    url: string,
    init?: { method?: string; headers?: Record<string, string>; body?: Uint8Array | null; agent?: unknown },
): Promise<{ status: number; statusText: string; headers: { get(name: string): string | null }; body: unknown; arrayBuffer(): Promise<ArrayBuffer> }>;
loadFromUrl(reader, "https://example.test/a.jpg", { fetch: (requestUrl, init) => libraryFetch(requestUrl, { ...init, agent: {} }) });
// @ts-expect-error
loadFromUrl(reader, "https://example.test/a.jpg", { fetch: (requestUrl: string) => Promise.resolve(requestUrl) });
loadFromUrl(filteredReader, "https://example.test/a.jpg", { includeTags: { exif: true } });
// @ts-expect-error
loadFromUrl({}, "https://example.test/a.jpg");
// @ts-expect-error
loadFromFile({ load: 1 }, "a.jpg");
// @ts-expect-error
loadFromUrl(reader, "https://example.test/a.jpg", { length: "100" });
// @ts-expect-error
loadFromFile(reader, "a.jpg", { length: "100" });
// Options built before the call, with a valid option too, so neither an excess nor a weak-type check decides it.
const fileFetchOptions = { length: 128, fetch: globalThis.fetch };
// @ts-expect-error
loadFromFile(reader, "a.jpg", fileFetchOptions);
loadFromUrl(reader, "https://example.test/a.jpg", { maxBytes: 1024 });
loadFromUrl(reader, "https://example.test/a.jpg", { maxBytes: Infinity });
loadFromUrl(reader, "https://example.test/a.jpg", { maxBytes: 1024, length: "auto", includeOffsets: true });
loadFromUrl(reader, "https://example.test/a.jpg", { maxBytes: Infinity, length: "auto", includeOffsets: true });
const stringMaxBytes = { length: 128, maxBytes: "1024" };
// @ts-expect-error
loadFromUrl(reader, "https://example.test/a.jpg", stringMaxBytes);
const fileMaxBytes = { length: 128, maxBytes: 1024 };
// @ts-expect-error
loadFromFile(reader, "a.jpg", fileMaxBytes);
// @ts-expect-error
loadFromUrl(reader, "https://example.test/a.jpg", { length: "auto" });
// @ts-expect-error
loadFromUrl(reader, "https://example.test/a.jpg", { length: "auto", includeOffsets: true, expanded: false });
// @ts-expect-error
loadFromFile(reader, "a.jpg", { length: "auto", includeOffsets: false });
// @ts-expect-error
loadFromUrl(reader, "https://example.test/a.jpg", { madeUpOption: true });
// @ts-expect-error
loadFromUrl(jpegExifReader, "https://example.test/a.jpg", { includeTags: { exif: true } });

export {
    reader,
    filteredReader,
    iptcReader,
    mixedReader,
    formatValue,
    groupValue,
    descriptors,
    filterValue,
    descriptorReader,
    domParserReader,
    noDomParserReader,
    decompressReader,
    noDecompressReader,
    emptyDecompressReader,
    coreTagsIsTags,
    coreExpandedTagsKeywords,
    coreExpandedTagsHeadline,
    coreExpandedTagsExif,
    defaultEntryKeywords,
    coreExpandedTagsAsDefault,
    noArgumentIsExpandedTags,
    expandedIsExpandedTags,
    explicitFlatIsTags,
    noOptionsIsExpandedTags,
    undefinedExpandedIsExpandedTags,
    offsetsIsExpandedTags,
    booleanExpanded,
    booleanExpandedIsEither,
    prebuiltOptions,
    prebuilt,
    prebuiltIsEither,
    input,
    typedOptions,
    typed,
    typedIsEither,
    fromBlob,
    fromTypedArray,
    fromDataView,
    fromBuffer,
    withOptions,
    withGroupSwitch,
    unsupported,
    syncTags,
    withDomParser,
    withDecompress,
    narrowedDescriptor,
    exampleDecoderValue,
    decoderAsGroup,
    decoderNotesType,
    decoderNotesKeys,
    decoderAndCanonVersion,
    canonAndDecoderVersion,
    asyncDecoderLater,
    fieldsNotesType,
    boundedVersion,
    branchLittle,
    branchBig,
    asyncBoundedLater,
    interfaceNamed,
    canonAsDecoder,
    urlGroupedIsGrouped,
    urlNumericIsGrouped,
    urlOffsetsIsOffsets,
    urlFlatIsTags,
    urlEitherIsEither,
    urlAutoKeys,
    urlAutoBuffer,
    urlAutoFetched,
    urlAutoRequests,
    urlAutoEnd,
    urlAutoExpandedRequests,
    fileGroupedIsGrouped,
    fileUrlIsGrouped,
    fileFlatIsTags,
    fileAutoBuffer,
    fileAutoFetched,
    fileAutoRequests,
    narrowFetch
};
