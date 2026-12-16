import { Injectable } from '@nestjs/common';
import { readFile, unlink } from 'node:fs/promises';
import { AppConfig } from '../config/app-config';
import { randomToken } from '../common/utils/crypto';
import { checkUpload, EXT, PrivateStorage, ProtectedKind, StorageService, UPLOAD_KINDS, UploadInput } from './storage.service';

const FOLDERS: Record<string, ProtectedKind> = { forms: 'form', submissions: 'submission', articles: 'article' };
const NAME = /^[A-Za-z0-9_-]{16}\.(pdf|jpg|png|docx)$/;

export interface ProtectedRef {
  kind: ProtectedKind;
  /** new files: the uploader, part of the path. Legacy files (stored publicly before v15) have none. */
  ownerId: bigint | null;
  key: string;
  legacy: boolean;
}

/**
 * Files ordinary users upload to registration forms, calls for papers and the publication (student cards, CVs,
 * abstracts, articles).
 * They hold personal data, so they are never public: stored in private storage under uploads/<folder>/<userId>/…,
 * and served only through GET /api/files/… to the uploader and to people who manage the event that uses them.
 * The URL carries the uploader's id, so nobody can attach someone else's file to their own registration.
 */
@Injectable()
export class ProtectedFiles {
  constructor(
    private priv: PrivateStorage,
    private storage: StorageService,
    private cfg: AppConfig,
  ) {}

  /** Absolute, on the site's own origin: that's where the login cookies are. */
  base() {
    return `${this.cfg.get('APP_URL').replace(/\/$/, '')}/api/files/`;
  }

  async upload(kind: ProtectedKind, file: UploadInput | undefined, userId: bigint) {
    try {
      const mime = await checkUpload(kind, file);
      const d = new Date();
      const key = `${UPLOAD_KINDS[kind].folder}/${userId}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${randomToken(12)}.${EXT[mime]}`;
      const body = file!.buffer ?? (await readFile(file!.path!));
      await this.priv.put(`uploads/${key}`, body, mime);
      return { url: this.base() + key, mime, size: file!.size };
    } finally {
      if (file?.path) await unlink(file.path).catch(() => undefined);
    }
  }

  /** The parts of a URL this service issued (or of a legacy public URL of the same folders); null = not ours. */
  parse(url: string | null | undefined): ProtectedRef | null {
    if (!url) return null;
    for (const [prefix, legacy] of [
      [this.base(), false],
      [this.storage.url(''), true],
    ] as const) {
      if (!url.startsWith(prefix)) continue;
      const parts = url.slice(prefix.length).split('/');
      const kind = FOLDERS[parts[0]];
      if (!kind) return null;
      if (!legacy && parts.length === 5 && /^\d{1,19}$/.test(parts[1]) && /^\d{4}$/.test(parts[2]) && /^\d{2}$/.test(parts[3]) && NAME.test(parts[4])) {
        return { kind, ownerId: BigInt(parts[1]), key: parts.join('/'), legacy: false };
      }
      if (parts.length === 4 && /^\d{4}$/.test(parts[1]) && /^\d{2}$/.test(parts[2]) && NAME.test(parts[3])) return { kind, ownerId: null, key: parts.join('/'), legacy: true };
      return null;
    }
    return null;
  }

  /** A form answer / submission may only point at a file the same user uploaded for that purpose. */
  ownedBy(url: unknown, userId: bigint, kind: ProtectedKind) {
    const r = typeof url === 'string' ? this.parse(url) : null;
    return !!r && !r.legacy && r.kind === kind && r.ownerId === userId;
  }

  /** Where a pre-v15 file of these folders was published (its URL in old rows). */
  legacyUrl(key: string) {
    return this.storage.url(key);
  }

  /** The URL a ref is stored under in the database (legacy rows keep their old public URL). */
  urlOf(r: ProtectedRef) {
    return r.legacy ? this.storage.url(r.key) : this.base() + r.key;
  }

  async read(r: ProtectedRef): Promise<Buffer | null> {
    if (!r.legacy) return this.priv.read(`uploads/${r.key}`);
    return this.storage.get(r.key).catch(() => null);
  }
}
