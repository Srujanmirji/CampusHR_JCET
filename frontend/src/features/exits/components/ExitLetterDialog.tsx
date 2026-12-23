import { Printer } from 'lucide-react';
import { WorkflowDialog } from '@/components/shared/WorkflowDialog';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { ExitLetters } from '../api/exits';

/** One letter, ready to print on paper. */
export function ExitLetterDialog({
  letters,
  letter,
  onClose,
}: {
  letters: ExitLetters;
  letter: ExitLetters['items'][number];
  onClose: () => void;
}) {
  const { institution } = letters;
  return (
    <WorkflowDialog
      onDismiss={onClose}
      className="report-print sm:max-w-3xl print:bg-white print:p-0"
    >
      <div className="flex flex-col gap-4">
        <div
          data-report-controls
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <DialogTitle>{letter.title}</DialogTitle>
            <DialogDescription>
              Print it, then have it signed and stamped.
            </DialogDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => window.print()}>
              <Printer />
              Print
            </Button>
          </div>
        </div>
        {/* Paper is white in both themes, on screen and in print. */}
        <article className="border bg-white p-5 text-sm leading-relaxed text-black sm:p-10 print:border-0">
          <header className="border-b-2 border-black pb-4 text-center">
            <p className="text-lg font-bold">{institution.name}</p>
            <p className="text-xs">{institution.address}</p>
            <p className="text-xs">{institution.affiliation}</p>
          </header>
          <div className="mt-6 flex flex-wrap justify-between gap-2">
            <p>Ref: {letters.refNo}</p>
            <p>Date: {letters.issueDate}</p>
          </div>
          <h2 className="mt-8 text-center text-base font-bold">
            {letter.title}
          </h2>
          <p className="mt-6">To whom it may concern,</p>
          {letter.paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-4">
              {paragraph}
            </p>
          ))}
          <footer className="mt-16">
            <p>For {institution.name}</p>
            <p className="mt-14 font-medium">
              {institution.authorizedSignatory}
            </p>
          </footer>
        </article>
      </div>
    </WorkflowDialog>
  );
}
