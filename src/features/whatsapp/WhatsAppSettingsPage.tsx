import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/authContext';
import { ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { whatsAppApi } from '../../lib/api/whatsapp';
import { canManageMarketing } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

export function WhatsAppSettingsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayManage = canManageMarketing(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [testOk, setTestOk] = useState<boolean | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const [simPhone, setSimPhone] = useState('');
  const [simName, setSimName] = useState('');
  const [simText, setSimText] = useState('');

  const settings = useQuery({
    queryKey: queryKeys.whatsappSettings(tenantId),
    queryFn: whatsAppApi.getSettings,
    enabled: Boolean(tenantId),
  });

  const [prevSettingsData, setPrevSettingsData] = useState(settings.data);
  if (settings.data && settings.data !== prevSettingsData) {
    setPrevSettingsData(settings.data);
    setPhoneNumberId(settings.data.phoneNumberId ?? '');
    setWabaId(settings.data.wabaId ?? '');
  }

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const saveMutation = useMutation({
    mutationFn: () => whatsAppApi.saveSettings({
      phoneNumberId: phoneNumberId.trim() || null,
      wabaId: wabaId.trim() || null,
      accessToken: accessToken.trim() || null,
      webhookVerifyToken: verifyToken.trim() || null,
    }),
    onSuccess: async () => {
      setAccessToken('');
      setVerifyToken('');
      setSnackbar('Settings saved.');
      await queryClient.invalidateQueries({ queryKey: queryKeys.whatsappSettings(tenantId) });
    },
    onError: (error: unknown) => showError(error, 'Unable to save settings.'),
  });

  const testMutation = useMutation({
    mutationFn: whatsAppApi.testConnection,
    onSuccess: (result) => {
      setTestOk(result.ok);
      setTestMessage(result.sandbox
        ? `Sandbox mode: ${result.message}`
        : result.message);
    },
    onError: (error: unknown) => {
      setTestOk(false);
      setTestMessage(error instanceof ApiError ? error.message : 'Connection test failed.');
    },
  });

  const simulateMutation = useMutation({
    mutationFn: () => whatsAppApi.simulate({
      phone: simPhone.trim(),
      text: simText.trim(),
      name: simName.trim() || null,
    }),
    onSuccess: async (result) => {
      setSnackbar(result.leadId ? 'Simulated message received — lead linked. Opening Inbox…' : 'Simulated message received. Opening Inbox…');
      await queryClient.invalidateQueries({ queryKey: ['whatsapp', tenantId] });
      navigate('/whatsapp/inbox');
    },
    onError: (error: unknown) => showError(error, 'Unable to simulate message.'),
  });

  if (settings.isLoading) {
    return <LoadingView label="Loading WhatsApp settings…" />;
  }
  if (settings.isError) {
    return <ErrorView message="Unable to load WhatsApp settings." onRetry={() => settings.refetch()} />;
  }

  const data = settings.data;
  const webhookUrl = `${window.location.origin}/api/whatsapp/webhook`;
  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setSnackbar('Webhook URL copied.');
    } catch {
      setSnackbar(webhookUrl);
    }
  };

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 860 }}>
      <div>
        <Typography variant="h4" component="h1">WhatsApp Settings</Typography>
        <Typography color="text.secondary">Connect the WhatsApp Business Cloud API (Meta)</Typography>
      </div>

      {data?.sandbox && (
        <Alert severity="warning">
          <strong>Sandbox mode.</strong> No Meta credentials are saved, so sending is simulated locally.
          Use <strong>Simulate incoming message</strong> below (or in the Inbox) to test conversations
          and automations on localhost without Meta.
        </Alert>
      )}
      {!data?.sandbox && (
        <Alert severity="success">Live mode: messages are sent through the Meta WhatsApp Cloud API.</Alert>
      )}

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Stack spacing={2}>
          <TextField
            label="Phone Number ID"
            fullWidth
            disabled={!mayManage}
            placeholder="Meta phone number ID"
            value={phoneNumberId}
            onChange={(event) => setPhoneNumberId(event.target.value)}
          />
          <TextField
            label="WhatsApp Business Account ID"
            fullWidth
            disabled={!mayManage}
            placeholder="WABA ID"
            value={wabaId}
            onChange={(event) => setWabaId(event.target.value)}
          />
          <TextField
            label="Access Token"
            type="password"
            fullWidth
            disabled={!mayManage}
            placeholder={data?.tokenSet ? `Saved ••••${data.tokenLast4 ?? ''} — leave blank to keep` : 'Paste Meta access token'}
            value={accessToken}
            onChange={(event) => setAccessToken(event.target.value)}
            helperText={data?.tokenSet ? 'The saved token is never shown again.' : undefined}
          />
          <TextField
            label="Webhook Verify Token"
            type="password"
            fullWidth
            disabled={!mayManage}
            placeholder={data?.verifyTokenSet ? 'Saved — leave blank to keep' : 'Choose a verify token and paste it into Meta too'}
            value={verifyToken}
            onChange={(event) => setVerifyToken(event.target.value)}
          />
          <Stack direction="row" spacing={1.5} alignItems="flex-start">
            <TextField
              label="Webhook URL (paste into Meta)"
              fullWidth
              value={webhookUrl}
              InputProps={{ readOnly: true }}
            />
            <Button variant="outlined" onClick={() => { void copyWebhook(); }} sx={{ mt: 1, flexShrink: 0 }}>
              Copy
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            In Meta App Dashboard → WhatsApp → Configuration, set the callback URL to your public webhook URL
            (replace localhost with your tunnel/domain), paste the same verify token, and subscribe to <strong>messages</strong>.
          </Typography>
          {testMessage && (
            <Alert severity={testOk ? 'success' : 'error'}>{testMessage}</Alert>
          )}
          {mayManage && (
            <Stack direction="row" spacing={1.5}>
              <Button variant="outlined" disabled={testMutation.isPending} onClick={() => testMutation.mutate()}>
                {testMutation.isPending ? 'Testing…' : 'Test connection'}
              </Button>
              <Button variant="contained" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                {saveMutation.isPending ? 'Saving…' : 'Save'}
              </Button>
            </Stack>
          )}
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 700 }} gutterBottom>Simulate incoming message</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Sandbox only: pretends a customer just messaged you. It creates or links the lead by phone
          number, auto-assigns via assignment rules, and appears in the Inbox immediately.
        </Typography>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField
              label="Phone number"
              fullWidth
              required
              placeholder="+919876543210"
              value={simPhone}
              onChange={(event) => setSimPhone(event.target.value)}
            />
            <TextField
              label="Name (optional)"
              fullWidth
              value={simName}
              onChange={(event) => setSimName(event.target.value)}
            />
          </Stack>
          <TextField
            label="Message text"
            fullWidth
            required
            multiline
            minRows={2}
            placeholder="Hi, I want to register a company…"
            value={simText}
            onChange={(event) => setSimText(event.target.value)}
          />
          <Box>
            <Button
              variant="contained"
              disabled={!simPhone.trim() || !simText.trim() || simulateMutation.isPending}
              onClick={() => simulateMutation.mutate()}
            >
              Simulate incoming message
            </Button>
          </Box>
        </Stack>
      </Paper>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
