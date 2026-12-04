import { expect, test } from '@playwright/test';

const errorEnvelope = (code: string, message: string) => ({
  error: { code, message, fieldErrors: [], correlationId: 'e2e-correlation' },
});

const workspace = {
  id: 't1', name: 'Brokers Workspace', slug: 'brokers-workspace',
  role: 'OWNER', timezone: 'Asia/Kolkata', locale: 'en-IN',
};

const session = (activeTenantId: string | null, workspaces: typeof workspace[]) => ({
  userId: 'u1', email: 'owner@example.com', fullName: 'Owner User',
  activeTenantId, workspaces, csrfToken: 'e2e-csrf-token',
  expiresAt: '2026-11-29T10:00:00Z', workspaceRequired: activeTenantId === null,
});

/**
 * UI smoke tests against a stubbed API contract. They do not require a running
 * backend; separate integration tests cover the real Spring Boot endpoints.
 */
test.beforeEach(async ({ context }) => {
  await context.addCookies([{
    name: 'XSRF-TOKEN', value: 'e2e-csrf-token', url: 'http://localhost:5173',
  }]);
});

test('login, workspace switch and team screen', async ({ page }) => {
  let authenticated = false;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    if (method === 'GET' && path === '/api/v1/auth/session') {
      return authenticated
        ? route.fulfill({ json: session('t1', [workspace]) })
        : route.fulfill({ status: 401, json: errorEnvelope('AUTHENTICATION_REQUIRED', 'Authentication is required.') });
    }
    if (method === 'GET' && path === '/api/v1/auth/csrf') {
      return route.fulfill({ json: { token: 'e2e-csrf-token' } });
    }
    if (method === 'POST' && path === '/api/v1/auth/login') {
      authenticated = true;
      return route.fulfill({ json: session(null, []) });
    }
    if (method === 'GET' && path === '/api/v1/workspaces') {
      return route.fulfill({ json: [workspace] });
    }
    if (method === 'POST' && path === '/api/v1/workspaces/t1/switch') {
      return route.fulfill({ json: session('t1', [workspace]) });
    }
    if (method === 'GET' && path === '/api/v1/members') {
      return route.fulfill({ json: [{
        membershipId: 'm1', userId: 'u2', email: 'manager@example.com',
        fullName: 'Manager User', role: 'MANAGER', status: 'ACTIVE',
      }] });
    }
    return route.fulfill({ status: 404, json: errorEnvelope('NO_MOCK', `Unexpected ${method} ${path}`) });
  });

  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByLabel('Password').fill('correct-password');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page).toHaveURL(/\/workspaces$/);
  await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch' }).click();

  await expect(page).toHaveURL(/\/team$/);
  await expect(page.getByText('Manager User')).toBeVisible();
});

test('registration validates input before calling the API', async ({ page }) => {
  let registerCalls = 0;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/v1/auth/session') {
      return route.fulfill({ status: 401, json: errorEnvelope('AUTHENTICATION_REQUIRED', 'Authentication is required.') });
    }
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/auth/register') {
      registerCalls += 1;
      return route.fulfill({ status: 201, json: { id: 'u1', email: 'a@b.in', fullName: 'Test User' } });
    }
    return route.fulfill({ status: 404, json: errorEnvelope('NO_MOCK', 'Unexpected request') });
  });

  await page.goto('/register');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByText('Email is required.')).toBeVisible();
  expect(registerCalls).toBe(0);
});
