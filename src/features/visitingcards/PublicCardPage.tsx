import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { LoadingView } from '../../components/StateViews';
import { visitingCardsApi } from '../../lib/api/visitingCards';
import { VisitingCardPreview } from './VisitingCardPreview';

function whatsappLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const international = digits.startsWith('91') && digits.length === 12 ? digits : `91${digits.slice(-10)}`;
  return `https://wa.me/${international}`;
}

function downloadVCard(slug: string, card: {
  name: string; designation?: string | null; company: string; phone?: string | null;
  whatsappNumber?: string | null; email?: string | null; website?: string | null; officeAddress?: string | null;
}) {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${card.name}`,
    card.designation ? `TITLE:${card.designation}` : null,
    `ORG:${card.company}`,
    card.phone ? `TEL;TYPE=CELL:${card.phone}` : null,
    card.whatsappNumber ? `TEL;TYPE=MSG:${card.whatsappNumber}` : null,
    card.email ? `EMAIL:${card.email}` : null,
    card.website ? `URL:${card.website}` : null,
    card.officeAddress ? `ADR:;;${card.officeAddress}` : null,
    'END:VCARD',
  ].filter(Boolean);
  const blob = new Blob([lines.join('\r\n')], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}.vcf`;
  link.click();
  URL.revokeObjectURL(url);
}

export function PublicCardPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const card = useQuery({
    queryKey: ['public-card', slug],
    queryFn: () => visitingCardsApi.getPublic(slug),
    enabled: Boolean(slug),
    retry: false,
  });

  if (card.isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <LoadingView label="Loading card…" />
      </Box>
    );
  }

  if (card.isError || !card.data) {
    return (
      <Box sx={{ maxWidth: 480, mx: 'auto', mt: 6, px: 2 }}>
        <Alert severity="error">This card is not available.</Alert>
      </Box>
    );
  }

  const data = card.data;
  const whatsappNumber = data.whatsappNumber ?? data.phone;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2 }}>
      <Stack spacing={2.5} alignItems="center" sx={{ width: '100%', maxWidth: 430 }}>
        <VisitingCardPreview card={data} />
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', justifyContent: 'center', rowGap: 1 }}>
          {data.phone && (
            <Button variant="contained" component="a" href={`tel:${data.phone}`} sx={{ borderRadius: 2, textTransform: 'none' }}>
              ☎ Call
            </Button>
          )}
          {whatsappNumber && (
            <Button
              variant="outlined"
              component="a"
              href={whatsappLink(whatsappNumber)}
              target="_blank"
              rel="noreferrer"
              sx={{ borderRadius: 2, textTransform: 'none', bgcolor: '#fff' }}
              startIcon={<Box component="span" aria-hidden sx={{ color: '#16a085', fontWeight: 800, fontSize: 11 }}>WA</Box>}
            >
              WhatsApp
            </Button>
          )}
          {data.email && (
            <Button variant="outlined" component="a" href={`mailto:${data.email}`} sx={{ borderRadius: 2, textTransform: 'none', bgcolor: '#fff' }}>
              ✉ Email
            </Button>
          )}
          <Button variant="outlined" onClick={() => downloadVCard(data.slug, data)} sx={{ borderRadius: 2, textTransform: 'none', bgcolor: '#fff' }}>
            Save contact
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {data.company}
        </Typography>
      </Stack>
    </Box>
  );
}
