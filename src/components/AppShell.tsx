import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NavLink, useNavigate } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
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
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { useAuth } from '../app/authContext';
import { membersApi } from '../lib/api/members';
import type { MemberResponse } from '../lib/api/types';
import { canManageSettings, canReadAudit } from '../lib/permissions';
import { queryKeys } from '../lib/queryKeys';

const DRAWER_WIDTH = 252;

interface NavItem {
  to: string;
  label: string;
  icon: string;
  section?: string;
}

const NAV: NavItem[] = [
  { to: '/workspaces', label: 'Workspaces', icon: '▦', section: 'General' },
  { to: '/leads', label: 'All Leads', icon: '◉', section: 'General' },
  { to: '/team', label: 'Team', icon: '👥', section: 'General' },
  { to: '/assignment-rules', label: 'Assignment Rules', icon: '⇄', section: 'Settings' },
  { to: '/integrations', label: 'Integrations', icon: '⎋', section: 'Settings' },
  { to: '/settings/lead-sources', label: 'Lead Sources', icon: '◎', section: 'Settings' },
  { to: '/settings/lead-statuses', label: 'Lead Statuses', icon: '◔', section: 'Settings' },
  { to: '/audit', label: 'Audit', icon: '☰', section: 'Settings' },
];

function initials(name: string | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const second = parts[1]?.[0] ?? parts[0]?.[1] ?? '';
  return (first + second).toUpperCase() || '?';
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;

  const items: NavItem[] = NAV.filter((item) => {
    if (item.to === '/workspaces') return true;
    if (!session?.activeTenantId) return false;
    if (item.to === '/audit') return canReadAudit(role);
    if (item.section === 'Settings') return canManageSettings(role);
    return true;
  });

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

  const sections = Array.from(new Set(items.map((i) => i.section ?? 'General')));

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ px: 2.5, gap: 1.25, minHeight: 68 }}>
        <Box
          sx={{
            width: 36, height: 36, borderRadius: 2, flexShrink: 0,
            background: 'linear-gradient(135deg, #4f6bed 0%, #7a90f3 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontWeight: 800, fontSize: 16,
            boxShadow: '0 4px 10px rgba(79,107,237,0.35)',
          }}
        >
          L
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={800} noWrap sx={{ lineHeight: 1.2, letterSpacing: '-0.01em' }}>
            LeadFlow
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
            {workspaceName ?? 'Universal Leads'}
          </Typography>
        </Box>
      </Toolbar>
      <Divider />
      <Box sx={{ flex: 1, py: 1, overflowY: 'auto' }}>
        {sections.map((section) => (
          <Box key={section} sx={{ mb: 1 }}>
            <Typography
              variant="caption"
              sx={{ px: 2.5, pt: 1.5, pb: 0.5, display: 'block', fontWeight: 700, color: 'text.secondary', letterSpacing: '0.06em', textTransform: 'uppercase', fontSize: 10.5 }}
            >
              {section}
            </Typography>
            <List aria-label={`${section} navigation`} disablePadding>
              {items.filter((i) => (i.section ?? 'General') === section).map((item) => (
                <ListItem key={item.to} disablePadding sx={{ px: 1 }}>
                  <ListItemButton
                    component={NavLink}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    sx={{ gap: 1.25, py: 1 }}
                  >
                    <Box component="span" aria-hidden sx={{ width: 22, textAlign: 'center', fontSize: 16, lineHeight: 1, color: 'inherit', opacity: 0.9 }}>
                      {item.icon}
                    </Box>
                    <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 14, fontWeight: 500 }} />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Box>
        ))}
      </Box>
      <Divider />
      {session && (
        <Box sx={{ p: 1.5 }}>
          <Box
            onClick={(event) => setMenuAnchor(event.currentTarget)}
            sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1, borderRadius: 2, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
          >
            <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 13, fontWeight: 700 }}>
              {initials(session.fullName)}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="body2" fontWeight={600} noWrap>{session.fullName}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{role ?? 'Member'}</Typography>
            </Box>
            <Typography color="text.secondary" sx={{ fontSize: 12 }}>▾</Typography>
          </Box>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{ width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` }, ml: { sm: `${DRAWER_WIDTH}px` }, borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Toolbar sx={{ gap: 1.5, minHeight: 64 }}>
          <IconButton color="inherit" aria-label="Open navigation" edge="start" onClick={() => setMobileOpen(true)} sx={{ display: { sm: 'none' } }}>
            <Box component="span" sx={{ fontSize: 20, lineHeight: 1 }}>☰</Box>
          </IconButton>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" noWrap fontWeight={700} color="text.primary">
              {workspaceName ?? 'Universal Lead Management'}
            </Typography>
          </Box>
          {session?.activeTenantId && me && (
            <Tooltip title={checkedIn ? 'You are checked in for assignment' : 'Check in to receive leads'}>
              <Chip
                size="small"
                label={checkedIn ? 'Checked in' : 'Checked out'}
                color={checkedIn ? 'success' : 'default'}
                variant={checkedIn ? 'filled' : 'outlined'}
                onClick={() => availability.mutate({ checkedIn: !checkedIn })}
                disabled={availability.isPending}
                sx={{ fontWeight: 600, ...(checkedIn ? { bgcolor: alpha('#22a06a', 0.12), color: '#1a7a52' } : {}) }}
              />
            </Tooltip>
          )}
          <IconButton aria-label="Notifications" sx={{ color: 'text.secondary' }}>
            <Box component="span" sx={{ fontSize: 18 }}>🔔</Box>
          </IconButton>
          <Box onClick={(event) => setMenuAnchor(event.currentTarget)} sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer', ml: 0.5 }}>
            <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 13, fontWeight: 700 }}>
              {initials(session?.fullName)}
            </Avatar>
          </Box>
          <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)} transformOrigin={{ horizontal: 'right', vertical: 'top' }} anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}>
            <Box sx={{ px: 2, py: 1.25, minWidth: 200 }}>
              <Typography variant="body2" fontWeight={700}>{session?.fullName}</Typography>
              <Typography variant="caption" color="text.secondary">{session?.email}</Typography>
            </Box>
            <Divider />
            {me && (
              <MenuItem onClick={() => { setMenuAnchor(null); availability.mutate({ onLeave: !onLeave }); }}>
                {onLeave ? 'Return from leave' : 'Mark on leave'}
              </MenuItem>
            )}
            <MenuItem onClick={() => { setMenuAnchor(null); void handleLogout(); }} sx={{ color: 'error.main' }}>
              Log out
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { sm: DRAWER_WIDTH }, flexShrink: { sm: 0 } }} aria-label="Navigation drawer">
        <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ display: { xs: 'block', sm: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' } }}>
          {drawer}
        </Drawer>
        <Drawer variant="permanent" open sx={{ display: { xs: 'none', sm: 'block' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box', bgcolor: '#fbfcfe' } }}>
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, sm: 3 }, mt: '64px', minWidth: 0, bgcolor: 'background.default' }}>
        {children}
      </Box>
    </Box>
  );
}

