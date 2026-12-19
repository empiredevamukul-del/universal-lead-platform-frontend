import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { leadsApi } from '../../lib/api/leads';
import { membersApi } from '../../lib/api/members';
import { whatsAppApi, whatsAppTemplatesApi } from '../../lib/api/whatsapp';
import type { WhatsAppConversationResponse, WhatsAppMessageResponse } from '../../lib/api/types';
import { formatDateIst, formatTimeIst } from '../../lib/formatDate';
import { queryKeys } from '../../lib/queryKeys';

const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'UNREAD', label: 'Unread' },
  { value: 'MINE', label: 'Assigned to me' },
  { value: 'UNASSIGNED', label: 'Unassigned' },
] as const;

const EMOJIS = ['😀', '😂', '😊', '👍', '🙏', '🎉', '✅', '📄', '💬', '❤️', '🔥', '👋'];
const AVATAR_COLORS = ['#2563eb', '#16a085', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#dc2626'];

function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

function avatarColor(name: string | null | undefined): string {
  if (!name) return '#6b7280';
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function conversationTitle(contact: WhatsAppConversationResponse): string {
  return contact.displayName?.trim() ? contact.displayName : contact.phone;
}

function friendlyTime(iso: string | null): string {
  if (!iso) return '';
  const today = formatDateIst(new Date().toISOString());
  const day = formatDateIst(iso);
  return day === today ? formatTimeIst(iso) : day;
}

function deliveryTicks(status: string): string {
  if (status === 'READ') return '✓✓';
  if (status === 'DELIVERED') return '✓✓';
  if (status === 'SENT') return '✓';
  if (status === 'FAILED') return '!';
  return '';
}

interface PendingMedia {
  mediaType: 'IMAGE' | 'DOCUMENT' | 'AUDIO';
  mediaUrl: string;
  mediaName: string;
}

export function WhatsAppInboxPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingMedia, setPendingMedia] = useState<PendingMedia | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [templateAnchor, setTemplateAnchor] = useState<HTMLElement | null>(null);
  const [quickAnchor, setQuickAnchor] = useState<HTMLElement | null>(null);
  const [templateDialog, setTemplateDialog] = useState<string | null>(null);
  const [templateParams, setTemplateParams] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [simulateOpen, setSimulateOpen] = useState(false);
  const [simPhone, setSimPhone] = useState('');
  const [simName, setSimName] = useState('');
  const [simText, setSimText] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickText, setQuickText] = useState('');
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const conversations = useQuery({
    queryKey: queryKeys.whatsappConversations(tenantId, { search, filter }),
    queryFn: () => whatsAppApi.listConversations({ page: 0, size: 50, search: search || undefined, filter }),
    enabled: Boolean(tenantId),
    refetchInterval: 4000,
  });

  const items = conversations.data?.items ?? [];
  const selected: WhatsAppConversationResponse | undefined =
    items.find((c) => c.contactId === selectedId) ?? items[0];

  const messages = useQuery({
    queryKey: queryKeys.whatsappMessages(selected?.contactId ?? ''),
    queryFn: async () => {
      const result = await whatsAppApi.listMessages(selected!.contactId);
      void queryClient.invalidateQueries({ queryKey: queryKeys.whatsappUnread(tenantId) });
      return result;
    },
    enabled: Boolean(selected?.contactId),
    refetchInterval: 4000,
  });

  const lead = useQuery({
    queryKey: queryKeys.leadDetail(selected?.leadId ?? ''),
    queryFn: () => leadsApi.get(selected!.leadId!),
    enabled: Boolean(selected?.leadId),
  });

  const members = useQuery({
    queryKey: queryKeys.members(tenantId),
    queryFn: membersApi.list,
    enabled: Boolean(tenantId),
  });

  const templates = useQuery({
    queryKey: queryKeys.whatsappTemplates(tenantId),
    queryFn: whatsAppTemplatesApi.list,
    enabled: Boolean(tenantId),
    refetchInterval: 30000,
  });

  const quickReplies = useQuery({
    queryKey: queryKeys.whatsappQuickReplies(tenantId),
    queryFn: whatsAppApi.listQuickReplies,
    enabled: Boolean(tenantId),
  });

  const settings = useQuery({
    queryKey: queryKeys.whatsappSettings(tenantId),
    queryFn: whatsAppApi.getSettings,
    enabled: Boolean(tenantId),
  });

  const sandbox = settings.data?.sandbox ?? true;
  const approvedTemplates = (templates.data ?? []).filter((t) => sandbox || t.status === 'APPROVED');

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidateChats = async () => {
    await queryClient.invalidateQueries({ queryKey: ['whatsapp', tenantId] });
  };

  const sendMutation = useMutation({
    mutationFn: () => whatsAppApi.sendMessage(selected!.contactId, {
      body: draft,
      mediaType: pendingMedia?.mediaType,
      mediaUrl: pendingMedia?.mediaUrl,
      mediaName: pendingMedia?.mediaName,
    }),
    onSuccess: async () => {
      setDraft('');
      setPendingMedia(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.whatsappMessages(selected?.contactId ?? '') });
      await invalidateChats();
    },
    onError: (error: unknown) => showError(error, 'Unable to send message.'),
  });

  const sendTemplateMutation = useMutation({
    mutationFn: () => whatsAppApi.sendTemplate(selected!.contactId, templateDialog!, templateParams),
    onSuccess: async () => {
      setTemplateDialog(null);
      setTemplateParams([]);
      setTemplateAnchor(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.whatsappMessages(selected?.contactId ?? '') });
      await invalidateChats();
      setSnackbar('Template sent.');
    },
    onError: (error: unknown) => showError(error, 'Unable to send template.'),
  });

  const assignMutation = useMutation({
    mutationFn: (userId: string | null) => whatsAppApi.assignConversation(selected!.contactId, userId),
    onSuccess: async () => { await invalidateChats(); },
    onError: (error: unknown) => showError(error, 'Unable to assign conversation.'),
  });

  const tagsMutation = useMutation({
    mutationFn: (tags: string[]) => whatsAppApi.updateTags(selected!.contactId, tags),
    onSuccess: async () => { await invalidateChats(); },
    onError: (error: unknown) => showError(error, 'Unable to update tags.'),
  });

  const createLeadMutation = useMutation({
    mutationFn: () => whatsAppApi.createLeadFromChat(selected!.contactId),
    onSuccess: async (result) => {
      setSnackbar('Lead created from chat.');
      await queryClient.invalidateQueries({ queryKey: queryKeys.leadDetail(result.leadId) });
      await invalidateChats();
    },
    onError: (error: unknown) => showError(error, 'Unable to create lead.'),
  });

  const addNoteMutation = useMutation({
    mutationFn: () => leadsApi.addNote(selected!.leadId!, noteDraft.trim()),
    onSuccess: async () => {
      setNoteDraft('');
      setSnackbar('Note added.');
      await queryClient.invalidateQueries({ queryKey: queryKeys.leadDetail(selected?.leadId ?? '') });
    },
    onError: (error: unknown) => showError(error, 'Unable to add note.'),
  });

  const simulateMutation = useMutation({
    mutationFn: () => whatsAppApi.simulate({ phone: simPhone.trim(), text: simText.trim(), name: simName.trim() || null }),
    onSuccess: async (result) => {
      setSimulateOpen(false);
      setSelectedId(result.contactId);
      setFilter('ALL');
      await invalidateChats();
      setSnackbar('Simulated incoming message received.');
    },
    onError: (error: unknown) => showError(error, 'Unable to simulate message.'),
  });

  const quickReplyMutation = useMutation({
    mutationFn: () => whatsAppApi.createQuickReply({ title: quickTitle.trim(), text: quickText.trim() }),
    onSuccess: async () => {
      setQuickOpen(false);
      setQuickTitle('');
      setQuickText('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.whatsappQuickReplies(tenantId) });
      setSnackbar('Quick reply saved.');
    },
    onError: (error: unknown) => showError(error, 'Unable to save quick reply.'),
  });

  const groupedMessages = useMemo(() => {
    const groups: Array<{ day: string; messages: WhatsAppMessageResponse[] }> = [];
    (messages.data ?? []).forEach((message) => {
      const day = formatDateIst(message.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.day === day) {
        last.messages.push(message);
      } else {
        groups.push({ day, messages: [message] });
      }
    });
    return groups;
  }, [messages.data]);

  // Keep the thread scrolled to the latest message.
  const messageCount = messages.data?.length ?? 0;
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messageCount, selectedId]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2_000_000) {
      setSnackbar('File is too large (max 2 MB).');
      return;
    }
    const mediaType: PendingMedia['mediaType'] = file.type.startsWith('image/')
      ? 'IMAGE' : file.type.startsWith('audio/') ? 'AUDIO' : 'DOCUMENT';
    const reader = new FileReader();
    reader.onload = () => setPendingMedia({ mediaType, mediaUrl: String(reader.result), mediaName: file.name });
    reader.readAsDataURL(file);
  };

  const openTemplatePicker = (templateId: string) => {
    const template = approvedTemplates.find((t) => t.id === templateId);
    const count = template ? (template.body.match(/\{\{(\d+)\}\}/g) ?? [])
      .reduce((max, m) => Math.max(max, Number(m.replace(/\D/g, '')) || 0), 0) : 0;
    setTemplateParams(Array.from({ length: count }, () => ''));
    setTemplateDialog(templateId);
    setTemplateAnchor(null);
  };

  const selectedTemplate = approvedTemplates.find((t) => t.id === templateDialog);

  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  const locked = Boolean(selected && !selected.within24h);
  const doNotContact = Boolean(selected?.doNotContact);

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        <div>
          <Typography variant="h4" component="h1">WhatsApp Inbox</Typography>
          <Typography color="text.secondary">
            {sandbox ? 'Sandbox mode — messages are simulated until Meta credentials are saved in Settings.' : 'Live WhatsApp conversations'}
          </Typography>
        </div>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" size="small" onClick={() => setSimulateOpen(true)}>
            Simulate incoming message
          </Button>
        </Stack>
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', display: 'flex', height: 'calc(100vh - 230px)', minHeight: 560 }}>
        {/* Left: conversation list */}
        <Box sx={{ width: 320, flexShrink: 0, borderRight: '1px solid', borderColor: 'divider', display: 'flex', flexDirection: 'column', bgcolor: '#fff' }}>
          <Box sx={{ p: 1.5, pb: 1 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Search by name, number or message..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              inputProps={{ 'aria-label': 'Search conversations' }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Box component="span" sx={{ color: 'text.secondary', fontSize: 15, lineHeight: 1 }}>⌕</Box>
                  </InputAdornment>
                ),
              }}
              sx={{ '& .MuiOutlinedInput-root': { height: 36, borderRadius: 999 } }}
            />
            <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 0.75 }}>
              {FILTERS.map((f) => (
                <Chip
                  key={f.value}
                  label={f.label}
                  size="small"
                  onClick={() => setFilter(f.value)}
                  variant={filter === f.value ? 'filled' : 'outlined'}
                  color={filter === f.value ? 'primary' : 'default'}
                  sx={{ fontWeight: filter === f.value ? 700 : 500 }}
                />
              ))}
            </Stack>
          </Box>
          <Divider />
          <Box sx={{ flex: 1, overflowY: 'auto' }} role="list" aria-label="Conversations">
            {conversations.isLoading && <LoadingView label="Loading conversations…" />}
            {conversations.isError && (
              <Box sx={{ p: 2 }}>
                <ErrorView message="Unable to load conversations." onRetry={() => conversations.refetch()} />
              </Box>
            )}
            {conversations.data && items.length === 0 && !conversations.isLoading && (
              <Box sx={{ p: 2 }}>
                <EmptyState title="No conversations" description="Simulate an incoming message or wait for a WhatsApp message." />
              </Box>
            )}
            {items.map((contact) => {
              const title = conversationTitle(contact);
              const isSelected = selected?.contactId === contact.contactId;
              return (
                <Box
                  key={contact.contactId}
                  role="listitem"
                  onClick={() => setSelectedId(contact.contactId)}
                  sx={{
                    display: 'flex', gap: 1.25, px: 1.75, py: 1.5, cursor: 'pointer',
                    bgcolor: isSelected ? '#eaf4ff' : 'transparent',
                    borderLeft: isSelected ? '3px solid #2563eb' : '3px solid transparent',
                    '&:hover': { bgcolor: isSelected ? '#eaf4ff' : '#f9fafb' },
                  }}
                >
                  <Avatar sx={{ width: 40, height: 40, bgcolor: avatarColor(title), fontSize: 14, fontWeight: 700, flexShrink: 0 }}>
                    {initials(title)}
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                      <Typography sx={{ fontSize: 13.5, fontWeight: 700 }} noWrap>{title}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                        {friendlyTime(contact.lastMessageAt)}
                      </Typography>
                    </Stack>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ fontSize: 12.5 }}>
                        {contact.lastMessagePreview || contact.phone}
                      </Typography>
                      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexShrink: 0 }}>
                        {contact.doNotContact && (
                          <Chip label="Do not contact" size="small" sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, height: 20 }} />
                        )}
                        {contact.assignedName && (
                          <Tooltip title={`Assigned to ${contact.assignedName}`}>
                            <Avatar sx={{ width: 20, height: 20, fontSize: 9, fontWeight: 700, bgcolor: avatarColor(contact.assignedName) }}>
                              {initials(contact.assignedName)}
                            </Avatar>
                          </Tooltip>
                        )}
                        {contact.unreadCount > 0 && (
                          <Box
                            sx={{
                              minWidth: 20, height: 20, borderRadius: 999, bgcolor: '#dc2626', color: '#fff',
                              fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', px: 0.5,
                            }}
                          >
                            {contact.unreadCount}
                          </Box>
                        )}
                      </Stack>
                    </Stack>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>

        {/* Middle: thread + compose */}
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', bgcolor: '#f0f2f5' }}>
          {!selected ? (
            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}>
              <EmptyState title="Select a conversation" description="Messages from WhatsApp will appear here." />
            </Box>
          ) : (
            <>
              <Box sx={{ px: 2, py: 1.25, bgcolor: '#fff', borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Avatar sx={{ width: 38, height: 38, bgcolor: avatarColor(conversationTitle(selected)), fontSize: 14, fontWeight: 700 }}>
                  {initials(conversationTitle(selected))}
                </Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14 }} noWrap>{conversationTitle(selected)}</Typography>
                  <Typography variant="caption" color="text.secondary">{selected.phone}</Typography>
                </Box>
                <TextField
                  select
                  size="small"
                  label="Assign"
                  value={selected.assignedUserId ?? ''}
                  onChange={(event) => assignMutation.mutate(event.target.value || null)}
                  sx={{ minWidth: 170, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
                >
                  <MenuItem value="">Unassigned</MenuItem>
                  {(members.data ?? []).map((member) => (
                    <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                  ))}
                </TextField>
              </Box>

              <Box sx={{ flex: 1, overflowY: 'auto', px: 2.5, py: 2 }}>
                {messages.isLoading && <LoadingView label="Loading messages…" />}
                {messages.isError && <ErrorView message="Unable to load messages." onRetry={() => messages.refetch()} />}
                {messages.data && messages.data.length === 0 && (
                  <Typography color="text.secondary" sx={{ textAlign: 'center', mt: 4 }}>
                    Beginning of conversation
                  </Typography>
                )}
                {groupedMessages.map((group) => (
                  <Box key={group.day}>
                    <Box sx={{ display: 'flex', justifyContent: 'center', my: 1.5 }}>
                      <Chip label={group.day} size="small" sx={{ bgcolor: '#fff', border: '1px solid', borderColor: 'divider', fontSize: 11 }} />
                    </Box>
                    <Stack spacing={1}>
                      {group.messages.map((message) => {
                        const outgoing = message.direction === 'OUT';
                        return (
                          <Box key={message.id} sx={{ display: 'flex', justifyContent: outgoing ? 'flex-end' : 'flex-start' }}>
                            <Box
                              sx={{
                                maxWidth: '68%', borderRadius: 2, px: 1.5, py: 1,
                                bgcolor: outgoing ? '#d9fdd3' : '#ffffff',
                                border: '1px solid',
                                borderColor: outgoing ? '#b7e4a8' : '#e5e7eb',
                                boxShadow: '0 1px 1px rgba(17,24,39,0.06)',
                              }}
                            >
                              {message.mediaType === 'IMAGE' && message.mediaUrl && (
                                <Box component="img" src={message.mediaUrl} alt={message.mediaName ?? 'Image'} sx={{ maxWidth: 240, borderRadius: 1, display: 'block', mb: message.body ? 0.75 : 0 }} />
                              )}
                              {message.mediaType === 'DOCUMENT' && (
                                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>📄 {message.mediaName ?? 'Document'}</Typography>
                              )}
                              {message.mediaType === 'AUDIO' && (
                                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>🎵 {message.mediaName ?? 'Audio'}</Typography>
                              )}
                              {message.body && (
                                <Typography sx={{ fontSize: 13.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                  {message.body}
                                </Typography>
                              )}
                              <Stack direction="row" justifyContent="flex-end" alignItems="center" spacing={0.5} sx={{ mt: 0.25 }}>
                                <Typography variant="caption" color="text.secondary">{formatTimeIst(message.createdAt)}</Typography>
                                {outgoing && (
                                  <Tooltip title={message.sendError ?? message.status}>
                                    <Box
                                      component="span"
                                      sx={{
                                        fontSize: 11,
                                        color: message.status === 'FAILED' ? 'error.main' : message.status === 'READ' ? '#2563eb' : 'text.secondary',
                                      }}
                                    >
                                      {deliveryTicks(message.status)}
                                    </Box>
                                  </Tooltip>
                                )}
                              </Stack>
                              {message.status === 'FAILED' && message.sendError && (
                                <Typography variant="caption" color="error.main" display="block">{message.sendError}</Typography>
                              )}
                            </Box>
                          </Box>
                        );
                      })}
                    </Stack>
                  </Box>
                ))}
                <div ref={messagesEndRef} />
              </Box>

              <Box sx={{ bgcolor: '#fff', borderTop: '1px solid', borderColor: 'divider', px: 2, py: 1.5 }}>
                {doNotContact && (
                  <Alert severity="error" sx={{ mb: 1.5 }}>
                    This contact is marked <strong>Do not contact</strong>. Messages cannot be sent.
                  </Alert>
                )}
                {!doNotContact && locked && (
                  <Alert severity="warning" sx={{ mb: 1.5 }}>
                    Session expired. Send a template message to restart the conversation.
                  </Alert>
                )}
                {pendingMedia && (
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                    <Chip
                      label={`${pendingMedia.mediaType.toLowerCase()}: ${pendingMedia.mediaName}`}
                      onDelete={() => setPendingMedia(null)}
                      size="small"
                    />
                  </Stack>
                )}
                {emojiOpen && (
                  <Stack direction="row" spacing={0.5} sx={{ mb: 1, flexWrap: 'wrap' }}>
                    {EMOJIS.map((emoji) => (
                      <IconButton key={emoji} size="small" onClick={() => setDraft((prev) => prev + emoji)} aria-label={`Insert ${emoji}`}>
                        {emoji}
                      </IconButton>
                    ))}
                  </Stack>
                )}
                <Stack direction="row" spacing={1} alignItems="flex-end">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,audio/*,.pdf,.doc,.docx,.txt"
                    style={{ display: 'none' }}
                    onChange={(event) => {
                      handleFile(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                  <Tooltip title="Attach file">
                    <span>
                      <IconButton aria-label="Attach file" disabled={doNotContact || locked} onClick={() => fileInputRef.current?.click()}>
                        📎
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Emoji">
                    <IconButton aria-label="Emoji" onClick={() => setEmojiOpen((v) => !v)}>
                      😊
                    </IconButton>
                  </Tooltip>
                  <Button
                    variant="outlined"
                    size="small"
                    disabled={doNotContact}
                    onClick={(event) => setTemplateAnchor(event.currentTarget)}
                    sx={{ textTransform: 'none', flexShrink: 0 }}
                  >
                    Templates
                  </Button>
                  <Menu anchorEl={templateAnchor} open={Boolean(templateAnchor)} onClose={() => setTemplateAnchor(null)}>
                    {approvedTemplates.length === 0 && <MenuItem disabled>No approved templates</MenuItem>}
                    {approvedTemplates.map((template) => (
                      <MenuItem key={template.id} onClick={() => openTemplatePicker(template.id)}>
                        {template.name} ({template.language})
                      </MenuItem>
                    ))}
                  </Menu>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={(event) => setQuickAnchor(event.currentTarget)}
                    sx={{ textTransform: 'none', flexShrink: 0 }}
                  >
                    Quick replies
                  </Button>
                  <Menu anchorEl={quickAnchor} open={Boolean(quickAnchor)} onClose={() => setQuickAnchor(null)}>
                    {(quickReplies.data ?? []).length === 0 && <MenuItem disabled>No quick replies yet</MenuItem>}
                    {(quickReplies.data ?? []).map((reply) => (
                      <MenuItem
                        key={reply.id}
                        onClick={() => { setDraft(reply.text); setQuickAnchor(null); }}
                      >
                        {reply.title}
                      </MenuItem>
                    ))}
                    <Divider />
                    <MenuItem onClick={() => { setQuickAnchor(null); setQuickOpen(true); }}>+ New quick reply</MenuItem>
                  </Menu>
                  <TextField
                    fullWidth
                    multiline
                    minRows={1}
                    maxRows={4}
                    placeholder={doNotContact ? 'Do not contact' : locked ? 'Session expired — send a template' : 'Type a message…'}
                    value={draft}
                    disabled={doNotContact || locked}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        if ((draft.trim() || pendingMedia) && !sendMutation.isPending) {
                          sendMutation.mutate();
                        }
                      }
                    }}
                    inputProps={{ 'aria-label': 'Message text' }}
                  />
                  <Button
                    variant="contained"
                    disabled={doNotContact || locked || (!draft.trim() && !pendingMedia) || sendMutation.isPending}
                    onClick={() => sendMutation.mutate()}
                    sx={{ flexShrink: 0, height: 40 }}
                  >
                    Send
                  </Button>
                </Stack>
              </Box>
            </>
          )}
        </Box>

        {/* Right: contact / lead panel */}
        <Box sx={{ width: 300, flexShrink: 0, borderLeft: '1px solid', borderColor: 'divider', bgcolor: '#fff', overflowY: 'auto', p: 2, display: { xs: 'none', lg: 'block' } }}>
          {!selected ? (
            <EmptyState title="No conversation selected" description="Select a conversation to see contact details." />
          ) : (
            <Stack spacing={2}>
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>Contact</Typography>
              <Stack spacing={0.75}>
                <Typography variant="body2"><strong>Phone:</strong> {selected.phone}</Typography>
                <Typography variant="body2"><strong>Name:</strong> {conversationTitle(selected)}</Typography>
                {selected.doNotContact && (
                  <Chip label="Do not contact" size="small" sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, alignSelf: 'flex-start' }} />
                )}
              </Stack>

              <Divider />
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>Linked lead</Typography>
              {selected.leadId ? (
                lead.isLoading ? (
                  <LoadingView label="Loading lead…" />
                ) : lead.data ? (
                  <Stack spacing={1}>
                    <Button
                      variant="text"
                      onClick={() => navigate(`/leads/${selected.leadId}`)}
                      sx={{ justifyContent: 'flex-start', p: 0, minWidth: 0, fontWeight: 700, color: '#2563eb', textTransform: 'none', fontSize: 14 }}
                    >
                      {lead.data.lead.name}
                    </Button>
                    <Typography variant="body2"><strong>Status:</strong> {lead.data.stageName}</Typography>
                    <Typography variant="body2"><strong>Source:</strong> {lead.data.sourceName ?? selected.leadSourceName ?? 'WhatsApp'}</Typography>
                    <Typography variant="body2"><strong>Assignee:</strong> {lead.data.lead.ownerName ?? 'Unassigned'}</Typography>
                    <Typography variant="body2">
                      <strong>Next follow-up:</strong>{' '}
                      {lead.data.lead.nextFollowupAt ? formatDateIst(lead.data.lead.nextFollowupAt) : 'Nothing scheduled'}
                    </Typography>
                    <Box>
                      <Button variant="outlined" size="small" onClick={() => navigate(`/leads/${selected.leadId}`)}>
                        Open lead
                      </Button>
                    </Box>
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">Linked lead could not be loaded.</Typography>
                )
              ) : (
                <Stack spacing={1}>
                  <Typography variant="body2" color="text.secondary">No lead matches this number yet.</Typography>
                  <Button
                    variant="contained"
                    size="small"
                    disabled={createLeadMutation.isPending}
                    onClick={() => createLeadMutation.mutate()}
                  >
                    Create lead from chat
                  </Button>
                </Stack>
              )}

              <Divider />
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>Tags</Typography>
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
                {selected.tags.map((tag) => (
                  <Chip
                    key={tag}
                    label={tag}
                    size="small"
                    onDelete={() => tagsMutation.mutate(selected.tags.filter((t) => t !== tag))}
                  />
                ))}
                {selected.tags.length === 0 && (
                  <Typography variant="body2" color="text.secondary">No tags</Typography>
                )}
              </Stack>
              <TextField
                size="small"
                label="Add tag"
                fullWidth
                value={tagDraft}
                onChange={(event) => setTagDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && tagDraft.trim()) {
                    event.preventDefault();
                    tagsMutation.mutate([...selected.tags, tagDraft.trim()]);
                    setTagDraft('');
                  }
                }}
              />

              <Divider />
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>Notes</Typography>
              {selected.leadId ? (
                <Stack spacing={1}>
                  <TextField
                    label="Add a note"
                    fullWidth
                    multiline
                    minRows={3}
                    placeholder="Note for the linked lead…"
                    value={noteDraft}
                    onChange={(event) => setNoteDraft(event.target.value)}
                  />
                  <Box>
                    <Button
                      variant="outlined"
                      size="small"
                      disabled={!noteDraft.trim() || addNoteMutation.isPending}
                      onClick={() => addNoteMutation.mutate()}
                    >
                      Add note
                    </Button>
                  </Box>
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Create a lead from this chat to add notes.
                </Typography>
              )}
            </Stack>
          )}
        </Box>
      </Paper>

      <Dialog open={Boolean(templateDialog)} onClose={() => setTemplateDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Send template</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              {selectedTemplate?.body}
            </Typography>
            {selectedTemplate && templateParams.map((value, index) => (
              <TextField
                key={index}
                label={`Value for {{${index + 1}}}`}
                fullWidth
                value={value}
                onChange={(event) => {
                  const next = [...templateParams];
                  next[index] = event.target.value;
                  setTemplateParams(next);
                }}
              />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTemplateDialog(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={sendTemplateMutation.isPending}
            onClick={() => sendTemplateMutation.mutate()}
          >
            Send template
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={simulateOpen} onClose={() => setSimulateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Simulate incoming message</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField label="Phone number" fullWidth required placeholder="+919876543210" value={simPhone} onChange={(e) => setSimPhone(e.target.value)} />
            <TextField label="Name (optional)" fullWidth value={simName} onChange={(e) => setSimName(e.target.value)} />
            <TextField label="Message text" fullWidth required multiline minRows={3} value={simText} onChange={(e) => setSimText(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSimulateOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!simPhone.trim() || !simText.trim() || simulateMutation.isPending}
            onClick={() => simulateMutation.mutate()}
          >
            Simulate
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={quickOpen} onClose={() => setQuickOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>New quick reply</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField label="Title" fullWidth required value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} />
            <TextField label="Text" fullWidth required multiline minRows={3} value={quickText} onChange={(e) => setQuickText(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQuickOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!quickTitle.trim() || !quickText.trim() || quickReplyMutation.isPending}
            onClick={() => quickReplyMutation.mutate()}
          >
            Save quick reply
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
