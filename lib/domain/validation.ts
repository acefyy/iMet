import { z } from "zod";
import { badgeColors } from "./person";
import { normalizePhone } from "./phone";

const text = (max: number) => z.string().trim().max(max);
export const dateSchema = z.union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => { const date = new Date(`${value}T00:00:00Z`); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; }, "Choose a real calendar date.")]).transform((value) => value || null);
export const memoryInputSchema = z.object({
  note: text(4000).default(""), place: text(160).default(""), metOn: dateSchema.default(null),
  introducedBy: text(160).default(""), introducedById: z.string().max(100).nullable().default(null),
}).strict();
export const personInputSchema = z.object({
  name: text(100).min(1, "Give this person a name or a recognizable label."),
  role: text(120).default(""), organization: text(120).default(""), city: text(80).default(""),
  phone: z.string().max(50).nullable().transform((value, context) => { try { return normalizePhone(value ?? ""); } catch (error) { context.addIssue({ code: "custom", message: error instanceof Error ? error.message : "Enter a valid number." }); return z.NEVER; } }).default(null),
  color: z.enum(badgeColors).default("butter"),
  tags: z.array(text(32).min(1)).max(8).default([]).transform((tags) => [...new Map(tags.map((tag) => [tag.toLocaleLowerCase(), tag])).values()]),
  memory: text(4000).default(""), place: text(160).default(""), metOn: dateSchema.default(null),
  introducedBy: text(160).default(""), introducedById: z.string().max(100).nullable().default(null),
}).strict();
export type PersonInput = z.output<typeof personInputSchema>;
export type MemoryInput = z.output<typeof memoryInputSchema>;
export const emailSchema = z.string().trim().max(254).toLowerCase().pipe(z.email("Enter a valid email address.")).refine((email) => !email.endsWith(".invalid"), "Enter a real email address.");
export const passwordSchema = z.string().min(15, "Use at least 15 characters.").max(128);
export const registrationSchema = z.object({ email: emailSchema, password: passwordSchema }).strict();
