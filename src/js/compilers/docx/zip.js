/**
 * A minimal ZIP writer: a .docx file is a ZIP of XML parts. Entries are kept in "Store" mode
 * (no compression), which Word accepts and which saves us a deflate implementation, since the
 * app has no runtime dependencies. No folder entries are written: Word has refused files that
 * have them.
 */

const LOCAL_HEADER = 30;
const CENTRAL_HEADER = 46;
const END_RECORD = 22;
const VERSION = 20; // ZIP 2.0, the oldest that readers expect for a plain archive
/** Bit 11: the file name is UTF-8 (without it, readers assume an old DOS code page). */
const UTF8_NAMES = 0x0800;
/** 1980-01-01, the first date ZIP can hold. A fixed date makes the same text give the same bytes. */
const DOS_DATE = 0x21;
const MAX_ENTRIES = 0xffff;
const MAX_BYTES = 0xffffffff;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/**
 * The CRC-32 that ZIP stores with every entry; readers reject the file when it does not match.
 * @param {Uint8Array} bytes
 * @returns {number} unsigned 32-bit checksum
 */
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Write little-endian 16 and 32-bit numbers one after another, as every ZIP record is laid out. */
function record(size, fields) {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const [width, value] of fields) {
    if (width === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += width;
  }
  return bytes;
}

/** The fields the local and central headers share, in the order both use. */
const commonFields = ({ crc, data, name }) => [
  [2, VERSION],
  [2, UTF8_NAMES],
  [2, 0], // method 0 = Store
  [2, 0], // time
  [2, DOS_DATE],
  [4, crc],
  [4, data.length], // compressed size: the same, because nothing is compressed
  [4, data.length],
  [2, name.length],
  [2, 0], // no extra field
];

function join(chunks) {
  const out = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/**
 * Pack files into one ZIP archive.
 * @param {{name: string, data: string|Uint8Array}[]} files names use "/" and are unique; strings are written as UTF-8
 * @returns {Uint8Array}
 */
export function zipStore(files) {
  if (files.length > MAX_ENTRIES) throw new RangeError('too many files for a ZIP archive');
  const encoder = new TextEncoder();
  const seen = new Set();
  const local = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    if (seen.has(file.name)) throw new Error(`duplicate ZIP entry: ${file.name}`);
    seen.add(file.name);
    const name = encoder.encode(file.name);
    const data = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
    const entry = { name, data, crc: crc32(data) };

    const header = record(LOCAL_HEADER, [[4, 0x04034b50], ...commonFields(entry)]);
    local.push(header, name, data);
    central.push(
      record(CENTRAL_HEADER, [
        [4, 0x02014b50],
        [2, VERSION], // made by
        ...commonFields(entry),
        [2, 0], // comment length
        [2, 0], // disk number
        [2, 0], // internal attributes
        [4, 0], // external attributes
        [4, offset], // where this entry's local header starts
      ]),
      name
    );
    offset += header.length + name.length + data.length;
    // ZIP64 would be needed beyond this; a document that large cannot be built in a tab anyway.
    if (offset > MAX_BYTES) throw new RangeError('file too large for a ZIP archive');
  }

  const directory = join(central);
  const end = record(END_RECORD, [
    [4, 0x06054b50],
    [2, 0], // this disk
    [2, 0], // disk with the directory
    [2, files.length],
    [2, files.length],
    [4, directory.length],
    [4, offset],
    [2, 0], // comment length
  ]);
  return join([...local, directory, end]);
}
