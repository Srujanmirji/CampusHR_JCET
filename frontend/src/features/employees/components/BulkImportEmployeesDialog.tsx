import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, LoaderCircle, Upload } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { ApiError, apiRequest } from '@/services/api';

interface BulkResult {
  dryRun: boolean;
  totalRows: number;
  validOrCreatedCount: number;
  skippedCount: number;
  errorCount: number;
  results: Array<{
    rowNumber: number;
    employeeCode: string;
    email: string;
    status: 'VALID' | 'CREATED' | 'SKIPPED_DUPLICATE' | 'ERROR';
    message: string;
  }>;
}

const SAMPLE_CSV = [
  'employeeCode,biometricPin,firstName,lastName,email,phone,departmentCode,designationName,employmentType,joiningDate,highestQualification,probationEndDate,contractEndDate,retirementDate',
  'JCET-CSE-101,101,Asha,Kulkarni,asha.kulkarni@jcethbl.edu.in,9845012345,CSE,Assistant Professor,PROBATIONARY,2026-08-01,M.Tech,2027-08-01,,',
  'JCET-ECE-102,102,Raghavendra,Patil,raghavendra.patil@jcethbl.edu.in,9845098765,ECE,Associate Professor,PERMANENT,2026-08-01,Ph.D,,,2045-05-31',
].join('\n');

function parseCsvText(text: string): Record<string, string>[] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0]!.split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (values[i] !== undefined && values[i] !== '') row[h] = values[i]!;
    });
    return row;
  });
}

export function BulkImportEmployeesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [preview, setPreview] = useState<BulkResult | null>(null);
  const [error, setError] = useState('');

  const runImport = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const res = (await apiRequest('/employees/bulk-import', {
        method: 'POST',
        body: { dryRun, rows },
      })) as { data: BulkResult };
      return res.data;
    },
    onSuccess: (data) => {
      setPreview(data);
      setError('');
      if (!data.dryRun) {
        void queryClient.invalidateQueries({ queryKey: ['employees'] });
        toast.success(
          `Imported ${data.validOrCreatedCount} employees (${data.skippedCount} duplicates skipped).`,
        );
      }
    },
    onError: (err) => {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Bulk import failed. Check your CSV format.',
      );
    },
  });

  function downloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'campushr-employees-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk Import Employees (CSV)</DialogTitle>
          <DialogDescription>
            Upload a CSV file, run a dry-run validation check, and import valid
            staff records in one batch.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3 text-xs">
            <span>Need the exact column headers?</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={downloadTemplate}
            >
              <Download className="size-3.5" />
              Download Template CSV
            </Button>
          </div>

          <Input
            type="file"
            accept=".csv,text/csv"
            aria-label="Choose employee CSV file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const text = await file.text();
              const parsed = parseCsvText(text);
              setRows(parsed);
              setPreview(null);
              setError(
                parsed.length === 0 ? 'No data rows found in CSV file.' : '',
              );
            }}
          />

          {rows.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Loaded <strong>{rows.length}</strong> rows from CSV. Run
              validation before importing.
            </p>
          )}

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          {preview && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="secondary">
                  {preview.dryRun ? 'Ready' : 'Created'}:{' '}
                  {preview.validOrCreatedCount}
                </Badge>
                <Badge variant="outline">
                  Duplicates skipped: {preview.skippedCount}
                </Badge>
                <Badge
                  variant={preview.errorCount > 0 ? 'destructive' : 'outline'}
                >
                  Errors: {preview.errorCount}
                </Badge>
              </div>
              <div className="max-h-56 overflow-y-auto rounded-lg border divide-y text-xs">
                {preview.results.map((r) => (
                  <div
                    key={`${r.rowNumber}-${r.employeeCode}`}
                    className="flex items-center justify-between gap-2 p-2"
                  >
                    <span className="font-mono">
                      Row {r.rowNumber}: {r.employeeCode || '—'}
                    </span>
                    <span className="flex-1 truncate text-muted-foreground">
                      {r.message}
                    </span>
                    <Badge
                      variant={
                        r.status === 'ERROR' ? 'destructive' : 'secondary'
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={rows.length === 0 || runImport.isPending}
            onClick={() => runImport.mutate(true)}
          >
            {runImport.isPending && (
              <LoaderCircle className="size-4 animate-spin" />
            )}
            Validate Preview
          </Button>
          <Button
            type="button"
            disabled={
              !preview ||
              !preview.dryRun ||
              preview.validOrCreatedCount === 0 ||
              runImport.isPending
            }
            onClick={() => runImport.mutate(false)}
          >
            <Upload className="size-4" />
            Import {preview?.dryRun ? preview.validOrCreatedCount : 0} Valid
            Rows
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
