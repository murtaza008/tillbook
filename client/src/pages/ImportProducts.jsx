import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Link, useBlocker } from 'react-router';
import { Page } from '@/components/layout/Page';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { toast } from '@/components/ui/Toast';
import { useCommitImport, useParseFile, usePreviewImport } from '@/features/import/api';
import { DoneStep } from '@/features/import/DoneStep';
import { MapStep } from '@/features/import/MapStep';
import { PreviewStep } from '@/features/import/PreviewStep';
import { UploadStep } from '@/features/import/UploadStep';
import { cn } from '@/lib/cn';

const STEPS = [
  { key: 'upload', label: 'Upload file' },
  { key: 'map', label: 'Match columns' },
  { key: 'preview', label: 'Review' },
  { key: 'done', label: 'Done' },
];

function Stepper({ current }) {
  const index = STEPS.findIndex((s) => s.key === current);
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" aria-label="Import steps">
      {STEPS.map((step, i) => {
        const done = i < index;
        const active = i === index;
        return (
          <li
            key={step.key}
            className="flex items-center gap-2"
            aria-current={active ? 'step' : undefined}
          >
            <span
              className={cn(
                'grid size-5 place-items-center rounded-full border text-xs font-medium tabular-nums',
                done && 'border-accent bg-accent text-on-accent',
                active && 'border-accent text-accent',
                !done && !active && 'border-border-strong text-fg-muted',
              )}
            >
              {done ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn(active ? 'font-medium text-fg' : 'text-fg-muted')}>
              {step.label}
            </span>
            {i < STEPS.length - 1 && (
              <span className="mx-1 h-px w-6 bg-border-strong" aria-hidden="true" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Request body for preview/commit. Kept outside the component: the React Compiler would
 * otherwise read `parsed.fileName` during render as a memo dependency, while parsed is null.
 */
function requestBody(parsed, settings) {
  return {
    fileName: parsed.fileName,
    rows: parsed.rows,
    mapping: settings.mapping,
    mode: settings.mode,
    quantityMode: settings.quantityMode,
  };
}

export default function ImportProductsPage() {
  const [step, setStep] = useState('upload');
  const [parsed, setParsed] = useState(null);
  const [settings, setSettings] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);

  const parseFile = useParseFile();
  const previewImport = usePreviewImport();
  const commitImport = useCommitImport();

  // Leaving mid-way loses the uploaded file and choices: ask first.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (step === 'map' || step === 'preview') && currentLocation.pathname !== nextLocation.pathname,
  );

  const reset = () => {
    setStep('upload');
    setParsed(null);
    setSettings(null);
    setPreview(null);
    setResult(null);
    parseFile.reset();
    previewImport.reset();
    commitImport.reset();
  };

  return (
    <Page className="max-w-[1200px]">
      <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-fg-muted">
        <Link to="/products">
          <ArrowLeft strokeWidth={1.75} /> Products
        </Link>
      </Button>
      <PageHeader
        title="Import products"
        description="Bring your catalogue and stock over from Excel. Nothing is saved until you confirm."
      >
        <Stepper current={step} />
      </PageHeader>

      {step === 'upload' && (
        <UploadStep
          pending={parseFile.isPending}
          error={parseFile.error?.message}
          onFile={(file) =>
            parseFile.mutate(file, {
              onSuccess: (data) => {
                setParsed(data);
                setSettings({
                  mapping: data.suggestedMapping,
                  mode: 'create',
                  quantityMode: 'set',
                });
                setStep('map');
              },
            })
          }
        />
      )}

      {step === 'map' && parsed && (
        <MapStep
          parsed={parsed}
          settings={settings}
          onChange={setSettings}
          onBack={reset}
          pending={previewImport.isPending}
          error={previewImport.error?.message}
          onContinue={() =>
            previewImport.mutate(requestBody(parsed, settings), {
              onSuccess: (data) => {
                setPreview(data);
                setStep('preview');
              },
            })
          }
        />
      )}

      {step === 'preview' && preview && (
        <PreviewStep
          preview={preview}
          quantityMode={settings.quantityMode}
          onBack={() => setStep('map')}
          pending={commitImport.isPending}
          error={commitImport.error?.message}
          onImport={() =>
            commitImport.mutate(requestBody(parsed, settings), {
              onSuccess: (data) => {
                setResult(data);
                setStep('done');
                toast.success(`Imported ${data.created + data.updated} products`, {
                  description: data.number ?? undefined,
                });
              },
            })
          }
        />
      )}

      {step === 'done' && result && <DoneStep result={result} onAgain={reset} />}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => !open && blocker.reset?.()}
        title="Leave this import?"
        description="The file you uploaded and your column choices will be lost. Nothing has been imported yet."
        confirmLabel="Leave"
        onConfirm={() => blocker.proceed?.()}
      />
    </Page>
  );
}
