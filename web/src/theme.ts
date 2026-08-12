import { createTheme } from '@mui/material/styles';

/**
 * Reusable gradient strings for backgrounds, accents, and glows.
 * Centralised so every surface in the app shares the same premium
 * gold / purple language. Use directly in `sx` or `style` props.
 */
export const GRADIENTS = {
  /** Deep base wash used behind the whole app. */
  hero: 'linear-gradient(135deg, #141a26 0%, #0e1116 55%, #1a1426 100%)',
  /** Two soft auras (purple + gold) layered over the dark base. */
  heroAura:
    'radial-gradient(1200px 600px at 12% -10%, rgba(124,77,255,0.20), transparent 60%), radial-gradient(900px 520px at 88% 0%, rgba(245,197,66,0.14), transparent 55%)',
  /** Bright metallic gold for primary buttons / brand marks. */
  gold: 'linear-gradient(135deg, #f9d676 0%, #f5c542 45%, #d4a017 100%)',
  /** Violet for secondary actions and purple emphasis. */
  purple: 'linear-gradient(135deg, #9b7bff 0%, #7c4dff 50%, #5a2fd6 100%)',
  /** Subtle vertical wash applied on card hover. */
  cardHover: 'linear-gradient(180deg, rgba(245,197,66,0.07), rgba(124,77,255,0.07))',
  /** Gold radial glow used for accent tiles. */
  goldRadial: 'radial-gradient(120% 120% at 30% 20%, rgba(245,197,66,0.22), transparent 60%)',
  /** Purple radial glow used for accent tiles. */
  purpleRadial: 'radial-gradient(120% 120% at 70% 30%, rgba(124,77,255,0.28), transparent 60%)',
  /** Green/red semantic glows for success / danger tiles. */
  greenRadial: 'radial-gradient(120% 120% at 30% 20%, rgba(102,187,106,0.22), transparent 60%)',
  redRadial: 'radial-gradient(120% 120% at 70% 30%, rgba(255,82,82,0.22), transparent 60%)',
} as const;

export type GradientName = keyof typeof GRADIENTS;

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#f5c542', contrastText: '#1a1303' },
    secondary: { main: '#7c4dff', contrastText: '#ffffff' },
    error: { main: '#ff5252' },
    warning: { main: '#ffa726' },
    success: { main: '#66bb6a' },
    info: { main: '#4dd0e1' },
    background: { default: '#0e1116', paper: '#171b22' },
    text: {
      primary: '#eef1f6',
      secondary: 'rgba(238,241,246,0.62)',
    },
    divider: 'rgba(255,255,255,0.10)',
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica Neue", Arial, sans-serif',
    h1: { fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1 },
    h2: { fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15 },
    h3: { fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.2 },
    h4: { fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.25 },
    h5: { fontWeight: 700, letterSpacing: '-0.005em' },
    h6: { fontWeight: 700, letterSpacing: '0.01em' },
    subtitle1: { fontWeight: 600, color: 'rgba(238,241,246,0.78)' },
    subtitle2: { fontWeight: 600, letterSpacing: '0.02em' },
    body1: { lineHeight: 1.65 },
    body2: { lineHeight: 1.6 },
    button: { fontWeight: 700, letterSpacing: '0.06em' },
    caption: { letterSpacing: '0.04em' },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiCssBaseline: {
      styleOverrides: (theme) => ({
        body: {
          background: theme.palette.background.default,
          backgroundImage: GRADIENTS.hero,
          backgroundAttachment: 'fixed',
          minHeight: '100vh',
        },
        '::selection': {
          background: 'rgba(245,197,66,0.30)',
        },
      }),
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          borderColor: 'rgba(255,255,255,0.10)',
        },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 12,
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundImage: 'none',
          transition:
            'transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease',
          '&:hover': {
            borderColor: 'rgba(245,197,66,0.45)',
            boxShadow: '0 10px 36px rgba(0,0,0,0.45)',
          },
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          fontWeight: 700,
          borderRadius: 10,
        },
        containedPrimary: {
          backgroundImage: GRADIENTS.gold,
          color: '#1a1303',
          '&:hover': { backgroundImage: GRADIENTS.gold, filter: 'brightness(1.06)' },
        },
        containedSecondary: {
          backgroundImage: GRADIENTS.purple,
          color: '#ffffff',
          '&:hover': { backgroundImage: GRADIENTS.purple, filter: 'brightness(1.08)' },
        },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          backgroundColor: 'rgba(14,17,22,0.72)',
          backgroundImage: 'none',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 600,
          border: '1px solid rgba(255,255,255,0.12)',
        },
        filled: { backgroundColor: 'rgba(255,255,255,0.06)' },
        filledPrimary: { backgroundImage: GRADIENTS.gold, color: '#1a1303' },
        filledSecondary: { backgroundImage: GRADIENTS.purple, color: '#ffffff' },
        outlinedPrimary: { borderColor: 'rgba(245,197,66,0.55)', color: '#f5c542' },
        outlinedSecondary: { borderColor: 'rgba(124,77,255,0.55)', color: '#9b7bff' },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: 'rgba(23,27,34,0.96)',
          border: '1px solid rgba(255,255,255,0.10)',
          fontSize: 12,
        },
      },
    },
  },
});

export default theme;
