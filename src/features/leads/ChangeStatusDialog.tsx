import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

interface ChangeStatusDialogProps {
  open: boolean;
  oldStatus: string;
  newStatus: string;
  confirming?: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}

export function ChangeStatusDialog({
  open,
  oldStatus,
  newStatus,
  confirming = false,
  onClose,
  onConfirm,
}: ChangeStatusDialogProps) {
  const [note, setNote] = useState('');
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setNote('');
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="change-status-title">
      <DialogTitle id="change-status-title" sx={{ pr: 6, fontSize: 17 }}>
        Change status
        <IconButton
          aria-label="Close"
          onClick={onClose}
          sx={{ position: 'absolute', right: 12, top: 12, color: 'text.secondary' }}
        >
          ×
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Moving from <Box component="strong" sx={{ color: '#111827' }}>{oldStatus}</Box> to{' '}
          <Box component="strong" sx={{ color: '#111827' }}>{newStatus}</Box>.
        </Typography>
        <TextField
          label="Note (optional)"
          fullWidth
          multiline
          minRows={4}
          placeholder="Add a note about this status change. It will appear in Activity and Notes."
          value={note}
          onChange={(event) => setNote(event.target.value)}
          autoFocus
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button variant="outlined" onClick={onClose} disabled={confirming} sx={{ bgcolor: '#fff', minWidth: 96 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={() => onConfirm(note.trim())}
          disabled={confirming}
          sx={{ minWidth: 130 }}
        >
          {confirming ? 'Updating…' : 'Update status'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
