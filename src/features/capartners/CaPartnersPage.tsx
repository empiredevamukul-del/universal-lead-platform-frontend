import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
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
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { caPartnersApi } from '../../lib/api/caPartners';
import type { CaPartnerResponse, UpsertCaPartner } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { formatMoney } from '../../lib/money';
import { canCreateLeads } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

const PAGE_SIZES = [10, 20, 50];
const STATUSES = ['ACTIVE', 'PROSPECT', 'INACTIVE'] as const;

function statusLabel(status: string): string {
  return status === 'ACTIVE' ? 'Active' : status === 'PROSPECT' ? 'Prospect' : 'Inactive';
}

function statusSx(status: string) {
  if (status === 'ACTIVE') return { bgcolor: '#dcfce7', color: '#16a34a' };
  if (status === 'PROSPECT') return { bgcolor: '#fef3c7', color: '#92400e' };
  return { bgcolor: '#f3f4f6', color: '#6b7280' };
}

interface PartnerForm {
  name: string; firmName: string; email: string; phone: string; city: string;
  specialization: string; icaiNumber: string; status: string; notes: string;
}

const EMPTY_FORM: PartnerForm = {
  name: '', firmName: '', email: '', phone: '', city: '', specialization: '', icaiNumber: '',
  status: 'ACTIVE', notes: '',
};

export function CaPartnersPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayCreate = canCreateLeads(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [status, setStatus] = useState<string>('ALL');
  const [tab, setTab] = useState<'all' | 'ACTIVE' | 'PROSPECT' | 'INACTIVE'>('all');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CaPartnerResponse | null>(null);
  const [form, setForm] = useState<PartnerForm>(EMPTY_FORM);
  const [importOpen, setImportOpen] = useState(false);
  const [menuPartner, setMenuPartner] = useState<CaPartnerResponse | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveStatus = tab === 'all' ? (status === 'ALL' ? undefined : status) : tab;
  const params = {
    page,
    size: pageSize,
    search: search || undefined,
    city: city || undefined,
    status: effectiveStatus,
  };

  const partners = useQuery({
    queryKey: queryKeys.caPartnerList(tenantId, params),
    queryFn: () => caPartnersApi.list(params),
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
  });

  const counts = useQuery({
    queryKey: [...queryKeys.caPartners(tenantId), 'counts'],
    queryFn: caPartnersApi.counts,
    enabled: Boolean(tenantId),
  });

  const cities = useQuery({
    queryKey: [...queryKeys.caPartners(tenantId), 'cities'],
    queryFn: caPartnersApi.cities,
    enabled: Boolean(tenantId),
  });

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.caPartners(tenantId) });
  };

  const toPayload = (): UpsertCaPartner => ({
    name: form.name.trim(),
    firmName: form.firmName.trim() || null,
    email: form.email.trim() || null,
    phone: form.phone.trim() || null,
    city: form.city.trim() || null,
    specialization: form.specialization.trim() || null,
    icaiNumber: form.icaiNumber.trim() || null,
    status: form.status,
    notes: form.notes.trim() || null,
  });

  const saveMutation = useMutation({
    mutationFn: () => (editing ? caPartnersApi.update(editing.id, toPayload()) : caPartnersApi.create(toPayload())),
    onSuccess: async () => {
      setFormOpen(false);
      setEditing(null);
      setSnackbar(editing ? 'Partner updated.' : 'Partner added.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save partner.'),
  });

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setFormOpen(true); };
  const openEdit = (partner: CaPartnerResponse) => {
    setEditing(partner);
    setForm({
      name: partner.name, firmName: partner.firmName ?? '', email: partner.email ?? '', phone: partner.phone ?? '',
      city: partner.city ?? '', specialization: partner.specialization ?? '', icaiNumber: partner.icaiNumber ?? '',
      status: partner.status, notes: partner.notes ?? '',
    });
    setFormOpen(true);
  };

  const runExport = async () => {
    try {
      const result = await caPartnersApi.list({ ...params, page: 0, size: 100 });
      exportToExcel('ca-partners', result.items, [
        { header: 'Partner', value: (r) => r.name },
        { header: 'Firm name', value: (r) => r.firmName ?? '' },
        { header: 'Email', value: (r) => r.email ?? '' },
        { header: 'Phone', value: (r) => r.phone ?? '' },
        { header: 'City', value: (r) => r.city ?? '' },
        { header: 'Specialization', value: (r) => r.specialization ?? '' },
        { header: 'ICAI membership number', value: (r) => r.icaiNumber ?? '' },
        { header: 'Leads referred', value: (r) => r.leadsReferred },
        { header: 'Clients converted', value: (r) => r.clientsConverted },
        { header: 'Commission pending', value: (r) => formatMoney(Number(r.commissionPending)) },
        { header: 'Status', value: (r) => statusLabel(r.status) },
      ], 'CA Partners');
      setSnackbar('Export downloaded.');
    } catch (error) {
      showError(error, 'Unable to export partners.');
    }
  };

  const handleCsvFile = async (file: File) => {
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
      if (lines.length === 0) {
        setSnackbar('The file is empty.');
        return;
      }
      const splitLine = (line: string) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const first = splitLine(lines[0]).map((c) => c.toLowerCase());
      const hasHeader = first.some((c) => ['name', 'firm', 'firmname', 'firm name', 'email', 'phone', 'city'].includes(c));
      const idx = (names: string[], fallback: number) => {
        if (!hasHeader) return fallback;
        const found = names.map((n) => first.indexOf(n)).find((i) => i >= 0);
        return found === undefined ? fallback : found;
      };
      const nameIdx = idx(['name', 'partner'], 0);
      const firmIdx = idx(['firm', 'firmname', 'firm name'], 1);
      const emailIdx = idx(['email'], 2);
      const phoneIdx = idx(['phone'], 3);
      const cityIdx = idx(['city'], 4);
      const specIdx = idx(['specialization', 'specialisation'], 5);
      const icaiIdx = idx(['icai', 'icai number', 'icai membership number'], 6);
      const statusIdx = idx(['status'], 7);
      const notesIdx = idx(['notes'], 8);
      let created = 0;
      let failed = 0;
      for (const line of lines.slice(hasHeader ? 1 : 0)) {
        const cells = splitLine(line);
        const name = cells[nameIdx] ?? '';
        if (!name) continue;
        try {
          await caPartnersApi.create({
            name,
            firmName: cells[firmIdx] || null,
            email: cells[emailIdx] || null,
            phone: cells[phoneIdx] || null,
            city: cells[cityIdx] || null,
            specialization: cells[specIdx] || null,
            icaiNumber: cells[icaiIdx] || null,
            status: (cells[statusIdx] || 'ACTIVE').toUpperCase(),
            notes: cells[notesIdx] || null,
          });
          created++;
        } catch {
          failed++;
        }
      }
      setImportOpen(false);
      setSnackbar(`Imported ${created} partners (${failed} failed).`);
      await invalidate();
    } catch (error) {
      showError(error, 'Unable to import partners.');
    }
  };

  const items = partners.data?.items ?? [];
  const total = partners.data?.totalElements ?? 0;
  const totalPages = partners.data?.totalPages ?? 0;

  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">CA Partners</Typography>
          <Typography color="text.secondary">Manage your CA referral partners</Typography>
        </div>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={() => { void runExport(); }}>Download All</Button>
          {mayCreate && <Button variant="outlined" onClick={() => setImportOpen(true)}>Bulk Import</Button>}
          {mayCreate && <Button variant="contained" onClick={openAdd}>+ Add partner</Button>}
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          placeholder="Search by name, firm, city or specialization..."
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }}
          inputProps={{ 'aria-label': 'Search partners' }}
          sx={{ flex: '1 1 280px', maxWidth: 420, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Box component="span" sx={{ color: 'text.secondary', fontSize: 15, lineHeight: 1 }}>⌕</Box>
              </InputAdornment>
            ),
          }}
        />
        <TextField
          select
          size="small"
          label="City"
          value={city}
          onChange={(event) => { setCity(event.target.value); setPage(0); }}
          sx={{ minWidth: 170, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        >
          <MenuItem value="">All cities</MenuItem>
          {(cities.data ?? []).map((value) => (
            <MenuItem key={value} value={value}>{value}</MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Status"
          value={status}
          onChange={(event) => { setStatus(event.target.value); setTab('all'); setPage(0); }}
          sx={{ minWidth: 160, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        >
          <MenuItem value="ALL">All statuses</MenuItem>
          {STATUSES.map((value) => (
            <MenuItem key={value} value={value}>{statusLabel(value)}</MenuItem>
          ))}
        </TextField>
      </Stack>

      <Tabs
        value={tab}
        onChange={(_, value: 'all' | 'ACTIVE' | 'PROSPECT' | 'INACTIVE') => { setTab(value); setPage(0); }}
        aria-label="CA partner tabs"
      >
        <Tab value="all" label={`All (${counts.data?.all ?? 0})`} />
        <Tab value="ACTIVE" label={`Active (${counts.data?.active ?? 0})`} />
        <Tab value="PROSPECT" label={`Prospect (${counts.data?.prospect ?? 0})`} />
        <Tab value="INACTIVE" label={`Inactive (${counts.data?.inactive ?? 0})`} />
      </Tabs>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 720 }}>
          {partners.isLoading && <LoadingView label="Loading partners…" />}
          {partners.isError && <ErrorView message="Unable to load CA partners." onRetry={() => partners.refetch()} />}
          {partners.data && items.length === 0 && !partners.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState
                title="No CA partners found"
                description="Add your first CA referral partner to get started."
                action={mayCreate ? <Button variant="contained" onClick={openAdd}>+ Add partner</Button> : undefined}
              />
            </Box>
          )}
          {items.length > 0 && (
            <Table aria-label="CA partners" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Partner</TableCell>
                  <TableCell>Contact</TableCell>
                  <TableCell>City</TableCell>
                  <TableCell>Specialization</TableCell>
                  <TableCell align="right">Leads referred</TableCell>
                  <TableCell align="right">Clients converted</TableCell>
                  <TableCell align="right">Commission pending</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((partner) => (
                  <TableRow key={partner.id} hover>
                    <TableCell>
                      <Button
                        variant="text"
                        onClick={() => navigate(`/ca-partners/${partner.id}`)}
                        sx={{ textTransform: 'none', justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb', fontSize: 13.5 }}
                      >
                        {partner.name}
                      </Button>
                      {partner.firmName && (
                        <Typography variant="caption" color="text.secondary" display="block">{partner.firmName}</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Stack spacing={0.25}>
                        {partner.email && <Typography sx={{ fontSize: 13 }}>✉ {partner.email}</Typography>}
                        {partner.phone && <Typography sx={{ fontSize: 13 }}>☎ {partner.phone}</Typography>}
                        {!partner.email && !partner.phone && <Typography color="text.secondary">—</Typography>}
                      </Stack>
                    </TableCell>
                    <TableCell>{partner.city ?? '—'}</TableCell>
                    <TableCell>{partner.specialization ?? '—'}</TableCell>
                    <TableCell align="right">{partner.leadsReferred}</TableCell>
                    <TableCell align="right">{partner.clientsConverted}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>{formatMoney(Number(partner.commissionPending))}</TableCell>
                    <TableCell>
                      <Chip label={statusLabel(partner.status)} size="small" sx={{ ...statusSx(partner.status), fontWeight: 700 }} />
                    </TableCell>
                    <TableCell>
                      <IconButton
                        aria-label={`Actions for ${partner.name}`}
                        onClick={(event) => { setMenuPartner(partner); setMenuAnchor(event.currentTarget); }}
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

      {partners.data && total > 0 && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            Showing {page * pageSize + 1}–{Math.min(total, (page + 1) * pageSize)} of {total} partners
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

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor && menuPartner)} onClose={() => setMenuAnchor(null)}>
        {menuPartner && (
          <>
            <MenuItem onClick={() => { setMenuAnchor(null); navigate(`/ca-partners/${menuPartner.id}`); }}>View partner</MenuItem>
            {mayCreate && (
              <MenuItem onClick={() => { setMenuAnchor(null); openEdit(menuPartner); }}>Edit partner</MenuItem>
            )}
          </>
        )}
      </Menu>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit partner' : 'Add partner'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField label="Name" fullWidth required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <TextField label="Firm name" fullWidth value={form.firmName} onChange={(e) => setForm({ ...form, firmName: e.target.value })} />
            <Stack direction="row" spacing={1.5}>
              <TextField label="Email" type="email" fullWidth value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <TextField label="Phone" fullWidth value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Stack>
            <Stack direction="row" spacing={1.5}>
              <TextField label="City" fullWidth value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              <TextField label="Status" select fullWidth value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map((value) => (
                  <MenuItem key={value} value={value}>{statusLabel(value)}</MenuItem>
                ))}
              </TextField>
            </Stack>
            <TextField label="Specialization" fullWidth placeholder="e.g. Company registration, GST" value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
            <TextField label="ICAI membership number (optional)" fullWidth value={form.icaiNumber} onChange={(e) => setForm({ ...form, icaiNumber: e.target.value })} />
            <TextField label="Notes" fullWidth multiline minRows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!form.name.trim() || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {editing ? 'Save changes' : 'Add partner'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={importOpen} onClose={() => setImportOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Bulk import CA partners</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Upload a CSV with columns <strong>name, firm, email, phone, city, specialization, icai, status, notes</strong>{' '}
              (header row recommended; otherwise columns are read in that order).
            </Typography>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              style={{ display: 'none' }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void handleCsvFile(file);
              }}
            />
            <Box>
              <Button variant="outlined" onClick={() => fileInputRef.current?.click()}>Choose CSV file</Button>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportOpen(false)}>Cancel</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
