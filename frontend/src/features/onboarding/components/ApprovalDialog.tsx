import { useState } from 'react';
import { WorkflowDialog } from '@/components/shared/WorkflowDialog';
import { Button } from '@/components/ui/button';
import { DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { usePendingAction } from '@/lib/usePendingAction';
import { decideCandidate, type OnboardingCandidate } from '../api/onboarding';

const sentenceCase = (value: string) =>
  value.charAt(0) + value.slice(1).toLowerCase();

/** The HOD or Principal checks a new hire, then approves or rejects it. */
export function ApprovalDialog({
  candidate,
  onDismiss,
  onDecided,
}: {
  candidate: OnboardingCandidate;
  onDismiss: () => void;
  onDecided: (message: string) => void;
}) {
  const { pending, run } = usePendingAction();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const name = `${candidate.firstName} ${candidate.lastName}`;

  const decide = (decision: 'APPROVED' | 'REJECTED') =>
    run(async () => {
      if (decision === 'REJECTED' && !note.trim()) {
        setError('Give HR a reason for the rejection.');
        return;
      }
      setError(null);
      try {
        await decideCandidate(candidate.id, {
          decision,
          note: note.trim() || undefined,
          updatedAt: candidate.updatedAt,
        });
        onDecided(
          decision === 'APPROVED'
            ? `${name} is approved. HR can now issue the appointment letter.`
            : `${name} is rejected. HR has been told why.`,
        );
      } catch (err) {
        setError((err as Error).message || 'Could not save your decision.');
      }
    });

  const details = [
    ['Designation', candidate.designation.name],
    ['Department', candidate.department.name],
    ['Employment type', sentenceCase(candidate.employmentType)],
    ['Qualification', candidate.qualification],
    ['Specialization', candidate.specialization || 'Not given'],
    ['Experience', `${candidate.experienceYears} years`],
    [
      'Expected joining',
      new Date(candidate.expectedJoiningDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    ],
  ];

  return (
    <WorkflowDialog
      error={error}
      busy={pending}
      onDismiss={onDismiss}
      className="p-6 sm:max-w-md"
    >
      <DialogTitle className="text-base font-bold">Review {name}</DialogTitle>
      <p className="mt-1 text-sm text-muted-foreground">
        One approval is enough, from the HOD or the Principal.
      </p>

      <dl className="mt-4 divide-y divide-border border-y border-border text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 space-y-2">
        <Label htmlFor="approval-note">Note to HR</Label>
        <Textarea
          id="approval-note"
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          aria-describedby="approval-note-hint"
        />
        <p id="approval-note-hint" className="text-xs text-muted-foreground">
          Required if you reject.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button
          variant="ghost"
          className="min-h-11"
          disabled={pending}
          onClick={onDismiss}
        >
          Cancel
        </Button>
        <Button
          variant="destructive"
          className="min-h-11"
          disabled={pending}
          onClick={() => void decide('REJECTED')}
        >
          Reject
        </Button>
        <Button
          className="min-h-11"
          disabled={pending}
          onClick={() => void decide('APPROVED')}
        >
          Approve
        </Button>
      </div>
    </WorkflowDialog>
  );
}
