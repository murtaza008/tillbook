import { cn } from '@/lib/cn';
import { PageTitle } from './PageTitle';

export function PageHeader({ title, description, actions, className, children }) {
  return (
    <div className={cn('flex animate-rise-in flex-col gap-4 pb-5', className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          {typeof title === 'string' && <PageTitle>{title}</PageTitle>}
          <h1 className="text-xl font-semibold">{title}</h1>
          {description && <p className="text-fg-secondary">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
