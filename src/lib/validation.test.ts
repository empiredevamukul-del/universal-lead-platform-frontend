import { describe, expect, it } from 'vitest';
import { inviteSchema, loginSchema, registerSchema, workspaceSchema } from './validation';

describe('validation schemas', () => {
  it('accepts valid login input', () => {
    expect(loginSchema.safeParse({ email: ' user@example.com ', password: 'secret' }).success).toBe(true);
  });

  it('rejects invalid emails and empty passwords', () => {
    const result = loginSchema.safeParse({ email: 'not-an-email', password: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(['email', 'password']);
    }
  });

  it('requires a 12-character registration password', () => {
    expect(registerSchema.safeParse({ email: 'a@b.in', fullName: 'Test User', password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ email: 'a@b.in', fullName: 'Test User', password: 'long-enough-password' }).success).toBe(true);
  });

  it('accepts an India-first workspace default and rejects a broken slug', () => {
    expect(workspaceSchema.safeParse({
      name: 'Broker Workspace', slug: 'brokers-workspace', timezone: 'Asia/Kolkata', locale: 'en-IN',
    }).success).toBe(true);
    expect(workspaceSchema.safeParse({
      name: 'Broker Workspace', slug: 'Bad Slug!', timezone: 'Asia/Kolkata', locale: 'en-IN',
    }).success).toBe(false);
  });

  it('does not allow inviting an owner through the UI schema', () => {
    expect(inviteSchema.safeParse({ email: 'user@example.com', role: 'OWNER' }).success).toBe(false);
  });
});
