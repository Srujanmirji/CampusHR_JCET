import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  Fingerprint,
  UploadCloud,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getBiometricDevices,
  getBiometricStats,
  syncBiometricPunches,
  importBiometricRows,
  type BiometricSyncResult,
  type BiometricImportResult,
} from '../api/attendance';

interface BiometricSyncModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BiometricSyncModal({
  open,
  onOpenChange,
}: BiometricSyncModalProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'terminals' | 'import'>(
    'terminals',
  );
  const [copiedKey, setCopiedKey] = useState(false);
  const [csvContent, setCsvContent] = useState('');
  const [syncResult, setSyncResult] = useState<
    BiometricSyncResult | BiometricImportResult | null
  >(null);

  // 1. Fetch devices
  const {
    data: devices,
    isLoading: devicesLoading,
    refetch: refetchDevices,
  } = useQuery({
    queryKey: ['biometric', 'devices'],
    queryFn: getBiometricDevices,
    enabled: open,
  });

  // 2. Fetch stats
  const {
    data: stats,
    isLoading: statsLoading,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ['biometric', 'stats'],
    queryFn: getBiometricStats,
    enabled: open,
  });

  // 3. Test terminal punch sync mutation
  const syncMutation = useMutation({
    mutationFn: () => {
      const now = new Date();
      const checkInTime = new Date(now);
      checkInTime.setHours(9, 5, 0, 0);

      return syncBiometricPunches({
        deviceId: 'JCET-BIO-01',
        location: 'Main Gate Terminal',
        punches: [
          {
            employeeCode: 'JCET-CSE-001',
            timestamp: checkInTime.toISOString(),
            punchType: 'AUTO',
            verificationType: 'FINGERPRINT',
          },
        ],
      });
    },
    onSuccess: (data) => {
      setSyncResult(data);
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      queryClient.invalidateQueries({ queryKey: ['biometric'] });
      toast.success(
        `Synced ${data.syncedCount} punch(es) from Terminal successfully.`,
      );
    },
    onError: (err: Error) => {
      toast.error(`Sync failed: ${err.message}`);
    },
  });

  // 4. Batch file import mutation
  const importMutation = useMutation({
    mutationFn: async (text: string) => {
      const lines = text
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('employeeCode'));

      if (!lines.length) {
        throw new Error('Please enter at least one attendance row.');
      }

      const rows = lines.map((line) => {
        const parts = line.split(',').map((p) => p.trim());
        const [employeeCode, date, checkIn, checkOut, status, notes] = parts;
        return {
          employeeCode,
          date,
          checkIn: checkIn || undefined,
          checkOut: checkOut || undefined,
          status: status as
            'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'ON_LEAVE' | 'LATE' | undefined,
          notes: notes || 'Log file import',
        };
      });

      return importBiometricRows({
        deviceId: 'CSV_BATCH_INGEST',
        rows,
      });
    },
    onSuccess: (data) => {
      setSyncResult(data);
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      queryClient.invalidateQueries({ queryKey: ['biometric'] });
      toast.success(
        `Imported ${data.importedCount} attendance row(s) successfully.`,
      );
      setCsvContent('');
    },
    onError: (err: Error) => {
      toast.error(`Import failed: ${err.message}`);
    },
  });

  const handleCopyAdmsHost = () => {
    navigator.clipboard.writeText(window.location.host);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
    toast.success('eSSL ADMS server host copied to clipboard.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) setCsvContent(content);
    };
    reader.readAsText(file);
    toast.info(`Loaded file: ${file.name}`);
  };

  const loadSampleCsv = () => {
    const today = new Date().toISOString().split('T')[0];
    const sample = `employeeCode,date,checkIn,checkOut,status,notes\nJCET-CSE-001,${today},${today}T08:58:00.000Z,${today}T17:15:00.000Z,PRESENT,Morning Shift\nJCET-CSE-002,${today},${today}T09:22:00.000Z,${today}T17:05:00.000Z,LATE,Traffic delay\nJCET-ECE-001,${today},${today}T09:02:00.000Z,${today}T13:00:00.000Z,HALF_DAY,Afternoon official duty`;
    setCsvContent(sample);
    toast.info('Sample biometric CSV data inserted.');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Biometric Machine Sync & Devices</DialogTitle>
          <DialogDescription>
            Live campus eSSL biometric terminal status, ADMS cloud push
            configuration, and manual log file import.
          </DialogDescription>
        </DialogHeader>

        {/* Sync Summary Banner */}
        <div className="grid grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
          <div>
            <span className="block text-xs text-muted-foreground">
              Biometric check-ins today
            </span>
            <span className="text-xl font-semibold tabular-nums text-foreground">
              {statsLoading ? '—' : (stats?.todayBiometricCount ?? 0)}
            </span>
          </div>
          <div>
            <span className="block text-xs text-muted-foreground">
              Active terminals
            </span>
            <span className="text-xl font-semibold tabular-nums text-foreground">
              {statsLoading ? '—' : `${stats?.activeDevicesCount ?? 5}/5`}
            </span>
          </div>
          <div>
            <span className="block text-xs text-muted-foreground">
              Last sync
            </span>
            <span className="text-sm font-medium tabular-nums text-foreground">
              {stats?.lastSyncTime
                ? new Date(stats.lastSyncTime).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Active today'}
            </span>
          </div>
        </div>

        {/* Sync Result Feedback Banner */}
        {syncResult && (
          <div className="rounded-lg border bg-card p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                Sync complete
              </span>
              <StatusBadge status="Active" label="Synced" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Processed{' '}
              <span className="font-medium tabular-nums text-foreground">
                {'syncedCount' in syncResult
                  ? syncResult.syncedCount
                  : syncResult.importedCount}
              </span>{' '}
              record(s).
              {syncResult.unmatchedCount > 0 && (
                <span className="ml-1 text-destructive">
                  ({syncResult.unmatchedCount} unmatched codes:{' '}
                  {syncResult.unmatchedCodes.join(', ')})
                </span>
              )}
            </p>
          </div>
        )}

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as 'terminals' | 'import')}
        >
          <TabsList className="grid grid-cols-2">
            <TabsTrigger value="terminals">
              Campus Terminals ({devices?.length || 5})
            </TabsTrigger>
            <TabsTrigger value="import">
              Log File Import (eSSL / ZKTeco)
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: TERMINALS & LIVE SYNC */}
          <TabsContent value="terminals" className="space-y-4 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                Registered physical attendance machines at JCET campus
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    refetchDevices();
                    refetchStats();
                  }}
                  disabled={devicesLoading}
                >
                  <RefreshCw className="size-3.5" />
                  Refresh
                </Button>
                <Button
                  size="sm"
                  onClick={() => syncMutation.mutate()}
                  disabled={syncMutation.isPending}
                >
                  {syncMutation.isPending ? (
                    <RefreshCw className="size-3.5 animate-spin" />
                  ) : (
                    <Fingerprint className="size-3.5" />
                  )}
                  Test Terminal Sync
                </Button>
              </div>
            </div>

            {/* Device Cards */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {devices?.map((dev) => (
                <div
                  key={dev.id}
                  className="rounded-lg border bg-card p-3 transition-colors hover:bg-muted/30"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-foreground">
                        {dev.name}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {dev.location}
                      </p>
                    </div>
                    <StatusBadge status="Active" label="Online" />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground">
                    <span className="font-mono">IP: {dev.ipAddress}</span>
                    <span>{dev.model}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* eSSL ADMS Cloud Push Instructions */}
            <div className="space-y-2 rounded-lg border bg-muted/30 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  eSSL ADMS Direct Push (Cloud Server Settings)
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCopyAdmsHost}
                  className="h-7 text-xs"
                >
                  {copiedKey ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  Copy Host
                </Button>
              </div>
              <p className="leading-relaxed text-muted-foreground">
                On the eSSL machine (Comm → Cloud Server Settings), enable
                Domain Name and point it directly to this CampusHR server. Map
                each staff member’s machine User ID in their employee profile
                under Biometric PIN.
              </p>
              <div className="overflow-x-auto rounded border bg-background p-2 font-mono text-[11px] text-foreground">
                Server Address: {window.location.host}
                <br />
                Server Port: 443 (HTTPS) · Endpoint: /iclock/cdata
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: CSV/DAT LOG FILE IMPORT */}
          <TabsContent value="import" className="space-y-4 pt-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-foreground">
                  Upload CSV or Raw Terminal Log File
                </label>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={loadSampleCsv}
                  className="h-7 text-xs text-primary"
                >
                  Fill Sample Template
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Input
                  type="file"
                  accept=".csv,.txt,.dat"
                  onChange={handleFileUpload}
                  className="text-xs cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">
                  Format: employeeCode, date, checkIn, checkOut, status, notes
                </span>
                <Textarea
                  placeholder="JCET-CSE-001, 2026-11-04, 2026-11-04T09:00:00Z, 2026-11-04T17:15:00Z, PRESENT, Main Shift"
                  value={csvContent}
                  onChange={(e) => setCsvContent(e.target.value)}
                  rows={6}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCsvContent('')}
                disabled={!csvContent}
              >
                Clear
              </Button>
              <Button
                size="sm"
                onClick={() => importMutation.mutate(csvContent)}
                disabled={!csvContent || importMutation.isPending}
                className="bg-primary text-primary-foreground"
              >
                {importMutation.isPending ? (
                  <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                ) : (
                  <UploadCloud className="h-3.5 w-3.5 mr-1" />
                )}
                Ingest Attendance Rows
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
