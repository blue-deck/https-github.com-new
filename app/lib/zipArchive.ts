// Packs files into one ZIP archive without compressing them: photos and PDFs
// are compressed already, and the browser needs no extra library for this.

const checksumTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function checksum(data: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of data) {
    value = checksumTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

/** Day and time the way ZIP stores them: local time, in steps of 2 seconds. */
function zipTime(date: Date) {
  const day =
    ((Math.max(date.getFullYear(), 1980) - 1980) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate();
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    (date.getSeconds() >> 1);
  return { day, time };
}

/** A record of little-endian numbers, given as [value, bytes] pairs. */
function record(...fields: Array<[value: number, bytes: 2 | 4]>) {
  const length = fields.reduce((sum, [, bytes]) => sum + bytes, 0);
  const view = new DataView(new ArrayBuffer(length));
  let offset = 0;
  for (const [value, bytes] of fields) {
    if (bytes === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
    offset += bytes;
  }
  return new Uint8Array(view.buffer);
}

const version = 20;
/** Said to come from Unix: older programs then leave the names as they are. */
const madeBy = (3 << 8) | version;
const readableFile = (0o100644 << 16) >>> 0;
const namesAreUtf8 = 0x0800;
const notCompressed = 0;

/**
 * Takes the files one by one. What was added is handed to the browser at
 * once, so a phone never has to hold all of them in its memory.
 */
export function startZip() {
  const files: Blob[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  return {
    /** The name is the path inside the archive, with / between folders. */
    add(fileName: string, data: Uint8Array<ArrayBuffer>, changedAt: Date) {
      const name = new TextEncoder().encode(fileName);
      const { day, time } = zipTime(changedAt);
      const description: Array<[number, 2 | 4]> = [
        [version, 2],
        [namesAreUtf8, 2],
        [notCompressed, 2],
        [time, 2],
        [day, 2],
        [checksum(data), 4],
        [data.length, 4],
        [data.length, 4],
        [name.length, 2],
        [0, 2],
      ];
      const header = record([0x04034b50, 4], ...description);
      files.push(new Blob([header, name, data]));
      directory.push(
        record(
          [0x02014b50, 4],
          [madeBy, 2],
          ...description,
          [0, 2],
          [0, 2],
          [0, 2],
          [readableFile, 4],
          [offset, 4],
        ),
        name,
      );
      offset += header.length + name.length + data.length;
    },

    finish() {
      const count = files.length;
      const directoryLength = directory.reduce(
        (sum, part) => sum + part.length,
        0,
      );
      const end = record(
        [0x06054b50, 4],
        [0, 2],
        [0, 2],
        [count, 2],
        [count, 2],
        [directoryLength, 4],
        [offset, 4],
        [0, 2],
      );
      return new Blob([...files, ...directory, end], {
        type: "application/zip",
      });
    },
  };
}
