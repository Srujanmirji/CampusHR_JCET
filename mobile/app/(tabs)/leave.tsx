import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { useLocalSearchParams, usePathname } from 'expo-router';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import {
  FacultyInitials,
  LeaveStatus,
  LeaveTypeBadge,
  OfficialDutyBadge,
  getLeaveBadgeTheme,
  leaveDates,
} from '../../components/leave/LeavePresentation';
import { Input } from '../../components/ui/Input';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { LeaveApplyModal } from '../../components/leave/LeaveApplyModal';
import { LeaveDecisionModal } from '../../components/leave/LeaveDecisionModal';
import { useAuth } from '../../lib/auth-context';
import { Alert } from '../../lib/dialogs';
import { canReadHome, campusClock, homeUnavailable } from '../../lib/home-api';
import { isExecutiveRole, isHod } from '../../lib/roles';
import { getSession } from '../../lib/session';
import {
  fetchOnDutyRequests,
  reviewOnDuty,
  type MobileOnDutyRequest,
} from '../../lib/on-duty-api';
import {
  cancelLeaveRequest,
  getLeaveBalances,
  getLeaveRequests,
  getLeaveRequest,
  getLeaveTypes,
  uncertainLeaveWrite,
  type LeaveRequestDto,
} from '../../lib/leave-api';
import {
  getDepartmentAttendanceCorrections,
  reviewAttendanceCorrection,
  type Correction,
} from '../../lib/attendance-api';
import { CoveragePanel } from '../../components/substitution/CoveragePanel';
import { coverageUnavailable } from '../../lib/substitution-api';
import { WebTopbar } from '../../components/layout/WebTopbar';
import { WebPageHeader } from '../../components/shared/WebPageHeader';
import { theme } from '../../lib/theme';

export default function LeaveScreen() {
  const { user, accessToken } = useAuth();
  return (
    <LeaveRecords
      key={user?.id ?? 'signed-out'}
      user={user}
      token={accessToken}
    />
  );
}

function LeaveRecords({
  user,
  token,
}: {
  user: ReturnType<typeof useAuth>['user'];
  token: string | null;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const [showYear, setShowYear] = useState(false);
  const [search, setSearch] = useState('');
  const client = useQueryClient();
  const path = usePathname();
  const params = useLocalSearchParams<{ personal?: string; category?: string }>();
  const inApprovals = path.endsWith('/approvals');
  const unavailable = homeUnavailable(user, token, 'leave.read');
  const live = !!user && !!token && !token.startsWith('demo-');
  const hodApprover = live && isHod(user) && user.departmentId !== null;
  const executiveApprover = live && isExecutiveRole(user);
  const canApproveCorrections =
    live && canReadHome(user, 'attendance_correction.approve');
  const approvals =
    live &&
    (hodApprover || executiveApprover) &&
    (canReadHome(user, 'leave.approve') ||
      canReadHome(user, 'on_duty.approve'));
  const [tab, setTab] = useState<'mine' | 'approvals' | 'coverage'>(
    inApprovals && approvals && params.personal !== '1' ? 'approvals' : 'mine',
  );
  const canCover = !coverageUnavailable(user, token);
  const initialCategory =
    params.category === 'ATTENDANCE' || params.category === 'OOD'
      ? params.category
      : 'LEAVE';
  const [approvalCategory, setApprovalCategory] = useState<
    'LEAVE' | 'ATTENDANCE' | 'OOD'
  >(initialCategory);

  useEffect(() => {
    if (
      params.category === 'LEAVE' ||
      params.category === 'ATTENDANCE' ||
      params.category === 'OOD'
    ) {
      setApprovalCategory(params.category);
    }
  }, [params.category]);
  const [approvalFilter, setApprovalFilter] = useState('PENDING');
  const [reviewingCorrectionId, setReviewingCorrectionId] = useState<
    string | null
  >(null);
  const [reviewingOnDutyId, setReviewingOnDutyId] = useState<string | null>(
    null,
  );
  const [year, setYear] = useState(String(campusClock().year));
  const validYear = /^20\d{2}$/.test(year) || year === '2100';
  const [filter, setFilter] = useState('ALL');
  const [apply, setApply] = useState(false);
  const [decision, setDecision] = useState<{
    request: LeaveRequestDto;
    mode: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [cancel, setCancel] = useState<LeaveRequestDto | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const types = useQuery({
    queryKey: ['leave', user?.id, 'types'],
    queryFn: () => getLeaveTypes(token),
    enabled: live && canReadHome(user, 'leave.read'),
  });

  const balances = useQuery({
    queryKey: ['leave', user?.id, 'balances', year],
    queryFn: () => getLeaveBalances(token, user!.employeeId!, Number(year)),
    enabled: !unavailable && validYear,
  });

  const mine = useQuery({
    queryKey: ['leave', user?.id, 'mine', year],
    queryFn: () =>
      getLeaveRequests(token, {
        employeeId: user!.employeeId!,
        year: Number(year),
      }),
    enabled: !unavailable && validYear,
  });

  const queue = useQuery({
    queryKey: ['leave', user?.id, 'awaiting', approvalFilter],
    queryFn: async () => {
      const records = await getLeaveRequests(
        token,
        approvalFilter === 'PENDING'
          ? { awaitingMe: true }
          : { status: approvalFilter },
      );
      if (
        records.some((r) => {
          if (
            approvalFilter === 'PENDING' &&
            r.employee.id === user?.employeeId
          ) {
            return true;
          }
          if (hodApprover && r.department.id !== user?.departmentId) {
            return true;
          }
          if (
            approvalFilter === 'PENDING' &&
            (r.status !== 'PENDING' ||
              (hodApprover && r.pendingRole !== 'HOD') ||
              (executiveApprover &&
                r.pendingRole !== user?.role &&
                !user?.permissions.includes('leave.approve.all')))
          ) {
            return true;
          }
          return false;
        })
      )
        throw new Error(
          'The approval queue returned requests outside your scope or step.',
        );
      return records.filter((r) => r.employee.id !== user?.employeeId);
    },
    enabled: approvals && canReadHome(user, 'leave.approve'),
  });

  const onDutyQueue = useQuery({
    queryKey: ['on-duty', user?.id, 'approvals-queue', approvalFilter],
    queryFn: () =>
      fetchOnDutyRequests({
        view: 'approvals-queue',
        status:
          approvalFilter === 'PENDING'
            ? executiveApprover
              ? 'RECOMMENDED'
              : 'PENDING'
            : approvalFilter,
        pageSize: 50,
      }),
    enabled:
      approvals &&
      approvalCategory === 'OOD' &&
      canReadHome(user, 'on_duty.approve'),
    staleTime: 30_000,
  });

  const departmentCorrections = useQuery({
    queryKey: [
      'attendance',
      'department-corrections',
      user?.id,
      approvalFilter,
    ],
    queryFn: () =>
      getDepartmentAttendanceCorrections(user, token, {
        status: approvalFilter as 'PENDING' | 'APPROVED' | 'REJECTED',
      }),
    enabled:
      approvals && canApproveCorrections && approvalCategory === 'ATTENDANCE',
    staleTime: 30_000,
  });

  const refresh = useCallback(
    () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['leave', user?.id] }),
        client.invalidateQueries({ queryKey: ['coverage', user?.id] }),
        client.invalidateQueries({ queryKey: ['on-duty', user?.id] }),
        client.invalidateQueries({ queryKey: ['principal', user?.id] }),
        client.invalidateQueries({
          queryKey: ['attendance', 'department-corrections'],
        }),
      ]),
    [client, user?.id],
  );

  function handleReviewOnDuty(
    od: MobileOnDutyRequest,
    decision: 'RECOMMEND' | 'APPROVE' | 'REJECT',
  ) {
    if (reviewingOnDutyId) return;
    const actionLabel =
      decision === 'APPROVE'
        ? 'Approve'
        : decision === 'RECOMMEND'
          ? 'Recommend'
          : 'Reject';
    const empName = od.employee
      ? `${od.employee.firstName} ${od.employee.lastName}`.trim()
      : 'Faculty';
    Alert.alert(
      `${actionLabel} On-Duty?`,
      `Confirm ${actionLabel.toLowerCase()} for ${empName} — "${od.title}" (${od.totalDays}d)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionLabel,
          style: decision === 'REJECT' ? 'destructive' : 'default',
          onPress: () => {
            void (async () => {
              setReviewingOnDutyId(od.id);
              setNotice('');
              try {
                await reviewOnDuty(od.id, { decision, note: null });
                setNotice(
                  `${actionLabel}d On-Duty request for ${empName}.`,
                );
                void refresh();
              } catch (err: any) {
                setNotice(
                  err?.message ||
                  `Failed to ${actionLabel.toLowerCase()} On-Duty request.`,
                );
              } finally {
                setReviewingOnDutyId(null);
              }
            })();
          },
        },
      ],
    );
  }

  async function handleReviewCorrection(
    corr: Correction,
    status: 'APPROVED' | 'REJECTED',
  ) {
    if (reviewingCorrectionId) return;
    setReviewingCorrectionId(corr.id);
    setNotice('');
    try {
      await reviewAttendanceCorrection(user, token, corr.id, { status });
      const empName = corr.employee
        ? `${corr.employee.firstName} ${corr.employee.lastName}`.trim()
        : 'Faculty';
      setNotice(
        `${status === 'APPROVED' ? 'Approved' : 'Rejected'} attendance correction for ${empName}.`,
      );
      void client.invalidateQueries({
        queryKey: ['attendance', 'department-corrections'],
      });
    } catch (err: any) {
      setNotice(err?.message || `Failed to ${status.toLowerCase()} correction.`);
    } finally {
      setReviewingCorrectionId(null);
    }
  }

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => listener.remove();
  }, [refresh]);

  function changed(request?: LeaveRequestDto, submitted = false) {
    if (getSession().user?.id !== user?.id) return;
    void refresh();
    void client.invalidateQueries({ queryKey: ['home'] });
    void client.invalidateQueries({ queryKey: ['notifications'] });
    if (request)
      setNotice(
        request.status === 'PENDING'
          ? submitted
            ? `Leave request submitted. Waiting for ${request.pendingRole}.`
            : `Recommendation recorded. Waiting for ${request.pendingRole}.`
          : `Request ${request.status.toLowerCase()}.`,
      );
  }

  async function confirmCancel() {
    if (!cancel || busy.current || blocked === cancel.id) return;
    busy.current = true;
    setSending(true);
    setNotice('');
    try {
      const result = await cancelLeaveRequest(token, cancel.id);
      changed(result);
      setCancel(null);
    } catch (error) {
      if (uncertainLeaveWrite(error)) setBlocked(cancel.id);
      setNotice(
        uncertainLeaveWrite(error)
          ? 'Cancellation outcome unknown. Refresh request history before doing anything else.'
          : error instanceof Error
            ? error.message
            : 'Could not cancel request.',
      );
      void refresh();
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  async function checkCancellation() {
    if (!cancel || busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      const record = await getLeaveRequest(token, cancel.id);
      if (record.employee.id !== user?.employeeId)
        throw new Error('Leave response belongs to another employee.');
      if (getSession().user?.id !== user?.id) return;
      setBlocked(null);
      if (record.status === 'CANCELLED') {
        changed(record);
        setCancel(null);
      } else {
        setCancel(record.status === 'PENDING' ? record : null);
        setNotice(
          record.status === 'PENDING'
            ? 'The request is still pending. You can try cancellation again.'
            : `Request is now ${record.status.toLowerCase()}.`,
        );
        void refresh();
      }
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not check cancellation.',
      );
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  const applicableCodes =
    balances.data && balances.data.length > 0
      ? new Set(balances.data.map((b) => b.leaveType.code))
      : null;

  const activeTypes = (types.data ?? []).filter((type) => {
    if (!type.active) return false;
    if (applicableCodes) {
      return applicableCodes.has(type.code);
    }
    return true;
  });
  const records = tab === 'approvals' && approvals ? queue : mine;
  const personal = tab !== 'approvals' || !approvals;
  const visibleRecords = (records.data ?? []).filter((request) => {
    if (personal) return filter === 'ALL' || request.status === filter;
    if (
      approvalCategory === 'OOD' &&
      request.leaveType.code !== 'OOD' &&
      request.leaveType.code !== 'ODE'
    ) {
      return false;
    }
    const needle = search.trim().toLocaleLowerCase();
    return (
      !needle ||
      [
        request.employee.name,
        request.employee.employeeCode,
        request.leaveType.name,
        request.leaveType.code,
        request.department.name,
      ].some((value) => value.toLocaleLowerCase().includes(needle))
    );
  });

  const visibleCorrections = (
    departmentCorrections.data?.data ?? []
  ).filter((corr) => {
    const needle = search.trim().toLocaleLowerCase();
    if (!needle) return true;
    const facultyName = corr.employee
      ? `${corr.employee.firstName} ${corr.employee.lastName}`
      : '';
    const empCode = corr.employee?.employeeCode ?? '';
    const deptCode = corr.employee?.department?.code ?? '';
    return [facultyName, empCode, deptCode, corr.reason, corr.date].some(
      (val) => val.toLocaleLowerCase().includes(needle),
    );
  });

  return (
    <ScreenContainer
      testID="leave-screen"
      refreshControl={
        <RefreshControl
          refreshing={records.isRefetching}
          onRefresh={() => void refresh()}
          tintColor={theme.colors.primary}
          colors={[theme.colors.primary]}
        />
      }
      contentContainerStyle={styles.stack}
    >
      <WebTopbar breadcrumb={personal ? 'Leave' : 'Approvals'} />

      <WebPageHeader
        title={tab === 'coverage' ? 'Class coverage' : personal ? 'Leave management' : 'Approvals'}
        subtitle={
          tab === 'coverage'
            ? 'Keep teaching on track.'
            : personal
              ? 'Apply for leave, follow each approval step, and decide requests waiting for you.'
              : queue.isSuccess && approvalFilter === 'PENDING'
                ? `${queue.data.length} ${queue.data.length === 1 ? 'request needs' : 'requests need'} your attention`
                : 'Your department’s leave requests.'
        }
      >
        <View style={styles.headerActions}>
          {personal && canReadHome(user, 'leave.apply') && (
            <Button
              variant="accent"
              accessibilityLabel="Apply for New Leave"
              disabled={!types.isSuccess || activeTypes.length === 0}
              onPress={() => setApply(true)}
              style={styles.applyButton}
            >
              Apply for leave
            </Button>
          )}
          <Button
            variant="secondary"
            accessibilityLabel="Refresh leave"
            onPress={() => void refresh()}
            style={styles.refreshButton}
          >
            <Icon name="refresh" color={theme.colors.primary} size={16} />
          </Button>
        </View>
      </WebPageHeader>

      {!live && (
        <Text style={styles.subtitle}>
          Sign in with a real account to view leave records. Demo leave actions
          are unavailable here.
        </Text>
      )}

      {(approvals || canCover) && (
        <View style={styles.pillNavigation}>
          {approvals && (
            <Button
              variant={tab === (personal ? 'approvals' : 'mine') ? 'primary' : 'secondary'}
              accessibilityLabel={personal ? 'Department Approvals' : 'My Leave Records'}
              onPress={() => setTab(personal ? 'approvals' : 'mine')}
              style={styles.navPill}
            >
              {personal ? 'Department approvals' : 'My leave'}
            </Button>
          )}
          {canCover && (
            <Button
              variant={tab === 'coverage' ? 'primary' : 'secondary'}
              accessibilityLabel="Class coverage"
              onPress={() =>
                setTab(
                  tab === 'coverage'
                    ? inApprovals
                      ? 'approvals'
                      : 'mine'
                    : 'coverage',
                )
              }
              style={styles.navPill}
            >
              {tab === 'coverage'
                ? inApprovals
                  ? 'Back to approvals'
                  : 'Back to my leave'
                : 'Class coverage'}
            </Button>
          )}
        </View>
      )}

      {tab === 'coverage' && canCover ? (
        <CoveragePanel user={user!} token={token!} />
      ) : (
        <>
          {!!notice && !cancel && (
            <View style={styles.notice}>
              <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
                {notice}
              </Text>
            </View>
          )}

          {personal ? (
            <>
              {!!unavailable && (
                <Text style={styles.subtitle}>{unavailable}</Text>
              )}
              {!unavailable && (
                <>
                  {/* Balances Section */}
                  <View style={styles.balanceSection}>
                    <View style={styles.row}>
                      <Text
                        accessibilityRole="header"
                        style={[styles.sectionTitle, styles.grow]}
                      >
                        Your balances — {year}
                      </Text>
                      <Button
                        variant="secondary"
                        onPress={() => setShowYear(!showYear)}
                        accessibilityLabel={
                          showYear
                            ? 'Hide leave year control'
                            : 'Change leave year'
                        }
                      >
                        {showYear ? 'Done' : 'Year'}
                      </Button>
                    </View>

                    {showYear && (
                      <Input
                        label="Leave year"
                        value={year}
                        onChangeText={setYear}
                        keyboardType="number-pad"
                        error={
                          !validYear
                            ? 'Choose a year from 2000 to 2100.'
                            : undefined
                        }
                      />
                    )}

                    {!validYear && !showYear && (
                      <Text style={styles.error}>
                        Choose a year from 2000 to 2100.
                      </Text>
                    )}

                    {balances.isFetching && (
                      <Text style={styles.subtitle}>Loading balances…</Text>
                    )}

                    {balances.isError ? (
                      <Text accessibilityRole="alert" style={styles.error}>
                        Balances unavailable. {balances.error.message}
                      </Text>
                    ) : (
                      validYear &&
                      balances.isSuccess && (
                        <View style={styles.balancesGrid}>
                          {balances.data.length === 0 && (
                            <Text style={styles.subtitle}>
                              No leave balances for this year.
                            </Text>
                          )}
                          {balances.data.map((balance) => {
                            const badgeTheme = getLeaveBadgeTheme(
                              balance.leaveType.code,
                            );
                            const isOfficialDuty =
                              balance.leaveType.code === 'OOD' ||
                              balance.leaveType.code === 'ODE';
                            const isUnlimited = balance.remaining === null;
                            const isPolicy =
                              balance.entitled === null ||
                              balance.remaining === null;

                            return (
                              <View
                                key={balance.leaveType.id}
                                style={[
                                  styles.balanceCard,
                                  fontScale > 1.3 && styles.balanceCardLarge,
                                  {
                                    borderLeftWidth: 4,
                                    borderLeftColor: badgeTheme.ink,
                                  },
                                ]}
                              >
                                <View style={styles.balanceHeader}>
                                  <LeaveTypeBadge
                                    code={balance.leaveType.code}
                                  />
                                  {isOfficialDuty && <OfficialDutyBadge />}
                                  {!balance.active && (
                                    <Text style={styles.inactiveTag}>
                                      Inactive
                                    </Text>
                                  )}
                                </View>

                                <Text style={styles.balanceName}>
                                  {balance.leaveType.name}
                                </Text>

                                <Text
                                  style={[
                                    styles.balanceValue,
                                    { color: isPolicy ? '#6E6E73' : badgeTheme.ink },
                                  ]}
                                >
                                  {isUnlimited
                                    ? 'Unlimited'
                                    : `${balance.remaining} remaining`}
                                </Text>

                                <View style={styles.balanceStats}>
                                  <Text style={styles.statLine}>
                                    {balance.entitled !== null
                                      ? `${balance.entitled} entitled`
                                      : 'As per policy'}
                                  </Text>
                                  <Text style={styles.statLine}>
                                    {balance.used} used · {balance.pending} pending
                                    {balance.carriedIn > 0
                                      ? ` · ${balance.carriedIn} carried`
                                      : ''}
                                  </Text>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )
                    )}
                  </View>

                  {types.isError && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      Leave types unavailable. {types.error.message}
                    </Text>
                  )}

                  {types.isSuccess && activeTypes.length === 0 && (
                    <Text style={styles.subtitle}>
                      No active leave types are available.
                    </Text>
                  )}

                  {/* Requests Section */}
                  <View style={styles.requestHeading}>
                    <Text
                      accessibilityRole="header"
                      style={styles.sectionTitle}
                    >
                      Your requests
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.filterScroll}
                    >
                      <View style={styles.personalFilters}>
                        <SegmentedControl
                          label="Filter your leave requests"
                          options={[
                            { value: 'ALL', label: 'All' },
                            { value: 'PENDING', label: 'Pending' },
                            { value: 'APPROVED', label: 'Approved' },
                            { value: 'REJECTED', label: 'Rejected' },
                            { value: 'CANCELLED', label: 'Cancelled' },
                          ]}
                          value={filter}
                          onChange={setFilter}
                        />
                      </View>
                    </ScrollView>
                  </View>
                </>
              )}
            </>
          ) : (
            <View style={styles.queueTools}>
              <SegmentedControl
                label="Approval category"
                options={[
                  { value: 'LEAVE', label: 'Leave' },
                  ...(canApproveCorrections
                    ? [{ value: 'ATTENDANCE', label: 'Attendance' }]
                    : []),
                  { value: 'OOD', label: 'On-Duty' },
                ]}
                value={approvalCategory}
                onChange={(val) =>
                  setApprovalCategory(val as 'LEAVE' | 'ATTENDANCE' | 'OOD')
                }
              />
              <SegmentedControl
                label="Filter approval requests"
                options={[
                  { value: 'PENDING', label: 'Pending' },
                  { value: 'APPROVED', label: 'Approved' },
                  { value: 'REJECTED', label: 'Rejected' },
                ]}
                value={approvalFilter}
                onChange={setApprovalFilter}
              />
              <Input
                label="Search requests"
                placeholder="Faculty name or leave type"
                value={search}
                onChangeText={setSearch}
              />
            </View>
          )}

          {/* Request List */}
          {!personal && approvals && approvalCategory === 'OOD' ? (
            <View style={styles.requestList}>
              {onDutyQueue.isPending ? (
                <View style={styles.empty}>
                  <Text style={styles.subtitle}>
                    Loading On-Duty requests…
                  </Text>
                </View>
              ) : onDutyQueue.isError ? (
                <View style={styles.empty}>
                  <Text
                    style={[styles.subtitle, { color: theme.colors.coralInk }]}
                  >
                    {onDutyQueue.error?.message ||
                      'Could not load On-Duty requests.'}
                  </Text>
                  <Button
                    variant="outline"
                    onPress={() => void onDutyQueue.refetch()}
                    style={{ marginTop: theme.spacing.sm }}
                  >
                    Retry
                  </Button>
                </View>
              ) : (onDutyQueue.data?.data ?? []).length === 0 ? (
                <View style={styles.empty}>
                  <Icon
                    name="workload"
                    color={theme.colors.mintInk}
                    size={32}
                  />
                  <Text style={styles.sectionTitle}>You’re up to date</Text>
                  <Text style={styles.subtitle}>
                    No On-Duty requests match this status.
                  </Text>
                </View>
              ) : (
                (onDutyQueue.data?.data ?? [])
                  .filter((od) => {
                    const needle = search.trim().toLocaleLowerCase();
                    if (!needle) return true;
                    const name = od.employee
                      ? `${od.employee.firstName} ${od.employee.lastName}`
                      : '';
                    return [name, od.title, od.venue].some((v) =>
                      v.toLocaleLowerCase().includes(needle),
                    );
                  })
                  .map((od) => {
                    const facultyName = od.employee
                      ? `${od.employee.firstName} ${od.employee.lastName}`.trim()
                      : 'Faculty Member';
                    const deptCode = od.employee?.department?.code ?? 'JCET';
                    const canAct =
                      (hodApprover && od.status === 'PENDING') ||
                      (executiveApprover &&
                        (od.status === 'PENDING' ||
                          od.status === 'RECOMMENDED'));
                    const isBusy = reviewingOnDutyId === od.id;
                    return (
                      <View key={od.id} style={styles.requestRow}>
                        <FacultyInitials name={facultyName} />
                        <View style={styles.requestBody}>
                          <View style={styles.requestMeta}>
                            <Text style={[styles.requestTitle, styles.grow]}>
                              {facultyName}
                            </Text>
                            <OfficialDutyBadge />
                          </View>
                          <Text style={styles.caption}>
                            {deptCode} · {od.status} · {od.startDate.slice(0, 10)}{' '}
                            to {od.endDate.slice(0, 10)} ({od.totalDays}d)
                          </Text>
                          <Text style={[styles.text, { fontWeight: '600' }]}>
                            {od.title} · {od.venue}
                          </Text>
                          <Text style={styles.caption}>{od.description}</Text>
                          {canAct && (
                            <View style={styles.rowActions}>
                              <Button
                                variant="primary"
                                disabled={!!reviewingOnDutyId}
                                loading={isBusy}
                                onPress={() =>
                                  handleReviewOnDuty(
                                    od,
                                    executiveApprover ? 'APPROVE' : 'RECOMMEND',
                                  )
                                }
                              >
                                {executiveApprover ? 'Approve' : 'Recommend'}
                              </Button>
                              <Button
                                variant="outline"
                                disabled={!!reviewingOnDutyId}
                                loading={isBusy}
                                onPress={() => handleReviewOnDuty(od, 'REJECT')}
                              >
                                Reject
                              </Button>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })
              )}
            </View>
          ) : !personal && approvals && approvalCategory === 'ATTENDANCE' ? (
            <View style={styles.requestList}>
              {departmentCorrections.isPending ? (
                <View style={styles.empty}>
                  <Text style={styles.subtitle}>
                    Loading attendance corrections…
                  </Text>
                </View>
              ) : departmentCorrections.isError ? (
                <View style={styles.empty}>
                  <Text
                    style={[styles.subtitle, { color: theme.colors.coralInk }]}
                  >
                    {departmentCorrections.error?.message ||
                      'Could not load attendance corrections.'}
                  </Text>
                  <Button
                    variant="outline"
                    onPress={() => void departmentCorrections.refetch()}
                    style={{ marginTop: theme.spacing.sm }}
                  >
                    Retry
                  </Button>
                </View>
              ) : visibleCorrections.length === 0 ? (
                <View style={styles.empty}>
                  <Icon
                    name="attendance"
                    color={theme.colors.mintInk}
                    size={32}
                  />
                  <Text style={styles.sectionTitle}>You’re up to date</Text>
                  <Text style={styles.subtitle}>
                    No attendance correction requests match this status.
                  </Text>
                </View>
              ) : (
                visibleCorrections.map((corr) => {
                  const facultyName = corr.employee
                    ? `${corr.employee.firstName} ${corr.employee.lastName}`.trim()
                    : 'Faculty Member';
                  const empCode = corr.employee?.employeeCode ?? '—';
                  const deptCode = corr.employee?.department?.code ?? 'JCET';
                  const dateStr = corr.date.slice(0, 10);
                  const inTime = corr.requestedCheckIn
                    ? new Date(corr.requestedCheckIn).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'UTC',
                    })
                    : 'None';
                  const outTime = corr.requestedCheckOut
                    ? new Date(corr.requestedCheckOut).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'UTC',
                    })
                    : 'None';
                  const reqDesc = `${inTime} – ${outTime} · ${corr.requestedStatus.replaceAll('_', ' ')}`;
                  const isBusy = reviewingCorrectionId === corr.id;

                  return (
                    <View key={corr.id} style={styles.requestRow}>
                      <FacultyInitials name={facultyName} />
                      <View style={styles.requestBody}>
                        <View style={styles.requestMeta}>
                          <Text style={[styles.requestTitle, styles.grow]}>
                            {facultyName}
                          </Text>
                          <LeaveStatus status={corr.status} />
                        </View>
                        <Text style={styles.caption}>
                          {deptCode} · {empCode} · {dateStr}
                        </Text>
                        <Text style={[styles.text, { fontWeight: '600' }]}>
                          Requested correction: {reqDesc}
                        </Text>
                        <Text style={styles.caption}>{corr.reason}</Text>
                        {corr.reviewNote && (
                          <Text style={styles.caption}>
                            HR/HOD note: {corr.reviewNote}
                          </Text>
                        )}
                        {corr.status === 'PENDING' && (
                          <View style={styles.rowActions}>
                            <Button
                              variant="primary"
                              disabled={!!reviewingCorrectionId}
                              loading={isBusy}
                              onPress={() =>
                                void handleReviewCorrection(corr, 'APPROVED')
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              disabled={!!reviewingCorrectionId}
                              loading={isBusy}
                              onPress={() =>
                                void handleReviewCorrection(corr, 'REJECTED')
                              }
                            >
                              Reject
                            </Button>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          ) : (
            ((!personal && approvals) || (!unavailable && validYear)) && (
              <View style={styles.requestList}>
                {records.isFetching && (
                  <Text style={styles.subtitle}>Loading leave requests…</Text>
                )}
                {records.isError ? (
                  <View style={styles.stack}>
                    <Text accessibilityRole="alert" style={styles.error}>
                      Requests unavailable. {records.error.message}
                    </Text>
                    <Button variant="secondary" onPress={() => void refresh()}>
                      Retry requests
                    </Button>
                  </View>
                ) : (
                  records.isSuccess && (
                    <>
                      {visibleRecords.length === 0 && (
                        <View style={styles.empty}>
                          <Icon
                            name="leave"
                            color={theme.colors.violet}
                            size={32}
                          />
                          <Text style={styles.sectionTitle}>
                            {search.trim() && !personal
                              ? 'No matching requests'
                              : !personal && approvalFilter === 'PENDING'
                                ? 'No requests awaiting your recommendation.'
                                : personal
                                  ? 'No requests here yet'
                                  : 'You’re up to date'}
                          </Text>
                          <Text style={styles.subtitle}>
                            {search.trim() && !personal
                              ? 'Try a different faculty name or leave type.'
                              : !personal && approvalFilter === 'PENDING'
                                ? 'No requests awaiting your recommendation.'
                                : personal
                                  ? 'Your leave requests will appear here for this selection.'
                                  : 'No department requests match this status.'}
                          </Text>
                        </View>
                      )}
                      {records.data.length === 500 && (
                        <Text style={styles.caption}>
                          Showing the newest 500 matching requests. Older records
                          may be omitted by the API.
                        </Text>
                      )}
                      {visibleRecords.map((request) => {
                        const isOfficialDuty =
                          request.leaveType.code === 'OOD' ||
                          request.leaveType.code === 'ODE';
                        return (
                          <View key={request.id} style={styles.requestRow}>
                            {!personal && (
                              <FacultyInitials name={request.employee.name} />
                            )}
                            <View style={styles.requestBody}>
                              <View style={styles.requestMeta}>
                                <LeaveTypeBadge code={request.leaveType.code} />
                                <Text style={[styles.requestTitle, styles.grow]}>
                                  {personal
                                    ? request.leaveType.name
                                    : request.employee.name}
                                </Text>
                                <LeaveStatus status={request.status} />
                              </View>
                              {!personal && (
                                <Text style={styles.caption}>
                                  {request.department.code} ·{' '}
                                  {request.employee.employeeCode}
                                </Text>
                              )}
                              {isOfficialDuty && (
                                <View style={styles.officialDutyNote}>
                                  <OfficialDutyBadge />
                                  {!!request.dutyType && (
                                    <Text style={styles.dutyDetail}>
                                      {request.dutyType}
                                      {request.organisation
                                        ? ` · ${request.organisation}`
                                        : ''}
                                    </Text>
                                  )}
                                </View>
                              )}
                              <Text style={styles.text}>
                                {leaveDates(request.startDate, request.endDate)} ·{' '}
                                {request.days} {request.days === 1 ? 'day' : 'days'}
                                {request.halfDay
                                  ? ` · ${request.halfDay === 'FIRST' ? 'First' : 'Second'} half`
                                  : ''}
                              </Text>
                              <Text style={styles.caption}>{request.reason}</Text>
                              {request.coverageRequired && (
                                <View style={styles.coverageRequiredBadge}>
                                  <Text style={styles.coverageRequiredText}>
                                    Coverage required
                                  </Text>
                                </View>
                              )}
                              {!!request.pendingRole && personal && (
                                <Text style={styles.caption}>
                                  Waiting for: {request.pendingRole}
                                </Text>
                              )}
                              <View style={styles.rowActions}>
                                {personal ? (
                                  <Button
                                    variant="secondary"
                                    onPress={() =>
                                      router.push({
                                        pathname: '/leave/[id]',
                                        params: { id: request.id },
                                      })
                                    }
                                  >
                                    View details
                                  </Button>
                                ) : (
                                  <>
                                    <Button
                                      variant="primary"
                                      accessibilityLabel="Recommend"
                                      onPress={() =>
                                        setDecision({ request, mode: 'APPROVE' })
                                      }
                                    >
                                      Recommend
                                    </Button>
                                    <Button
                                      variant="outline"
                                      accessibilityLabel="Reject"
                                      onPress={() =>
                                        setDecision({ request, mode: 'REJECT' })
                                      }
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                                {personal &&
                                  request.status === 'PENDING' &&
                                  canReadHome(user, 'leave.cancel') && (
                                    <Button
                                      variant="secondary"
                                      accessibilityLabel="Cancel Request"
                                      onPress={() => setCancel(request)}
                                    >
                                      Cancel request
                                    </Button>
                                  )}
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </>
                  )
                )}
              </View>
            )
          )}

          {cancel && (
            <Modal
              visible
              transparent
              animationType={reduceMotion ? 'none' : 'fade'}
              onRequestClose={() => {
                if (!sending) setCancel(null);
              }}
            >
              <View style={styles.cancelOverlay}>
                <SafeAreaView
                  edges={['bottom']}
                  style={styles.cancelPanel}
                  accessibilityViewIsModal
                >
                  <ScrollView contentContainerStyle={styles.cancelContent}>
                    <Text style={styles.sectionTitle}>
                      Cancel leave for{' '}
                      {leaveDates(cancel.startDate, cancel.endDate)}?
                    </Text>
                    <Text style={styles.subtitle}>
                      Only a pending request can be cancelled.
                    </Text>
                    {!!notice && (
                      <Text
                        accessibilityLiveRegion="polite"
                        style={styles.text}
                      >
                        {notice}
                      </Text>
                    )}
                    {blocked === cancel.id && (
                      <Button
                        onPress={() => void checkCancellation()}
                        disabled={sending}
                        accessibilityLabel="Check cancellation status"
                      >
                        Check cancellation status
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      accessibilityLabel="Confirm cancellation"
                      onPress={() => void confirmCancel()}
                      loading={sending}
                      disabled={sending || blocked === cancel.id}
                    >
                      Confirm cancellation
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={sending}
                      onPress={() => setCancel(null)}
                    >
                      Keep request
                    </Button>
                  </ScrollView>
                </SafeAreaView>
              </View>
            </Modal>
          )}
        </>
      )}

      {!!user && (
        <LeaveApplyModal
          visible={apply}
          onClose={() => setApply(false)}
          onSuccess={(request, source) => {
            if (source === 'existing') {
              changed();
              setNotice(
                `Matching leave request already recorded · ${request.status.toLowerCase()}. Review the existing record before starting another request.`,
              );
            } else changed(request, true);
          }}
          token={token}
          currentUser={{
            id: user.employeeId ?? '',
            name: user.name,
            employeeCode: user.employeeCode,
            role: user.role,
          }}
          leaveTypes={activeTypes}
          balances={balances.data ?? []}
        />
      )}

      <LeaveDecisionModal
        key={decision?.request.id ?? 'none'}
        visible={!!decision}
        request={decision?.request ?? null}
        mode={decision?.mode ?? 'APPROVE'}
        onClose={() => {
          setDecision(null);
          void refresh();
        }}
        onSuccess={changed}
        token={token}
        deciderName={user?.name}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingBottom: 40 },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  applyButton: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 8,
  },
  refreshButton: {
    width: 38,
    height: 38,
    paddingHorizontal: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  pillNavigation: {
    flexDirection: 'row',
    gap: 8,
  },
  navPill: {
    borderRadius: 20,
    paddingHorizontal: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  grow: { flex: 1 },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: '#6E6E73',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    color: '#1D1D1F',
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    color: '#6E6E73',
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: theme.colors.errorInk,
  },
  balanceSection: { gap: 14 },
  balancesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  balanceCard: {
    flexGrow: 1,
    flexBasis: '46%',
    gap: 8,
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  balanceCardLarge: { flexBasis: '100%' },
  balanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  balanceName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  balanceValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  balanceStats: {
    gap: 3,
    marginTop: 4,
  },
  statLine: {
    fontSize: 12,
    color: '#6E6E73',
    lineHeight: 16,
  },
  inactiveTag: {
    fontSize: 12,
    color: '#6E6E73',
    fontStyle: 'italic',
  },
  officialDutyNote: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginVertical: 2,
  },
  dutyDetail: {
    fontSize: 12,
    color: '#0F766E',
    fontWeight: '500',
  },
  coverageRequiredBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FDE68A',
    marginTop: 2,
  },
  coverageRequiredText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B45309',
  },
  requestHeading: { gap: 10, paddingTop: 10 },
  filterScroll: { flexGrow: 1 },
  personalFilters: { minWidth: 320, flex: 1 },
  queueTools: { gap: 12 },
  requestList: {
    gap: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    paddingHorizontal: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(15, 23, 42, 0.08)',
  },
  requestBody: { flex: 1, gap: 6 },
  requestMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  requestTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  rowActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-end',
    marginTop: 6,
  },
  empty: { gap: 12, paddingVertical: 32, alignItems: 'center' },
  notice: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    padding: 14,
  },
  noticeText: {
    fontSize: 13,
    color: '#1D4ED8',
    lineHeight: 18,
  },
  cancelPanel: {
    width: '100%',
    maxWidth: theme.sizes.contentMax,
    maxHeight: '90%',
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  cancelOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: theme.colors.scrim,
  },
  cancelContent: { padding: 20, gap: 14 },
});
