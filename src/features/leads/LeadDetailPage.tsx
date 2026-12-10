import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { leadsApi } from '../../lib/api/leads';
import { sourcesApi } from '../../lib/api/lookups';
import { membersApi } from '../../lib/api/members';
import { pipelinesApi } from '../../lib/api/pipelines';
import type { LeadDetailResponse, MemberResponse, PipelineResponse, SourceResponse } from '../../lib/api/types';
import { canAssignLeads, canDeleteLeads, canReadLeads, canUpdateLead } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';
import { LeadFormDialog } from './LeadFormDialog';
import { formatDateIst, formatTimeIst } from '../../lib/formatDate';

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
  const [followupOpen, setFollowupOpen] = useState(false);
  const [followupAt, setFollowupAt] = useState('');
  const [followupNote, setFollowupNote] = useState('');
  const [lostStageId, setLostStageId] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState('');
  const [noteText, setNoteText] = useState('');
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [renderNow] = useState(() => Date.now());

  const detail = useQuery<LeadDetailResponse>({
    queryKey: queryKeys.leadDetail(leadId),
    queryFn: () => leadsApi.get(leadId),
    // Stop reading the lead as soon as a delete succeeds so the route transition
    // does not refetch a resource that no longer exists.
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
    changeStage.mutate({ stageId });
  };

  const formAnswers = Object.entries(lead.formAnswers ?? {}).filter(([, value]) => value !== null && value !== '');
  const sourceName = lead.sourceName ?? detail.data.sourceName ?? null;

  const callLead = () => {
    if (lead.phone) {
      logCall.mutate();
      window.location.href = `tel:${lead.phone}`;
    }
  };

  return (
    <Stack spacing={3}>
      <div>
        <Button size="small" onClick={() => navigate('/leads')}>← Back to leads</Button>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }} sx={{ mt: 1 }}>
          <div>
            <Typography variant="h4" component="h1">{lead.name}</Typography>
            <Typography color="text.secondary">{pipelineName} · {stageName}</Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 1 }}>
              <Chip label={lead.status} size="small" />
              <Chip label={`${stageName}`} size="small" color={isConverted ? 'success' : 'primary'} variant="outlined" />
              <Chip label={`Priority: ${lead.priority ?? 'MEDIUM'}`} size="small" variant="outlined" />
              {sourceName && <Chip label={sourceName} size="small" variant="outlined" />}
            </Stack>
          </div>
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
            {lead.phone && (
              <Button variant="outlined" size="small" onClick={callLead}>Call</Button>
            )}
            {lead.phone && (
              <Button variant="outlined" size="small" component="a" href={whatsappLink(lead.phone)} target="_blank" rel="noreferrer">
                WhatsApp
              </Button>
            )}
            {lead.email && (
              <Button variant="outlined" size="small" component="a" href={`mailto:${lead.email}`}>
                Email
              </Button>
            )}
            <Button variant="outlined" size="small" onClick={(event) => setMenuAnchor(event.currentTarget)}>
              More ▾
            </Button>
            <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
              {mayChangeStage && (
                <MenuItem onClick={() => { setMenuAnchor(null); setEditOpen(true); }}>Edit lead</MenuItem>
              )}
              {mayChangeStage && (
                <MenuItem onClick={() => { setMenuAnchor(null); setFollowupAt(localInputNow()); setFollowupNote(''); setFollowupOpen(true); }}>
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
      </div>

      {actionError && <ErrorView message={actionError} />}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Stack spacing={3}>
            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" component="h2" gutterBottom>Assignment &amp; follow-up</Typography>
              <Stack spacing={1}>
                <Typography><strong>Assignee:</strong> {ownerName}</Typography>
                <Typography sx={{ color: overdue ? 'error.main' : 'inherit', fontWeight: overdue ? 700 : 400 }}>
                  <strong>Next follow-up:</strong>{' '}
                  {lead.nextFollowupAt
                    ? `${formatDateIst(lead.nextFollowupAt)}, ${formatTimeIst(lead.nextFollowupAt)}${overdue ? ' (overdue)' : ''}`
                    : 'Not scheduled'}
                </Typography>
                {mayChangeStage && (
                  <Box>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => { setFollowupAt(localInputNow()); setFollowupNote(''); setFollowupOpen(true); }}
                    >
                      Schedule follow-up
                    </Button>
                  </Box>
                )}
                {mayAssign && (
                  <TextField
                    select
                    label="Assign owner"
                    value={lead.ownerId ?? ''}
                    disabled={assign.isPending}
                    onChange={(event) => assign.mutate(event.target.value || null)}
                    fullWidth
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {(members.data ?? []).map((member) => (
                      <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                    ))}
                  </TextField>
                )}
              </Stack>
            </Paper>

            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" component="h2" gutterBottom>Up next</Typography>
              {lead.nextFollowupAt ? (
                <Stack spacing={0.5}>
                  <Typography>
                    📅 {formatDateIst(lead.nextFollowupAt)}, {formatTimeIst(lead.nextFollowupAt)}
                    {overdue ? ' — overdue' : ''}
                  </Typography>
                  {lead.followUpNote && (
                    <Typography variant="body2" color="text.secondary">{lead.followUpNote}</Typography>
                  )}
                </Stack>
              ) : (
                <Typography color="text.secondary">No follow-up scheduled yet.</Typography>
              )}
            </Paper>

            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" component="h2" gutterBottom>Contact</Typography>
              <Stack spacing={1}>
                <Typography><strong>Phone:</strong> {lead.phone ?? '—'}</Typography>
                <Typography><strong>Email:</strong> {lead.email ?? '—'}</Typography>
                <Typography><strong>Company:</strong> {lead.company ?? '—'}</Typography>
                <Typography><strong>Site:</strong> {lead.site ?? '—'}</Typography>
                <Typography><strong>Budget:</strong> {lead.budgetMin ?? '—'}–{lead.budgetMax ?? '—'} {lead.currency}</Typography>
                <Typography><strong>Preferred location:</strong> {lead.preferredLocation ?? '—'}</Typography>
                <Typography><strong>Created:</strong> {formatDateIst(lead.createdAt)}, {formatTimeIst(lead.createdAt)} IST</Typography>
                <Typography><strong>Updated:</strong> {formatDateIst(lead.updatedAt)}, {formatTimeIst(lead.updatedAt)} IST</Typography>
                {lead.lostReason && <Typography><strong>Lost reason:</strong> {lead.lostReason}</Typography>}
              </Stack>
            </Paper>

            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" component="h2" gutterBottom>Where the lead came from</Typography>
              <Stack spacing={1}>
                <Typography><strong>Source:</strong> {sourceName ?? '—'}</Typography>
                <Typography><strong>Campaign:</strong> {lead.campaignName ?? detail.data.campaignName ?? '—'}</Typography>
                <Typography><strong>External reference:</strong> {lead.externalRef ?? '—'}</Typography>
                <Typography><strong>Priority:</strong> {lead.priority ?? 'MEDIUM'}</Typography>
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

            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" component="h2" gutterBottom>Status</Typography>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                {stageChoices.map((stage) => (
                  <Button
                    key={stage.id}
                    size="small"
                    variant={stage.id === lead.stageId ? 'contained' : 'outlined'}
                    color={stage.stageType === 'CONVERTED' ? 'success' : stage.stageType === 'LOST' ? 'error' : 'primary'}
                    disabled={!mayChangeStage || isConverted || changeStage.isPending}
                    onClick={() => requestStageChange(stage.id)}
                  >
                    {stage.name}
                  </Button>
                ))}
              </Stack>
              {isConverted && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                  Converted leads are read-only.
                </Typography>
              )}
              {mayChangeStage && (
                <TextField
                  select
                  label="Change stage"
                  value={lead.stageId}
                  disabled={changeStage.isPending || isConverted}
                  onChange={(event) => requestStageChange(event.target.value)}
                  fullWidth
                  sx={{ mt: 2 }}
                >
                  {stageChoices.map((stage) => (
                    <MenuItem key={stage.id} value={stage.id}>{stage.name}</MenuItem>
                  ))}
                </TextField>
              )}
              {mayDelete && (
                <Button color="error" sx={{ mt: 2 }} onClick={() => setConfirmDelete(true)}>Delete lead</Button>
              )}
            </Paper>

            {mayChangeStage && (
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" component="h2" gutterBottom>Add note</Typography>
                <Stack spacing={1.5}>
                  <TextField
                    label="Note"
                    fullWidth
                    multiline
                    minRows={3}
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
              </Paper>
            )}
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" component="h2" gutterBottom>Activity timeline</Typography>
            {activities.length === 0 && (
              <EmptyState title="No activity yet" description="Changes to this lead will appear here." />
            )}
            {activities.length > 0 && (
              <List aria-label="Lead activity">
                {activities.map((activity) => (
                  <ListItem key={activity.id} divider alignItems="flex-start">
                    <ListItemText
                      primary={activity.message ?? activity.action}
                      secondary={`${activity.actorUserId
                        ? ownerLabels.get(activity.actorUserId) ?? activity.actorUserId
                        : 'System'} · ${formatDateIst(activity.createdAt)}, ${formatTimeIst(activity.createdAt)}`}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>
        </Grid>
      </Grid>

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
