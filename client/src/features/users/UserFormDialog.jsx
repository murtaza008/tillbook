import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { userCreateSchema, userUpdateSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Checkbox';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
} from '@/components/ui/Dialog';
import { Field, FieldLabel } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Select } from '@/components/ui/Select';
import { toast } from '@/components/ui/Toast';
import { applyServerErrors } from '@/lib/forms';
import { useCreateUser, useUpdateUser } from './api';

const ROLE_OPTIONS = [
  { value: 'staff', label: 'Staff: sells and processes returns' },
  { value: 'admin', label: 'Admin: full access' },
];

function UserForm({ user, isSelf, onDone }) {
  const editing = Boolean(user);
  const create = useCreateUser();
  const update = useUpdateUser();
  const mutation = editing ? update : create;

  const form = useForm({
    resolver: zodResolver(editing ? userUpdateSchema : userCreateSchema),
    defaultValues: editing
      ? { name: user.name, email: user.email, role: user.role, active: user.active, password: '' }
      : { name: '', email: '', role: 'staff', password: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    const payload = editing && !values.password ? { ...values, password: undefined } : values;
    const options = {
      onSuccess: (saved) => {
        toast.success(editing ? 'User updated' : 'User added', { description: saved.name });
        onDone();
      },
      onError: (err) => applyServerErrors(form, err),
    };
    if (editing) update.mutate({ id: user.id, values: payload }, options);
    else create.mutate(payload, options);
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <DialogBody className="flex flex-col gap-4">
        {errors.root && <Alert>{errors.root.message}</Alert>}
        <Field label="Name" required error={errors.name?.message}>
          <Input autoComplete="off" autoFocus {...form.register('name')} />
        </Field>
        <Field label="Email" required error={errors.email?.message}>
          <Input type="email" autoComplete="off" {...form.register('email')} />
        </Field>
        <Field
          label="Role"
          required
          error={errors.role?.message}
          hint={isSelf ? 'You can’t change your own role.' : undefined}
        >
          <Controller
            control={form.control}
            name="role"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                options={ROLE_OPTIONS}
                disabled={isSelf}
              />
            )}
          />
        </Field>
        <Field
          label={editing ? 'Reset password' : 'Password'}
          required={!editing}
          hint={editing ? 'Leave empty to keep the current password.' : 'At least 8 characters.'}
          error={errors.password?.message}
        >
          <PasswordInput autoComplete="new-password" {...form.register('password')} />
        </Field>
        {editing && !isSelf && (
          <div className="flex items-center justify-between gap-4 rounded-md border border-border px-3 py-2.5">
            <div className="flex flex-col">
              <FieldLabel htmlFor="user-active" className="text-base text-fg">
                Active
              </FieldLabel>
              <span className="text-sm text-fg-muted">
                Inactive users are signed out and can’t sign in.
              </span>
            </div>
            <Controller
              control={form.control}
              name="active"
              render={({ field }) => (
                <Switch id="user-active" checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={mutation.isPending}>
          {editing ? 'Save changes' : 'Add user'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function UserFormDialog({ open, onOpenChange, user, currentUserId }) {
  const editing = Boolean(user);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={editing ? `Edit ${user.name}` : 'Add user'}
        description={editing ? user.email : 'They can sign in right away with this password.'}
      >
        {open && (
          <UserForm
            key={user?.id ?? 'new'}
            user={user}
            isSelf={editing && user.id === currentUserId}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
