import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { membersApi } from '../../lib/api/members';
import { ApiError } from '../../lib/api/client';

export function InviteAcceptPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [result, setResult] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: membersApi.acceptInvitation,
    onSuccess: async () => {
      setResult('Invitation accepted. Refreshing your workspaces…');
      await refresh();
      navigate('/workspaces', { replace: true });
    },
    onError: (error: unknown) => {
      setResult(error instanceof ApiError ? error.message : 'Unable to accept this invitation.');
    },
  });

  const message = token ? result : 'This invitation link is missing its token.';

  return (
    <Box sx={{ maxWidth: 520, mx: 'auto', mt: 6 }}>
      <Paper sx={{ p: 3 }}>
        <Typography variant="h5" component="h1" gutterBottom>Accept invitation</Typography>
        {message && <Alert severity={message.startsWith('Invitation accepted') ? 'success' : 'error'}>{message}</Alert>}
        <Button
          variant="contained"
          disabled={!token || mutation.isPending}
          onClick={() => mutation.mutate(token)}
          sx={{ mt: 2 }}
        >
          {mutation.isPending ? 'Accepting…' : 'Accept invitation'}
        </Button>
      </Paper>
    </Box>
  );
}
