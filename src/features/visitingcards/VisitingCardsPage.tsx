import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { membersApi } from '../../lib/api/members';
import { visitingCardsApi } from '../../lib/api/visitingCards';
import type { MemberResponse, UpsertVisitingCard, VisitingCardResponse } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { queryKeys } from '../../lib/queryKeys';
import { VisitingCardPreview } from './VisitingCardPreview';

interface CardForm {
  userId: string; name: string; designation: string; company: string; phone: string;
  whatsappNumber: string; email: string; website: string; officeAddress: string;
  linkedinUrl: string; photoData: string | null; theme: string; active: boolean;
}

const EMPTY_FORM: CardForm = {
  userId: '', name: '', designation: '', company: 'Ofin Legal', phone: '', whatsappNumber: '',
  email: '', website: '', officeAddress: '', linkedinUrl: '', photoData: null, theme: 'classic', active: true,
};

function downloadDataUrl(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

function downloadPng(node: HTMLDivElement, slug: string) {
  return toPng(node, { cacheBust: true }).then((url) => downloadDataUrl(url, `${slug}.png`));
}

async function downloadPdf(node: HTMLDivElement, slug: string) {
  const url = await toPng(node, { cacheBust: true });
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [105, 60] });
  pdf.addImage(url, 'PNG', 0, 0, 105, 60);
  pdf.save(`${slug}.pdf`);
}

function VisitingCardTile({
  card,
  onEdit,
  onDelete,
  onToggleActive,
  toggling,
  onNotice,
}: {
  card: VisitingCardResponse;
  onEdit: (card: VisitingCardResponse) => void;
  onDelete: (card: VisitingCardResponse) => void;
  onToggleActive: (card: VisitingCardResponse, active: boolean) => void;
  toggling: boolean;
  onNotice: (message: string) => void;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const publicUrl = `${window.location.origin}/card/${card.slug}`;

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(publicUrl, { margin: 1, width: 180 })
      .then((url) => { if (alive) setQrDataUrl(url); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [publicUrl]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      onNotice('Link copied.');
    } catch {
      onNotice(publicUrl);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, opacity: card.active ? 1 : 0.72 }}>
      <Stack spacing={1.75} alignItems="center">
        <VisitingCardPreview ref={previewRef} card={card} />
        <Stack direction="row" spacing={1.5} alignItems="center">
          {qrDataUrl && (
            <Box
              component="img"
              src={qrDataUrl}
              alt={`QR code for ${card.name}`}
              sx={{ width: 64, height: 64, border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 0.25, bgcolor: '#fff' }}
            />
          )}
          <Box>
            <Typography variant="caption" color="text.secondary" display="block">Public link</Typography>
            <Box
              component="a"
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              sx={{ fontSize: 12.5, color: '#2563eb', wordBreak: 'break-all' }}
            >
              {publicUrl}
            </Box>
            <Chip
              label={card.active ? 'Active' : 'Inactive'}
              size="small"
              sx={card.active
                ? { bgcolor: '#dcfce7', color: '#16a34a', fontWeight: 700, mt: 0.75 }
                : { bgcolor: '#f3f4f6', color: '#6b7280', fontWeight: 700, mt: 0.75 }}
            />
          </Box>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', justifyContent: 'center', rowGap: 0.75 }}>
          <Button size="small" variant="outlined" onClick={() => { void copyLink(); }}>Copy link</Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() => { if (previewRef.current) void downloadPng(previewRef.current, card.slug).catch(() => onNotice('Unable to download PNG.')); }}
          >
            Download PNG
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() => { if (previewRef.current) void downloadPdf(previewRef.current, card.slug).catch(() => onNotice('Unable to download PDF.')); }}
          >
            Download PDF
          </Button>
          <Tooltip title="Edit card">
            <IconButton aria-label={`Edit card for ${card.name}`} size="small" onClick={() => onEdit(card)} sx={{ color: 'text.secondary' }}>✎</IconButton>
          </Tooltip>
          <Tooltip title="Delete card">
            <IconButton aria-label={`Delete card for ${card.name}`} size="small" onClick={() => onDelete(card)} sx={{ color: 'error.main' }}>🗑</IconButton>
          </Tooltip>
        </Stack>
        <FormControlLabel
          control={(
            <Switch
              size="small"
              checked={card.active}
              disabled={toggling}
              onChange={(event) => onToggleActive(card, event.target.checked)}
              inputProps={{ 'aria-label': `Active for ${card.name}` }}
            />
          )}
          label={card.active ? 'Active' : 'Inactive'}
        />
      </Stack>
    </Paper>
  );
}

export function VisitingCardsPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VisitingCardResponse | null>(null);
  const [form, setForm] = useState<CardForm>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<VisitingCardResponse | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const cards = useQuery({
    queryKey: queryKeys.visitingCards(tenantId),
    queryFn: visitingCardsApi.list,
    enabled: Boolean(tenantId),
  });

  const members = useQuery<MemberResponse[]>({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId) && formOpen,
  });

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.visitingCards(tenantId) });
  };

  const toPayload = (): UpsertVisitingCard => ({
    userId: form.userId || null,
    name: form.name.trim(),
    designation: form.designation.trim() || null,
    company: form.company,
    phone: form.phone.trim() || null,
    whatsappNumber: form.whatsappNumber.trim() || null,
    email: form.email.trim() || null,
    website: form.website.trim() || null,
    officeAddress: form.officeAddress.trim() || null,
    linkedinUrl: form.linkedinUrl.trim() || null,
    photoData: form.photoData,
    theme: form.theme,
    active: form.active,
  });

  const saveMutation = useMutation({
    mutationFn: () => (editing ? visitingCardsApi.update(editing.id, toPayload()) : visitingCardsApi.create(toPayload())),
    onSuccess: async () => {
      setFormOpen(false);
      setEditing(null);
      setSnackbar(editing ? 'Card updated.' : 'Card created.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to save card.'),
  });

  const toggleMutation = useMutation({
    mutationFn: (input: { id: string; active: boolean }) => visitingCardsApi.setActive(input.id, input.active),
    onSuccess: async () => {
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to change card status.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => visitingCardsApi.remove(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSnackbar('Card deleted.');
      await invalidate();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete card.'),
  });

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setFormOpen(true); };
  const openEdit = (card: VisitingCardResponse) => {
    setEditing(card);
    setForm({
      userId: card.userId ?? '', name: card.name, designation: card.designation ?? '', company: card.company,
      phone: card.phone ?? '', whatsappNumber: card.whatsappNumber ?? '', email: card.email ?? '',
      website: card.website ?? '', officeAddress: card.officeAddress ?? '', linkedinUrl: card.linkedinUrl ?? '',
      photoData: card.photoData, theme: card.theme, active: card.active,
    });
    setFormOpen(true);
  };

  const handlePhoto = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showError(new Error('Please choose an image file.'), 'Please choose an image file.');
      return;
    }
    if (file.size > 1_500_000) {
      setSnackbar('Photo is too large (max 1.5 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((prev) => ({ ...prev, photoData: String(reader.result) }));
    reader.readAsDataURL(file);
  };

  const handleEmployeeSelect = (userId: string) => {
    const member = (members.data ?? []).find((m) => m.userId === userId);
    setForm((prev) => ({
      ...prev,
      userId,
      name: prev.name.trim() ? prev.name : (member?.fullName ?? prev.name),
      email: prev.email.trim() ? prev.email : (member?.email ?? prev.email),
    }));
  };

  const runExport = () => {
    const rows = (cards.data ?? []).filter((c) => !search.trim() || c.name.toLowerCase().includes(search.trim().toLowerCase()));
    exportToExcel('visiting-cards', rows, [
      { header: 'Name', value: (r) => r.name },
      { header: 'Designation', value: (r) => r.designation ?? '' },
      { header: 'Company', value: (r) => r.company },
      { header: 'Phone', value: (r) => r.phone ?? '' },
      { header: 'Email', value: (r) => r.email ?? '' },
      { header: 'Link', value: (r) => `${window.location.origin}/card/${r.slug}` },
    ], 'Visiting Cards');
    setSnackbar('Export downloaded.');
  };

  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  const visibleCards = (cards.data ?? []).filter((card) =>
    !search.trim() || card.name.toLowerCase().includes(search.trim().toLowerCase()));

  const previewCard = {
    name: form.name,
    designation: form.designation || null,
    company: form.company,
    phone: form.phone || null,
    whatsappNumber: form.whatsappNumber || null,
    email: form.email || null,
    website: form.website || null,
    officeAddress: form.officeAddress || null,
    linkedinUrl: form.linkedinUrl || null,
    photoData: form.photoData,
    theme: (form.theme as VisitingCardResponse['theme']) || 'classic',
  };

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'flex-start' }}>
        <div>
          <Typography variant="h4" component="h1">Visiting Cards</Typography>
          <Typography color="text.secondary">Digital visiting cards for your team</Typography>
        </div>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={runExport} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
            Export to Excel
          </Button>
          <Button variant="contained" onClick={openAdd}>+ Create card</Button>
        </Stack>
      </Stack>

      <TextField
        size="small"
        placeholder="Search by name..."
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        inputProps={{ 'aria-label': 'Search cards' }}
        sx={{ maxWidth: 380, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <Box component="span" sx={{ color: 'text.secondary', fontSize: 15, lineHeight: 1 }}>⌕</Box>
            </InputAdornment>
          ),
        }}
      />

      {cards.isLoading && <LoadingView label="Loading cards…" />}
      {cards.isError && <ErrorView message="Unable to load visiting cards." onRetry={() => cards.refetch()} />}
      {cards.data && visibleCards.length === 0 && (
        <Paper variant="outlined" sx={{ borderRadius: 2 }}>
          <EmptyState
            title={search ? 'No cards match your search' : 'No visiting cards yet'}
            description={search ? 'Try a different name.' : 'Create a digital card for a team member to share by link or QR code.'}
            action={!search ? <Button variant="contained" onClick={openAdd}>+ Create card</Button> : undefined}
          />
        </Paper>
      )}
      {visibleCards.length > 0 && (
        <Grid container spacing={2.5}>
          {visibleCards.map((card) => (
            <Grid key={card.id} size={{ xs: 12, md: 6, xl: 4 }}>
              <VisitingCardTile
                card={card}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
                onToggleActive={(c, active) => toggleMutation.mutate({ id: c.id, active })}
                toggling={toggleMutation.isPending}
                onNotice={setSnackbar}
              />
            </Grid>
          ))}
        </Grid>
      )}

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Edit card' : 'Create card'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2.5} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12, md: 7 }}>
              <Stack spacing={1.5}>
                <TextField
                  select
                  label="Employee"
                  fullWidth
                  value={form.userId}
                  onChange={(event) => handleEmployeeSelect(event.target.value)}
                >
                  <MenuItem value="">None (manual)</MenuItem>
                  {(members.data ?? []).map((member) => (
                    <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                  ))}
                </TextField>
                <TextField label="Name" fullWidth required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <Stack direction="row" spacing={1.5}>
                  <TextField label="Designation" fullWidth value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
                  <TextField label="Company" select fullWidth value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })}>
                    <MenuItem value="Ofin Legal">Ofin Legal</MenuItem>
                    <MenuItem value="Ofin Global">Ofin Global</MenuItem>
                  </TextField>
                </Stack>
                <Stack direction="row" spacing={1.5}>
                  <TextField label="Phone" fullWidth value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  <TextField label="WhatsApp number" fullWidth value={form.whatsappNumber} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })} />
                </Stack>
                <TextField label="Email" type="email" fullWidth value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                <Stack direction="row" spacing={1.5}>
                  <TextField label="Website" fullWidth value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
                  <TextField label="LinkedIn URL" fullWidth value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} />
                </Stack>
                <TextField label="Office address" fullWidth multiline minRows={2} value={form.officeAddress} onChange={(e) => setForm({ ...form, officeAddress: e.target.value })} />
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <TextField label="Theme" select fullWidth value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
                    <MenuItem value="classic">Classic</MenuItem>
                    <MenuItem value="modern">Modern</MenuItem>
                    <MenuItem value="minimal">Minimal</MenuItem>
                  </TextField>
                  <FormControlLabel
                    control={<Switch checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} inputProps={{ 'aria-label': 'Card active' }} />}
                    label="Active"
                  />
                </Stack>
                <Box>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(event) => {
                      handlePhoto(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                  <Button variant="outlined" size="small" onClick={() => photoInputRef.current?.click()}>
                    Upload photo
                  </Button>
                  {form.photoData && (
                    <Button size="small" color="error" onClick={() => setForm({ ...form, photoData: null })}>
                      Remove photo
                    </Button>
                  )}
                </Box>
              </Stack>
            </Grid>
            <Grid size={{ xs: 12, md: 5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>
                LIVE PREVIEW
              </Typography>
              <VisitingCardPreview card={previewCard} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!form.name.trim() || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {editing ? 'Save changes' : 'Create card'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete card?</DialogTitle>
        <DialogContent>
          <Typography>Delete the visiting card for {deleteTarget?.name}? Its public link will stop working.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={deleteMutation.isPending} onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
