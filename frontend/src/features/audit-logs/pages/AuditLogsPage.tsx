import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageTransition } from '@/components/shared/PageTransition';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest } from '@/services/api';

interface AuditLogItem {
  id: string;
  actorUserId: string | null;
  actorName: string;
  actorEmail: string | null;
  action: string;
  resource: string;
  resourceId: string;
  beforeJson: unknown;
  afterJson: unknown;
  ip: string | null;
  createdAt: string;
}

interface AuditLogsResponse {
  data: AuditLogItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    resources: string[];
  };
}

export default function AuditLogsPage() {
  const [resource, setResource] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['audit-logs', { resource, search, page }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (resource !== 'ALL') params.set('resource', resource);
      if (search.trim()) params.set('search', search.trim());
      params.set('page', String(page));
      params.set('limit', '40');
      return (await apiRequest(
        `/audit-logs?${params.toString()}`,
      )) as AuditLogsResponse;
    },
  });

  async function handleExportCsv() {
    try {
      const params = new URLSearchParams({ format: 'csv' });
      if (resource !== 'ALL') params.set('resource', resource);
      if (search.trim()) params.set('search', search.trim());
      const blob = (await apiRequest(`/audit-logs?${params.toString()}`, {
        responseType: 'blob',
      })) as Blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'campushr-audit-logs.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Could not export audit logs.');
    }
  }

  const items = query.data?.data ?? [];
  const meta = query.data?.meta;

  return (
    <PageTransition>
      <PageHeader
        title="Audit trail"
        description="Chronological log of administrative, HR, leave, and configuration actions."
        action={
          <Button variant="outline" onClick={() => void handleExportCsv()}>
            <Download />
            Export CSV
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search audit logs"
            placeholder="Filter by action, resource, or record ID…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={resource}
          onValueChange={(v) => {
            setResource(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-48" aria-label="Filter by resource">
            <SelectValue placeholder="All resources" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All resources</SelectItem>
            {(meta?.resources ?? []).map((res) => (
              <SelectItem key={res} value={res}>
                {res}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {query.isLoading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
      ) : query.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          Could not load audit logs.
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching audit events"
          description="Clear the search text or select All resources to view recorded events."
        />
      ) : (
        <Card className="divide-y overflow-hidden py-0">
          {items.map((item) => {
            const expanded = expandedId === item.id;
            const hasPayload = Boolean(item.beforeJson || item.afterJson);
            return (
              <div key={item.id} className="px-4 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{item.action}</Badge>
                    <span className="text-xs font-medium text-foreground">
                      {item.resource}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.resourceId}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {new Date(item.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {item.actorName}
                    {item.actorEmail ? ` · ${item.actorEmail}` : ''}
                    {item.ip ? ` · ${item.ip}` : ''}
                  </span>
                  {hasPayload && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setExpandedId(expanded ? null : item.id)
                      }
                    >
                      {expanded ? 'Hide payload' : 'Inspect payload'}
                    </Button>
                  )}
                </div>
                {expanded && hasPayload && (
                  <pre className="mt-2 max-h-60 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-[11px] text-foreground">
                    {JSON.stringify(
                      { before: item.beforeJson, after: item.afterJson },
                      null,
                      2,
                    )}
                  </pre>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {meta && meta.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground tabular-nums">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.total} events)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
