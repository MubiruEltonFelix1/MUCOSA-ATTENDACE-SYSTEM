import { z } from "zod";

const phoneRegex = /^\+?[0-9\s\-()]{7,20}$/;

export const memberSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name is required (at least 2 characters).")
    .max(120, "Full name is too long."),
  registration_number: z
    .string()
    .trim()
    .min(2, "Registration number is required.")
    .max(60, "Registration number is too long."),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  phone_number: z
    .string()
    .trim()
    .regex(phoneRegex, "Enter a valid phone number.")
    .max(24),
});

export const memberUpdateSchema = memberSchema.extend({
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Payment date must be a valid date."),
  status: z.enum(["active", "inactive"]),
  fee_exempt: z.boolean(),
  fee_exempt_reason: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v === "" ? null : v))
    .nullable(),
});

export const settingsSchema = z.object({
  association_name: z
    .string()
    .trim()
    .min(2, "Association name is required.")
    .max(120),
  membership_fee: z.coerce
    .number()
    .min(0, "Fee cannot be negative.")
    .max(100_000_000),
  email_signature: z.string().trim().max(1000).nullable(),
  card_template: z.enum(["modern", "classic"]),
  accent_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Accent color must be a hex color like #2563eb."),
  signatory_name: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  signatory_title: z
    .string()
    .trim()
    .max(60)
    .transform((v) => (v === "" ? "President" : v)),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Currency code is required.")
    .max(10),
  membership_id_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === "" ? "COMP" : v))
    .pipe(
      z
        .string()
        .regex(/^[A-Z0-9]{2,10}$/, "Use 2–10 letters or numbers, no spaces.")
    ),
  receipt_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === "" ? "RCPT" : v))
    .pipe(
      z
        .string()
        .regex(/^[A-Z0-9]{2,10}$/, "Use 2–10 letters or numbers, no spaces.")
    ),
});

export type MemberInput = z.infer<typeof memberSchema>;
export type MemberUpdateInput = z.infer<typeof memberUpdateSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;

export const setupSchema = z.object({
  name: z.string().trim().min(2, "Your name is required.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password is too long."),
});

export type SetupInput = z.infer<typeof setupSchema>;

export const receiptSchema = z.object({
  payer_name: z.string().trim().min(2, "Payer name is required.").max(120),
  payer_email: z
    .union([z.literal(""), z.string().trim().email("Enter a valid email address.").max(160)])
    .transform((v) => (v === "" ? null : v)),
  payer_phone: z
    .string()
    .trim()
    .max(24)
    .transform((v) => (v === "" ? null : v)),
  membership_id: z
    .string()
    .trim()
    .max(60)
    .transform((v) => (v === "" ? null : v)),
  description: z.string().trim().min(2, "Description is required.").max(200),
  amount: z.coerce.number().min(0, "Amount cannot be negative.").max(100_000_000),
  payment_method: z.enum(["cash", "mobile_money", "bank_transfer", "other"]),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Payment date must be a valid date."),
  notes: z
    .string()
    .trim()
    .max(500)
    .transform((v) => (v === "" ? null : v)),
});

export type ReceiptInput = z.infer<typeof receiptSchema>;

export function validate<T>(schema: z.ZodSchema<T>, data: unknown) {
  const result = schema.safeParse(data);
  if (!result.success) {
    return {
      ok: false as const,
      issues: result.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })),
    };
  }
  return { ok: true as const, data: result.data };
}
