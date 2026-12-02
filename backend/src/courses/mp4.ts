import { open } from 'node:fs/promises';

/** Duration of an MP4 from its moov/mvhd box, reading only box headers (works on multi-GB files). */
export async function mp4DurationSeconds(path: string): Promise<number | null> {
  const fh = await open(path, 'r');
  try {
    const { size } = await fh.stat();
    const head = Buffer.alloc(16);
    const find = async (start: number, end: number, type: string): Promise<{ at: number; size: number; hdr: number } | null> => {
      let pos = start;
      while (pos + 8 <= end) {
        await fh.read(head, 0, 16, pos);
        let len = head.readUInt32BE(0);
        let hdr = 8;
        if (len === 1) {
          len = Number(head.readBigUInt64BE(8));
          hdr = 16;
        } else if (len === 0) len = end - pos;
        if (len < hdr) return null;
        if (head.toString('ascii', 4, 8) === type) return { at: pos, size: len, hdr };
        pos += len;
      }
      return null;
    };
    const moov = await find(0, size, 'moov');
    if (!moov) return null;
    const mvhd = await find(moov.at + moov.hdr, moov.at + moov.size, 'mvhd');
    if (!mvhd) return null;
    const b = Buffer.alloc(32);
    await fh.read(b, 0, 32, mvhd.at + mvhd.hdr);
    const v1 = b[0] === 1;
    const timescale = v1 ? b.readUInt32BE(20) : b.readUInt32BE(12);
    const duration = v1 ? Number(b.readBigUInt64BE(24)) : b.readUInt32BE(16);
    return timescale ? Math.round(duration / timescale) : null;
  } catch {
    return null;
  } finally {
    await fh.close();
  }
}
