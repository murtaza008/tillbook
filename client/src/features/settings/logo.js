import { LOGO_MAX_LENGTH } from '@tillbook/shared/schemas';

const MAX_WIDTH = 480;
const MAX_HEIGHT = 192;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * Turn an uploaded image into a small PNG data URL that fits on an 80mm receipt and an A4
 * invoice. Resizing happens in the browser, so even a large photo becomes a few kilobytes.
 * Falls back to JPEG on white if the PNG is still too big. Rejects with a readable message.
 */
export async function prepareLogo(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('Choose a PNG, JPEG or WebP image.');
  }
  if (file.size > MAX_FILE_BYTES) throw new Error('The image is larger than 5 MB.');

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be read. Try another file.');
  }
  const scale = Math.min(1, MAX_WIDTH / bitmap.width, MAX_HEIGHT / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  let dataUrl = canvas.toDataURL('image/png');
  if (dataUrl.length > LOGO_MAX_LENGTH) {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  }
  if (dataUrl.length > LOGO_MAX_LENGTH) {
    throw new Error('The logo is still too large after resizing. Use a simpler image.');
  }
  return dataUrl;
}
