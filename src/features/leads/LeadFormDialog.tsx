import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { ApiError } from '../../lib/api/client';
import { leadsApi } from '../../lib/api/leads';
import { caPartnersApi } from '../../lib/api/caPartners';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../lib/queryKeys';
import type {
  CreateLeadRequest,
  LeadResponse,
  MemberResponse,
  PipelineResponse,
  SourceResponse,
  UpdateLeadRequest,
} from '../../lib/api/types';
import { canAssignLeads, canManageSettings } from '../../lib/permissions';
import { brdLeadSchema, type BrdLeadValues } from '../../lib/validation';

interface LeadFormDialogProps {
  open: boolean;
  onClose: () => void;
  lead?: LeadResponse | null;
  pipelines: PipelineResponse[];
  sources: SourceResponse[];
  members: MemberResponse[];
  onSaved: () => void;
  onError?: (message: string) => void;
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed || undefined;
}

function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function LeadFormDialog({
  open,
  onClose,
  lead,
  pipelines,
  sources,
  members,
  onSaved,
  onError,
}: LeadFormDialogProps) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const role = session?.workspaces.find((w) => w.id === session.activeTenantId)?.role;
  const isEmployee = role === 'EMPLOYEE';
  const mayAssign = canAssignLeads(role);
  const mayManageSources = canManageSettings(role);
  const isEdit = Boolean(lead);
  const [duplicate, setDuplicate] = useState<{ id: string; name: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const activeSources = sources.filter((source) => source.active);
  const defaultSourceId = activeSources.find((s) => s.name.toLowerCase() === 'website')?.id
    ?? activeSources[0]?.id ?? '';

  // Parents mount this dialog only while it is open, so mount-time defaults
  // always reflect the lead being created/edited.
  const initialValues: BrdLeadValues = lead ? {
    name: lead.name,
    email: lead.email ?? '',
    phone: lead.phone ?? '',
    company: lead.company ?? '',
    sourceId: lead.sourceId ?? defaultSourceId,
    priority: (lead.priority as BrdLeadValues['priority']) || 'MEDIUM',
    assignTo: lead.ownerId ?? '',
    nextFollowup: toLocalInputValue(lead.nextFollowupAt),
    site: lead.site ?? '',
    referredByPartnerId: lead.referredByPartnerId ?? '',
  } : {
    name: '', email: '', phone: '', company: '',
    sourceId: defaultSourceId,
    priority: 'MEDIUM',
    assignTo: isEmployee ? (session?.userId ?? '') : '',
    nextFollowup: '', site: '', referredByPartnerId: '',
  };

  const form = useForm<BrdLeadValues>({
    resolver: zodResolver(brdLeadSchema),
    mode: 'onChange',
    defaultValues: initialValues,
  });

  const caPartners = useQuery({
    queryKey: queryKeys.caPartners(session?.activeTenantId ?? ''),
    queryFn: () => caPartnersApi.list({ page: 0, size: 100 }),
    enabled: open && Boolean(session?.activeTenantId),
  });

  const save = useMutation({
    mutationFn: async (input: { values: BrdLeadValues; forceCreate: boolean }) => {
      const { values } = input;
      const followUpAt = values.nextFollowup ? new Date(values.nextFollowup).toISOString() : undefined;
      if (isEdit && lead) {
        const body: UpdateLeadRequest = {
          name: values.name,
          phone: optionalText(values.phone) ?? null,
          email: optionalText(values.email) ?? null,
          company: optionalText(values.company) ?? null,
          sourceId: values.sourceId || null,
          priority: values.priority,
          nextFollowupAt: followUpAt ?? null,
          site: optionalText(values.site) ?? null,
          referredByPartnerId: values.referredByPartnerId || undefined,
        };
        const updated = await leadsApi.update(lead.id, body);
        const wantedOwner = values.assignTo === '' ? null : values.assignTo;
        if (wantedOwner !== (lead.ownerId ?? null) && mayAssign) {
          return leadsApi.assign(lead.id, wantedOwner);
        }
        return updated;
      }
      const pipeline = pipelines.find((p) => p.name.toLowerCase() === 'sales') ?? pipelines[0];
      const firstStage = pipeline?.stages.slice().sort((a, b) => a.position - b.position)[0];
      if (!pipeline || !firstStage) {
        throw new Error('No pipeline is configured for this workspace.');
      }
      const body: CreateLeadRequest = {
        name: values.name,
        phone: optionalText(values.phone),
        email: optionalText(values.email),
        pipelineId: pipeline.id,
        stageId: firstStage.id,
        ownerId: values.assignTo && values.assignTo !== 'auto' ? values.assignTo : undefined,
        company: optionalText(values.company),
        sourceId: values.sourceId || undefined,
        priority: values.priority,
        nextFollowupAt: followUpAt,
        site: optionalText(values.site),
        roundRobin: values.assignTo === 'auto' ? true : undefined,
        forceCreate: input.forceCreate || undefined,
        referredByPartnerId: values.referredByPartnerId || undefined,
      };
      return leadsApi.create(body);
    },
    onSuccess: () => {
      form.reset();
      onSaved();
    },
    onError: (error: unknown) => {
      setSubmitError(null);
      if (error instanceof ApiError && error.code === 'DUPLICATE_LEAD' && error.raw.existingLeadId) {
        setDuplicate({
          id: error.raw.existingLeadId,
          name: error.raw.existingLeadName ?? 'an existing lead',
        });
        return;
      }
      const message = error instanceof ApiError ? error.message : 'Unable to save lead.';
      setSubmitError(message);
      onError?.(message);
    },
  });

  const submit = (values: BrdLeadValues) => save.mutate({ values, forceCreate: false });
  const continueAnyway = () => {
    setDuplicate(null);
    save.mutate({ values: form.getValues(), forceCreate: true });
  };

  const assignOptions = isEmployee
    ? members.filter((member) => member.userId === session?.userId)
    : members;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="lead-form-title">
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogTitle id="lead-form-title">
          {isEdit ? 'Edit lead' : 'Add new lead'}
          <Typography variant="body2" color="text.secondary">
            {isEdit ? 'Update the lead details.' : 'Enter the lead details to add a new lead.'}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {submitError && <Alert severity="error">{submitError}</Alert>}
            {duplicate && (
              <Alert
                severity="warning"
                action={(
                  <Stack direction="row" spacing={1}>
                    <Button
                      color="inherit"
                      size="small"
                      onClick={() => {
                        onClose();
                        navigate(`/leads/${duplicate.id}`);
                      }}
                    >
                      Open existing
                    </Button>
                    <Button color="inherit" size="small" onClick={continueAnyway}>
                      Continue anyway
                    </Button>
                  </Stack>
                )}
              >
                A lead matching this phone or email already exists: {duplicate.name}.
              </Alert>
            )}
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Name"
                  placeholder="Enter name"
                  fullWidth
                  error={Boolean(form.formState.errors.name)}
                  helperText={form.formState.errors.name?.message}
                  {...form.register('name')}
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
                  label="Phone"
                  fullWidth
                  error={Boolean(form.formState.errors.phone)}
                  helperText={form.formState.errors.phone?.message}
                  {...form.register('phone')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Company"
                  fullWidth
                  error={Boolean(form.formState.errors.company)}
                  helperText={form.formState.errors.company?.message}
                  {...form.register('company')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Stack direction="row" spacing={1} alignItems="flex-start">
                  <Controller
                    name="sourceId"
                    control={form.control}
                    render={({ field }) => (
                      <TextField
                        select
                        label="Lead Source"
                        fullWidth
                        value={field.value}
                        onChange={field.onChange}
                        error={Boolean(form.formState.errors.sourceId)}
                        helperText={form.formState.errors.sourceId?.message}
                      >
                        {activeSources.map((source) => (
                          <MenuItem key={source.id} value={source.id}>{source.name}</MenuItem>
                        ))}
                      </TextField>
                    )}
                  />
                  {mayManageSources && (
                    <IconButton
                      aria-label="Manage lead sources"
                      onClick={() => {
                        onClose();
                        navigate('/settings/lead-sources');
                      }}
                      sx={{ mt: 1 }}
                    >
                      ⚙
                    </IconButton>
                  )}
                </Stack>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="priority"
                  control={form.control}
                  render={({ field }) => (
                    <TextField select label="Priority" fullWidth value={field.value} onChange={field.onChange}>
                      <MenuItem value="LOW">Low</MenuItem>
                      <MenuItem value="MEDIUM">Medium</MenuItem>
                      <MenuItem value="HIGH">High</MenuItem>
                    </TextField>
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="referredByPartnerId"
                  control={form.control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Referred by CA partner"
                      fullWidth
                      value={field.value}
                      onChange={field.onChange}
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
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="assignTo"
                  control={form.control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Assign To"
                      fullWidth
                      value={field.value}
                      onChange={field.onChange}
                      disabled={isEmployee && !isEdit}
                    >
                      {!isEmployee && <MenuItem value="">Unassigned</MenuItem>}
                      {!isEmployee && !isEdit && <MenuItem value="auto">Auto (round robin)</MenuItem>}
                      {assignOptions.map((member) => (
                        <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                      ))}
                    </TextField>
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Next Follow-up Date"
                  type="datetime-local"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  placeholder="Select follow-up date"
                  error={Boolean(form.formState.errors.nextFollowup)}
                  helperText={form.formState.errors.nextFollowup?.message ?? 'Select follow-up date'}
                  {...form.register('nextFollowup')}
                />
              </Grid>
            </Grid>
            <div>
              <Typography variant="subtitle2" gutterBottom>Additional information</Typography>
              <TextField
                label="Site"
                fullWidth
                error={Boolean(form.formState.errors.site)}
                helperText={form.formState.errors.site?.message}
                {...form.register('site')}
              />
            </div>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!form.formState.isValid || save.isPending}
          >
            {save.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add lead'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
