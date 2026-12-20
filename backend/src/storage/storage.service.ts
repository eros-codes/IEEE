import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { AppConfig } from '../config/app-config';
import { randomToken } from '../common/utils/crypto';
import { badRequest } from '../common/errors';

export interface StoredFile {
  key: string; // e.g. avatars/2026/11/abc.jpg — what goes in the DB
  url: string; // public URL
}

export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Allowed upload kinds. `image` is resized right away (see ImagesService); `gallery` is stored raw under tmp/ and
 * resized by the image queue; pdf/audio/clip are stored as they are.
 */
export const UPLOAD_KINDS = {
  avatar: { folder: 'avatars', maxBytes: 2 * 1024 * 1024, mimes: ['image/jpeg', 'image/png', 'image/webp'] },
  image: { folder: 'images', maxBytes: 10 * 1024 * 1024, mimes: ['image/jpeg', 'image/png', 'image/webp'] },
  gallery: { folder: 'tmp/gallery', maxBytes: 25 * 1024 * 1024, mimes: ['image/jpeg', 'image/png', 'image/webp'] },
  pdf: { folder: 'pdf', maxBytes: 80 * 1024 * 1024, mimes: ['application/pdf'] },
  audio: { folder: 'audio', maxBytes: 300 * 1024 * 1024, mimes: ['audio/mpeg', 'audio/mp4'] },
  clip: { folder: 'clips', maxBytes: 300 * 1024 * 1024, mimes: ['video/mp4'] }, // public gallery videos, served as they are
  // uploads by ordinary users
  form: { folder: 'forms', maxBytes: 10 * 1024 * 1024, mimes: ['application/pdf', 'image/jpeg', 'image/png'] }, // file fields of registration forms
  submission: { folder: 'submissions', maxBytes: 20 * 1024 * 1024, mimes: ['application/pdf'] }, // posters / abstracts
  article: { folder: 'articles', maxBytes: 20 * 1024 * 1024, mimes: ['application/pdf', DOCX] }, // articles sent to the publication
  attachment: { folder: 'attachments', maxBytes: 100 * 1024 * 1024, mimes: ['application/pdf', 'application/zip'] }, // lesson slides / code
  video: { folder: 'videos', maxBytes: 4 * 1024 * 1024 * 1024, mimes: ['video/mp4'] }, // private storage only
} as const;
export type UploadKind = keyof typeof UPLOAD_KINDS;
/** Biggest allowed upload, for multer's limit. */
export const MAX_UPLOAD_BYTES = Math.max(
  ...Object.entries(UPLOAD_KINDS)
    .filter(([k]) => k !== 'video')
    .map(([, v]) => v.maxBytes),
);

/** multer limits for one upload route: file size, number of files and of the other form parts. */
export const uploadLimits = (maxBytes: number, files = 1) => ({ fileSize: maxBytes + 1, files, fields: 20, fieldSize: 64 * 1024, parts: files + 20, headerPairs: 200 });

export const randomKey = () => randomToken(12);

/** folder[/sub…]/yyyy/mm/<random>.<ext> — the shape of every key newKey() makes (no '..', no encoding). */
export const isStorageKey = (key: string) =>
  /^[a-z]+(\/[a-z0-9_-]+)*\/\d{4}\/\d{2}\/[A-Za-z0-9_-]{16}\.[a-z0-9]{2,4}$/.test(key) || /^certificates\/[A-Z]{2,10}_\d{1,10}-[a-z0-9]+\.pdf$/.test(key);

/** A URL of a file this service stored in `folder` (exact shape, so no path tricks in links shown to users). */
export function isOwnFileUrl(storage: { url(key: string): string }, url: string, folder: string) {
  const base = storage.url('');
  return url.startsWith(base) && isStorageKey(url.slice(base.length)) && url.slice(base.length).startsWith(`${folder}/`);
}

/** Uploads by ordinary users that may hold personal data (ID cards, CVs…): never public, see ProtectedFiles. */
export const PROTECTED_KINDS = ['form', 'submission', 'article'] as const;
export type ProtectedKind = (typeof PROTECTED_KINDS)[number];

export type UploadInput = { buffer?: Buffer; path?: string; size: number };

/** Size and real type (magic bytes) of an upload; returns the sniffed MIME type or throws 400. */
export async function checkUpload(kind: UploadKind, file: UploadInput | undefined): Promise<string> {
  const rule = UPLOAD_KINDS[kind];
  if (!file || (!file.buffer?.length && !file.path) || !file.size) throw badRequest('file_required', 'فایلی ارسال نشده است');
  if (file.size > rule.maxBytes) throw badRequest('file_too_large', `حجم فایل حداکثر ${Math.round(rule.maxBytes / 1024 / 1024)} مگابایت است`);
  const head = file.buffer ?? (await readHead(file.path!));
  let mime = sniffMime(head);
  // a .docx is a zip: look inside (the whole file; Word documents with macros are refused)
  if (mime === 'application/zip' && (rule.mimes as readonly string[]).includes(DOCX)) {
    const office = officeType(file.buffer ?? (await readFile(file.path!)));
    if (office === 'macro') throw badRequest('file_macro', 'فایل Word دارای ماکرو پذیرفته نمی‌شود؛ آن را با پسوند ‎.docx‎ ذخیره کنید');
    mime = office;
  }
  if (!mime || !(rule.mimes as readonly string[]).includes(mime)) throw badRequest('file_type', 'نوع فایل مجاز نیست');
  return mime;
}

export const EXT: Record<string, string> = {
  'application/zip': 'zip',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  [DOCX]: 'docx',
  'video/mp4': 'mp4',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
};

/**
 * What a zip really is, by the names of the parts inside it (zip keeps names uncompressed, in each local header and
 * in the central directory): a Word document (.docx), one with macros or ActiveX (.docm, or renamed), or neither.
 */
export function officeType(b: Buffer): typeof DOCX | 'macro' | null {
  const has = (name: string) => b.includes(Buffer.from(name, 'latin1'));
  if (!has('[Content_Types].xml') || !has('word/document.xml')) return null;
  if (has('vbaProject.bin') || has('vbaData.xml') || has('word/activeX/')) return 'macro';
  return DOCX;
}

/** Real type from magic bytes — the client's Content-Type is not trusted. */
export function sniffMime(b: Buffer): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (b.length >= 5 && b.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  if (b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp') return ['M4A ', 'M4B '].includes(b.toString('ascii', 8, 12)) ? 'audio/mp4' : 'video/mp4';
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'application/zip';
  if (b.length >= 3 && b.toString('ascii', 0, 3) === 'ID3') return 'audio/mpeg';
  if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'audio/mpeg'; // MPEG frame sync
  return null;
}

@Injectable()
export class StorageService {
  private readonly s3?: S3Client;
  constructor(private cfg: AppConfig) {
    if (cfg.get('STORAGE_DRIVER') === 's3') {
      this.s3 = new S3Client({
        endpoint: cfg.get('S3_ENDPOINT'),
        region: cfg.get('S3_REGION'),
        forcePathStyle: cfg.get('S3_FORCE_PATH_STYLE'),
        credentials: { accessKeyId: cfg.get('S3_ACCESS_KEY')!, secretAccessKey: cfg.get('S3_SECRET_KEY')! },
      });
    }
  }

  url(key: string) {
    return `${this.cfg.get('PUBLIC_FILES_URL').replace(/\/$/, '')}/${key}`;
  }

  newKey(folder: string, ext: string) {
    const d = new Date();
    return `${folder}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${randomToken(12)}.${ext}`;
  }

  /**
   * Validates size and real file type, then stores under <folder>/<yyyy>/<mm>/<random>.<ext>.
   * Accepts multer memory files (buffer) and disk files (path); disk files are streamed and removed afterwards.
   */
  async upload(kind: UploadKind, file: UploadInput | undefined): Promise<StoredFile & { mime: string; size: number }> {
    if (PROTECTED_KINDS.includes(kind as ProtectedKind)) throw new Error(`${kind} uploads are private: use ProtectedFiles`);
    const rule = UPLOAD_KINDS[kind];
    try {
      const mime = await checkUpload(kind, file);
      if (!file) throw badRequest('file_required', 'فایلی ارسال نشده است');
      const key = this.newKey(rule.folder, EXT[mime]);
      if (file.buffer) await this.put(key, file.buffer, mime);
      else await this.putFile(key, file.path!, mime);
      return { key, url: this.url(key), mime, size: file.size };
    } finally {
      if (file?.path) await unlink(file.path).catch(() => undefined);
    }
  }

  /** Streams a file from disk (big PDFs / audio) without loading it into memory. */
  async putFile(key: string, path: string, contentType: string) {
    if (this.s3) {
      const { size } = await stat(path);
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.cfg.get('S3_BUCKET'),
          Key: key,
          Body: createReadStream(path),
          ContentLength: size,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      return;
    }
    const dest = this.localPath(key);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, createReadStream(path));
  }

  async get(key: string): Promise<Buffer> {
    if (this.s3) {
      const r = await this.s3.send(new GetObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: key }));
      return Buffer.from(await r.Body!.transformToByteArray());
    }
    return readFile(this.localPath(key));
  }

  async put(key: string, body: Buffer, contentType: string) {
    if (this.s3) {
      await this.s3.send(
        new PutObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }),
      );
      return;
    }
    const path = this.localPath(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }

  async remove(key: string) {
    if (this.s3) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: key }));
      return;
    }
    await unlink(this.localPath(key)).catch(() => undefined);
  }

  /** Removes every file under a folder (a lesson's HLS segments: hls/<asset>). */
  async removeFolder(folder: string) {
    if (!/^[a-z]+\/[A-Za-z0-9]{8,}$/.test(folder)) throw new Error(`refusing to remove folder ${folder}`);
    if (this.s3) {
      for await (const f of this.list(folder)) await this.remove(f.key);
      return;
    }
    await rm(this.localPath(folder), { recursive: true, force: true });
  }

  /** Every stored file under a folder (e.g. 'images'), with its last-modified time; used by the orphan sweep. */
  async *list(folder: string): AsyncGenerator<{ key: string; modified: Date }> {
    if (this.s3) {
      let token: string | undefined;
      do {
        const r = await this.s3.send(new ListObjectsV2Command({ Bucket: this.cfg.get('S3_BUCKET'), Prefix: `${folder}/`, ContinuationToken: token }));
        for (const o of r.Contents ?? []) if (o.Key && o.LastModified) yield { key: o.Key, modified: o.LastModified };
        token = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (token);
      return;
    }
    const root = resolve(this.cfg.get('LOCAL_STORAGE_DIR'));
    const walk = async function* (dir: string): AsyncGenerator<{ key: string; modified: Date }> {
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        const p = join(dir, e.name);
        if (e.isDirectory()) yield* walk(p);
        else if (e.isFile())
          yield {
            key: p
              .slice(root.length + 1)
              .split('\\')
              .join('/'),
            modified: (await stat(p)).mtime,
          };
      }
    };
    yield* walk(this.localPath(folder));
  }

  /** Turns a stored public URL back into its key (for deleting old files). */
  keyFromUrl(url: string | null | undefined): string | null {
    const base = this.cfg.get('PUBLIC_FILES_URL').replace(/\/$/, '') + '/';
    if (!url || !url.startsWith(base)) return null;
    const key = url.slice(base.length);
    // only keys this service creates (folder/…/yyyy/mm/random.ext): a URL like files/attachments/../images/x
    // stored by someone must not let a later "delete" remove another file
    return isStorageKey(key) ? key : null;
  }

  private localPath(key: string) {
    const root = resolve(this.cfg.get('LOCAL_STORAGE_DIR'));
    const p = resolve(join(root, normalize(key)));
    if (!p.startsWith(root + '/') && !p.startsWith(root + '\\')) throw badRequest('bad_key', 'bad key');
    return p;
  }
}

async function readHead(path: string, n = 64): Promise<Buffer> {
  const fh = await open(path, 'r');
  try {
    const buf = Buffer.alloc(n);
    const { bytesRead } = await fh.read(buf, 0, n, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

/**
 * Files that must never be public (course videos). Local: PRIVATE_STORAGE_DIR, streamed by MediaController with a
 * signed link. S3: the same bucket under private/ — keep that prefix out of the bucket's public-read policy.
 */
@Injectable()
export class PrivateStorage {
  private readonly s3?: S3Client;
  constructor(private cfg: AppConfig) {
    if (cfg.get('STORAGE_DRIVER') === 's3') {
      this.s3 = new S3Client({
        endpoint: cfg.get('S3_ENDPOINT'),
        region: cfg.get('S3_REGION'),
        forcePathStyle: cfg.get('S3_FORCE_PATH_STYLE'),
        credentials: { accessKeyId: cfg.get('S3_ACCESS_KEY')!, secretAccessKey: cfg.get('S3_SECRET_KEY')! },
      });
    }
  }
  get isS3() {
    return !!this.s3;
  }

  async putFile(key: string, path: string, contentType: string) {
    if (this.s3) {
      const { size } = await stat(path);
      await this.s3.send(
        new PutObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: `private/${key}`, Body: createReadStream(path), ContentLength: size, ContentType: contentType }),
      );
      return;
    }
    const dest = this.localPath(key);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, createReadStream(path));
  }

  async put(key: string, body: Buffer, contentType: string) {
    if (this.s3) {
      await this.s3.send(new PutObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: `private/${key}`, Body: body, ContentType: contentType }));
      return;
    }
    const dest = this.localPath(key);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, body);
  }

  /** Whole file (small private uploads only, ≤20MB). null = not there. */
  async read(key: string): Promise<Buffer | null> {
    try {
      if (this.s3) {
        const r = await this.s3.send(new GetObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: `private/${key}` }));
        return Buffer.from(await r.Body!.transformToByteArray());
      }
      return await readFile(this.localPath(key));
    } catch {
      return null;
    }
  }

  async remove(key: string) {
    if (this.s3) await this.s3.send(new DeleteObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: `private/${key}` }));
    else await unlink(this.localPath(key)).catch(() => undefined);
  }

  /**
   * The file on this machine's disk for `fn` (ffmpeg): the stored file itself (local), or a temporary download
   * removed afterwards (S3).
   */
  async withLocalFile<T>(key: string, fn: (path: string) => Promise<T>): Promise<T> {
    if (!this.s3) return fn(this.localPath(key));
    const tmp = join(tmpdir(), `src-${randomToken(9)}${extname(key)}`);
    try {
      const r = await this.s3.send(new GetObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: `private/${key}` }));
      await pipeline(r.Body as NodeJS.ReadableStream, createWriteStream(tmp));
      return await fn(tmp);
    } finally {
      await unlink(tmp).catch(() => undefined);
    }
  }

  /** S3 only: a time-limited direct link; with `disposition`, the browser saves it under that name. */
  async presign(key: string, seconds: number, disposition?: string) {
    const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
    return getSignedUrl(
      this.s3!,
      new GetObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: `private/${key}`, ...(disposition ? { ResponseContentDisposition: disposition } : {}) }),
      { expiresIn: seconds },
    );
  }

  /** Size of a stored file, or null when it isn't there. */
  async size(key: string): Promise<number | null> {
    try {
      if (this.s3) return (await this.s3.send(new HeadObjectCommand({ Bucket: this.cfg.get('S3_BUCKET'), Key: `private/${key}` }))).ContentLength ?? null;
      return (await stat(this.localPath(key))).size;
    } catch {
      return null;
    }
  }

  localPath(key: string) {
    const root = resolve(this.cfg.get('PRIVATE_STORAGE_DIR'));
    const p = resolve(join(root, normalize(key)));
    if (!p.startsWith(root + '/') && !p.startsWith(root + '\\')) throw badRequest('bad_key', 'bad key');
    return p;
  }
}
