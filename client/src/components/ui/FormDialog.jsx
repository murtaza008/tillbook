import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog, DialogContent } from './Dialog';

/**
 * Dialog for a form that asks before throwing away unsaved changes (Esc, outside click,
 * Cancel, X). The form reports with `setDirty(bool)` and calls `close()` when saved.
 *
 *   <FormDialog open onOpenChange title="…">
 *     {({ setDirty, close }) => <MyForm setDirty={setDirty} onDone={close} />}
 *   </FormDialog>
 *
 * The form is mounted only while open, so it starts fresh every time.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  size = 'md',
  discardTitle = 'Discard changes?',
  discardDescription = 'What you entered will be lost.',
  children,
}) {
  // Plain state: setting the same value again doesn't re-render.
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const close = () => {
    setDirty(false);
    onOpenChange(false);
  };
  const requestOpenChange = (next) => {
    if (!next && dirty) setConfirmDiscard(true);
    else if (next) onOpenChange(true);
    else close();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={requestOpenChange}>
        <DialogContent size={size} title={title} description={description}>
          {open && children({ setDirty, close })}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title={discardTitle}
        description={discardDescription}
        confirmLabel="Discard"
        onConfirm={() => {
          setConfirmDiscard(false);
          close();
        }}
      />
    </>
  );
}
