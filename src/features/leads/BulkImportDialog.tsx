import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { ApiError } from '../../lib/api/client';
import { leadsApi } from '../../lib/api/leads';
import type {
  ImportCommitResponse,
  ImportReviewResponse,
  MemberResponse,
} from '../../lib/api/types';

const STEPS = ['Upload', 'Review', 'Assign', 'Import'];
const MAX_BYTES = 5 * 1024 * 1024;

interface BulkImportDialogProps {
  open: boolean;
  onClose: () => void;
  members: MemberResponse[];
  canImportAnyway: boolean;
  onImported: (batchId: string) => void;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function BulkImportDialog({
  open,
  onClose,
  members,
  canImportAnyway,
  onImported,
}: BulkImportDialogProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [review, setReview] = useState<ImportReviewResponse | null>(null);
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [assignMode, setAssignMode] = useState('ROUND_ROBIN');
  const [poolIds, setPoolIds] = useState<string[]>([]);
  const [singleId, setSingleId] = useState('');
  const [result, setResult] = useState<ImportCommitResponse | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const reset = () => {
    setStep(0);
    setFile(null);
    setFileError(null);
    setReview(null);
    setDecisions({});
    setAssignMode('ROUND_ROBIN');
    setPoolIds([]);
    setSingleId('');
    setResult(null);
    setActionError(null);
  };

  const close = () => {
    if (upload.isPending || commitFlow.isPending) {
      return;
    }
    reset();
    onClose();
  };

  const pickFile = (candidate: File | null | undefined) => {
    setActionError(null);
    if (!candidate) {
      return;
    }
    const lower = candidate.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls') && !lower.endsWith('.csv')) {
      setFileError('Only .xlsx, .xls and .csv files are accepted.');
      setFile(null);
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setFileError('File exceeds the 5 MB limit.');
      setFile(null);
      return;
    }
    setFileError(null);
    setFile(candidate);
  };

  const upload = useMutation({
    mutationFn: () => leadsApi.importUpload(file!),
    onSuccess: (data) => {
      setReview(data);
      const initial: Record<string, string> = {};
      data.rows.forEach((row) => {
        if (row.duplicateKind) {
          initial[String(row.rowNumber)] = 'SKIP';
        }
      });
      setDecisions(initial);
      setStep(1);
    },
    onError: (error: unknown) => {
      setActionError(error instanceof ApiError ? error.message : 'Upload failed.');
    },
  });

  const commitFlow = useMutation({
    mutationFn: async () => {
      if (!review) {
        throw new Error('Upload a file first.');
      }
      const employeeIds = assignMode === 'ROUND_ROBIN' ? poolIds
        : assignMode === 'SINGLE' ? [singleId]
          : [];
      await leadsApi.importAssign(review.batchId, assignMode, employeeIds);
      return leadsApi.importCommit(review.batchId, decisions);
    },
    onSuccess: (data) => {
      setResult(data);
      setStep(3);
      onImported(data.batchId);
    },
    onError: (error: unknown) => {
      setActionError(error instanceof ApiError ? error.message : 'Import failed.');
    },
  });

  const template = useMutation({
    mutationFn: () => leadsApi.importTemplate(),
    onSuccess: (blob) => downloadBlob(blob, 'Lead_Import_Template.xlsx'),
    onError: () => setActionError('Unable to download the template.'),
  });

  const downloadErrorReport = () => {
    if (!review) {
      return;
    }
    const lines = ['Row,Name,Phone,Email,Source,Errors'];
    review.rows
      .filter((row) => row.errors.length > 0)
      .forEach((row) => {
        const esc = (value: string) => `"${value.replace(/"/g, '""')}"`;
        lines.push([
          row.rowNumber, esc(row.name ?? ''), esc(row.phone ?? ''), esc(row.email ?? ''),
          esc(row.source ?? ''), esc(row.errors.join('; ')),
        ].join(','));
      });
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv' }), 'import_errors.csv');
  };

  const assignValid = assignMode === 'ROUND_ROBIN' ? poolIds.length > 0
    : assignMode === 'SINGLE' ? Boolean(singleId)
      : true;

  const duplicateRows = review?.rows.filter((row) => row.duplicateKind) ?? [];
  const errorRows = review?.rows.filter((row) => row.errors.length > 0) ?? [];

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="md" aria-labelledby="bulk-import-title">
      <DialogTitle id="bulk-import-title">
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
          <span>
            Bulk import leads
            <Typography variant="body2" color="text.secondary">
              Upload, review duplicates, assign owners, and import in one flow.
            </Typography>
          </span>
          <IconButton aria-label="Close bulk import" onClick={close}>×</IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ mt: 1 }}>
          <Stepper activeStep={step}>
            {STEPS.map((label) => (
              <Step key={label}><StepLabel>{label}</StepLabel></Step>
            ))}
          </Stepper>
          {actionError && <Alert severity="error">{actionError}</Alert>}

          {step === 0 && (
            <Stack spacing={2}>
              <Box
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  pickFile(event.dataTransfer.files?.[0]);
                }}
                sx={{
                  border: '2px dashed', borderColor: 'divider', borderRadius: 2,
                  p: 4, textAlign: 'center',
                }}
              >
                <Typography gutterBottom>Drag and drop your Excel file here</Typography>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  hidden
                  onChange={(event) => pickFile(event.target.files?.[0])}
                />
                <Button variant="outlined" onClick={() => fileInputRef.current?.click()}>
                  Choose file
                </Button>
                {file && (
                  <Typography variant="body2" sx={{ mt: 1 }}>{file.name}</Typography>
                )}
                {fileError && (
                  <Alert severity="error" sx={{ mt: 2 }}>{fileError}</Alert>
                )}
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                  Maximum 5 MB and 10,000 rows. Accepts .xlsx, .xls and .csv.
                </Typography>
              </Box>
              <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="subtitle2">Excel format template</Typography>
                  <Button size="small" onClick={() => template.mutate()} disabled={template.isPending}>
                    Download template
                  </Button>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Columns: Name (required), Mobile Number, Email (at least one of phone/email),
                  Lead Source (required), Company, Campaign, Assigned To.
                </Typography>
              </Box>
            </Stack>
          )}

          {step === 1 && review && (
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                <Chip label={`Total rows: ${review.totalRows}`} />
                <Chip color="success" label={`Valid rows: ${review.validRows}`} />
                <Chip color="error" label={`Rows with errors: ${review.errorRows}`} />
                <Chip color="warning" label={`Duplicates: ${review.duplicateRows}`} />
              </Stack>
              {errorRows.length > 0 && (
                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="subtitle2">Rows with errors</Typography>
                    <Button size="small" onClick={downloadErrorReport}>Download error report</Button>
                  </Stack>
                  <Table size="small" aria-label="Import errors">
                    <TableHead>
                      <TableRow>
                        <TableCell>Row</TableCell><TableCell>Reason</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {errorRows.map((row) => (
                        <TableRow key={row.rowNumber}>
                          <TableCell>{row.rowNumber}</TableCell>
                          <TableCell>{row.errors.join(' ')}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
              {duplicateRows.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" gutterBottom>Duplicates — choose what to do with each</Typography>
                  <Table size="small" aria-label="Import duplicates">
                    <TableHead>
                      <TableRow>
                        <TableCell>Row</TableCell>
                        <TableCell>Lead</TableCell>
                        <TableCell>Duplicate of</TableCell>
                        <TableCell>Action</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {duplicateRows.map((row) => (
                        <TableRow key={row.rowNumber}>
                          <TableCell>{row.rowNumber}</TableCell>
                          <TableCell>{row.name ?? '—'}</TableCell>
                          <TableCell>{row.duplicateLeadName ?? '—'} ({row.duplicateKind === 'FILE' ? 'in this file' : 'existing lead'})</TableCell>
                          <TableCell>
                            <TextField
                              select
                              size="small"
                              value={decisions[String(row.rowNumber)] ?? 'SKIP'}
                              onChange={(event) => setDecisions((prev) => ({
                                ...prev, [String(row.rowNumber)]: event.target.value,
                              }))}
                              sx={{ minWidth: 190 }}
                            >
                              <MenuItem value="SKIP">Skip</MenuItem>
                              {row.duplicateKind === 'EXISTING' && (
                                <MenuItem value="UPDATE">Update existing lead</MenuItem>
                              )}
                              {canImportAnyway && (
                                <MenuItem value="IMPORT_ANYWAY">Import anyway</MenuItem>
                              )}
                            </TextField>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
              {errorRows.length === 0 && duplicateRows.length === 0 && (
                <Alert severity="success">All rows are valid and unique. Continue to assign owners.</Alert>
              )}
            </Stack>
          )}

          {step === 2 && (
            <Stack spacing={2}>
              <Typography variant="subtitle2">How should owners be set for imported leads?</Typography>
              <RadioGroup value={assignMode} onChange={(event) => setAssignMode(event.target.value)}>
                <FormControlLabel value="ROUND_ROBIN" control={<Radio />} label="Round robin across selected employees" />
                <FormControlLabel value="SINGLE" control={<Radio />} label="One employee for all leads" />
                <FormControlLabel value="FILE_COLUMN" control={<Radio />} label="Use the Assigned To column of the file" />
                <FormControlLabel value="UNASSIGNED" control={<Radio />} label="Leave unassigned" />
              </RadioGroup>
              {assignMode === 'ROUND_ROBIN' && (
                <Box>
                  <Typography variant="body2" gutterBottom>Select employees in the pool:</Typography>
                  {members.map((member) => (
                    <FormControlLabel
                      key={member.userId}
                      control={(
                        <Checkbox
                          checked={poolIds.includes(member.userId)}
                          onChange={(event) => setPoolIds((prev) => event.target.checked
                            ? [...prev, member.userId]
                            : prev.filter((id) => id !== member.userId))}
                        />
                      )}
                      label={member.fullName}
                    />
                  ))}
                  {poolIds.length === 0 && (
                    <Typography variant="caption" color="text.secondary" display="block">
                      Select at least one employee.
                    </Typography>
                  )}
                </Box>
              )}
              {assignMode === 'SINGLE' && (
                <TextField
                  select
                  label="Assign all leads to"
                  value={singleId}
                  onChange={(event) => setSingleId(event.target.value)}
                  sx={{ maxWidth: 320 }}
                >
                  {members.map((member) => (
                    <MenuItem key={member.userId} value={member.userId}>{member.fullName}</MenuItem>
                  ))}
                </TextField>
              )}
            </Stack>
          )}

          {step === 3 && (
            <Stack spacing={2} alignItems="flex-start">
              {commitFlow.isPending && (
                <Stack direction="row" spacing={2} alignItems="center">
                  <CircularProgress size={24} />
                  <Typography>Importing leads…</Typography>
                </Stack>
              )}
              {result && !commitFlow.isPending && (
                <>
                  <Alert severity="success">
                    Import finished: {result.imported} imported, {result.updated} updated,{' '}
                    {result.skipped} skipped as duplicate, {result.failed} failed.
                  </Alert>
                  <Button
                    variant="outlined"
                    onClick={() => {
                      const batchId = result.batchId;
                      close();
                      navigate(batchId ? `/leads?batch=${batchId}` : '/leads');
                    }}
                  >
                    View imported leads
                  </Button>
                </>
              )}
              {!result && !commitFlow.isPending && (
                <Typography variant="body2">
                  Ready to import the valid rows with the choices above.
                </Typography>
              )}
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        {step === 0 && (
          <Button
            variant="contained"
            disabled={!file || upload.isPending}
            onClick={() => upload.mutate()}
          >
            {upload.isPending ? 'Uploading…' : 'Review file'}
          </Button>
        )}
        {step === 1 && (
          <Button variant="contained" onClick={() => setStep(2)}>Continue to Assign</Button>
        )}
        {step === 2 && (
          <Button
            variant="contained"
            disabled={!assignValid}
            onClick={() => setStep(3)}
          >
            Continue to Import
          </Button>
        )}
        {step === 3 && !result && (
          <Button
            variant="contained"
            disabled={commitFlow.isPending}
            onClick={() => commitFlow.mutate()}
          >
            {commitFlow.isPending ? 'Importing…' : 'Start import'}
          </Button>
        )}
        {step === 3 && result && (
          <Button variant="contained" onClick={close}>Done</Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
