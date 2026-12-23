import { z } from 'zod';
import { apiRequest } from '@/services/api';

const personSchema = z.object({
  employeeId: z.string(),
  employeeCode: z.string(),
  name: z.string(),
});
const worksheetSchema = z.object({
  asOf: z.string(),
  teachers: z.array(
    personSchema.extend({
      department: z.string(),
      missing: z.array(z.string()),
    }),
  ),
  leavingDateUnknown: z.array(personSchema),
});

/** Without a date, the server picks the latest 31 December. */
export async function getAisheWorksheet(asOf?: string) {
  return z
    .object({ data: worksheetSchema })
    .parse(await apiRequest(`/aishe/teachers${asOf ? `?asOf=${asOf}` : ''}`))
    .data;
}

/** Holds private details; the server records each download. */
export async function getAisheCsv(asOf: string) {
  return (await apiRequest(`/aishe/teachers?asOf=${asOf}&format=csv`, {
    responseType: 'blob',
  })) as Blob;
}
