import { Box, Typography } from '@mui/material';

export interface ScoreGaugeProps {
  /** Overall percentile, 0-100. */
  value: number;
  /** Accessible label describing the metric. */
  label?: string;
  /** Diameter in px. */
  size?: number;
}

/**
 * Circular percentile gauge. Renders an SVG arc track plus a gold->green
 * gradient progress arc and the value centered inside. Color shifts from red
 * (low) through gold (mid) to green (high) via the stroke gradient.
 */
export default function ScoreGauge({
  value,
  label = 'Overall percentile',
  size = 168,
}: ScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circumference;
  const gradId = `gauge-${label.replace(/[^a-z0-9]/gi, '')}`;

  return (
    <Box
      sx={{ position: 'relative', width: size, height: size, mx: 'auto' }}
      role="img"
      aria-label={`${label}: ${clamped} percent`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ff5252" />
            <stop offset="45%" stopColor="#f5c542" />
            <stop offset="100%" stopColor="#66bb6a" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
      </svg>
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <Typography variant="h3" sx={{ fontWeight: 800, lineHeight: 1 }}>
          {Math.round(clamped)}
          <Box component="span" sx={{ fontSize: '1.1rem', opacity: 0.7 }}>
            %
          </Box>
        </Typography>
        <Typography
          variant="caption"
          sx={{ color: 'text.secondary', maxWidth: size - 40, mt: 0.5 }}
        >
          {label}
        </Typography>
      </Box>
    </Box>
  );
}
