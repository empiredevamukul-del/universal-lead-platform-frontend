import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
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
import { attendanceApi } from '../../lib/api/attendance';
import type { AttendanceResponse, UpsertAttendance } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { canManageAttendance } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

import { calculateAvailableDays } from './attendanceCalc';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const GREEN_HEADER_SX = { bgcolor: '#22c55e', color: '#000', fontWeight: 700, textAlign: 'center' as const };
const CENTER_SX = { textAlign: 'center' as const };

type Draft = Record<string, string>;

type DraftField =
  | 'workingDays' | 'leaves' | 'permissionDays' | 'lateMark' | 'halfday'
  | 'deductDays' | 'netPay' | 'leaveCarryForward';

function draftFromRow(row: AttendanceResponse): Draft {
  return {
    workingDays: String(row.workingDays),
    leaves: String(row.leaves),
    permissionDays: String(row.permissionDays),
    lateMark: String(row.lateMark),
    halfday: String(row.halfday),
    deductDays: String(row.deductDays),
    netPay: String(row.netPay),
    leaveCarryForward: String(row.leaveCarryForward),
  };
}

function parseNumber(value: string | undefined, integer = false): number {
  const parsed = Number(value ?? '');
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return integer ? Math.trunc(parsed) : parsed;
}

export function AttendancePage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageAttendance(role);
  const queryClient = useQueryClient();

  const now = new Date();
  const [monthIndex, setMonthIndex] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const yearOptions = useMemo(
    () => Array.from({ length: 9 }, (_, i) => now.getFullYear() - 4 + i),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const attendance = useQuery({
    queryKey: queryKeys.attendance(tenantId, monthKey),
    queryFn: () => attendanceApi.list(monthKey),
    enabled: Boolean(tenantId) && mayManage,
  });

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (attendance.data ?? []).filter((row) => !term || row.employeeName.toLowerCase().includes(term));
  }, [attendance.data, search]);

  const draftsSourceKey = attendance.data
    ? `${monthKey}:${attendance.data.map((row) => [
        row.userId, row.workingDays, row.leaves, row.permissionDays, row.lateMark,
        row.halfday, row.deductDays, row.netPay, row.leaveCarryForward,
      ].join(':')).join('|')}`
    : '';
  const [prevDraftsSourceKey, setPrevDraftsSourceKey] = useState('');
  if (draftsSourceKey !== prevDraftsSourceKey) {
    setPrevDraftsSourceKey(draftsSourceKey);
    if (attendance.data) {
      setDrafts(Object.fromEntries(attendance.data.map((row) => [row.userId, draftFromRow(row)])));
    }
  }

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const saveMutation = useMutation({
    mutationFn: (input: { userId: string; payload: UpsertAttendance }) =>
      attendanceApi.upsert(input.userId, monthKey, input.payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.attendance(tenantId, monthKey) });
    },
    onError: (error: unknown) => showError(error, 'Unable to save attendance.'),
  });

  const draftFor = (row: AttendanceResponse): Draft => drafts[row.userId] ?? draftFromRow(row);

  const saveRowIfChanged = (row: AttendanceResponse) => {
    if (!mayManage) return;
    const draft = draftFor(row);
    const payload: UpsertAttendance = {
      workingDays: parseNumber(draft.workingDays, true),
      leaves: parseNumber(draft.leaves, true),
      permissionDays: parseNumber(draft.permissionDays, true),
      lateMark: parseNumber(draft.lateMark, true),
      halfday: parseNumber(draft.halfday, true),
      deductDays: parseNumber(draft.deductDays),
      netPay: parseNumber(draft.netPay),
      leaveCarryForward: parseNumber(draft.leaveCarryForward),
    };
    const unchanged = payload.workingDays === row.workingDays
      && payload.leaves === row.leaves
      && payload.permissionDays === row.permissionDays
      && payload.lateMark === row.lateMark
      && payload.halfday === row.halfday
      && payload.deductDays === Number(row.deductDays)
      && payload.netPay === Number(row.netPay)
      && payload.leaveCarryForward === Number(row.leaveCarryForward);
    if (!unchanged) {
      saveMutation.mutate({ userId: row.userId, payload });
    }
  };

  const runExport = () => {
    exportToExcel(
      `attendance-${monthKey}`,
      rows,
      [
        { header: 'Employee Name', value: (r) => r.employeeName },
        { header: 'Working Days', value: (r) => parseNumber(draftFor(r).workingDays, true) },
        {
          header: 'Available Days',
          value: (r) => calculateAvailableDays(parseNumber(draftFor(r).workingDays, true), parseNumber(draftFor(r).leaves, true)),
        },
        { header: 'Leaves', value: (r) => parseNumber(draftFor(r).leaves, true) },
        { header: 'Permission', value: (r) => parseNumber(draftFor(r).permissionDays, true) },
        { header: 'Late Mark', value: (r) => parseNumber(draftFor(r).lateMark, true) },
        { header: 'Halfday', value: (r) => parseNumber(draftFor(r).halfday, true) },
        { header: 'Deduct days', value: (r) => parseNumber(draftFor(r).deductDays) },
        { header: 'Net pay', value: (r) => parseNumber(draftFor(r).netPay) },
        { header: 'Leave carry forward', value: (r) => parseNumber(draftFor(r).leaveCarryForward) },
      ],
      'Attendance',
    );
    setSnackbar('Export downloaded.');
  };

  if (!mayManage) {
    return <Alert severity="info">Attendance is available to managers and above.</Alert>;
  }
  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  const numberField = (row: AttendanceResponse, field: DraftField, integer = false) => (
    <TextField
      size="small"
      type="number"
      aria-label={`${field} for ${row.employeeName}`}
      value={draftFor(row)[field] ?? '0'}
      disabled={!mayManage || saveMutation.isPending}
      onChange={(event) => setDrafts((prev) => ({
        ...prev,
        [row.userId]: { ...draftFor(row), [field]: event.target.value },
      }))}
      onBlur={() => saveRowIfChanged(row)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          (event.target as HTMLInputElement).blur();
        }
      }}
      inputProps={{ min: 0, step: integer ? 1 : 'any', style: { textAlign: 'center' } }}
      sx={{ width: 84, '& .MuiOutlinedInput-root': { height: 34, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
    />
  );

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">Attendance Management</Typography>
          <Typography color="text.secondary">Monthly attendance sheet — edit a cell and it saves on blur</Typography>
        </div>
        <Button variant="outlined" onClick={runExport} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
          Export to Excel
        </Button>
      </Stack>

      <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
        <TextField
          select
          size="small"
          label="Month"
          value={String(monthIndex)}
          onChange={(event) => setMonthIndex(Number(event.target.value))}
          sx={{ minWidth: 160, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        >
          {MONTHS.map((name, index) => (
            <MenuItem key={name} value={String(index)}>{name}</MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Year"
          value={String(year)}
          onChange={(event) => setYear(Number(event.target.value))}
          sx={{ minWidth: 120, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        >
          {yearOptions.map((value) => (
            <MenuItem key={value} value={String(value)}>{value}</MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          placeholder="Search employee..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          inputProps={{ 'aria-label': 'Search employee' }}
          sx={{ flex: '1 1 220px', maxWidth: 340, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Box component="span" sx={{ color: 'text.secondary', fontSize: 15, lineHeight: 1 }}>⌕</Box>
              </InputAdornment>
            ),
          }}
        />
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 720 }}>
          {attendance.isLoading && <LoadingView label="Loading attendance…" />}
          {attendance.isError && <ErrorView message="Unable to load attendance." onRetry={() => attendance.refetch()} />}
          {attendance.data && attendance.data.length === 0 && !attendance.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState title="No employees found" description="Active workspace members will appear here." />
            </Box>
          )}
          {attendance.data && attendance.data.length > 0 && rows.length === 0 && (
            <Box sx={{ p: 2 }}>
              <EmptyState title="No employees match your search" description="Try a different name." />
            </Box>
          )}
          {rows.length > 0 && (
            <Table aria-label="Attendance" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ ...GREEN_HEADER_SX, textAlign: 'left' }}>Employee Name</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Working Days</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Available Days</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Leaves</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Permission</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Late Mark</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Halfday</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Deduct days</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Net pay</TableCell>
                  <TableCell sx={GREEN_HEADER_SX}>Leave carry forward</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => {
                  const draft = draftFor(row);
                  const available = calculateAvailableDays(
                    parseNumber(draft.workingDays, true),
                    parseNumber(draft.leaves, true),
                  );
                  return (
                    <TableRow key={row.userId} hover>
                      <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{row.employeeName}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'workingDays', true)}</TableCell>
                      <TableCell sx={{ ...CENTER_SX, fontWeight: 700 }}>{available}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'leaves', true)}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'permissionDays', true)}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'lateMark', true)}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'halfday', true)}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'deductDays')}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'netPay')}</TableCell>
                      <TableCell sx={CENTER_SX}>{numberField(row, 'leaveCarryForward')}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Paper>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
