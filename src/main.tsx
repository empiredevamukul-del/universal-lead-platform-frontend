import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider, alpha, createTheme } from '@mui/material/styles';
import { App } from './app/App';
import { AuthProvider } from './app/AuthProvider';
import { QueryProvider } from './app/QueryProvider';
import './styles.css';

const primary = '#4f6bed';
const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: primary, dark: '#3b57d6', light: '#7a90f3', contrastText: '#ffffff' },
    secondary: { main: '#0ea5a3' },
    background: { default: '#f4f7fb', paper: '#ffffff' },
    text: { primary: '#1a2235', secondary: '#6b7a90' },
    divider: '#e6eaf2',
    success: { main: '#22a06a' },
    warning: { main: '#f59e0b' },
    error: { main: '#e05252' },
  },
  typography: {
    fontFamily: '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    h4: { fontWeight: 700, letterSpacing: '-0.02em' },
    h5: { fontWeight: 700, letterSpacing: '-0.01em' },
    h6: { fontWeight: 700, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  shape: { borderRadius: 10 },
  shadows: [
    'none',
    '0 1px 2px rgba(26,34,53,0.04), 0 1px 3px rgba(26,34,53,0.02)',
    '0 2px 8px rgba(26,34,53,0.06), 0 1px 2px rgba(26,34,53,0.03)',
    '0 4px 12px rgba(26,34,53,0.08), 0 2px 4px rgba(26,34,53,0.03)',
    '0 8px 24px rgba(26,34,53,0.10), 0 2px 6px rgba(26,34,53,0.04)',
    ...Array(20).fill('0 8px 24px rgba(26,34,53,0.10)'),
  ] as any,
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: '#f4f7fb' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, paddingInline: 16 },
        containedPrimary: {
          boxShadow: `0 2px 6px ${alpha(primary, 0.28)}`,
          '&:hover': { boxShadow: `0 4px 12px ${alpha(primary, 0.35)}` },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
        outlined: { borderColor: '#e6eaf2' },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontSize: 12,
          fontWeight: 700,
          color: '#6b7a90',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #e6eaf2',
          whiteSpace: 'nowrap',
        },
        body: { borderBottom: '1px solid #eef1f6', fontSize: 14 },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: { '&:hover td': { backgroundColor: '#f8faff' } },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, borderRadius: 6 },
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
        paper: { borderRight: '1px solid #e6eaf2' },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#ffffff',
          color: '#1a2235',
          boxShadow: '0 1px 0 #e6eaf2',
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          marginInline: 8,
          marginBlock: 2,
          '&.active': {
            backgroundColor: alpha(primary, 0.10),
            color: primary,
            '& .MuiListItemText-primary': { fontWeight: 700 },
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#fff',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: '#dbe2ee' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#b9c7e6' },
        },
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

