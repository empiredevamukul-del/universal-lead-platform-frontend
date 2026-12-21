import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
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
import Alert from '@mui/material/Alert';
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
import Avatar from '@mui/material/Avatar';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { followUpsApi, type FollowUpListParams } from '../../lib/api/followups';
import { membersApi } from '../../lib/api/members';
import type { FollowUpResponse, MemberResponse } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { formatDateIst, formatTimeIst } from '../../lib/formatDate';
import { queryKeys } from '../../lib/queryKeys';

type DatePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth';
const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  last7: 'Last 7 days',
  last30: 'Last 30 days',
  thisMonth: 'This month',
};
const TYPES = ['Call', 'Email', 'Meeting', 'Task'];
const PAGE_SIZES = [10, 20, 50];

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

function dateRangeForPreset(preset: DatePreset | null, nowMs: number): { dateFrom?: string; dateTo?: string; label: string } {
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

function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

const AVATAR_COLORS = ['#2563eb', '#16a085', '#d97706', '#7c3aed', '#db2777', '#0891b2'];
function avatarColor(name: string | null | undefined): string {
  if (!name) return '#6b7280';
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function localInputValue(iso: string): string {
  const date = new Date(iso);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export function FollowUpsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset | null>(null);
  const [status, setStatus] = useState<string>('PENDING');
  const [type, setType] = useState<string>('ALL');
  const [assigneeId, setAssigneeId] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [dateAnchor, setDateAnchor] = useState<HTMLElement | null>(null);
  const [statusAnchor, setStatusAnchor] = useState<HTMLElement | null>(null);
  const [typeAnchor, setTypeAnchor] = useState<HTMLElement | null>(null);
  const [assigneeAnchor, setAssigneeAnchor] = useState<HTMLElement | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<FollowUpResponse | null>(null);
  const [rescheduleAt, setRescheduleAt] = useState('');
  const [reassignTarget, setReassignTarget] = useState<FollowUpResponse | null>(null);
  const [reassignValue, setReassignValue] = useState('');
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [renderNow] = useState(() => Date.now());

  const range = useMemo(() => dateRangeForPreset(datePreset, renderNow), [datePreset, renderNow]);
  const assigneeIds = assigneeId === 'ALL' ? undefined : [assigneeId];

  const params: FollowUpListParams = {
    page,
    size: pageSize,
    search: search || undefined,
    status,
    type: type === 'ALL' ? undefined : type,
    assigneeIds,
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
  };

  const followUps = useQuery({
    queryKey: queryKeys.followUpList(tenantId, params),
    queryFn: () => followUpsApi.list(params),
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
  });

  const counts = useQuery({
    queryKey: queryKeys.followUpCounts(tenantId, { search, type, assigneeIds, dateFrom: range.dateFrom, dateTo: range.dateTo }),
    queryFn: () => followUpsApi.counts({
      search: search || undefined,
      type: type === 'ALL' ? undefined : type,
      assigneeIds,
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
    }),
    enabled: Boolean(tenantId),
  });

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.followUps(tenantId) });
    await queryClient.invalidateQueries({ queryKey: ['leads'] });
  };

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const completeMutation = useMutation({
    mutationFn: (id: string) => followUpsApi.complete(id),
    onSuccess: async () => {
      setSnackbar('Follow-up marked done.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to mark follow-up done.'),
  });

  const rescheduleMutation = useMutation({
    mutationFn: (input: { id: string; scheduledAt: string }) => followUpsApi.reschedule(input.id, input.scheduledAt),
    onSuccess: async () => {
      setRescheduleTarget(null);
      setSnackbar('Follow-up rescheduled.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to reschedule follow-up.'),
  });

  const assignMutation = useMutation({
    mutationFn: (input: { id: string; assignedUserId: string | null }) =>
      followUpsApi.assign(input.id, input.assignedUserId),
    onSuccess: async () => {
      setReassignTarget(null);
      setSnackbar('Follow-up reassigned.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to reassign follow-up.'),
  });

  const runExport = async () => {
    try {
      const result = await followUpsApi.list({ ...params, page: 0, size: 100 });
      exportToExcel('follow-ups', result.items, [
        { header: 'Follow-up For', value: (row) => row.leadName ?? '' },
        { header: 'Subject', value: (row) => row.subject },
        { header: 'Client Email', value: (row) => row.leadEmail ?? '' },
        { header: 'Client Phone', value: (row) => row.leadPhone ?? '' },
        { header: 'Type', value: (row) => row.type },
        { header: 'Date', value: (row) => formatDateIst(row.scheduledAt) },
        { header: 'Time', value: (row) => formatTimeIst(row.scheduledAt) },
        { header: 'Status', value: (row) => row.status },
        { header: 'Assigned To', value: (row) => row.assignedName ?? '' },
      ], 'Follow-ups');
      setSnackbar('Export downloaded.');
    } catch (error) {
      showError(error, 'Unable to export follow-ups.');
    }
  };

  const items = followUps.data?.items ?? [];
  const total = followUps.data?.totalElements ?? 0;
  const totalPages = followUps.data?.totalPages ?? 0;
  const assigneeLabel = assigneeId === 'ALL'
    ? 'All assignees'
    : (members.data ?? []).find((member) => member.userId === assigneeId)?.fullName ?? 'Assignee';

  const filterButtonSx = {
    height: 36, px: 1.5, fontSize: 13, borderRadius: 1, bgcolor: '#fff', justifyContent: 'flex-start', textTransform: 'none' as const,
  };

  const summaryChips: Array<{ label: string; value: number; filter: string }> = [
    { label: 'Total', value: counts.data?.total ?? 0, filter: 'ALL' },
    { label: 'Pending', value: counts.data?.pending ?? 0, filter: 'PENDING' },
    { label: 'Done', value: counts.data?.done ?? 0, filter: 'DONE' },
    { label: 'Missed', value: counts.data?.missed ?? 0, filter: 'MISSED' },
  ];

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">Follow-ups</Typography>
          <Typography color="text.secondary">Manage all your follow-ups in one place.</Typography>
        </div>
        <Button variant="outlined" onClick={() => { void runExport(); }} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
          Export to Excel
        </Button>
      </Stack>

      <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          placeholder="Search by lead, task or subject..."
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }}
          inputProps={{ 'aria-label': 'Search follow-ups' }}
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
              <MenuItem
                key={preset}
                selected={datePreset === preset}
                onClick={() => { setDatePreset(preset); setPage(0); setDateAnchor(null); }}
              >
                {DATE_PRESET_LABELS[preset]}
              </MenuItem>
            ))}
          </Menu>
        </span>
        <span>
          <Button variant="outlined" aria-label="Status filter" onClick={(event) => setStatusAnchor(event.currentTarget)} sx={filterButtonSx}>
            <Box component="span" sx={{ mr: 0.75, color: 'text.secondary' }}>⚑</Box>
            {status === 'ALL' ? 'All statuses' : status.charAt(0) + status.slice(1).toLowerCase()} ▾
          </Button>
          <Menu anchorEl={statusAnchor} open={Boolean(statusAnchor)} onClose={() => setStatusAnchor(null)}>
            {[
              { value: 'PENDING', label: 'Pending' },
              { value: 'DONE', label: 'Done' },
              { value: 'MISSED', label: 'Missed' },
              { value: 'ALL', label: 'All statuses' },
            ].map((option) => (
              <MenuItem
                key={option.value}
                selected={status === option.value}
                onClick={() => { setStatus(option.value); setPage(0); setStatusAnchor(null); }}
              >
                {option.label}
              </MenuItem>
            ))}
          </Menu>
        </span>
        <span>
          <Button variant="outlined" aria-label="Type filter" onClick={(event) => setTypeAnchor(event.currentTarget)} sx={filterButtonSx}>
            <Box component="span" sx={{ mr: 0.75, color: 'text.secondary' }}>◔</Box>
            {type === 'ALL' ? 'All types' : type} ▾
          </Button>
          <Menu anchorEl={typeAnchor} open={Boolean(typeAnchor)} onClose={() => setTypeAnchor(null)}>
            <MenuItem selected={type === 'ALL'} onClick={() => { setType('ALL'); setPage(0); setTypeAnchor(null); }}>All types</MenuItem>
            {TYPES.map((value) => (
              <MenuItem
                key={value}
                selected={type === value}
                onClick={() => { setType(value); setPage(0); setTypeAnchor(null); }}
              >
                {value}
              </MenuItem>
            ))}
          </Menu>
        </span>
        <span>
          <Button variant="outlined" aria-label="Assignee filter" onClick={(event) => setAssigneeAnchor(event.currentTarget)} sx={filterButtonSx}>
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

      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {summaryChips.map((chip) => {
          const active = status === chip.filter;
          return (
            <Chip
              key={chip.label}
              label={`${chip.label} ${chip.value}`}
              onClick={() => { setStatus(chip.filter); setPage(0); }}
              variant="outlined"
              sx={{
                borderRadius: 999, height: 32, px: 0.5, fontWeight: active ? 700 : 500,
                ...(active
                  ? { borderColor: 'primary.main', color: 'primary.main', bgcolor: '#eaf4ff' }
                  : { borderColor: '#d1d5db', color: 'text.secondary', bgcolor: '#fff' }),
              }}
            />
          );
        })}
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 720 }}>
          {followUps.isLoading && <LoadingView label="Loading follow-ups…" />}
          {followUps.isError && <ErrorView message="Unable to load follow-ups." onRetry={() => followUps.refetch()} />}
          {followUps.data && items.length === 0 && !followUps.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState
                title="No follow-ups found"
                description="Follow-ups scheduled from leads will appear here."
              />
            </Box>
          )}
          {items.length > 0 && (
            <Table aria-label="Follow-ups" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Follow-up For</TableCell>
                  <TableCell>Subject</TableCell>
                  <TableCell>Client</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Date &amp; Time</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Assigned To</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((followUp) => (
                  <TableRow key={followUp.id} hover>
                    <TableCell>
                      <Button
                        variant="text"
                        onClick={() => navigate(`/leads/${followUp.leadId}`)}
                        sx={{ textTransform: 'none', justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb', fontSize: 13.5 }}
                      >
                        {followUp.leadName ?? 'Lead'}
                      </Button>
                      <Typography variant="caption" color="text.secondary" display="block">
                        Lead • {followUp.type} follow-up
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography
                        sx={{ fontSize: 13.5, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        title={followUp.subject || undefined}
                      >
                        {followUp.subject || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack spacing={0.25}>
                        {followUp.leadEmail && (
                          <Typography sx={{ fontSize: 13 }}>✉ {followUp.leadEmail}</Typography>
                        )}
                        {followUp.leadPhone && (
                          <Typography sx={{ fontSize: 13 }}>☎ {followUp.leadPhone}</Typography>
                        )}
                        {!followUp.leadEmail && !followUp.leadPhone && (
                          <Typography color="text.secondary">—</Typography>
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={followUp.type}
                        size="small"
                        sx={{ bgcolor: '#eaf4ff', color: '#2563eb', fontWeight: 600 }}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>◷ {formatDateIst(followUp.scheduledAt)}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                        {formatTimeIst(followUp.scheduledAt)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={followUp.status}
                        size="small"
                        sx={followUp.status === 'DONE'
                          ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 700 }
                          : followUp.status === 'MISSED'
                            ? { bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700 }
                            : { bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700 }}
                      />
                    </TableCell>
                    <TableCell>
                      {followUp.assignedUserId ? (
                        <Tooltip title={followUp.assignedName ?? 'Assignee'}>
                          <Avatar sx={{ width: 30, height: 30, bgcolor: avatarColor(followUp.assignedName), fontSize: 12, fontWeight: 700 }}>
                            {initials(followUp.assignedName)}
                          </Avatar>
                        </Tooltip>
                      ) : (
                        <Typography variant="caption" color="text.secondary">Unassigned</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.25} justifyContent="flex-end">
                        <Tooltip title="Mark done">
                          <span>
                            <IconButton
                              aria-label={`Mark done for ${followUp.leadName ?? 'follow-up'}`}
                              size="small"
                              disabled={followUp.status === 'DONE' || completeMutation.isPending}
                              onClick={() => completeMutation.mutate(followUp.id)}
                              sx={{ color: '#16a34a' }}
                            >
                              <Box component="span" sx={{ fontSize: 16 }}>✓</Box>
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="Reschedule">
                          <IconButton
                            aria-label={`Reschedule follow-up for ${followUp.leadName ?? 'follow-up'}`}
                            size="small"
                            onClick={() => {
                              setRescheduleTarget(followUp);
                              setRescheduleAt(localInputValue(followUp.scheduledAt));
                            }}
                            sx={{ color: 'text.secondary' }}
                          >
                            <Box component="span" sx={{ fontSize: 15 }}>◷</Box>
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Reassign">
                          <IconButton
                            aria-label={`Reassign follow-up for ${followUp.leadName ?? 'follow-up'}`}
                            size="small"
                            onClick={() => {
                              setReassignTarget(followUp);
                              setReassignValue(followUp.assignedUserId ?? '');
                            }}
                            sx={{ color: 'text.secondary' }}
                          >
                            <Box component="span" sx={{ fontSize: 15 }}>◉</Box>
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Paper>

      {followUps.data && total > 0 && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            Showing {page * pageSize + 1}–{Math.min(total, (page + 1) * pageSize)} of {total} follow-ups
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
          {Array.from({ length: totalPages }, (_, index) => index)
            .filter((index) => totalPages <= 7 || index === 0 || index === totalPages - 1 || Math.abs(index - page) <= 1)
            .map((index) => (
              <Button
                key={index}
                aria-label={`Page ${index + 1}`}
                variant={index === page ? 'contained' : 'text'}
                size="small"
                onClick={() => setPage(index)}
              >
                {index + 1}
              </Button>
            ))}
          <Button aria-label="Next page" disabled={page >= totalPages - 1} onClick={() => setPage((v) => v + 1)}>›</Button>
          <Button aria-label="Last page" disabled={page >= totalPages - 1} onClick={() => setPage(totalPages - 1)}>»</Button>
        </Stack>
      )}

      <Dialog open={Boolean(rescheduleTarget)} onClose={() => setRescheduleTarget(null)}>
        <DialogTitle>Reschedule follow-up</DialogTitle>
        <DialogContent>
          <TextField
            label="New date and time"
            type="datetime-local"
            fullWidth
            InputLabelProps={{ shrink: true }}
            value={rescheduleAt}
            onChange={(event) => setRescheduleAt(event.target.value)}
            sx={{ mt: 1, minWidth: 300 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRescheduleTarget(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!rescheduleAt || rescheduleMutation.isPending}
            onClick={() => rescheduleTarget && rescheduleMutation.mutate({
              id: rescheduleTarget.id,
              scheduledAt: new Date(rescheduleAt).toISOString(),
            })}
          >
            Reschedule
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(reassignTarget)} onClose={() => setReassignTarget(null)}>
        <DialogTitle>Reassign follow-up</DialogTitle>
        <DialogContent>
          <TextField
            select
            label="Assignee"
            fullWidth
            value={reassignValue}
            onChange={(event) => setReassignValue(event.target.value)}
            sx={{ mt: 1, minWidth: 280 }}
          >
            <MenuItem value="">Unassigned</MenuItem>
            {(members.data ?? []).map((member) => (
              <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReassignTarget(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={assignMutation.isPending}
            onClick={() => reassignTarget && assignMutation.mutate({
              id: reassignTarget.id,
              assignedUserId: reassignValue || null,
            })}
          >
            Assign
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
