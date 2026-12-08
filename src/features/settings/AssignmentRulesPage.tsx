import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { assignmentRulesApi, campaignsApi, sourcesApi } from '../../lib/api/lookups';
import { membersApi } from '../../lib/api/members';
import type {
  AssignmentRuleRequest,
  AssignmentRuleResponse,
  MemberResponse,
} from '../../lib/api/types';
import { canManageSettings } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

interface PoolMemberDraft {
  userId: string;
  weight: number;
}

export function AssignmentRulesPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageSettings(role);
  const queryClient = useQueryClient();

  const [localOrder, setLocalOrder] = useState<AssignmentRuleResponse[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentRuleResponse | null>(null);
  const [name, setName] = useState('');
  const [priority, setPriority] = useState('10');
  const [isDefault, setIsDefault] = useState(false);
  const [active, setActive] = useState(true);
  const [sourceId, setSourceId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [requireCheckedIn, setRequireCheckedIn] = useState(false);
  const [withinWorkingHours, setWithinWorkingHours] = useState(false);
  const [maxUntouched, setMaxUntouched] = useState('');
  const [skipOnLeave, setSkipOnLeave] = useState(true);
  const [fallbackMode, setFallbackMode] = useState('UNASSIGNED');
  const [fallbackUserId, setFallbackUserId] = useState('');
  const [pool, setPool] = useState<PoolMemberDraft[]>([]);
  const [poolPick, setPoolPick] = useState('');
  const [testSourceId, setTestSourceId] = useState('');
  const [testCampaignId, setTestCampaignId] = useState('');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const rulesQuery = useQuery<AssignmentRuleResponse[]>({
    queryKey: queryKeys.assignmentRules(tenantId),
    queryFn: assignmentRulesApi.list,
    enabled: Boolean(tenantId) && mayManage,
  });

  const rules = localOrder.length > 0 ? localOrder : (rulesQuery.data ?? []);

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });

  const sources = useQuery({
    queryKey: queryKeys.sources(tenantId),
    queryFn: sourcesApi.list,
    enabled: Boolean(tenantId),
  });

  const campaigns = useQuery({
    queryKey: queryKeys.campaigns(tenantId, sourceId || undefined),
    queryFn: () => campaignsApi.list(sourceId || undefined),
    enabled: Boolean(tenantId),
  });

  const testCampaigns = useQuery({
    queryKey: queryKeys.campaigns(tenantId, testSourceId || undefined),
    queryFn: () => campaignsApi.list(testSourceId || undefined),
    enabled: Boolean(tenantId),
  });

  const memberName = (userId: string | null | undefined): string => {
    if (!userId) {
      return '—';
    }
    return (members.data ?? []).find((member) => member.userId === userId)?.fullName ?? userId;
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.assignmentRules(tenantId) });
    await rulesQuery.refetch();
  };

  const toRequest = (input: Partial<AssignmentRuleResponse> & { poolOverride?: PoolMemberDraft[] }): AssignmentRuleRequest | null => {
    if (!input.name) {
      return null;
    }
    return {
      name: input.name,
      priority: input.priority,
      defaultRule: input.defaultRule,
      active: input.active,
      sourceId: input.sourceId ?? null,
      campaignId: input.campaignId ?? null,
      requireCheckedIn: input.requireCheckedIn,
      withinWorkingHours: input.withinWorkingHours,
      maxUntouched: input.maxUntouched,
      skipOnLeave: input.skipOnLeave,
      fallbackMode: input.fallbackMode ?? 'UNASSIGNED',
      fallbackUserId: input.fallbackMode === 'MANAGER' ? (input.fallbackUserId ?? null) : null,
      members: (input.poolOverride ?? []).map((member) => ({
        userId: member.userId,
        weight: member.weight,
      })),
    };
  };

  const save = useMutation({
    mutationFn: async () => {
      const body = toRequest({
        name: name.trim(),
        priority: priority ? Number(priority) : undefined,
        defaultRule: isDefault,
        active,
        sourceId: sourceId || null,
        campaignId: campaignId || null,
        requireCheckedIn,
        withinWorkingHours,
        maxUntouched: maxUntouched === '' ? null : Number(maxUntouched),
        skipOnLeave,
        fallbackMode,
        fallbackUserId: fallbackUserId || null,
        poolOverride: pool,
      });
      if (!body) {
        throw new Error('Rule name is required.');
      }
      return editing ? assignmentRulesApi.update(editing.id, body) : assignmentRulesApi.create(body);
    },
    onSuccess: async () => {
      setDialogOpen(false);
      setLocalOrder([]);
      setSnackbar(editing ? 'Assignment rule updated.' : 'Assignment rule created.');
      await invalidate();
    },
    onError: (error: unknown) => {
      setSnackbar(error instanceof ApiError ? error.message : 'Unable to save assignment rule.');
    },
  });

  const reorder = useMutation({
    mutationFn: (orderedIds: string[]) => assignmentRulesApi.reorder(orderedIds),
    onSuccess: async () => {
      setSnackbar('Rule order updated.');
      await invalidate();
    },
    onError: (error: unknown) => {
      setSnackbar(error instanceof ApiError ? error.message : 'Unable to reorder rules.');
      setDragIndex(null);
      setLocalOrder([]);
      rulesQuery.refetch();
    },
  });

  const toggleActive = useMutation({
    mutationFn: (rule: AssignmentRuleResponse) => {
      const body = toRequest({
        ...rule,
        active: !rule.active,
        poolOverride: rule.members.map((member) => ({ userId: member.userId, weight: member.weight })),
      });
      if (!body) {
        throw new Error('Invalid rule.');
      }
      return assignmentRulesApi.update(rule.id, body);
    },
    onSuccess: async () => { setLocalOrder([]); await invalidate(); },
    onError: (error: unknown) => {
      setSnackbar(error instanceof ApiError ? error.message : 'Unable to update rule.');
    },
  });

  const test = useMutation({
    mutationFn: () => assignmentRulesApi.test(testSourceId || null, testCampaignId || null),
    onSuccess: (result) => setTestResult(result.reason),
    onError: (error: unknown) => {
      setTestResult(error instanceof ApiError ? error.message : 'Test failed.');
    },
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPriority(String((rules.length + 1) * 10));
    setIsDefault(rules.length === 0);
    setActive(true);
    setSourceId('');
    setCampaignId('');
    setRequireCheckedIn(false);
    setWithinWorkingHours(false);
    setMaxUntouched('');
    setSkipOnLeave(true);
    setFallbackMode('UNASSIGNED');
    setFallbackUserId('');
    setPool([]);
    setPoolPick('');
    setDialogOpen(true);
  };

  const openEdit = (rule: AssignmentRuleResponse) => {
    setEditing(rule);
    setName(rule.name);
    setPriority(String(rule.priority));
    setIsDefault(rule.defaultRule);
    setActive(rule.active);
    setSourceId(rule.sourceId ?? '');
    setCampaignId(rule.campaignId ?? '');
    setRequireCheckedIn(rule.requireCheckedIn);
    setWithinWorkingHours(rule.withinWorkingHours);
    setMaxUntouched(rule.maxUntouched === null ? '' : String(rule.maxUntouched));
    setSkipOnLeave(rule.skipOnLeave);
    setFallbackMode(rule.fallbackMode);
    setFallbackUserId(rule.fallbackUserId ?? '');
    setPool(rule.members.map((member) => ({ userId: member.userId, weight: member.weight })));
    setPoolPick('');
    setDialogOpen(true);
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    const next = [...rules];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved!);
    setLocalOrder(next);
    setDragIndex(null);
    reorder.mutate(next.map((rule) => rule.id));
  };

  const movePoolMember = (index: number, direction: -1 | 1) => {
    setPool((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) {
        return prev;
      }
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      return next;
    });
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace before managing assignment rules.</Alert>;
  }
  if (!mayManage) {
    return <Alert severity="info">Only Admins can manage assignment rules.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        <div>
          <Typography variant="h4" component="h1">Assignment Rules</Typography>
          <Typography color="text.secondary">
            Round-robin rules are checked in priority order. Drag rules to change priority.
            A rule with no source/campaign condition marked Default catches everything else.
          </Typography>
        </div>
        <Button variant="contained" onClick={openCreate}>+ New rule</Button>
      </Stack>

      {rulesQuery.isLoading && <LoadingView label="Loading assignment rules…" />}
      {rulesQuery.isError && <ErrorView message="Unable to load assignment rules." onRetry={() => rulesQuery.refetch()} />}
      {rulesQuery.data?.length === 0 && (
        <EmptyState title="No assignment rules" description="Create a default rule to auto-assign new leads round-robin." />
      )}

      <Stack spacing={1.5}>
        {rules.map((rule, index) => (
          <Paper
            key={rule.id}
            sx={{ p: 2 }}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => handleDrop(index)}
            onDragEnd={() => setDragIndex(null)}
          >
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
              <Typography aria-label="Drag to reorder" sx={{ cursor: 'grab', color: 'text.secondary', userSelect: 'none' }}>⠿</Typography>
              <Box sx={{ flexGrow: 1 }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap' }}>
                  <Typography fontWeight={700}>{rule.name}</Typography>
                  {rule.defaultRule && <Chip size="small" label="Default" color="primary" />}
                  <Chip size="small" variant="outlined" label={`Priority ${rule.priority}`} />
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {rule.sourceName ? `Source: ${rule.sourceName}` : 'All sources'}
                  {rule.campaignName ? ` · Campaign: ${rule.campaignName}` : ''}
                  {' · '}Pool of {rule.members.length}:{' '}
                  {rule.members.map((member) => member.userName ?? memberName(member.userId)).join(', ') || 'none'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Last assigned to: {memberName(rule.lastUserId)}
                </Typography>
              </Box>
              <FormControlLabel
                control={(
                  <Switch
                    checked={rule.active}
                    disabled={toggleActive.isPending}
                    onChange={() => toggleActive.mutate(rule)}
                    inputProps={{ 'aria-label': 'Rule active' }}
                  />
                )}
                label="Active"
              />
              <Button size="small" onClick={() => openEdit(rule)}>Edit</Button>
            </Stack>
          </Paper>
        ))}
      </Stack>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" component="h2" gutterBottom>Test a rule</Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Enter a sample source and campaign to see which rule and person would be chosen — no lead is created.
        </Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }}>
          <TextField
            select
            label="Source"
            value={testSourceId}
            onChange={(event) => { setTestSourceId(event.target.value); setTestCampaignId(''); }}
            sx={{ minWidth: 220 }}
          >
            <MenuItem value="">All sources</MenuItem>
            {(sources.data ?? []).map((source) => (
              <MenuItem key={source.id} value={source.id}>{source.name}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Campaign"
            value={testCampaignId}
            onChange={(event) => setTestCampaignId(event.target.value)}
            sx={{ minWidth: 220 }}
          >
            <MenuItem value="">All campaigns</MenuItem>
            {(testCampaigns.data ?? []).map((campaign) => (
              <MenuItem key={campaign.id} value={campaign.id}>{campaign.name}</MenuItem>
            ))}
          </TextField>
          <Button variant="outlined" disabled={test.isPending} onClick={() => test.mutate()}>
            {test.isPending ? 'Testing…' : 'Test'}
          </Button>
        </Stack>
        {testResult && <Alert severity="info" sx={{ mt: 2 }}>{testResult}</Alert>}
      </Paper>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{editing ? 'Edit assignment rule' : 'New assignment rule'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Name" fullWidth value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Ofin global" />
            <Stack direction="row" spacing={2}>
              <TextField label="Priority" type="number" value={priority} onChange={(event) => setPriority(event.target.value)} sx={{ width: 140 }} inputProps={{ min: 1 }} />
              <FormControlLabel
                control={<Switch checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} />}
                label="Default rule"
              />
              <FormControlLabel
                control={<Switch checked={active} onChange={(event) => setActive(event.target.checked)} />}
                label="Active"
              />
            </Stack>
            <TextField
              select
              label="Source condition (optional)"
              fullWidth
              value={sourceId}
              onChange={(event) => { setSourceId(event.target.value); setCampaignId(''); }}
            >
              <MenuItem value="">Any source</MenuItem>
              {(sources.data ?? []).map((source) => (
                <MenuItem key={source.id} value={source.id}>{source.name}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Campaign condition (optional)"
              fullWidth
              value={campaignId}
              onChange={(event) => setCampaignId(event.target.value)}
            >
              <MenuItem value="">Any campaign</MenuItem>
              {(campaigns.data ?? []).map((campaign) => (
                <MenuItem key={campaign.id} value={campaign.id}>{campaign.name}</MenuItem>
              ))}
            </TextField>

            <div>
              <Typography variant="subtitle2" gutterBottom>Pool (in order)</Typography>
              <Stack spacing={1}>
                {pool.map((member, index) => (
                  <Stack key={member.userId} direction="row" spacing={1} alignItems="center">
                    <Typography sx={{ flexGrow: 1 }}>{memberName(member.userId)}</Typography>
                    <TextField
                      label="Weight"
                      type="number"
                      size="small"
                      value={String(member.weight)}
                      onChange={(event) => setPool((prev) => prev.map((entry, entryIndex) => (
                        entryIndex === index
                          ? { ...entry, weight: Math.max(1, Math.min(10, Number(event.target.value) || 1)) }
                          : entry
                      )))}
                      sx={{ width: 100 }}
                      inputProps={{ min: 1, max: 10 }}
                    />
                    <IconButton aria-label="Move up" size="small" onClick={() => movePoolMember(index, -1)}>↑</IconButton>
                    <IconButton aria-label="Move down" size="small" onClick={() => movePoolMember(index, 1)}>↓</IconButton>
                    <Button
                      size="small"
                      color="error"
                      onClick={() => setPool((prev) => prev.filter((entry) => entry.userId !== member.userId))}
                    >
                      Remove
                    </Button>
                  </Stack>
                ))}
              </Stack>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }} alignItems="center">
                <TextField
                  select
                  label="Add employee"
                  size="small"
                  value={poolPick}
                  onChange={(event) => setPoolPick(event.target.value)}
                  sx={{ minWidth: 220 }}
                >
                  {(members.data ?? [])
                    .filter((member) => !pool.some((entry) => entry.userId === member.userId))
                    .map((member) => (
                      <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                    ))}
                </TextField>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={!poolPick}
                  onClick={() => {
                    setPool((prev) => [...prev, { userId: poolPick, weight: 1 }]);
                    setPoolPick('');
                  }}
                >
                  Add to pool
                </Button>
              </Stack>
            </div>

            <div>
              <Typography variant="subtitle2" gutterBottom>Options</Typography>
              <Stack spacing={0.5}>
                <FormControlLabel
                  control={<Checkbox checked={skipOnLeave} onChange={(event) => setSkipOnLeave(event.target.checked)} />}
                  label="Skip employees on leave"
                />
                <FormControlLabel
                  control={<Checkbox checked={requireCheckedIn} onChange={(event) => setRequireCheckedIn(event.target.checked)} />}
                  label="Must be checked in today"
                />
                <FormControlLabel
                  control={<Checkbox checked={withinWorkingHours} onChange={(event) => setWithinWorkingHours(event.target.checked)} />}
                  label="Must be within working hours (Mon–Sat, 9am–7pm IST)"
                />
                <TextField
                  label="Maximum untouched leads (optional)"
                  type="number"
                  size="small"
                  value={maxUntouched}
                  onChange={(event) => setMaxUntouched(event.target.value)}
                  helperText="Leave blank for no limit."
                  sx={{ maxWidth: 320 }}
                  inputProps={{ min: 0 }}
                />
              </Stack>
            </div>

            <div>
              <Typography variant="subtitle2" gutterBottom>Fallback when nobody is eligible</Typography>
              <TextField
                select
                label="Fallback"
                fullWidth
                value={fallbackMode}
                onChange={(event) => setFallbackMode(event.target.value)}
              >
                <MenuItem value="UNASSIGNED">Leave unassigned</MenuItem>
                <MenuItem value="MANAGER">Assign to a named manager</MenuItem>
              </TextField>
              {fallbackMode === 'MANAGER' && (
                <TextField
                  select
                  label="Fallback manager"
                  fullWidth
                  value={fallbackUserId}
                  onChange={(event) => setFallbackUserId(event.target.value)}
                  sx={{ mt: 1.5 }}
                >
                  {(members.data ?? []).map((member) => (
                    <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                  ))}
                </TextField>
              )}
            </div>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!name.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Saving…' : 'Save rule'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="info" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}

