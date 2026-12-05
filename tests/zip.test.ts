import { describe, expect, it } from "vitest";
import { crc32, makeZip, uniqueNames } from "../src/lib/zip";

const bytes = (s: string) => new TextEncoder().encode(s);

describe("zip", () => {
  it("computes CRC-32 like zlib", () => {
    expect(crc32(bytes("hello"))).toBe(0x3610a686);
    expect(crc32(bytes("123456789"))).toBe(0xcbf43926);
  });

  it("lays out stored files with headers, central directory and end record", () => {
    const a = bytes("first file");
    const b = bytes("second");
    const zip = makeZip(
      [
        { name: "a.pdf", data: a },
        { name: "पत्रिका.pdf", data: b },
      ],
      new Date(2026, 11, 5, 10, 30, 0),
    );
    const v = new DataView(zip.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint32(14, true)).toBe(crc32(a));
    // The file's bytes follow its header and name.
    expect(new TextDecoder().decode(zip.slice(30 + 5, 30 + 5 + a.length))).toBe("first file");
    const end = zip.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(2);
    const centralStart = v.getUint32(end + 16, true);
    expect(v.getUint32(centralStart, true)).toBe(0x02014b50);
    // The second entry's local header is where the central directory says.
    const name2 = bytes("पत्रिका.pdf");
    const secondCentral = centralStart + 46 + 5;
    expect(v.getUint32(secondCentral, true)).toBe(0x02014b50);
    const secondLocal = v.getUint32(secondCentral + 42, true);
    expect(secondLocal).toBe(30 + 5 + a.length);
    expect(v.getUint16(secondLocal + 26, true)).toBe(name2.length);
    expect(v.getUint16(secondLocal + 6, true)).toBe(0x0800);
  });

  it("makes repeated names unique", () => {
    expect(uniqueNames(["A.pdf", "B.pdf", "a.pdf", "A.pdf"])).toEqual(["A.pdf", "B.pdf", "a (2).pdf", "A (3).pdf"]);
  });
});
