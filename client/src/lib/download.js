import { api } from './api';

/** Save a Blob under `filename` through a temporary link. */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Name the server gave the file (Content-Disposition), or the fallback. */
function filenameFrom(headers, fallback) {
  const match = /filename="([^"]+)"/.exec(headers.get('content-disposition') ?? '');
  return match?.[1] ?? fallback;
}

/** GET a file from the API (with the usual silent sign-in refresh) and save it. */
export async function downloadFile(path, query, fallbackName) {
  const { blob, headers } = await api.blob(path, { query });
  saveBlob(blob, filenameFrom(headers, fallbackName));
}
