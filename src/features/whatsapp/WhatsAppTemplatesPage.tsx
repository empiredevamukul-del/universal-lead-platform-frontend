import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { whatsAppApi, whatsAppTemplatesApi } from '../../lib/api/whatsapp';
import type { WhatsAppTemplateResponse } from '../../lib/api/types';
import { canManageMarketing } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

function statusSx(status: string) {
  if (status === 'APPROVED') return { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 700 };
  if (status === 'PENDING') return { bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700 };
  if (status === 'REJECTED') return { bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700 };
  return { bgcolor: '#f3f4f6', color: '#6b7280', fontWeight: 700 };
}

function statusLabel(status: string): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

interface TemplateForm {
  name: string; category: string; language: string; body: string; status: string;
}
const EMPTY_FORM: TemplateForm = { name: '', category: 'Utility', language: 'en', body: '', status: 'DRAFT' };

export function WhatsAppTemplatesPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageMarketing(role);
  const queryClient = useQueryClient();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WhatsAppTemplateResponse | null>(null);
  const [form, setForm] = useState<TemplateForm>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<WhatsAppTemplateResponse | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const templates = useQuery({
    queryKey: queryKeys.whatsappTemplates(tenantId),
    queryFn: whatsAppTemplatesApi.list,
    enabled: Boolean(tenantId),
  });

  const settings = useQuery({
    queryKey: queryKeys.whatsappSettings(tenantId),
    queryFn: whatsAppApi.getSettings,
    enabled: Boolean(tenantId),
  });

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.whatsappTemplates(tenantId) });
  };

  const saveMutation = useMutation({
    mutationFn: () => (editing
      ? whatsAppTemplatesApi.update(editing.id, {
          name: form.name.trim(), category: form.category, language: form.language.trim() || 'en',
          body: form.body, status: form.status,
        })
      : whatsAppTemplatesApi.create({
          name: form.name.trim(), category: form.category, language: form.language.trim() || 'en',
          body: form.body, status: form.status,
        })),
    onSuccess: async () => {
      setFormOpen(false);
      setEditing(null);
      setSnackbar(editing ? 'Template updated.' : 'Template created.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save template.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => whatsAppTemplatesApi.remove(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSnackbar('Template deleted.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete template.'),
  });

  const syncMutation = useMutation({
    mutationFn: (id: string) => whatsAppTemplatesApi.sync(id),
    onSuccess: async (result) => {
      setSnackbar(`Template status: ${statusLabel(result.status)}`);
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to sync template status.'),
    onSettled: () => setSyncingId(null),
  });

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setFormOpen(true); };
  const openEdit = (template: WhatsAppTemplateResponse) => {
    setEditing(template);
    setForm({
      name: template.name, category: template.category, language: template.language,
      body: template.body, status: template.status,
    });
    setFormOpen(true);
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  const rows = templates.data ?? [];

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">WhatsApp Templates</Typography>
          <Typography color="text.secondary">Pre-approved messages Meta requires outside the 24-hour window</Typography>
        </div>
        {mayManage && (
          <Button variant="contained" onClick={openAdd}>+ New template</Button>
        )}
      </Stack>

      {settings.data?.sandbox && (
        <Alert severity="warning">
          <strong>Sandbox mode:</strong> all templates are treated as Approved locally.
          In live mode, templates must be Approved by Meta before they can be sent.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 720 }}>
          {templates.isLoading && <LoadingView label="Loading templates…" />}
          {templates.isError && <ErrorView message="Unable to load templates." onRetry={() => templates.refetch()} />}
          {templates.data && rows.length === 0 && !templates.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState
                title="No templates yet"
                description="Create a template like “Hi {{1}}, your order {{2}} is ready.” in the Inbox picker format."
                action={mayManage ? <Button variant="contained" onClick={openAdd}>+ New template</Button> : undefined}
              />
            </Box>
          )}
          {rows.length > 0 && (
            <Table aria-label="WhatsApp templates" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Language</TableCell>
                  <TableCell>Body</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((template) => (
                  <TableRow key={template.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{template.name}</TableCell>
                    <TableCell>
                      <Chip label={template.category} size="small" sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }} />
                    </TableCell>
                    <TableCell>{template.language}</TableCell>
                    <TableCell sx={{ maxWidth: 420 }}>
                      <Typography sx={{ fontSize: 13, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} title={template.body}>
                        {template.body}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={statusLabel(template.status)} size="small" sx={statusSx(template.status)} />
                    </TableCell>
                    <TableCell align="right">
                      {mayManage && (
                        <>
                          <Button
                            size="small"
                            variant="text"
                            disabled={syncingId === template.id}
                            onClick={() => { setSyncingId(template.id); syncMutation.mutate(template.id); }}
                            sx={{ textTransform: 'none', mr: 0.5 }}
                          >
                            {syncingId === template.id ? 'Syncing…' : 'Sync status'}
                          </Button>
                          <Tooltip title="Edit template">
                            <IconButton aria-label={`Edit template ${template.name}`} size="small" onClick={() => openEdit(template)} sx={{ color: 'text.secondary' }}>✎</IconButton>
                          </Tooltip>
                          <Tooltip title="Delete template">
                            <IconButton aria-label={`Delete template ${template.name}`} size="small" onClick={() => setDeleteTarget(template)} sx={{ color: 'error.main' }}>🗑</IconButton>
                          </Tooltip>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Paper>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit template' : 'New template'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField label="Name" fullWidth required placeholder="e.g. order_update" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Stack direction="row" spacing={1.5}>
              <TextField label="Category" select fullWidth value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <MenuItem value="Utility">Utility</MenuItem>
                <MenuItem value="Marketing">Marketing</MenuItem>
              </TextField>
              <TextField label="Language" fullWidth value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} />
            </Stack>
            <TextField
              label="Body"
              fullWidth
              required
              multiline
              minRows={4}
              placeholder="Hi {{1}}, your appointment on {{2}} is confirmed."
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              helperText="Use {{1}}, {{2}}… for values filled in at send time."
            />
            <TextField label="Status" select fullWidth value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <MenuItem value="DRAFT">Draft</MenuItem>
              <MenuItem value="PENDING">Pending</MenuItem>
              <MenuItem value="APPROVED">Approved</MenuItem>
              <MenuItem value="REJECTED">Rejected</MenuItem>
            </TextField>
            <Typography variant="caption" color="text.secondary">
              Live mode: templates must be Approved by Meta (use Sync status). Sandbox treats every template as Approved.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!form.name.trim() || !form.body.trim() || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {editing ? 'Save changes' : 'Create template'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete template?</DialogTitle>
        <DialogContent><Typography>Delete template “{deleteTarget?.name}”?</Typography></DialogContent>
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
