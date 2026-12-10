/**
 * Reads the code points a font maps to a glyph (its `cmap` table), for TrueType/OpenType and WOFF2
 * files. Used by scripts/subset-icons.mjs and src/ui/__tests__/symbolMap.test.ts; no dependencies
 * beyond Node's zlib (WOFF2 is a Brotli stream).
 */
const { brotliDecompressSync } = require('zlib');

/** WOFF2 known-table indices that matter here (https://www.w3.org/TR/WOFF2/#table_dir_format). */
const WOFF2_CMAP = 0;
const WOFF2_GLYF = 10;
const WOFF2_LOCA = 11;
const WOFF2_ARBITRARY_TAG = 63;

const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const tagAt = (data, offset) => String.fromCharCode(...[0, 1, 2, 3].map((i) => data.getUint8(offset + i)));

/** `cmap` table bytes of an sfnt (TTF/OTF) file. */
function sfntCmap(bytes) {
  const data = view(bytes);
  const numTables = data.getUint16(4);
  for (let i = 0; i < numTables; i++) {
    const record = 12 + 16 * i;
    if (tagAt(data, record) === 'cmap') {
      return bytes.subarray(data.getUint32(record + 8), data.getUint32(record + 8) + data.getUint32(record + 12));
    }
  }
  throw new Error('Font has no cmap table');
}

/** `cmap` table bytes of a WOFF2 file: walk the table directory, then slice the decompressed stream. */
function woff2Cmap(bytes) {
  const data = view(bytes);
  if (tagAt(data, 4) === 'ttcf') throw new Error('WOFF2 font collections are not supported');
  const numTables = data.getUint16(12);
  const compressedLength = data.getUint32(20);
  let pos = 48;
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = data.getUint8(pos++);
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error('Bad UIntBase128 in WOFF2 table directory');
  };
  const tables = [];
  for (let i = 0; i < numTables; i++) {
    const flags = data.getUint8(pos++);
    const index = flags & 0x3f;
    const transform = flags >> 6;
    let tag = index;
    if (index === WOFF2_ARBITRARY_TAG) {
      tag = tagAt(data, pos);
      pos += 4;
    }
    const origLength = base128();
    // glyf/loca are transformed unless version 3; every other table only when version != 0.
    const glyfOrLoca = index === WOFF2_GLYF || index === WOFF2_LOCA;
    const transformed = glyfOrLoca ? transform !== 3 : transform !== 0;
    const length = transformed ? base128() : origLength;
    tables.push({ cmap: tag === WOFF2_CMAP || tag === 'cmap', length });
  }
  // All tables sit back to back, unpadded, in one Brotli stream right after the directory.
  const stream = brotliDecompressSync(bytes.subarray(pos, pos + compressedLength));
  let offset = 0;
  for (const table of tables) {
    if (table.cmap) return stream.subarray(offset, offset + table.length);
    offset += table.length;
  }
  throw new Error('Font has no cmap table');
}

/** Code points with a non-zero glyph in every format 4 / format 12 subtable of a `cmap` table. */
function cmapCodePoints(cmap) {
  const data = view(cmap);
  const codePoints = new Set();
  const numSubtables = data.getUint16(2);
  for (let i = 0; i < numSubtables; i++) {
    const sub = data.getUint32(4 + 8 * i + 4);
    const format = data.getUint16(sub);
    if (format === 4) {
      const segCount = data.getUint16(sub + 6) / 2;
      const ends = sub + 14;
      const starts = ends + 2 * segCount + 2;
      const deltas = starts + 2 * segCount;
      const rangeOffsets = deltas + 2 * segCount;
      for (let s = 0; s < segCount; s++) {
        const start = data.getUint16(starts + 2 * s);
        const end = data.getUint16(ends + 2 * s);
        const delta = data.getUint16(deltas + 2 * s);
        const rangeOffset = data.getUint16(rangeOffsets + 2 * s);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph;
          if (rangeOffset === 0) glyph = (c + delta) & 0xffff;
          else {
            glyph = data.getUint16(rangeOffsets + 2 * s + rangeOffset + 2 * (c - start));
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) codePoints.add(c);
        }
      }
    } else if (format === 12) {
      const groups = data.getUint32(sub + 12);
      for (let g = 0; g < groups; g++) {
        const group = sub + 16 + 12 * g;
        const start = data.getUint32(group);
        const end = data.getUint32(group + 4);
        const startGlyph = data.getUint32(group + 8);
        for (let c = start; c <= end; c++) if (startGlyph + (c - start) !== 0) codePoints.add(c);
      }
    }
  }
  return codePoints;
}

/**
 * Code points mapped to a glyph in a TTF/OTF/WOFF2 font file.
 * @param {Uint8Array} bytes
 * @returns {Set<number>}
 */
function readCodePoints(bytes) {
  const signature = tagAt(view(bytes), 0);
  if (signature === 'wOF2') return cmapCodePoints(woff2Cmap(bytes));
  if (signature === '\0\x01\0\0' || signature === 'true' || signature === 'OTTO') {
    return cmapCodePoints(sfntCmap(bytes));
  }
  throw new Error(`Unsupported font format (signature ${JSON.stringify(signature)})`);
}

module.exports = { readCodePoints };
