import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  LoaderCircle,
  Lock,
  MessageSquare,
  Plus,
  Search,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/features/auth/hooks/useCan';
import { ApiError } from '@/services/api';
import {
  addHelpdeskComment,
  createHelpdeskTicket,
  getHelpdeskTicket,
  HELPDESK_CATEGORY_LABEL,
  HELPDESK_PRIORITY_LABEL,
  HELPDESK_STATUS_LABEL,
  listHelpdeskTickets,
  updateHelpdeskTicket,
  type HelpdeskCategory,
  type HelpdeskPriority,
  type HelpdeskStatus,
  type HelpdeskTicket,
} from '../api/helpdesk';

const STATUS_BADGE_CLASS: Record<HelpdeskStatus, string> = {
  OPEN: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  IN_PROGRESS:
    'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  RESOLVED:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  CLOSED: 'bg-muted text-muted-foreground',
};

const PRIORITY_BADGE_CLASS: Record<HelpdeskPriority, string> = {
  LOW: 'bg-muted text-muted-foreground',
  NORMAL: 'bg-secondary text-secondary-foreground',
  HIGH: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
  URGENT: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
};

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HelpdeskPage() {
  const can = useCan();
  const canManage = can('helpdesk.manage');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [
      'helpdesk',
      'tickets',
      { statusFilter, categoryFilter, search, mineOnly },
    ],
    queryFn: () =>
      listHelpdeskTickets({
        status:
          statusFilter !== 'ALL'
            ? (statusFilter as HelpdeskStatus)
            : undefined,
        category:
          categoryFilter !== 'ALL'
            ? (categoryFilter as HelpdeskCategory)
            : undefined,
        search: search || undefined,
        mineOnly: canManage ? mineOnly : undefined,
      }),
  });

  const summary = query.data?.summary;
  const tickets = query.data?.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="HR Helpdesk"
        description={
          canManage
            ? 'Track, assign, and resolve employee HR, attendance, IT, ID card, and document requests.'
            : 'Raise support requests to the JCET HR office and follow updates on your tickets.'
        }
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            New Ticket
          </Button>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">Open</div>
          <div className="mt-1 text-2xl font-semibold text-foreground">
            {summary?.open ?? '—'}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            In Progress
          </div>
          <div className="mt-1 text-2xl font-semibold text-foreground">
            {summary?.inProgress ?? '—'}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Resolved
          </div>
          <div className="mt-1 text-2xl font-semibold text-foreground">
            {summary?.resolved ?? '—'}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Total Tickets
          </div>
          <div className="mt-1 text-2xl font-semibold text-foreground">
            {summary?.total ?? '—'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search helpdesk tickets"
            placeholder="Search by ticket number or subject…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40" aria-label="Filter by status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {(Object.keys(HELPDESK_STATUS_LABEL) as HelpdeskStatus[]).map(
              (key) => (
                <SelectItem key={key} value={key}>
                  {HELPDESK_STATUS_LABEL[key]}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-44" aria-label="Filter by category">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All categories</SelectItem>
            {(Object.keys(HELPDESK_CATEGORY_LABEL) as HelpdeskCategory[]).map(
              (key) => (
                <SelectItem key={key} value={key}>
                  {HELPDESK_CATEGORY_LABEL[key]}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
        {canManage && (
          <Button
            type="button"
            variant={mineOnly ? 'default' : 'outline'}
            onClick={() => setMineOnly((v) => !v)}
          >
            {mineOnly ? 'Showing My Tickets' : 'My Tickets Only'}
          </Button>
        )}
      </div>

      {/* Ticket List */}
      {query.isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : query.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          Could not load helpdesk tickets. Please try again.
        </div>
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No helpdesk tickets found"
          description="Need help with HR records, attendance, IT, ID cards, or documents? Create a ticket to reach the JCET office."
          actionLabel="New Ticket"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="flex flex-col divide-y rounded-xl border bg-card">
          {tickets.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              onClick={() => setSelectedId(ticket.id)}
              className="flex flex-col gap-2 p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {ticket.ticketNumber}
                  </span>
                  <Badge
                    variant="secondary"
                    className={STATUS_BADGE_CLASS[ticket.status]}
                  >
                    {HELPDESK_STATUS_LABEL[ticket.status]}
                  </Badge>
                  <Badge
                    variant="secondary"
                    className={PRIORITY_BADGE_CLASS[ticket.priority]}
                  >
                    {HELPDESK_PRIORITY_LABEL[ticket.priority]}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {HELPDESK_CATEGORY_LABEL[ticket.category]}
                  </span>
                </div>
                <p className="mt-1 truncate text-sm font-semibold text-foreground">
                  {ticket.subject}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Raised by {ticket.createdBy.name}
                  {ticket.createdBy.departmentCode
                    ? ` (${ticket.createdBy.departmentCode})`
                    : ''}{' '}
                  · {formatDateTime(ticket.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground shrink-0">
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="size-3.5" />
                  {ticket.commentCount}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      <CreateTicketDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(t) => setSelectedId(t.id)}
      />

      <TicketDetailDrawer
        ticketId={selectedId}
        canManage={canManage}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}

function CreateTicketDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (ticket: HelpdeskTicket) => void;
}) {
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<HelpdeskCategory>('HR');
  const [priority, setPriority] = useState<HelpdeskPriority>('NORMAL');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const create = useMutation({
    mutationFn: () =>
      createHelpdeskTicket({
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority,
      }),
    onSuccess: (ticket) => {
      void queryClient.invalidateQueries({ queryKey: ['helpdesk'] });
      toast.success(`Ticket ${ticket.ticketNumber} created.`);
      setSubject('');
      setDescription('');
      setCategory('HR');
      setPriority('NORMAL');
      setError('');
      onOpenChange(false);
      onCreated(ticket);
    },
    onError: (err) => {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not create ticket. Check the fields and try again.',
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (subject.trim().length < 3) {
      setError('Enter a short subject (at least 3 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Describe your request in at least 10 characters.');
      return;
    }
    setError('');
    create.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New Helpdesk Ticket</DialogTitle>
          <DialogDescription>
            Submit an HR, attendance, IT, ID card, or document request to the
            JCET office.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="hd-subject">Subject</FieldLabel>
            <Input
              id="hd-subject"
              placeholder="e.g., Biometric card not scanning at main block"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={160}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="hd-category">Category</FieldLabel>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as HelpdeskCategory)}
              >
                <SelectTrigger id="hd-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(
                    Object.keys(HELPDESK_CATEGORY_LABEL) as HelpdeskCategory[]
                  ).map((key) => (
                    <SelectItem key={key} value={key}>
                      {HELPDESK_CATEGORY_LABEL[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="hd-priority">Priority</FieldLabel>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as HelpdeskPriority)}
              >
                <SelectTrigger id="hd-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(
                    Object.keys(HELPDESK_PRIORITY_LABEL) as HelpdeskPriority[]
                  ).map((key) => (
                    <SelectItem key={key} value={key}>
                      {HELPDESK_PRIORITY_LABEL[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="hd-description">Description</FieldLabel>
            <Textarea
              id="hd-description"
              rows={4}
              placeholder="Include relevant dates, room/terminal details, or document names…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
            />
          </Field>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && (
                <LoaderCircle className="size-4 animate-spin" />
              )}
              Submit Ticket
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TicketDetailDrawer({
  ticketId,
  canManage,
  onClose,
}: {
  ticketId: string | null;
  canManage: boolean;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ['helpdesk', 'ticket', ticketId],
    queryFn: () => getHelpdeskTicket(ticketId!),
    enabled: Boolean(ticketId),
  });

  return (
    <Sheet open={Boolean(ticketId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            {query.data?.ticketNumber ?? 'Helpdesk Ticket'}
          </SheetTitle>
          <SheetDescription>
            {query.data?.subject ?? 'Loading ticket details…'}
          </SheetDescription>
        </SheetHeader>
        {query.isLoading ? (
          <div className="mt-4 flex flex-col gap-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : query.data ? (
          <TicketDetailBody
            key={query.data.id}
            ticket={query.data}
            canManage={canManage}
          />
        ) : (
          <p role="alert" className="mt-4 text-sm text-destructive">
            Ticket could not be loaded.
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}

function TicketDetailBody({
  ticket,
  canManage,
}: {
  ticket: HelpdeskTicket;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<HelpdeskStatus>(ticket.status);
  const [priority, setPriority] = useState<HelpdeskPriority>(ticket.priority);
  const [resolutionNote, setResolutionNote] = useState(
    ticket.resolutionNote ?? '',
  );
  const [commentBody, setCommentBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  const update = useMutation({
    mutationFn: () =>
      updateHelpdeskTicket(ticket.id, {
        status,
        priority,
        resolutionNote: resolutionNote.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['helpdesk'] });
      toast.success('Ticket updated.');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not update ticket.',
      );
    },
  });

  const postComment = useMutation({
    mutationFn: () =>
      addHelpdeskComment(ticket.id, {
        body: commentBody.trim(),
        isInternal: canManage ? isInternal : false,
      }),
    onSuccess: () => {
      setCommentBody('');
      setIsInternal(false);
      void queryClient.invalidateQueries({ queryKey: ['helpdesk'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not post comment.',
      );
    },
  });

  return (
    <div className="mt-4 flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className={STATUS_BADGE_CLASS[ticket.status]}>
          {HELPDESK_STATUS_LABEL[ticket.status]}
        </Badge>
        <Badge
          variant="secondary"
          className={PRIORITY_BADGE_CLASS[ticket.priority]}
        >
          {HELPDESK_PRIORITY_LABEL[ticket.priority]}
        </Badge>
        <Badge variant="outline">
          {HELPDESK_CATEGORY_LABEL[ticket.category]}
        </Badge>
      </div>

      <div className="rounded-xl border bg-muted/20 p-4 text-sm">
        <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Raised by <strong className="text-foreground">{ticket.createdBy.name}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" />
            {formatDateTime(ticket.createdAt)}
          </span>
        </div>
        <p className="whitespace-pre-wrap text-foreground">
          {ticket.description}
        </p>
      </div>

      {ticket.resolutionNote && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950/30">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="size-4" />
            Resolution
          </div>
          <p className="whitespace-pre-wrap text-foreground">
            {ticket.resolutionNote}
          </p>
        </div>
      )}

      {canManage && (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            HR Triage & Resolution
          </h4>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="hd-edit-status">Status</FieldLabel>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as HelpdeskStatus)}
              >
                <SelectTrigger id="hd-edit-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(HELPDESK_STATUS_LABEL) as HelpdeskStatus[]).map(
                    (key) => (
                      <SelectItem key={key} value={key}>
                        {HELPDESK_STATUS_LABEL[key]}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="hd-edit-priority">Priority</FieldLabel>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as HelpdeskPriority)}
              >
                <SelectTrigger id="hd-edit-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(
                    Object.keys(HELPDESK_PRIORITY_LABEL) as HelpdeskPriority[]
                  ).map((key) => (
                    <SelectItem key={key} value={key}>
                      {HELPDESK_PRIORITY_LABEL[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="hd-resolution-note">Resolution Note</FieldLabel>
            <Textarea
              id="hd-resolution-note"
              rows={2}
              placeholder="Summary of action taken (visible to the requester)…"
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
            />
          </Field>
          <Button
            type="button"
            size="sm"
            disabled={update.isPending}
            onClick={() => update.mutate()}
          >
            {update.isPending && (
              <LoaderCircle className="size-4 animate-spin" />
            )}
            Save Changes
          </Button>
        </div>
      )}

      {/* Comments Thread */}
      <div className="flex flex-col gap-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Activity & Comments ({ticket.comments?.length ?? 0})
        </h4>
        {(ticket.comments ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No comments yet. Add a reply below.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {(ticket.comments ?? []).map((comment) => (
              <div
                key={comment.id}
                className={`rounded-lg border p-3 text-sm ${
                  comment.isInternal
                    ? 'border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30'
                    : 'bg-background'
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {comment.author.name}
                  </span>
                  <div className="flex items-center gap-2">
                    {comment.isInternal && (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                        <Lock className="size-3" />
                        Internal
                      </span>
                    )}
                    <span>{formatDateTime(comment.createdAt)}</span>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-foreground">
                  {comment.body}
                </p>
              </div>
            ))}
          </div>
        )}

        {(ticket.status !== 'CLOSED' || canManage) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!commentBody.trim()) return;
              postComment.mutate();
            }}
            className="flex flex-col gap-2"
          >
            <Textarea
              aria-label="Add a comment"
              rows={2}
              placeholder="Write a reply…"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
            />
            <div className="flex items-center justify-between">
              {canManage ? (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={isInternal}
                    onChange={(e) => setIsInternal(e.target.checked)}
                  />
                  Internal HR note (hidden from requester)
                </label>
              ) : (
                <span />
              )}
              <Button
                type="submit"
                size="sm"
                disabled={!commentBody.trim() || postComment.isPending}
              >
                {postComment.isPending ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                Reply
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
