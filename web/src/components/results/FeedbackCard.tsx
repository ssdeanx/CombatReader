import { Box, Card, Chip, Typography, type SxProps, type Theme } from '@mui/material';
import type { AnalysisFeedback, FeedbackPriority } from '../../types';

const PRIORITY_COLOR: Record<FeedbackPriority, 'error' | 'warning' | 'default'> = {
  high: 'error',
  medium: 'warning',
  low: 'default',
};

const PRIORITY_ACCENT: Record<FeedbackPriority, string> = {
  high: '#ff5252',
  medium: '#ffa726',
  low: '#66bb6a',
};

export interface FeedbackCardProps {
  feedback: AnalysisFeedback;
  sx?: SxProps<Theme>;
}

/**
 * Single AI-coach feedback item: a priority-colored left accent bar, category
 * chip, title, detail, optional evidence caption, and optional expected-gain
 * chip.
 */
export default function FeedbackCard({ feedback, sx }: FeedbackCardProps) {
  return (
    <Card
      elevation={0}
      sx={{
        position: 'relative',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 2.5,
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          bottom: 0,
          width: 4,
          background: PRIORITY_ACCENT[feedback.priority],
        },
        ...sx,
      }}
    >
      <Box sx={{ p: 2, pl: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.75 }}>
          <Chip
            label={feedback.priority.toUpperCase()}
            color={PRIORITY_COLOR[feedback.priority]}
            size="small"
            sx={{ fontWeight: 700, letterSpacing: '0.05em' }}
          />
          <Chip label={feedback.category} variant="outlined" size="small" />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, flexGrow: 1 }}>
            {feedback.title}
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ color: 'text.primary', opacity: 0.9 }}>
          {feedback.detail}
        </Typography>
        {feedback.evidence && (
          <Typography
            variant="caption"
            color="text.secondary"
            display="block"
            sx={{ mt: 1, fontStyle: 'italic' }}
          >
            Evidence: {feedback.evidence}
          </Typography>
        )}
        {feedback.expectedGain && (
          <Chip
            label={`Expected gain: ${feedback.expectedGain}`}
            color="success"
            size="small"
            sx={{ mt: 1 }}
          />
        )}
      </Box>
    </Card>
  );
}
