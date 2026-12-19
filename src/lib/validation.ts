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

const phoneDigits = (value: string): string => value.replace(/\D/g, '');

const brdOptionalPhone = z.string().trim().max(40, 'Use 40 characters or fewer.').refine(
  (value) => {
    if (value === '') {
      return true;
    }
    const digits = phoneDigits(value);
    return digits.length === 10 || (digits.length === 12 && digits.startsWith('91'))
      || (digits.length > 10 && digits.length <= 15);
  },
  'Enter a valid mobile number.',
);

export const brdLeadSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(150, 'Use 150 characters or fewer.'),
  email: z.string().trim().max(160, 'Use 160 characters or fewer.')
      .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address.'),
  phone: brdOptionalPhone,
  company: z.string().trim().max(200, 'Use 200 characters or fewer.'),
  sourceId: z.string().min(1, 'Lead Source is required.'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  assignTo: z.string(),
  nextFollowup: z.string(),
  site: z.string().trim().max(200, 'Use 200 characters or fewer.'),
  referredByPartnerId: z.string(),
}).refine((values) => values.phone.trim() !== '' || values.email.trim() !== '', {
  message: 'At least one of Email or Phone must be filled.',
  path: ['phone'],
}).refine((values) => {
  if (!values.nextFollowup) {
    return true;
  }
  return new Date(values.nextFollowup).getTime() >= Date.now() - 60_000;
}, {
  message: 'Next follow-up date cannot be in the past.',
  path: ['nextFollowup'],
});

export type BrdLeadValues = z.infer<typeof brdLeadSchema>;

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type WorkspaceValues = z.infer<typeof workspaceSchema>;
export type InviteValues = z.infer<typeof inviteSchema>;
export type LeadValues = z.infer<typeof leadSchema>;
