import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Check, LoaderCircle, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useSession } from '@/features/auth/hooks/useSession';
import { listEntries } from '@/features/timetable/api/timetable';
import { ApiError, apiRequest } from '@/services/api';

interface SwapItem {
  id: string;
  requesterEmployeeId: string;
  peerEmployeeId: string;
  requesterDate: string;
  peerDate: string;
  reason: string;
  status: 'PENDING_PEER' | 'PENDING_HOD' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  requesterEmployee: { firstName: string; lastName: string };
  peerEmployee: { firstName: string; lastName: string };
  requesterEntry: {
    day: string;
    startPeriod: number;
    subject: { code: string; name: string };
    semester: number;
    section: string;
  };
  peerEntry: {
    day: string;
    startPeriod: number;
    subject: { code: string; name: string };
    semester: number;
    section: string;
  };
}

const SWAP_STATUS_LABEL = {
  PENDING_PEER: 'Awaiting Colleague',
  PENDING_HOD: 'Awaiting HOD',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
} as const;

export function ClassSwapsPanel({ canReview }: { canReview: boolean }) {
  const queryClient = useQueryClient();
  const session = useSession();
  const myEmployeeId =
    session.status === 'signedIn' ? session.user.employeeId : null;
  const myDeptId =
    session.status === 'signedIn' ? session.user.departmentId : null;

  const [open, setOpen] = useState(false);
  const [reqEntryId, setReqEntryId] = useState('');
  const [peerEntryId, setPeerEntryId] = useState('');
  const [reqDate, setReqDate] = useState('');
  const [peerDate, setPeerDate] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');

  const swapsQuery = useQuery({
    queryKey: ['substitution', 'swaps'],
    queryFn: async () =>
      ((await apiRequest('/substitution/swaps')) as { data: SwapItem[] }).data,
  });

  const entriesQuery = useQuery({
    queryKey: ['timetable', 'entries', { departmentId: myDeptId }],
    queryFn: () => listEntries({ departmentId: myDeptId ?? undefined }),
    enabled: open && Boolean(myEmployeeId),
  });

  const myEntries = (entriesQuery.data ?? []).filter(
    (e) => e.faculty.id === myEmployeeId,
  );
  const peerEntries = (entriesQuery.data ?? []).filter(
    (e) => e.faculty.id !== myEmployeeId,
  );

  const createSwap = useMutation({
    mutationFn: () =>
      apiRequest('/substitution/swaps', {
        method: 'POST',
        body: {
          requesterEntryId: reqEntryId,
          peerEntryId,
          requesterDate: reqDate,
          peerDate,
          reason: reason.trim(),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['substitution', 'swaps'] });
      toast.success('Class swap proposal sent to colleague.');
      setOpen(false);
      setReqEntryId('');
      setPeerEntryId('');
      setReqDate('');
      setPeerDate('');
      setReason('');
      setFormError('');
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiError ? err.message : 'Could not propose class swap.',
      );
    },
  });

  const respondPeer = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) =>
      apiRequest(`/substitution/swaps/${id}/peer`, {
        method: 'PATCH',
        body: { accept },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['substitution', 'swaps'] });
      toast.success('Response recorded.');
    },
  });

  const reviewHod = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      apiRequest(`/substitution/swaps/${id}/review`, {
        method: 'PATCH',
        body: { approve },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['substitution', 'swaps'] });
      toast.success('Swap decision saved.');
    },
  });

  const cancelSwap = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/substitution/swaps/${id}/cancel`, { method: 'PATCH' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['substitution', 'swaps'] });
      toast.success('Swap request cancelled.');
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reqEntryId || !peerEntryId || !reqDate || !peerDate || reason.trim().length < 5) {
      setFormError('Fill all fields and enter a short reason (5+ characters).');
      return;
    }
    setFormError('');
    createSwap.mutate();
  }

  const swaps = swapsQuery.data ?? [];

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ArrowLeftRight className="size-4 text-primary" />
            Mutual Class Swaps
          </h3>
          <p className="text-xs text-muted-foreground">
            Propose a mutual slot swap with a department colleague (Colleague
            confirmation → HOD approval).
          </p>
        </div>
        {myEmployeeId && (
          <Button type="button" size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            Propose Swap
          </Button>
        )}
      </div>

      {swapsQuery.isLoading ? (
        <Skeleton className="h-24 w-full rounded-lg" />
      ) : swaps.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No mutual class swap requests yet.
        </p>
      ) : (
        <div className="flex flex-col divide-y rounded-lg border">
          {swaps.map((s) => {
            const isPeer = s.peerEmployeeId === myEmployeeId;
            const isRequester = s.requesterEmployeeId === myEmployeeId;
            return (
              <div
                key={s.id}
                className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">
                      {SWAP_STATUS_LABEL[s.status]}
                    </Badge>
                    <span className="font-medium text-foreground">
                      {s.requesterEmployee.firstName}{' '}
                      {s.requesterEmployee.lastName} ({s.requesterEntry.subject.code}
                      , {s.requesterDate.slice(0, 10)}) ↔{' '}
                      {s.peerEmployee.firstName} {s.peerEmployee.lastName} (
                      {s.peerEntry.subject.code}, {s.peerDate.slice(0, 10)})
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">{s.reason}</p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {isPeer && s.status === 'PENDING_PEER' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          respondPeer.mutate({ id: s.id, accept: true })
                        }
                      >
                        <Check className="size-3.5" />
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          respondPeer.mutate({ id: s.id, accept: false })
                        }
                      >
                        <X className="size-3.5" />
                        Decline
                      </Button>
                    </>
                  )}
                  {canReview && s.status === 'PENDING_HOD' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          reviewHod.mutate({ id: s.id, approve: true })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          reviewHod.mutate({ id: s.id, approve: false })
                        }
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  {isRequester &&
                    (s.status === 'PENDING_PEER' ||
                      s.status === 'PENDING_HOD') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => cancelSwap.mutate(s.id)}
                      >
                        Cancel
                      </Button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Propose Mutual Class Swap</DialogTitle>
            <DialogDescription>
              Pick one of your scheduled classes and a colleague’s class in your
              department.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="swap-my-entry">Your Class</FieldLabel>
              <Select value={reqEntryId} onValueChange={setReqEntryId}>
                <SelectTrigger id="swap-my-entry">
                  <SelectValue placeholder="Select your scheduled class" />
                </SelectTrigger>
                <SelectContent>
                  {myEntries.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.day} P{e.startPeriod} · {e.subject.code} (Sem{' '}
                      {e.semester}
                      {e.section})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="swap-my-date">Your Class Date</FieldLabel>
              <Input
                id="swap-my-date"
                type="date"
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="swap-peer-entry">
                Colleague’s Class
              </FieldLabel>
              <Select value={peerEntryId} onValueChange={setPeerEntryId}>
                <SelectTrigger id="swap-peer-entry">
                  <SelectValue placeholder="Select colleague class" />
                </SelectTrigger>
                <SelectContent>
                  {peerEntries.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.faculty.name} · {e.day} P{e.startPeriod} ·{' '}
                      {e.subject.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="swap-peer-date">
                Colleague’s Class Date
              </FieldLabel>
              <Input
                id="swap-peer-date"
                type="date"
                value={peerDate}
                onChange={(e) => setPeerDate(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="swap-reason">Reason</FieldLabel>
              <Textarea
                id="swap-reason"
                rows={2}
                placeholder="e.g., Attending university BOS meeting"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            {formError && (
              <p role="alert" className="text-xs text-destructive">
                {formError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createSwap.isPending}>
                {createSwap.isPending && (
                  <LoaderCircle className="size-4 animate-spin" />
                )}
                Send Proposal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
