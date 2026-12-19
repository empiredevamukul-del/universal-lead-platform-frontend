import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NavLink, useNavigate } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useAuth } from '../app/authContext';
import { membersApi } from '../lib/api/members';
import { whatsAppApi } from '../lib/api/whatsapp';
import type { MemberResponse } from '../lib/api/types';
import { canManageAttendance, canManageSettings, canReadAudit, canViewMarketing } from '../lib/permissions';
import { queryKeys } from '../lib/queryKeys';

const DRAWER_WIDTH = 232;

interface NavItem {
  to: string;
  label: string;
  icon: string;
  section: string;
}

const NAV: NavItem[] = [
  { to: '/workspaces', label: 'Workspaces', icon: '▦', section: 'General' },
  { to: '/leads', label: 'All Leads', icon: '◉', section: 'Lead Management' },
  { to: '/integrations', label: 'Integrations', icon: '⎋', section: 'Lead Management' },
  { to: '/assignment-rules', label: 'Assignment Rules', icon: '⇄', section: 'Lead Management' },
  { to: '/settings/lead-statuses', label: 'Lead Statuses', icon: '◔', section: 'Lead Management' },
  { to: '/settings/lead-sources', label: 'Lead Sources', icon: '◎', section: 'Lead Management' },
  { to: '/follow-ups', label: 'Follow-ups', icon: '◷', section: 'CRM & Clients' },
  { to: '/clients', label: 'Clients', icon: '👥', section: 'CRM & Clients' },
  { to: '/ca-partners', label: 'CA Partners', icon: '⚖', section: 'CRM & Clients' },
  { to: '/performance-marketing', label: 'Performance Marketing', icon: '▥', section: 'Marketing' },
  { to: '/social-media', label: 'Social Media Marketing', icon: '✦', section: 'Marketing' },
  { to: '/email-marketing', label: 'Email Marketing', icon: '✉', section: 'Marketing' },
  { to: '/visiting-cards', label: 'Visiting Cards', icon: '▣', section: 'Marketing' },
  { to: '/whatsapp/inbox', label: 'WhatsApp Inbox', icon: '💬', section: 'WhatsApp' },
  { to: '/whatsapp/settings', label: 'WhatsApp Settings', icon: '⚙', section: 'WhatsApp' },
  { to: '/whatsapp/automations', label: 'WhatsApp Automations', icon: '⇄', section: 'WhatsApp' },
  { to: '/whatsapp/templates', label: 'WhatsApp Templates', icon: '▤', section: 'WhatsApp' },
  { to: '/team', label: 'Team', icon: '👥', section: 'Team' },
  { to: '/attendance', label: 'Attendance Management', icon: '☑', section: 'Team' },
  { to: '/audit', label: 'Audit', icon: '☰', section: 'Admin & Support' },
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
  const [actionsAnchor, setActionsAnchor] = useState<HTMLElement | null>(null);
  const [bellAnchor, setBellAnchor] = useState<HTMLElement | null>(null);
  const [searchValue, setSearchValue] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;

  const items: NavItem[] = NAV.filter((item) => {
    if (item.to === '/workspaces') return true;
    if (!session?.activeTenantId) return false;
    if (item.to === '/audit') return canReadAudit(role);
    if (
      item.to === '/assignment-rules' || item.to === '/integrations'
      || item.to === '/settings/lead-sources' || item.to === '/settings/lead-statuses'
    ) return canManageSettings(role);
    if (
      item.to === '/performance-marketing' || item.to === '/social-media' || item.to === '/email-marketing'
    ) return canViewMarketing(role);
    if (item.to === '/attendance') return canManageAttendance(role);
    if (
      item.to === '/whatsapp/settings' || item.to === '/whatsapp/templates' || item.to === '/whatsapp/automations'
    ) return canViewMarketing(role);
    return true;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });
  const whatsappUnread = useQuery({
    queryKey: queryKeys.whatsappUnread(tenantId),
    queryFn: whatsAppApi.unreadCount,
    enabled: Boolean(tenantId),
    refetchInterval: 10_000,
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

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen().catch(() => undefined);
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    const query = searchValue.trim();
    navigate(query ? `/leads?q=${encodeURIComponent(query)}` : '/leads');
  }

  const workspaceName = session?.workspaces.find((workspace) => workspace.id === session.activeTenantId)?.name;
  const checkedIn = me?.checkedIn ?? true;
  const onLeave = me?.onLeave ?? false;

  const sections = Array.from(new Set(items.map((i) => i.section)));

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ px: 2, gap: 1.25, minHeight: 64 }}>
        <Box
          sx={{
            width: 36, height: 36, borderRadius: 2, flexShrink: 0,
            background: 'linear-gradient(135deg, #1a56db 0%, #3b82f6 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontWeight: 800, fontSize: 16,
            boxShadow: '0 4px 10px rgba(26,86,219,0.35)',
          }}
        >
          L
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={800} noWrap sx={{ lineHeight: 1.2, letterSpacing: '-0.01em' }}>
            LeadFlow
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', fontSize: 11, lineHeight: 1.3 }}>
            Grow faster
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
              {items.filter((i) => i.section === section).map((item) => (
                <ListItem key={item.to} disablePadding sx={{ px: 1 }}>
                  <ListItemButton
                    component={NavLink}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    sx={{ gap: 1, py: 1, px: 1 }}
                  >
                    <Box component="span" aria-hidden sx={{ width: 18, flexShrink: 0, textAlign: 'center', fontSize: 14, lineHeight: 1, color: 'inherit', opacity: 0.9 }}>
                      {item.icon}
                    </Box>
                    <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 12.5, fontWeight: 500, noWrap: true }} />
                    {item.to === '/whatsapp/inbox' && (whatsappUnread.data?.count ?? 0) > 0 && (
                      <Box
                        sx={{
                          minWidth: 20, height: 20, borderRadius: 999, bgcolor: '#dc2626', color: '#fff',
                          fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', px: 0.5, flexShrink: 0,
                        }}
                      >
                        {whatsappUnread.data!.count}
                      </Box>
                    )}
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Box>
        ))}
      </Box>
      <Divider />
      {session && (
        <Box sx={{ px: 2, py: 1.25, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="caption" color="text.secondary">Shortcuts&nbsp;&nbsp;Ctrl&nbsp;K</Typography>
          <Typography variant="caption" color="text.secondary">▦</Typography>
        </Box>
      )}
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
          <Box
            sx={{
              display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 0.75,
              bgcolor: '#eff6ff', border: '1px solid #dbeafe', borderRadius: 999,
              px: 1.75, py: 0.75, flexShrink: 0, maxWidth: 320,
            }}
          >
            <Box component="span" aria-hidden sx={{ fontSize: 14 }}>🏢</Box>
            <Typography variant="body2" fontWeight={700} noWrap color="#1e3a8a">
              {workspaceName ?? 'Universal Lead Management'}
            </Typography>
            <Typography variant="caption" noWrap sx={{ color: '#3b74e8', display: { lg: 'block', display: 'none' } }}>
              · Manage smarter, grow faster
            </Typography>
          </Box>
          <Box sx={{ flexGrow: 1, display: { xs: 'none', lg: 'block' }, maxWidth: 520, mx: 'auto' }}>
            <Box component="form" onSubmit={handleSearchSubmit}>
              <TextField
                size="small"
                fullWidth
                placeholder="Search clients, tasks, invoices..."
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                inputRef={searchRef}
                inputProps={{ 'aria-label': 'Search leads' }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Box component="span" sx={{ fontSize: 15, color: 'text.secondary' }}>⌕</Box>
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 0.75, py: 0.25, bgcolor: 'background.default' }}>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Ctrl K</Typography>
                      </Box>
                    </InputAdornment>
                  ),
                }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 999, bgcolor: '#f9fafb' } }}
              />
            </Box>
          </Box>
          <Box sx={{ flexGrow: 1, display: { xs: 'block', lg: 'none' } }} />
          <Button
            variant="outlined"
            size="small"
            onClick={(event) => setActionsAnchor(event.currentTarget)}
            sx={{ borderRadius: 2, whiteSpace: 'nowrap' }}
          >
            Actions ▾
          </Button>
          <Menu anchorEl={actionsAnchor} open={Boolean(actionsAnchor)} onClose={() => setActionsAnchor(null)}>
            {items.map((item) => (
              <MenuItem
                key={item.to}
                onClick={() => { setActionsAnchor(null); navigate(item.to); }}
              >
                {item.label}
              </MenuItem>
            ))}
          </Menu>
          {session?.activeTenantId && me && (
            <Tooltip title={checkedIn ? 'You are checked in for assignment' : 'Check in to receive leads'}>
              <Button
                variant="contained"
                size="small"
                disabled={availability.isPending}
                onClick={() => availability.mutate({ checkedIn: !checkedIn })}
                sx={{
                  whiteSpace: 'nowrap', borderRadius: 2, px: 1.75,
                  ...(checkedIn
                    ? { bgcolor: '#16a085', '&:hover': { bgcolor: '#12876f' } }
                    : { bgcolor: 'transparent', color: 'success.main', border: '1px solid', borderColor: 'success.main', boxShadow: 'none' }),
                }}
              >
                {checkedIn ? 'Checked in' : 'Check in'}
              </Button>
            </Tooltip>
          )}
          <Tooltip title="Toggle full screen">
            <IconButton aria-label="Toggle full screen" onClick={toggleFullscreen} sx={{ color: 'text.secondary' }}>
              <Box component="span" sx={{ fontSize: 16, lineHeight: 1 }}>⛶</Box>
            </IconButton>
          </Tooltip>
          <IconButton aria-label="Notifications" onClick={(event) => setBellAnchor(event.currentTarget)} sx={{ color: 'text.secondary' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          </IconButton>
          <Menu anchorEl={bellAnchor} open={Boolean(bellAnchor)} onClose={() => setBellAnchor(null)}>
            <MenuItem disabled>No notifications</MenuItem>
          </Menu>
          <Box onClick={(event) => setMenuAnchor(event.currentTarget)} sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer', ml: 0.5 }}>
            <Avatar sx={{ width: 36, height: 36, bgcolor: 'primary.main', fontSize: 13, fontWeight: 700 }}>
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
        <Drawer variant="permanent" open sx={{ display: { xs: 'none', sm: 'block' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box', bgcolor: '#ffffff' } }}>
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, sm: 3 }, mt: '64px', minWidth: 0, bgcolor: 'background.default' }}>
        {children}
      </Box>
    </Box>
  );
}
