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
import { authApi } from '../../lib/api/auth';
import { ApiError } from '../../lib/api/client';
import { registerSchema, type RegisterValues } from '../../lib/validation';

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = typeof location.state?.from === 'string' ? location.state.from : undefined;
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', fullName: '', password: '' },
  });

  const mutation = useMutation({
    mutationFn: authApi.register,
    onSuccess: () => navigate('/login', { replace: true, state: { registered: true, from: returnTo } }),
    onError: (error: unknown) => {
      setSubmitError(error instanceof ApiError ? error.message : 'Unable to create the account. Please try again.');
    },
  });

  return (
    <Box sx={{ maxWidth: 460, mx: 'auto', mt: { xs: 2, sm: 6 } }}>
      <Paper component="form" onSubmit={handleSubmit((values) => {
        setSubmitError(null);
        mutation.mutate(values);
      })} sx={{ p: 3 }} aria-labelledby="register-title">
        <Typography id="register-title" variant="h5" component="h1" gutterBottom>Create account</Typography>
        {submitError && <Alert severity="error" sx={{ mb: 2 }}>{submitError}</Alert>}

        <TextField
          label="Full name"
          autoComplete="name"
          fullWidth
          margin="normal"
          error={Boolean(errors.fullName)}
          helperText={errors.fullName?.message}
          {...register('fullName')}
        />
        <TextField
          label="Email address"
          type="email"
          autoComplete="email"
          fullWidth
          margin="normal"
          error={Boolean(errors.email)}
          helperText={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          fullWidth
          margin="normal"
          error={Boolean(errors.password)}
          helperText={errors.password?.message ?? 'At least 12 characters.'}
          {...register('password')}
        />

        <Button type="submit" variant="contained" fullWidth disabled={mutation.isPending} sx={{ mt: 2 }}>
          {mutation.isPending ? 'Creating account…' : 'Create account'}
        </Button>
        <Typography sx={{ mt: 2 }}>Already registered? <Link to="/login">Log in</Link></Typography>
      </Paper>
    </Box>
  );
}
