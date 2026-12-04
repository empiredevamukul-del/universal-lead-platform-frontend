import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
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
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { leadsApi } from '../../lib/api/leads';
import { membersApi } from '../../lib/api/members';
import { pipelinesApi } from '../../lib/api/pipelines';
import type { LeadDetailResponse, MemberResponse, PipelineResponse } from '../../lib/api/types';
import { canAssignLeads, canDeleteLeads, canReadLeads, canUpdateLead } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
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

  const detail = useQuery<LeadDetailResponse>({
    queryKey: queryKeys.leadDetail(leadId),
    queryFn: () => leadsApi.get(leadId),
    enabled: Boolean(leadId) && canReadLeads(role),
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

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.leadDetail(leadId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.leads(tenantId) }),
    ]);
  };

  const changeStage = useMutation({
    mutationFn: (nextStageId: string) => leadsApi.changeStage(leadId, nextStageId),
    onSuccess: async () => {
      setActionError(null);
      await refresh();
    },
    onError: (error: unknown) => setActionError(errorMessage(error, 'Unable to change stage.')),
  });

  const assign = useMutation({
    mutationFn: (ownerId: string | null) => leadsApi.assign(leadId, ownerId),
    onSuccess: async () => {
      setActionError(null);
      await refresh();
    },
    onError: (error: unknown) => setActionError(errorMessage(error, 'Unable to update owner.')),
  });

  const remove = useMutation({
    mutationFn: () => leadsApi.remove(leadId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.leads(tenantId) });
      queryClient.removeQueries({ queryKey: queryKeys.leadDetail(leadId) });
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
  const ownerName = lead.ownerId ? ownerLabels.get(lead.ownerId) ?? lead.ownerId : 'Unassigned';

  const stageChoices = (pipelines.data?.find((pipeline) => pipeline.id === lead.pipelineId)?.stages ?? [])
      .map((stage) => ({ id: stage.id, name: stage.name }));
  if (!stageChoices.some((stage) => stage.id === lead.stageId)) {
    stageChoices.unshift({ id: lead.stageId, name: stageName });
  }

  const ownerChoices = (members.data ?? []).map((member) => ({
    id: member.userId,
    label: member.fullName,
  }));
  if (lead.ownerId && !ownerChoices.some((owner) => owner.id === lead.ownerId)) {
    ownerChoices.unshift({ id: lead.ownerId, label: ownerName });
  }

  return (
    <Stack spacing={3}>
      <div>
        <Button size="small" onClick={() => navigate('/leads')}>← Back to leads</Button>
        <Typography variant="h4" component="h1" sx={{ mt: 1 }}>{lead.name}</Typography>
        <Typography color="text.secondary">{pipelineName} · {stageName}</Typography>
        <Chip label={lead.status} size="small" sx={{ mt: 1 }} />
      </div>

      {actionError && <ErrorView message={actionError} />}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" component="h2" gutterBottom>Lead details</Typography>
            <Stack spacing={1}>
              <Typography><strong>Stage:</strong> {stageName}</Typography>
              <Typography><strong>Owner:</strong> {ownerName}</Typography>
              <Typography><strong>Phone:</strong> {lead.phone ?? '—'}</Typography>
              <Typography><strong>Email:</strong> {lead.email ?? '—'}</Typography>
              <Typography><strong>Budget:</strong> {lead.budgetMin ?? '—'}–{lead.budgetMax ?? '—'} {lead.currency}</Typography>
              <Typography><strong>Preferred location:</strong> {lead.preferredLocation ?? '—'}</Typography>
              <Typography><strong>Created:</strong> {new Date(lead.createdAt).toLocaleString('en-IN')}</Typography>
              <Typography><strong>Updated:</strong> {new Date(lead.updatedAt).toLocaleString('en-IN')}</Typography>
            </Stack>

            {(mayChangeStage || mayAssign) && (
              <>
                <Divider sx={{ my: 2 }} />
                <Stack spacing={2}>
                  {mayChangeStage && (
                    <TextField
                      select
                      label="Change stage"
                      value={lead.stageId}
                      disabled={changeStage.isPending}
                      onChange={(event) => changeStage.mutate(event.target.value)}
                      fullWidth
                    >
                      {stageChoices.map((stage) => (
                        <MenuItem key={stage.id} value={stage.id}>{stage.name}</MenuItem>
                      ))}
                    </TextField>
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
                      <MenuItem value="">Unassign</MenuItem>
                      {ownerChoices.map((owner) => (
                        <MenuItem key={owner.id} value={owner.id}>{owner.label}</MenuItem>
                      ))}
                    </TextField>
                  )}
                </Stack>
              </>
            )}

            {mayDelete && (
              <Button color="error" sx={{ mt: 2 }} onClick={() => setConfirmDelete(true)}>Delete lead</Button>
            )}
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" component="h2" gutterBottom>Activity</Typography>
            {activities.length === 0 && (
              <EmptyState title="No activity yet" description="Changes to this lead will appear here." />
            )}
            {activities.length > 0 && (
              <List aria-label="Lead activity">
                {activities.map((activity) => (
                  <ListItem key={activity.id} divider alignItems="flex-start">
                    <ListItemText
                      primary={activity.action}
                      secondary={`${activity.actorUserId
                        ? ownerLabels.get(activity.actorUserId) ?? activity.actorUserId
                        : 'System'} · ${new Date(activity.createdAt).toLocaleString('en-IN')}`}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>
        </Grid>
      </Grid>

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
    </Stack>
  );
}
