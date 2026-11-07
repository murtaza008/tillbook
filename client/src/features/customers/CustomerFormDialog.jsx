import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { customerSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { DialogBody, DialogClose, DialogFooter } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { FormDialog } from '@/components/ui/FormDialog';
import { Input, Textarea } from '@/components/ui/Input';
import { toast } from '@/components/ui/Toast';
import { applyServerErrors } from '@/lib/forms';
import { useSaveCustomer } from './api';

function CustomerForm({ customer, setDirty, onDone }) {
  const editing = Boolean(customer);
  const save = useSaveCustomer();
  const form = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: customer?.name ?? '',
      phone: customer?.phone ?? '',
      email: customer?.email ?? '',
      notes: customer?.notes ?? '',
    },
  });
  const { errors, isDirty } = form.formState;
  useEffect(() => {
    setDirty(isDirty && !save.isSuccess);
  }, [setDirty, isDirty, save.isSuccess]);

  const onSubmit = form.handleSubmit((values) => {
    save.mutate(
      { id: customer?.id, values },
      {
        onSuccess: (saved) => {
          toast.success(editing ? 'Customer updated' : 'Customer added', {
            description: saved.name,
          });
          onDone(saved);
        },
        onError: (err) => applyServerErrors(form, err),
      },
    );
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <DialogBody className="flex flex-col gap-4">
        {errors.root && <Alert>{errors.root.message}</Alert>}
        <Field label="Name" required error={errors.name?.message}>
          <Input autoComplete="off" autoFocus {...form.register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" error={errors.phone?.message} hint="One customer per number">
            <Input type="tel" autoComplete="off" {...form.register('phone')} />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" autoComplete="off" {...form.register('email')} />
          </Field>
        </div>
        <Field
          label="Notes"
          error={errors.notes?.message}
          hint="For the team only. Never printed on receipts or invoices."
        >
          <Textarea rows={3} {...form.register('notes')} />
        </Field>
      </DialogBody>
      <DialogFooter>
        {/* Goes through the dialog, so unsaved changes are asked about first. */}
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {editing ? 'Save changes' : 'Add customer'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Add or edit a customer. Asks before throwing away unsaved changes. */
export function CustomerFormDialog({ open, onOpenChange, customer, onSaved }) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={customer ? `Edit ${customer.name}` : 'Add customer'}
      description={customer ? undefined : 'Name is enough; phone helps find them at the till.'}
    >
      {({ setDirty, close }) => (
        <CustomerForm
          customer={customer}
          setDirty={setDirty}
          onDone={(saved) => {
            close();
            onSaved?.(saved);
          }}
        />
      )}
    </FormDialog>
  );
}
