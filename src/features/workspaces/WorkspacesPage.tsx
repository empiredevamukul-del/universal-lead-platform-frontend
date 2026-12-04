import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import type { WorkspaceSummary } from '../../lib/api/types';
import { queryKeys } from '../../lib/queryKeys';
import { workspacesApi } from '../../lib/api/workspaces';
import { workspaceSchema, type WorkspaceValues } from '../../lib/validation';

export function WorkspacesPage() {
  const { session, setSession } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [actionError, setActionError] = useState<string | null>(null);

  const workspaces = useQuery<WorkspaceSummary[]>({
    queryKey: queryKeys.workspaces,
    queryFn: workspacesApi.list,
    enabled: Boolean(session),
  });

  const form = useForm<WorkspaceValues>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: { name: '', slug: '', timezone: 'Asia/Kolkata', locale: 'en-IN' },
  });

  const create = useMutation({
    mutationFn: workspacesApi.create,
    onSuccess: async () => {
      setActionError(null);
      form.reset({ name: '', slug: '', timezone: 'Asia/Kolkata', locale: 'en-IN' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.workspaces }),
        queryClient.invalidateQueries({ queryKey: queryKeys.session }),
      ]);
    },
    onError: (error: unknown) => setActionError(error instanceof ApiError ? error.message : 'Unable to create workspace.'),
  });

  const switchWorkspace = useMutation({
    mutationFn: workspacesApi.switch,
    onSuccess: (updated) => {
      setActionError(null);
      setSession(updated);
      navigate('/team', { replace: true });
    },
    onError: (error: unknown) => setActionError(error instanceof ApiError ? error.message : 'Unable to switch workspace.'),
  });

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h4" component="h1">Workspaces</Typography>
        <Typography color="text.secondary">Create a workspace or switch the active one.</Typography>
      </div>

      {actionError && <ErrorView message={actionError} />}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" component="h2" gutterBottom>Your workspaces</Typography>
            {workspaces.isLoading && <LoadingView label="Loading workspaces…" />}
            {workspaces.isError && <ErrorView message="Unable to load workspaces." onRetry={() => workspaces.refetch()} />}
            {workspaces.data?.length === 0 && (
              <EmptyState title="No workspaces yet" description="Create your first workspace using the form." />
            )}
            <Stack spacing={1.5}>
              {workspaces.data?.map((workspace) => (
                <Box key={workspace.id} sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                  <Box sx={{ flexGrow: 1, minWidth: 180 }}>
                    <Typography fontWeight={600}>{workspace.name}</Typography>
                    <Typography variant="body2" color="text.secondary">/{workspace.slug}</Typography>
                  </Box>
                  <Chip label={workspace.role} size="small" />
                  <Button
                    variant={session?.activeTenantId === workspace.id ? 'outlined' : 'contained'}
                    disabled={session?.activeTenantId === workspace.id || switchWorkspace.isPending}
                    onClick={() => switchWorkspace.mutate(workspace.id)}
                  >
                    {session?.activeTenantId === workspace.id ? 'Active' : 'Switch'}
                  </Button>
                </Box>
              ))}
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Paper component="form" onSubmit={form.handleSubmit((values) => create.mutate(values))} sx={{ p: 2 }}>
            <Typography variant="h6" component="h2" gutterBottom>Create workspace</Typography>
            <TextField label="Workspace name" fullWidth margin="normal" error={Boolean(form.formState.errors.name)}
              helperText={form.formState.errors.name?.message} {...form.register('name')} />
            <TextField label="URL slug" fullWidth margin="normal" error={Boolean(form.formState.errors.slug)}
              helperText={form.formState.errors.slug?.message ?? 'Lowercase letters, numbers and hyphens.'}
              {...form.register('slug')} />
            <TextField label="Timezone" fullWidth margin="normal" error={Boolean(form.formState.errors.timezone)}
              helperText={form.formState.errors.timezone?.message} {...form.register('timezone')} />
            <TextField label="Locale" fullWidth margin="normal" error={Boolean(form.formState.errors.locale)}
              helperText={form.formState.errors.locale?.message} {...form.register('locale')} />
            <Button type="submit" variant="contained" fullWidth disabled={create.isPending} sx={{ mt: 2 }}>
              {create.isPending ? 'Creating…' : 'Create workspace'}
            </Button>
          </Paper>
        </Grid>
      </Grid>
      <Divider />
    </Stack>
  );
}
