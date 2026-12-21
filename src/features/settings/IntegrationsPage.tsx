import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { integrationsApi } from '../../lib/api/lookups';
import type { IntegrationResponse, RotateSecretResponse } from '../../lib/api/types';
import { canManageSettings } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';
import { formatDateIst, formatTimeIst } from '../../lib/formatDate';

export function IntegrationsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageSettings(role);
  const queryClient = useQueryClient();
  const [rotated, setRotated] = useState<RotateSecretResponse | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const integrations = useQuery<IntegrationResponse[]>({
    queryKey: queryKeys.integrations(tenantId),
    queryFn: integrationsApi.list,
    enabled: Boolean(tenantId) && mayManage,
  });

  const rotate = useMutation({
    mutationFn: (provider: string) => integrationsApi.rotateSecret(provider),
    onSuccess: async (data) => {
      setRotated(data);
      await queryClient.invalidateQueries({ queryKey: queryKeys.integrations(tenantId) });
    },
    onError: (error: unknown) => {
      setSnackbar(error instanceof ApiError ? error.message : 'Unable to rotate webhook secret.');
    },
  });

  const copyText = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setSnackbar(message);
    } catch {
      setSnackbar(value);
    }
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace before managing integrations.</Alert>;
  }
  if (!mayManage) {
    return <Alert severity="info">Only Admins can connect integrations.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h4" component="h1">Integrations</Typography>
        <Typography color="text.secondary">
          Connect each platform below, then send its leads to the webhook URL with the
          X-Webhook-Secret header. For Meta, use the same secret as the webhook verify token.
        </Typography>
      </div>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        {[
          {
            label: 'Total integrations',
            value: integrations.data?.length ?? 0,
            icon: '⎋',
            bgcolor: '#eff6ff',
          },
          {
            label: 'Connected',
            value: (integrations.data ?? []).filter((item) => item.connected).length,
            icon: '♥',
            bgcolor: '#ecfdf5',
          },
          {
            label: 'Sources need attention',
            value: (integrations.data ?? []).filter((item) => !item.connected).length,
            icon: '⚠',
            bgcolor: '#fffbeb',
          },
        ].map((stat) => (
          <Paper key={stat.label} sx={{ p: 2, flex: 1, bgcolor: stat.bgcolor }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              <Box component="span" aria-hidden sx={{ mr: 0.5 }}>{stat.icon}</Box>
              {stat.label}
            </Typography>
            <Typography sx={{ fontSize: 28, fontWeight: 700, lineHeight: 1.25 }}>{stat.value}</Typography>
          </Paper>
        ))}
      </Stack>

      <Paper sx={{ overflowX: 'auto' }}>
        {integrations.isLoading && <LoadingView label="Loading integrations…" />}
        {integrations.isError && (
          <ErrorView message="Unable to load integrations." onRetry={() => integrations.refetch()} />
        )}
        {integrations.data && (
          <Table aria-label="Integrations">
            <TableHead>
              <TableRow>
                <TableCell>Source</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Webhook URL</TableCell>
                <TableCell>Last lead received</TableCell>
                <TableCell>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {integrations.data.map((integration) => (
                <TableRow key={integration.provider} hover>
                  <TableCell>{integration.sourceName}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip
                        size="small"
                        label={integration.connected ? 'Connected' : 'Not connected'}
                        sx={integration.connected
                          ? { bgcolor: '#dcfce7', color: '#16a34a' }
                          : { bgcolor: '#fef3c7', color: '#92400e' }}
                      />
                      {integration.lastStatus && (
                        <Chip size="small" variant="outlined" label={`Last event: ${integration.lastStatus}`} />
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography
                        variant="caption"
                        title={integration.webhookUrl}
                        sx={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      >
                        {integration.webhookUrl}
                      </Typography>
                      <Button size="small" onClick={() => copyText(integration.webhookUrl, 'Webhook URL copied.')}>
                        Copy
                      </Button>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    {integration.lastReceivedAt
                      ? `${formatDateIst(integration.lastReceivedAt)}, ${formatTimeIst(integration.lastReceivedAt)}`
                      : 'Never'}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={rotate.isPending}
                      onClick={() => rotate.mutate(integration.provider)}
                    >
                      {integration.connected ? 'Rotate secret' : 'Generate secret'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      <Alert severity="info">
        Payloads are normalised, validated and de-duplicated by phone/email before a lead is created
        and round-robin assigned. Meta leadgen webhooks carry IDs only — enrich them with the Graph API
        or forward the fetched fields to this webhook. IndiaMART polling with an API key is not built yet;
        use webhook forwarding from your integration middleware.
      </Alert>

      <Dialog open={Boolean(rotated)} onClose={() => setRotated(null)} fullWidth maxWidth="sm">
        <DialogTitle>Webhook secret for {rotated?.provider}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Alert severity="warning">
              Copy this secret now — it is shown only once. Rotating again invalidates the old secret.
            </Alert>
            <TextField label="Webhook URL" fullWidth value={rotated?.webhookUrl ?? ''} InputProps={{ readOnly: true }} />
            <TextField label="Secret (X-Webhook-Secret header)" fullWidth value={rotated?.secret ?? ''} InputProps={{ readOnly: true }} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => rotated && copyText(rotated.secret, 'Secret copied.')}>Copy secret</Button>
          <Button variant="contained" onClick={() => setRotated(null)}>Done</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="info" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
