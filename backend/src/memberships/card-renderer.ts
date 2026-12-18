import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import QRCode from 'qrcode';
import sharp, { type OverlayOptions } from 'sharp';

/**
 * The membership card, front and back, as print-ready PNGs: 1012×627 px, a CR80 card (85.6×54 mm) at 300 dpi.
 *
 * The artwork is the designer's SVG (assets/card), with the sample member taken out. The parts that differ per member
 * are drawn on top. The name, major, numbers and notice use sharp/Pango with Vazirmatn (correct Persian shaping, any
 * OS). The photo is cropped into its frame and the QR points at the card's check page. The tier only changes the
 * color: #026AA6 in the artwork becomes the tier's.
 */
const ASSETS = join(__dirname, '../../assets');
const FONTS = join(ASSETS, 'fonts');
/** the artwork's units (255×158) → pixels */
const W = 1012;
const H = 627;
const S = W / 255;
const px = (u: number) => Math.round(u * S);
const ARTWORK_COLOR = '#026AA6';

/** The card's color for each kind (gold, a graduate's emerald, silver, blue) and the badge on the back. */
export const CARD_KINDS = {
  gold: { color: '#F59E0B', badge: 'GOLD', prefix: 'GD' },
  graduate: { color: '#00674F', badge: 'Emerald', prefix: 'EM' },
  silver: { color: '#737283', badge: 'Silver', prefix: 'SV' },
  blue: { color: '#026AA6', badge: null, prefix: 'BU' },
} as const;
export type CardKind = keyof typeof CARD_KINDS;

export interface CardView {
  kind: CardKind;
  nameFa: string;
  majorFa: string | null;
  /** null: not a student here (shown as a dash) */
  studentId: string | null;
  serial: string;
  validUntil: Date;
  /** the site's domain, printed in the notice */
  domain: string;
  /** what the QR opens */
  url: string;
  /** the member's photo (any size; cropped to the frame) */
  photo: Buffer | null;
  /** a preview: «نمونه» across both sides */
  sample?: boolean;
}

let templates: { front: string; back: string } | null = null;
function artwork() {
  templates ??= { front: readFileSync(join(ASSETS, 'card/front.svg'), 'utf8'), back: readFileSync(join(ASSETS, 'card/back.svg'), 'utf8') };
  return templates;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Jalali date with Latin digits, like the designer's sample: 1405/06/31 */
export function jalali(d: Date) {
  const p = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Tehran' }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return `${v('year')}/${v('month')}/${v('day')}`;
}
const english = (d: Date) => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(d);

async function text(t: string, sizePx: number, o: { weight?: 'Regular' | 'Medium' | 'Bold'; color?: string; width?: number; rtl?: boolean }) {
  const weight = o.weight ?? 'Regular';
  const buf = await sharp({
    text: {
      text: `<span foreground="${o.color ?? '#1B1D21'}">${esc(t)}</span>`,
      font: `Vazirmatn ${weight === 'Regular' ? '' : weight} ${sizePx}`.replace(/\s+/g, ' '),
      fontfile: join(FONTS, `Vazirmatn-${weight}.ttf`),
      rgba: true,
      dpi: 72,
      width: o.width ?? W,
      align: o.rtl ? 'right' : 'left',
    },
  })
    .png()
    .toBuffer();
  const m = await sharp(buf).metadata();
  return { buf, w: m.width!, h: m.height! };
}

/** A line of text placed by its right (rtl) or left edge, centered on a horizontal line y (artwork units). */
async function place(layers: OverlayOptions[], t: string, at: { x: number; y: number; anchor: 'left' | 'right' }, size: number, o: Parameters<typeof text>[2] = {}) {
  const r = await text(t, px(size), { ...o, rtl: at.anchor === 'right' });
  const left = at.anchor === 'right' ? px(at.x) - r.w : px(at.x);
  layers.push({ input: r.buf, left: Math.max(0, left), top: Math.max(0, Math.round(px(at.y) - r.h / 2)) });
}

async function qr(url: string, size: number) {
  return QRCode.toBuffer(url, { margin: 0, width: px(size), errorCorrectionLevel: 'M', color: { dark: '#2D3748', light: '#00000000' } });
}

async function base(svg: string, color: string) {
  return sharp(Buffer.from(svg.replaceAll(ARTWORK_COLOR, color)), { density: (72 * W) / 255 })
    .resize(W, H, { fit: 'fill' })
    .png()
    .toBuffer();
}

function watermark() {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><text x="${W / 2}" y="${H / 2}" transform="rotate(-24 ${W / 2} ${H / 2})" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="150" font-weight="700" fill="#D32F2F" fill-opacity=".22">SAMPLE</text></svg>`,
  );
}

/** The photo cropped into the frame (85×115 units, rounded corners), its white background tinted like the artwork. */
async function photoLayer(photo: Buffer): Promise<OverlayOptions> {
  const w = px(85);
  const h = px(115);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${px(10)}" fill="#fff"/></svg>`);
  const img = await sharp(photo)
    .rotate()
    .resize(w, h, { fit: 'cover', position: sharp.strategy.attention })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  // darken: the photo's white background takes the frame's tint, as in the design
  return { input: img, left: px(10), top: px(10), blend: 'darken' };
}

export async function renderCardFront(v: CardView): Promise<Buffer> {
  const k = CARD_KINDS[v.kind];
  const layers: OverlayOptions[] = [];
  if (v.photo) layers.push(await photoLayer(v.photo));
  await place(layers, v.nameFa, { x: 190.6, y: 51.6, anchor: 'right' }, 8.2, { weight: 'Bold' });
  await place(layers, v.majorFa || '—', { x: 190.6, y: 65.7, anchor: 'right' }, 7.2);
  await place(layers, v.studentId || '—', { x: 190.6, y: 78.6, anchor: 'right' }, 7.6);
  await place(layers, jalali(v.validUntil), { x: 182.6, y: 92.6, anchor: 'right' }, 7.6);
  await place(layers, v.serial, { x: 31.4, y: 130.2, anchor: 'left' }, 7.6, { weight: 'Bold', color: k.color });
  await place(layers, `این کارت تنها با مهر رسمی معتبر بوده و صحت اطلاعات از ${v.domain} قابل استعلام است.`, { x: 210.6, y: 145.6, anchor: 'right' }, 5.4, {
    color: '#343434',
  });
  layers.push({ input: await qr(v.url, 26), left: px(193), top: px(106) });
  if (v.sample) layers.push({ input: watermark(), left: 0, top: 0 });
  return sharp(await base(artwork().front, k.color))
    .composite(layers)
    .png()
    .toBuffer();
}

export async function renderCardBack(v: CardView): Promise<Buffer> {
  const k = CARD_KINDS[v.kind];
  const layers: OverlayOptions[] = [];
  if (k.badge) {
    const label = await text(k.badge, px(5.4), { weight: 'Bold', color: '#FFFFFF' });
    const w = label.w + px(7);
    const pill = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${px(9.6)}"><rect width="${w}" height="${px(9.6)}" rx="${px(2.2)}" fill="${k.color}"/></svg>`,
    );
    layers.push({ input: pill, left: px(77), top: px(102) });
    layers.push({ input: label.buf, left: px(77) + Math.round((w - label.w) / 2), top: px(102) + Math.round((px(9.6) - label.h) / 2) });
  }
  await place(layers, v.studentId || '—', { x: 69.4, y: 120.4, anchor: 'left' }, 7.4);
  await place(layers, v.serial, { x: 69.4, y: 132.4, anchor: 'left' }, 7.4);
  await place(layers, english(v.validUntil), { x: 69.4, y: 144.8, anchor: 'left' }, 7.4);
  layers.push({ input: await qr(v.url, 38), left: px(205), top: px(108) });
  if (v.sample) layers.push({ input: watermark(), left: 0, top: 0 });
  return sharp(await base(artwork().back, k.color))
    .composite(layers)
    .png()
    .toBuffer();
}
