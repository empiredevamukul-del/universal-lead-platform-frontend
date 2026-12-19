import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Menu from '@mui/material/Menu';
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
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { clientsApi } from '../../lib/api/clients';
import { membersApi } from '../../lib/api/members';
import type { ClientResponse, MemberResponse } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { formatDateIst, formatTimeIst } from '../../lib/formatDate';
import { canCreateLeads } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

const PAGE_SIZES = [10, 20, 50];
const AVATAR_COLORS = ['#0d9488', '#ea580c', '#ca8a04', '#7c3aed', '#2563eb', '#db2777'];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

function avatarColor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function ClientsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayCreate = canCreateLeads(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [assigneeId, setAssigneeId] = useState('ALL');
  const [assigneeAnchor, setAssigneeAnchor] = useState<HTMLElement | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', service: '', assignedUserId: '' });
  const [menuClient, setMenuClient] = useState<ClientResponse | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const assigneeIds = assigneeId === 'ALL' ? undefined : [assigneeId];
  const params = { page, size: pageSize, search: search || undefined, assigneeIds };

  const clients = useQuery({
    queryKey: queryKeys.clientList(tenantId, params),
    queryFn: () => clientsApi.list(params),
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
  });

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const createMutation = useMutation({
    mutationFn: () => clientsApi.create({
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      company: form.company.trim() || null,
      service: form.service.trim() || null,
      assignedUserId: form.assignedUserId || null,
    }),
    onSuccess: async () => {
      setAddOpen(false);
      setForm({ name: '', email: '', phone: '', company: '', service: '', assignedUserId: '' });
      setSnackbar('Client added.');
      await queryClient.invalidateQueries({ queryKey: queryKeys.clients(tenantId) });
    },
    onError: (error: unknown) => showError(error, 'Unable to add client.'),
  });

  const runExport = async () => {
    try {
      const result = await clientsApi.list({ ...params, page: 0, size: 100 });
      exportToExcel('clients', result.items, [
        { header: 'Client', value: (row) => row.name },
        { header: 'Company', value: (row) => row.company ?? '' },
        { header: 'Service', value: (row) => row.service ?? '' },
        { header: 'Email', value: (row) => row.email ?? '' },
        { header: 'Phone', value: (row) => row.phone ?? '' },
        { header: 'Assigned To', value: (row) => row.assignedName ?? '' },
        { header: 'Converted', value: (row) => formatDateIst(row.convertedAt) },
        { header: 'Status', value: (row) => row.status },
      ], 'Clients');
      setSnackbar('Export downloaded.');
    } catch (error) {
      showError(error, 'Unable to export clients.');
    }
  };

  const items = clients.data?.items ?? [];
  const total = clients.data?.totalElements ?? 0;
  const totalPages = clients.data?.totalPages ?? 0;
  const assigneeLabel = assigneeId === 'ALL'
    ? 'All assignees'
    : (members.data ?? []).find((member) => member.userId === assigneeId)?.fullName ?? 'Assignee';

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">Clients</Typography>
          <Typography color="text.secondary">Manage your clients, services and engagements</Typography>
        </div>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={() => { void runExport(); }} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
            Export to Excel
          </Button>
          {mayCreate && (
            <Button variant="contained" onClick={() => setAddOpen(true)}>+ Add client</Button>
          )}
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          placeholder="Search by name, mobile or email..."
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }}
          inputProps={{ 'aria-label': 'Search clients' }}
          sx={{ flex: '1 1 260px', maxWidth: 380, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Box component="span" sx={{ color: 'text.secondary', fontSize: 15, lineHeight: 1 }}>⌕</Box>
              </InputAdornment>
            ),
          }}
        />
        <span>
          <Button
            variant="outlined"
            aria-label="Assignee filter"
            onClick={(event) => setAssigneeAnchor(event.currentTarget)}
            sx={{ height: 36, px: 1.5, fontSize: 13, borderRadius: 1, bgcolor: '#fff', justifyContent: 'flex-start', textTransform: 'none' }}
          >
            <Box component="span" sx={{ mr: 0.75, color: 'text.secondary' }}>◉</Box>
            {assigneeLabel} ▾
          </Button>
          <Menu anchorEl={assigneeAnchor} open={Boolean(assigneeAnchor)} onClose={() => setAssigneeAnchor(null)}>
            <MenuItem selected={assigneeId === 'ALL'} onClick={() => { setAssigneeId('ALL'); setPage(0); setAssigneeAnchor(null); }}>
              All assignees
            </MenuItem>
            {(members.data ?? []).map((member) => (
              <MenuItem
                key={member.userId}
                selected={assigneeId === member.userId}
                onClick={() => { setAssigneeId(member.userId); setPage(0); setAssigneeAnchor(null); }}
              >
                {member.fullName}
              </MenuItem>
            ))}
          </Menu>
        </span>
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 720 }}>
          {clients.isLoading && <LoadingView label="Loading clients…" />}
          {clients.isError && <ErrorView message="Unable to load clients." onRetry={() => clients.refetch()} />}
          {clients.data && items.length === 0 && !clients.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState
                title="No clients yet"
                description="Converted leads will appear here as clients."
                action={mayCreate ? <Button variant="contained" onClick={() => setAddOpen(true)}>+ Add client</Button> : undefined}
              />
            </Box>
          )}
          {items.length > 0 && (
            <Table aria-label="Clients" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Client</TableCell>
                  <TableCell>Company</TableCell>
                  <TableCell>Service</TableCell>
                  <TableCell>Assigned To</TableCell>
                  <TableCell>Converted</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((client) => (
                  <TableRow key={client.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        <Avatar sx={{ width: 34, height: 34, bgcolor: avatarColor(client.name), fontSize: 13, fontWeight: 700 }}>
                          {initials(client.name)}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Button
                            variant="text"
                            onClick={() => navigate(`/clients/${client.id}`)}
                            sx={{ textTransform: 'none', justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb', fontSize: 13.5 }}
                          >
                            {client.name}
                          </Button>
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ whiteSpace: 'nowrap' }}>
                            {[client.email, client.phone].filter(Boolean).join(' · ') || '—'}
                          </Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>{client.company ?? '—'}</TableCell>
                    <TableCell>
                      {client.service ? (
                        <Chip label={client.service} size="small" sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }} />
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      {client.assignedName ? (
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Avatar sx={{ width: 28, height: 28, bgcolor: avatarColor(client.assignedName), fontSize: 11, fontWeight: 700 }}>
                            {initials(client.assignedName)}
                          </Avatar>
                          <Typography sx={{ fontSize: 13 }}>{client.assignedName}</Typography>
                        </Stack>
                      ) : (
                        <Typography color="text.secondary">Unassigned</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{formatDateIst(client.convertedAt)}</Typography>
                      <Typography variant="caption" color="text.secondary">{formatTimeIst(client.convertedAt)}</Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={client.status === 'ACTIVE' ? 'Active' : client.status}
                        size="small"
                        sx={client.status === 'ACTIVE'
                          ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 700 }
                          : { bgcolor: '#f3f4f6', color: '#6b7280', fontWeight: 700 }}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        aria-label={`Actions for ${client.name}`}
                        onClick={(event) => { setMenuClient(client); setMenuAnchor(event.currentTarget); }}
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

      {clients.data && total > 0 && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            Showing {page * pageSize + 1}–{Math.min(total, (page + 1) * pageSize)} of {total} clients
          </Typography>
          <TextField
            select
            size="small"
            label="Page size"
            value={String(pageSize)}
            onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }}
            sx={{ minWidth: 110 }}
          >
            {PAGE_SIZES.map((size) => (
              <MenuItem key={size} value={String(size)}>{size}</MenuItem>
            ))}
          </TextField>
          <Button aria-label="First page" disabled={page === 0} onClick={() => setPage(0)}>«</Button>
          <Button aria-label="Previous page" disabled={page === 0} onClick={() => setPage((v) => Math.max(0, v - 1))}>‹</Button>
          {Array.from({ length: totalPages }, (_, i) => i)
            .filter((i) => totalPages <= 7 || i === 0 || i === totalPages - 1 || Math.abs(i - page) <= 1)
            .map((i) => (
              <Button key={i} aria-label={`Page ${i + 1}`} variant={i === page ? 'contained' : 'text'} size="small" onClick={() => setPage(i)}>
                {i + 1}
              </Button>
            ))}
          <Button aria-label="Next page" disabled={page >= totalPages - 1} onClick={() => setPage((v) => v + 1)}>›</Button>
          <Button aria-label="Last page" disabled={page >= totalPages - 1} onClick={() => setPage(totalPages - 1)}>»</Button>
        </Stack>
      )}

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor && menuClient)} onClose={() => setMenuAnchor(null)}>
        {menuClient && (
          <>
            <MenuItem onClick={() => { setMenuAnchor(null); navigate(`/clients/${menuClient.id}`); }}>View client</MenuItem>
            {menuClient.leadId && (
              <MenuItem onClick={() => { setMenuAnchor(null); navigate(`/leads/${menuClient.leadId}`); }}>Open original lead</MenuItem>
            )}
          </>
        )}
      </Menu>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add client</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField label="Name" fullWidth required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <TextField label="Email" type="email" fullWidth value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <TextField label="Phone" fullWidth value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <TextField label="Company" fullWidth value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            <TextField label="Service" fullWidth value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })} />
            <TextField
              select
              label="Assigned to"
              fullWidth
              value={form.assignedUserId}
              onChange={(e) => setForm({ ...form, assignedUserId: e.target.value })}
            >
              <MenuItem value="">Unassigned</MenuItem>
              {(members.data ?? []).map((member) => (
                <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!form.name.trim() || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            Add client
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
