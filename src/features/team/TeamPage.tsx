import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import FormControlLabel from '@mui/material/FormControlLabel';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { membersApi } from '../../lib/api/members';
import type { InvitationResponse, MemberResponse } from '../../lib/api/types';
import { canManageTeam } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';
import { inviteSchema, type InviteValues } from '../../lib/validation';

export function TeamPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<InvitationResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageTeam(role);

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });

  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: 'EMPLOYEE' },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.members(tenantId) });
  };

  const invite = useMutation({
    mutationFn: (values: InviteValues) => membersApi.invite(values.email, values.role),
    onSuccess: async (created) => {
      setActionError(null);
      setInvitation(created);
      setCopied(false);
      form.reset({ email: '', role: 'EMPLOYEE' });
      await invalidate();
    },
    onError: (error: unknown) => setActionError(error instanceof ApiError ? error.message : 'Unable to send invitation.'),
  });

  const inviteLink = invitation
    ? `${window.location.origin}/invitations/accept?token=${encodeURIComponent(invitation.token)}`
    : null;

  async function copyInviteLink() {
    if (!inviteLink || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const update = useMutation({
    mutationFn: (input: { membershipId: string; action: string | null; onLeave?: boolean; checkedIn?: boolean }) =>
      membersApi.update(input.membershipId, input.action, input.onLeave, input.checkedIn),
    onSuccess: async () => {
      setActionError(null);
      await invalidate();
    },
    onError: (error: unknown) => setActionError(error instanceof ApiError ? error.message : 'Unable to update member.'),
  });

  if (!tenantId) {
    return <Alert severity="info">Select a workspace before managing the team.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h4" component="h1">Team</Typography>
        <Typography color="text.secondary">Members and roles in the active workspace.</Typography>
      </div>

      <Grid container spacing={2}>
        {[
          { label: 'Total Users', value: members.data?.length ?? 0, icon: '👥' },
          { label: 'Active', value: (members.data ?? []).filter((member) => member.status === 'ACTIVE').length, icon: '●' },
          { label: 'Inactive', value: (members.data ?? []).filter((member) => member.status !== 'ACTIVE').length, icon: '●' },
          { label: 'Total Roles', value: new Set((members.data ?? []).map((member) => member.role)).size, icon: '🛡' },
        ].map((stat) => (
          <Grid key={stat.label} size={{ xs: 6, md: 3 }}>
            <Paper sx={{ p: 2 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                <Box component="span" aria-hidden sx={{ mr: 0.5 }}>{stat.icon}</Box>
                {stat.label}
              </Typography>
              <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.3 }}>{stat.value}</Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      {actionError && <ErrorView message={actionError} />}

      {invitation && inviteLink && (
        <Alert
          severity="success"
          action={
            <Stack direction="row" spacing={1}>
              <Button color="inherit" size="small" onClick={() => void copyInviteLink()}>
                {copied ? 'Copied' : 'Copy link'}
              </Button>
              <Button
                color="inherit"
                size="small"
                component="a"
                href={inviteLink}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open link
              </Button>
            </Stack>
          }
        >
          Invitation created for {invitation.email}. Share this one-time link securely:
          <Typography
            component="span"
            sx={{ display: 'block', mt: 1, fontFamily: 'monospace', wordBreak: 'break-all', userSelect: 'all' }}
          >
            {inviteLink}
          </Typography>
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" component="h2" gutterBottom>Members</Typography>
            {members.isLoading && <LoadingView label="Loading members…" />}
            {members.isError && <ErrorView message="Unable to load members." onRetry={() => members.refetch()} />}
            {members.data?.length === 0 && (
              <EmptyState title="No members found" description="Invite a registered user to join this workspace." />
            )}
            <Stack spacing={1.5}>
              {members.data?.map((member) => (
                <Box key={member.userId} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
                  <Box sx={{ flexGrow: 1, minWidth: 160 }}>
                    <Typography fontWeight={600}>{member.fullName}</Typography>
                    <Typography variant="body2" color="text.secondary">{member.email}</Typography>
                  </Box>
                  <Chip
                    label={member.role}
                    size="small"
                    sx={{
                      bgcolor: member.role === 'OWNER' ? '#ede9fe' : member.role === 'ADMIN' ? '#f3e8ff' : member.role === 'MANAGER' ? '#fef3c7' : member.role === 'EMPLOYEE' ? '#dbeafe' : '#f3f4f6',
                      color: member.role === 'OWNER' ? '#6d28d9' : member.role === 'ADMIN' ? '#7e22ce' : member.role === 'MANAGER' ? '#92400e' : member.role === 'EMPLOYEE' ? '#1d4ed8' : '#374151',
                    }}
                  />
                  <Chip
                    label={member.status === 'ACTIVE' ? 'Active' : member.status === 'INACTIVE' ? 'Inactive' : member.status}
                    size="small"
                    sx={member.status === 'ACTIVE'
                      ? { bgcolor: '#dcfce7', color: '#16a34a' }
                      : { bgcolor: '#f3f4f6', color: '#6b7280' }}
                  />
                  {mayManage && member.membershipId && member.userId !== session?.userId && (
                    <>
                      <FormControlLabel
                        control={(
                          <Switch
                            size="small"
                            checked={member.onLeave ?? false}
                            onChange={(event) => update.mutate({
                              membershipId: member.membershipId!, action: null, onLeave: event.target.checked,
                            })}
                            inputProps={{ 'aria-label': 'On leave' }}
                          />
                        )}
                        label="On leave"
                      />
                      <FormControlLabel
                        control={(
                          <Switch
                            size="small"
                            checked={member.checkedIn ?? true}
                            onChange={(event) => update.mutate({
                              membershipId: member.membershipId!, action: null, checkedIn: event.target.checked,
                            })}
                            inputProps={{ 'aria-label': 'Checked in' }}
                          />
                        )}
                        label="Checked in"
                      />
                    </>
                  )}
                  {mayManage && member.role !== 'OWNER' && (
                    <TextField
                      select
                      label="Change role"
                      size="small"
                      defaultValue=""
                      onChange={(event) => {
                        if (member.membershipId && event.target.value) {
                          update.mutate({ membershipId: member.membershipId, action: event.target.value });
                        }
                      }}
                      sx={{ minWidth: 140 }}
                    >
                      <MenuItem value="ADMIN">Admin</MenuItem>
                      <MenuItem value="MANAGER">Manager</MenuItem>
                      <MenuItem value="EMPLOYEE">Employee</MenuItem>
                      <MenuItem value="INACTIVE">Deactivate</MenuItem>
                    </TextField>
                  )}
                </Box>
              ))}
            </Stack>
          </Paper>
        </Grid>

        {mayManage && (
          <Grid size={{ xs: 12, md: 5 }}>
            <Paper component="form" onSubmit={form.handleSubmit((values) => invite.mutate(values))} sx={{ p: 2 }}>
              <Typography variant="h6" component="h2" gutterBottom>Invite member</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                The invitee must already have an account. Share the generated invitation link with them securely.
              </Typography>
              <TextField label="Email address" type="email" fullWidth margin="normal"
                error={Boolean(form.formState.errors.email)}
                helperText={form.formState.errors.email?.message} {...form.register('email')} />
              <TextField select label="Role" fullWidth margin="normal" defaultValue="EMPLOYEE"
                error={Boolean(form.formState.errors.role)}
                helperText={form.formState.errors.role?.message} {...form.register('role')}>
                <MenuItem value="ADMIN">Admin</MenuItem>
                <MenuItem value="MANAGER">Manager</MenuItem>
                <MenuItem value="EMPLOYEE">Employee</MenuItem>
              </TextField>
              <Button type="submit" variant="contained" fullWidth disabled={invite.isPending} sx={{ mt: 2 }}>
                {invite.isPending ? 'Sending…' : 'Create invitation'}
              </Button>
            </Paper>
          </Grid>
        )}
      </Grid>
    </Stack>
  );
}
