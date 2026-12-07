import sharp from 'sharp';
import { AppError } from '../../common/errors/app-error.js';

export const MAX_QUOTE_IMAGES = 3;
export const MAX_QUOTE_IMAGE_BYTES = 5 * 1024 * 1024;

export async function compressQuoteImage(input: Buffer): Promise<Buffer> {
  try {
    const image = sharp(input, {
      limitInputPixels: 25_000_000,
      failOn: 'warning',
    });
    const { format, pages } = await image.metadata();
    if (
      (format !== 'jpeg' && format !== 'png' && format !== 'webp') ||
      (pages ?? 1) > 1
    ) {
      throw new Error('Unsupported image format');
    }
    return await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw AppError.unprocessable('booking.invalidQuoteImage');
  }
}
