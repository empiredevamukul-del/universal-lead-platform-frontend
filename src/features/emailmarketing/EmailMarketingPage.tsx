import { useMemo, useRef, useState } from 'react';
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
import InputAdornment from '@mui/material/InputAdornment';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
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
import { emailContactsApi, type EmailContactListParams } from '../../lib/api/emailMarketing';
import type { EmailContactResponse, EmailContactStatus, UpsertEmailContact } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { formatDateIst, formatFollowup, formatTimeIst } from '../../lib/formatDate';
import { MultiSelectFilter } from '../leads/LeadsPage';
import { canManageMarketing, canViewMarketing } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

type DatePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth';
const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  last7: 'Last 7 days',
  last30: 'Last 30 days',
  thisMonth: 'This month',
};
const PAGE_SIZES = [10, 20, 50];
const STATUS_OPTIONS: Array<{ id: EmailContactStatus; label: string }> = [
  { id: 'SUBSCRIBED', label: 'Subscribed' },
  { id: 'UNSUBSCRIBED', label: 'Unsubscribed' },
  { id: 'BOUNCED', label: 'Bounced' },
];

function istTodayParts(nowMs: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day') };
}

function istMidnightUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day) - (5 * 60 + 30) * 60_000);
}

function dateRangeForPreset(preset: DatePreset | null, nowMs: number) {
  if (!preset) return { label: 'All dates' };
  const { year, month, day } = istTodayParts(nowMs);
  const todayStart = istMidnightUtc(year, month, day);
  const dayMs = 86_400_000;
  switch (preset) {
    case 'today':
      return { dateFrom: todayStart.toISOString(), dateTo: new Date(todayStart.getTime() + dayMs).toISOString(), label: 'Today' };
    case 'yesterday':
      return { dateFrom: new Date(todayStart.getTime() - dayMs).toISOString(), dateTo: todayStart.toISOString(), label: 'Yesterday' };
    case 'last7':
      return { dateFrom: new Date(todayStart.getTime() - 6 * dayMs).toISOString(), dateTo: new Date(todayStart.getTime() + dayMs).toISOString(), label: 'Last 7 days' };
    case 'last30':
      return { dateFrom: new Date(todayStart.getTime() - 29 * dayMs).toISOString(), dateTo: new Date(todayStart.getTime() + dayMs).toISOString(), label: 'Last 30 days' };
    case 'thisMonth': {
      const first = istMidnightUtc(year, month, 1);
      const next = istMidnightUtc(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1);
      return { dateFrom: first.toISOString(), dateTo: next.toISOString(), label: 'This month' };
    }
    default:
      return { label: 'All dates' };
  }
}

function statusPillSx(status: string) {
  if (status === 'SUBSCRIBED') return { bgcolor: '#dcfce7', color: '#16a34a' };
  if (status === 'UNSUBSCRIBED') return { bgcolor: '#f3f4f6', color: '#6b7280' };
  return { bgcolor: '#fee2e2', color: '#b91c1c' };
}

function statusLabel(status: string): string {
  return STATUS_OPTIONS.find((o) => o.id === status)?.label ?? status;
}

interface ContactForm {
  name: string; email: string; listName: string; campaignName: string;
  status: EmailContactStatus; lastSentAt: string; opens: string; clicks: string;
}

const EMPTY_FORM: ContactForm = {
  name: '', email: '', listName: '', campaignName: '', status: 'SUBSCRIBED', lastSentAt: '', opens: '0', clicks: '0',
};

export function EmailMarketingPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayView = canViewMarketing(role);
  const mayManage = canManageMarketing(role);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset | null>(null);
  const [dateAnchor, setDateAnchor] = useState<HTMLElement | null>(null);
  const [tab, setTab] = useState<'all' | EmailContactStatus>('all');
  const [statuses, setStatuses] = useState<string[]>([]);
  const [lists, setLists] = useState<string[]>([]);
  const [campaignsFilter, setCampaignsFilter] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmailContactResponse | null>(null);
  const [form, setForm] = useState<ContactForm>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<EmailContactResponse | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [menuContact, setMenuContact] = useState<EmailContactResponse | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [renderNow] = useState(() => Date.now());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const range = useMemo(() => dateRangeForPreset(datePreset, renderNow), [datePreset, renderNow]);

  const params: EmailContactListParams = {
    page,
    size: pageSize,
    search: search || undefined,
    statuses: statuses.length ? statuses : undefined,
    lists: lists.length ? lists : undefined,
    campaigns: campaignsFilter.length ? campaignsFilter : undefined,
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
  };

  const contacts = useQuery({
    queryKey: queryKeys.emailContactList(tenantId, params),
    queryFn: () => emailContactsApi.list(params),
    enabled: Boolean(tenantId) && mayView,
    placeholderData: (previous) => previous,
  });

  const boardContacts = useQuery({
    queryKey: queryKeys.emailContactList(tenantId, { ...params, page: 0, size: 100 }),
    queryFn: () => emailContactsApi.list({ ...params, page: 0, size: 100 }),
    enabled: Boolean(tenantId) && mayView && viewMode === 'board',
    placeholderData: (previous) => previous,
  });

  const counts = useQuery({
    queryKey: queryKeys.emailCounts(tenantId),
    queryFn: emailContactsApi.counts,
    enabled: Boolean(tenantId) && mayView,
    refetchInterval: 60_000,
  });

  const listsQuery = useQuery({
    queryKey: [...queryKeys.emailContacts(tenantId), 'lists'],
    queryFn: emailContactsApi.lists,
    enabled: Boolean(tenantId) && mayView,
  });

  const campaignsQuery = useQuery({
    queryKey: [...queryKeys.emailContacts(tenantId), 'campaigns'],
    queryFn: emailContactsApi.campaigns,
    enabled: Boolean(tenantId) && mayView,
  });

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.emailContacts(tenantId) });
  };

  const changeTab = (value: 'all' | EmailContactStatus) => {
    setTab(value);
    setStatuses(value === 'all' ? [] : [value]);
    setPage(0);
  };

  const toPayload = (): UpsertEmailContact => ({
    name: form.name.trim(),
    email: form.email.trim(),
    listName: form.listName.trim() || null,
    campaignName: form.campaignName.trim() || null,
    status: form.status,
    lastSentAt: form.lastSentAt ? new Date(form.lastSentAt).toISOString() : null,
    opens: Number(form.opens || 0),
    clicks: Number(form.clicks || 0),
  });

  const saveMutation = useMutation({
    mutationFn: () => (editing
      ? emailContactsApi.update(editing.id, toPayload())
      : emailContactsApi.create(toPayload())),
    onSuccess: async () => {
      setFormOpen(false);
      setEditing(null);
      setSnackbar(editing ? 'Contact updated.' : 'Contact added.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save contact.'),
  });

  const statusMutation = useMutation({
    mutationFn: (input: { id: string; status: string }) => emailContactsApi.changeStatus(input.id, input.status),
    onSuccess: async () => {
      setSnackbar('Status updated.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to change status.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => emailContactsApi.remove(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSnackbar('Contact deleted.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete contact.'),
  });

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setFormOpen(true); };
  const openEdit = (contact: EmailContactResponse) => {
    setEditing(contact);
    setForm({
      name: contact.name,
      email: contact.email,
      listName: contact.listName,
      campaignName: contact.campaignName ?? '',
      status: contact.status,
      lastSentAt: contact.lastSentAt
        ? (() => { const d = new Date(contact.lastSentAt); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); })()
        : '',
      opens: String(contact.opens),
      clicks: String(contact.clicks),
    });
    setFormOpen(true);
  };

  const runExport = async () => {
    try {
      const result = await emailContactsApi.list({ ...params, page: 0, size: 100 });
      exportToExcel('email-contacts', result.items, [
        { header: 'Contact name', value: (r) => r.name },
        { header: 'Email', value: (r) => r.email },
        { header: 'List', value: (r) => r.listName },
        { header: 'Campaign', value: (r) => r.campaignName ?? '' },
        { header: 'Last sent', value: (r) => (r.lastSentAt ? formatFollowup(r.lastSentAt) : '') },
        { header: 'Opens', value: (r) => r.opens },
        { header: 'Clicks', value: (r) => r.clicks },
        { header: 'Created At', value: (r) => `${formatDateIst(r.createdAt)}, ${formatTimeIst(r.createdAt)}` },
        { header: 'Status', value: (r) => statusLabel(r.status) },
      ], 'Email Contacts');
      setSnackbar('Export downloaded.');
    } catch (error) {
      showError(error, 'Unable to export contacts.');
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
      const splitLine = (line: string) => line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
      const first = splitLine(lines[0]).map((cell) => cell.toLowerCase());
      const looksLikeHeader = first.some((cell) => ['name', 'email', 'list', 'campaign', 'status'].includes(cell));
      const columnIndex = (name: string, fallback: number) => {
        const index = first.indexOf(name);
        return looksLikeHeader && index >= 0 ? index : fallback;
      };
      const nameIdx = columnIndex('name', 0);
      const emailIdx = columnIndex('email', 1);
      const listIdx = columnIndex('list', 2);
      const campaignIdx = columnIndex('campaign', 3);
      const statusIdx = columnIndex('status', 4);
      const rows = lines
        .slice(looksLikeHeader ? 1 : 0)
        .map((line) => {
          const cells = splitLine(line);
          const rawStatus = (cells[statusIdx] ?? '').trim().toUpperCase().replace(' ', '_');
          return {
            name: cells[nameIdx] || null,
            email: cells[emailIdx] ?? '',
            listName: cells[listIdx] || null,
            campaignName: cells[campaignIdx] || null,
            status: ['SUBSCRIBED', 'UNSUBSCRIBED', 'BOUNCED'].includes(rawStatus) ? rawStatus : null,
          };
        })
        .filter((row) => row.email.includes('@'));
      if (rows.length === 0) {
        setSnackbar('No valid email rows found in the file.');
        return;
      }
      const result = await emailContactsApi.importRows(rows);
      setImportOpen(false);
      setSnackbar(`Imported ${result.created} contacts (${result.skippedDuplicates} duplicates skipped, ${result.failed} failed).`);
      await invalidate();
    } catch (error) {
      showError(error, 'Unable to import contacts.');
    }
  };

  const renderStatusPill = (contact: EmailContactResponse) => (
    <Select
      size="small"
      aria-label={`Status for ${contact.name}`}
      value={contact.status}
      disabled={!mayManage || statusMutation.isPending}
      onChange={(event) => statusMutation.mutate({ id: contact.id, status: String(event.target.value) })}
      sx={{
        borderRadius: 999,
        minWidth: 132,
        fontWeight: 600,
        ...statusPillSx(contact.status),
        '& .MuiSelect-select': { py: 0.4, px: 1.5, borderRadius: 999, fontSize: 13, fontWeight: 600 },
        '& .MuiSelect-icon': { color: statusPillSx(contact.status).color },
      }}
    >
      {STATUS_OPTIONS.map((option) => (
        <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>
      ))}
    </Select>
  );

  if (!mayView) {
    return <Alert severity="info">Email Marketing is available to managers and above.</Alert>;
  }
  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  const items = contacts.data?.items ?? [];
  const total = contacts.data?.totalElements ?? 0;
  const totalPages = contacts.data?.totalPages ?? 0;
  const boardItems = boardContacts.data?.items ?? [];
  const filterButtonSx = { height: 36, px: 1.5, fontSize: 13, borderRadius: 1, bgcolor: '#fff', justifyContent: 'flex-start', textTransform: 'none' as const };

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">Email Marketing</Typography>
          <Typography color="text.secondary">Manage email contacts and campaigns</Typography>
        </div>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={() => { void runExport(); }}>Download All</Button>
          {mayManage && <Button variant="outlined" onClick={() => setImportOpen(true)}>Bulk Import</Button>}
          {mayManage && <Button variant="contained" onClick={openAdd}>+ Add contact</Button>}
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          placeholder="Search by name or email..."
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }}
          inputProps={{ 'aria-label': 'Search contacts' }}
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
          <Button variant="outlined" aria-label="All dates" onClick={(event) => setDateAnchor(event.currentTarget)} sx={filterButtonSx}>
            <Box component="span" sx={{ mr: 0.75, color: 'text.secondary' }}>◷</Box>
            {range.label} ▾
          </Button>
          <Menu anchorEl={dateAnchor} open={Boolean(dateAnchor)} onClose={() => setDateAnchor(null)}>
            <MenuItem selected={datePreset === null} onClick={() => { setDatePreset(null); setPage(0); setDateAnchor(null); }}>
              All dates
            </MenuItem>
            {(Object.keys(DATE_PRESET_LABELS) as DatePreset[]).map((preset) => (
              <MenuItem key={preset} selected={datePreset === preset} onClick={() => { setDatePreset(preset); setPage(0); setDateAnchor(null); }}>
                {DATE_PRESET_LABELS[preset]}
              </MenuItem>
            ))}
          </Menu>
        </span>
        <MultiSelectFilter
          icon="◎"
          label="All lists"
          allLabel="All lists"
          searchable
          options={(listsQuery.data ?? []).map((name) => ({ id: name, label: name }))}
          selected={lists}
          onChange={(next) => { setLists(next); setPage(0); }}
        />
        <MultiSelectFilter
          icon="◔"
          label="All campaigns"
          allLabel="All campaigns"
          searchable
          options={(campaignsQuery.data ?? []).map((name) => ({ id: name, label: name }))}
          selected={campaignsFilter}
          onChange={(next) => { setCampaignsFilter(next); setPage(0); }}
        />
        <MultiSelectFilter
          icon="⚑"
          label="All statuses"
          allLabel="All statuses"
          options={STATUS_OPTIONS.map((o) => ({ id: o.id, label: o.label }))}
          selected={statuses}
          onChange={(next) => { setStatuses(next); setTab('all'); setPage(0); }}
        />
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={1}>
        <Tabs value={tab} onChange={(_, value: 'all' | EmailContactStatus) => changeTab(value)} aria-label="Email contact tabs">
          <Tab value="all" label="All" />
          <Tab value="SUBSCRIBED" label={`Subscribed (${counts.data?.subscribed ?? 0})`} />
          <Tab value="UNSUBSCRIBED" label={`Unsubscribed (${counts.data?.unsubscribed ?? 0})`} />
          <Tab value="BOUNCED" label={`Bounced (${counts.data?.bounced ?? 0})`} />
        </Tabs>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
          <Box sx={{ display: 'flex', border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden', bgcolor: '#fff' }}>
            <Button
              size="small"
              onClick={() => setViewMode('table')}
              sx={{
                borderRadius: 0, px: 1.5, height: 34, fontSize: 13, textTransform: 'none',
                bgcolor: viewMode === 'table' ? '#eaf4ff' : 'transparent',
                color: viewMode === 'table' ? 'primary.main' : 'text.secondary',
                fontWeight: viewMode === 'table' ? 700 : 500,
              }}
            >
              ▦ Table view
            </Button>
            <Button
              size="small"
              onClick={() => setViewMode('board')}
              sx={{
                borderRadius: 0, px: 1.5, height: 34, fontSize: 13, textTransform: 'none',
                bgcolor: viewMode === 'board' ? '#eaf4ff' : 'transparent',
                color: viewMode === 'board' ? 'primary.main' : 'text.secondary',
                fontWeight: viewMode === 'board' ? 700 : 500,
              }}
            >
              ▥ Board view
            </Button>
          </Box>
        </Stack>
      </Stack>

      {viewMode === 'board' && (
        <Box>
          {boardContacts.isLoading && <LoadingView label="Loading contacts…" />}
          {boardContacts.isError && <ErrorView message="Unable to load contacts." onRetry={() => boardContacts.refetch()} />}
          {boardContacts.data && (
            <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ overflowX: 'auto', pb: 1 }}>
              {STATUS_OPTIONS.map((option) => {
                const columnContacts = boardItems.filter((c) => c.status === option.id);
                return (
                  <Paper key={option.id} variant="outlined" sx={{ minWidth: 260, flex: '1 0 260px', p: 1.5, bgcolor: '#f9fafb', borderRadius: 2 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{option.label}</Typography>
                      <Chip size="small" label={columnContacts.length} sx={{ bgcolor: '#fff' }} />
                    </Stack>
                    <Stack spacing={1} sx={{ mt: 1.5 }}>
                      {columnContacts.map((contact) => (
                        <Paper
                          key={contact.id}
                          variant="outlined"
                          sx={{ p: 1.5, bgcolor: '#fff', borderRadius: 2, cursor: 'pointer' }}
                          onClick={() => mayManage && openEdit(contact)}
                        >
                          <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: '#2563eb' }}>{contact.name}</Typography>
                          <Typography variant="caption" color="text.secondary" display="block">{contact.email}</Typography>
                          <Typography variant="caption" color="text.secondary" display="block">{contact.listName}{contact.campaignName ? ` · ${contact.campaignName}` : ''}</Typography>
                          <Box sx={{ mt: 1 }} onClick={(event) => event.stopPropagation()}>{renderStatusPill(contact)}</Box>
                        </Paper>
                      ))}
                      {columnContacts.length === 0 && (
                        <Typography variant="caption" color="text.secondary" sx={{ p: 1 }}>No contacts</Typography>
                      )}
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </Box>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', display: viewMode === 'board' ? 'none' : 'block' }}>
        <TableContainer sx={{ maxHeight: 720 }}>
          {contacts.isLoading && <LoadingView label="Loading contacts…" />}
          {contacts.isError && <ErrorView message="Unable to load contacts." onRetry={() => contacts.refetch()} />}
          {contacts.data && items.length === 0 && !contacts.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState
                title="No contacts found"
                description="Add a contact or import a list to get started."
                action={mayManage ? <Button variant="contained" onClick={openAdd}>+ Add contact</Button> : undefined}
              />
            </Box>
          )}
          {items.length > 0 && (
            <Table aria-label="Email contacts" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Contact name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>List</TableCell>
                  <TableCell>Campaign</TableCell>
                  <TableCell>Last sent</TableCell>
                  <TableCell align="right">Opens</TableCell>
                  <TableCell align="right">Clicks</TableCell>
                  <TableCell>Created At</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((contact) => (
                  <TableRow key={contact.id} hover>
                    <TableCell>
                      <Button
                        variant="text"
                        onClick={() => mayManage && openEdit(contact)}
                        sx={{ textTransform: 'none', justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb', fontSize: 13.5 }}
                      >
                        {contact.name}
                      </Button>
                    </TableCell>
                    <TableCell sx={{ fontSize: 13 }}>✉ {contact.email}</TableCell>
                    <TableCell>
                      <Chip label={contact.listName} size="small" sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }} />
                    </TableCell>
                    <TableCell>{contact.campaignName ?? '—'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {contact.lastSentAt ? formatFollowup(contact.lastSentAt) : '—'}
                    </TableCell>
                    <TableCell align="right">{contact.opens}</TableCell>
                    <TableCell align="right">{contact.clicks}</TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{formatDateIst(contact.createdAt)}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{formatTimeIst(contact.createdAt)}</Typography>
                    </TableCell>
                    <TableCell>{renderStatusPill(contact)}</TableCell>
                    <TableCell>
                      <IconButton
                        aria-label={`Actions for ${contact.name}`}
                        onClick={(event) => { setMenuContact(contact); setMenuAnchor(event.currentTarget); }}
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

      {contacts.data && total > 0 && viewMode !== 'board' && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            Showing {page * pageSize + 1}–{Math.min(total, (page + 1) * pageSize)} of {total} contacts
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

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor && menuContact)} onClose={() => setMenuAnchor(null)}>
        {menuContact && mayManage && (
          <>
            <MenuItem onClick={() => { setMenuAnchor(null); openEdit(menuContact); }}>Edit contact</MenuItem>
            <MenuItem sx={{ color: 'error.main' }} onClick={() => { setDeleteTarget(menuContact); setMenuAnchor(null); }}>
              Delete contact
            </MenuItem>
          </>
        )}
      </Menu>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit contact' : 'Add contact'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField label="Contact name" fullWidth required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <TextField label="Email" type="email" fullWidth required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <TextField label="List" fullWidth placeholder="e.g. Newsletter" value={form.listName} onChange={(e) => setForm({ ...form, listName: e.target.value })} />
            <TextField label="Campaign" fullWidth value={form.campaignName} onChange={(e) => setForm({ ...form, campaignName: e.target.value })} />
            <TextField
              select
              label="Status"
              fullWidth
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as EmailContactStatus })}
            >
              {STATUS_OPTIONS.map((option) => (
                <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>
              ))}
            </TextField>
            <TextField label="Last sent" type="datetime-local" fullWidth InputLabelProps={{ shrink: true }} value={form.lastSentAt} onChange={(e) => setForm({ ...form, lastSentAt: e.target.value })} />
            <Stack direction="row" spacing={1.5}>
              <TextField label="Opens" type="number" fullWidth inputProps={{ min: 0 }} value={form.opens} onChange={(e) => setForm({ ...form, opens: e.target.value })} />
              <TextField label="Clicks" type="number" fullWidth inputProps={{ min: 0 }} value={form.clicks} onChange={(e) => setForm({ ...form, clicks: e.target.value })} />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!form.name.trim() || !form.email.trim() || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {editing ? 'Save changes' : 'Add contact'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete contact?</DialogTitle>
        <DialogContent><Typography>Delete {deleteTarget?.name} ({deleteTarget?.email})?</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={deleteMutation.isPending} onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={importOpen} onClose={() => setImportOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Bulk import contacts</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Upload a CSV with columns <strong>name, email, list, campaign, status</strong> (header row recommended;
              otherwise columns are read in that order). Duplicate emails are skipped.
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
              <Button variant="outlined" onClick={() => fileInputRef.current?.click()}>
                Choose CSV file
              </Button>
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
