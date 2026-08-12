import { Box, type BoxProps } from '@mui/material';
import { keyframes } from '@emotion/react';
import { GRADIENTS } from '../../theme';

/** Slow drift used by the ambient aura layer. */
const auraDrift = keyframes`
  0%   { transform: translate3d(-3%, -2%, 0) scale(1); }
  50%  { transform: translate3d(4%, 3%, 0) scale(1.18); }
  100% { transform: translate3d(-3%, -2%, 0) scale(1); }
`;

export interface GradientBackgroundProps extends Omit<BoxProps, 'children'> {
  /** Foreground content rendered above the ambient background. */
  children?: React.ReactNode;
}

/**
 * Full-bleed, fixed ambient background for the app. Layers a deep base wash
 * with a slow-moving gold/purple radial aura behind the page content. The
 * animation is intentionally lightweight and is disabled under
 * `prefers-reduced-motion`.
 */
export default function GradientBackground({
  children,
  ...rest
}: GradientBackgroundProps) {
  return (
    <Box
      sx={{ position: 'relative', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
      {...rest}
    >
      <Box
        aria-hidden="true"
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
          bgcolor: 'background.default',
          backgroundImage: GRADIENTS.hero,
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            top: '-20%',
            left: '-20%',
            width: '140%',
            height: '140%',
            backgroundImage: GRADIENTS.heroAura,
            filter: 'blur(24px)',
            opacity: 0.9,
            animation: `${auraDrift} 28s ease-in-out infinite`,
            '@media (prefers-reduced-motion: reduce)': {
              animation: 'none',
            },
          }}
        />
      </Box>
      <Box sx={{ position: 'relative', zIndex: 1, flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
        {children}
      </Box>
    </Box>
  );
}
