import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { pipelinesApi } from '../../lib/api/pipelines';
import type { PipelineResponse, StageResponse } from '../../lib/api/types';
import { canManageSettings } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

const STAGE_TYPES = [
  { value: 'OPEN', label: 'Open' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'LOST', label: 'Lost' },
];

export function LeadStatusesPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageSettings(role);
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<StageResponse | null>(null);
  const [name, setName] = useState('');
  const [position, setPosition] = useState('1');
  const [stageType, setStageType] = useState('OPEN');
  const [closed, setClosed] = useState(false);
  const [color, setColor] = useState('');
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const pipelines = useQuery<PipelineResponse[]>({
    queryKey: queryKeys.pipelines,
    queryFn: pipelinesApi.list,
    enabled: Boolean(tenantId),
  });

  const defaultPipeline = pipelines.data?.find((p) => p.name.toLowerCase() === 'sales') ?? pipelines.data?.[0];
  const stages = (defaultPipeline?.stages ?? []).slice().sort((a, b) => a.position - b.position);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.pipelines });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!defaultPipeline) {
        throw new Error('No pipeline is configured.');
      }
      const body = {
        name: name.trim(),
        position: Number(position),
        closed,
        color: color.trim() || undefined,
        stageType,
      };
      return editing
        ? pipelinesApi.updateStage(defaultPipeline.id, editing.id, body)
        : pipelinesApi.addStage(defaultPipeline.id, body);
    },
    onSuccess: async () => {
      setDialogOpen(false);
      setSnackbar(editing ? 'Status updated.' : 'Status added.');
      await invalidate();
    },
    onError: (error: unknown) => {
      setSnackbar(error instanceof ApiError ? error.message : 'Unable to save status.');
    },
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPosition(String(stages.length + 1));
    setStageType('OPEN');
    setClosed(false);
    setColor('');
    setDialogOpen(true);
  };

  const openEdit = (stage: StageResponse) => {
    setEditing(stage);
    setName(stage.name);
    setPosition(String(stage.position));
    setStageType(stage.stageType ?? 'OPEN');
    setClosed(stage.closed);
    setColor(stage.color ?? '');
    setDialogOpen(true);
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace before managing lead statuses.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        <div>
          <Typography variant="h4" component="h1">Lead Statuses</Typography>
          <Typography color="text.secondary">
            Stages of the {defaultPipeline?.name ?? 'default'} pipeline, shown as statuses on All Leads.
            Converted leads become read-only; moving a lead to a Lost status asks for a reason.
          </Typography>
        </div>
        {mayManage && defaultPipeline && (
          <Button variant="contained" onClick={openCreate}>+ Add status</Button>
        )}
      </Stack>

      <Paper sx={{ overflowX: 'auto' }}>
        {pipelines.isLoading && <LoadingView label="Loading lead statuses…" />}
        {pipelines.isError && <ErrorView message="Unable to load lead statuses." onRetry={() => pipelines.refetch()} />}
        {defaultPipeline && stages.length === 0 && (
          <EmptyState title="No statuses" description="Add a status to this pipeline." />
        )}
        {stages.length > 0 && (
          <Table aria-label="Lead statuses">
            <TableHead>
              <TableRow>
                <TableCell>Order</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Colour</TableCell>
                <TableCell>Closed</TableCell>
                {mayManage && <TableCell>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {stages.map((stage) => (
                <TableRow key={stage.id} hover>
                  <TableCell>{stage.position}</TableCell>
                  <TableCell>{stage.name}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      variant="outlined"
                      color={stage.stageType === 'CONVERTED' ? 'success' : stage.stageType === 'LOST' ? 'error' : 'primary'}
                      label={STAGE_TYPES.find((t) => t.value === (stage.stageType ?? 'OPEN'))?.label ?? 'Open'}
                    />
                  </TableCell>
                  <TableCell>
                    {stage.color ? (
                      <BoxSwatch color={stage.color} />
                    ) : '—'}
                  </TableCell>
                  <TableCell>{stage.closed ? 'Yes' : 'No'}</TableCell>
                  {mayManage && (
                    <TableCell>
                      <Button size="small" onClick={() => openEdit(stage)}>Edit</Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)}>
        <DialogTitle>{editing ? 'Edit status' : 'Add status'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 320 }}>
            <TextField label="Name" fullWidth value={name} onChange={(event) => setName(event.target.value)} />
            <TextField
              label="Order"
              type="number"
              fullWidth
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              inputProps={{ min: 1 }}
            />
            <TextField
              select
              label="Type"
              fullWidth
              value={stageType}
              onChange={(event) => setStageType(event.target.value)}
            >
              {STAGE_TYPES.map((type) => (
                <MenuItem key={type.value} value={type.value}>{type.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Colour (optional, e.g. #1976D2)"
              fullWidth
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
            <FormControlLabel
              control={<Switch checked={closed} onChange={(event) => setClosed(event.target.checked)} />}
              label="Closed stage"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!name.trim() || !Number(position) || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="info" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}

function BoxSwatch({ color }: { color: string }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <span
        style={{
          display: 'inline-block', width: 16, height: 16, borderRadius: 4,
          backgroundColor: color, border: '1px solid rgba(0,0,0,0.2)',
        }}
      />
      <span>{color}</span>
    </Stack>
  );
}
