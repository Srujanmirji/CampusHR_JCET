import { z } from 'zod';
import { apiFetch, type AuthUser } from './session';
import { canReadHome } from './home-api';

const executiveSummarySchema = z.object({
  headcount: z.object({
    total: z.number().int().nonnegative(),
    teaching: z.number().int().nonnegative(),
    nonTeaching: z.number().int().nonnegative(),
    doctorates: z.number().int().nonnegative(),
    cadre: z.object({
      professors: z.number().int().nonnegative(),
      associateProfessors: z.number().int().nonnegative(),
      assistantProfessors: z.number().int().nonnegative(),
      others: z.number().int().nonnegative(),
    }),
  }),
  attendance: z.object({
    todayRate: z.number().min(0).max(100),
    present: z.number().int().nonnegative(),
    absent: z.number().int().nonnegative(),
    late: z.number().int().nonnegative(),
    onLeave: z.number().int().nonnegative(),
    totalToday: z.number().int().nonnegative(),
    departmentAverages: z.array(
      z.object({
        department: z.string(),
        rate: z.number().min(0).max(100),
      }),
    ),
  }),
  leave: z.object({
    monthlyLeaveDays: z.number().nonnegative(),
    activeLeavesToday: z.number().int().nonnegative(),
  }),
  continuity: z.object({
    affectedClasses: z.number().int().nonnegative(),
    classesCovered: z.number().int().nonnegative(),
    coverageRate: z.number().min(0).max(100),
    uncoveredClasses: z.number().int().nonnegative(),
  }),
  workload: z.object({
    normalLoadPercentage: z.number().min(0).max(100),
    totalAudited: z.number().int().nonnegative(),
  }),
});

export type ExecutiveSummary = z.infer<typeof executiveSummarySchema>;

export function principalSummaryUnavailable(
  user: AuthUser | null,
  token: string | null,
): string | null {
  if (!user || !token) return 'Sign in to view executive governance summaries.';
  if (token.startsWith('demo-')) {
    return 'Sign in with a real executive account to view live institutional data.';
  }
  if (!canReadHome(user, 'report.read')) {
    return 'Executive governance summary is not available for your account.';
  }
  return null;
}

export async function getExecutiveSummary(
  user: AuthUser | null,
  token: string | null,
): Promise<ExecutiveSummary> {
  const reason = principalSummaryUnavailable(user, token);
  if (reason) throw new Error(reason);
  const response = await apiFetch('/reports/summary');
  return z
    .object({ data: executiveSummarySchema })
    .parse(await response.json()).data;
}
