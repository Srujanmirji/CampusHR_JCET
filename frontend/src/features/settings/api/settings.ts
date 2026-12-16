import { apiRequest } from '@/services/api';
import type { AppSettings } from '@/data/mock/settings';

export async function getInstitutionSettings(): Promise<{
  data: AppSettings;
  updatedAt: string | null;
}> {
  return (await apiRequest('/settings')) as {
    data: AppSettings;
    updatedAt: string | null;
  };
}

export async function saveInstitutionSettings(input: AppSettings): Promise<{
  data: AppSettings;
  updatedAt: string;
}> {
  return (await apiRequest('/settings', {
    method: 'PATCH',
    body: input,
  })) as {
    data: AppSettings;
    updatedAt: string;
  };
}
