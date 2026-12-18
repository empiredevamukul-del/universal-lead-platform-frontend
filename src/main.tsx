import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider, alpha, createTheme } from '@mui/material/styles';
import { App } from './app/App';
import { AuthProvider } from './app/AuthProvider';
import { QueryProvider } from './app/QueryProvider';
import './styles.css';

const primary = '#1a56db';
const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: primary, dark: '#1648b8', light: '#3b74e8', contrastText: '#ffffff' },
    secondary: { main: '#0ea5a3' },
    background: { default: '#f3f4f6', paper: '#ffffff' },
    text: { primary: '#111827', secondary: '#6b7280' },
    divider: '#e5e7eb',
    success: { main: '#16a34a', dark: '#15803d' },
    warning: { main: '#f59e0b' },
    error: { main: '#dc2626' },
  },
  typography: {
    fontFamily: '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    h4: { fontSize: '1.5rem', lineHeight: 1.25, fontWeight: 700, letterSpacing: '-0.01em' },
    h5: { fontSize: '1.25rem', lineHeight: 1.3, fontWeight: 700, letterSpacing: '-0.01em' },
    h6: { fontSize: '1rem', lineHeight: 1.35, fontWeight: 600 },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: '#f3f4f6' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, paddingInline: 16 },
        outlined: {
          borderColor: '#d1d5db',
          color: '#374151',
          '&:hover': { borderColor: '#9ca3af', backgroundColor: '#f9fafb' },
        },
        containedPrimary: {
          boxShadow: `0 2px 6px ${alpha(primary, 0.28)}`,
          '&:hover': { boxShadow: `0 4px 12px ${alpha(primary, 0.35)}` },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
        outlined: { borderColor: '#e5e7eb' },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontSize: 13,
          fontWeight: 600,
          color: '#6b7280',
          backgroundColor: '#f9fafb',
          borderBottom: '1px solid #e5e7eb',
          whiteSpace: 'nowrap',
        },
        body: { borderBottom: '1px solid #eef0f3', fontSize: 14, color: '#374151' },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: { '&:hover td': { backgroundColor: '#f9fafb' } },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, borderRadius: 999, fontSize: 12 },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, minHeight: 44 },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: { height: 3, borderRadius: 3 },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { borderRight: '1px solid #e5e7eb' },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#ffffff',
          color: '#111827',
          boxShadow: '0 1px 0 #e5e7eb',
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          marginInline: 8,
          marginBlock: 1,
          minHeight: 40,
          '&.active': {
            backgroundColor: '#eaf4ff',
            color: primary,
            boxShadow: 'inset 3px 0 0 ' + primary,
            '& .MuiListItemText-primary': { fontWeight: 700 },
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#fff',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: '#d1d5db' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#9ca3af' },
        },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        root: { width: 42, height: 26, padding: 0 },
        switchBase: {
          padding: 3,
          '&.Mui-checked': { transform: 'translateX(16px)', color: '#fff' },
          '&.Mui-checked + .MuiSwitch-track': { backgroundColor: primary, borderColor: primary },
        },
        thumb: { width: 20, height: 20 },
        track: { borderRadius: 999, backgroundColor: '#d1d5db', opacity: 1 },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 14, boxShadow: '0 16px 48px rgba(26,34,53,0.16)' },
      },
    },
  },
});

const root = document.getElementById('root');
if (!root) {
  throw new Error('Root element is missing from index.html');
}

createRoot(root).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <QueryProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </QueryProvider>
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);

