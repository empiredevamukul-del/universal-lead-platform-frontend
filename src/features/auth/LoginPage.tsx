import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { authApi } from '../../lib/api/auth';
import { ApiError } from '../../lib/api/client';
import { loginSchema, type LoginValues } from '../../lib/validation';

export function LoginPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = typeof location.state?.from === 'string' ? location.state.from : null;
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const mutation = useMutation({
    mutationFn: ({ email, password }: LoginValues) => authApi.login(email, password),
    onSuccess: (session) => {
      setSubmitError(null);
      setSession(session);
      navigate(returnTo ?? (session.workspaceRequired ? '/workspaces' : '/team'), { replace: true });
    },
    onError: (error: unknown) => {
      setSubmitError(error instanceof ApiError ? error.message : 'Unable to log in. Please try again.');
    },
  });

  const onSubmit = handleSubmit((values) => {
    setSubmitError(null);
    mutation.mutate(values);
  });

  return (
    <Box sx={{ maxWidth: 460, mx: 'auto', mt: { xs: 2, sm: 6 } }}>
      <Paper component="form" onSubmit={onSubmit} sx={{ p: 3 }} aria-labelledby="login-title">
        <Typography id="login-title" variant="h5" component="h1" gutterBottom>Log in</Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          Use your account to access your workspaces.
        </Typography>

        {submitError && <Alert severity="error" sx={{ mb: 2 }}>{submitError}</Alert>}

        <TextField
          label="Email address"
          type="email"
          autoComplete="email"
          fullWidth
          margin="normal"
          error={Boolean(errors.email)}
          helperText={errors.email?.message}
          aria-describedby={errors.email ? 'email-error' : undefined}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          fullWidth
          margin="normal"
          error={Boolean(errors.password)}
          helperText={errors.password?.message}
          {...register('password')}
        />

        <Button type="submit" variant="contained" fullWidth disabled={mutation.isPending} sx={{ mt: 2 }}>
          {mutation.isPending ? 'Logging in…' : 'Log in'}
        </Button>
        <Typography sx={{ mt: 2 }} aria-live="polite">
          New here? <Link to="/register">Create an account</Link>
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {isSubmitting ? 'Validating form…' : ''}
        </Typography>
      </Paper>
    </Box>
  );
}
