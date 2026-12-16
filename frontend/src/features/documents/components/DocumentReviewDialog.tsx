import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useReviewDocument, type DocumentItem } from '../api/documents';

export function DocumentReviewDialog({
  document,
  open,
  onOpenChange,
}: {
  document: DocumentItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [action, setAction] = useState<'VERIFIED' | 'REJECTED'>('VERIFIED');
  const [reviewNote, setReviewNote] = useState('');
  const reviewMutation = useReviewDocument();

  if (!document) return null;

  const handleSubmit = () => {
    if (action === 'REJECTED' && !reviewNote.trim()) {
      toast.error(
        'Please enter a rejection reason so the faculty member knows what to correct.',
      );
      return;
    }

    reviewMutation.mutate(
      {
        id: document.id,
        status: action,
        reviewNote: reviewNote.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(
            action === 'VERIFIED'
              ? `Document "${document.title}" marked as verified!`
              : `Document "${document.title}" rejected. Notification sent to employee.`,
          );
          onOpenChange(false);
          setReviewNote('');
        },
        onError: (err: unknown) => {
          toast.error(
            err instanceof Error ? err.message : 'Review action failed.',
          );
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            Verify Employee Document
          </DialogTitle>
          <DialogDescription>
            Audit this document against JCET regulatory compliance standards.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Document Summary Card */}
          <div className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
            <p className="font-semibold text-foreground">{document.title}</p>
            <p className="text-xs text-muted-foreground">
              Type:{' '}
              <span className="font-medium text-foreground">
                {document.documentType}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              Employee: {document.employee.firstName}{' '}
              {document.employee.lastName} ({document.employee.employeeCode} ·{' '}
              {document.employee.department.code})
            </p>
          </div>

          {/* Decision Buttons */}
          <div className="space-y-2">
            <Label>Verification Decision</Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAction('VERIFIED')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  action === 'VERIFIED'
                    ? 'border-primary bg-primary/5 text-foreground'
                    : 'border-border text-muted-foreground hover:bg-muted/40'
                }`}
              >
                <CheckCircle2 className="size-4" />
                Verify & Approve
              </button>

              <button
                type="button"
                onClick={() => setAction('REJECTED')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  action === 'REJECTED'
                    ? 'border-destructive bg-destructive/5 text-destructive'
                    : 'border-border text-muted-foreground hover:bg-muted/40'
                }`}
              >
                <XCircle className="size-4" />
                Reject Submission
              </button>
            </div>
          </div>

          {/* Review Note */}
          <div className="space-y-1.5">
            <Label htmlFor="reviewNote">
              {action === 'REJECTED'
                ? 'Reason for Rejection *'
                : 'Verification Remarks (Optional)'}
            </Label>
            <Textarea
              id="reviewNote"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={
                action === 'REJECTED'
                  ? 'e.g. Document copy is blurry. Please upload an original scanned color copy.'
                  : 'e.g. Verified against VTU Convocation Gazette'
              }
              rows={3}
              required={action === 'REJECTED'}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={reviewMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={action === 'REJECTED' ? 'destructive' : 'default'}
            onClick={handleSubmit}
            disabled={
              reviewMutation.isPending ||
              (action === 'REJECTED' && !reviewNote.trim())
            }
          >
            {reviewMutation.isPending
              ? 'Saving...'
              : action === 'VERIFIED'
                ? 'Confirm Verification'
                : 'Reject Document'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
