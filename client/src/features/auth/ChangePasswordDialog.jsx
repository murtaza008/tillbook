import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { changePasswordSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
} from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { toast } from '@/components/ui/Toast';
import { applyServerErrors } from '@/lib/forms';
import { useChangePassword } from './api';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

function PasswordForm({ onDone }) {
  const change = useChangePassword();
  const form = useForm({ resolver: zodResolver(changePasswordSchema), defaultValues: EMPTY });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    change.mutate(values, {
      onSuccess: () => {
        toast.success('Password changed', {
          description: 'Other devices were signed out.',
        });
        onDone();
      },
      onError: (err) => {
        // The server says "current password is incorrect" as a 401.
        if (err.status === 401) {
          form.setError('currentPassword', { message: err.message }, { shouldFocus: true });
        } else {
          applyServerErrors(form, err);
        }
      },
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate>
      <DialogBody className="flex flex-col gap-4">
        {errors.root && <Alert>{errors.root.message}</Alert>}
        <Field label="Current password" error={errors.currentPassword?.message}>
          <PasswordInput
            autoComplete="current-password"
            autoFocus
            {...form.register('currentPassword')}
          />
        </Field>
        <Field
          label="New password"
          hint="At least 8 characters."
          error={errors.newPassword?.message}
        >
          <PasswordInput autoComplete="new-password" {...form.register('newPassword')} />
        </Field>
        <Field label="Confirm new password" error={errors.confirmPassword?.message}>
          <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={change.isPending}>
          Change password
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ChangePasswordDialog({ open, onOpenChange, user }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        title="Change password"
        description={user.isDemo ? undefined : 'Other devices will be signed out.'}
      >
        {user.isDemo ? (
          <>
            <DialogBody>
              <Alert tone="neutral">
                Demo accounts are shared by everyone trying Tillbook, so their password can’t be
                changed.
              </Alert>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button>Close</Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          // Remounted on every open so the fields start empty.
          open && <PasswordForm onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}
