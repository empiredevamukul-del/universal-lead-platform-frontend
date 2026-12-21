import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Drawer from '@mui/material/Drawer';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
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
import { leadsApi } from '../../lib/api/leads';
import { campaignsApi, sourcesApi } from '../../lib/api/lookups';
import { membersApi } from '../../lib/api/members';
import { pipelinesApi } from '../../lib/api/pipelines';
import type {
  CampaignResponse,
  LeadListParams,
  LeadResponse,
  LeadTab,
  MemberResponse,
  PipelineResponse,
  SourceResponse,
} from '../../lib/api/types';
import {
  canAssignLeads,
  canCreateLeads,
  canDeleteLeads,
  canExportLeads,
  canImportLeads,
  canReadLeads,
  canUpdateLead,
} from '../../lib/permissions';
import { formatDateIst, formatFollowup, formatTimeIst } from '../../lib/formatDate';
import { queryKeys } from '../../lib/queryKeys';
import { BulkImportDialog } from './BulkImportDialog';
import { ChangeStatusDialog } from './ChangeStatusDialog';
import { LeadFormDialog } from './LeadFormDialog';

const UNASSIGNED_OPTION = '__unassigned__';
const PAGE_SIZES = [10, 20, 50];

type DatePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'custom';

const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  last7: 'Last 7 days',
  last30: 'Last 30 days',
  thisMonth: 'This month',
  lastMonth: 'Last month',
  custom: 'Custom range',
};

function istTodayParts(nowMs: number): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day') };
}

function istMidnightUtc(year: number, month: number, day: number): Date {
  // Asia/Kolkata is UTC+05:30 year-round (no DST).
  return new Date(Date.UTC(year, month - 1, day) - (5 * 60 + 30) * 60_000);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function dateRangeForPreset(
  preset: DatePreset | null,
  customFrom: string,
  customTo: string,
  nowMs: number,
): { dateFrom?: string; dateTo?: string; label: string } {
  if (!preset) {
    return { label: 'All dates' };
  }
  if (preset === 'custom') {
    if (!customFrom || !customTo) {
      return { label: 'Custom range' };
    }
    const [fy, fm, fd] = customFrom.split('-').map(Number);
    const [ty, tm, td] = customTo.split('-').map(Number);
    const from = istMidnightUtc(fy, fm, fd);
    const toExclusive = addDays(istMidnightUtc(ty, tm, td), 1);
    return {
      dateFrom: from.toISOString(),
      dateTo: toExclusive.toISOString(),
      label: `${formatDateIst(from.toISOString())} – ${formatDateIst(addDays(toExclusive, -1).toISOString())}`,
    };
  }
  const { year, month, day } = istTodayParts(nowMs);
  const todayStart = istMidnightUtc(year, month, day);
  switch (preset) {
    case 'today':
      return { dateFrom: todayStart.toISOString(), dateTo: addDays(todayStart, 1).toISOString(), label: 'Today' };
    case 'yesterday':
      return { dateFrom: addDays(todayStart, -1).toISOString(), dateTo: todayStart.toISOString(), label: 'Yesterday' };
    case 'last7':
      return { dateFrom: addDays(todayStart, -6).toISOString(), dateTo: addDays(todayStart, 1).toISOString(), label: 'Last 7 days' };
    case 'last30':
      return { dateFrom: addDays(todayStart, -29).toISOString(), dateTo: addDays(todayStart, 1).toISOString(), label: 'Last 30 days' };
    case 'thisMonth': {
      const first = istMidnightUtc(year, month, 1);
      const next = istMidnightUtc(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1);
      return { dateFrom: first.toISOString(), dateTo: next.toISOString(), label: 'This month' };
    }
    case 'lastMonth': {
      const firstThis = istMidnightUtc(year, month, 1);
      const firstPrev = istMidnightUtc(month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1, 1);
      return { dateFrom: firstPrev.toISOString(), dateTo: firstThis.toISOString(), label: 'Last month' };
    }
    default:
      return { label: 'All dates' };
  }
}

function sourceBadge(name: string | null | undefined): string {
  if (!name) {
    return '?';
  }
  if (/whatsapp/i.test(name)) return 'WA';
  if (/facebook/i.test(name)) return 'f';
  if (/instagram/i.test(name)) return 'IG';
  if (/google/i.test(name)) return 'G';
  if (/linkedin/i.test(name)) return 'in';
  if (/india\s*mart/i.test(name)) return 'IM';
  return name.slice(0, 2).toUpperCase();
}

interface MultiOption {
  id: string;
  label: string;
}

export function MultiSelectFilter({
  label,
  allLabel,
  options,
  selected,
  onChange,
  searchable = false,
  icon,
}: {
  label: string;
  allLabel: string;
  options: MultiOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  icon?: string;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState('');
  const visible = searchable && query
    ? options.filter((option) => option.label.toLowerCase().includes(query.toLowerCase()))
    : options;
  const displayLabel = selected.length === 0 ? allLabel
    : selected.length === 1
      ? (options.find((option) => option.id === selected[0])?.label ?? '1 selected')
      : `${selected.length} selected`;
  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);
  };
  return (
    <>
      <Button
        variant="outlined"
        aria-label={label}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{
          justifyContent: 'flex-start',
          height: 36,
          px: 1.5,
          fontSize: 13,
          borderRadius: 1,
          bgcolor: '#fff',
          ...(selected.length > 0 ? { bgcolor: '#eaf4ff', borderColor: 'primary.main', color: 'primary.main', fontWeight: 700 } : {}),
        }}
      >
        {icon && <Box component="span" sx={{ mr: 0.75, fontSize: 13, lineHeight: 1, color: 'text.secondary' }}>{icon}</Box>}
        {displayLabel} ▾
      </Button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {searchable && (
          <Box sx={{ px: 1.5, py: 1, minWidth: 260 }}>
            <TextField
              size="small"
              fullWidth
              label="Search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClick={(event) => event.stopPropagation()}
            />
          </Box>
        )}
        {visible.map((option) => (
          <MenuItem key={option.id} dense onClick={() => toggle(option.id)}>
            <Checkbox size="small" checked={selected.includes(option.id)} />
            {option.label}
          </MenuItem>
        ))}
        {visible.length === 0 && <MenuItem disabled>No options</MenuItem>}
      </Menu>
    </>
  );
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

export function LeadsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const isEmployee = role === 'EMPLOYEE';
  const mayCreate = canCreateLeads(role);
  const mayImport = canImportLeads(role);
  const mayExport = canExportLeads(role);
  const mayAssign = canAssignLeads(role);
  const mayDelete = canDeleteLeads(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initial = useMemo(() => ({
    query: searchParams.get('q') ?? '',
    tab: (searchParams.get('tab') as LeadTab | null) || 'all',
    page: Math.max(0, (Number(searchParams.get('page') ?? '1') || 1) - 1),
    size: Number(searchParams.get('size') ?? '20') || 20,
    sort: searchParams.get('sort') ?? 'createdDesc',
    stageIds: (searchParams.get('statuses') ?? '').split(',').filter(Boolean),
    sourceIds: (searchParams.get('sources') ?? '').split(',').filter(Boolean),
    campaignIds: (searchParams.get('campaigns') ?? '').split(',').filter(Boolean),
    assigneeIds: (searchParams.get('assignees') ?? '').split(',').filter(Boolean),
    includeUnassigned: searchParams.get('unassignedAssignee') === '1',
    batch: searchParams.get('batch') ?? '',
    datePreset: (searchParams.get('date') as DatePreset | null) || null,
    customFrom: searchParams.get('from') ?? '',
    customTo: searchParams.get('to') ?? '',
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const [searchInput, setSearchInput] = useState(initial.query);
  const [debouncedSearch, setDebouncedSearch] = useState(initial.query);
  const [tab, setTab] = useState<LeadTab>(initial.tab);
  const [page, setPage] = useState(initial.page);
  const [pageSize, setPageSize] = useState(initial.size);
  const [sort, setSort] = useState(initial.sort);
  const [stageIds, setStageIds] = useState<string[]>(initial.stageIds);
  const [sourceIds, setSourceIds] = useState<string[]>(initial.sourceIds);
  const [campaignIds, setCampaignIds] = useState<string[]>(initial.campaignIds);
  const [assigneeIds, setAssigneeIds] = useState<string[]>(initial.assigneeIds);
  const [includeUnassigned, setIncludeUnassigned] = useState(initial.includeUnassigned);
  const [importBatchId, setImportBatchId] = useState(initial.batch);
  const [datePreset, setDatePreset] = useState<DatePreset | null>(initial.datePreset);
  const [customFrom, setCustomFrom] = useState(initial.customFrom);
  const [customTo, setCustomTo] = useState(initial.customTo);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [addOpen, setAddOpen] = useState(false);
  const [editLead, setEditLead] = useState<LeadResponse | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [menuLead, setMenuLead] = useState<LeadResponse | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [drawerLead, setDrawerLead] = useState<LeadResponse | null>(null);
  const [assignLead, setAssignLead] = useState<LeadResponse | null>(null);
  const [assignValue, setAssignValue] = useState('');
  const [followupLead, setFollowupLead] = useState<LeadResponse | null>(null);
  const [followupAt, setFollowupAt] = useState('');
  const [followupNote, setFollowupNote] = useState('');
  const [deleteLead, setDeleteLead] = useState<LeadResponse | null>(null);
  const [lostPending, setLostPending] = useState<{ lead: LeadResponse; stageId: string } | null>(null);
  const [statusPending, setStatusPending] = useState<{ lead: LeadResponse; stageId: string } | null>(null);
  const [statusConfirming, setStatusConfirming] = useState(false);
  const [lostReason, setLostReason] = useState('');
  const [bulkKind, setBulkKind] = useState<'assign' | 'status' | 'followup' | 'delete' | null>(null);
  const [bulkOwner, setBulkOwner] = useState<string>('');
  const [bulkPool, setBulkPool] = useState<string[]>([]);
  const bulkIsPool: boolean = bulkOwner === '__pool__';
  const [bulkStageId, setBulkStageId] = useState('');
  const [bulkFollowupAt, setBulkFollowupAt] = useState('');
  const [bulkFollowupNote, setBulkFollowupNote] = useState('');
  const [snackbar, setSnackbar] = useState<{ message: string; severity: 'success' | 'error' | 'info' } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [dateMenuAnchor, setDateMenuAnchor] = useState<HTMLElement | null>(null);
  const [customDialogOpen, setCustomDialogOpen] = useState(false);
  const [customDraftFrom, setCustomDraftFrom] = useState('');
  const [customDraftTo, setCustomDraftTo] = useState('');
  const searchTimer = useRef<number | undefined>(undefined);
  const [renderNow] = useState(() => Date.now());

  // Debounce search by ~400 ms (FR-25) and reset to the first page.
  useEffect(() => {
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(0);
    }, 400);
    return () => window.clearTimeout(searchTimer.current);
  }, [searchInput]);

  const range = useMemo(
    () => dateRangeForPreset(datePreset, customFrom, customTo, renderNow),
    [datePreset, customFrom, customTo, renderNow],
  );

  const params: LeadListParams = {
    page,
    size: pageSize,
    search: debouncedSearch,
    stageIds,
    sourceIds,
    campaignIds,
    assigneeIds: isEmployee ? [] : assigneeIds,
    includeUnassigned: isEmployee ? false : includeUnassigned,
    tab,
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
    importBatchId: importBatchId || undefined,
    sort,
  };

  // Keep the URL shareable / refresh-safe (FR-30).
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set('q', debouncedSearch);
    if (tab !== 'all') next.set('tab', tab);
    if (page > 0) next.set('page', String(page + 1));
    if (pageSize !== 20) next.set('size', String(pageSize));
    if (sort !== 'createdDesc') next.set('sort', sort);
    if (stageIds.length) next.set('statuses', stageIds.join(','));
    if (sourceIds.length) next.set('sources', sourceIds.join(','));
    if (campaignIds.length) next.set('campaigns', campaignIds.join(','));
    if (assigneeIds.length) next.set('assignees', assigneeIds.join(','));
    if (includeUnassigned) next.set('unassignedAssignee', '1');
    if (importBatchId) next.set('batch', importBatchId);
    if (datePreset) next.set('date', datePreset);
    if (datePreset === 'custom' && customFrom) next.set('from', customFrom);
    if (datePreset === 'custom' && customTo) next.set('to', customTo);
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, tab, page, pageSize, sort, stageIds, sourceIds, campaignIds,
    assigneeIds, includeUnassigned, importBatchId, datePreset, customFrom, customTo]);

  const leads = useQuery({
    queryKey: queryKeys.leadList(tenantId, params),
    queryFn: () => leadsApi.list(params),
    enabled: Boolean(tenantId) && canReadLeads(role),
    placeholderData: (previous) => previous,
  });

  const counts = useQuery({
    queryKey: queryKeys.leadCounts(tenantId, params),
    queryFn: () => leadsApi.counts(params),
    enabled: Boolean(tenantId) && canReadLeads(role),
    refetchInterval: 60_000,
  });

  const boardLeads = useQuery({
    queryKey: queryKeys.leadList(tenantId, { ...params, page: 0, size: 100 }),
    queryFn: () => leadsApi.list({ ...params, page: 0, size: 100 }),
    enabled: Boolean(tenantId) && canReadLeads(role) && viewMode === 'board',
    placeholderData: (previous) => previous,
  });

  const pipelines = useQuery<PipelineResponse[]>({
    queryKey: queryKeys.pipelines,
    queryFn: pipelinesApi.list,
    enabled: Boolean(tenantId),
  });

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });

  const sources = useQuery<SourceResponse[]>({
    queryKey: queryKeys.sources(tenantId),
    queryFn: sourcesApi.list,
    enabled: Boolean(tenantId),
  });

  const campaigns = useQuery<CampaignResponse[]>({
    queryKey: queryKeys.campaigns(tenantId),
    queryFn: () => campaignsApi.list(),
    enabled: Boolean(tenantId),
  });

  const drawerActivities = useQuery({
    queryKey: queryKeys.leadActivities(drawerLead?.id ?? ''),
    queryFn: () => leadsApi.activities(drawerLead!.id),
    enabled: Boolean(drawerLead),
  });

  const stageOptions = useMemo(() => {
    const options: { id: string; label: string; pipelineId: string; name: string; stageType: string; color: string | null }[] = [];
    (pipelines.data ?? []).forEach((pipeline) => {
      pipeline.stages.slice().sort((a, b) => a.position - b.position).forEach((stage) => {
        options.push({
          id: stage.id,
          label: (pipelines.data?.length ?? 0) > 1 ? `${pipeline.name} · ${stage.name}` : stage.name,
          pipelineId: pipeline.id,
          name: stage.name,
          stageType: stage.stageType ?? 'OPEN',
          color: stage.color ?? null,
        });
      });
    });
    return options;
  }, [pipelines.data]);

  const stageById = useMemo(
    () => new Map(stageOptions.map((stage) => [stage.id, stage])),
    [stageOptions],
  );

  const boardStages = (pipelines.data?.[0]?.stages ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((stage) => stageOptions.find((option) => option.id === stage.id) ?? {
      id: stage.id, label: stage.name, pipelineId: stage.pipelineId, name: stage.name,
      stageType: stage.stageType ?? 'OPEN', color: stage.color ?? null,
    });
  const boardLeadItems = boardLeads.data?.items ?? [];

  const memberBaseOptions: MultiOption[] = (members.data ?? [])
    .filter((member) => !isEmployee || member.userId === session?.userId)
    .map((member) => ({ id: member.userId, label: member.fullName }));
  const memberOptions: MultiOption[] = !isEmployee && mayAssign
    ? [...memberBaseOptions, { id: UNASSIGNED_OPTION, label: 'Unassigned' }]
    : memberBaseOptions;

  const relevantCampaigns = sourceIds.length > 0
    ? (campaigns.data ?? []).filter((campaign) => sourceIds.includes(campaign.sourceId))
    : (campaigns.data ?? []);
  const campaignOptions: MultiOption[] = relevantCampaigns.map((campaign) => ({
    id: campaign.id, label: campaign.name,
  }));

  const totalPagesForNumbers = leads.data?.totalPages ?? 0;
  const pageNumbers = (() => {
    if (totalPagesForNumbers <= 7) {
      return Array.from({ length: totalPagesForNumbers }, (_, index) => index);
    }
    const windowPages = new Set([0, totalPagesForNumbers - 1, page - 1, page, page + 1]);
    return [...windowPages].filter((value) => value >= 0 && value < totalPagesForNumbers).sort((a, b) => a - b);
  })();

  const refreshLeads = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.leads(tenantId) });
  };

  const showError = (error: unknown, fallback: string) => {
    setSnackbar({
      message: error instanceof ApiError ? error.message : fallback,
      severity: 'error',
    });
  };

  const changeStage = useMutation({
    mutationFn: (input: { lead: LeadResponse; stageId: string; lostReason?: string }) =>
      leadsApi.changeStage(input.lead.id, input.stageId, input.lostReason),
    onSuccess: async () => {
      setSnackbar({ message: 'Status updated.', severity: 'success' });
      await refreshLeads();
    },
    onError: (error: unknown) => showError(error, 'Unable to change status.'),
  });

  const assignMutation = useMutation({
    mutationFn: (input: { lead: LeadResponse; ownerId: string | null }) =>
      leadsApi.assign(input.lead.id, input.ownerId),
    onSuccess: async () => {
      setAssignLead(null);
      setSnackbar({ message: 'Lead assigned.', severity: 'success' });
      await refreshLeads();
    },
    onError: (error: unknown) => showError(error, 'Unable to assign lead.'),
  });

  const followupMutation = useMutation({
    mutationFn: (input: { lead: LeadResponse; followUpAt: string; note?: string }) =>
      leadsApi.scheduleFollowup(input.lead.id, input.followUpAt, input.note),
    onSuccess: async () => {
      setFollowupLead(null);
      setSnackbar({ message: 'Follow-up scheduled.', severity: 'success' });
      await refreshLeads();
    },
    onError: (error: unknown) => showError(error, 'Unable to schedule follow-up.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (lead: LeadResponse) => leadsApi.remove(lead.id),
    onSuccess: async () => {
      setDeleteLead(null);
      setSnackbar({ message: 'Lead deleted.', severity: 'success' });
      await refreshLeads();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete lead.'),
  });

  const logCall = useMutation({
    mutationFn: (lead: LeadResponse) => leadsApi.logCall(lead.id),
    onSuccess: async () => {
      await refreshLeads();
    },
    onError: () => undefined,
  });

  const bulkMutation = useMutation({
    mutationFn: async () => {
      if (bulkKind === 'assign') {
        return bulkPool.length > 0
          ? leadsApi.bulkAssign({
              leadIds: selectedIds,
              roundRobinUserIds: bulkPool,
            })
          : leadsApi.bulkAssign({ leadIds: selectedIds, ownerId: bulkOwner || null });
      }
      if (bulkKind === 'status') {
        const target = stageById.get(bulkStageId);
        return leadsApi.bulkStatus({
          leadIds: selectedIds,
          stageId: bulkStageId,
          lostReason: target?.stageType === 'LOST' ? lostReason || undefined : undefined,
        });
      }
      if (bulkKind === 'followup') {
        return leadsApi.bulkFollowup({
          leadIds: selectedIds,
          followUpAt: new Date(bulkFollowupAt).toISOString(),
          note: bulkFollowupNote || undefined,
        });
      }
      return leadsApi.bulkDelete(selectedIds);
    },
    onSuccess: async (result) => {
      setBulkKind(null);
      setSelectedIds([]);
      setLostReason('');
      setSnackbar({
        message: `Done: ${result.succeeded} succeeded, ${result.skipped} skipped, ${result.failed} failed.`,
        severity: result.failed > 0 ? 'info' : 'success',
      });
      await refreshLeads();
    },
    onError: (error: unknown) => showError(error, 'Bulk action failed.'),
  });

  const handleStatusChange = (lead: LeadResponse, stageId: string) => {
    const target = stageById.get(stageId);
    if (!target || target.id === lead.stageId) {
      return;
    }
    if (target.stageType === 'LOST') {
      setLostPending({ lead, stageId });
      return;
    }
    setStatusPending({ lead, stageId });
  };

  const confirmStatusChange = async (note: string) => {
    if (!statusPending) {
      return;
    }
    const { lead, stageId } = statusPending;
    setStatusConfirming(true);
    try {
      await leadsApi.changeStage(lead.id, stageId);
      if (note) {
        await leadsApi.addNote(lead.id, note);
      }
      setStatusPending(null);
      setSnackbar({ message: 'Status updated.', severity: 'success' });
      await refreshLeads();
    } catch (error) {
      showError(error, 'Unable to change status.');
    } finally {
      setStatusConfirming(false);
    }
  };

  const exportBody = (leadIds?: string[]) => ({
    search: debouncedSearch || undefined,
    stageIds,
    sourceIds,
    campaignIds,
    assigneeIds: isEmployee ? [] : assigneeIds,
    includeUnassigned: isEmployee ? false : includeUnassigned,
    tab,
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
    importBatchId: importBatchId || undefined,
    leadIds,
  });

  const runExport = async (leadIds?: string[]) => {
    setExporting(true);
    try {
      const outcome = await leadsApi.exportLeads(exportBody(leadIds));
      if (outcome.blob) {
        const now = new Date();
        const datePart = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
        }).format(now);
        const timePart = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
        }).format(now).replace(':', '');
        downloadBlob(outcome.blob, `leads_export_${datePart}_${timePart}.xlsx`);
        setSnackbar({ message: 'Export downloaded.', severity: 'success' });
        return;
      }
      if (outcome.job) {
        setSnackbar({ message: 'Preparing your export in the background…', severity: 'info' });
        let job = outcome.job;
        for (let attempt = 0; attempt < 40 && job.status !== 'COMPLETED' && job.status !== 'FAILED'; attempt++) {
          await sleep(3000);
          job = await leadsApi.exportJob(job.id);
        }
        if (job.status === 'COMPLETED') {
          const blob = await leadsApi.exportJobDownload(job.id);
          downloadBlob(blob, `leads_export_${job.id}.xlsx`);
          setSnackbar({ message: 'Export is ready and downloaded.', severity: 'success' });
        } else {
          setSnackbar({ message: job.error || 'Export failed.', severity: 'error' });
        }
      }
    } catch (error) {
      showError(error, 'Unable to export leads.');
    } finally {
      setExporting(false);
    }
  };


  const selectAllResults = async () => {
    if (!leads.data) {
      return;
    }
    const ids: string[] = [];
    const total = leads.data.totalElements;
    let pageNumber = 0;
    while (ids.length < total && pageNumber < 200) {
      const pageResult = await leadsApi.list({ ...params, page: pageNumber, size: 100 });
      ids.push(...pageResult.items.map((lead) => lead.id));
      if (!pageResult.items.length) {
        break;
      }
      pageNumber++;
    }
    setSelectedIds(ids);
  };

  const hasActiveFilters = Boolean(debouncedSearch || stageIds.length || sourceIds.length
    || campaignIds.length || assigneeIds.length || includeUnassigned || datePreset || importBatchId);

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStageIds([]);
    setSourceIds([]);
    setCampaignIds([]);
    setAssigneeIds([]);
    setIncludeUnassigned(false);
    setDatePreset(null);
    setCustomFrom('');
    setCustomTo('');
    setImportBatchId('');
    setPage(0);
  };

  const changeSources = (next: string[]) => {
    setSourceIds(next);
    setPage(0);
    if (next.length > 0) {
      const allowedCampaigns = new Set(
        (campaigns.data ?? []).filter((c) => next.includes(c.sourceId)).map((c) => c.id),
      );
      setCampaignIds((prev) => prev.filter((id) => allowedCampaigns.has(id)));
    }
  };

  const toggleSort = (field: 'created' | 'name' | 'status') => {
    setSort((current) => {
      const asc = `${field}Asc`;
      const desc = `${field}Desc`;
      if (current === asc) return desc;
      return asc;
    });
    setPage(0);
  };

  const sortIndicator = (field: 'created' | 'name' | 'status') => {
    if (sort === `${field}Asc`) return ' ↑';
    if (sort === `${field}Desc`) return ' ↓';
    return '';
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace before managing leads.</Alert>;
  }
  if (!canReadLeads(role)) {
    return <Alert severity="info">Your role cannot view leads.</Alert>;
  }

  const items = leads.data?.items ?? [];
  const totalPages = leads.data?.totalPages ?? 0;
  const pageItemIds = items.map((lead) => lead.id);
  const pageSelected = pageItemIds.length > 0 && pageItemIds.every((id) => selectedIds.includes(id));
  const pageIndeterminate = !pageSelected && pageItemIds.some((id) => selectedIds.includes(id));
  const total = leads.data?.totalElements ?? 0;

  const togglePageSelection = (checked: boolean) => {
    setSelectedIds((prev) => {
      if (!checked) {
        return prev.filter((id) => !pageItemIds.includes(id));
      }
      return Array.from(new Set([...prev, ...pageItemIds]));
    });
  };

  const whatsappLink = (phone: string | null | undefined): string => {
    const digits = (phone ?? '').replace(/\D/g, '');
    const international = digits.startsWith('91') && digits.length === 12 ? digits : `91${digits.slice(-10)}`;
    return `https://wa.me/${international}`;
  };

  const copyValue = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setSnackbar({ message: 'Copied to clipboard.', severity: 'success' });
    } catch {
      setSnackbar({ message: value, severity: 'info' });
    }
  };

  const renderStatusPill = (lead: LeadResponse) => {
    const stage = stageById.get(lead.stageId);
    const stageType = lead.stageType ?? stage?.stageType ?? 'OPEN';
    const stageName = lead.stageName ?? stage?.name ?? 'Status';
    if (stageType === 'CONVERTED') {
      return <Chip label="Converted" size="small" color="success" />;
    }
    const mayChange = canUpdateLead(role, lead.ownerId === session?.userId);
    const pipelineStages = stageOptions.filter((option) => option.pipelineId === lead.pipelineId);
    const stageNameLower = stageName.trim().toLowerCase();
    const semanticStyle = stageType === 'LOST'
      ? { bgcolor: '#fee2e2', color: '#b91c1c' }
      : stageNameLower === 'new'
        ? { bgcolor: '#f3f4f6', color: '#374151' }
        : stageNameLower === 'prospect'
          ? { bgcolor: '#ede9fe', color: '#6d28d9' }
          : stageNameLower.includes('qualified')
            ? { bgcolor: '#dbeafe', color: '#1d4ed8' }
            : stageNameLower.includes('proposal') || stageNameLower.includes('quotation')
              ? { bgcolor: '#ffedd5', color: '#9a3412' }
              : stageNameLower.includes('negotiat')
                ? { bgcolor: '#fce7f3', color: '#9d174d' }
                : stageNameLower.includes('call') || stageNameLower.includes('contacted') || stageNameLower === 'rnr'
                  ? { bgcolor: '#fef3c7', color: '#92400e' }
                  : null;
    return (
      <Select
        size="small"
        aria-label={`Status for ${lead.name}`}
        value={lead.stageId}
        disabled={!mayChange || changeStage.isPending}
        onChange={(event) => handleStatusChange(lead, String(event.target.value))}
        sx={{
          borderRadius: 999,
          minWidth: 132,
          '& .MuiSelect-select': { py: 0.4, px: 1.5, borderRadius: 999, fontSize: 13, fontWeight: 600 },
          fontWeight: 600,
          ...(semanticStyle
            ? { ...semanticStyle, '& .MuiSelect-icon': { color: semanticStyle.color } }
            : stage?.color
              ? { bgcolor: stage.color }
              : { bgcolor: '#f3f4f6', color: '#374151', '& .MuiSelect-icon': { color: '#374151' } }),
        }}
      >
        {pipelineStages.map((option) => (
          <MenuItem key={option.id} value={option.id}>{option.name}</MenuItem>
        ))}
        {pipelineStages.length === 0 && <MenuItem value={lead.stageId}>{stageName}</MenuItem>}
      </Select>
    );
  };

  const openRowMenu = (lead: LeadResponse, anchor: HTMLElement) => {
    setMenuLead(lead);
    setMenuAnchor(anchor);
  };
  const closeRowMenu = () => {
    setMenuLead(null);
    setMenuAnchor(null);
  };

  const modalNow = () => {
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  };

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">Lead Management</Typography>
          <Typography color="text.secondary">Track and manage leads from all sources</Typography>
        </div>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
          {mayExport && (
            <Button variant="outlined" onClick={() => runExport()} disabled={exporting}>
              {exporting ? 'Exporting…' : 'Download All'}
            </Button>
          )}
          {mayImport && (
            <Button variant="outlined" onClick={() => setImportOpen(true)}>Bulk Import</Button>
          )}
          {mayCreate && (
            <Button variant="contained" onClick={() => setAddOpen(true)}>+ Add lead</Button>
          )}
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
          <TextField
            size="small"
            placeholder="Search by name, email or phone…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            inputProps={{ 'aria-label': 'Search leads' }}
            sx={{ flex: '1 1 260px', maxWidth: 380, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Box component="span" sx={{ color: 'text.secondary', fontSize: 15, lineHeight: 1 }}>⌕</Box>
                </InputAdornment>
              ),
              endAdornment: searchInput ? (
                <InputAdornment position="end">
                  <IconButton aria-label="Clear search" size="small" onClick={() => setSearchInput('')}>×</IconButton>
                </InputAdornment>
              ) : undefined,
            }}
          />
            <span>
              <Button
                variant="outlined"
                aria-label="All dates"
                onClick={(event) => setDateMenuAnchor(event.currentTarget)}
                sx={{ height: 36, px: 1.5, fontSize: 13, justifyContent: 'flex-start', borderRadius: 1, bgcolor: '#fff', ...(datePreset ? { bgcolor: '#eaf4ff', borderColor: 'primary.main', color: 'primary.main', fontWeight: 700 } : {}) }}
              >
                <Box component="span" sx={{ mr: 0.75, fontSize: 13, lineHeight: 1, color: 'text.secondary' }}>◷</Box>
                {range.label} ▾
              </Button>
              <Menu anchorEl={dateMenuAnchor} open={Boolean(dateMenuAnchor)} onClose={() => setDateMenuAnchor(null)}>
                {(Object.keys(DATE_PRESET_LABELS) as DatePreset[])
                  .filter((preset) => preset !== 'custom')
                  .map((preset) => (
                    <MenuItem
                      key={preset}
                      selected={datePreset === preset}
                      onClick={() => {
                        setDatePreset(preset);
                        setPage(0);
                        setDateMenuAnchor(null);
                      }}
                    >
                      {DATE_PRESET_LABELS[preset]}
                    </MenuItem>
                  ))}
                <MenuItem
                  selected={datePreset === 'custom'}
                  onClick={() => {
                    setDateMenuAnchor(null);
                    setCustomDraftFrom(customFrom);
                    setCustomDraftTo(customTo);
                    setCustomDialogOpen(true);
                  }}
                >
                  Custom range…
                </MenuItem>
                {datePreset && (
                  <MenuItem
                    onClick={() => {
                      setDatePreset(null);
                      setPage(0);
                      setDateMenuAnchor(null);
                    }}
                  >
                    All dates
                  </MenuItem>
                )}
              </Menu>
            </span>
            <MultiSelectFilter
              icon="◎"
              label="All sources"
              allLabel="All sources"
              options={(sources.data ?? []).filter((s) => s.active).map((s) => ({ id: s.id, label: s.name }))}
              selected={sourceIds}
              onChange={changeSources}
            />
            <MultiSelectFilter
              icon="⚑"
              label="All statuses"
              allLabel="All statuses"
              options={stageOptions.map((stage) => ({ id: stage.id, label: stage.label }))}
              selected={stageIds}
              onChange={(next) => { setStageIds(next); setPage(0); }}
            />
            <MultiSelectFilter
              icon="◉"
              label="All assignees"
              allLabel="All assignees"
              searchable
              options={memberOptions}
              selected={[
                ...assigneeIds,
                ...(includeUnassigned ? [UNASSIGNED_OPTION] : []),
              ]}
              onChange={(next) => {
                setAssigneeIds(next.filter((id) => id !== UNASSIGNED_OPTION));
                setIncludeUnassigned(next.includes(UNASSIGNED_OPTION));
                setPage(0);
              }}
            />
            <MultiSelectFilter
              icon="◔"
              label="All campaigns"
              allLabel="All campaigns"
              searchable
              options={campaignOptions}
              selected={campaignIds}
              onChange={(next) => { setCampaignIds(next); setPage(0); }}
            />
            {hasActiveFilters && (
              <Button color="primary" onClick={clearFilters}>Clear filters</Button>
            )}
      </Stack>
      {importBatchId && (
        <Stack direction="row" alignItems="center" spacing={1}>
          <Chip
            label="Imported leads (this batch)"
            onDelete={() => { setImportBatchId(''); setPage(0); }}
          />
        </Stack>
      )}

      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={1}>
        <Tabs
          value={tab}
          onChange={(_, value: LeadTab) => { setTab(value); setPage(0); }}
          aria-label="Lead quick tabs"
        >
          <Tab value="all" label="All" />
          <Tab value="unassigned" label={`Unassigned (${counts.data?.unassigned ?? 0})`} />
          <Tab value="untouched" label={`Untouched (${counts.data?.untouched ?? 0})`} />
          <Tab value="converted" label="Converted" />
          <Tab value="lost" label="Lost" />
        </Tabs>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
          <Box sx={{ display: 'flex', border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden', bgcolor: '#fff' }}>
            <Button
              size="small"
              onClick={() => setViewMode('table')}
              sx={{
                borderRadius: 0, px: 1.5, height: 34, fontSize: 13, textTransform: 'none',
                bgcolor: viewMode === 'table' ? '#eaf4ff' : 'transparent',
                color: viewMode === 'table' ? 'primary.main' : 'text.secondary', fontWeight: viewMode === 'table' ? 700 : 500,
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
                color: viewMode === 'board' ? 'primary.main' : 'text.secondary', fontWeight: viewMode === 'board' ? 700 : 500,
              }}
            >
              ▥ Board view
            </Button>
          </Box>
          <IconButton
            aria-label="Lead settings"
            title="Lead statuses"
            onClick={() => navigate('/settings/lead-statuses')}
            sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: '#fff', width: 36, height: 36, color: 'text.secondary', fontSize: 16 }}
          >
            ⚙
          </IconButton>
        </Stack>
      </Stack>

      {selectedIds.length > 0 && (
        <Paper sx={{ p: 1.5, bgcolor: 'action.selected' }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Typography fontWeight={700}>{selectedIds.length} selected</Typography>
            {mayAssign && <Button size="small" onClick={() => setBulkKind('assign')}>Assign to</Button>}
            <Button size="small" onClick={() => setBulkKind('status')}>Change status</Button>
            <Button size="small" onClick={() => { setBulkFollowupAt(modalNow()); setBulkKind('followup'); }}>Schedule follow-up</Button>
            {mayExport && <Button size="small" disabled={exporting} onClick={() => runExport(selectedIds)}>Export selected</Button>}
            {mayDelete && <Button size="small" color="error" onClick={() => setBulkKind('delete')}>Delete</Button>}
            <Button size="small" onClick={() => setSelectedIds([])}>Clear selection</Button>
          </Stack>
        </Paper>
      )}

      {viewMode === 'board' && (
        <Box>
          {boardLeads.isLoading && <LoadingView label="Loading leads…" />}
          {boardLeads.isError && <ErrorView message="Unable to load leads." onRetry={() => boardLeads.refetch()} />}
          {boardLeads.data && (
            <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ overflowX: 'auto', pb: 1 }}>
              {boardStages.map((stage) => {
                const columnLeads = boardLeadItems.filter((lead) => lead.stageId === stage.id);
                return (
                  <Paper key={stage.id} variant="outlined" sx={{ minWidth: 240, flex: '1 0 240px', p: 1.5, bgcolor: '#f9fafb', borderRadius: 2 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{stage.name}</Typography>
                      <Chip size="small" label={columnLeads.length} sx={{ bgcolor: '#fff' }} />
                    </Stack>
                    <Stack spacing={1} sx={{ mt: 1.5 }}>
                      {columnLeads.map((lead) => (
                        <Paper
                          key={lead.id}
                          variant="outlined"
                          sx={{ p: 1.5, bgcolor: '#fff', borderRadius: 2, cursor: 'pointer' }}
                          onClick={() => navigate(`/leads/${lead.id}`)}
                        >
                          <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: '#2563eb' }}>{lead.name}</Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {lead.sourceName ?? 'Unknown source'}{lead.ownerName ? ` · ${lead.ownerName}` : ''}
                          </Typography>
                          {lead.phone && (
                            <Typography variant="caption" color="text.secondary" display="block">{lead.phone}</Typography>
                          )}
                          <Box sx={{ mt: 1 }} onClick={(event) => event.stopPropagation()}>
                            {renderStatusPill(lead)}
                          </Box>
                        </Paper>
                      ))}
                      {columnLeads.length === 0 && (
                        <Typography variant="caption" color="text.secondary" sx={{ p: 1 }}>No leads</Typography>
                      )}
                    </Stack>
                  </Paper>
                );
              })}
              {boardStages.length === 0 && <Typography color="text.secondary">No pipeline stages available.</Typography>}
            </Stack>
          )}
        </Box>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', display: viewMode === 'board' ? 'none' : 'block' }}>
        <TableContainer sx={{ maxHeight: 720 }}>
          {leads.isLoading && <LoadingView label="Loading leads…" />}
          {leads.isError && <ErrorView message="Unable to load leads." onRetry={() => leads.refetch()} />}
          {leads.data && items.length === 0 && !leads.isLoading && (
            <Box sx={{ p: 2 }}>
              <EmptyState
                title="No leads found"
                description={hasActiveFilters ? 'Try a different search or filter.' : 'Create a lead to get started.'}
                action={hasActiveFilters
                  ? <Button variant="outlined" onClick={clearFilters}>Clear filters</Button>
                  : mayCreate ? <Button variant="contained" onClick={() => setAddOpen(true)}>+ Add lead</Button> : undefined}
              />
            </Box>
          )}
          {items.length > 0 && (
            <Table aria-label="Leads" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox
                      aria-label="Select this page"
                      checked={pageSelected}
                      indeterminate={pageIndeterminate}
                      onChange={(event) => togglePageSelection(event.target.checked)}
                    />
                  </TableCell>
                  <TableCell>
                    <Button size="small" onClick={() => toggleSort('name')} sx={{ textTransform: 'none', color: 'inherit', p: 0 }}>
                      Lead{sortIndicator('name')}
                    </Button>
                  </TableCell>
                  <TableCell>Client</TableCell>
                  <TableCell>Source</TableCell>
                  <TableCell>
                    Assigned To
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ fontWeight: 400 }}>
                      Next Follow-up
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Button size="small" onClick={() => toggleSort('created')} sx={{ textTransform: 'none', color: 'inherit', p: 0 }}>
                      Created At{sortIndicator('created')}
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button size="small" onClick={() => toggleSort('status')} sx={{ textTransform: 'none', color: 'inherit', p: 0 }}>
                      Status{sortIndicator('status')}
                    </Button>
                  </TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((lead) => {
                  const overdue = lead.nextFollowupAt && new Date(lead.nextFollowupAt).getTime() < renderNow;
                  return (
                    <TableRow key={lead.id} hover selected={selectedIds.includes(lead.id)}>
                      <TableCell padding="checkbox">
                        <Checkbox
                          aria-label={`Select ${lead.name}`}
                          inputProps={{ 'aria-label': `Select ${lead.name}` }}
                          checked={selectedIds.includes(lead.id)}
                          onChange={(event) => setSelectedIds((prev) => event.target.checked
                            ? [...prev, lead.id]
                            : prev.filter((id) => id !== lead.id))}
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="text"
                          onClick={() => navigate(`/leads/${lead.id}`)}
                          sx={{ textTransform: 'none', justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb' }}
                        >
                          {lead.name}
                        </Button>
                        {lead.company && (
                          <Typography variant="caption" color="text.secondary" display="block">
                            {lead.company}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Stack spacing={0.25}>
                          {lead.email && (
                            <Button
                              size="small"
                              variant="text"
                              onClick={() => copyValue(lead.email!)}
                              sx={{ justifyContent: 'flex-start', textTransform: 'none', p: 0, minWidth: 0, color: '#374151', fontWeight: 400, fontSize: 13 }}
                            >
                              ✉ {lead.email}
                            </Button>
                          )}
                          {lead.phone && (
                            <Button
                              size="small"
                              variant="text"
                              onClick={() => copyValue(lead.phone!)}
                              sx={{ justifyContent: 'flex-start', textTransform: 'none', p: 0, minWidth: 0, color: '#374151', fontWeight: 400, fontSize: 13 }}
                            >
                              ☎ {lead.phone}
                            </Button>
                          )}
                          {!lead.email && !lead.phone && <Typography color="text.secondary">—</Typography>}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Stack spacing={0.25}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            <Box
                              component="span"
                              sx={{
                                fontWeight: 800, fontSize: 11, minWidth: 18, textAlign: 'center',
                                color: /whatsapp/i.test(lead.sourceName ?? '') ? '#16a085'
                                  : /facebook/i.test(lead.sourceName ?? '') ? '#1877f2'
                                    : /instagram/i.test(lead.sourceName ?? '') ? '#e1306c'
                                      : /linkedin/i.test(lead.sourceName ?? '') ? '#0a66c2'
                                        : /google/i.test(lead.sourceName ?? '') ? '#4285f4' : '#6b7280',
                              }}
                            >
                              {sourceBadge(lead.sourceName)}
                            </Box>
                            <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#374151', whiteSpace: 'nowrap' }}>
                              {lead.sourceName ?? 'Unknown source'}
                            </Typography>
                          </Box>
                          {lead.campaignName && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              title={lead.campaignName}
                              sx={{
                                display: 'block', maxWidth: 220, overflow: 'hidden',
                                textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                              }}
                            >
                              {lead.campaignName}
                            </Typography>
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Stack spacing={0.25}>
                          {lead.ownerId ? (
                            <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#374151', whiteSpace: 'nowrap' }}>{lead.ownerName ?? '—'}</Typography>
                          ) : (
                            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Unassigned</Typography>
                          )}
                          {lead.nextFollowupAt && (
                            <Typography
                              variant="caption"
                              sx={{ color: overdue ? 'error.main' : 'text.secondary', fontWeight: overdue ? 700 : 400, fontSize: 12, whiteSpace: 'nowrap' }}
                            >
                              ◷ {formatFollowup(lead.nextFollowupAt)}{overdue ? ' (overdue)' : ''}
                            </Typography>
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: 13, color: '#374151', whiteSpace: 'nowrap' }}>{formatDateIst(lead.createdAt)}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                          {formatTimeIst(lead.createdAt)}
                        </Typography>
                      </TableCell>
                      <TableCell>{renderStatusPill(lead)}</TableCell>
                      <TableCell>
                        <IconButton
                          aria-label={`Actions for ${lead.name}`}
                          onClick={(event) => openRowMenu(lead, event.currentTarget)}
                        >
                          ⋮
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Paper>

      {leads.data && pageSelected && total > items.length && (
        <Box>
          <Button size="small" onClick={selectAllResults}>
            Select all {total} results
          </Button>
        </Box>
      )}

      {leads.data && total > 0 && viewMode !== 'board' && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            Showing {page * pageSize + 1}–{Math.min(total, (page + 1) * pageSize)} of {total} leads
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
          <Button aria-label="Previous page" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>‹</Button>
          {pageNumbers.map((pageNumber, index) => (
            <Box key={pageNumber} sx={{ display: 'contents' }}>
              {index > 0 && pageNumbers[index - 1] !== undefined && pageNumber - pageNumbers[index - 1]! > 1 && (
                <Typography color="text.secondary">…</Typography>
              )}
              <Button
                aria-label={`Page ${pageNumber + 1}`}
                variant={pageNumber === page ? 'contained' : 'text'}
                size="small"
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber + 1}
              </Button>
            </Box>
          ))}
          <Button aria-label="Next page" disabled={page >= totalPages - 1} onClick={() => setPage((value) => value + 1)}>›</Button>
          <Button aria-label="Last page" disabled={page >= totalPages - 1} onClick={() => setPage(totalPages - 1)}>»</Button>
        </Stack>
      )}

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor && menuLead)} onClose={closeRowMenu}>
        {menuLead && (
          <>
            <MenuItem onClick={() => { setDrawerLead(menuLead); closeRowMenu(); }}>Open lead</MenuItem>
            <MenuItem onClick={() => { closeRowMenu(); navigate(`/leads/${menuLead.id}`); }}>Open full page</MenuItem>
            {canUpdateLead(role, menuLead.ownerId === session?.userId) && (
              <MenuItem onClick={() => { setEditLead(menuLead); closeRowMenu(); }}>Edit lead</MenuItem>
            )}
            {mayAssign && (
              <MenuItem onClick={() => { setAssignValue(menuLead.ownerId ?? ''); setAssignLead(menuLead); closeRowMenu(); }}>
                Assign to
              </MenuItem>
            )}
            {canUpdateLead(role, menuLead.ownerId === session?.userId) && (
              <MenuItem onClick={() => { setFollowupAt(modalNow()); setFollowupNote(''); setFollowupLead(menuLead); closeRowMenu(); }}>
                Schedule follow-up
              </MenuItem>
            )}
            {menuLead.phone && (
              <>
                <MenuItem
                  component="a"
                  href={`tel:${menuLead.phone}`}
                  onClick={() => { logCall.mutate(menuLead); closeRowMenu(); }}
                >
                  Call
                </MenuItem>
                <MenuItem component="a" href={whatsappLink(menuLead.phone)} target="_blank" rel="noreferrer" onClick={closeRowMenu}>
                  WhatsApp
                </MenuItem>
              </>
            )}
            {mayDelete && (
              <MenuItem sx={{ color: 'error.main' }} onClick={() => { setDeleteLead(menuLead); closeRowMenu(); }}>
                Delete lead
              </MenuItem>
            )}
          </>
        )}
      </Menu>

      <Drawer anchor="right" open={Boolean(drawerLead)} onClose={() => setDrawerLead(null)}>
        <Box sx={{ width: 360, p: 2 }}>
          {drawerLead && (
            <Stack spacing={2}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                <Typography variant="h6">{drawerLead.name}</Typography>
                <IconButton aria-label="Close lead panel" onClick={() => setDrawerLead(null)}>×</IconButton>
              </Stack>
              <Stack spacing={0.5}>
                <Typography variant="body2"><strong>Phone:</strong> {drawerLead.phone ?? '—'}</Typography>
                <Typography variant="body2"><strong>Email:</strong> {drawerLead.email ?? '—'}</Typography>
                <Typography variant="body2"><strong>Company:</strong> {drawerLead.company ?? '—'}</Typography>
                <Typography variant="body2"><strong>Source:</strong> {drawerLead.sourceName ?? '—'}</Typography>
                <Typography variant="body2"><strong>Campaign:</strong> {drawerLead.campaignName ?? '—'}</Typography>
                <Typography variant="body2"><strong>Status:</strong> {drawerLead.stageName ?? '—'}</Typography>
                <Typography variant="body2"><strong>Assigned to:</strong> {drawerLead.ownerName ?? 'Unassigned'}</Typography>
                <Typography variant="body2"><strong>Next follow-up:</strong> {drawerLead.nextFollowupAt ? formatFollowup(drawerLead.nextFollowupAt) : '—'}</Typography>
                <Typography variant="body2"><strong>Priority:</strong> {drawerLead.priority ?? 'MEDIUM'}</Typography>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                <Button variant="contained" size="small" onClick={() => { setDrawerLead(null); navigate(`/leads/${drawerLead.id}`); }}>
                  Open full page
                </Button>
                {drawerLead.phone && (
                  <>
                    <Button
                      component="a"
                      href={`tel:${drawerLead.phone}`}
                      size="small"
                      variant="outlined"
                      onClick={() => logCall.mutate(drawerLead)}
                    >
                      Call
                    </Button>
                    <Button component="a" href={whatsappLink(drawerLead.phone)} target="_blank" rel="noreferrer" size="small" variant="outlined">
                      WhatsApp
                    </Button>
                  </>
                )}
              </Stack>
              <div>
                <Typography variant="subtitle2" gutterBottom>Recent activity</Typography>
                {drawerActivities.isLoading && <LoadingView label="Loading activity…" />}
                {drawerActivities.data && drawerActivities.data.length === 0 && (
                  <Typography variant="body2" color="text.secondary">No activity yet.</Typography>
                )}
                {drawerActivities.data && drawerActivities.data.length > 0 && (
                  <List dense aria-label="Lead activity panel">
                    {drawerActivities.data.slice(0, 10).map((activity) => (
                      <ListItem key={activity.id} divider alignItems="flex-start">
                        <ListItemText
                          primary={activity.message ?? activity.action}
                          secondary={formatFollowup(activity.createdAt)}
                        />
                      </ListItem>
                    ))}
                  </List>
                )}
              </div>
            </Stack>
          )}
        </Box>
      </Drawer>

      <Dialog open={customDialogOpen} onClose={() => setCustomDialogOpen(false)}>
        <DialogTitle>Custom date range</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
            <TextField
              label="From date"
              type="date"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={customDraftFrom}
              onChange={(event) => setCustomDraftFrom(event.target.value)}
            />
            <TextField
              label="To date"
              type="date"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={customDraftTo}
              onChange={(event) => setCustomDraftTo(event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCustomDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!customDraftFrom || !customDraftTo}
            onClick={() => {
              setCustomFrom(customDraftFrom);
              setCustomTo(customDraftTo);
              setDatePreset('custom');
              setPage(0);
              setCustomDialogOpen(false);
            }}
          >
            Apply
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(lostPending)} onClose={() => setLostPending(null)}>
        <DialogTitle>Mark as Lost</DialogTitle>
        <DialogContent>
          <Typography variant="body2" gutterBottom>A reason is required when moving a lead to Lost.</Typography>
          <TextField
            label="Lost reason"
            fullWidth
            multiline
            minRows={2}
            value={lostReason}
            onChange={(event) => setLostReason(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setLostPending(null); setLostReason(''); }}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            disabled={!lostReason.trim()}
            onClick={() => {
              if (lostPending) {
                changeStage.mutate({ lead: lostPending.lead, stageId: lostPending.stageId, lostReason: lostReason.trim() });
              }
              setLostPending(null);
              setLostReason('');
            }}
          >
            Mark Lost
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(assignLead)} onClose={() => setAssignLead(null)}>
        <DialogTitle>Assign to</DialogTitle>
        <DialogContent>
          <TextField
            select
            label="Employee"
            fullWidth
            value={assignValue}
            onChange={(event) => setAssignValue(event.target.value)}
            sx={{ mt: 1, minWidth: 260 }}
          >
            <MenuItem value="">Unassigned</MenuItem>
            {(members.data ?? []).map((member) => (
              <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAssignLead(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={assignMutation.isPending}
            onClick={() => assignLead && assignMutation.mutate({ lead: assignLead, ownerId: assignValue || null })}
          >
            Assign
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(followupLead)} onClose={() => setFollowupLead(null)}>
        <DialogTitle>Schedule follow-up</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
            <TextField
              label="Follow-up date and time"
              type="datetime-local"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={followupAt}
              onChange={(event) => setFollowupAt(event.target.value)}
            />
            <TextField
              label="Note"
              fullWidth
              multiline
              minRows={2}
              value={followupNote}
              onChange={(event) => setFollowupNote(event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFollowupLead(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!followupAt || followupMutation.isPending}
            onClick={() => followupLead && followupMutation.mutate({
              lead: followupLead, followUpAt: new Date(followupAt).toISOString(), note: followupNote || undefined,
            })}
          >
            Schedule
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteLead)} onClose={() => setDeleteLead(null)}>
        <DialogTitle>Delete lead?</DialogTitle>
        <DialogContent>
          <Typography>
            This soft-deletes {deleteLead?.name}. The record and activity history remain available for audit.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteLead(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={deleteMutation.isPending}
            onClick={() => deleteLead && deleteMutation.mutate(deleteLead)}
          >
            Delete lead
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={bulkKind === 'assign'} onClose={() => setBulkKind(null)}>
        <DialogTitle>Assign {selectedIds.length} leads</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
            <TextField
              select
              label="Assign all to"
              fullWidth
              value={bulkPool.length > 0 ? '__pool__' : bulkOwner}
              onChange={(event) => {
                if (event.target.value === '__pool__') {
                  setBulkOwner('');
                } else {
                  setBulkOwner(event.target.value);
                  setBulkPool([]);
                }
              }}
            >
              <MenuItem value="">Unassigned</MenuItem>
              <MenuItem value="__pool__">Round robin among selected employees</MenuItem>
              {(members.data ?? []).map((member) => (
                <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
              ))}
            </TextField>
            {bulkPool.length > 0 || bulkOwner === '' && (
              <Box>
                <Typography variant="body2" gutterBottom>Round-robin pool:</Typography>
                {(members.data ?? []).map((member) => (
                  <FormControlLabel
                    key={member.userId}
                    control={(
                      <Checkbox
                        checked={bulkPool.includes(member.userId)}
                        onChange={(event) => {
                          setBulkOwner('__pool__');
                          setBulkPool((prev) => event.target.checked
                            ? [...prev, member.userId]
                            : prev.filter((id) => id !== member.userId));
                        }}
                      />
                    )}
                    label={member.fullName}
                  />
                ))}
                {bulkPool.length === 0 && bulkIsPool && (
                  <Typography variant="caption" color="text.secondary">Select at least one employee.</Typography>
                )}
              </Box>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkKind(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={bulkMutation.isPending || (bulkIsPool && bulkPool.length === 0)}
            onClick={() => bulkMutation.mutate()}
          >
            Assign
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={bulkKind === 'status'} onClose={() => setBulkKind(null)}>
        <DialogTitle>Change status for {selectedIds.length} leads</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
            <TextField
              select
              label="New status"
              fullWidth
              value={bulkStageId}
              onChange={(event) => setBulkStageId(event.target.value)}
            >
              {stageOptions.map((stage) => (
                <MenuItem key={stage.id} value={stage.id}>{stage.label}</MenuItem>
              ))}
            </TextField>
            {stageById.get(bulkStageId)?.stageType === 'LOST' && (
              <TextField
                label="Lost reason"
                fullWidth
                multiline
                minRows={2}
                value={lostReason}
                onChange={(event) => setLostReason(event.target.value)}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkKind(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!bulkStageId || bulkMutation.isPending
              || (stageById.get(bulkStageId)?.stageType === 'LOST' && !lostReason.trim())}
            onClick={() => bulkMutation.mutate()}
          >
            Change status
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={bulkKind === 'followup'} onClose={() => setBulkKind(null)}>
        <DialogTitle>Schedule follow-up for {selectedIds.length} leads</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
            <TextField
              label="Follow-up date and time"
              type="datetime-local"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={bulkFollowupAt}
              onChange={(event) => setBulkFollowupAt(event.target.value)}
            />
            <TextField
              label="Note"
              fullWidth
              multiline
              minRows={2}
              value={bulkFollowupNote}
              onChange={(event) => setBulkFollowupNote(event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkKind(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!bulkFollowupAt || bulkMutation.isPending}
            onClick={() => bulkMutation.mutate()}
          >
            Schedule
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={bulkKind === 'delete'} onClose={() => setBulkKind(null)}>
        <DialogTitle>Delete {selectedIds.length} leads?</DialogTitle>
        <DialogContent>
          <Typography>Selected leads will be soft-deleted and remain available for audit.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkKind(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={bulkMutation.isPending} onClick={() => bulkMutation.mutate()}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {addOpen && (
      <LeadFormDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        pipelines={pipelines.data ?? []}
        sources={sources.data ?? []}
        members={members.data ?? []}
        onSaved={async () => {
          setAddOpen(false);
          setPage(0);
          setSnackbar({ message: 'Lead added.', severity: 'success' });
          await refreshLeads();
        }}
        onError={(message) => setSnackbar({ message, severity: 'error' })}
      />
      )}

      {editLead && (
      <LeadFormDialog
        open={Boolean(editLead)}
        onClose={() => setEditLead(null)}
        lead={editLead}
        pipelines={pipelines.data ?? []}
        sources={sources.data ?? []}
        members={members.data ?? []}
        onSaved={async () => {
          setEditLead(null);
          setSnackbar({ message: 'Lead updated.', severity: 'success' });
          await refreshLeads();
        }}
        onError={(message) => setSnackbar({ message, severity: 'error' })}
      />
      )}

      <BulkImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        members={members.data ?? []}
        canImportAnyway={role === 'OWNER' || role === 'ADMIN'}
        onImported={async () => {
          await refreshLeads();
        }}
      />

      <ChangeStatusDialog
        open={Boolean(statusPending)}
        oldStatus={statusPending
          ? (stageById.get(statusPending.lead.stageId)?.name ?? statusPending.lead.stageName ?? 'Status')
          : ''}
        newStatus={statusPending ? (stageById.get(statusPending.stageId)?.name ?? '') : ''}
        confirming={statusConfirming}
        onClose={() => setStatusPending(null)}
        onConfirm={(note) => { void confirmStatusChange(note); }}
      />

      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={6000}
        onClose={() => setSnackbar(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {snackbar ? (
          <Alert severity={snackbar.severity} onClose={() => setSnackbar(null)}>
            {snackbar.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  );
}
