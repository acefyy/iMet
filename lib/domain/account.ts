import { z } from "zod";

export const mailPreferencesSchema = z.object({
  verificationNotices: z.boolean(),
  resetNotices: z.boolean(),
  resetLinks: z.boolean(),
}).strict();
export type MailPreferences = z.infer<typeof mailPreferencesSchema>;

export function mailPreferences(row?: MailPreferences): MailPreferences {
  return {
    verificationNotices: row?.verificationNotices ?? false,
    resetNotices: row?.resetNotices ?? false,
    resetLinks: row?.resetLinks ?? true,
  };
}
