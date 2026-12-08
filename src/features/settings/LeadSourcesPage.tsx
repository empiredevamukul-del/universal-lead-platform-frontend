import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { sourcesApi } from '../../lib/api/lookups';
import type { SourceResponse } from '../../lib/api/types';
import { canManageSettings } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

export function LeadSourcesPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageSettings(role);
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SourceResponse | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [active, setActive] = useState(true);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const sources = useQuery<SourceResponse[]>({
    queryKey: queryKeys.sources(tenantId),
    queryFn: sourcesApi.list,
    enabled: Boolean(tenantId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.sources(tenantId) });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (editing) {
        return sourcesApi.update(editing.id, { name: name.trim(), icon: icon.trim() || undefined, active });
      }
      return sourcesApi.create({ name: name.trim(), icon: icon.trim() || undefined });
    },
    onSuccess: async () => {
      setDialogOpen(false);
      setSnackbar(editing ? 'Lead source updated.' : 'Lead source created.');
      await invalidate();
    },
    onError: (error: unknown) => {
      setSnackbar(error instanceof ApiError ? error.message : 'Unable to save lead source.');
    },
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setIcon('');
    setActive(true);
    setDialogOpen(true);
  };

  const openEdit = (source: SourceResponse) => {
    setEditing(source);
    setName(source.name);
    setIcon(source.icon ?? '');
    setActive(source.active);
    setDialogOpen(true);
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace before managing lead sources.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        <div>
          <Typography variant="h4" component="h1">Lead Sources</Typography>
          <Typography color="text.secondary">
            Platforms your leads come from. New sources appear automatically in the All Leads filters.
          </Typography>
        </div>
        {mayManage && <Button variant="contained" onClick={openCreate}>+ Add source</Button>}
      </Stack>

      <Paper sx={{ overflowX: 'auto' }}>
        {sources.isLoading && <LoadingView label="Loading lead sources…" />}
        {sources.isError && <ErrorView message="Unable to load lead sources." onRetry={() => sources.refetch()} />}
        {sources.data?.length === 0 && (
          <EmptyState title="No lead sources" description="Add a source to start capturing leads." />
        )}
        {sources.data && sources.data.length > 0 && (
          <Table aria-label="Lead sources">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Icon</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Type</TableCell>
                {mayManage && <TableCell>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {sources.data.map((source) => (
                <TableRow key={source.id} hover>
                  <TableCell>{source.name}</TableCell>
                  <TableCell>{source.icon ?? '—'}</TableCell>
                  <TableCell>
                    <Chip size="small" label={source.active ? 'Active' : 'Inactive'} color={source.active ? 'success' : 'default'} variant="outlined" />
                  </TableCell>
                  <TableCell>{source.system ? 'Default' : 'Custom'}</TableCell>
                  {mayManage && (
                    <TableCell>
                      <Button size="small" onClick={() => openEdit(source)}>Edit</Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)}>
        <DialogTitle>{editing ? 'Edit lead source' : 'Add lead source'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 320 }}>
            <TextField label="Name" fullWidth value={name} onChange={(event) => setName(event.target.value)} />
            <TextField
              label="Icon label (optional)"
              helperText="Short text shown as the source badge, e.g. WA or f."
              fullWidth
              value={icon}
              onChange={(event) => setIcon(event.target.value)}
            />
            {editing && (
              <FormControlLabel
                control={<Switch checked={active} onChange={(event) => setActive(event.target.checked)} />}
                label="Active"
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!name.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="info" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
