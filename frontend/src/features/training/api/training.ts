import { z } from 'zod';
import { apiRequest } from '@/services/api';

export const TRAINING_MODES = {
  ONLINE: 'Online',
  OFFLINE: 'In person',
  HYBRID: 'Online and in person',
} as const;

const trainingSchema = z.object({
  id: z.string(),
  title: z.string(),
  organiser: z.string(),
  mode: z.enum(['ONLINE', 'OFFLINE', 'HYBRID']),
  startDate: z.string(),
  endDate: z.string(),
  duration: z.number(),
  durationUnit: z.enum(['HOURS', 'DAYS']),
  certificateNumber: z.string().nullable(),
});
export type Training = z.infer<typeof trainingSchema>;
export type TrainingInput = Omit<Training, 'id'>;

const recordsSchema = z.object({
  data: z.object({ trainings: z.array(trainingSchema) }),
});

const base = (employeeId: string) =>
  `/academic-records/${encodeURIComponent(employeeId)}`;

export async function listTrainings(employeeId: string) {
  return recordsSchema.parse(await apiRequest(base(employeeId))).data.trainings;
}

export function addTraining(employeeId: string, input: TrainingInput) {
  return apiRequest(`${base(employeeId)}/trainings`, {
    method: 'POST',
    body: input,
  });
}

export function removeTraining(employeeId: string, id: string) {
  return apiRequest(`${base(employeeId)}/trainings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
