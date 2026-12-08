import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NavLink, useNavigate } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { useAuth } from '../app/authContext';
import { membersApi } from '../lib/api/members';
import type { MemberResponse } from '../lib/api/types';
import { canManageSettings, canReadAudit } from '../lib/permissions';
import { queryKeys } from '../lib/queryKeys';

const DRAWER_WIDTH = 240;

interface NavItem {
  to: string;
  label: string;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;

  const items: NavItem[] = [{ to: '/workspaces', label: 'Workspaces' }];
  if (session?.activeTenantId) {
    items.push({ to: '/leads', label: 'All Leads' });
    items.push({ to: '/team', label: 'Team' });
    if (canManageSettings(role)) {
      items.push({ to: '/assignment-rules', label: 'Assignment Rules' });
      items.push({ to: '/integrations', label: 'Integrations' });
      items.push({ to: '/settings/lead-sources', label: 'Lead Sources' });
      items.push({ to: '/settings/lead-statuses', label: 'Lead Statuses' });
    }
    if (canReadAudit(role)) {
      items.push({ to: '/audit', label: 'Audit' });
    }
  }

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });
  const me = members.data?.find((member) => member.userId === session?.userId);
  const availability = useMutation({
    mutationFn: (input: { onLeave?: boolean; checkedIn?: boolean }) =>
      membersApi.updateOwnAvailability(input.onLeave, input.checkedIn),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.members(tenantId) });
    },
  });

  async function handleLogout() {
    setMenuAnchor(null);
    await logout();
    navigate('/login', { replace: true });
  }

  const workspaceName = session?.workspaces.find((workspace) => workspace.id === session.activeTenantId)?.name;
  const checkedIn = me?.checkedIn ?? true;
  const onLeave = me?.onLeave ?? false;

  const drawer = (
    <div>
      <Toolbar>
        <Typography variant="subtitle1" fontWeight={700}>Universal Leads</Typography>
      </Toolbar>
      <Divider />
      <List aria-label="Main navigation">
        {items.map((item) => (
          <ListItem key={item.to} disablePadding>
            <ListItemButton
              component={NavLink}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              sx={{ '&.active': { bgcolor: 'action.selected', fontWeight: 700, color: 'primary.main' } }}
            >
              <ListItemText primary={item.label} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </div>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" sx={{ width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` }, ml: { sm: `${DRAWER_WIDTH}px` } }}>
        <Toolbar sx={{ gap: 1 }}>
          <IconButton
            color="inherit"
            aria-label="Open navigation"
            edge="start"
            onClick={() => setMobileOpen(true)}
            sx={{ display: { sm: 'none' } }}
          >
            ☰
          </IconButton>
          <Typography variant="h6" noWrap sx={{ flexGrow: 1 }}>
            {workspaceName ?? 'Universal Lead Management'}
          </Typography>
          {session?.activeTenantId && me && (
            <Button
              color="inherit"
              size="small"
              disabled={availability.isPending}
              onClick={() => availability.mutate({ checkedIn: !checkedIn })}
            >
              {checkedIn ? 'Checked in' : 'Check in'}
            </Button>
          )}
          <Button color="inherit" onClick={(event) => setMenuAnchor(event.currentTarget)}>
            {session?.fullName ?? 'Account'}
          </Button>
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
          >
            {me && (
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  availability.mutate({ onLeave: !onLeave });
                }}
              >
                {onLeave ? 'Return from leave' : 'Mark on leave'}
              </MenuItem>
            )}
            <MenuItem onClick={handleLogout}>Log out</MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { sm: DRAWER_WIDTH }, flexShrink: { sm: 0 } }} aria-label="Navigation drawer">
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ display: { xs: 'block', sm: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{ display: { xs: 'none', sm: 'block' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, sm: 3 }, mt: '64px', minWidth: 0 }}>
        {children}
      </Box>
    </Box>
  );
}
