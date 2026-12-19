import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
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
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { caPartnersApi } from '../../lib/api/caPartners';
import type { CaCommissionResponse, UpsertCaCommission } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { formatDateIst, formatTimeIst } from '../../lib/formatDate';
import { formatMoney } from '../../lib/money';
import { canCreateLeads } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';
import { useAuth } from '../../app/authContext';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

function statusLabel(status: string): string {
  return status === 'ACTIVE' ? 'Active' : status === 'PROSPECT' ? 'Prospect' : 'Inactive';
}

export function CaPartnerDetailPage() {
  const { partnerId = '' } = useParams<{ partnerId: string }>();
  const navigate = useNavigate();
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayEdit = canCreateLeads(role);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'notes' | 'activity'>('notes');
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const [commissionOpen, setCommissionOpen] = useState(false);
  const [editingCommission, setEditingCommission] = useState<CaCommissionResponse | null>(null);
  const [commissionForm, setCommissionForm] = useState({
    leadId: '', clientName: '', entryDate: new Date().toISOString().slice(0, 10),
    amount: '', status: 'PENDING', remark: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<CaCommissionResponse | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const partner = useQuery({
    queryKey: queryKeys.caPartnerDetail(partnerId),
    queryFn: () => caPartnersApi.get(partnerId),
    enabled: Boolean(partnerId),
  });

  const referredLeads = useQuery({
    queryKey: [...queryKeys.caPartnerDetail(partnerId), 'leads'],
    queryFn: () => caPartnersApi.referredLeads(partnerId),
    enabled: Boolean(partnerId),
  });

  const commissions = useQuery({
    queryKey: [...queryKeys.caPartnerDetail(partnerId), 'commissions'],
    queryFn: () => caPartnersApi.commissions(partnerId),
    enabled: Boolean(partnerId),
  });

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.caPartnerDetail(partnerId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.caPartners(tenantId) });
  };

  const saveNotes = useMutation({
    mutationFn: () => {
      if (!partner.data) throw new Error('Partner not loaded.');
      return caPartnersApi.update(partnerId, {
        name: partner.data.name,
        firmName: partner.data.firmName,
        email: partner.data.email,
        phone: partner.data.phone,
        city: partner.data.city,
        specialization: partner.data.specialization,
        icaiNumber: partner.data.icaiNumber,
        status: partner.data.status,
        notes: (notesDraft ?? '').trim() || null,
      });
    },
    onSuccess: async () => {
      setNotesDraft(null);
      setSnackbar('Notes saved.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save notes.'),
  });

  const commissionPayload = (): UpsertCaCommission => ({
    leadId: commissionForm.leadId || null,
    clientName: commissionForm.clientName.trim(),
    entryDate: commissionForm.entryDate,
    amount: Number(commissionForm.amount || 0),
    status: commissionForm.status,
    remark: commissionForm.remark.trim() || null,
  });

  const saveCommission = useMutation({
    mutationFn: () => (editingCommission
      ? caPartnersApi.updateCommission(editingCommission.id, commissionPayload())
      : caPartnersApi.createCommission(partnerId, commissionPayload())),
    onSuccess: async () => {
      setCommissionOpen(false);
      setEditingCommission(null);
      setSnackbar(editingCommission ? 'Commission updated.' : 'Commission added.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save commission.'),
  });

  const deleteCommission = useMutation({
    mutationFn: (id: string) => caPartnersApi.deleteCommission(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSnackbar('Commission deleted.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete commission.'),
  });

  const openAddCommission = () => {
    setEditingCommission(null);
    setCommissionForm({
      leadId: '', clientName: '', entryDate: new Date().toISOString().slice(0, 10),
      amount: '', status: 'PENDING', remark: '',
    });
    setCommissionOpen(true);
  };

  const openEditCommission = (row: CaCommissionResponse) => {
    setEditingCommission(row);
    setCommissionForm({
      leadId: row.leadId ?? '', clientName: row.clientName, entryDate: row.entryDate,
      amount: String(row.amount), status: row.status, remark: row.remark ?? '',
    });
    setCommissionOpen(true);
  };

  const activityEvents = useMemo(() => {
    const events: Array<{ at: string; text: string }> = [];
    (referredLeads.data ?? []).forEach((lead) => {
      events.push({ at: lead.createdAt, text: `Lead referred: ${lead.name}${lead.company ? ` (${lead.company})` : ''}` });
    });
    (commissions.data ?? []).forEach((commission) => {
      events.push({
        at: `${commission.entryDate}T00:00:00Z`,
        text: `Commission ${commission.status === 'PAID' ? 'paid' : 'recorded'}: ${formatMoney(Number(commission.amount))} for ${commission.clientName}`,
      });
    });
    return events.sort((a, b) => b.at.localeCompare(a.at));
  }, [referredLeads.data, commissions.data]);

  if (partner.isLoading) {
    return <LoadingView label="Loading partner…" />;
  }
  if (partner.isError || !partner.data) {
    return <ErrorView message="Unable to load partner." onRetry={() => partner.refetch()} />;
  }

  const data = partner.data;
  const stats = [
    { label: 'Leads referred', value: String(data.leadsReferred) },
    { label: 'Clients converted', value: String(data.clientsConverted) },
    { label: 'Commission earned', value: formatMoney(Number(data.commissionEarned)) },
    { label: 'Commission paid', value: formatMoney(Number(data.commissionPaid)) },
  ];

  const exportCommissions = () => {
    exportToExcel('partner-commissions', commissions.data ?? [], [
      { header: 'Date', value: (r) => formatDateIst(r.entryDate) },
      { header: 'Lead/Client', value: (r) => r.clientName },
      { header: 'Amount', value: (r) => Number(r.amount) },
      { header: 'Status', value: (r) => (r.status === 'PAID' ? 'Paid' : 'Pending') },
      { header: 'Remark', value: (r) => r.remark ?? '' },
    ], 'Commissions');
    setSnackbar('Export downloaded.');
  };

  return (
    <Stack spacing={2.5}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        <Box
          component="button"
          onClick={() => navigate('/ca-partners')}
          sx={{
            border: 0, background: 'none', padding: 0, cursor: 'pointer', font: 'inherit',
            color: 'text.secondary', '&:hover': { color: 'primary.main', textDecoration: 'underline' },
          }}
        >
          ← CA Partners
        </Box>
        {'  >  '}
        <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{data.name}</Box>
      </Typography>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Stack direction="row" spacing={2} alignItems="flex-start">
          <Avatar sx={{ width: 52, height: 52, bgcolor: '#eaf4ff', color: '#2563eb', fontWeight: 700, fontSize: 18, flexShrink: 0 }}>
            {initials(data.name)}
          </Avatar>
          <Box>
            <Typography variant="h5" component="h1">{data.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {[data.firmName, data.city, data.specialization].filter(Boolean).join(' · ') || 'CA referral partner'}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 1 }}>
              <Chip
                label={statusLabel(data.status)}
                size="small"
                sx={data.status === 'ACTIVE'
                  ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 700 }
                  : data.status === 'PROSPECT'
                    ? { bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700 }
                    : { bgcolor: '#f3f4f6', color: '#6b7280', fontWeight: 700 }}
              />
              {data.icaiNumber && (
                <Chip label={`ICAI ${data.icaiNumber}`} size="small" sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }} />
              )}
            </Stack>
          </Box>
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap', rowGap: 1.5 }}>
          {data.phone && <Typography sx={{ fontSize: 13.5 }}>☎ {data.phone}</Typography>}
          {data.email && <Typography sx={{ fontSize: 13.5 }}>✉ {data.email}</Typography>}
          {data.city && <Typography sx={{ fontSize: 13.5 }}>◉ {data.city}</Typography>}
          {data.specialization && <Typography sx={{ fontSize: 13.5 }}>{data.specialization}</Typography>}
        </Stack>
        <Grid container spacing={2} sx={{ mt: 2 }}>
          {stats.map((stat) => (
            <Grid key={stat.label} size={{ xs: 6, md: 3 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#f9fafb' }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{stat.label}</Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>{stat.value}</Typography>
              </Paper>
            </Grid>
          ))}
        </Grid>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700 }}>Referred leads</Typography>
          <Typography variant="body2" color="text.secondary">{data.leadsReferred} total</Typography>
        </Stack>
        {referredLeads.isLoading && <LoadingView label="Loading referred leads…" />}
        {referredLeads.isError && <ErrorView message="Unable to load referred leads." onRetry={() => referredLeads.refetch()} />}
        {referredLeads.data && referredLeads.data.length === 0 && (
          <EmptyState title="No leads referred yet" description="Leads linked to this partner will appear here." />
        )}
        {referredLeads.data && referredLeads.data.length > 0 && (
          <TableContainer>
            <Table aria-label="Referred leads">
              <TableHead>
                <TableRow>
                  <TableCell>Lead</TableCell>
                  <TableCell>Contact</TableCell>
                  <TableCell>Company</TableCell>
                  <TableCell>Stage</TableCell>
                  <TableCell>Owner</TableCell>
                  <TableCell>Added</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {referredLeads.data.map((lead) => (
                  <TableRow key={lead.id} hover>
                    <TableCell>
                      <Button
                        variant="text"
                        onClick={() => navigate(`/leads/${lead.id}`)}
                        sx={{ textTransform: 'none', justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb', fontSize: 13.5 }}
                      >
                        {lead.name}
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Stack spacing={0.25}>
                        {lead.email && <Typography sx={{ fontSize: 13 }}>✉ {lead.email}</Typography>}
                        {lead.phone && <Typography sx={{ fontSize: 13 }}>☎ {lead.phone}</Typography>}
                      </Stack>
                    </TableCell>
                    <TableCell>{lead.company ?? '—'}</TableCell>
                    <TableCell>
                      <Chip
                        label={lead.stageName ?? '—'}
                        size="small"
                        sx={lead.stageType === 'CONVERTED'
                          ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 600 }
                          : { bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }}
                      />
                    </TableCell>
                    <TableCell>{lead.ownerName ?? 'Unassigned'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {formatDateIst(lead.createdAt)}
                      <Typography variant="caption" color="text.secondary" display="block">{formatTimeIst(lead.createdAt)}</Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2, flexWrap: 'wrap', rowGap: 1 }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700 }}>Commissions</Typography>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" onClick={exportCommissions} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
              Export to Excel
            </Button>
            {mayEdit && (
              <Button variant="contained" size="small" onClick={openAddCommission}>+ Add commission</Button>
            )}
          </Stack>
        </Stack>
        {commissions.isLoading && <LoadingView label="Loading commissions…" />}
        {commissions.isError && <ErrorView message="Unable to load commissions." onRetry={() => commissions.refetch()} />}
        {commissions.data && commissions.data.length === 0 && (
          <EmptyState title="No commissions yet" description="Manual commission entries for this partner will appear here." />
        )}
        {commissions.data && commissions.data.length > 0 && (
          <TableContainer>
            <Table aria-label="Partner commissions">
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Lead/Client</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Remark</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {commissions.data.map((row) => (
                  <TableRow key={row.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateIst(row.entryDate)}</TableCell>
                    <TableCell>
                      {row.leadId ? (
                        <Button
                          variant="text"
                          onClick={() => navigate(`/leads/${row.leadId}`)}
                          sx={{ textTransform: 'none', justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 600, color: '#2563eb', fontSize: 13.5 }}
                        >
                          {row.clientName}
                        </Button>
                      ) : (
                        <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{row.clientName}</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>{formatMoney(Number(row.amount))}</TableCell>
                    <TableCell>
                      <Chip
                        label={row.status === 'PAID' ? 'Paid' : 'Pending'}
                        size="small"
                        sx={row.status === 'PAID'
                          ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 700 }
                          : { bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700 }}
                      />
                    </TableCell>
                    <TableCell>{row.remark ?? '—'}</TableCell>
                    <TableCell align="right">
                      {mayEdit && (
                        <>
                          <Tooltip title="Edit commission">
                            <IconButton aria-label={`Edit commission for ${row.clientName}`} size="small" onClick={() => openEditCommission(row)} sx={{ color: 'text.secondary' }}>✎</IconButton>
                          </Tooltip>
                          <Tooltip title="Delete commission">
                            <IconButton aria-label={`Delete commission for ${row.clientName}`} size="small" onClick={() => setDeleteTarget(row)} sx={{ color: 'error.main' }}>🗑</IconButton>
                          </Tooltip>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1.5 }}>
          Pending: {formatMoney(Number(data.commissionPending))} · Paid: {formatMoney(Number(data.commissionPaid))}
        </Typography>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Tabs value={tab} onChange={(_, value: 'notes' | 'activity') => setTab(value)} aria-label="Partner notes and activity">
          <Tab value="notes" label="Notes" />
          <Tab value="activity" label="Activity" />
        </Tabs>
        <Divider />
        {tab === 'notes' && (
          <Box sx={{ pt: 2 }}>
            {mayEdit ? (
              <Stack spacing={1.5}>
                <TextField
                  label="Partner notes"
                  fullWidth
                  multiline
                  minRows={4}
                  placeholder="Add notes about this partner…"
                  value={notesDraft ?? data.notes ?? ''}
                  onChange={(event) => setNotesDraft(event.target.value)}
                />
                <Box>
                  <Button
                    variant="contained"
                    size="small"
                    disabled={saveNotes.isPending || (notesDraft !== null && notesDraft === (data.notes ?? ''))}
                    onClick={() => saveNotes.mutate()}
                  >
                    Save notes
                  </Button>
                </Box>
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">{data.notes || 'No notes yet.'}</Typography>
            )}
          </Box>
        )}
        {tab === 'activity' && (
          <Box sx={{ pt: 1 }}>
            {activityEvents.length === 0 ? (
              <EmptyState title="No activity yet" description="Referred leads and commission entries will appear here." />
            ) : (
              <List aria-label="Partner activity" disablePadding>
                {activityEvents.map((event, index) => (
                  <ListItem key={`${event.at}-${index}`} divider alignItems="flex-start" sx={{ px: 0.5, py: 1.25 }}>
                    <Avatar sx={{ width: 30, height: 30, bgcolor: '#eaf4ff', color: '#2563eb', fontSize: 13, flexShrink: 0, mr: 1.5, mt: 0.25 }}>•</Avatar>
                    <ListItemText
                      primary={event.text}
                      primaryTypographyProps={{ fontSize: 13.5 }}
                      secondary={formatDateIst(event.at)}
                      secondaryTypographyProps={{ fontSize: 12 }}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Box>
        )}
      </Paper>

      <Dialog open={commissionOpen} onClose={() => setCommissionOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingCommission ? 'Edit commission' : 'Add commission'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField
              select
              label="Linked lead (optional)"
              fullWidth
              value={commissionForm.leadId}
              onChange={(event) => {
                const leadId = event.target.value;
                const lead = (referredLeads.data ?? []).find((l) => l.id === leadId);
                setCommissionForm({
                  ...commissionForm,
                  leadId,
                  clientName: lead ? lead.name : commissionForm.clientName,
                });
              }}
            >
              <MenuItem value="">No lead</MenuItem>
              {(referredLeads.data ?? []).map((lead) => (
                <MenuItem key={lead.id} value={lead.id}>{lead.name}</MenuItem>
              ))}
            </TextField>
            <TextField label="Lead/Client name" fullWidth required value={commissionForm.clientName} onChange={(e) => setCommissionForm({ ...commissionForm, clientName: e.target.value })} />
            <Stack direction="row" spacing={1.5}>
              <TextField label="Date" type="date" fullWidth required InputLabelProps={{ shrink: true }} value={commissionForm.entryDate} onChange={(e) => setCommissionForm({ ...commissionForm, entryDate: e.target.value })} />
              <TextField label="Amount (₹)" type="number" fullWidth required inputProps={{ min: 0, step: 'any' }} value={commissionForm.amount} onChange={(e) => setCommissionForm({ ...commissionForm, amount: e.target.value })} />
            </Stack>
            <TextField select label="Status" fullWidth value={commissionForm.status} onChange={(e) => setCommissionForm({ ...commissionForm, status: e.target.value })}>
              <MenuItem value="PENDING">Pending</MenuItem>
              <MenuItem value="PAID">Paid</MenuItem>
            </TextField>
            <TextField label="Remark" fullWidth value={commissionForm.remark} onChange={(e) => setCommissionForm({ ...commissionForm, remark: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCommissionOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!commissionForm.clientName.trim() || !commissionForm.entryDate || !commissionForm.amount || saveCommission.isPending}
            onClick={() => saveCommission.mutate()}
          >
            {editingCommission ? 'Save changes' : 'Add commission'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete commission?</DialogTitle>
        <DialogContent>
          <Typography>Delete the commission entry for {deleteTarget?.clientName}?</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={deleteCommission.isPending} onClick={() => deleteTarget && deleteCommission.mutate(deleteTarget.id)}>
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
