import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { categorySchema } from '@tillbook/shared/schemas';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogBody, DialogContent } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { SkeletonText } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';
import { categoriesQuery, useDeleteCategory, useSaveCategory } from './api';

/** Small inline form used for both "add" and "rename". */
function NameForm({ initial = '', submitLabel, onSubmit, onCancel, pending, autoFocus }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState(null);

  const submit = (event) => {
    event.preventDefault();
    const parsed = categorySchema.safeParse({ name });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    onSubmit(parsed.data.name, {
      onError: (err) => setError(err.message),
      onSuccess: () => setName(''),
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            // Esc cancels the rename instead of closing the whole dialog.
            if (e.key === 'Escape' && onCancel) {
              e.stopPropagation();
              onCancel();
            }
          }}
          placeholder="Category name"
          aria-label="Category name"
          aria-invalid={error ? true : undefined}
          autoFocus={autoFocus}
        />
        {onCancel ? (
          <Button
            type="submit"
            variant="primary"
            size="icon"
            loading={pending}
            aria-label={submitLabel}
          >
            <Check strokeWidth={1.75} />
          </Button>
        ) : (
          <Button type="submit" loading={pending}>
            <Plus strokeWidth={1.75} /> {submitLabel}
          </Button>
        )}
        {onCancel && (
          <Button variant="ghost" size="icon" aria-label="Cancel" onClick={onCancel}>
            <X strokeWidth={1.75} />
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

export function CategoriesDialog({ open, onOpenChange }) {
  const categories = useQuery({ ...categoriesQuery, enabled: open });
  const save = useSaveCategory();
  const remove = useDeleteCategory();
  const [renaming, setRenaming] = useState(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="md"
        title="Categories"
        description="Group products for filtering, POS chips and reports."
      >
        <DialogBody className="flex flex-col gap-4">
          <NameForm
            submitLabel="Add"
            pending={save.isPending && !renaming}
            onSubmit={(name, callbacks) =>
              save.mutate(
                { name },
                {
                  ...callbacks,
                  onSuccess: () => {
                    callbacks.onSuccess();
                    toast.success('Category added', { description: name });
                  },
                },
              )
            }
          />

          <ul className="flex flex-col rounded-md border border-border">
            {categories.isPending &&
              [0, 1, 2].map((i) => (
                <li key={i} className="border-b border-border px-3 py-2.5 last:border-b-0">
                  <SkeletonText className="w-40" />
                </li>
              ))}
            {categories.data?.length === 0 && (
              <li className="px-3 py-6 text-center text-fg-muted">
                No categories yet. Add your first one above.
              </li>
            )}
            {categories.data?.map((category) => (
              <li
                key={category.id}
                className="flex min-h-11 items-center gap-2 border-b border-border px-3 py-1.5 last:border-b-0"
              >
                {renaming === category.id ? (
                  <div className="flex-1">
                    <NameForm
                      initial={category.name}
                      submitLabel="Save name"
                      autoFocus
                      pending={save.isPending}
                      onCancel={() => setRenaming(null)}
                      onSubmit={(name, callbacks) =>
                        save.mutate(
                          { id: category.id, name },
                          { onError: callbacks.onError, onSuccess: () => setRenaming(null) },
                        )
                      }
                    />
                  </div>
                ) : (
                  <>
                    <span className="flex-1 truncate">{category.name}</span>
                    <span className="text-sm text-fg-muted tabular-nums">
                      {category.productCount} product{category.productCount === 1 ? '' : 's'}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Rename ${category.name}`}
                      onClick={() => setRenaming(category.id)}
                    >
                      <Pencil strokeWidth={1.75} />
                    </Button>
                    <Tooltip
                      content={
                        category.productCount > 0
                          ? 'Move its products to another category first'
                          : undefined
                      }
                      side="left"
                    >
                      <span tabIndex={category.productCount > 0 ? 0 : undefined}>
                        <Button
                          variant="danger-ghost"
                          size="icon-sm"
                          aria-label={`Delete ${category.name}`}
                          disabled={category.productCount > 0 || remove.isPending}
                          onClick={() =>
                            remove.mutate(category.id, {
                              onSuccess: () =>
                                toast('Category deleted', { description: category.name }),
                              onError: (err) => toast.error(err.message),
                            })
                          }
                        >
                          <Trash2 strokeWidth={1.75} />
                        </Button>
                      </span>
                    </Tooltip>
                  </>
                )}
              </li>
            ))}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
