import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeadsPage } from './LeadsPage';
import { errorBody, mockApi } from '../../test/fetchMock';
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
    { id: 's1', pipelineId: 'p1', name: 'New', position: 1, closed: false, color: null, stageType: 'OPEN' },
    { id: 's2', pipelineId: 'p1', name: 'Qualified', position: 2, closed: false, color: null, stageType: 'OPEN' },
  ],
};

const member = {
  membershipId: 'm2', userId: 'u2', email: 'manager@example.com',
  fullName: 'Manager User', role: 'MANAGER', status: 'ACTIVE',
};

const sources = [
  { id: 'src-web', name: 'Website', icon: null, active: true, system: true },
  { id: 'src-fb', name: 'Facebook Ads', icon: null, active: true, system: true },
];

function lead(overrides: Partial<LeadResponse> = {}): LeadResponse {
  const base: LeadResponse = {
    id: 'lead-1', tenantId: 't1', pipelineId: 'p1', stageId: 's2', ownerId: 'u2',
    name: 'Anita Rao', phone: '+919876543210', email: 'anita@example.com',
    budgetMin: '1000000', budgetMax: '2000000', currency: 'INR',
    preferredLocation: 'Pune', status: 'ACTIVE',
    createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-02T10:00:00Z',
    company: 'Acme', sourceId: 'src-fb', sourceName: 'Facebook Ads',
    campaignId: null, campaignName: 'Spring Campaign', priority: 'MEDIUM',
    stageName: 'Qualified', stageType: 'OPEN', ownerName: 'Manager User',
  };
  return { ...base, ...overrides };
}

const paged = {
  items: [lead()], page: 0, size: 20, totalElements: 1, totalPages: 1,
};

const commonRoutes = [
  { method: 'GET', url: '/auth/session', body: session },
  { method: 'GET', url: '/pipelines', body: [pipeline] },
  { method: 'GET', url: '/members', body: [member] },
  { method: 'GET', url: '/lead-sources', body: sources },
  { method: 'GET', url: '/campaigns', body: [] },
  { method: 'GET', url: /\/leads\/counts/, body: { unassigned: 1, untouched: 2 } },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LeadsPage (All Leads)', () => {
  it('renders the BRD header, tabs with counts and leads from the API', async () => {
    const { calls } = mockApi([
      ...commonRoutes,
      {
        method: 'GET', url: /\/leads\?/,
        body: {
          items: [
            lead(),
            lead({ id: 'lead-2', name: 'Unassigned Lead', stageId: 's1', stageName: 'New', ownerId: null, ownerName: null }),
          ],
          page: 0, size: 20, totalElements: 2, totalPages: 1,
        },
      },
    ]);

    renderWithProviders(<LeadsPage />, { route: '/leads' });

    expect(await screen.findByText('Lead Management')).toBeInTheDocument();
    expect(screen.getByText('Track and manage leads from all sources')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download All' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bulk Import' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add lead/ })).toBeInTheDocument();
    expect(await screen.findByText('Anita Rao')).toBeInTheDocument();
    expect(await screen.findByText('Unassigned (1)')).toBeInTheDocument();
    expect(screen.getByText('Untouched (2)')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Leads' });
    expect(within(table).getByText('Manager User')).toBeInTheDocument();
    expect(within(table).getAllByText('Facebook Ads').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('Spring Campaign').length).toBeGreaterThan(0);
    const listCall = calls.find((call) => /\/leads\?/.test(call.url));
    expect(listCall?.url).toContain('page=0');
    expect(listCall?.url).toContain('size=20');
  });

  it('sends debounced search and multi-select filters to the API', async () => {
    // MUI menu interactions are slow under load; allow extra time.
    const { calls } = mockApi([
      ...commonRoutes,
      {
        method: 'GET', url: /\/leads\?/,
        body: (call: RecordedCall) => call.url.includes('assignees=__unassigned__')
          || call.url.includes('includeUnassigned=true')
          ? {
              items: [lead({ id: 'lead-2', name: 'Unassigned Lead', ownerId: null, ownerName: null })],
              page: 0, size: 20, totalElements: 1, totalPages: 1,
            }
          : {
              items: [lead()], page: 0, size: 20, totalElements: 1, totalPages: 1,
            },
      },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<LeadsPage />, { route: '/leads' });
    expect(await screen.findByText('Anita Rao')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search leads'), 'Anita');
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes('search=Anita'))).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: /All statuses/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Qualified' }));
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes('stageIds=s2'))).toBe(true);
    });
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: /All assignees/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manager User' }));
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes('assigneeIds=u2'))).toBe(true);
    });
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: /All assignees/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Unassigned' }));
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes('includeUnassigned=true'))).toBe(true);
    });
  }, 30000);

  it('creates a lead through the BRD Add lead dialog', async () => {
    const { calls } = mockApi([
      ...commonRoutes,
      { method: 'GET', url: /\/leads\?/, body: paged },
      { method: 'POST', url: '/leads', body: lead({ id: 'lead-3', name: 'New Lead' }) },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<LeadsPage />, { route: '/leads' });
    expect(await screen.findByText('Anita Rao')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add lead/ }));
    const dialog = await screen.findByRole('dialog', { name: /Add new lead/ });
    await user.type(within(dialog).getByLabelText('Name'), 'New Lead');
    await user.type(within(dialog).getByLabelText('Phone'), '9876543210');
    // Lead Source defaults to Website; the submit button enables once valid.
    const submit = within(dialog).getByRole('button', { name: 'Add lead' });
    await waitFor(() => expect(submit).not.toBeDisabled());
    await user.click(submit);

    const post = calls.find((call) => call.init?.method === 'POST' && call.url.endsWith('/leads'));
    expect(post).toBeDefined();
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({
      name: 'New Lead', pipelineId: 'p1', stageId: 's1', sourceId: 'src-web',
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Add new lead/ })).not.toBeInTheDocument());
  });

  it('shows bulk actions after selecting a row', async () => {
    mockApi([
      ...commonRoutes,
      { method: 'GET', url: /\/leads\?/, body: paged },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<LeadsPage />, { route: '/leads' });
    expect(await screen.findByText('Anita Rao')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Select Anita Rao' }));
    expect(await screen.findByText('1 selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assign to' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export selected' })).toBeInTheDocument();
  });

  it('requests the next page when pagination is used', async () => {
    mockApi([
      ...commonRoutes,
      {
        method: 'GET', url: /\/leads\?/,
        body: { items: [lead()], page: 0, size: 20, totalElements: 25, totalPages: 2 },
      },
    ]);

    renderWithProviders(<LeadsPage />, { route: '/leads' });
    expect(await screen.findByText('Showing 1–20 of 25 leads')).toBeInTheDocument();

    // fireEvent (single dispatch): user.click can double-fire when the button
    // re-renders mid-click under load, skipping a page.
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Showing 21–25 of 25 leads')).toBeInTheDocument();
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