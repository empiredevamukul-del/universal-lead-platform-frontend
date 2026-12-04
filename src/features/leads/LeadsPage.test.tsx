import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeadsPage } from './LeadsPage';
import { clearCsrfCookie, errorBody, mockApi, setCsrfCookie } from '../../test/fetchMock';
import type { RecordedCall } from '../../test/fetchMock';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { LeadResponse, PipelineResponse, SessionResponse } from '../../lib/api/types';

const session: SessionResponse = {
  userId: 'u1', email: 'owner@example.com', fullName: 'Owner',
  activeTenantId: 't1',
  workspaces: [{
    id: 't1', name: 'Brokers Workspace', slug: 'brokers-workspace',
    role: 'OWNER', timezone: 'Asia/Kolkata', locale: 'en-IN',
  }],
  csrfToken: 'test-csrf-token',
  expiresAt: '2026-11-29T10:00:00Z',
  workspaceRequired: false,
};

const pipeline: PipelineResponse = {
  id: 'p1', name: 'Sales', status: 'ACTIVE',
  stages: [
    { id: 's1', pipelineId: 'p1', name: 'New', position: 0, closed: false, color: null },
    { id: 's2', pipelineId: 'p1', name: 'Qualified', position: 1, closed: false, color: null },
  ],
};

const member = {
  membershipId: 'm2', userId: 'u2', email: 'manager@example.com',
  fullName: 'Manager User', role: 'MANAGER', status: 'ACTIVE',
};

function lead(overrides: Partial<LeadResponse> = {}): LeadResponse {
  return {
    id: 'lead-1', tenantId: 't1', pipelineId: 'p1', stageId: 's2', ownerId: 'u2',
    name: 'Anita Rao', phone: '9876543210', email: 'anita@example.com',
    budgetMin: '1000000', budgetMax: '2000000', currency: 'INR',
    preferredLocation: 'Pune', status: 'ACTIVE',
    createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-02T10:00:00Z',
    ...overrides,
  };
}

const paged = {
  items: [lead()], page: 0, size: 20, totalElements: 1, totalPages: 1,
};

const commonRoutes = [
  { method: 'GET', url: '/auth/session', body: session },
  { method: 'GET', url: '/pipelines', body: [pipeline] },
  { method: 'GET', url: '/members', body: [member] },
];

afterEach(() => {
  vi.unstubAllGlobals();
  clearCsrfCookie();
});

describe('LeadsPage', () => {
  it('renders leads from the API with stage and owner labels', async () => {
    const { calls } = mockApi([
      ...commonRoutes,
      {
        method: 'GET', url: /\/leads\?/,
        body: {
          items: [
            lead(),
            lead({ id: 'lead-2', name: 'Unassigned Lead', stageId: 's1', ownerId: null }),
          ],
          page: 0, size: 20, totalElements: 2, totalPages: 1,
        },
      },
    ]);

    renderWithProviders(<LeadsPage />, { route: '/leads' });

    expect(await screen.findByText('Anita Rao')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Leads' });
    expect(within(table).getByText('Sales · Qualified')).toBeInTheDocument();
    expect(within(table).getByText('Manager User')).toBeInTheDocument();
    expect(within(table).getByText('Unassigned')).toBeInTheDocument();
    const listCall = calls.find((call) => /\/leads\?/.test(call.url));
    expect(listCall?.url).toContain('page=0');
    expect(listCall?.url).toContain('size=20');
  });

  it('sends search, stage, owner and unassigned filters to the API', async () => {
    const { calls } = mockApi([
      ...commonRoutes,
      {
        method: 'GET', url: /\/leads\?/,
        body: (call: RecordedCall) => call.url.includes('unassigned=true')
          ? {
              items: [lead({ id: 'lead-2', name: 'Unassigned Lead', ownerId: null })],
              page: 0, size: 20, totalElements: 1, totalPages: 1,
            }
          : {
              items: [lead(), lead({ id: 'lead-2', name: 'Unassigned Lead', ownerId: null })],
              page: 0, size: 20, totalElements: 2, totalPages: 1,
            },
      },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<LeadsPage />, { route: '/leads' });
    expect(await screen.findByText('Anita Rao')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search leads'), 'Anita');
    expect(calls.some((call) => call.url.includes('search=Anita'))).toBe(true);

    await user.click(screen.getByRole('combobox', { name: 'Stage' }));
    await user.click(await screen.findByRole('option', { name: /Sales.*Qualified/ }));
    expect(calls.some((call) => call.url.includes('stageId=s2'))).toBe(true);

    await user.click(screen.getByRole('combobox', { name: 'Owner' }));
    await user.click(await screen.findByRole('option', { name: 'Manager User' }));
    expect(calls.some((call) => call.url.includes('ownerId=u2'))).toBe(true);

    await user.click(screen.getByRole('combobox', { name: 'Owner' }));
    await user.click(await screen.findByRole('option', { name: 'Unassigned' }));
    const lastListCall = calls.filter((call) => /\/leads\?/.test(call.url)).at(-1);
    expect(lastListCall?.url).toContain('unassigned=true');
    expect(lastListCall?.url).not.toContain('ownerId=');

    const table = screen.getByRole('table', { name: 'Leads' });
    expect(within(table).queryByText('Anita Rao')).not.toBeInTheDocument();
    expect(within(table).getByText('Unassigned Lead')).toBeInTheDocument();
  });

  it('creates a lead through the dialog form', async () => {
    setCsrfCookie();
    const { calls } = mockApi([
      ...commonRoutes,
      { method: 'GET', url: /\/leads\?/, body: paged },
      { method: 'POST', url: '/leads', body: lead({ id: 'lead-3', name: 'New Lead' }) },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<LeadsPage />, { route: '/leads' });
    expect(await screen.findByText('Anita Rao')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New lead' }));
    const dialog = await screen.findByRole('dialog', { name: 'New lead' });
    await user.type(within(dialog).getByLabelText('Name'), 'New Lead');
    await user.click(within(dialog).getByRole('combobox', { name: 'Pipeline' }));
    await user.click(await screen.findByRole('option', { name: 'Sales' }));
    await user.click(within(dialog).getByRole('combobox', { name: 'Stage' }));
    await user.click(await screen.findByRole('option', { name: 'Qualified' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create lead' }));

    const post = calls.find((call) => call.init?.method === 'POST' && call.url.endsWith('/leads'));
    expect(post).toBeDefined();
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({
      name: 'New Lead', pipelineId: 'p1', stageId: 's2',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('requests the next page when pagination is used', async () => {
    mockApi([
      ...commonRoutes,
      {
        method: 'GET', url: /\/leads\?/,
        body: { items: [lead()], page: 0, size: 20, totalElements: 25, totalPages: 2 },
      },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<LeadsPage />, { route: '/leads' });
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
  });

  it('shows a retryable error state', async () => {
    const { calls } = mockApi([
      ...commonRoutes,
      { ...errorBody('SERVER_ERROR', 'Failed to load', 500), method: 'GET', url: /\/leads\?/ },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<LeadsPage />, { route: '/leads' });

    expect(await screen.findByText('Unable to load leads.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(calls.filter((call) => /\/leads\?/.test(call.url)).length).toBeGreaterThan(1);
  });

  it('shows an empty state when the API returns no leads', async () => {
    mockApi([
      ...commonRoutes,
      {
        method: 'GET', url: /\/leads\?/,
        body: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 },
      },
    ]);

    renderWithProviders(<LeadsPage />, { route: '/leads' });

    expect(await screen.findByText('No leads found')).toBeInTheDocument();
  });
});
