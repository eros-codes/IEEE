import { Injectable } from '@nestjs/common';
import sharp, { type OutputInfo } from 'sharp';
import { badRequest } from '../common/errors';
import { StorageService } from './storage.service';

export interface ImageVariant {
  key: string;
  url: string;
  width: number;
  height: number;
}

/**
 * All published images go through sharp: rotated by EXIF, re-encoded to WebP, metadata (GPS, camera) dropped.
 * Sizes: original ≤ 3200px, medium ≤ 1600px, thumb ≤ 640px (longest side).
 */
export const SIZES = { original: 3200, medium: 1600, thumb: 640 } as const;

@Injectable()
export class ImagesService {
  constructor(private storage: StorageService) {}

  async variant(input: Buffer, folder: string, max: number, quality = 82): Promise<ImageVariant> {
    let out: { data: Buffer; info: OutputInfo };
    try {
      out = await sharp(input, { limitInputPixels: 80_000_000 })
        .rotate()
        .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
        .webp({ quality })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw badRequest('bad_image', 'تصویر خراب است یا قابل خواندن نیست');
    }
    const key = this.storage.newKey(folder, 'webp');
    await this.storage.put(key, out.data, 'image/webp');
    return { key, url: this.storage.url(key), width: out.info.width, height: out.info.height };
  }

  /** Covers, logos, team photos: one WebP ≤ 1600px. */
  single(input: Buffer) {
    return this.variant(input, 'images', SIZES.medium);
  }

  /** Gallery: original + medium + thumb. */
  async gallery(input: Buffer) {
    const original = await this.variant(input, 'gallery/original', SIZES.original, 88);
    const medium = await this.variant(input, 'gallery/medium', SIZES.medium);
    const thumb = await this.variant(input, 'gallery/thumb', SIZES.thumb, 75);
    return { original, medium, thumb };
  }
}
