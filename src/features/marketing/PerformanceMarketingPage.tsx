import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
import { performanceApi } from '../../lib/api/marketing';
import type { MarketingChannel, MarketingEntryResponse, UpsertMarketingEntry } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { formatDateIst } from '../../lib/formatDate';
import { costPerLead, formatMoney } from '../../lib/money';
import { canViewMarketing } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

const CHANNELS: Array<{ value: MarketingChannel; label: string }> = [
  { value: 'META', label: 'Meta' },
  { value: 'LINKEDIN', label: 'LinkedIn' },
  { value: 'GOOGLE_ADS', label: 'Google Ads' },
];

const NUM_FMT = new Intl.NumberFormat('en-IN');

const GREEN_HEADER_SX = { bgcolor: '#22c55e', color: '#000', fontWeight: 700 } as const;

interface EntryForm {
  entryDate: string;
  campaignName: string;
  dailyBudget: string;
  dailySpend: string;
  impressions: string;
  clicks: string;
  leads: string;
  remark: string;
}

const EMPTY_FORM: EntryForm = {
  entryDate: new Date().toISOString().slice(0, 10),
  campaignName: '',
  dailyBudget: '',
  dailySpend: '',
  impressions: '',
  clicks: '',
  leads: '',
  remark: '',
};

export function PerformanceMarketingPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayView = canViewMarketing(role);
  const queryClient = useQueryClient();

  const [channel, setChannel] = useState<MarketingChannel>('META');
  const [campaign, setCampaign] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MarketingEntryResponse | null>(null);
  const [form, setForm] = useState<EntryForm>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<MarketingEntryResponse | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const params = {
    channel,
    campaign: campaign || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    page: 0,
    size: 100,
  };

  const entries = useQuery({
    queryKey: queryKeys.marketingEntries(tenantId, params),
    queryFn: () => performanceApi.list(params),
    enabled: Boolean(tenantId) && mayView,
  });

  const campaigns = useQuery({
    queryKey: queryKeys.marketingCampaigns(tenantId, channel),
    queryFn: () => performanceApi.campaigns(channel),
    enabled: Boolean(tenantId) && mayView,
  });

  const rows = useMemo(() => entries.data?.items ?? [], [entries.data]);

  const summary = useMemo(() => {
    const totalSpend = rows.reduce((sum, row) => sum + Number(row.dailySpend), 0);
    const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
    const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
    const leads = rows.reduce((sum, row) => sum + row.leads, 0);
    return { totalSpend, impressions, clicks, leads };
  }, [rows]);

  const summaryCards = [
    { label: 'Total spend', value: formatMoney(summary.totalSpend) },
    { label: 'Impressions', value: NUM_FMT.format(summary.impressions) },
    { label: 'Clicks', value: NUM_FMT.format(summary.clicks) },
    { label: 'Leads', value: NUM_FMT.format(summary.leads) },
    {
      label: 'Average cost per lead',
      value: summary.leads > 0 ? formatMoney(summary.totalSpend / summary.leads) : '-',
    },
  ];

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['performance-marketing', tenantId] });
  };

  const toPayload = (): UpsertMarketingEntry => ({
    entryDate: form.entryDate,
    campaignName: form.campaignName.trim(),
    dailyBudget: Number(form.dailyBudget || 0),
    dailySpend: Number(form.dailySpend || 0),
    impressions: Number(form.impressions || 0),
    clicks: Number(form.clicks || 0),
    leads: Number(form.leads || 0),
    remark: form.remark.trim() || null,
  });

  const saveMutation = useMutation({
    mutationFn: () => (editing
      ? performanceApi.update(editing.id, toPayload())
      : performanceApi.create(channel, toPayload())),
    onSuccess: async () => {
      setFormOpen(false);
      setEditing(null);
      setSnackbar(editing ? 'Entry updated.' : 'Entry added.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save entry.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => performanceApi.remove(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSnackbar('Entry deleted.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete entry.'),
  });

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (row: MarketingEntryResponse) => {
    setEditing(row);
    setForm({
      entryDate: row.entryDate,
      campaignName: row.campaignName,
      dailyBudget: String(row.dailyBudget),
      dailySpend: String(row.dailySpend),
      impressions: String(row.impressions),
      clicks: String(row.clicks),
      leads: String(row.leads),
      remark: row.remark ?? '',
    });
    setFormOpen(true);
  };

  const runExport = () => {
    exportToExcel(
      `performance-${channel.toLowerCase()}`,
      rows,
      [
        { header: 'Date Range', value: (row) => formatDateIst(row.entryDate) },
        { header: 'Campaign name', value: (row) => row.campaignName },
        { header: 'Daily Budget', value: (row) => formatMoney(Number(row.dailyBudget)) },
        { header: 'Daily Spend', value: (row) => formatMoney(Number(row.dailySpend)) },
        { header: 'Impression', value: (row) => row.impressions },
        { header: 'Clicks', value: (row) => row.clicks },
        { header: 'Leads', value: (row) => row.leads },
        { header: 'Cost per lead', value: (row) => costPerLead(Number(row.dailySpend), row.leads) },
        { header: 'Remark', value: (row) => row.remark ?? '' },
      ],
      channel,
    );
    setSnackbar('Export downloaded.');
  };

  if (!mayView) {
    return <Alert severity="info">Performance Marketing is available to managers and above.</Alert>;
  }
  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">Performance Marketing</Typography>
          <Typography color="text.secondary">Daily performance report by channel</Typography>
        </div>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={runExport} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
            Export to Excel
          </Button>
          <Button variant="contained" onClick={openAdd}>+ Add entry</Button>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {CHANNELS.map((c) => (
          <Button
            key={c.value}
            variant={channel === c.value ? 'contained' : 'outlined'}
            size="small"
            aria-pressed={channel === c.value}
            onClick={() => { setChannel(c.value); setCampaign(''); }}
            sx={{ borderRadius: 2, height: 36, px: 2, textTransform: 'none', fontWeight: channel === c.value ? 700 : 500 }}
          >
            {c.label}
          </Button>
        ))}
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ flexWrap: 'wrap' }}>
        {summaryCards.map((card) => (
          <Paper key={card.label} variant="outlined" sx={{ p: 2, flex: '1 1 170px', borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{card.label}</Typography>
            <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>{card.value}</Typography>
          </Paper>
        ))}
      </Stack>

      <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          type="date"
          label="From"
          value={dateFrom}
          onChange={(event) => setDateFrom(event.target.value)}
          InputLabelProps={{ shrink: true }}
          sx={{ '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        />
        <TextField
          size="small"
          type="date"
          label="To"
          value={dateTo}
          onChange={(event) => setDateTo(event.target.value)}
          InputLabelProps={{ shrink: true }}
          sx={{ '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        />
        <TextField
          select
          size="small"
          label="Campaign"
          value={campaign}
          onChange={(event) => setCampaign(event.target.value)}
          sx={{ minWidth: 220, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        >
          <MenuItem value="">All campaigns</MenuItem>
          {(campaigns.data ?? []).map((name) => (
            <MenuItem key={name} value={name}>{name}</MenuItem>
          ))}
        </TextField>
        {(dateFrom || dateTo || campaign) && (
          <Button
            color="primary"
            onClick={() => { setDateFrom(''); setDateTo(''); setCampaign(''); }}
            sx={{ textTransform: 'none' }}
          >
            Clear filters
          </Button>
        )}
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 640 }}>
          {entries.isLoading && <LoadingView label="Loading report…" />}
          {entries.isError && <ErrorView message="Unable to load performance entries." onRetry={() => entries.refetch()} />}
          {entries.data && rows.length === 0 && !entries.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState
                title="No entries yet"
                description="Add daily spend entries for this channel to see the report."
                action={<Button variant="contained" onClick={openAdd}>+ Add entry</Button>}
              />
            </Box>
          )}
          {rows.length > 0 && (
            <Table aria-label="Performance marketing entries" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={GREEN_HEADER_SX}>Date Range</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Campaign name</TableCell>
                  <TableCell align="right" sx={GREEN_HEADER_SX}>Daily Budget</TableCell>
                  <TableCell align="right" sx={GREEN_HEADER_SX}>Daily Spend</TableCell>
                  <TableCell align="right" sx={GREEN_HEADER_SX}>Impression</TableCell>
                  <TableCell align="right" sx={GREEN_HEADER_SX}>Clicks</TableCell>
                  <TableCell align="right" sx={GREEN_HEADER_SX}>Leads</TableCell>
                  <TableCell align="right" sx={GREEN_HEADER_SX}>Cost per lead</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Remark</TableCell>
                  <TableCell align="right" sx={GREEN_HEADER_SX}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateIst(row.entryDate)}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{row.campaignName}</TableCell>
                    <TableCell align="right">{formatMoney(Number(row.dailyBudget))}</TableCell>
                    <TableCell align="right">{formatMoney(Number(row.dailySpend))}</TableCell>
                    <TableCell align="right">{NUM_FMT.format(row.impressions)}</TableCell>
                    <TableCell align="right">{NUM_FMT.format(row.clicks)}</TableCell>
                    <TableCell align="right">{NUM_FMT.format(row.leads)}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>{costPerLead(Number(row.dailySpend), row.leads)}</TableCell>
                    <TableCell>{row.remark ?? '—'}</TableCell>
                    <TableCell align="right">
                      <Tooltip title="Edit entry">
                        <IconButton aria-label={`Edit entry for ${row.campaignName}`} size="small" onClick={() => openEdit(row)} sx={{ color: 'text.secondary' }}>
                          ✎
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete entry">
                        <IconButton aria-label={`Delete entry for ${row.campaignName}`} size="small" onClick={() => setDeleteTarget(row)} sx={{ color: 'error.main' }}>
                          🗑
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Paper>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit entry' : 'Add entry'} — {CHANNELS.find((c) => c.value === channel)?.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField
              label="Date Range"
              type="date"
              fullWidth
              required
              InputLabelProps={{ shrink: true }}
              value={form.entryDate}
              onChange={(e) => setForm({ ...form, entryDate: e.target.value })}
            />
            <TextField label="Campaign name" fullWidth required value={form.campaignName} onChange={(e) => setForm({ ...form, campaignName: e.target.value })} />
            <Stack direction="row" spacing={1.5}>
              <TextField label="Daily Budget (₹)" type="number" fullWidth inputProps={{ min: 0, step: 'any' }} value={form.dailyBudget} onChange={(e) => setForm({ ...form, dailyBudget: e.target.value })} />
              <TextField label="Daily Spend (₹)" type="number" fullWidth inputProps={{ min: 0, step: 'any' }} value={form.dailySpend} onChange={(e) => setForm({ ...form, dailySpend: e.target.value })} />
            </Stack>
            <Stack direction="row" spacing={1.5}>
              <TextField label="Impression" type="number" fullWidth inputProps={{ min: 0 }} value={form.impressions} onChange={(e) => setForm({ ...form, impressions: e.target.value })} />
              <TextField label="Clicks" type="number" fullWidth inputProps={{ min: 0 }} value={form.clicks} onChange={(e) => setForm({ ...form, clicks: e.target.value })} />
              <TextField label="Leads" type="number" fullWidth inputProps={{ min: 0 }} value={form.leads} onChange={(e) => setForm({ ...form, leads: e.target.value })} />
            </Stack>
            <TextField label="Remark" fullWidth value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!form.entryDate || !form.campaignName.trim() || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {editing ? 'Save changes' : 'Add entry'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete entry?</DialogTitle>
        <DialogContent>
          <Typography>
            Delete the {deleteTarget ? formatDateIst(deleteTarget.entryDate) : ''} entry for {deleteTarget?.campaignName}?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
          >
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
