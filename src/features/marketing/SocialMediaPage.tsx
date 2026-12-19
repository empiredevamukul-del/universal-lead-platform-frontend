import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../app/authContext';
import { EmptyState, ErrorView, LoadingView } from '../../components/StateViews';
import { ApiError } from '../../lib/api/client';
import { knowledgeApi, socialPostsApi } from '../../lib/api/marketing';
import type { KnowledgeEntryResponse as KBResponse, SocialPostResponse } from '../../lib/api/types';
import { exportToExcel } from '../../lib/exportExcel';
import { formatDateIst } from '../../lib/formatDate';
import { canViewMarketing } from '../../lib/permissions';
import { queryKeys } from '../../lib/queryKeys';

const NUM_FMT = new Intl.NumberFormat('en-IN');

type PostForm = {
  entryDate: string; postType: 'POST' | 'REEL'; title: string; link: string;
  impressions: string; reach: string; likes: string; comments: string; shares: string;
  saves: string; messagesReceived: string; remark: string;
};

const EMPTY_POST_FORM: PostForm = {
  entryDate: new Date().toISOString().slice(0, 10), postType: 'POST', title: '', link: '',
  impressions: '', reach: '', likes: '', comments: '', shares: '', saves: '', messagesReceived: '', remark: '',
};

type KbForm = { title: string; category: string; content: string; link: string };
const EMPTY_KB_FORM: KbForm = { title: '', category: '', content: '', link: '' };

export function SocialMediaPage() {
  const { session } = useAuth();
  const tenantId = session?.activeTenantId ?? '';
  const role = session?.workspaces.find((workspace) => workspace.id === tenantId)?.role;
  const mayView = canViewMarketing(role);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'posts' | 'knowledge'>('posts');

  // Posts state
  const [postType, setPostType] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [postFormOpen, setPostFormOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<SocialPostResponse | null>(null);
  const [postForm, setPostForm] = useState<PostForm>(EMPTY_POST_FORM);
  const [deletePostTarget, setDeletePostTarget] = useState<SocialPostResponse | null>(null);

  // Knowledge state
  const [kbSearch, setKbSearch] = useState('');
  const [kbFormOpen, setKbFormOpen] = useState(false);
  const [editingKb, setEditingKb] = useState<KBResponse | null>(null);
  const [kbForm, setKbForm] = useState<KbForm>(EMPTY_KB_FORM);
  const [deleteKbTarget, setDeleteKbTarget] = useState<KBResponse | null>(null);

  const [snackbar, setSnackbar] = useState<string | null>(null);

  const postsParams = {
    postType: postType === 'ALL' ? undefined : postType,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    page: 0,
    size: 100,
  };

  const posts = useQuery({
    queryKey: queryKeys.socialPosts(tenantId, postsParams),
    queryFn: () => socialPostsApi.list(postsParams),
    enabled: Boolean(tenantId) && mayView && tab === 'posts',
  });

  const knowledge = useQuery({
    queryKey: queryKeys.knowledgeEntries(tenantId, { search: kbSearch }),
    queryFn: () => knowledgeApi.list(kbSearch, 0, 100),
    enabled: Boolean(tenantId) && mayView && tab === 'knowledge',
  });

  const postRows = useMemo(() => posts.data?.items ?? [], [posts.data]);
  const kbRows = knowledge.data?.items ?? [];

  const postSummary = useMemo(() => {
    const impressions = postRows.reduce((s, r) => s + r.impressions, 0);
    const likes = postRows.reduce((s, r) => s + r.likes, 0);
    const comments = postRows.reduce((s, r) => s + r.comments, 0);
    const messagesReceived = postRows.reduce((s, r) => s + r.messagesReceived, 0);
    const topPost = postRows.reduce<SocialPostResponse | null>(
      (top, row) => (!top || row.impressions > top.impressions ? row : top), null,
    );
    return { impressions, likes, comments, messagesReceived, topPost };
  }, [postRows]);

  const showError = (error: unknown, fallback: string) => {
    setSnackbar(error instanceof ApiError ? error.message : fallback);
  };

  const invalidatePosts = async () => {
    await queryClient.invalidateQueries({ queryKey: ['social-posts', tenantId] });
  };
  const invalidateKb = async () => {
    await queryClient.invalidateQueries({ queryKey: ['knowledge-entries', tenantId] });
  };

  const savePostMutation = useMutation({
    mutationFn: () => {
      const payload = {
        entryDate: postForm.entryDate,
        postType: postForm.postType,
        title: postForm.title.trim(),
        link: postForm.link.trim() || null,
        impressions: Number(postForm.impressions || 0),
        reach: Number(postForm.reach || 0),
        likes: Number(postForm.likes || 0),
        comments: Number(postForm.comments || 0),
        shares: Number(postForm.shares || 0),
        saves: Number(postForm.saves || 0),
        messagesReceived: Number(postForm.messagesReceived || 0),
        remark: postForm.remark.trim() || null,
      };
      return editingPost ? socialPostsApi.update(editingPost.id, payload) : socialPostsApi.create(payload);
    },
    onSuccess: async () => {
      setPostFormOpen(false);
      setEditingPost(null);
      setSnackbar(editingPost ? 'Entry updated.' : 'Entry added.');
      await invalidatePosts();
    },
    onError: (error: unknown) => showError(error, 'Unable to save entry.'),
  });

  const deletePostMutation = useMutation({
    mutationFn: (id: string) => socialPostsApi.remove(id),
    onSuccess: async () => {
      setDeletePostTarget(null);
      setSnackbar('Entry deleted.');
      await invalidatePosts();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete entry.'),
  });

  const saveKbMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: kbForm.title.trim(),
        category: kbForm.category.trim() || null,
        content: kbForm.content || null,
        link: kbForm.link.trim() || null,
      };
      return editingKb ? knowledgeApi.update(editingKb.id, payload) : knowledgeApi.create(payload);
    },
    onSuccess: async () => {
      setKbFormOpen(false);
      setEditingKb(null);
      setSnackbar(editingKb ? 'Entry updated.' : 'Entry added.');
      await invalidateKb();
    },
    onError: (error: unknown) => showError(error, 'Unable to save entry.'),
  });

  const deleteKbMutation = useMutation({
    mutationFn: (id: string) => knowledgeApi.remove(id),
    onSuccess: async () => {
      setDeleteKbTarget(null);
      setSnackbar('Entry deleted.');
      await invalidateKb();
    },
    onError: (error: unknown) => showError(error, 'Unable to delete entry.'),
  });

  const exportPosts = () => {
    exportToExcel('social-posts', postRows, [
      { header: 'Date', value: (r) => formatDateIst(r.entryDate) },
      { header: 'Type', value: (r) => (r.postType === 'REEL' ? 'Reel' : 'Post') },
      { header: 'Title/Caption', value: (r) => r.title },
      { header: 'Link', value: (r) => r.link ?? '' },
      { header: 'Impressions', value: (r) => r.impressions },
      { header: 'Reach', value: (r) => r.reach },
      { header: 'Likes', value: (r) => r.likes },
      { header: 'Comments', value: (r) => r.comments },
      { header: 'Shares', value: (r) => r.shares },
      { header: 'Saves', value: (r) => r.saves },
      { header: 'Messages received', value: (r) => r.messagesReceived },
      { header: 'Remark', value: (r) => r.remark ?? '' },
    ], 'Posts');
    setSnackbar('Export downloaded.');
  };

  const exportKnowledge = () => {
    exportToExcel('knowledge-base', kbRows, [
      { header: 'Title', value: (r) => r.title },
      { header: 'Category', value: (r) => r.category },
      { header: 'Content', value: (r) => r.content },
      { header: 'Link', value: (r) => r.link ?? '' },
      { header: 'Updated', value: (r) => formatDateIst(r.updatedAt) },
    ], 'Knowledge Base');
    setSnackbar('Export downloaded.');
  };

  const openAddPost = () => { setEditingPost(null); setPostForm(EMPTY_POST_FORM); setPostFormOpen(true); };
  const openEditPost = (row: SocialPostResponse) => {
    setEditingPost(row);
    setPostForm({
      entryDate: row.entryDate, postType: row.postType, title: row.title, link: row.link ?? '',
      impressions: String(row.impressions), reach: String(row.reach), likes: String(row.likes),
      comments: String(row.comments), shares: String(row.shares), saves: String(row.saves),
      messagesReceived: String(row.messagesReceived), remark: row.remark ?? '',
    });
    setPostFormOpen(true);
  };
  const openAddKb = () => { setEditingKb(null); setKbForm(EMPTY_KB_FORM); setKbFormOpen(true); };
  const openEditKb = (row: KBResponse) => {
    setEditingKb(row);
    setKbForm({ title: row.title, category: row.category, content: row.content, link: row.link ?? '' });
    setKbFormOpen(true);
  };

  if (!mayView) {
    return <Alert severity="info">Social Media Marketing is available to managers and above.</Alert>;
  }
  if (!tenantId) {
    return <Alert severity="info">Select a workspace first.</Alert>;
  }

  const dateFieldSx = { '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } };

  return (
    <Stack spacing={2.5}>
      <div>
        <Typography variant="h4" component="h1">Social Media Marketing</Typography>
        <Typography color="text.secondary">Instagram posts, reels and brand knowledge</Typography>
      </div>

      <Tabs value={tab} onChange={(_, value: 'posts' | 'knowledge') => setTab(value)} aria-label="Social media tabs">
        <Tab value="posts" label="Posts and Reels" />
        <Tab value="knowledge" label="Knowledge Base" />
      </Tabs>

      {tab === 'posts' && (
        <>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ flexWrap: 'wrap' }}>
            {[
              { label: 'Total Impressions', value: NUM_FMT.format(postSummary.impressions) },
              { label: 'Likes', value: NUM_FMT.format(postSummary.likes) },
              { label: 'Comments', value: NUM_FMT.format(postSummary.comments) },
              { label: 'Messages received', value: NUM_FMT.format(postSummary.messagesReceived) },
            ].map((card) => (
              <Paper key={card.label} variant="outlined" sx={{ p: 2, flex: '1 1 160px', borderRadius: 2 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{card.label}</Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>{card.value}</Typography>
              </Paper>
            ))}
            <Paper variant="outlined" sx={{ p: 2, flex: '1 1 220px', borderRadius: 2, bgcolor: '#f9fafb' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Top post</Typography>
              <Typography sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }} noWrap title={postSummary.topPost?.title}>
                {postSummary.topPost ? postSummary.topPost.title : '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {postSummary.topPost ? `${NUM_FMT.format(postSummary.topPost.impressions)} impressions` : 'No posts yet'}
              </Typography>
            </Paper>
          </Stack>

          <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
            <TextField
              select
              size="small"
              label="Type"
              value={postType}
              onChange={(e) => setPostType(e.target.value)}
              sx={{ minWidth: 150, ...dateFieldSx }}
            >
              <MenuItem value="ALL">All types</MenuItem>
              <MenuItem value="POST">Post</MenuItem>
              <MenuItem value="REEL">Reel</MenuItem>
            </TextField>
            <TextField size="small" type="date" label="From" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} InputLabelProps={{ shrink: true }} sx={dateFieldSx} />
            <TextField size="small" type="date" label="To" value={dateTo} onChange={(e) => setDateTo(e.target.value)} InputLabelProps={{ shrink: true }} sx={dateFieldSx} />
            <Box sx={{ flexGrow: 1 }} />
            <Button variant="outlined" onClick={exportPosts} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
              Export to Excel
            </Button>
            <Button variant="contained" onClick={openAddPost}>+ Add entry</Button>
          </Stack>

          <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
            <TableContainer sx={{ maxHeight: 640 }}>
              {posts.isLoading && <LoadingView label="Loading posts…" />}
              {posts.isError && <ErrorView message="Unable to load posts." onRetry={() => posts.refetch()} />}
              {posts.data && postRows.length === 0 && !posts.isLoading && (
                <Box sx={{ p: 2 }}>
                  <EmptyState title="No posts yet" description="Add Instagram posts and reels to track their performance." action={<Button variant="contained" onClick={openAddPost}>+ Add entry</Button>} />
                </Box>
              )}
              {postRows.length > 0 && (
                <Table aria-label="Social posts" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell>Title/Caption</TableCell>
                      <TableCell>Link</TableCell>
                      <TableCell align="right">Impressions</TableCell>
                      <TableCell align="right">Reach</TableCell>
                      <TableCell align="right">Likes</TableCell>
                      <TableCell align="right">Comments</TableCell>
                      <TableCell align="right">Shares</TableCell>
                      <TableCell align="right">Saves</TableCell>
                      <TableCell align="right">Messages received</TableCell>
                      <TableCell>Remark</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {postRows.map((row) => (
                      <TableRow key={row.id} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateIst(row.entryDate)}</TableCell>
                        <TableCell>
                          <Chip label={row.postType === 'REEL' ? 'Reel' : 'Post'} size="small" sx={{ bgcolor: row.postType === 'REEL' ? '#fce7f3' : '#eaf4ff', color: row.postType === 'REEL' ? '#9d174d' : '#2563eb', fontWeight: 600 }} />
                        </TableCell>
                        <TableCell sx={{ maxWidth: 260 }}>
                          <Typography sx={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.title}>{row.title}</Typography>
                        </TableCell>
                        <TableCell>
                          {row.link ? (
                            <Box component="a" href={row.link} target="_blank" rel="noreferrer" sx={{ fontSize: 13, color: '#2563eb', display: 'block', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.link}>
                              {row.link}
                            </Box>
                          ) : '—'}
                        </TableCell>
                        <TableCell align="right">{NUM_FMT.format(row.impressions)}</TableCell>
                        <TableCell align="right">{NUM_FMT.format(row.reach)}</TableCell>
                        <TableCell align="right">{NUM_FMT.format(row.likes)}</TableCell>
                        <TableCell align="right">{NUM_FMT.format(row.comments)}</TableCell>
                        <TableCell align="right">{NUM_FMT.format(row.shares)}</TableCell>
                        <TableCell align="right">{NUM_FMT.format(row.saves)}</TableCell>
                        <TableCell align="right">{NUM_FMT.format(row.messagesReceived)}</TableCell>
                        <TableCell>{row.remark ?? '—'}</TableCell>
                        <TableCell align="right">
                          <Tooltip title="Edit entry">
                            <IconButton aria-label={`Edit ${row.title}`} size="small" onClick={() => openEditPost(row)} sx={{ color: 'text.secondary' }}>✎</IconButton>
                          </Tooltip>
                          <Tooltip title="Delete entry">
                            <IconButton aria-label={`Delete ${row.title}`} size="small" onClick={() => setDeletePostTarget(row)} sx={{ color: 'error.main' }}>🗑</IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TableContainer>
          </Paper>
        </>
      )}

      {tab === 'knowledge' && (
        <>
          <Stack direction="row" spacing={1.25} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="Search knowledge base..."
              value={kbSearch}
              onChange={(e) => setKbSearch(e.target.value)}
              inputProps={{ 'aria-label': 'Search knowledge base' }}
              sx={{ flex: '1 1 260px', maxWidth: 380, '& .MuiOutlinedInput-root': { height: 36, borderRadius: 1, bgcolor: '#fff', fontSize: 13 } }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Box component="span" sx={{ color: 'text.secondary', fontSize: 15, lineHeight: 1 }}>⌕</Box>
                  </InputAdornment>
                ),
              }}
            />
            <Box sx={{ flexGrow: 1 }} />
            <Button variant="outlined" onClick={exportKnowledge} startIcon={<Box component="span" aria-hidden>⬇</Box>}>
              Export to Excel
            </Button>
            <Button variant="contained" onClick={openAddKb}>+ Add entry</Button>
          </Stack>

          <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
            <TableContainer sx={{ maxHeight: 640 }}>
              {knowledge.isLoading && <LoadingView label="Loading knowledge base…" />}
              {knowledge.isError && <ErrorView message="Unable to load knowledge base." onRetry={() => knowledge.refetch()} />}
              {knowledge.data && kbRows.length === 0 && !knowledge.isLoading && (
                <Box sx={{ p: 2 }}>
                  <EmptyState title="No entries yet" description="Store brand guidelines, captions, hashtags and FAQs here." action={<Button variant="contained" onClick={openAddKb}>+ Add entry</Button>} />
                </Box>
              )}
              {kbRows.length > 0 && (
                <Table aria-label="Knowledge base" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Title</TableCell>
                      <TableCell>Category</TableCell>
                      <TableCell>Content</TableCell>
                      <TableCell>Link</TableCell>
                      <TableCell>Updated</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {kbRows.map((row) => (
                      <TableRow key={row.id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{row.title}</TableCell>
                        <TableCell>
                          <Chip label={row.category} size="small" sx={{ bgcolor: '#f3f4f6', color: '#374151', fontWeight: 600 }} />
                        </TableCell>
                        <TableCell sx={{ maxWidth: 420 }}>
                          <Typography sx={{ fontSize: 13, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} title={row.content}>
                            {row.content || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {row.link ? (
                            <Box component="a" href={row.link} target="_blank" rel="noreferrer" sx={{ fontSize: 13, color: '#2563eb', display: 'block', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.link}>
                              {row.link}
                            </Box>
                          ) : '—'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateIst(row.updatedAt)}</TableCell>
                        <TableCell align="right">
                          <Tooltip title="Edit entry">
                            <IconButton aria-label={`Edit ${row.title}`} size="small" onClick={() => openEditKb(row)} sx={{ color: 'text.secondary' }}>✎</IconButton>
                          </Tooltip>
                          <Tooltip title="Delete entry">
                            <IconButton aria-label={`Delete ${row.title}`} size="small" onClick={() => setDeleteKbTarget(row)} sx={{ color: 'error.main' }}>🗑</IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TableContainer>
          </Paper>
        </>
      )}

      <Dialog open={postFormOpen} onClose={() => setPostFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingPost ? 'Edit entry' : 'Add entry'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <Stack direction="row" spacing={1.5}>
              <TextField label="Date" type="date" fullWidth required InputLabelProps={{ shrink: true }} value={postForm.entryDate} onChange={(e) => setPostForm({ ...postForm, entryDate: e.target.value })} />
              <TextField select label="Type" fullWidth value={postForm.postType} onChange={(e) => setPostForm({ ...postForm, postType: e.target.value as 'POST' | 'REEL' })}>
                <MenuItem value="POST">Post</MenuItem>
                <MenuItem value="REEL">Reel</MenuItem>
              </TextField>
            </Stack>
            <TextField label="Title/Caption" fullWidth required multiline minRows={2} value={postForm.title} onChange={(e) => setPostForm({ ...postForm, title: e.target.value })} />
            <TextField label="Link" fullWidth value={postForm.link} onChange={(e) => setPostForm({ ...postForm, link: e.target.value })} />
            <Stack direction="row" spacing={1.5}>
              <TextField label="Impressions" type="number" fullWidth inputProps={{ min: 0 }} value={postForm.impressions} onChange={(e) => setPostForm({ ...postForm, impressions: e.target.value })} />
              <TextField label="Reach" type="number" fullWidth inputProps={{ min: 0 }} value={postForm.reach} onChange={(e) => setPostForm({ ...postForm, reach: e.target.value })} />
              <TextField label="Likes" type="number" fullWidth inputProps={{ min: 0 }} value={postForm.likes} onChange={(e) => setPostForm({ ...postForm, likes: e.target.value })} />
            </Stack>
            <Stack direction="row" spacing={1.5}>
              <TextField label="Comments" type="number" fullWidth inputProps={{ min: 0 }} value={postForm.comments} onChange={(e) => setPostForm({ ...postForm, comments: e.target.value })} />
              <TextField label="Shares" type="number" fullWidth inputProps={{ min: 0 }} value={postForm.shares} onChange={(e) => setPostForm({ ...postForm, shares: e.target.value })} />
              <TextField label="Saves" type="number" fullWidth inputProps={{ min: 0 }} value={postForm.saves} onChange={(e) => setPostForm({ ...postForm, saves: e.target.value })} />
            </Stack>
            <TextField label="Messages received (DMs)" type="number" fullWidth inputProps={{ min: 0 }} value={postForm.messagesReceived} onChange={(e) => setPostForm({ ...postForm, messagesReceived: e.target.value })} />
            <TextField label="Remark" fullWidth value={postForm.remark} onChange={(e) => setPostForm({ ...postForm, remark: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPostFormOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!postForm.title.trim() || !postForm.entryDate || savePostMutation.isPending} onClick={() => savePostMutation.mutate()}>
            {editingPost ? 'Save changes' : 'Add entry'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deletePostTarget)} onClose={() => setDeletePostTarget(null)}>
        <DialogTitle>Delete entry?</DialogTitle>
        <DialogContent><Typography>Delete “{deletePostTarget?.title}”?</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeletePostTarget(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={deletePostMutation.isPending} onClick={() => deletePostTarget && deletePostMutation.mutate(deletePostTarget.id)}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={kbFormOpen} onClose={() => setKbFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingKb ? 'Edit entry' : 'Add entry'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField label="Title" fullWidth required value={kbForm.title} onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })} />
            <TextField label="Category" fullWidth placeholder="e.g. Brand guidelines" value={kbForm.category} onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })} />
            <TextField label="Content" fullWidth multiline minRows={6} value={kbForm.content} onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })} />
            <TextField label="Link (optional)" fullWidth value={kbForm.link} onChange={(e) => setKbForm({ ...kbForm, link: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setKbFormOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!kbForm.title.trim() || saveKbMutation.isPending} onClick={() => saveKbMutation.mutate()}>
            {editingKb ? 'Save changes' : 'Add entry'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteKbTarget)} onClose={() => setDeleteKbTarget(null)}>
        <DialogTitle>Delete entry?</DialogTitle>
        <DialogContent><Typography>Delete “{deleteKbTarget?.title}”?</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteKbTarget(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={deleteKbMutation.isPending} onClick={() => deleteKbTarget && deleteKbMutation.mutate(deleteKbTarget.id)}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbar)} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        {snackbar ? <Alert severity="success" onClose={() => setSnackbar(null)}>{snackbar}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
