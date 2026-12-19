import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { campaignsApi, sourcesApi } from '../../lib/api/lookups';
import { membersApi } from '../../lib/api/members';
import { pipelinesApi } from '../../lib/api/pipelines';
import { whatsAppApi, whatsAppAutomationsApi, whatsAppTemplatesApi } from '../../lib/api/whatsapp';
import type {
  UpsertWhatsAppAutomation,
  WhatsAppAutomationResponse,
  WhatsAppTriggerType,
} from '../../lib/api/types';
import { formatDateIst, formatTimeIst } from '../../lib/formatDate';
import { canManageMarketing } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

const TRIGGERS: Array<{ value: WhatsAppTriggerType; label: string }> = [
  { value: 'NEW_LEAD_CREATED', label: 'New lead created' },
  { value: 'MESSAGE_RECEIVED', label: 'New WhatsApp message received' },
  { value: 'KEYWORD_MATCH', label: 'Message contains keyword' },
  { value: 'LEAD_STATUS_CHANGED', label: 'Lead status changed' },
  { value: 'FOLLOWUP_CREATED', label: 'Follow-up created' },
  { value: 'FOLLOWUP_MISSED', label: 'Follow-up missed' },
  { value: 'NO_REPLY', label: 'No reply from lead' },
];

const ACTION_TYPES = [
  'SEND_TEMPLATE', 'SEND_TEXT', 'ASSIGN', 'CHANGE_STATUS', 'ADD_TAG', 'CREATE_FOLLOWUP', 'NOTIFY_ASSIGNEE',
] as const;
type ActionType = (typeof ACTION_TYPES)[number];

const ACTION_LABELS: Record<ActionType, string> = {
  SEND_TEMPLATE: 'Send template message',
  SEND_TEXT: 'Send text message',
  ASSIGN: 'Assign to employee',
  CHANGE_STATUS: 'Change lead status',
  ADD_TAG: 'Add tag',
  CREATE_FOLLOWUP: 'Create follow-up',
  NOTIFY_ASSIGNEE: 'Notify assigned employee',
};

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface ActionDraft {
  type: ActionType;
  delayMinutes: string;
  text: string;
  templateId: string;
  parameters: string[];
  assignedUserId: string;
  stageId: string;
  tag: string;
  hoursAfter: string;
  note: string;
  message: string;
}

const emptyAction = (type: ActionType = 'SEND_TEXT'): ActionDraft => ({
  type, delayMinutes: '0', text: '', templateId: '', parameters: [],
  assignedUserId: '', stageId: '', tag: '', hoursAfter: '24', note: '', message: '',
});

interface BuilderForm {
  name: string;
  triggerType: WhatsAppTriggerType;
  keyword: string;
  noReplyHours: string;
  sourceId: string;
  campaignId: string;
  statusStageId: string;
  assignedUserId: string;
  workingHoursOnly: boolean;
  workStart: string;
  workEnd: string;
  workDays: number[];
  actions: ActionDraft[];
  active: boolean;
}

const EMPTY_BUILDER: BuilderForm = {
  name: '', triggerType: 'NEW_LEAD_CREATED', keyword: '', noReplyHours: '24',
  sourceId: '', campaignId: '', statusStageId: '', assignedUserId: '',
  workingHoursOnly: false, workStart: '09:00', workEnd: '19:00', workDays: [1, 2, 3, 4, 5, 6],
  actions: [emptyAction('SEND_TEMPLATE')], active: true,
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function templateVarCount(body: string): number {
  const matches = body.match(/\{\{(\d+)\}\}/g) ?? [];
  return matches.reduce((max, m) => Math.max(max, Number(m.replace(/\D/g, '')) || 0), 0);
}

export function WhatsAppAutomationsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageMarketing(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'automations' | 'runs'>('automations');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<WhatsAppAutomationResponse | null>(null);
  const [builder, setBuilder] = useState<BuilderForm>(EMPTY_BUILDER);
  const [menuAutomation, setMenuAutomation] = useState<WhatsAppAutomationResponse | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WhatsAppAutomationResponse | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const automations = useQuery({
    queryKey: queryKeys.whatsappAutomations(tenantId),
    queryFn: whatsAppAutomationsApi.list,
    enabled: Boolean(tenantId),
  });

  const runs = useQuery({
    queryKey: queryKeys.whatsappAutomationRuns(tenantId),
    queryFn: () => whatsAppAutomationsApi.runs(0, 50),
    enabled: Boolean(tenantId) && tab === 'runs',
    refetchInterval: tab === 'runs' ? 10_000 : false,
  });

  const templates = useQuery({
    queryKey: queryKeys.whatsappTemplates(tenantId),
    queryFn: whatsAppTemplatesApi.list,
    enabled: Boolean(tenantId) && builderOpen,
  });

  const settings = useQuery({
    queryKey: queryKeys.whatsappSettings(tenantId),
    queryFn: whatsAppApi.getSettings,
    enabled: Boolean(tenantId),
  });

  const sources = useQuery({
    queryKey: queryKeys.sources(tenantId),
    queryFn: sourcesApi.list,
    enabled: Boolean(tenantId) && builderOpen,
  });

  const campaigns = useQuery({
    queryKey: queryKeys.campaigns(tenantId),
    queryFn: () => campaignsApi.list(),
    enabled: Boolean(tenantId) && builderOpen,
  });

  const pipelines = useQuery({
    queryKey: queryKeys.pipelines,
    queryFn: pipelinesApi.list,
    enabled: Boolean(tenantId) && builderOpen,
  });

  const members = useQuery({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId) && builderOpen,
  });

  const sandbox = settings.data?.sandbox ?? true;
  const approvedTemplates = (templates.data ?? []).filter(
    (t) => sandbox || t.status === 'APPROVED',
  );
  const stageOptions = useMemo(() => {
    const options: Array<{ id: string; label: string }> = [];
    (pipelines.data ?? []).forEach((pipeline) => {
      pipeline.stages.slice().sort((a, b) => a.position - b.position).forEach((stage) => {
        options.push({
          id: stage.id,
          label: (pipelines.data?.length ?? 0) > 1 ? `${pipeline.name} · ${stage.name}` : stage.name,
        });
      });
    });
    return options;
  }, [pipelines.data]);

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.whatsappAutomations(tenantId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.whatsappAutomationRuns(tenantId) });
  };

  const toPayload = (): UpsertWhatsAppAutomation => {
    const triggerConfig: Record<string, unknown> = {};
    if (builder.triggerType === 'KEYWORD_MATCH') triggerConfig.keyword = builder.keyword.trim();
    if (builder.triggerType === 'NO_REPLY') triggerConfig.noReplyHours = Number(builder.noReplyHours || 24);
    const conditions: Record<string, unknown> = {};
    if (builder.sourceId) conditions.sourceId = builder.sourceId;
    if (builder.campaignId) conditions.campaignId = builder.campaignId;
    if (builder.statusStageId) conditions.statusId = builder.statusStageId;
    if (builder.assignedUserId) conditions.assignedUserId = builder.assignedUserId;
    if (builder.workingHoursOnly) {
      conditions.workingHoursOnly = true;
      conditions.workStart = builder.workStart;
      conditions.workEnd = builder.workEnd;
      conditions.workDays = builder.workDays;
    }
    const actions = builder.actions.map((action) => {
      const base: Record<string, unknown> = {
        type: action.type,
        delayMinutes: Number(action.delayMinutes || 0),
      };
      if (action.type === 'SEND_TEXT') base.text = action.text;
      if (action.type === 'SEND_TEMPLATE') {
        base.templateId = action.templateId;
        base.parameters = action.parameters;
      }
      if (action.type === 'ASSIGN') base.assignedUserId = action.assignedUserId;
      if (action.type === 'CHANGE_STATUS') base.stageId = action.stageId;
      if (action.type === 'ADD_TAG') base.tag = action.tag.trim();
      if (action.type === 'CREATE_FOLLOWUP') {
        base.hoursAfter = Number(action.hoursAfter || 24);
        base.note = action.note;
      }
      if (action.type === 'NOTIFY_ASSIGNEE') base.message = action.message;
      return base;
    });
    return {
      name: builder.name.trim(),
      triggerType: builder.triggerType,
      triggerConfig,
      conditions,
      actions,
      active: builder.active,
    };
  };

  const saveMutation = useMutation({
    mutationFn: () => (editing
      ? whatsAppAutomationsApi.update(editing.id, toPayload())
      : whatsAppAutomationsApi.create(toPayload())),
    onSuccess: async () => {
      setBuilderOpen(false);
      setEditing(null);
      setSnackbar(editing ? 'Automation updated.' : 'Automation created.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save automation.'),
  });

  const toggleMutation = useMutation({
    mutationFn: (input: { id: string; active: boolean }) => whatsAppAutomationsApi.setActive(input.id, input.active),
    onSuccess: async () => { await invalidate(); },
    onError: (error: unknown) => showError(error, 'Unable to change automation status.'),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => whatsAppAutomationsApi.duplicate(id),
    onSuccess: async () => {
      setSnackbar('Automation duplicated (copy is off).');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to duplicate automation.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => whatsAppAutomationsApi.remove(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSnackbar('Automation deleted.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete automation.'),
  });

  const openAdd = () => { setEditing(null); setBuilder(EMPTY_BUILDER); setBuilderOpen(true); };

  const openEdit = (automation: WhatsAppAutomationResponse) => {
    setEditing(automation);
    const triggerConfig = asRecord(automation.triggerConfig);
    const conditions = asRecord(automation.conditions);
    const actionsRaw = Array.isArray(automation.actions) ? automation.actions : [];
    setBuilder({
      name: automation.name,
      triggerType: automation.triggerType,
      keyword: asString(triggerConfig.keyword),
      noReplyHours: asString(triggerConfig.noReplyHours) || '24',
      sourceId: asString(conditions.sourceId),
      campaignId: asString(conditions.campaignId),
      statusStageId: asString(conditions.statusId),
      assignedUserId: asString(conditions.assignedUserId),
      workingHoursOnly: Boolean(conditions.workingHoursOnly),
      workStart: asString(conditions.workStart) || '09:00',
      workEnd: asString(conditions.workEnd) || '19:00',
      workDays: Array.isArray(conditions.workDays) && conditions.workDays.length
        ? (conditions.workDays as unknown[]).map((d) => Number(d))
        : [1, 2, 3, 4, 5, 6],
      active: automation.active,
      actions: actionsRaw.length ? actionsRaw.map((raw) => {
        const action = asRecord(raw);
        const type = ACTION_TYPES.includes(action.type as ActionType) ? (action.type as ActionType) : 'SEND_TEXT';
        return {
          ...emptyAction(type),
          delayMinutes: asString(action.delayMinutes) || '0',
          text: asString(action.text),
          templateId: asString(action.templateId),
          parameters: Array.isArray(action.parameters) ? (action.parameters as unknown[]).map((p) => String(p)) : [],
          assignedUserId: asString(action.assignedUserId),
          stageId: asString(action.stageId),
          tag: asString(action.tag),
          hoursAfter: asString(action.hoursAfter) || '24',
          note: asString(action.note),
          message: asString(action.message),
        };
      }) : [emptyAction()],
    });
    setBuilderOpen(true);
  };

  const updateAction = (index: number, patch: Partial<ActionDraft>) => {
    setBuilder((prev) => ({
      ...prev,
      actions: prev.actions.map((action, i) => (i === index ? { ...action, ...patch } : action)),
    }));
  };

  const actionsSummary = (automation: WhatsAppAutomationResponse): string => {
    const actions = Array.isArray(automation.actions) ? automation.actions : [];
    if (!actions.length) return '—';
    return actions.map((raw) => {
      const action = asRecord(raw);
      const type = asString(action.type) as ActionType;
      const label = ACTION_LABELS[type] ?? type;
      const delay = Number(action.delayMinutes ?? 0);
      return delay > 0 ? `${label} (+${delay}m)` : label;
    }).join(' → ');
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">WhatsApp Automations</Typography>
          <Typography color="text.secondary">Trigger-based WhatsApp actions with run logs</Typography>
        </div>
        {mayManage && tab === 'automations' && (
          <Button variant="contained" onClick={openAdd}>+ New automation</Button>
        )}
      </Stack>

      {sandbox && tab === 'automations' && (
        <Alert severity="warning">
          <strong>Sandbox mode:</strong> sends are simulated locally. Automations still run and log normally;
          saving Meta credentials in Settings switches sending to live.
        </Alert>
      )}

      <Tabs value={tab} onChange={(_, value: 'automations' | 'runs') => setTab(value)} aria-label="WhatsApp automations tabs">
        <Tab value="automations" label="Automations" />
        <Tab value="runs" label="Run logs" />
      </Tabs>

      {tab === 'automations' && (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <TableContainer sx={{ maxHeight: 720 }}>
            {automations.isLoading && <LoadingView label="Loading automations…" />}
            {automations.isError && <ErrorView message="Unable to load automations." onRetry={() => automations.refetch()} />}
            {automations.data && automations.data.length === 0 && !automations.isLoading && (
              <Box sx={{ p: 2 }}>
                <EmptyState
                  title="No automations yet"
                  description="Create an automation to message leads automatically."
                  action={mayManage ? <Button variant="contained" onClick={openAdd}>+ New automation</Button> : undefined}
                />
              </Box>
            )}
            {automations.data && automations.data.length > 0 && (
              <Table aria-label="WhatsApp automations" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Trigger</TableCell>
                    <TableCell>Actions</TableCell>
                    <TableCell align="right">Runs</TableCell>
                    <TableCell>Last run</TableCell>
                    <TableCell>Active</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {automations.data.map((automation) => (
                    <TableRow key={automation.id} hover>
                      <TableCell sx={{ fontWeight: 600 }}>{automation.name}</TableCell>
                      <TableCell>{TRIGGERS.find((t) => t.value === automation.triggerType)?.label ?? automation.triggerType}</TableCell>
                      <TableCell sx={{ maxWidth: 360 }}>
                        <Typography sx={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={actionsSummary(automation)}>
                          {actionsSummary(automation)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{automation.runsCount}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {automation.lastRunAt ? `${formatDateIst(automation.lastRunAt)}, ${formatTimeIst(automation.lastRunAt)}` : '—'}
                      </TableCell>
                      <TableCell>
                        <Switch
                          size="small"
                          checked={automation.active}
                          disabled={!mayManage || toggleMutation.isPending}
                          onChange={(event) => toggleMutation.mutate({ id: automation.id, active: event.target.checked })}
                          inputProps={{ 'aria-label': `Active for ${automation.name}` }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          aria-label={`Actions for ${automation.name}`}
                          onClick={(event) => { setMenuAutomation(automation); setMenuAnchor(event.currentTarget); }}
                        >
                          ⋮
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TableContainer>
        </Paper>
      )}

      {tab === 'runs' && (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <TableContainer sx={{ maxHeight: 720 }}>
            {runs.isLoading && <LoadingView label="Loading run logs…" />}
            {runs.isError && <ErrorView message="Unable to load run logs." onRetry={() => runs.refetch()} />}
            {runs.data && runs.data.items.length === 0 && !runs.isLoading && (
              <Box sx={{ p: 2 }}>
                <EmptyState title="No runs yet" description="Automation runs will appear here with their result." />
              </Box>
            )}
            {runs.data && runs.data.items.length > 0 && (
              <Table aria-label="Automation run logs" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Time</TableCell>
                    <TableCell>Automation</TableCell>
                    <TableCell>Lead</TableCell>
                    <TableCell>Trigger</TableCell>
                    <TableCell>Result</TableCell>
                    <TableCell>Error</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {runs.data.items.map((run) => (
                    <TableRow key={run.id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {formatDateIst(run.startedAt)}
                        <Typography variant="caption" color="text.secondary" display="block">{formatTimeIst(run.startedAt)}</Typography>
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{run.automationName}</TableCell>
                      <TableCell>
                        {run.leadId ? (
                          <Button
                            variant="text"
                            size="small"
                            onClick={() => navigate(`/leads/${run.leadId}`)}
                            sx={{ textTransform: 'none', p: 0, minWidth: 0, color: '#2563eb', fontWeight: 600 }}
                          >
                            View lead
                          </Button>
                        ) : '—'}
                      </TableCell>
                      <TableCell>{run.triggerEvent}</TableCell>
                      <TableCell>
                        <Chip
                          label={run.status === 'SUCCESS' ? 'Success' : 'Failed'}
                          size="small"
                          sx={run.status === 'SUCCESS'
                            ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 700 }
                            : { bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell sx={{ maxWidth: 320 }}>
                        <Typography sx={{ fontSize: 12.5, color: run.error ? 'error.main' : 'text.secondary' }} noWrap title={run.error ?? undefined}>
                          {run.error ?? '—'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TableContainer>
        </Paper>
      )}

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor && menuAutomation)} onClose={() => setMenuAnchor(null)}>
        {menuAutomation && (
          <>
            {mayManage && (
              <MenuItem onClick={() => { setMenuAnchor(null); openEdit(menuAutomation); }}>Edit</MenuItem>
            )}
            {mayManage && (
              <MenuItem onClick={() => { setMenuAnchor(null); duplicateMutation.mutate(menuAutomation.id); }}>Duplicate</MenuItem>
            )}
            {mayManage && (
              <MenuItem sx={{ color: 'error.main' }} onClick={() => { setDeleteTarget(menuAutomation); setMenuAnchor(null); }}>
                Delete
              </MenuItem>
            )}
          </>
        )}
      </Menu>

      <Dialog open={builderOpen} onClose={() => setBuilderOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Edit automation' : 'New automation'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            <TextField label="Name" fullWidth required value={builder.name} onChange={(e) => setBuilder({ ...builder, name: e.target.value })} />

            <Box>
              <Typography variant="subtitle2" gutterBottom>1 · Trigger</Typography>
              <TextField
                select
                label="Trigger"
                fullWidth
                value={builder.triggerType}
                onChange={(e) => setBuilder({ ...builder, triggerType: e.target.value as WhatsAppTriggerType })}
              >
                {TRIGGERS.map((trigger) => (
                  <MenuItem key={trigger.value} value={trigger.value}>{trigger.label}</MenuItem>
                ))}
              </TextField>
              {builder.triggerType === 'KEYWORD_MATCH' && (
                <TextField
                  label="Keyword (message contains)"
                  fullWidth
                  sx={{ mt: 1.5 }}
                  placeholder="e.g. price"
                  value={builder.keyword}
                  onChange={(e) => setBuilder({ ...builder, keyword: e.target.value })}
                />
              )}
              {builder.triggerType === 'NO_REPLY' && (
                <TextField
                  label="No reply for (hours)"
                  type="number"
                  fullWidth
                  inputProps={{ min: 1 }}
                  sx={{ mt: 1.5, maxWidth: 260 }}
                  value={builder.noReplyHours}
                  onChange={(e) => setBuilder({ ...builder, noReplyHours: e.target.value })}
                />
              )}
            </Box>

            <Divider />
            <Box>
              <Typography variant="subtitle2" gutterBottom>2 · Conditions (optional)</Typography>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField select label="Source" fullWidth value={builder.sourceId} onChange={(e) => setBuilder({ ...builder, sourceId: e.target.value })}>
                    <MenuItem value="">Any source</MenuItem>
                    {(sources.data ?? []).filter((s) => s.active).map((source) => (
                      <MenuItem key={source.id} value={source.id}>{source.name}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField select label="Campaign" fullWidth value={builder.campaignId} onChange={(e) => setBuilder({ ...builder, campaignId: e.target.value })}>
                    <MenuItem value="">Any campaign</MenuItem>
                    {(campaigns.data ?? []).map((campaign) => (
                      <MenuItem key={campaign.id} value={campaign.id}>{campaign.name}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField select label="Status" fullWidth value={builder.statusStageId} onChange={(e) => setBuilder({ ...builder, statusStageId: e.target.value })}>
                    <MenuItem value="">Any status</MenuItem>
                    {stageOptions.map((stage) => (
                      <MenuItem key={stage.id} value={stage.id}>{stage.label}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField select label="Assigned to" fullWidth value={builder.assignedUserId} onChange={(e) => setBuilder({ ...builder, assignedUserId: e.target.value })}>
                    <MenuItem value="">Anyone</MenuItem>
                    {(members.data ?? []).map((member) => (
                      <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
              </Grid>
              <FormControlLabel
                control={(
                  <Switch
                    checked={builder.workingHoursOnly}
                    onChange={(e) => setBuilder({ ...builder, workingHoursOnly: e.target.checked })}
                    inputProps={{ 'aria-label': 'Working hours only' }}
                  />
                )}
                label="Working hours only"
                sx={{ mt: 1 }}
              />
              {builder.workingHoursOnly && (
                <Stack spacing={1.5} sx={{ mt: 1 }}>
                  <Stack direction="row" spacing={1.5}>
                    <TextField label="From" type="time" fullWidth InputLabelProps={{ shrink: true }} value={builder.workStart} onChange={(e) => setBuilder({ ...builder, workStart: e.target.value })} />
                    <TextField label="To" type="time" fullWidth InputLabelProps={{ shrink: true }} value={builder.workEnd} onChange={(e) => setBuilder({ ...builder, workEnd: e.target.value })} />
                  </Stack>
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                    {DAY_LABELS.map((label, index) => {
                      const day = index + 1;
                      const checked = builder.workDays.includes(day);
                      return (
                        <FormControlLabel
                          key={label}
                          control={(
                            <Checkbox
                              size="small"
                              checked={checked}
                              onChange={(e) => setBuilder({
                                ...builder,
                                workDays: e.target.checked
                                  ? [...builder.workDays, day].sort((a, b) => a - b)
                                  : builder.workDays.filter((d) => d !== day),
                              })}
                            />
                          )}
                          label={label}
                          sx={{ mr: 0.5 }}
                        />
                      );
                    })}
                  </Stack>
                </Stack>
              )}
            </Box>

            <Divider />
            <Box>
              <Typography variant="subtitle2" gutterBottom>3 · Actions (run in order)</Typography>
              <Stack spacing={2}>
                {builder.actions.map((action, index) => {
                  const template = approvedTemplates.find((t) => t.id === action.templateId);
                  const paramCount = template ? templateVarCount(template.body) : action.parameters.length;
                  return (
                    <Paper key={index} variant="outlined" sx={{ p: 1.75, borderRadius: 2 }}>
                      <Stack spacing={1.5}>
                        <Stack direction="row" spacing={1.5} alignItems="flex-start">
                          <TextField
                            select
                            label={`Action ${index + 1}`}
                            size="small"
                            value={action.type}
                            onChange={(e) => updateAction(index, { ...emptyAction(e.target.value as ActionType), type: e.target.value as ActionType })}
                            sx={{ minWidth: 210 }}
                          >
                            {ACTION_TYPES.map((value) => (
                              <MenuItem key={value} value={value}>{ACTION_LABELS[value]}</MenuItem>
                            ))}
                          </TextField>
                          <TextField
                            label="Delay (minutes)"
                            type="number"
                            size="small"
                            inputProps={{ min: 0 }}
                            value={action.delayMinutes}
                            onChange={(e) => updateAction(index, { delayMinutes: e.target.value })}
                            sx={{ width: 140 }}
                          />
                          <IconButton
                            aria-label={`Remove action ${index + 1}`}
                            color="error"
                            onClick={() => setBuilder((prev) => ({
                              ...prev,
                              actions: prev.actions.filter((_, i) => i !== index),
                            }))}
                            sx={{ mt: 0.5 }}
                          >
                            ×
                          </IconButton>
                        </Stack>

                        {action.type === 'SEND_TEXT' && (
                          <TextField
                            label="Message text"
                            fullWidth
                            multiline
                            minRows={2}
                            placeholder="Hi {{lead_name}}, …"
                            value={action.text}
                            onChange={(e) => updateAction(index, { text: e.target.value })}
                            helperText="Variables: {{lead_name}} {{assignee_name}} {{company}} {{phone}}. Only sends inside the 24-hour window."
                          />
                        )}
                        {action.type === 'SEND_TEMPLATE' && (
                          <Stack spacing={1.5}>
                            <TextField
                              select
                              label="Template"
                              fullWidth
                              value={action.templateId}
                              onChange={(e) => {
                                const next = approvedTemplates.find((t) => t.id === e.target.value);
                                const count = next ? templateVarCount(next.body) : 0;
                                updateAction(index, {
                                  templateId: e.target.value,
                                  parameters: Array.from({ length: count }, (_, i) => action.parameters[i] ?? ''),
                                });
                              }}
                            >
                              <MenuItem value="">Choose a template</MenuItem>
                              {approvedTemplates.map((template) => (
                                <MenuItem key={template.id} value={template.id}>
                                  {template.name} ({template.language})
                                </MenuItem>
                              ))}
                            </TextField>
                            {template && paramCount > 0 && (
                              <Stack spacing={1.25}>
                                {Array.from({ length: paramCount }, (_, i) => (
                                  <TextField
                                    key={i}
                                    label={`Value for {{${i + 1}}}`}
                                    fullWidth
                                    size="small"
                                    value={action.parameters[i] ?? ''}
                                    onChange={(e) => {
                                      const nextParams = [...action.parameters];
                                      nextParams[i] = e.target.value;
                                      updateAction(index, { parameters: nextParams });
                                    }}
                                  />
                                ))}
                              </Stack>
                            )}
                            {approvedTemplates.length === 0 && (
                              <Typography variant="caption" color="text.secondary">
                                No approved templates yet — create one in WhatsApp Templates (sandbox approves all).
                              </Typography>
                            )}
                          </Stack>
                        )}
                        {action.type === 'ASSIGN' && (
                          <TextField select label="Assign to" fullWidth value={action.assignedUserId} onChange={(e) => updateAction(index, { assignedUserId: e.target.value })}>
                            <MenuItem value="">Choose employee</MenuItem>
                            {(members.data ?? []).map((member) => (
                              <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                            ))}
                          </TextField>
                        )}
                        {action.type === 'CHANGE_STATUS' && (
                          <TextField select label="New status" fullWidth value={action.stageId} onChange={(e) => updateAction(index, { stageId: e.target.value })}>
                            <MenuItem value="">Choose status</MenuItem>
                            {stageOptions.map((stage) => (
                              <MenuItem key={stage.id} value={stage.id}>{stage.label}</MenuItem>
                            ))}
                          </TextField>
                        )}
                        {action.type === 'ADD_TAG' && (
                          <TextField label="Tag" fullWidth value={action.tag} onChange={(e) => updateAction(index, { tag: e.target.value })} />
                        )}
                        {action.type === 'CREATE_FOLLOWUP' && (
                          <Stack direction="row" spacing={1.5}>
                            <TextField label="After (hours)" type="number" fullWidth inputProps={{ min: 0 }} value={action.hoursAfter} onChange={(e) => updateAction(index, { hoursAfter: e.target.value })} />
                            <TextField label="Note (optional)" fullWidth value={action.note} onChange={(e) => updateAction(index, { note: e.target.value })} />
                          </Stack>
                        )}
                        {action.type === 'NOTIFY_ASSIGNEE' && (
                          <TextField
                            label="Notification message (optional)"
                            fullWidth
                            multiline
                            minRows={2}
                            placeholder="Please follow up with {{lead_name}}…"
                            value={action.message}
                            onChange={(e) => updateAction(index, { message: e.target.value })}
                          />
                        )}
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
              <Button
                variant="outlined"
                size="small"
                sx={{ mt: 1.5 }}
                onClick={() => setBuilder((prev) => ({ ...prev, actions: [...prev.actions, emptyAction()] }))}
              >
                + Add action
              </Button>
            </Box>

            <FormControlLabel
              control={(
                <Switch
                  checked={builder.active}
                  onChange={(e) => setBuilder({ ...builder, active: e.target.checked })}
                  inputProps={{ 'aria-label': 'Automation active' }}
                />
              )}
              label="Active"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBuilderOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!builder.name.trim() || builder.actions.length === 0 || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {editing ? 'Save changes' : 'Create automation'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete automation?</DialogTitle>
        <DialogContent><Typography>Delete “{deleteTarget?.name}”? Run logs stay for audit.</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={deleteMutation.isPending} onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
