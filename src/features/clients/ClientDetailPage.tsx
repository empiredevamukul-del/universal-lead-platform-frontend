import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { clientsApi } from '../../lib/api/clients';
import { leadsApi } from '../../lib/api/leads';
import { humanActivity } from '../leads/activityText';
import { formatDateIst, formatFollowup, formatTimeIst } from '../../lib/formatDate';
import { queryKeys } from '../../lib/queryKeys';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

export function ClientDetailPage() {
  const { clientId = '' } = useParams<{ clientId: string }>();
  const navigate = useNavigate();

  const client = useQuery({
    queryKey: queryKeys.clientDetail(clientId),
    queryFn: () => clientsApi.get(clientId),
    enabled: Boolean(clientId),
  });

  const lead = useQuery({
    queryKey: queryKeys.leadDetail(client.data?.leadId ?? ''),
    queryFn: () => leadsApi.get(client.data!.leadId!),
    enabled: Boolean(client.data?.leadId),
  });

  if (client.isLoading) {
    return <LoadingView label="Loading client…" />;
  }
  if (client.isError || !client.data) {
    return <ErrorView message="Unable to load client." onRetry={() => client.refetch()} />;
  }

  const data = client.data;
  const activities = lead.data?.activities ?? [];

  const stats: Array<{ label: string; value: string }> = [
    { label: 'Company', value: data.company ?? '—' },
    { label: 'Service', value: data.service ?? '—' },
    { label: 'Assigned to', value: data.assignedName ?? 'Unassigned' },
    { label: 'Converted on', value: `${formatDateIst(data.convertedAt)}, ${formatTimeIst(data.convertedAt)}` },
  ];

  return (
    <Stack spacing={2.5}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        <Box
          component="button"
          onClick={() => navigate('/clients')}
          sx={{
            border: 0, background: 'none', padding: 0, cursor: 'pointer', font: 'inherit',
            color: 'text.secondary', '&:hover': { color: 'primary.main', textDecoration: 'underline' },
          }}
        >
          ← Clients
        </Box>
        {'  >  '}
        <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{data.name}</Box>
      </Typography>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Stack direction="row" spacing={2} alignItems="flex-start">
          <Avatar sx={{ width: 52, height: 52, bgcolor: '#eaf4ff', color: '#2563eb', fontWeight: 700, fontSize: 18, flexShrink: 0 }}>
            {initials(data.name)}
          </Avatar>
          <Box>
            <Typography variant="h5" component="h1">{data.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {data.company ?? 'Client'}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 1 }}>
              <Chip
                label={data.status === 'ACTIVE' ? 'Active' : data.status}
                size="small"
                sx={data.status === 'ACTIVE'
                  ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 600 }
                  : { bgcolor: '#f3f4f6', color: '#6b7280', fontWeight: 600 }}
              />
              {data.service && (
                <Chip label={data.service} size="small" sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }} />
              )}
              {data.leadId && (
                <Chip label="Converted lead" size="small" sx={{ bgcolor: '#eaf4ff', color: '#2563eb', fontWeight: 600 }} />
              )}
            </Stack>
          </Box>
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Grid container spacing={2}>
          {stats.map((stat) => (
            <Grid key={stat.label} size={{ xs: 6, md: 3 }}>
              <Typography variant="caption" color="text.secondary" display="block">{stat.label}</Typography>
              <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{stat.value}</Typography>
            </Grid>
          ))}
        </Grid>
        <Stack spacing={1} sx={{ mt: 2 }}>
          {data.phone && (
            <Typography sx={{ fontSize: 13.5 }}>
              ☎{' '}
              <Box component="a" href={`tel:${data.phone}`} sx={{ color: '#2563eb', fontWeight: 600 }}>
                {data.phone}
              </Box>
            </Typography>
          )}
          {data.email && (
            <Typography sx={{ fontSize: 13.5 }}>
              ✉{' '}
              <Box component="a" href={`mailto:${data.email}`} sx={{ color: '#2563eb', fontWeight: 600 }}>
                {data.email}
              </Box>
            </Typography>
          )}
        </Stack>
      </Paper>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
            <Typography sx={{ fontSize: 14, fontWeight: 700 }} gutterBottom>Original lead</Typography>
            {!data.leadId && (
              <Typography variant="body2" color="text.secondary">
                This client was added manually and is not linked to a lead.
              </Typography>
            )}
            {data.leadId && lead.isLoading && <LoadingView label="Loading linked lead…" />}
            {data.leadId && lead.isError && (
              <ErrorView message="Unable to load the original lead." onRetry={() => lead.refetch()} />
            )}
            {data.leadId && lead.data && (
              <Stack spacing={1.5}>
                <Typography sx={{ fontSize: 15, fontWeight: 700 }}>
                  <Button
                    variant="text"
                    onClick={() => navigate(`/leads/${data.leadId}`)}
                    sx={{ textTransform: 'none', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb', fontSize: 15 }}
                  >
                    {lead.data.lead.name}
                  </Button>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {lead.data.pipelineName} · {lead.data.stageName}
                </Typography>
                <Stack spacing={0.5}>
                  <Typography variant="body2"><strong>Phone:</strong> {lead.data.lead.phone ?? '—'}</Typography>
                  <Typography variant="body2"><strong>Email:</strong> {lead.data.lead.email ?? '—'}</Typography>
                  <Typography variant="body2"><strong>Company:</strong> {lead.data.lead.company ?? '—'}</Typography>
                  <Typography variant="body2">
                    <strong>Next follow-up:</strong>{' '}
                    {lead.data.lead.nextFollowupAt ? formatFollowup(lead.data.lead.nextFollowupAt) : 'Nothing scheduled'}
                  </Typography>
                  <Typography variant="body2">
                    <strong>Lead added:</strong> {formatDateIst(lead.data.lead.createdAt)}, {formatTimeIst(lead.data.lead.createdAt)}
                  </Typography>
                </Stack>
                <Box>
                  <Button variant="outlined" size="small" onClick={() => navigate(`/leads/${data.leadId}`)}>
                    Open lead
                  </Button>
                </Box>
              </Stack>
            )}
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
            <Typography sx={{ fontSize: 14, fontWeight: 700 }} gutterBottom>Lead history &amp; activity</Typography>
            {!data.leadId && (
              <EmptyState title="No lead history" description="This client has no linked lead activity." />
            )}
            {data.leadId && lead.data && activities.length === 0 && (
              <EmptyState title="No activity yet" description="Changes to the original lead will appear here." />
            )}
            {data.leadId && lead.data && activities.length > 0 && (
              <List aria-label="Client lead activity" disablePadding>
                {activities.map((activity) => (
                  <ListItem key={activity.id} divider alignItems="flex-start" sx={{ px: 0.5, py: 1.25 }}>
                    <Avatar sx={{ width: 30, height: 30, bgcolor: '#eaf4ff', color: '#2563eb', fontSize: 13, flexShrink: 0, mr: 1.5, mt: 0.25 }}>
                      •
                    </Avatar>
                    <ListItemText
                      primary={humanActivity(activity)}
                      primaryTypographyProps={{ fontSize: 13.5, color: '#1f2937' }}
                      secondary={formatFollowup(activity.createdAt)}
                      secondaryTypographyProps={{ fontSize: 12 }}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Stack>
  );
}
