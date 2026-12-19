import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { caPartnersApi } from '../../lib/api/caPartners';
import { clientsApi } from '../../lib/api/clients';
import { leadsApi } from '../../lib/api/leads';
import { sourcesApi } from '../../lib/api/lookups';
import { membersApi } from '../../lib/api/members';
import { pipelinesApi } from '../../lib/api/pipelines';
import type { LeadActivityResponse, LeadDetailResponse, MemberResponse, PipelineResponse, SourceResponse } from '../../lib/api/types';
import { canAssignLeads, canDeleteLeads, canReadLeads, canUpdateLead } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';
import { ChangeStatusDialog } from './ChangeStatusDialog';
import { LeadFormDialog } from './LeadFormDialog';
import { formatDateIst, formatFollowup, formatTimeIst } from '../../lib/formatDate';
import { humanActivity } from './activityText';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function whatsappLink(phone: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const international = digits.startsWith('91') && digits.length === 12 ? digits : `91${digits.slice(-10)}`;
  return `https://wa.me/${international}`;
}

function localInputNow(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const second = parts[1]?.[0] ?? parts[0]?.[1] ?? '';
  return (first + second).toUpperCase() || '?';
}

function sourceBadge(name: string | null | undefined): string {
  if (!name) return '?';
  if (/whatsapp/i.test(name)) return 'WA';
  if (/facebook/i.test(name)) return 'f';
  if (/instagram/i.test(name)) return 'IG';
  if (/google/i.test(name)) return 'G';
  if (/linkedin/i.test(name)) return 'in';
  if (/india\s*mart/i.test(name)) return 'IM';
  return name.slice(0, 2).toUpperCase();
}

function sourceBadgeColor(name: string | null | undefined): string {
  const value = name ?? '';
  if (/whatsapp/i.test(value)) return '#16a085';
  if (/facebook/i.test(value)) return '#1877f2';
  if (/instagram/i.test(value)) return '#e1306c';
  if (/linkedin/i.test(value)) return '#0a66c2';
  if (/google/i.test(value)) return '#4285f4';
  return '#6b7280';
}

function activityIcon(action: string): string {
  if (action.includes('NOTE')) return '✎';
  if (action.includes('CALL')) return '☎';
  if (action.includes('FOLLOW')) return '◷';
  if (action.includes('ASSIGN')) return '◉';
  if (action.includes('STAGE') || action.includes('STATUS')) return '⇄';
  if (action.includes('CREATED')) return '+';
  return '•';
}

function relativeTime(iso: string, nowMs: number): string {
  const diffMs = Math.max(0, nowMs - new Date(iso).getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function formatMoney(value: string | null | undefined, currency: string): string | null {
  if (!value) return null;
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `${currency} ${amount.toLocaleString('en-IN')}`
    : `${currency} ${value}`;
}

export function LeadDetailPage() {
  const { leadId = '' } = useParams<{ leadId: string }>();
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayAssign = canAssignLeads(role);
  const mayDelete = canDeleteLeads(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [oppMenuAnchor, setOppMenuAnchor] = useState<HTMLElement | null>(null);
  const [followupOpen, setFollowupOpen] = useState(false);
  const [followupAt, setFollowupAt] = useState('');
  const [followupNote, setFollowupNote] = useState('');
  const [lostStageId, setLostStageId] = useState<string | null>(null);
  const [statusPendingStageId, setStatusPendingStageId] = useState<string | null>(null);
  const [statusConfirming, setStatusConfirming] = useState(false);
  const [lostReason, setLostReason] = useState('');
  const [noteText, setNoteText] = useState('');
  const [detailTab, setDetailTab] = useState<'activity' | 'notes'>('activity');
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [renderNow] = useState(() => Date.now());

  const detail = useQuery<LeadDetailResponse>({
    queryKey: queryKeys.leadDetail(leadId),
    queryFn: () => leadsApi.get(leadId),
    enabled: Boolean(leadId) && canReadLeads(role) && !deleted,
  });

  const pipelines = useQuery<PipelineResponse[]>({
    queryKey: queryKeys.pipelines,
    queryFn: pipelinesApi.list,
    enabled: Boolean(tenantId),
  });

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });

  const sources = useQuery<SourceResponse[]>({
    queryKey: queryKeys.sources(tenantId),
    queryFn: sourcesApi.list,
    enabled: Boolean(tenantId),
  });

  const caPartners = useQuery({
    queryKey: queryKeys.caPartners(tenantId),
    queryFn: () => caPartnersApi.list({ page: 0, size: 100 }),
    enabled: Boolean(tenantId),
  });

  const setReferredBy = useMutation({
    mutationFn: (partnerId: string | null) => leadsApi.update(leadId, { referredByPartnerId: partnerId ?? undefined }),
    onSuccess: async () => {
      setSnackbar('Referred-by partner updated.');
      await refresh();
    },
    onError: (error: unknown) => {
      setActionError(errorMessage(error, 'Unable to update referred-by partner.'));
    },
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.leadDetail(leadId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.leads(tenantId) }),
    ]);
  };

  const changeStage = useMutation({
    mutationFn: (input: { stageId: string; lostReason?: string }) =>
      leadsApi.changeStage(leadId, input.stageId, input.lostReason),
    onSuccess: async () => {
      setActionError(null);
      setLostStageId(null);
      setLostReason('');
      setSnackbar('Status updated.');
      await refresh();
    },
    onError: (error: unknown) => {
      setLostStageId(null);
      setActionError(errorMessage(error, 'Unable to change stage.'));
    },
  });

  const assign = useMutation({
    mutationFn: (ownerId: string | null) => leadsApi.assign(leadId, ownerId),
    onSuccess: async () => {
      setActionError(null);
      setSnackbar('Lead assigned.');
      await refresh();
    },
    onError: (error: unknown) => setActionError(errorMessage(error, 'Unable to update owner.')),
  });

  const scheduleFollowup = useMutation({
    mutationFn: () => leadsApi.scheduleFollowup(leadId, new Date(followupAt).toISOString(), followupNote || undefined),
    onSuccess: async () => {
      setFollowupOpen(false);
      setSnackbar('Follow-up scheduled.');
      await refresh();
    },
    onError: (error: unknown) => setActionError(errorMessage(error, 'Unable to schedule follow-up.')),
  });

  const addNote = useMutation({
    mutationFn: () => leadsApi.addNote(leadId, noteText.trim()),
    onSuccess: async () => {
      setNoteText('');
      setSnackbar('Note added.');
      await refresh();
    },
    onError: (error: unknown) => setActionError(errorMessage(error, 'Unable to add note.')),
  });

  const logCall = useMutation({
    mutationFn: () => leadsApi.logCall(leadId),
    onSuccess: async () => {
      await refresh();
    },
    onError: () => undefined,
  });

  const remove = useMutation({
    mutationFn: () => leadsApi.remove(leadId),
    onSuccess: async () => {
      setDeleted(true);
      await queryClient.invalidateQueries({ queryKey: queryKeys.leads(tenantId) });
      navigate('/leads');
    },
    onError: (error: unknown) => {
      setConfirmDelete(false);
      setActionError(errorMessage(error, 'Unable to delete lead.'));
    },
  });

  const convertToClient = useMutation({
    mutationFn: () => clientsApi.convertLead(leadId),
    onSuccess: async () => {
      setActionError(null);
      setSnackbar('Lead converted to client.');
      await refresh();
    },
    onError: (error: unknown) => {
      setActionError(errorMessage(error, 'Unable to convert lead to client.'));
    },
  });

  if (!canReadLeads(role)) {
    return <Alert severity="info">Your role cannot view leads.</Alert>;
  }
  if (detail.isLoading) {
    return <LoadingView label="Loading lead…" />;
  }
  if (detail.isError || !detail.data) {
    return <ErrorView message="Unable to load lead." onRetry={() => detail.refetch()} />;
  }

  const { lead, pipelineName, stageName, activities } = detail.data;
  const mayChangeStage = canUpdateLead(role, lead.ownerId === session?.userId);
  const ownerLabels = new Map<string, string>(
    (members.data ?? []).map((member) => [member.userId, member.fullName]),
  );
  const ownerName = lead.ownerName ?? (lead.ownerId ? ownerLabels.get(lead.ownerId) ?? lead.ownerId : 'Unassigned');
  const stageType = lead.stageType ?? 'OPEN';
  const isConverted = stageType === 'CONVERTED';
  const overdue = lead.nextFollowupAt !== null && lead.nextFollowupAt !== undefined
    && new Date(lead.nextFollowupAt).getTime() < renderNow;

  const stageChoices = (pipelines.data?.find((pipeline) => pipeline.id === lead.pipelineId)?.stages ?? [])
    .slice()
    .sort((a, b) => a.position - b.position);
  if (!stageChoices.some((stage) => stage.id === lead.stageId)) {
    stageChoices.unshift({
      id: lead.stageId, pipelineId: lead.pipelineId, name: stageName,
      position: 0, closed: false, color: null, stageType,
    });
  }

  const requestStageChange = (stageId: string) => {
    if (stageId === lead.stageId) {
      return;
    }
    const target = stageChoices.find((stage) => stage.id === stageId);
    if (target?.stageType === 'LOST') {
      setLostStageId(stageId);
      return;
    }
    setStatusPendingStageId(stageId);
  };

  const confirmStatusChange = async (note: string) => {
    if (!statusPendingStageId) {
      return;
    }
    setStatusConfirming(true);
    try {
      await leadsApi.changeStage(leadId, statusPendingStageId);
      if (note) {
        await leadsApi.addNote(leadId, note);
      }
      setStatusPendingStageId(null);
      setActionError(null);
      setSnackbar('Status updated.');
      await refresh();
    } catch (error) {
      setActionError(errorMessage(error, 'Unable to change stage.'));
    } finally {
      setStatusConfirming(false);
    }
  };

  const formAnswers = Object.entries(lead.formAnswers ?? {}).filter(([, value]) => value !== null && value !== '');
  const sourceName = lead.sourceName ?? detail.data.sourceName ?? null;
  const campaignName = lead.campaignName ?? detail.data.campaignName ?? null;
  const notes = activities.filter((activity) => activity.action === 'LEAD_NOTE');
  const convertedStage = stageChoices.find((stage) => stage.stageType === 'CONVERTED');
  const lostStage = stageChoices.find((stage) => stage.stageType === 'LOST');
  const stepperStages = stageChoices.filter((stage) => stage.stageType !== 'LOST');
  const expectedValue = lead.budgetMax ? formatMoney(lead.budgetMax, lead.currency) : formatMoney(lead.budgetMin, lead.currency);
  const expectedRange = lead.budgetMin && lead.budgetMax && lead.budgetMin !== lead.budgetMax
    ? `${formatMoney(lead.budgetMin, lead.currency)} – ${formatMoney(lead.budgetMax, lead.currency)}`
    : expectedValue;
  const priority = lead.priority ?? 'MEDIUM';
  const priorityLabel = priority === 'MEDIUM'
    ? 'Medium priority'
    : priority === 'HIGH'
      ? 'High priority'
      : priority === 'LOW'
        ? 'Low priority'
        : `${priority.charAt(0)}${priority.slice(1).toLowerCase()} priority`;
  const isFollowupToday = lead.nextFollowupAt
    ? formatDateIst(lead.nextFollowupAt) === formatDateIst(new Date(renderNow).toISOString())
    : false;

  const callLead = () => {
    if (lead.phone) {
      logCall.mutate();
      window.location.href = `tel:${lead.phone}`;
    }
  };

  const openScheduleFollowup = () => {
    setFollowupAt(localInputNow());
    setFollowupNote('');
    setFollowupOpen(true);
  };

  const actorLabel = (activity: LeadActivityResponse) => (
    activity.actorUserId
      ? ownerLabels.get(activity.actorUserId) ?? activity.actorUserId
      : 'System'
  );

  const cardTitleSx = { fontSize: 14, fontWeight: 700, color: '#111827' } as const;

  return (
    <Stack spacing={2.5}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        <Box
          component="button"
          onClick={() => navigate('/leads')}
          sx={{
            border: 0, background: 'none', padding: 0, cursor: 'pointer', font: 'inherit',
            color: 'text.secondary', '&:hover': { color: 'primary.main', textDecoration: 'underline' },
          }}
        >
          ← All leads
        </Box>
        {'  >  '}
        <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{lead.name}</Box>
      </Typography>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
          <Stack direction="row" spacing={2} alignItems="flex-start">
            <Avatar sx={{ width: 52, height: 52, bgcolor: '#eaf4ff', color: '#2563eb', fontWeight: 700, fontSize: 18, flexShrink: 0 }}>
              {initials(lead.name)}
            </Avatar>
            <Box>
              <Typography variant="h5" component="h1">{lead.name}</Typography>
              <Typography variant="body2" color="text.secondary">{`${pipelineName} · ${stageName}`}</Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 1 }}>
                <Chip
                  label={stageName}
                  size="small"
                  sx={isConverted
                    ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 600 }
                    : stageType === 'LOST'
                      ? { bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 600 }
                      : { bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }}
                />
                <Chip label={priorityLabel} size="small" sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }} />
                {sourceName && (
                  <Chip
                    label={sourceName}
                    size="small"
                    avatar={<Box component="span" sx={{ fontWeight: 800, fontSize: 10, color: sourceBadgeColor(sourceName) }}>{sourceBadge(sourceName)}</Box>}
                    sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }}
                  />
                )}
              </Stack>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
            {lead.phone && (
              <Button variant="outlined" size="small" onClick={callLead} sx={{ height: 36, borderRadius: 2 }} startIcon={<Box component="span" aria-hidden>☎</Box>}>
                Call
              </Button>
            )}
            {lead.phone && (
              <Button
                variant="outlined"
                size="small"
                component="a"
                href={whatsappLink(lead.phone)}
                target="_blank"
                rel="noreferrer"
                sx={{ height: 36, borderRadius: 2 }}
                startIcon={<Box component="span" aria-hidden sx={{ color: '#16a085', fontWeight: 800, fontSize: 11 }}>WA</Box>}
              >
                WhatsApp
              </Button>
            )}
            {lead.email ? (
              <Button
                variant="outlined"
                size="small"
                component="a"
                href={`mailto:${lead.email}`}
                sx={{ height: 36, borderRadius: 2 }}
                startIcon={<Box component="span" aria-hidden>✉</Box>}
              >
                Email
              </Button>
            ) : (
              <Button variant="outlined" size="small" disabled sx={{ height: 36, borderRadius: 2 }} startIcon={<Box component="span" aria-hidden>✉</Box>}>
                Email
              </Button>
            )}
            <Button
              variant="contained"
              size="small"
              sx={{ height: 36, borderRadius: 2 }}
              onClick={() => document.getElementById('lead-opportunity')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            >
              + New opportunity
            </Button>
            <Button variant="outlined" size="small" sx={{ height: 36, borderRadius: 2 }} onClick={(event) => setMenuAnchor(event.currentTarget)}>
              More ▾
            </Button>
            <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
              {mayChangeStage && (
                <MenuItem onClick={() => { setMenuAnchor(null); setEditOpen(true); }}>Edit lead</MenuItem>
              )}
              {mayChangeStage && (
                <MenuItem onClick={() => { setMenuAnchor(null); openScheduleFollowup(); }}>
                  Schedule follow-up
                </MenuItem>
              )}
              {mayDelete && (
                <MenuItem sx={{ color: 'error.main' }} onClick={() => { setMenuAnchor(null); setConfirmDelete(true); }}>
                  Delete lead
                </MenuItem>
              )}
            </Menu>
          </Stack>
        </Stack>

        <Divider sx={{ my: 2 }} />

        <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 2 }}>
          <Box sx={{ flex: '1 1 150px', minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" display="block">Assignee</Typography>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{ownerName}</Typography>
          </Box>
          <Box sx={{ flex: '1 1 150px', minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" display="block">Next follow-up</Typography>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: overdue ? 'error.main' : 'inherit' }}>
              {lead.nextFollowupAt ? (isFollowupToday ? 'Today' : formatFollowup(lead.nextFollowupAt)) : 'Nothing scheduled'}
            </Typography>
          </Box>
          <Box sx={{ flex: '1 1 180px', minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" display="block">Total expected value</Typography>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{expectedRange ?? 'No value yet'}</Typography>
            <Typography variant="caption" color="text.secondary">1 opportunity</Typography>
          </Box>
          <Box sx={{ flex: '1 1 130px', minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" display="block">Opportunities</Typography>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
              {isConverted ? 'Converted' : stageType === 'LOST' ? 'Lost' : '1 open'}
            </Typography>
          </Box>
          <Box sx={{ flex: '1 1 170px', minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" display="block">Added</Typography>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
              {formatDateIst(lead.createdAt)}
              <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> · {relativeTime(lead.createdAt, renderNow)}</Box>
            </Typography>
          </Box>
        </Stack>
      </Paper>

      {actionError && <ErrorView message={actionError} />}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography sx={cardTitleSx} gutterBottom>Up next</Typography>
              {lead.nextFollowupAt && !overdue ? (
                <Stack spacing={1}>
                  <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                      ◷ {formatFollowup(lead.nextFollowupAt)}
                    </Typography>
                    {lead.followUpNote && (
                      <Typography variant="body2" color="text.secondary">{lead.followUpNote}</Typography>
                    )}
                  </Box>
                  {mayChangeStage && (
                    <Box>
                      <Button size="small" variant="outlined" onClick={openScheduleFollowup}>
                        Schedule follow-up
                      </Button>
                    </Box>
                  )}
                </Stack>
              ) : (
                <Stack spacing={1.5}>
                  <Box sx={{ border: '1px dashed', borderColor: '#d1d5db', borderRadius: 2, p: 2, textAlign: 'center' }}>
                    <Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>Nothing scheduled</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      Add a follow-up so this lead doesn&apos;t go cold.
                    </Typography>
                    {mayChangeStage && (
                      <Button size="small" variant="outlined" sx={{ mt: 1.5 }} onClick={openScheduleFollowup}>
                        + Add follow-up
                      </Button>
                    )}
                  </Box>
                  {lead.nextFollowupAt && overdue && (
                    <Stack direction="row" spacing={1.25} alignItems="center">
                      <Avatar sx={{ width: 32, height: 32, bgcolor: '#f3f4f6', color: 'text.secondary', fontSize: 14 }}>☎</Avatar>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 600 }} noWrap>
                          Call now: {lead.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatFollowup(lead.nextFollowupAt)}
                        </Typography>
                      </Box>
                      <Chip label="Missed" size="small" sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700 }} />
                    </Stack>
                  )}
                </Stack>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography sx={cardTitleSx} gutterBottom>Contact</Typography>
              <Stack spacing={1}>
                {lead.phone ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}>☎</Box>
                    <Typography
                      component="a"
                      href={`tel:${lead.phone}`}
                      sx={{ fontSize: 13.5, color: '#2563eb', fontWeight: 600 }}
                    >
                      {lead.phone}
                    </Typography>
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">No phone</Typography>
                )}
                {lead.email ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}>✉</Box>
                    <Typography
                      component="a"
                      href={`mailto:${lead.email}`}
                      sx={{ fontSize: 13.5, color: '#2563eb', fontWeight: 600, wordBreak: 'break-all' }}
                    >
                      {lead.email}
                    </Typography>
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">No email</Typography>
                )}
                <Box sx={{ pt: 0.5 }}>
                  <Typography variant="caption" color="text.secondary" display="block">Interested in</Typography>
                  <Stack direction="row" spacing={0.75} sx={{ mt: 0.5, flexWrap: 'wrap', rowGap: 0.75 }}>
                    {lead.company && <Chip label={lead.company} size="small" sx={{ bgcolor: '#f3f4f6' }} />}
                    {lead.preferredLocation && <Chip label={lead.preferredLocation} size="small" sx={{ bgcolor: '#f3f4f6' }} />}
                    {!lead.company && !lead.preferredLocation && (
                      <Typography variant="body2" color="text.secondary">—</Typography>
                    )}
                  </Stack>
                </Box>
                {lead.site && (
                  <Typography variant="body2"><strong>Site:</strong> {lead.site}</Typography>
                )}
                {(lead.budgetMin || lead.budgetMax) && (
                  <Typography variant="body2">
                    <strong>Budget:</strong> {lead.budgetMin ?? '—'}–{lead.budgetMax ?? '—'} {lead.currency}
                  </Typography>
                )}
              </Stack>
            </Paper>

            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography sx={cardTitleSx} gutterBottom>Where this lead came from</Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6 }}>
                  <Typography variant="caption" color="text.secondary" display="block">Source</Typography>
                  {sourceName ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.25 }}>
                      <Box component="span" sx={{ fontWeight: 800, fontSize: 11, color: sourceBadgeColor(sourceName) }}>
                        {sourceBadge(sourceName)}
                      </Box>
                      <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{sourceName}</Typography>
                    </Box>
                  ) : (
                    <Typography variant="body2">—</Typography>
                  )}
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <Typography variant="caption" color="text.secondary" display="block">Sub-source</Typography>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 600, mt: 0.25, wordBreak: 'break-word' }}>
                    {campaignName ?? '—'}
                  </Typography>
                </Grid>
              </Grid>
              <Stack spacing={0.5} sx={{ mt: 1.5 }}>
                <Typography variant="body2"><strong>Campaign:</strong> {campaignName ?? '—'}</Typography>
                <Typography variant="body2"><strong>External reference:</strong> {lead.externalRef ?? '—'}</Typography>
                <Typography variant="body2"><strong>Priority:</strong> {priorityLabel}</Typography>
                {mayChangeStage && (
                  <TextField
                    select
                    size="small"
                    label="Referred by CA partner"
                    fullWidth
                    value={lead.referredByPartnerId ?? ''}
                    disabled={setReferredBy.isPending}
                    onChange={(event) => setReferredBy.mutate(event.target.value || null)}
                    sx={{ mt: 1 }}
                  >
                    <MenuItem value="">None</MenuItem>
                    {(caPartners.data?.items ?? []).map((partner) => (
                      <MenuItem key={partner.id} value={partner.id}>
                        {partner.name}
                        {partner.firmName ? ` · ${partner.firmName}` : ''}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                <Typography variant="body2">
                  <strong>Created:</strong> {formatDateIst(lead.createdAt)}, {formatTimeIst(lead.createdAt)} IST
                </Typography>
                <Typography variant="body2">
                  <strong>Updated:</strong> {formatDateIst(lead.updatedAt)}, {formatTimeIst(lead.updatedAt)} IST
                </Typography>
                {lead.lostReason && (
                  <Typography variant="body2" color="error.main"><strong>Lost reason:</strong> {lead.lostReason}</Typography>
                )}
              </Stack>
              {formAnswers.length > 0 && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="subtitle1" gutterBottom>Form answers</Typography>
                  <Stack spacing={0.5}>
                    {formAnswers.map(([key, value]) => (
                      <Typography key={key} variant="body2">
                        <strong>{key}:</strong> {typeof value === 'string' ? value : JSON.stringify(value)}
                      </Typography>
                    ))}
                  </Stack>
                </>
              )}
            </Paper>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, md: 8 }}>
          <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }} id="lead-opportunity">
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={cardTitleSx}>Opportunity</Typography>
                  <Typography sx={{ fontSize: 15, fontWeight: 700, mt: 1 }}>
                    {expectedRange ?? 'No service yet'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Opened {formatDateIst(lead.createdAt)} · from {campaignName ?? sourceName ?? 'Unknown source'}
                  </Typography>
                  {!expectedRange && mayChangeStage && (
                    <Button size="small" variant="outlined" sx={{ mt: 1 }} onClick={() => setEditOpen(true)}>
                      + Choose service
                    </Button>
                  )}
                </Box>
                <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                  <Button
                    variant="contained"
                    color="success"
                    size="small"
                    disabled={!mayChangeStage || isConverted || !convertedStage || changeStage.isPending || convertToClient.isPending}
                    onClick={() => convertToClient.mutate()}
                    sx={{ height: 36, borderRadius: 2, textTransform: 'none' }}
                  >
                    {isConverted ? 'Converted' : 'Convert to client'}
                  </Button>
                  <IconButton
                    aria-label="Opportunity actions"
                    onClick={(event) => setOppMenuAnchor(event.currentTarget)}
                    sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, width: 36, height: 36, bgcolor: '#fff' }}
                  >
                    ⋯
                  </IconButton>
                  <Menu anchorEl={oppMenuAnchor} open={Boolean(oppMenuAnchor)} onClose={() => setOppMenuAnchor(null)}>
                    {mayChangeStage && (
                      <MenuItem onClick={() => { setOppMenuAnchor(null); setEditOpen(true); }}>Edit lead</MenuItem>
                    )}
                    {mayChangeStage && (
                      <MenuItem onClick={() => { setOppMenuAnchor(null); openScheduleFollowup(); }}>
                        Schedule follow-up
                      </MenuItem>
                    )}
                    {mayDelete && (
                      <MenuItem sx={{ color: 'error.main' }} onClick={() => { setOppMenuAnchor(null); setConfirmDelete(true); }}>
                        Delete lead
                      </MenuItem>
                    )}
                  </Menu>
                </Stack>
              </Stack>

              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 2.5 }}>
                <Typography variant="caption" color="text.secondary">Stage · click to move</Typography>
                {lostStage && mayChangeStage && stageType !== 'LOST' && !isConverted && (
                  <Button
                    size="small"
                    color="error"
                    onClick={() => requestStageChange(lostStage.id)}
                    sx={{ textTransform: 'none', p: 0, minWidth: 0, fontWeight: 600 }}
                  >
                    Mark as lost
                  </Button>
                )}
              </Stack>
              <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 0.75 }}>
                {stepperStages.map((stage) => {
                  const isCurrent = stage.id === lead.stageId;
                  const isConvertedStage = stage.stageType === 'CONVERTED';
                  return (
                    <Button
                      key={stage.id}
                      size="small"
                      disabled={!mayChangeStage || isConverted || changeStage.isPending}
                      onClick={() => requestStageChange(stage.id)}
                      sx={{
                        borderRadius: 999, height: 30, px: 1.75, fontSize: 12.5, textTransform: 'none',
                        ...(isCurrent
                          ? isConvertedStage
                            ? { bgcolor: '#16a34a', color: '#fff', fontWeight: 700, '&:hover': { bgcolor: '#15803d' } }
                            : { bgcolor: '#2563eb', color: '#fff', fontWeight: 700, '&:hover': { bgcolor: '#1d4ed8' } }
                          : isConvertedStage
                            ? { border: '1px solid #86efac', color: '#16a34a', bgcolor: '#fff', fontWeight: 600 }
                            : { border: '1px solid #d1d5db', color: '#374151', bgcolor: '#fff', fontWeight: 500, '&:hover': { borderColor: '#9ca3af', bgcolor: '#f9fafb' } }),
                      }}
                    >
                      {stage.name}
                    </Button>
                  );
                })}
              </Stack>
              {isConverted && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                  Converted leads are read-only.
                </Typography>
              )}

              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: '#f9fafb', px: 2, py: 1.5, mt: 2 }}>
                <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 1.5 }}>
                  <Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" display="block">Expected value</Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{expectedRange ?? 'No value yet'}</Typography>
                  </Box>
                  <Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" display="block">Next follow-up</Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: overdue ? 'error.main' : 'inherit' }}>
                      {lead.nextFollowupAt ? formatFollowup(lead.nextFollowupAt) : 'Nothing scheduled'}
                    </Typography>
                  </Box>
                  <Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" display="block">Assignee</Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{ownerName}</Typography>
                  </Box>
                </Stack>
              </Box>

              <Stack direction="row" spacing={1.5} sx={{ mt: 2, flexWrap: 'wrap', rowGap: 1.5, alignItems: 'flex-start' }}>
                {mayChangeStage && (
                  <TextField
                    select
                    size="small"
                    label="Change stage"
                    value={lead.stageId}
                    disabled={changeStage.isPending || isConverted}
                    onChange={(event) => requestStageChange(event.target.value)}
                    sx={{ minWidth: 210, flex: '1 1 210px' }}
                  >
                    {stageChoices.map((stage) => (
                      <MenuItem key={stage.id} value={stage.id}>{stage.name}</MenuItem>
                    ))}
                  </TextField>
                )}
                {mayAssign && (
                  <TextField
                    select
                    size="small"
                    label="Assign owner"
                    value={lead.ownerId ?? ''}
                    disabled={assign.isPending}
                    onChange={(event) => assign.mutate(event.target.value || null)}
                    sx={{ minWidth: 210, flex: '1 1 210px' }}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {(members.data ?? []).map((member) => (
                      <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                    ))}
                  </TextField>
                )}
                {mayDelete && (
                  <Button color="error" variant="text" size="small" onClick={() => setConfirmDelete(true)} sx={{ mt: 0.5 }}>
                    Delete lead
                  </Button>
                )}
              </Stack>
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
              <Tabs
                value={detailTab}
                onChange={(_, value: 'activity' | 'notes') => setDetailTab(value)}
                aria-label="Lead detail tabs"
                sx={{ minHeight: 40 }}
              >
                <Tab
                  value="activity"
                  label={`Activity ${activities.length}`}
                  sx={{ minHeight: 40, py: 0.5, whiteSpace: 'nowrap' }}
                />
                <Tab
                  value="notes"
                  label={`Notes ${notes.length}`}
                  sx={{ minHeight: 40, py: 0.5, whiteSpace: 'nowrap' }}
                />
              </Tabs>
              <Divider />

              {detailTab === 'activity' && (
                <Box sx={{ pt: 1 }}>
                  {activities.length === 0 && (
                    <EmptyState title="No activity yet" description="Changes to this lead will appear here." />
                  )}
                  {activities.length > 0 && (
                    <List aria-label="Lead activity" disablePadding>
                      {activities.map((activity) => (
                        <ListItem key={activity.id} divider alignItems="flex-start" sx={{ px: 0.5, py: 1.25 }}>
                          <Avatar sx={{ width: 30, height: 30, bgcolor: '#eaf4ff', color: '#2563eb', fontSize: 13, flexShrink: 0, mr: 1.5, mt: 0.25 }}>
                            {activityIcon(activity.action)}
                          </Avatar>
                          <ListItemText
                            primary={humanActivity(activity)}
                            primaryTypographyProps={{ fontSize: 13.5, color: '#1f2937' }}
                            secondary={`${actorLabel(activity)} · ${formatFollowup(activity.createdAt)}`}
                            secondaryTypographyProps={{ fontSize: 12 }}
                          />
                        </ListItem>
                      ))}
                    </List>
                  )}
                </Box>
              )}

              {detailTab === 'notes' && (
                <Box sx={{ pt: 2 }}>
                  {mayChangeStage && (
                    <Stack spacing={1.5} sx={{ mb: 2 }}>
                      <TextField
                        label="Note"
                        fullWidth
                        multiline
                        minRows={3}
                        placeholder="Add a note about this lead…"
                        value={noteText}
                        onChange={(event) => setNoteText(event.target.value)}
                      />
                      <Box>
                        <Button
                          variant="contained"
                          size="small"
                          disabled={!noteText.trim() || addNote.isPending}
                          onClick={() => addNote.mutate()}
                        >
                          Add note
                        </Button>
                      </Box>
                    </Stack>
                  )}
                  {notes.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">No notes yet.</Typography>
                  ) : (
                    <List aria-label="Lead notes" disablePadding>
                      {notes.map((activity) => (
                        <ListItem key={activity.id} divider alignItems="flex-start" sx={{ px: 0.5, py: 1.25 }}>
                          <Avatar sx={{ width: 30, height: 30, bgcolor: '#fef3c7', color: '#92400e', fontSize: 13, flexShrink: 0, mr: 1.5, mt: 0.25 }}>
                            ✎
                          </Avatar>
                          <ListItemText
                            primary={activity.message ?? 'Note added'}
                            primaryTypographyProps={{ fontSize: 13.5, color: '#1f2937' }}
                            secondary={`${actorLabel(activity)} · ${formatFollowup(activity.createdAt)}`}
                            secondaryTypographyProps={{ fontSize: 12 }}
                          />
                        </ListItem>
                      ))}
                    </List>
                  )}
                </Box>
              )}
            </Paper>
          </Stack>
        </Grid>
      </Grid>

      <ChangeStatusDialog
        open={Boolean(statusPendingStageId)}
        oldStatus={stageName}
        newStatus={stageChoices.find((stage) => stage.id === statusPendingStageId)?.name ?? ''}
        confirming={statusConfirming}
        onClose={() => setStatusPendingStageId(null)}
        onConfirm={(note) => { void confirmStatusChange(note); }}
      />

      <Dialog open={Boolean(lostStageId)} onClose={() => setLostStageId(null)}>
        <DialogTitle>Mark as Lost</DialogTitle>
        <DialogContent>
          <Typography variant="body2" gutterBottom>A reason is required when moving a lead to Lost.</Typography>
          <TextField
            label="Lost reason"
            fullWidth
            multiline
            minRows={2}
            value={lostReason}
            onChange={(event) => setLostReason(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setLostStageId(null); setLostReason(''); }}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            disabled={!lostReason.trim() || changeStage.isPending}
            onClick={() => lostStageId && changeStage.mutate({ stageId: lostStageId, lostReason: lostReason.trim() })}
          >
            Mark Lost
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={followupOpen} onClose={() => setFollowupOpen(false)}>
        <DialogTitle>Schedule follow-up</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
            <TextField
              label="Follow-up date and time"
              type="datetime-local"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={followupAt}
              onChange={(event) => setFollowupAt(event.target.value)}
            />
            <TextField
              label="Note"
              fullWidth
              multiline
              minRows={2}
              value={followupNote}
              onChange={(event) => setFollowupNote(event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFollowupOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!followupAt || scheduleFollowup.isPending}
            onClick={() => scheduleFollowup.mutate()}
          >
            Schedule
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Delete lead?</DialogTitle>
        <DialogContent>
          <Typography>
            This soft-deletes {lead.name}. The record and activity history remain available for audit.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
          <Button
            color="error"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
          >
            {remove.isPending ? 'Deleting…' : 'Confirm delete'}
          </Button>
        </DialogActions>
      </Dialog>

      {editOpen && (
      <LeadFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        lead={lead}
        pipelines={pipelines.data ?? []}
        sources={sources.data ?? []}
        members={members.data ?? []}
        onSaved={async () => {
          setEditOpen(false);
          setSnackbar('Lead updated.');
          await refresh();
        }}
        onError={(message) => setActionError(message)}
      />
      )}

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
