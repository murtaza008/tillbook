import { useRef, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';
import { templateUrl } from './api';

const ACCEPT = '.xlsx,.xls,.csv';
const MAX_BYTES = 2 * 1024 * 1024;

/** Drop zone + file picker. Validates type and size before uploading. */
export function UploadStep({ onFile, pending, error }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState(null);

  const take = (file) => {
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setLocalError('Choose an Excel (.xlsx, .xls) or CSV file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError('The file is larger than 2 MB. Split it into smaller files.');
      return;
    }
    setLocalError(null);
    onFile(file);
  };

  const message = localError ?? error;

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          take(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          'flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-surface px-6 py-14 text-center',
          'transition-colors duration-150',
          dragging ? 'border-accent bg-accent-tint/40' : 'border-border-strong',
        )}
      >
        <span className="grid size-10 place-items-center rounded-md border border-border bg-bg text-fg-muted">
          {pending ? (
            <Spinner className="size-5" label="Reading file" />
          ) : (
            <FileSpreadsheet size={20} strokeWidth={1.75} aria-hidden="true" />
          )}
        </span>
        <div className="flex flex-col gap-1">
          <p className="font-medium">
            {pending ? 'Reading your file…' : 'Drop your spreadsheet here'}
          </p>
          <p className="text-fg-muted">Excel (.xlsx, .xls) or CSV, up to 2 MB and 2,000 rows.</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          aria-label="Choose a spreadsheet to import"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <Button variant="primary" disabled={pending} onClick={() => inputRef.current?.click()}>
          Choose file
        </Button>
      </div>

      {message && <Alert>{message}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3">
        <div className="flex flex-col">
          <span className="font-medium">Starting from scratch?</span>
          <span className="text-fg-muted">
            The template has the right columns and a sheet explaining each one.
          </span>
        </div>
        <Button asChild>
          <a href={templateUrl()} download>
            <Download strokeWidth={1.75} /> Download template
          </a>
        </Button>
      </div>
    </div>
  );
}
