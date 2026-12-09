import { useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent } from '@/components/ui/dialog';

/** Shared keyboard and focus behavior for conditionally mounted workflows. */
export function WorkflowDialog({
  busy = false,
  error,
  children,
  className,
  onDismiss,
}: {
  busy?: boolean;
  error?: string | null;
  children: ReactNode;
  className?: string;
  onDismiss: () => void;
}) {
  const trigger = useRef<HTMLElement | null>(null);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onDismiss();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        showCloseButton={false}
        className={cn(
          'block max-h-[calc(100dvh-2rem)] min-w-0 overflow-auto',
          className,
        )}
        onOpenAutoFocus={() => {
          trigger.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          if (!trigger.current?.isConnected) return;
          event.preventDefault();
          trigger.current.focus();
        }}
        onInteractOutside={(event) => event.preventDefault()}
      >
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-md border border-destructive/30 px-3 py-2 text-sm"
          >
            {error}
          </p>
        )}
        {children}
      </DialogContent>
    </Dialog>
  );
}
