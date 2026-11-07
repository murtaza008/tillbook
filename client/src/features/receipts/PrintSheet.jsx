import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { PRINT_MESSAGES } from './actions';

const PX_TO_MM = 25.4 / 96;

/**
 * Paper size for print pages. `size: 80mm auto` isn't valid CSS (browsers drop the whole
 * rule), so the receipt is measured and the page is exactly 80mm × its height: a thermal
 * printer cuts right after the footer, a PDF printer makes one page.
 */
const pageCss = (heightMm) => `@page { size: 80mm ${heightMm ?? 297}mm; margin: 0; }`;

function whenImagesLoaded() {
  return Promise.all(
    [...document.images].map((img) =>
      img.complete
        ? null
        : new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
          }),
    ),
  );
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Frame for an 80mm print page. On screen: a Back link, a Print button and the receipt on
 * a sheet. With `autoprint` (inside the till's hidden frame) it prints itself once the
 * data, fonts and images are ready and tells the opener when it's done.
 */
export function PrintSheet({ ready, error, autoprint, backTo, errorTitle, children }) {
  const [heightMm, setHeightMm] = useState(null);
  const started = useRef(false);

  // Follow the receipt's height (fonts and the logo can change it after the first paint).
  const measure = (node) => {
    if (!node) return undefined;
    const observer = new ResizeObserver(() => {
      setHeightMm(Math.ceil(node.getBoundingClientRect().height * PX_TO_MM) + 1);
    });
    observer.observe(node);
    return () => observer.disconnect();
  };

  useEffect(() => {
    if (!autoprint || started.current) return;
    const opener = window.parent === window ? null : window.parent;
    const post = (type, message) => opener?.postMessage({ type, message }, window.location.origin);
    if (error) {
      started.current = true;
      post(PRINT_MESSAGES.FAILED, error.message);
      return;
    }
    if (!ready || !heightMm) return;
    started.current = true;
    (async () => {
      await document.fonts.ready;
      await whenImagesLoaded();
      // Let a last height change reach the page size before printing.
      await nextFrame();
      await nextFrame();
      post(PRINT_MESSAGES.READY);
      window.print();
      post(PRINT_MESSAGES.DONE);
    })();
  }, [autoprint, ready, error, heightMm]);

  return (
    <div className="flex min-h-dvh flex-col items-center gap-4 bg-subtle px-4 py-6 print:block print:min-h-0 print:bg-white print:p-0">
      <style>{pageCss(heightMm)}</style>
      <div className="flex w-[80mm] items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" size="sm" asChild>
          <Link to={backTo}>
            <ArrowLeft strokeWidth={1.75} />
            Back
          </Link>
        </Button>
        <Button variant="primary" size="sm" onClick={() => window.print()} disabled={!ready}>
          <Printer strokeWidth={1.75} />
          Print
        </Button>
      </div>

      {error ? (
        <Alert className="w-[80mm] print:hidden" title={errorTitle}>
          {error.message}
        </Alert>
      ) : ready ? (
        <div className="shadow-popover ring-1 ring-border print:shadow-none print:ring-0">
          <div ref={measure}>{children}</div>
        </div>
      ) : (
        <Skeleton className="h-[120mm] w-[80mm] rounded-none print:hidden" />
      )}
    </div>
  );
}
