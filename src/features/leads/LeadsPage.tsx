import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { leadsApi } from '../../lib/api/leads';
import { membersApi } from '../../lib/api/members';
import { pipelinesApi } from '../../lib/api/pipelines';
import { ApiError } from '../../lib/api/client';
import type {
  LeadListParams,
  LeadResponse,
  MemberResponse,
  PagedResponse,
  PipelineResponse,
} from '../../lib/api/types';
import { canAssignLeads, canCreateLeads, canReadLeads } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';
import { leadSchema, type LeadValues } from '../../lib/validation';

const PAGE_SIZE = 20;
const UNASSIGNED = 'unassigned';

const emptyLeadForm: LeadValues = {
  name: '',
  phone: '',
  email: '',
  pipelineId: '',
  stageId: '',
  budgetMin: '',
  budgetMax: '',
  currency: '',
  preferredLocation: '',
};

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed || undefined;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function LeadsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayCreate = canCreateLeads(role);
  const mayFilterUnassigned = canAssignLeads(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [page, setPage] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const params: LeadListParams = {
    page,
    size: PAGE_SIZE,
    search,
    stageId: stageFilter,
    ownerId: ownerFilter === UNASSIGNED ? '' : ownerFilter,
    unassigned: ownerFilter === UNASSIGNED,
  };

  const leads = useQuery<PagedResponse<LeadResponse>>({
    queryKey: queryKeys.leadList(tenantId, params),
    queryFn: () => leadsApi.list(params),
    enabled: Boolean(tenantId) && canReadLeads(role),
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

  const form = useForm<LeadValues>({
    resolver: zodResolver(leadSchema),
    defaultValues: emptyLeadForm,
  });
  const selectedPipelineId = useWatch({ control: form.control, name: 'pipelineId' });
  const stageOptions = pipelines.data?.find((pipeline) => pipeline.id === selectedPipelineId)?.stages ?? [];

  const stageLabels = new Map<string, string>();
  const stageChoices: { id: string; label: string }[] = [];
  pipelines.data?.forEach((pipeline) => {
    pipeline.stages.forEach((stage) => {
      const label = `${pipeline.name} · ${stage.name}`;
      stageLabels.set(stage.id, label);
      stageChoices.push({ id: stage.id, label });
    });
  });

  const ownerLabels = new Map<string, string>(
    (members.data ?? []).map((member) => [member.userId, member.fullName]),
  );

  const create = useMutation({
    mutationFn: (values: LeadValues) => leadsApi.create({
      name: values.name,
      phone: optionalText(values.phone),
      email: optionalText(values.email),
      pipelineId: values.pipelineId,
      stageId: values.stageId,
      budgetMin: optionalText(values.budgetMin),
      budgetMax: optionalText(values.budgetMax),
      currency: optionalText(values.currency),
      preferredLocation: optionalText(values.preferredLocation),
    }),
    onSuccess: async () => {
      setActionError(null);
      setDialogOpen(false);
      setPage(0);
      form.reset(emptyLeadForm);
      await queryClient.invalidateQueries({ queryKey: queryKeys.leads(tenantId) });
    },
    onError: (error: unknown) => setActionError(errorMessage(error, 'Unable to create lead.')),
  });

  if (!tenantId) {
    return <Alert severity="info">Select a workspace before managing leads.</Alert>;
  }
  if (!canReadLeads(role)) {
    return <Alert severity="info">Your role cannot view leads.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h4" component="h1">Leads</Typography>
        <Typography color="text.secondary">Search and manage leads in the active workspace.</Typography>
      </div>

      {actionError && <ErrorView message={actionError} />}

      <Paper sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <TextField
            label="Search leads"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
            fullWidth
          />
          <TextField
            select
            label="Stage"
            value={stageFilter}
            onChange={(event) => {
              setStageFilter(event.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 200 }}
          >
            <MenuItem value="">All stages</MenuItem>
            {stageChoices.map((stage) => (
              <MenuItem key={stage.id} value={stage.id}>{stage.label}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Owner"
            value={ownerFilter}
            onChange={(event) => {
              setOwnerFilter(event.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 200 }}
          >
            <MenuItem value="">All owners</MenuItem>
            {mayFilterUnassigned && <MenuItem value={UNASSIGNED}>Unassigned</MenuItem>}
            {(members.data ?? []).map((member) => (
              <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
            ))}
          </TextField>
        </Stack>
      </Paper>

      <Paper sx={{ overflowX: 'auto' }}>
        {leads.isLoading && <LoadingView label="Loading leads…" />}
        {leads.isError && <ErrorView message="Unable to load leads." onRetry={() => leads.refetch()} />}
        {leads.data && leads.data.items.length === 0 && (
          <EmptyState
            title="No leads found"
            description="Try a different search or filter, or create a new lead."
          />
        )}
        {leads.data && leads.data.items.length > 0 && (
          <Table aria-label="Leads">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Stage</TableCell>
                <TableCell>Owner</TableCell>
                <TableCell>Contact</TableCell>
                <TableCell>Budget</TableCell>
                <TableCell>Updated</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {leads.data?.items.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell>{lead.name}</TableCell>
                  <TableCell>{stageLabels.get(lead.stageId) ?? lead.stageId}</TableCell>
                  <TableCell>
                    {lead.ownerId ? ownerLabels.get(lead.ownerId) ?? lead.ownerId : 'Unassigned'}
                  </TableCell>
                  <TableCell>{lead.phone ?? '—'} / {lead.email ?? '—'}</TableCell>
                  <TableCell>
                    {lead.budgetMin ?? '—'}–{lead.budgetMax ?? '—'} {lead.currency}
                  </TableCell>
                  <TableCell>{new Date(lead.updatedAt).toLocaleString('en-IN')}</TableCell>
                  <TableCell>
                    <Button size="small" onClick={() => navigate(`/leads/${lead.id}`)}>Open</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      {leads.data && leads.data.totalPages > 1 && (
        <Stack direction="row" spacing={2} alignItems="center">
          <Button disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button>
          <Typography variant="body2">Page {page + 1} of {leads.data.totalPages}</Typography>
          <Button
            disabled={page >= leads.data.totalPages - 1}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </Button>
        </Stack>
      )}

      {mayCreate && (
        <Box>
          <Button variant="contained" onClick={() => setDialogOpen(true)}>New lead</Button>
        </Box>
      )}

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <DialogTitle>New lead</DialogTitle>
          <DialogContent>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Name"
                  fullWidth
                  error={Boolean(form.formState.errors.name)}
                  helperText={form.formState.errors.name?.message}
                  {...form.register('name')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Phone"
                  fullWidth
                  error={Boolean(form.formState.errors.phone)}
                  helperText={form.formState.errors.phone?.message}
                  {...form.register('phone')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Email"
                  type="email"
                  fullWidth
                  error={Boolean(form.formState.errors.email)}
                  helperText={form.formState.errors.email?.message}
                  {...form.register('email')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Preferred location"
                  fullWidth
                  error={Boolean(form.formState.errors.preferredLocation)}
                  helperText={form.formState.errors.preferredLocation?.message}
                  {...form.register('preferredLocation')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="pipelineId"
                  control={form.control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Pipeline"
                      fullWidth
                      value={field.value}
                      onChange={(event) => {
                        field.onChange(event);
                        form.setValue('stageId', '');
                      }}
                      error={Boolean(form.formState.errors.pipelineId)}
                      helperText={form.formState.errors.pipelineId?.message}
                    >
                      {(pipelines.data ?? []).map((pipeline) => (
                        <MenuItem key={pipeline.id} value={pipeline.id}>{pipeline.name}</MenuItem>
                      ))}
                    </TextField>
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="stageId"
                  control={form.control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Stage"
                      fullWidth
                      value={field.value}
                      onChange={field.onChange}
                      error={Boolean(form.formState.errors.stageId)}
                      helperText={form.formState.errors.stageId?.message}
                    >
                      {stageOptions.map((stage) => (
                        <MenuItem key={stage.id} value={stage.id}>{stage.name}</MenuItem>
                      ))}
                    </TextField>
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Budget min"
                  fullWidth
                  error={Boolean(form.formState.errors.budgetMin)}
                  helperText={form.formState.errors.budgetMin?.message}
                  {...form.register('budgetMin')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Budget max"
                  fullWidth
                  error={Boolean(form.formState.errors.budgetMax)}
                  helperText={form.formState.errors.budgetMax?.message}
                  {...form.register('budgetMax')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Currency"
                  fullWidth
                  error={Boolean(form.formState.errors.currency)}
                  helperText={form.formState.errors.currency?.message}
                  {...form.register('currency')}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create lead'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Stack>
  );
}
