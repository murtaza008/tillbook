import { api } from '@/lib/api';

export const PRINT_MESSAGES = Object.freeze({
  READY: 'tillbook:receipt-ready',
  DONE: 'tillbook:receipt-printed',
  FAILED: 'tillbook:receipt-failed',
});

const FRAME_ID = 'tillbook-print-frame';

/**
 * Print an 80mm print page without leaving the current one: the page loads in a hidden
 * frame, prints itself when its data and fonts are ready, and reports back.
 * Resolves when the print dialog closes; rejects with a readable error.
 */
function printPage(path) {
  document.getElementById(FRAME_ID)?.remove();

  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.id = FRAME_ID;
    frame.title = 'Receipt for printing';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    Object.assign(frame.style, {
      position: 'fixed',
      right: '0',
      bottom: '0',
      width: '0',
      height: '0',
      border: '0',
      visibility: 'hidden',
    });

    let timer = null;
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      // Leave the frame a moment so the browser has finished spooling the page.
      setTimeout(() => frame.remove(), 1000);
    };
    const onMessage = (event) => {
      if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
      const { type, message } = event.data ?? {};
      if (type === PRINT_MESSAGES.READY) clearTimeout(timer);
      if (type === PRINT_MESSAGES.DONE) {
        cleanup();
        resolve();
      }
      if (type === PRINT_MESSAGES.FAILED) {
        cleanup();
        reject(new Error(message || 'The receipt couldn’t be prepared. Try again.'));
      }
    };

    window.addEventListener('message', onMessage);
    timer = setTimeout(() => {
      cleanup();
      reject(new Error('The receipt took too long to load. Check the connection and try again.'));
    }, 20_000);

    frame.src = `${path}?autoprint=1`;
    document.body.append(frame);
  });
}

/** Print the sale receipt. */
export const printReceipt = (saleId) => printPage(`/print/receipt/${saleId}`);

/** Print the return receipt. */
export const printReturnReceipt = (returnId) => printPage(`/print/return/${returnId}`);

/** Save a Blob under `filename` through a temporary link. */
function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Download the A4 PDF invoice. The date on it is shown in this browser's time zone. */
export async function downloadInvoice(sale) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { blob } = await api.blob(`/sales/${sale.id}/invoice.pdf`, { query: { tz } });
  saveBlob(blob, `${sale.invoiceNo}.pdf`);
}
