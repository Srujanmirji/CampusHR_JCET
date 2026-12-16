import { z } from 'zod';

export const institutionSettingsSchema = z
  .object({
    general: z
      .object({
        collegeName: z.string().trim().min(2).max(200),
        campusLocation: z.string().trim().min(2).max(200),
        affiliation: z.string().trim().min(2).max(200),
        academicYear: z.string().trim().min(4).max(40),
        currentSemester: z.string().trim().min(2).max(120),
        collegeCode: z.string().trim().min(2).max(40),
      })
      .strict(),
    hrRules: z
      .object({
        workloadAssistantProf: z.number().int().min(4).max(40),
        workloadAssociateProf: z.number().int().min(4).max(40),
        workloadProfessor: z.number().int().min(4).max(40),
        leaveApprovalLevels: z.string().trim().min(2).max(120),
        workingHoursStart: z.string().trim().min(2).max(30),
        workingHoursEnd: z.string().trim().min(2).max(30),
        biometricGracePeriodMinutes: z.number().int().min(0).max(120),
        minimumAttendanceThreshold: z.number().int().min(0).max(100),
      })
      .strict(),
    notifications: z
      .object({
        emailAlerts: z.boolean(),
        inAppNotifications: z.boolean(),
        mobilePush: z.boolean(),
        weeklyDigest: z.boolean(),
      })
      .strict(),
  })
  .strict();

export type InstitutionSettings = z.infer<typeof institutionSettingsSchema>;

export const DEFAULT_INSTITUTION_SETTINGS: InstitutionSettings = {
  general: {
    collegeName: 'Jain College of Engineering and Technology, Hubballi',
    campusLocation: 'Hubballi, Karnataka - 580030',
    affiliation: 'Visvesvaraya Technological University (VTU), Belagavi',
    academicYear: '2026–2027',
    currentSemester: 'Odd Semester (3rd, 5th, 7th Semesters)',
    collegeCode: 'JCET-HBL',
  },
  hrRules: {
    workloadAssistantProf: 18,
    workloadAssociateProf: 16,
    workloadProfessor: 14,
    leaveApprovalLevels: 'Two-Level (HOD → HR Admin)',
    workingHoursStart: '08:30 AM',
    workingHoursEnd: '04:30 PM',
    biometricGracePeriodMinutes: 15,
    minimumAttendanceThreshold: 75,
  },
  notifications: {
    emailAlerts: true,
    inAppNotifications: true,
    mobilePush: false,
    weeklyDigest: true,
  },
};
