import type { ReactNode } from 'react';

/** One labelled value in a `<dl>`; an empty value shows a dash. */
export function Detail({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{children || '—'}</dd>
    </div>
  );
}
