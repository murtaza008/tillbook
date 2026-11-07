import { useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { InputGroup } from '@/components/ui/Input';
import { findInvoice } from './api';

function FindForm({ onClose }) {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const [searching, setSearching] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!value.trim()) {
      setError('Enter or scan the invoice number');
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const sale = await findInvoice(value);
      if (!sale) setError(`No invoice “${value.trim()}”. Check the number on the receipt.`);
      else if (sale.status === 'returned') {
        setError(`Everything on ${sale.invoiceNo} has already been returned.`);
      } else {
        onClose();
        navigate(`/sales/${sale.id}?return=1`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        <Field
          label="Invoice number"
          error={error}
          hint="As printed on the receipt, e.g. INV-000123 or just 123"
        >
          <InputGroup
            autoFocus
            leading={<ReceiptText />}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            autoComplete="off"
            spellCheck={false}
            inputClassName="font-mono uppercase"
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={searching}>
          Find invoice
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Start a return from the receipt in the customer's hand. */
export function FindInvoiceDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        title="New return"
        description="Find the invoice the items came from."
      >
        <FindForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
