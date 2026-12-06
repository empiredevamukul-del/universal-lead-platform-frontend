import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { membersApi } from '../../lib/api/members';
import type {
  InvitationPreviewResponse,
  MemberResponse,
  SessionResponse,
} from '../../lib/api/types';
import { workspacesApi } from '../../lib/api/workspaces';
import { queryKeys } from '../../lib/queryKeys';

interface AcceptResult {
  member: MemberResponse;
  session: SessionResponse | null;
  switchError: unknown;
}

type ErrorSeverity = 'error' | 'warning' | 'info';

function previewErrorMessage(error: unknown): string {
  if (error instanceof ApiError && (error.status === 404 || error.code === 'INVITATION_NOT_FOUND')) {
    return 'This invitation link is invalid or has expired.';
  }
  return error instanceof ApiError ? error.message : 'Unable to load this invitation.';
}

function acceptErrorInfo(error: unknown, invitation?: InvitationPreviewResponse): {
  severity: ErrorSeverity;
  message: string;
} {
  const email = invitation?.email ?? 'the invited email address';
  const workspace = invitation?.workspaceName ?? 'this workspace';

  if (!(error instanceof ApiError)) {
    return { severity: 'error', message: 'Unable to accept this invitation. Please try again.' };
  }

  switch (error.code) {
    case 'USER_NOT_REGISTERED':
      return {
        severity: 'warning',
        message: `No account exists for ${email}. Create an account with this email, then open the invitation link again.`,
      };
    case 'INVITATION_EMAIL_MISMATCH':
      return {
        severity: 'warning',
        message: `This invitation was sent to ${email}. Log in with that email to accept it.`,
      };
    case 'INVITATION_NOT_FOUND':
      return { severity: 'error', message: 'This invitation link is invalid or has expired.' };
    case 'ALREADY_A_MEMBER':
      return { severity: 'info', message: `You are already a member of ${workspace}.` };
    default:
      return {
        severity: error.status === 403 ? 'warning' : 'error',
        message: error.message,
      };
  }
}

function formatExpiry(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function hasExpired(value: Date | null): boolean {
  if (!value || Number.isNaN(value.getTime())) {
    return false;
  }
  return value.getTime() <= Date.now();
}

export function InviteAcceptPage() {
  const [params] = useSearchParams();
  const token = params.get('token')?.trim() ?? '';
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, isLoading: sessionLoading, setSession, logout, refresh } = useAuth();

  const [acceptError, setAcceptError] = useState<unknown>(null);
  const [accepted, setAccepted] = useState(false);
  const [switchError, setSwitchError] = useState<unknown>(null);

  const returnTo = `${location.pathname}${location.search}`;

  const invitation = useQuery<InvitationPreviewResponse>({
    queryKey: queryKeys.invitation(token),
    queryFn: () => membersApi.previewInvitation(token),
    enabled: Boolean(token),
    retry: false,
  });

  const preview = invitation.data;
  const expiresAt = preview ? new Date(preview.expiresAt) : null;
  const expired = hasExpired(expiresAt);
  const emailMismatch = Boolean(
    session && preview && session.email.toLowerCase() !== preview.email.toLowerCase(),
  );

  const accept = useMutation<AcceptResult>({
    mutationFn: async () => {
      if (!preview) {
        throw new Error('Invitation preview is not loaded.');
      }
      const member = await membersApi.acceptInvitation(token);
      try {
        const updatedSession = await workspacesApi.switch(preview.tenantId);
        return { member, session: updatedSession, switchError: null };
      } catch (error) {
        return { member, session: null, switchError: error };
      }
    },
    onSuccess: async (result) => {
      setAcceptError(null);

      if (result.session) {
        setSession(result.session);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.workspaces }),
          queryClient.invalidateQueries({ queryKey: ['members'] }),
        ]);
        navigate('/team', { replace: true });
        return;
      }

      // The membership was created but activating the workspace failed.
      setAccepted(true);
      setSwitchError(result.switchError);
      await refresh();
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    },
    onError: (error: unknown) => {
      setAcceptError(error);
      if (error instanceof ApiError && error.code === 'ALREADY_A_MEMBER') {
        void refresh();
      }
    },
  });

  const errorInfo = acceptError ? acceptErrorInfo(acceptError, preview) : null;

  const renderErrorAction = () => {
    if (!(acceptError instanceof ApiError)) {
      return undefined;
    }
    if (acceptError.code === 'USER_NOT_REGISTERED') {
      return (
        <Button color="inherit" size="small" onClick={() => navigate('/register', { state: { from: returnTo } })}>
          Create account
        </Button>
      );
    }
    if (acceptError.code === 'INVITATION_EMAIL_MISMATCH') {
      return <Button color="inherit" size="small" onClick={() => void logout()}>Log out</Button>;
    }
    if (acceptError.code === 'ALREADY_A_MEMBER') {
      return <Button color="inherit" size="small" onClick={() => navigate('/workspaces')}>Workspaces</Button>;
    }
    return undefined;
  };

  return (
    <Box sx={{ maxWidth: 560, mx: 'auto', mt: { xs: 2, sm: 6 }, px: 2 }}>
      <Paper sx={{ p: 3 }}>
        <Typography variant="h5" component="h1" gutterBottom>Accept invitation</Typography>

        {!token && (
          <Alert severity="error" sx={{ mt: 2 }}>
            This invitation link is missing its token.
          </Alert>
        )}

        {token && invitation.isLoading && <LoadingView label="Loading invitation…" />}

        {token && invitation.isError && (
          <ErrorView
            message={previewErrorMessage(invitation.error)}
            onRetry={
              invitation.error instanceof ApiError && invitation.error.status === 404
                ? undefined
                : () => invitation.refetch()
            }
          />
        )}

        {preview && (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <div>
              <Typography color="text.secondary">You have been invited to join</Typography>
              <Typography variant="h6" component="h2">{preview.workspaceName}</Typography>
              <Typography variant="body2" color="text.secondary">/{preview.workspaceSlug}</Typography>
            </div>

            <Divider />

            <Stack spacing={1}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                <Typography color="text.secondary">Invited email</Typography>
                <Typography fontWeight={600}>{preview.email}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                <Typography color="text.secondary">Role</Typography>
                <Chip label={preview.role} size="small" />
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                <Typography color="text.secondary">Expires</Typography>
                <Typography>{formatExpiry(preview.expiresAt)}</Typography>
              </Box>
            </Stack>

            <Divider />

            {accepted && (
              <Alert
                severity="warning"
                action={
                  <Button color="inherit" size="small" onClick={() => navigate('/workspaces')}>
                    Workspaces
                  </Button>
                }
              >
                Invitation accepted, but the workspace could not be activated automatically. Open
                Workspaces and switch to it manually.
                {switchError instanceof ApiError ? ` (${switchError.message})` : ''}
              </Alert>
            )}

            {errorInfo && (
              <Alert severity={errorInfo.severity} action={renderErrorAction()}>
                {errorInfo.message}
              </Alert>
            )}

            {expired && !accepted && (
              <Alert severity="warning">
                This invitation has expired. Ask a workspace admin to send a new invitation.
              </Alert>
            )}

            {emailMismatch && !accepted && (
              <Alert
                severity="warning"
                action={<Button color="inherit" size="small" onClick={() => void logout()}>Log out</Button>}
              >
                You are logged in as {session?.email}. This invitation belongs to {preview.email}.
              </Alert>
            )}

            {sessionLoading && <LoadingView label="Checking your session…" />}

            {!sessionLoading && !session && (
              <>
                <Alert severity="info">
                  Log in or create an account with {preview.email} to accept this invitation.
                </Alert>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <Button
                    variant="contained"
                    onClick={() => navigate('/login', { state: { from: returnTo } })}
                  >
                    Log in to accept
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => navigate('/register', { state: { from: returnTo } })}
                  >
                    Create an account
                  </Button>
                </Stack>
              </>
            )}

            {!sessionLoading && session && !emailMismatch && !expired && !accepted && (
              <Button variant="contained" disabled={accept.isPending} onClick={() => accept.mutate()}>
                {accept.isPending ? 'Accepting…' : 'Accept invitation'}
              </Button>
            )}
          </Stack>
        )}
      </Paper>
    </Box>
  );
}
