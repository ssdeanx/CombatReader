import { Box, Typography, type SxProps, type Theme } from '@mui/material';
import { GRADIENTS } from '../../theme';

export type StatAccent = 'gold' | 'purple' | 'green' | 'red';

const ACCENT_RADIAL: Record<StatAccent, string> = {
  gold: GRADIENTS.goldRadial,
  purple: GRADIENTS.purpleRadial,
  green: GRADIENTS.greenRadial,
  red: GRADIENTS.redRadial,
};

const ACCENT_LABEL: Record<StatAccent, string> = {
  gold: 'primary.main',
  purple: 'secondary.main',
  green: 'success.main',
  red: 'error.main',
};

export interface StatTileProps {
  /** Primary metric value (e.g. "92%"). */
  value: string | number;
  /** Short label under the value. */
  label: string;
  /** Optional secondary line (e.g. "vs median 88%"). */
  sublabel?: string;
  /** Accent color driving the glow + value text. */
  accent?: StatAccent;
  /** Optional leading icon node. */
  icon?: React.ReactNode;
  /** Extra styles applied to the root Box. */
  sx?: SxProps<Theme>;
}

/**
 * Compact raised statistic tile with an accent glow. Used to surface headline
 * numbers (overall percentile, parses analysed, DPS delta) on the results page.
 */
export default function StatTile({
  value,
  label,
  sublabel,
  accent = 'gold',
  icon,
  sx,
}: StatTileProps) {
  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 3,
        border: '1px solid rgba(255,255,255,0.08)',
        background:
          'linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01))',
        p: 2.5,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        minWidth: 150,
        flex: '1 1 160px',
        '&::after': {
          content: '""',
          position: 'absolute',
          inset: 0,
          backgroundImage: ACCENT_RADIAL[accent],
          opacity: 0.5,
          pointerEvents: 'none',
        },
        ...sx,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, position: 'relative', zIndex: 1 }}>
        {icon && (
          <Box component="span" sx={{ color: ACCENT_LABEL[accent], display: 'inline-flex', fontSize: 20 }}>
            {icon}
          </Box>
        )}
        <Typography
          variant="h4"
          component="span"
          sx={{ fontWeight: 800, color: ACCENT_LABEL[accent], lineHeight: 1 }}
        >
          {value}
        </Typography>
      </Box>
      <Typography
        variant="caption"
        sx={{ color: 'text.secondary', letterSpacing: '0.04em', position: 'relative', zIndex: 1 }}
      >
        {label.toUpperCase()}
      </Typography>
      {sublabel && (
        <Typography
          variant="body2"
          sx={{ color: 'text.primary', opacity: 0.85, position: 'relative', zIndex: 1 }}
        >
          {sublabel}
        </Typography>
      )}
    </Box>
  );
}
