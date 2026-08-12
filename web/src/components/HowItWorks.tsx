import { Box, Card, CardContent, Typography, useTheme } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import InsightsIcon from '@mui/icons-material/Insights';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import type { ReactNode } from 'react';
import { GRADIENTS } from '../theme';

interface Step {
  icon: ReactNode;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    icon: <LinkIcon fontSize="large" />,
    title: 'Paste your log',
    body: 'Drop a public WarcraftLogs report URL and fight. We pull your parse and the full leaderboard for that encounter.',
  },
  {
    icon: <InsightsIcon fontSize="large" />,
    title: 'Benchmark & sim',
    body: 'We compare you to the median and the top 1%, then run RaidBots simulations to find your biggest gear upgrades.',
  },
  {
    icon: <AutoAwesomeIcon fontSize="large" />,
    title: 'Get AI coaching',
    body: 'An AI coach turns the numbers into prioritized, actionable feedback so you know exactly what to fix next.',
  },
];

/**
 * Three-step "how it works" strip shown on the home page. Stacks vertically on
 * small screens and lays out horizontally on larger viewports.
 */
export default function HowItWorks() {
  const theme = useTheme();
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
        mt: 1,
      }}
    >
      {STEPS.map((step, i) => (
        <Card
          key={step.title}
          elevation={0}
          sx={{
            position: 'relative',
            overflow: 'hidden',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 3,
            '&::before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 3,
              backgroundImage: i === 2 ? GRADIENTS.gold : GRADIENTS.purple,
              opacity: 0.85,
            },
          }}
        >
          <CardContent sx={{ p: 3 }}>
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 52,
                height: 52,
                borderRadius: '50%',
                mb: 1.5,
                color: i === 2 ? theme.palette.primary.main : theme.palette.secondary.main,
                background: i === 2 ? GRADIENTS.goldRadial : GRADIENTS.purpleRadial,
              }}
            >
              {step.icon}
            </Box>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
              {i + 1}. {step.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {step.body}
            </Typography>
          </CardContent>
        </Card>
      ))}
    </Box>
  );
}
