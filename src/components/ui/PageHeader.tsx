import type { ReactNode } from 'react';

export default function PageHeader({
  icon,
  title,
  subtitle,
  actions,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-4 pb-5 border-b border-border">
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        {icon && (
          <div className="p-2.5 bg-surface-muted text-primary rounded-md shrink-0 border border-border shadow-2xs">
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight leading-snug">
            {title}
          </h1>
          {subtitle && (
            <div className="text-xs sm:text-sm text-ink-muted mt-0.5 font-normal">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 2xl:justify-end min-w-0">
          {actions}
        </div>
      )}
    </div>
  );
}
