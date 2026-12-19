import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { LeadDetailPage } from './LeadDetailPage';
import { errorBody, mockApi } from '../../test/fetchMock';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { LeadDetailResponse, LeadResponse, MemberResponse, PipelineResponse, SessionResponse } from '../../lib/api/types';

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

const lead: LeadResponse = {
  id: 'lead-1', tenantId: 't1', pipelineId: 'p1', stageId: 's2', ownerId: 'u2',
  name: 'Anita Rao', phone: '9876543210', email: 'anita@example.com',
  budgetMin: '1000000', budgetMax: '2000000', currency: 'INR',
  preferredLocation: 'Pune', status: 'ACTIVE',
  createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-02T10:00:00Z',
};

const detail: LeadDetailResponse = {
  lead,
  pipelineName: 'Sales',
  stageName: 'Qualified',
  activities: [{
    id: 'a1', leadId: 'lead-1', actorUserId: 'u2', action: 'LEAD_CREATED',
    beforeData: {}, afterData: { name: 'Anita Rao' }, createdAt: '2026-11-01T10:00:00Z',
  }],
};

const pipeline: PipelineResponse = {
  id: 'p1', name: 'Sales', status: 'ACTIVE',
  stages: [
    { id: 's1', pipelineId: 'p1', name: 'New', position: 0, closed: false, color: null },
    { id: 's2', pipelineId: 'p1', name: 'Qualified', position: 1, closed: false, color: null },
  ],
};

const members: MemberResponse[] = [
  {
    membershipId: 'm2', userId: 'u2', email: 'manager@example.com',
    fullName: 'Manager User', role: 'MANAGER', status: 'ACTIVE',
  },
  {
    membershipId: 'm3', userId: 'u3', email: 'rep@example.com',
    fullName: 'Sales Rep', role: 'EMPLOYEE', status: 'ACTIVE',
  },
];

function detailRoutes(role = 'OWNER', detailBody: LeadDetailResponse = detail) {
  return [
    {
      method: 'GET', url: '/auth/session',
      body: { ...session, workspaces: [{ ...session.workspaces[0]!, role }] },
    },
    { method: 'GET', url: '/leads/lead-1', body: detailBody },
    { method: 'GET', url: '/pipelines', body: [pipeline] },
    { method: 'GET', url: '/members', body: members },
  ];
}

function renderDetail() {
  return renderWithProviders(
    <Routes>
      <Route path="/leads/:leadId" element={<LeadDetailPage />} />
      <Route path="/leads" element={<div>Lead list destination</div>} />
    </Routes>,
    { route: '/leads/lead-1' },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LeadDetailPage', () => {
  it('renders lead details and the activity timeline from the API', async () => {
    mockApi(detailRoutes());

    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Anita Rao' })).toBeInTheDocument();
    expect(screen.getByText('Sales · Qualified')).toBeInTheDocument();
    expect(screen.getByText('anita@example.com')).toBeInTheDocument();
    const activityList = screen.getByRole('list', { name: 'Lead activity' });
    expect(activityList).toBeInTheDocument();
    expect(within(activityList).getByText('Lead created')).toBeInTheDocument();
    expect(within(activityList).getByText(/Manager User/)).toBeInTheDocument();
  });

  it('changes stage, unassigns and reassigns the lead', async () => {
    const { calls } = mockApi([
      ...detailRoutes(),
      { method: 'PATCH', url: '/leads/lead-1/stage', body: lead },
      { method: 'PATCH', url: '/leads/lead-1/assign', body: lead },
    ]);
    const user = userEvent.setup();

    renderDetail();
    expect(await screen.findByRole('heading', { name: 'Anita Rao' })).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Change stage' }));
    await user.click(await screen.findByRole('option', { name: 'New' }));
    await user.click(await screen.findByRole('button', { name: 'Update status' }));
    const stageCall = calls.find((call) => call.url.endsWith('/leads/lead-1/stage'));
    expect(JSON.parse(String(stageCall?.init?.body))).toEqual({ stageId: 's1' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Update status' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('combobox', { name: 'Assign owner' }));
    await user.click(await screen.findByRole('option', { name: 'Unassigned' }));
    const unassignCall = calls.find((call) =>
      call.url.endsWith('/leads/lead-1/assign') && JSON.parse(String(call.init?.body)).ownerId === null);
    expect(unassignCall).toBeDefined();

    await user.click(screen.getByRole('combobox', { name: 'Assign owner' }));
    await user.click(await screen.findByRole('option', { name: 'Sales Rep' }));
    const assignCall = calls.find((call) =>
      call.url.endsWith('/leads/lead-1/assign') && JSON.parse(String(call.init?.body)).ownerId === 'u3');
    expect(assignCall).toBeDefined();
  });

  it('soft-deletes the lead after confirmation and returns to the list', async () => {
    const { calls } = mockApi([
      ...detailRoutes(),
      { method: 'DELETE', url: '/leads/lead-1', status: 204, body: null },
    ]);
    const user = userEvent.setup();

    renderDetail();
    await screen.findByRole('heading', { name: 'Anita Rao' });
    await user.click(screen.getByRole('button', { name: 'Delete lead' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lead?' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText('Lead list destination')).toBeInTheDocument();
    expect(calls.some((call) => call.url.endsWith('/leads/lead-1') && call.init?.method === 'DELETE')).toBe(true);
  });

  it('hides mutation controls from employees', async () => {
    mockApi(detailRoutes('EMPLOYEE'));

    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Anita Rao' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Change stage' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Assign owner' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete lead' })).not.toBeInTheDocument();
  });

  it('lets an employee change the stage of an assigned lead', async () => {
    mockApi([
      {
        method: 'GET', url: '/auth/session',
        body: {
          ...session, userId: 'u2',
          workspaces: [{ ...session.workspaces[0]!, role: 'EMPLOYEE' }],
        },
      },
      { method: 'GET', url: '/leads/lead-1', body: detail },
      { method: 'GET', url: '/pipelines', body: [pipeline] },
      { method: 'GET', url: '/members', body: members },
      { method: 'PATCH', url: '/leads/lead-1/stage', body: lead },
    ]);

    renderDetail();

    expect(await screen.findByRole('combobox', { name: 'Change stage' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Assign owner' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete lead' })).not.toBeInTheDocument();
  });

  it('shows a retryable error when the lead cannot be loaded', async () => {
    const { calls } = mockApi([
      { method: 'GET', url: '/auth/session', body: session },
      { ...errorBody('NOT_FOUND', 'Lead not found', 404), method: 'GET', url: '/leads/lead-1' },
      { method: 'GET', url: '/pipelines', body: [pipeline] },
      { method: 'GET', url: '/members', body: members },
    ]);
    const user = userEvent.setup();

    renderDetail();

    expect(await screen.findByText('Unable to load lead.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(calls.filter((call) => call.url.endsWith('/leads/lead-1')).length).toBeGreaterThan(1);
  });

  it('shows an empty activity state when there are no events', async () => {
    mockApi(detailRoutes('OWNER', { ...detail, activities: [] }));

    renderDetail();

    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Lead activity' })).not.toBeInTheDocument();
  });
});
