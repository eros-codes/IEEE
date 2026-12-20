import { join } from 'node:path';
import QRCode from 'qrcode';
import sharp, { type OverlayOptions } from 'sharp';

/**
 * Certificate → A4 landscape PDF. Text is drawn by sharp/Pango (correct Persian shaping and RTL),
 * composed into one image, then wrapped in a one-page PDF. Fonts: Vazirmatn (OFL) in backend/assets/fonts.
 */
const FONTS = join(__dirname, '../../assets/fonts');
const W = 2480;
const H = 1754;
export const DEFAULT_COLORS = { paper: '#F6F5F1', brand: '#00629B', copper: '#A9582A', ink: '#1B1D21', muted: '#5B616B' };
export type CertColors = typeof DEFAULT_COLORS;

export interface CertificateView {
  code: string;
  certType: string;
  recipientNameFa: string | null;
  recipientNameEn: string | null;
  titleFa: string | null;
  titleEn: string | null;
  scorePercent: number | null;
  signerNameFa: string | null;
  signerNameEn: string | null;
  signerTitleFa: string | null;
  signerTitleEn: string | null;
  issuedAt: Date;
  verifyUrl: string;
  signature?: Buffer | null;
  /** custom template: a 2480×1754 (A4 landscape) image designed elsewhere; text is drawn on top of it */
  background?: Buffer | null;
  colors?: Partial<CertColors> | null;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
/** template colours over the defaults; anything that isn't #RRGGBB is ignored (they go into SVG/Pango markup) */
export function colorsOf(c: Pick<CertificateView, 'colors'>): CertColors {
  const out = { ...DEFAULT_COLORS };
  for (const k of Object.keys(out) as (keyof CertColors)[]) {
    const v = c.colors?.[k];
    if (typeof v === 'string' && HEX.test(v)) out[k] = v;
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const faDigits = (s: string) => s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

async function text(t: string, size: number, opts: { weight?: 'Regular' | 'Medium' | 'Bold'; color: string; width?: number }) {
  const weight = opts.weight ?? 'Regular';
  const img = sharp({
    text: {
      text: `<span foreground="${opts.color}">${esc(t)}</span>`,
      font: `Vazirmatn ${weight === 'Regular' ? '' : weight} ${size}`.replace(/\s+/g, ' '),
      fontfile: join(FONTS, `Vazirmatn-${weight}.ttf`),
      rgba: true,
      dpi: 72,
      width: opts.width ?? W - 500,
      align: 'centre',
      wrap: 'word',
    },
  });
  const buf = await img.png().toBuffer();
  const m = await sharp(buf).metadata();
  return { buf, w: m.width!, h: m.height! };
}

function frame(C: CertColors) {
  // border + a few soft copper traces in two corners, echoing the site's PCB background
  const trace = (x: number, y: number, sx: number, sy: number) =>
    `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" stroke="${C.copper}" stroke-opacity=".28" stroke-width="3" fill="none">
      <path d="M0 120 H140 L200 60 H380"/><path d="M0 170 H220 L270 120 H460"/><path d="M60 0 V90 L120 150 V260"/>
      <circle cx="380" cy="60" r="9"/><circle cx="460" cy="120" r="9"/><circle cx="120" cy="260" r="9"/></g>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="100%" height="100%" fill="${C.paper}"/>
    <rect x="70" y="70" width="${W - 140}" height="${H - 140}" fill="none" stroke="${C.brand}" stroke-width="8"/>
    <rect x="98" y="98" width="${W - 196}" height="${H - 196}" fill="none" stroke="${C.copper}" stroke-opacity=".55" stroke-width="2"/>
    ${trace(110, 110, 1, 1)}${trace(W - 110, H - 110, -1, -1)}
    <line x1="${W / 2 - 160}" y1="610" x2="${W / 2 + 160}" y2="610" stroke="${C.copper}" stroke-width="3"/>
  </svg>`);
}

export async function renderCertificatePng(c: CertificateView): Promise<Buffer> {
  // colours are per call (no module state): two renders running at once can't mix templates
  const C = colorsOf(c);
  type Opts = Partial<Parameters<typeof text>[2]>;
  const layers: OverlayOptions[] = [];
  const center = async (t: string | null | undefined, y: number, size: number, o: Opts = {}) => {
    if (!t) return 0;
    const r = await text(t, size, { color: C.ink, ...o });
    layers.push({ input: r.buf, left: Math.round((W - r.w) / 2), top: y });
    return r.h;
  };
  const completion = c.certType === 'completion';
  await center('IEEE Student Branch · University of Tabriz', 170, 38, { weight: 'Medium', color: C.brand });
  await center('انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز', 232, 44, { weight: 'Medium', color: C.brand });
  await center(completion ? 'گواهی پایان دوره' : 'گواهی حضور', 360, 104, { weight: 'Bold' });
  await center(completion ? 'Certificate of Completion' : 'Certificate of Attendance', 520, 46, { weight: 'Medium', color: C.copper });
  await center('این گواهی به', 660, 40, { color: C.muted });
  let y = 730;
  y += (await center(c.recipientNameFa, y, 92, { weight: 'Bold' })) + 10;
  y += (await center(c.recipientNameEn, y, 50, { weight: 'Medium', color: C.muted })) + 40;
  const title = c.titleFa ? `${completion ? 'به پاس گذراندن موفق' : 'به پاس شرکت در'} «${c.titleFa}» اعطا می‌شود.` : null;
  y += (await center(title, y, 48, { width: W - 700 })) + 14;
  y += (await center(c.titleEn ? `${completion ? 'for successfully completing' : 'for attending'} “${c.titleEn}”` : null, y, 38, { color: C.muted, width: W - 700 })) + 10;
  if (c.scorePercent !== null) {
    // one language per line: mixing them in one line lets the bidi algorithm reorder the parts
    y += (await center(`نمره: ${faDigits(String(c.scorePercent))} از ۱۰۰`, y + 10, 38, { weight: 'Medium', color: C.brand })) + 14;
    await center(`Score: ${c.scorePercent} / 100`, y, 32, { color: C.brand });
  }

  // bottom row: date (right), QR + code (center), signer (left)
  const dateFa = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(c.issuedAt);
  const dateEn = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(c.issuedAt);
  const col = async (lines: [string | null, number, Opts][], cx: number, top: number) => {
    let yy = top;
    for (const [t, size, o] of lines) {
      if (!t) continue;
      const r = await text(t, size, { color: C.ink, ...o, width: 700 });
      layers.push({ input: r.buf, left: Math.round(cx - r.w / 2), top: yy });
      yy += r.h + 6;
    }
  };
  await col(
    [
      ['تاریخ صدور', 32, { color: C.muted }],
      [dateFa, 40, { weight: 'Medium' }],
      [dateEn, 32, { color: C.muted }],
    ],
    W - 520,
    1380,
  );
  if (c.signature) {
    const sig = await sharp(c.signature).resize({ width: 420, height: 170, fit: 'inside' }).png().toBuffer();
    const m = await sharp(sig).metadata();
    layers.push({ input: sig, left: Math.round(520 - m.width! / 2), top: 1270 + (170 - m.height!) });
  }
  await col(
    [
      [c.signerNameFa, 40, { weight: 'Bold' }],
      [c.signerNameEn, 32, { color: C.muted }],
      [c.signerTitleFa, 32, {}],
      [c.signerTitleEn, 28, { color: C.muted }],
    ],
    520,
    1450,
  );
  const qr = await QRCode.toBuffer(c.verifyUrl, { margin: 1, width: 230, color: { dark: C.ink, light: C.paper } });
  layers.push({ input: qr, left: Math.round(W / 2 - 115), top: 1300 });
  await col(
    [
      [c.code, 34, { weight: 'Bold', color: C.brand }],
      ['استعلام با اسکن کد', 26, { color: C.muted }],
    ],
    W / 2,
    1540,
  );

  const base = c.background ? await sharp(c.background).resize(W, H, { fit: 'cover' }).flatten({ background: C.paper }).png().toBuffer() : frame(C);
  return sharp(base).composite(layers).png({ compressionLevel: 9 }).toBuffer();
}

/**
 * Minimal one-page PDF around a JPEG (DCTDecode) — no PDF library needed for a picture.
 * A4 landscape (842×595 pt), plus a clickable link over the QR code.
 */
export async function renderCertificatePdf(c: CertificateView): Promise<Buffer> {
  const jpg = await sharp(await renderCertificatePng(c))
    .flatten({ background: colorsOf(c).paper })
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    .toBuffer();
  const pw = 841.89;
  const ph = 595.28;
  const s = pw / W;
  const qr = [(W / 2 - 115) * s, ph - (1300 + 230) * s, (W / 2 + 115) * s, ph - 1300 * s].map((n) => n.toFixed(2)).join(' ');
  const pdfStr = (t: string) => `(${t.replace(/[\\()]/g, (m) => `\\${m}`)})`;
  const ascii = (t: string) => t.replace(/[^\x20-\x7e]/g, '?');
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  const objs: (string | Buffer)[][] = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R /Annots [6 0 R] >>`],
    [
      `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`,
      jpg,
      '\nendstream',
    ],
    [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
    [`<< /Type /Annot /Subtype /Link /Rect [${qr}] /Border [0 0 0] /A << /S /URI /URI ${pdfStr(ascii(c.verifyUrl))} >> >>`],
    [
      `<< /Title ${pdfStr(ascii(c.recipientNameEn ? `${c.code} - ${c.recipientNameEn}` : c.code))} /Author (IEEE Student Branch, University of Tabriz) /Subject ${pdfStr(ascii(c.verifyUrl))} >>`,
    ],
  ];
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  let size = parts[0].length;
  const offsets: number[] = [];
  objs.forEach((pieces, i) => {
    offsets.push(size);
    for (const p of [`${i + 1} 0 obj\n`, ...pieces, '\nendobj\n']) {
      const b = Buffer.isBuffer(p) ? p : Buffer.from(p, 'latin1');
      parts.push(b);
      size += b.length;
    }
  });
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${size}\n%%EOF\n`;
  parts.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(parts);
}
