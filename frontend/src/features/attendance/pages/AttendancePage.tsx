import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageTransition } from '@/components/shared/PageTransition';
import { MetricCard } from '@/components/shared/MetricCard';
import { StatusBadge, type Status } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import { Download, FilterX, Building, Inbox, Fingerprint } from 'lucide-react';
import { toast } from 'sonner';
import { useCan, useScope } from '@/features/auth/hooks/useCan';
import { listDepartments } from '@/features/departments/api/departments';
import {
  ATTENDANCE_STATUS_MAP,
  listAttendance,
  listAttendanceCorrections,
  type AttendanceRecord,
} from '../api/attendance';
import {
  attendanceWeek,
  collectAttendancePages,
  summarizeAttendance,
} from '../api/attendance-summary';
import { PunchCard } from '../components/PunchCard';
import { CorrectionsQueueDrawer } from '../components/CorrectionsQueueDrawer';
import { BiometricSyncModal } from '../components/BiometricSyncModal';

export default function AttendancePage() {
  const can = useCan();
  const campusScope = useScope()('attendance.read') === 'all';
  const canApprove = can('attendance_correction.approve');
  const canRecord = can('attendance.record');
  const [departmentFilter, setSelectedDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [queueOpen, setQueueOpen] = useState(false);
  const [biometricModalOpen, setBiometricModalOpen] = useState(false);

  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: listDepartments,
    enabled: campusScope,
  });
  const departmentId =
    !campusScope || departmentFilter === 'ALL'
      ? undefined
      : Number(departmentFilter);
  const day = useQuery({
    queryKey: ['attendance', 'list', selectedDate, departmentId],
    queryFn: ({ signal }) =>
      collectAttendancePages(
        (page) =>
          listAttendance({
            date: selectedDate,
            departmentId,
            page,
            limit: 200,
          }),
        signal,
      ),
  });
  const week = attendanceWeek(selectedDate);
  const trend = useQuery({
    queryKey: ['attendance', 'week', week[0], departmentId],
    queryFn: ({ signal }) =>
      collectAttendancePages(
        (page) =>
          listAttendance({
            startDate: week[0],
            endDate: week[6],
            departmentId,
            page,
            limit: 200,
          }),
        signal,
      ),
  });
  const corrections = useQuery({
    queryKey: ['attendance', 'corrections', 'pending'],
    queryFn: () => listAttendanceCorrections({ status: 'PENDING', limit: 1 }),
    enabled: canApprove,
  });
  const pendingCount = corrections.data?.meta.total ?? 0;

  const rawRecords = day.data ?? [];
  const filteredRecords = rawRecords.filter(
    (row) =>
      statusFilter === 'ALL' ||
      ATTENDANCE_STATUS_MAP[row.status] === statusFilter,
  );
  const metrics = day.data ? summarizeAttendance(rawRecords) : undefined;
  const trendRows = new Map<string, AttendanceRecord[]>();
  for (const row of trend.data ?? []) {
    const date = row.date.slice(0, 10);
    const records = trendRows.get(date);
    if (records) records.push(row);
    else trendRows.set(date, [row]);
  }
  const trendData = week.map((date) => {
    const rows = trendRows.get(date);
    const summary = rows ? summarizeAttendance(rows) : undefined;
    return {
      date: date.slice(5),
      Present: summary?.present ?? null,
      Leave: summary?.onLeave ?? null,
      Absent: summary?.absent ?? null,
    };
  });
  const departmentRecords = new Map<string, AttendanceRecord[]>();
  for (const row of rawRecords) {
    const { code } = row.employee.department;
    const records = departmentRecords.get(code);
    if (records) records.push(row);
    else departmentRecords.set(code, [row]);
  }

  const formatTime = (iso?: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const calculateHours = (
    checkIn?: string | null,
    checkOut?: string | null,
  ) => {
    if (!checkIn || !checkOut) return '—';
    const diff =
      (new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 3600000;
    return `${Math.max(0, diff).toFixed(1)} hrs`;
  };

  const handleExport = () => {
    if (filteredRecords.length === 0) {
      toast.info('No attendance records available to export for this date.');
      return;
    }
    const headers = [
      'Employee Code',
      'Name',
      'Department',
      'Date',
      'Check In',
      'Check Out',
      'Status',
      'Gateway',
    ];
    const rows = filteredRecords.map((r) => [
      r.employee.employeeCode,
      `${r.employee.firstName} ${r.employee.lastName}`,
      r.employee.department.code,
      r.date.split('T')[0],
      r.checkIn ? new Date(r.checkIn).toLocaleTimeString() : 'N/A',
      r.checkOut ? new Date(r.checkOut).toLocaleTimeString() : 'N/A',
      r.status,
      r.source,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => {
            const safe = /^[=+@\-\t\r]/.test(value) ? `'${value}` : value;
            return `"${safe.replaceAll('"', '""')}"`;
          })
          .join(','),
      )
      .join('\r\n');
    const encodedUri = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `JCET_Attendance_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(encodedUri), 1000);
    toast.success('Attendance CSV download started.');
  };

  return (
    <PageTransition>
      <PageHeader
        title="Attendance Management"
        description="Daily biometric verification, punch logs, and departmental attendance monitoring."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canRecord && (
              <Button
                variant="outline"
                onClick={() => setBiometricModalOpen(true)}
                className="border-emerald-600/30 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
              >
                <Fingerprint className="mr-2 h-4 w-4 text-emerald-600" />
                Biometric Sync
              </Button>
            )}
            {canApprove && (
              <Button
                variant={pendingCount > 0 ? 'default' : 'outline'}
                onClick={() => setQueueOpen(true)}
                className="relative"
              >
                <Inbox className="mr-2 h-4 w-4" />
                Corrections Queue
                {pendingCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-2 bg-amber-400 text-black px-1.5 py-0 text-xs"
                  >
                    {pendingCount}
                  </Badge>
                )}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={handleExport}
              disabled={day.isPending || !day.data}
            >
              <Download className="mr-2 h-4 w-4" />
              Export Day Log
            </Button>
          </div>
        }
      />

      {/* Self Punch Card Component */}
      <div className="mb-6">
        <PunchCard />
      </div>

      {day.isPending && (
        <p role="status">Loading attendance for {selectedDate}…</p>
      )}
      {day.isError && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-2">
          {day.data
            ? 'Showing previously loaded attendance. Refresh failed.'
            : 'Attendance could not be loaded.'}
          <Button variant="outline" onClick={() => void day.refetch()}>
            Retry attendance
          </Button>
        </div>
      )}
      {corrections.isError && (
        <p role="status">
          The corrections count is unavailable. Open the queue to retry.
        </p>
      )}

      {/* Summary Cards */}
      <section
        aria-label="Attendance key metrics"
        className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <MetricCard
          label="Present"
          value={metrics?.present ?? '—'}
          detail="Includes late arrivals"
        />
        <MetricCard
          label="Absent"
          value={metrics?.absent ?? '—'}
          detail="Recorded as absent"
        />
        <MetricCard
          label="On Leave"
          value={metrics?.onLeave ?? '—'}
          detail="Recorded as on leave"
        />
        <MetricCard
          label="Late Arrivals"
          value={metrics?.late ?? '—'}
          detail="Checked in after grace period"
        />
        <MetricCard
          label="Attendance Rate"
          value={metrics?.rate == null ? '—' : `${metrics.rate}%`}
          detail="From records for the selected day and department"
        />
      </section>

      {/* Grid: Trend Chart & Department Attendance */}
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        {/* Monthly Trend Chart */}
        <div className="rounded-xl border bg-card p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-foreground">
                Weekly Attendance Pattern
              </h3>
              <p className="text-xs text-muted-foreground">
                Recorded attendance in the selected week
              </p>
            </div>
            <Badge variant="outline">
              {week[0]} to {week[6]}
            </Badge>
          </div>
          {trend.isPending ? (
            <p role="status">Loading attendance trend…</p>
          ) : !trend.data?.length ? (
            <div role={trend.isError ? 'alert' : 'status'}>
              {trend.isError
                ? 'Weekly attendance is unavailable.'
                : 'No attendance records for this week.'}
              {trend.isError && (
                <Button onClick={() => void trend.refetch()}>
                  Retry trend
                </Button>
              )}
            </div>
          ) : (
            <>
              {trend.isError && (
                <p role="status">
                  Showing the last loaded trend.{' '}
                  <Button variant="ghost" onClick={() => void trend.refetch()}>
                    Retry trend
                  </Button>
                </p>
              )}
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={trendData}
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      opacity={0.3}
                    />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        backgroundColor: 'var(--popover)',
                        borderColor: 'var(--border)',
                        fontSize: '12px',
                      }}
                    />
                    <Legend
                      iconType="circle"
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                    <Bar
                      dataKey="Present"
                      fill="var(--brand-blue)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Leave"
                      fill="var(--warning)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Absent"
                      fill="var(--error)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>

        {/* Department Attendance Compact Section */}
        <div className="rounded-xl border bg-card p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-foreground">
              Attendance by department
            </h3>
            <Building className="h-4 w-4 text-muted-foreground" />
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            Rates over records for the selected date
          </p>
          <div className="space-y-3.5">
            {Array.from(departmentRecords).map(([code, rows]) => (
              <div
                key={code}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span>{rows[0].employee.department.name}</span>
                <strong className="tabular-nums">
                  {summarizeAttendance(rows).rate}%
                </strong>
              </div>
            ))}
            {departmentRecords.size === 0 && (
              <p className="text-sm text-muted-foreground">
                {day.data
                  ? 'No department attendance recorded for this date.'
                  : 'Department attendance unavailable.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Attendance Table Filter Bar */}
      <div className="mb-4 rounded-xl border bg-card p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Filter Log:
            </span>
            {campusScope && (
              <Select
                value={departmentFilter}
                onValueChange={setSelectedDeptFilter}
              >
                <SelectTrigger
                  className="w-[180px] max-w-full text-xs"
                  aria-label="Department"
                >
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Available departments</SelectItem>
                  {departments.data?.map(({ id, name }) => (
                    <SelectItem key={id} value={String(id)}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger
                className="w-[130px] max-w-full text-xs"
                aria-label="Attendance status"
              >
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="Present">Present</SelectItem>
                <SelectItem value="Late">Late</SelectItem>
                <SelectItem value="On Leave">On Leave</SelectItem>
                <SelectItem value="Half Day">Half Day</SelectItem>
                <SelectItem value="Absent">Absent</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <label htmlFor="attendance-date" className="sr-only">
                Attendance date
              </label>
              <input
                id="attendance-date"
                type="date"
                required
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-xs shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            {(departmentFilter !== 'ALL' ||
              statusFilter !== 'ALL' ||
              selectedDate !== todayIso) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedDeptFilter('ALL');
                  setStatusFilter('ALL');
                  setSelectedDate(todayIso);
                }}
                className="h-9 px-2 text-xs"
              >
                <FilterX className="mr-1 h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>

          <div className="text-xs text-muted-foreground">
            {day.data ? (
              <>
                Showing <b>{filteredRecords.length}</b> records for{' '}
                {selectedDate}
              </>
            ) : (
              'Attendance records unavailable.'
            )}
          </div>
        </div>
      </div>

      {/* Attendance Log Table */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div
          className="min-w-0 max-w-full overflow-x-auto"
          role="region"
          aria-label="Attendance records"
          tabIndex={0}
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Check-in</th>
                <th className="px-4 py-3">Check-out</th>
                <th className="px-4 py-3">Working Hours</th>
                <th className="px-4 py-3">Source Gateway</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {day.isPending ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-sm text-muted-foreground"
                  >
                    Loading verified punch logs...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    {day.isError && !day.data
                      ? 'Records unavailable. Retry attendance above.'
                      : `No records match the filters for ${selectedDate}.`}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((item: AttendanceRecord) => {
                  const emp = item.employee;
                  const initials =
                    `${emp.firstName[0] || ''}${emp.lastName[0] || ''}`.toUpperCase();
                  const mappedStatus: Status =
                    item.status === 'PRESENT'
                      ? 'Present'
                      : item.status === 'LATE'
                        ? 'Late'
                        : item.status === 'HALF_DAY'
                          ? 'Half Day'
                          : item.status === 'ON_LEAVE'
                            ? 'On Leave'
                            : 'Absent';

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-semibold text-foreground">
                              {emp.firstName} {emp.lastName}
                            </div>
                            <div className="text-xs font-mono text-muted-foreground">
                              {emp.employeeCode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="text-xs">
                          {emp.department.code}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {formatTime(item.checkIn)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {formatTime(item.checkOut)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {calculateHours(item.checkIn, item.checkOut)}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <Badge
                          variant="secondary"
                          className="text-[10px] font-mono"
                        >
                          {item.source}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={mappedStatus} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Corrections Queue Drawer for HOD / HR */}
      {canApprove && (
        <CorrectionsQueueDrawer open={queueOpen} onOpenChange={setQueueOpen} />
      )}

      {/* Biometric Machine Sync & Devices Modal */}
      {canRecord && (
        <BiometricSyncModal
          open={biometricModalOpen}
          onOpenChange={setBiometricModalOpen}
        />
      )}
    </PageTransition>
  );
}
