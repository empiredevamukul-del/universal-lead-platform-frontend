import { forwardRef } from 'react';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { VisitingCardTheme } from '../../lib/api/types';

export interface VisitingCardPreviewData {
  name: string;
  designation?: string | null;
  company: string;
  phone?: string | null;
  whatsappNumber?: string | null;
  email?: string | null;
  website?: string | null;
  officeAddress?: string | null;
  linkedinUrl?: string | null;
  photoData?: string | null;
  theme: VisitingCardTheme;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

export const VisitingCardPreview = forwardRef<HTMLDivElement, { card: VisitingCardPreviewData }>(
  function VisitingCardPreview({ card }, ref) {
    const contactLines: Array<{ icon: string; text: string }> = [
      ...(card.phone ? [{ icon: '☎', text: card.phone }] : []),
      ...(card.whatsappNumber ? [{ icon: '💬', text: card.whatsappNumber }] : []),
      ...(card.email ? [{ icon: '✉', text: card.email }] : []),
      ...(card.website ? [{ icon: '◎', text: card.website }] : []),
      ...(card.linkedinUrl ? [{ icon: 'in', text: card.linkedinUrl }] : []),
      ...(card.officeAddress ? [{ icon: '⌖', text: card.officeAddress }] : []),
    ];

    const photo = card.photoData ? (
      <Box
        component="img"
        src={card.photoData}
        alt={card.name}
        sx={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
      />
    ) : (
      <Avatar sx={{ width: 64, height: 64, fontSize: 22, fontWeight: 700, bgcolor: card.theme === 'modern' ? '#ffffff33' : '#2563eb', flexShrink: 0 }}>
        {initials(card.name || '?')}
      </Avatar>
    );

    if (card.theme === 'modern') {
      return (
        <Box
          ref={ref}
          sx={{
            width: '100%', maxWidth: 380, borderRadius: 3, p: 2.5, color: '#fff',
            background: 'linear-gradient(135deg, #2563eb 0%, #1e40af 100%)',
            boxShadow: '0 8px 24px rgba(37,99,235,0.28)',
          }}
        >
          <Box sx={{ display: 'flex', gap: 1.75, alignItems: 'center' }}>
            {photo}
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 19, fontWeight: 800, lineHeight: 1.2 }}>{card.name || 'Your name'}</Typography>
              {card.designation && <Typography sx={{ fontSize: 13, opacity: 0.9 }}>{card.designation}</Typography>}
              <Typography sx={{ fontSize: 12, fontWeight: 700, opacity: 0.95, mt: 0.25 }}>{card.company}</Typography>
            </Box>
          </Box>
          {contactLines.length > 0 && (
            <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid rgba(255,255,255,0.3)', display: 'grid', gap: 0.5 }}>
              {contactLines.map((line, index) => (
                <Typography key={index} sx={{ fontSize: 12.5, wordBreak: 'break-all' }}>
                  <Box component="span" sx={{ mr: 1, opacity: 0.85 }}>{line.icon}</Box>{line.text}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      );
    }

    if (card.theme === 'minimal') {
      return (
        <Box
          ref={ref}
          sx={{
            width: '100%', maxWidth: 380, borderRadius: 3, p: 3, textAlign: 'center',
            bgcolor: '#f9fafb', border: '1px solid #e5e7eb', color: '#111827',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>{photo}</Box>
          <Typography sx={{ fontSize: 19, fontWeight: 800, mt: 1.5 }}>{card.name || 'Your name'}</Typography>
          {card.designation && <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{card.designation}</Typography>}
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#2563eb', mt: 0.25, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            {card.company}
          </Typography>
          {contactLines.length > 0 && (
            <Box sx={{ mt: 1.75, display: 'grid', gap: 0.4 }}>
              {contactLines.map((line, index) => (
                <Typography key={index} sx={{ fontSize: 12.5, color: '#374151', wordBreak: 'break-all' }}>
                  <Box component="span" sx={{ mr: 1, color: 'text.secondary' }}>{line.icon}</Box>{line.text}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      );
    }

    // classic
    return (
      <Box
        ref={ref}
        sx={{
          width: '100%', maxWidth: 380, borderRadius: 3, bgcolor: '#fff', color: '#111827',
          border: '1px solid #e5e7eb', borderTop: '6px solid #2563eb', p: 2.5,
          boxShadow: '0 4px 16px rgba(17,24,39,0.08)',
        }}
      >
        <Box sx={{ display: 'flex', gap: 1.75, alignItems: 'center' }}>
          {photo}
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 19, fontWeight: 800, lineHeight: 1.2 }}>{card.name || 'Your name'}</Typography>
            {card.designation && <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{card.designation}</Typography>}
            <Box
              component="span"
              sx={{
                display: 'inline-block', mt: 0.5, bgcolor: '#eaf4ff', color: '#2563eb',
                fontSize: 11, fontWeight: 700, borderRadius: 999, px: 1, py: 0.25,
              }}
            >
              {card.company}
            </Box>
          </Box>
        </Box>
        {contactLines.length > 0 && (
          <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid #eef0f3', display: 'grid', gap: 0.5 }}>
            {contactLines.map((line, index) => (
              <Typography key={index} sx={{ fontSize: 12.5, color: '#374151', wordBreak: 'break-all' }}>
                <Box component="span" sx={{ mr: 1, color: 'text.secondary' }}>{line.icon}</Box>{line.text}
              </Typography>
            ))}
          </Box>
        )}
      </Box>
    );
  },
);
