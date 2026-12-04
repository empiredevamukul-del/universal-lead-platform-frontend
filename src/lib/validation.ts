import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const registerSchema = z.object({
  email: z.string().trim().min(1, 'Email is required.').email('Enter a valid email address.'),
  fullName: z.string().trim().min(2, 'Enter at least 2 characters.').max(160, 'Use 160 characters or fewer.'),
  password: z.string().min(12, 'Use at least 12 characters.').max(128, 'Use 128 characters or fewer.'),
});

export const workspaceSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters.').max(160, 'Use 160 characters or fewer.'),
  slug: z.string().trim()
      .regex(/^[a-z0-9][a-z0-9-]{1,62}$/, 'Use lowercase letters, numbers and hyphens only.'),
  timezone: z.string().min(1, 'Select a timezone.'),
  locale: z.string().min(1, 'Select a locale.'),
});

export const inviteSchema = z.object({
  email: z.string().trim().min(1, 'Email is required.').email('Enter a valid email address.'),
  role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE'], { message: 'Select a valid role.' }),
});

const optionalAmount = z.string().trim().refine(
  (value) => value === '' || /^\d+(\.\d+)?$/.test(value),
  'Enter a valid amount.',
);

export const leadSchema = z.object({
  name: z.string().trim().min(1, 'Lead name is required.').max(160, 'Use 160 characters or fewer.'),
  phone: z.string().trim().max(40, 'Use 40 characters or fewer.'),
  email: z.string().trim().max(160, 'Use 160 characters or fewer.')
      .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address.'),
  pipelineId: z.string().min(1, 'Select a pipeline.'),
  stageId: z.string().min(1, 'Select a stage.'),
  budgetMin: optionalAmount,
  budgetMax: optionalAmount,
  currency: z.string().trim().refine(
    (value) => value === '' || /^[A-Z]{3}$/.test(value.toUpperCase()),
    'Use a three-letter currency code such as INR.',
  ),
  preferredLocation: z.string().trim().max(160, 'Use 160 characters or fewer.'),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type WorkspaceValues = z.infer<typeof workspaceSchema>;
export type InviteValues = z.infer<typeof inviteSchema>;
export type LeadValues = z.infer<typeof leadSchema>;
