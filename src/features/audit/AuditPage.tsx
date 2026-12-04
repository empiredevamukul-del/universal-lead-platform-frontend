import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { auditApi } from '../../lib/api/audit';
import type { AuditEventResponse, PagedResponse } from '../../lib/api/types';
import { canReadAudit } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

export function AuditPage() {
  const { session } = useAuth();
  const [page, setPage] = useState(0);
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;

  const audit = useQuery<PagedResponse<AuditEventResponse>>({
    queryKey: queryKeys.audit(tenantId, page),
    queryFn: () => auditApi.list(page, 25),
    enabled: Boolean(tenantId) && canReadAudit(role),
  });

  if (!canReadAudit(role)) {
    return <Alert severity="info">Only owners and administrators can read audit events.</Alert>;
  }

  return (
    <Stack spacing={2}>
      <div>
        <Typography variant="h4" component="h1">Audit</Typography>
        <Typography color="text.secondary">Important actions recorded in the active workspace.</Typography>
      </div>

      <Paper sx={{ overflowX: 'auto' }}>
        {audit.isLoading && <LoadingView label="Loading audit events…" />}
        {audit.isError && <ErrorView message="Unable to load audit events." onRetry={() => audit.refetch()} />}
        {audit.data?.items.length === 0 && (
          <EmptyState title="No audit events" description="Actions will appear here as your team works." />
        )}
        {audit.data && audit.data.items.length > 0 && (
          <Table aria-label="Audit events">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Entity</TableCell>
                <TableCell>Actor</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {audit.data.items.map((event) => (
                <TableRow key={event.id}>
                  <TableCell>{new Date(event.createdAt).toLocaleString('en-IN')}</TableCell>
                  <TableCell>{event.action}</TableCell>
                  <TableCell>{event.entityType}</TableCell>
                  <TableCell>{event.actorUserId ?? 'System'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      {audit.data && audit.data.totalPages > 1 && (
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button>
          <Button disabled={page >= audit.data.totalPages - 1} onClick={() => setPage((value) => value + 1)}>Next</Button>
        </Box>
      )}
    </Stack>
  );
}
