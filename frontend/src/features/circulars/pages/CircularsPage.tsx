import { usePendingAction } from '@/lib/usePendingAction';
import { WorkflowDialog } from '@/components/shared/WorkflowDialog';
import { DialogTitle } from '@/components/ui/dialog';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Search,
  Plus,
  CheckCircle2,
  Download,
  ShieldAlert,
  Users,
  Calendar,
  AlertCircle,
  Eye,
  Check,
} from 'lucide-react';
import { useCan } from '@/features/auth/hooks/useCan';
import { Button } from '@/components/ui/button';
import {
  acknowledgeCircular,
  createCircular,
  exportComplianceCsv,
  fetchCircularById,
  fetchCircularCompliance,
  fetchCirculars,
  type Circular,
  type CircularCompliance,
} from '../api/circulars';

const CATEGORIES = [
  { key: '', label: 'All Notices' },
  { key: 'ACADEMIC', label: 'Academic' },
  { key: 'ADMINISTRATIVE', label: 'Administrative' },
  { key: 'VTU_NOTIFICATION', label: 'VTU Circulars' },
  { key: 'EXAMINATION', label: 'Exams' },
  { key: 'HOLIDAY', label: 'Holidays' },
  { key: 'EVENT', label: 'Events' },
  { key: 'URGENT', label: 'Urgent' },
];
const PAGE_SIZE = 50;
const SEARCH_DELAY_MS = 300;
const CIRCULAR_LIST_KEY = ['circulars', 'list'];

export default function CircularsPage() {
  const { pending: actionPending, run: runAction } = usePendingAction();
  const can = useCan();
  const canManage = can('circular.manage');

  const [selectedCategory, setSelectedCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const filters = {
    category: selectedCategory || undefined,
    search: debouncedSearch || undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const circularList = useQuery({
    queryKey: [...CIRCULAR_LIST_KEY, filters],
    queryFn: () => fetchCirculars(filters),
    enabled: searchQuery.trim() === debouncedSearch,
    retry: false,
  });
  const circulars = circularList.data?.data ?? [];
  const totalCount = circularList.data?.total ?? 0;
  const searching = searchQuery.trim() !== debouncedSearch;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const firstNotice = (page - 1) * PAGE_SIZE + 1;

  // Reader Modal State
  const [selectedCircular, setSelectedCircular] = useState<Circular | null>(
    null,
  );
  const [complianceData, setComplianceData] =
    useState<CircularCompliance | null>(null);
  const [loadingCompliance, setLoadingCompliance] = useState(false);

  // New Circular Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    content: '',
    category: 'ADMINISTRATIVE',
    priority: 'NORMAL',
    targetAudience: 'ALL',
    targetDepartmentId: '' as string | number,
    attachmentUrl: '',
    attachmentName: '',
  });

  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const markRead = (id: string) => {
    queryClient.setQueriesData<Awaited<ReturnType<typeof fetchCirculars>>>(
      { queryKey: CIRCULAR_LIST_KEY },
      (list) =>
        list && {
          ...list,
          data: list.data.map((entry) =>
            entry.id === id ? { ...entry, hasRead: true } : entry,
          ),
        },
    );
  };

  const handleOpenCircular = async (circ: Circular) => {
    setSelectedCircular(circ);
    setComplianceData(null);
    try {
      // Fetch fresh circular data which automatically records read receipt
      const fresh = await fetchCircularById(circ.id);
      setSelectedCircular((current) =>
        current?.id === circ.id ? fresh : current,
      );
      // Update hasRead in list
      markRead(circ.id);
    } catch {
      // Fallback to already opened
    }
  };

  const handleAcknowledge = async (id: string) => {
    try {
      await acknowledgeCircular(id);
      setSelectedCircular((current) =>
        current?.id === id ? { ...current, hasRead: true } : current,
      );
      markRead(id);
      setActionSuccess(
        'Notice acknowledged and recorded in the audit register.',
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Failed to acknowledge notice.',
      );
    }
  };

  const handleLoadCompliance = async (id: string) => {
    setLoadingCompliance(true);
    try {
      const data = await fetchCircularCompliance(id);
      setComplianceData(data);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Failed to load compliance details.',
      );
    } finally {
      setLoadingCompliance(false);
    }
  };

  const handleExportComplianceCsv = async (id: string) => {
    try {
      const blob = await exportComplianceCsv(id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `JCET-Circular-${id}-Read-Roster.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Failed to export CSV.',
      );
    }
  };

  const handleCreateCircular = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      await createCircular({
        ...createForm,
        targetDepartmentId: createForm.targetDepartmentId
          ? Number(createForm.targetDepartmentId)
          : null,
      });
      setShowCreateModal(false);
      setCreateForm({
        title: '',
        content: '',
        category: 'ADMINISTRATIVE',
        priority: 'NORMAL',
        targetAudience: 'ALL',
        targetDepartmentId: '',
        attachmentUrl: '',
        attachmentName: '',
      });
      setActionSuccess('Official circular published and broadcast dispatched.');
      await queryClient.invalidateQueries({ queryKey: CIRCULAR_LIST_KEY });
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Failed to publish circular.',
      );
    }
  };

  return (
    <div className="space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg dark:bg-blue-950/40 dark:text-blue-400">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                Digital Circulars & Institutional Notice Board
                {totalCount > 0 && (
                  <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {totalCount} notices
                  </span>
                )}
              </h1>
              <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                Official JCET administrative circulars, VTU notifications &
                verifiable read compliance
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canManage && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Publish Circular
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {actionSuccess && (
        <div className="p-4 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {actionError && (
        <div className="p-4 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 flex items-center gap-2 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              aria-pressed={selectedCategory === cat.key}
              onClick={() => {
                setSelectedCategory(cat.key);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                selectedCategory === cat.key
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
          <input
            type="text"
            aria-label="Search circulars"
            placeholder="Search circulars..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Circular Cards Grid */}
      {searching || circularList.isPending ? (
        <div
          role="status"
          className="p-12 text-center text-muted-foreground text-sm"
        >
          Loading institutional notices and circulars...
        </div>
      ) : circularList.isError ? (
        <div className="p-12 text-center">
          <p role="alert" className="text-sm text-destructive">
            Could not load institutional notices.
          </p>
          <Button
            variant="outline"
            className="mt-2"
            onClick={() => void circularList.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : circulars.length === 0 ? (
        <div className="p-12 text-center border rounded-xl bg-white dark:bg-slate-800 text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
            No circulars found
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Check back later for new college announcements or clear filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {circulars.map((circ) => (
            <article
              key={circ.id}
              className="relative bg-white dark:bg-slate-800 border rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    {circ.circularNumber}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {circ.priority === 'URGENT' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-950/40 px-2 py-0.5 rounded-full">
                        <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                        Urgent
                      </span>
                    )}
                    {circ.hasRead ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Read
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-amber-500"
                          aria-hidden="true"
                        />
                        Unread
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-300 transition-colors">
                  <button
                    type="button"
                    className="text-left line-clamp-2 cursor-pointer after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
                    onClick={() => void handleOpenCircular(circ)}
                  >
                    {circ.title}
                  </button>
                </h3>

                <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-2 line-clamp-3">
                  {circ.content}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between text-xs text-muted-foreground">
                <div className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {new Date(circ.publishedAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                  {circ.category.replace('_', ' ')}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
      {!searching && circularList.isSuccess && (page > 1 || totalPages > 1) && (
        <nav
          aria-label="Circular archive pages"
          className="flex flex-wrap items-center justify-end gap-2"
        >
          <p role="status" className="text-sm text-muted-foreground">
            {circulars.length > 0
              ? `Showing ${firstNotice}–${firstNotice + circulars.length - 1} of ${totalCount} notices`
              : `Page ${page} is empty`}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous page
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </Button>
        </nav>
      )}

      {/* Circular Reader Modal */}
      {selectedCircular && (
        <WorkflowDialog
          error={actionError}
          busy={actionPending}
          onDismiss={() => setSelectedCircular(null)}
          className="p-0 sm:max-w-2xl"
        >
          {/* Modal Header */}
          <div className="p-6 border-b flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  {selectedCircular.circularNumber}
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {selectedCircular.category}
                </span>
                {selectedCircular.targetAudience !== 'ALL' && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                    Audience:{' '}
                    {selectedCircular.targetAudience.replace('_', ' ')}
                  </span>
                )}
              </div>
              <DialogTitle className="text-xl font-bold mt-2">
                {selectedCircular.title}
              </DialogTitle>
              <div className="text-xs text-muted-foreground mt-1 flex items-center gap-3">
                <span>
                  Published on{' '}
                  {new Date(selectedCircular.publishedAt).toLocaleString(
                    'en-IN',
                  )}
                </span>
                {selectedCircular.hasRead && (
                  <span className="text-emerald-600 font-medium flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Read Receipt Acknowledged
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => setSelectedCircular(null)}
              className="p-1 text-muted-foreground hover:text-slate-600 dark:hover:text-slate-200"
            >
              ✕
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-6 overflow-y-auto space-y-4 text-sm text-slate-800 dark:text-slate-200 flex-1">
            <div className="whitespace-pre-wrap leading-relaxed font-sans bg-slate-50/50 dark:bg-slate-900/30 p-4 rounded-lg border">
              {selectedCircular.content}
            </div>

            {selectedCircular.attachmentUrl && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-medium text-blue-900 dark:text-blue-200">
                    {selectedCircular.attachmentName ||
                      'Official Attached Document'}
                  </span>
                </div>
                <a
                  href={selectedCircular.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> View / Download
                </a>
              </div>
            )}

            {/* Compliance Section for Admins / HODs */}
            {canManage && (
              <div className="pt-4 border-t">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-indigo-500" />
                    Read Receipt Compliance Register
                  </span>
                  {!complianceData && (
                    <button
                      onClick={() => handleLoadCompliance(selectedCircular.id)}
                      disabled={loadingCompliance}
                      className="text-xs font-medium text-indigo-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {loadingCompliance
                        ? 'Loading...'
                        : 'Check Reader Compliance'}
                    </button>
                  )}
                </div>

                {complianceData && (
                  <div className="space-y-3 bg-slate-50 dark:bg-slate-900/40 p-4 rounded-lg border">
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        <strong>{complianceData.readCount}</strong> of{' '}
                        <strong>{complianceData.eligibleCount}</strong> staff
                        acknowledged
                      </span>
                      <span className="font-bold text-indigo-600">
                        {complianceData.compliancePercentage}% Compliance
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-indigo-600 h-2 rounded-full transition-all"
                        style={{
                          width: `${complianceData.compliancePercentage}%`,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs text-muted-foreground">
                        Audited read receipt timestamps with client IP
                        verification
                      </span>
                      <button
                        onClick={() =>
                          handleExportComplianceCsv(selectedCircular.id)
                        }
                        className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Export Compliance
                        CSV
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="p-4 border-t flex items-center justify-between bg-slate-50 dark:bg-slate-900/40">
            <span className="text-xs text-muted-foreground">
              Official Document · JCET Academic ERP
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedCircular(null)}
                className="px-4 py-2 text-sm rounded-lg border hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                Close
              </button>
              {!selectedCircular.hasRead && (
                <button
                  onClick={() => handleAcknowledge(selectedCircular.id)}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Acknowledge Notice
                </button>
              )}
            </div>
          </div>
        </WorkflowDialog>
      )}

      {/* Publish Circular Modal */}
      {showCreateModal && (
        <WorkflowDialog
          error={actionError}
          busy={actionPending}
          onDismiss={() => setShowCreateModal(false)}
          className="p-6 sm:max-w-lg"
        >
          <DialogTitle className="text-lg font-bold flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Publish Official Circular
          </DialogTitle>

          <form
            aria-busy={actionPending}
            onSubmit={(event) => {
              event.preventDefault();
              void runAction(() => handleCreateCircular(event));
            }}
            className="mt-4 space-y-4"
          >
            <div>
              <label
                htmlFor="circulars-field-1"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Circular Title
              </label>
              <input
                id="circulars-field-1"
                type="text"
                placeholder="e.g. Schedule of VTU Practical & Theory Examinations"
                value={createForm.title}
                onChange={(e) =>
                  setCreateForm({ ...createForm, title: e.target.value })
                }
                required
                className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="circulars-field-2"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Category
                </label>
                <select
                  id="circulars-field-2"
                  value={createForm.category}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, category: e.target.value })
                  }
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="ADMINISTRATIVE">Administrative</option>
                  <option value="ACADEMIC">Academic</option>
                  <option value="VTU_NOTIFICATION">VTU Circular</option>
                  <option value="EXAMINATION">Examination</option>
                  <option value="HOLIDAY">Holiday</option>
                  <option value="EVENT">Event</option>
                  <option value="URGENT">Urgent Notice</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="circulars-field-3"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Priority
                </label>
                <select
                  id="circulars-field-3"
                  value={createForm.priority}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, priority: e.target.value })
                  }
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High Priority</option>
                  <option value="URGENT">Urgent / Red Alert</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="circulars-field-4"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Target Audience
              </label>
              <select
                id="circulars-field-4"
                value={createForm.targetAudience}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    targetAudience: e.target.value,
                  })
                }
                className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                <option value="ALL">
                  All College (Teaching & Non-Teaching)
                </option>
                <option value="TEACHING_ONLY">
                  Faculty & Teaching Staff Only
                </option>
                <option value="NON_TEACHING_ONLY">
                  Non-Teaching Staff Only
                </option>
                <option value="DEPARTMENT">Specific Department</option>
              </select>
            </div>

            {createForm.targetAudience === 'DEPARTMENT' && (
              <div>
                <label
                  htmlFor="circulars-field-5"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Department ID
                </label>
                <input
                  id="circulars-field-5"
                  type="number"
                  placeholder="Enter Department ID (e.g. 1 for CSE)"
                  value={createForm.targetDepartmentId}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      targetDepartmentId: e.target.value,
                    })
                  }
                  required
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="circulars-field-6"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Circular Content / Body
              </label>
              <textarea
                id="circulars-field-6"
                placeholder="Draft the official notification details..."
                rows={5}
                value={createForm.content}
                onChange={(e) =>
                  setCreateForm({ ...createForm, content: e.target.value })
                }
                required
                className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="circulars-field-7"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Optional Document Attachment URL
              </label>
              <input
                id="circulars-field-7"
                type="text"
                placeholder="https://... or /uploads/documents/..."
                value={createForm.attachmentUrl}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    attachmentUrl: e.target.value,
                  })
                }
                className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-3.5 py-2 text-sm rounded-lg border hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionPending}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                Publish Notice
              </button>
            </div>
          </form>
        </WorkflowDialog>
      )}
    </div>
  );
}
