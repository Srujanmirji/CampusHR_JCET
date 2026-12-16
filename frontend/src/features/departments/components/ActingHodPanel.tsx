import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, ShieldAlert, UserCheck } from 'lucide-react';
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
import { useCan } from '@/features/auth/hooks/useCan';
import { listEmployees } from '@/features/employees/api/employees';
import { ApiError, apiRequest } from '@/services/api';
import type { Department } from '../api/departments';

interface DelegationRow {
  id: string;
  departmentId: number;
  startDate: string;
  endDate: string;
  reason: string | null;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
  department: { id: number; code: string; name: string };
  hodEmployee: { firstName: string; lastName: string };
  actingEmployee: { firstName: string; lastName: string; employeeCode: string };
}

export function ActingHodPanel({ departments }: { departments: Department[] }) {
  const can = useCan();
  const canDelegate = can('substitution.assign');
  const queryClient = useQueryClient();

  const [open, setOpen] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [actingEmployeeId, setActingEmployeeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const query = useQuery({
    queryKey: ['acting-hod'],
    queryFn: async () =>
      ((await apiRequest('/acting-hod')) as { data: DelegationRow[] }).data,
  });

  const deptFaculty = useQuery({
    queryKey: ['employees', 'acting-hod-candidates', departmentId],
    queryFn: () =>
      listEmployees({
        departmentId: Number(departmentId),
        status: 'ACTIVE',
        page: 1,
        pageSize: 100,
      }),
    enabled: open && Boolean(departmentId),
  });

  const create = useMutation({
    mutationFn: () =>
      apiRequest('/acting-hod', {
        method: 'POST',
        body: {
          departmentId: Number(departmentId),
          actingEmployeeId,
          startDate,
          endDate,
          reason: reason.trim() || undefined,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['acting-hod'] });
      toast.success('Acting HOD delegation created.');
      setOpen(false);
      setDepartmentId('');
      setActingEmployeeId('');
      setStartDate('');
      setEndDate('');
      setReason('');
      setError('');
    },
    onError: (err) => {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not create Acting HOD delegation.',
      );
    },
  });

  const revoke = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/acting-hod/${id}/revoke`, { method: 'PATCH' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['acting-hod'] });
      toast.success('Acting HOD delegation ended.');
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!departmentId || !actingEmployeeId || !startDate || !endDate) {
      setError('Select department, acting faculty, and date range.');
      return;
    }
    if (endDate < startDate) {
      setError('End date must be on or after start date.');
      return;
    }
    setError('');
    create.mutate();
  }

  const rows = query.data ?? [];

  return (
    <section className="mt-6 flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <UserCheck className="size-4 text-primary" />
            Acting HOD Delegations
          </h3>
          <p className="text-xs text-muted-foreground">
            Designate a temporary Acting HOD when a department head is on leave
            or official duty.
          </p>
        </div>
        {canDelegate && (
          <Button type="button" size="sm" onClick={() => setOpen(true)}>
            Delegate Acting HOD
          </Button>
        )}
      </div>

      {query.isLoading ? (
        <Skeleton className="h-20 w-full rounded-lg" />
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No Acting HOD delegations recorded.
        </p>
      ) : (
        <div className="flex flex-col divide-y rounded-lg border">
          {rows.map((row) => (
            <div
              key={row.id}
              className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={row.status === 'ACTIVE' ? 'default' : 'secondary'}
                  >
                    {row.status}
                  </Badge>
                  <span className="font-semibold text-foreground">
                    {row.department.code} — {row.actingEmployee.firstName}{' '}
                    {row.actingEmployee.lastName}
                  </span>
                  <span className="text-muted-foreground">
                    ({row.startDate.slice(0, 10)} to {row.endDate.slice(0, 10)})
                  </span>
                </div>
                {row.reason && (
                  <p className="mt-1 text-muted-foreground">{row.reason}</p>
                )}
              </div>
              {canDelegate && row.status === 'ACTIVE' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => revoke.mutate(row.id)}
                >
                  <ShieldAlert className="size-3.5" />
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Designate Acting HOD</DialogTitle>
            <DialogDescription>
              Assign a senior faculty member from the same department as Acting
              HOD for the selected dates.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="ahod-dept">Department</FieldLabel>
              <Select
                value={departmentId}
                onValueChange={(v) => {
                  setDepartmentId(v);
                  setActingEmployeeId('');
                }}
              >
                <SelectTrigger id="ahod-dept">
                  <SelectValue placeholder="Choose department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>
                      {d.code} — {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="ahod-emp">Acting HOD Faculty</FieldLabel>
              <Select
                value={actingEmployeeId}
                onValueChange={setActingEmployeeId}
                disabled={!departmentId}
              >
                <SelectTrigger id="ahod-emp">
                  <SelectValue placeholder="Choose faculty member" />
                </SelectTrigger>
                <SelectContent>
                  {(deptFaculty.data?.data ?? []).map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.firstName} {emp.lastName} ({emp.employeeCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="ahod-start">Start Date</FieldLabel>
                <Input
                  id="ahod-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="ahod-end">End Date</FieldLabel>
                <Input
                  id="ahod-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="ahod-reason">Reason (Optional)</FieldLabel>
              <Textarea
                id="ahod-reason"
                rows={2}
                placeholder="e.g., HOD on leave / VTU valuation duty"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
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
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending && (
                  <LoaderCircle className="size-4 animate-spin" />
                )}
                Assign Acting HOD
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
