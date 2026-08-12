import { useLocation, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Chip,
  Divider,
  List,
  ListItem,
  ListItemText,
  Typography,
  useTheme,
} from '@mui/material';
import InsightsIcon from '@mui/icons-material/Insights';
import SpeedIcon from '@mui/icons-material/Speed';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalysisFeedback, AnalysisMetric, AnalysisResult, FeedbackPriority, MetricBenchmark } from '../types';
import SectionCard from '../components/ui/SectionCard';
import StatTile from '../components/ui/StatTile';
import ScoreGauge from '../components/results/ScoreGauge';
import FeedbackCard from '../components/results/FeedbackCard';

const METRIC_LABEL: Record<AnalysisMetric, string> = {
  dps: 'DPS',
  hps: 'HPS',
  bossdps: 'Boss DPS',
  tankhps: 'Tank HPS',
  playerscore: 'Player Score',
  execution: 'Execution',
};

const PRIORITY_RANK: Record<FeedbackPriority, number> = { high: 3, medium: 2, low: 1 };

function severityFor(percentile: number): 'success' | 'info' | 'warning' | 'error' {
  if (percentile >= 90) return 'success';
  if (percentile >= 75) return 'info';
  if (percentile >= 50) return 'warning';
  return 'error';
}

/** Builds the per-metric comparison rows for the benchmark chart. */
function chartData(benchmarks: MetricBenchmark[]) {
  return benchmarks.map((b) => ({
    name: METRIC_LABEL[(b.metric as AnalysisMetric) in METRIC_LABEL ? (b.metric as AnalysisMetric) : 'dps'],
    You: Math.round(b.playerAmount),
    Median: Math.round(b.medianAmount),
    'Top 1%': Math.round(b.topPercent),
  }));
}

/** Renders the comparison of player vs median vs top-1% for each metric. */
function BenchmarkChart({ benchmarks }: { benchmarks: MetricBenchmark[] }) {
  const theme = useTheme();
  const data = chartData(benchmarks);
  return (
    <ResponsiveContainer width="100%" height={340}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="barYou" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f9d676" />
            <stop offset="100%" stopColor="#d4a017" />
          </linearGradient>
          <linearGradient id="barTop" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9b7bff" />
            <stop offset="100%" stopColor="#5a2fd6" />
          </linearGradient>
          <linearGradient id="barMedian" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7fe0a0" />
            <stop offset="100%" stopColor="#3f9d5b" />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
        <XAxis dataKey="name" stroke={theme.palette.text.secondary} tick={{ fontSize: 12 }} />
        <YAxis stroke={theme.palette.text.secondary} tick={{ fontSize: 12 }} />
        <Tooltip
          cursor={{ fill: 'rgba(255,255,255,0.04)' }}
          contentStyle={{
            background: 'rgba(23,27,34,0.96)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 10,
          }}
        />
        <Bar dataKey="You" radius={[4, 4, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={`you-${i}`} fill="url(#barYou)" />
          ))}
        </Bar>
        <Bar dataKey="Top 1%" radius={[4, 4, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={`top-${i}`} fill="url(#barTop)" />
          ))}
        </Bar>
        <Bar dataKey="Median" radius={[4, 4, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={`med-${i}`} fill="url(#barMedian)" />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Sorted, prioritized feedback list. */
function FeedbackList({ feedback }: { feedback: AnalysisFeedback[] }) {
  const ordered = [...feedback].sort(
    (a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority],
  );
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {ordered.map((f) => (
        <FeedbackCard key={f.id} feedback={f} />
      ))}
    </Box>
  );
}

/** Results dashboard for a completed analysis. */
export default function ResultsPage() {
  const { analysisId } = useParams();
  const location = useLocation();
  const result = (location.state as { result?: AnalysisResult } | null)?.result;

  if (!result) {
    return (
      <Alert severity="info">
        No analysis loaded for {analysisId ?? 'this run'}. Submit a report from the home page to
        generate results.
      </Alert>
    );
  }

  const totalParses = result.benchmarks.reduce((sum, b) => sum + b.totalParses, 0);
  const avgDelta =
    result.benchmarks.length > 0
      ? Math.round(
          result.benchmarks.reduce((s, b) => s + Math.abs(b.deltaPercent), 0) /
            result.benchmarks.length,
        )
      : 0;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography variant="h3" sx={{ fontWeight: 800 }}>
            {result.playerName}
          </Typography>
          <Chip
            label={result.spec.toUpperCase()}
            color="secondary"
            sx={{ fontWeight: 700, letterSpacing: '0.05em' }}
          />
        </Box>
        <Alert severity={severityFor(result.overallPercentile)} sx={{ mt: 1.5 }}>
          {result.summary}
        </Alert>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: '1fr', md: 'auto 1fr' },
          alignItems: 'center',
        }}
      >
        <ScoreGauge value={result.overallPercentile} />
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          <StatTile
            value={result.benchmarks.length}
            label="Metrics analysed"
            accent="purple"
            icon={<InsightsIcon />}
          />
          <StatTile
            value={totalParses.toLocaleString()}
            label="Parses benchmarked"
            accent="gold"
            icon={<EmojiEventsIcon />}
          />
          <StatTile
            value={`${avgDelta}%`}
            label="Avg gap to top"
            accent={avgDelta > 15 ? 'red' : 'green'}
            icon={<SpeedIcon />}
          />
        </Box>
      </Box>

      <SectionCard title="Performance vs benchmarks" icon={<InsightsIcon />}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Your parse (gold), the top 1% (purple), and the median (green) for each tracked metric.
        </Typography>
        <BenchmarkChart benchmarks={result.benchmarks} />
      </SectionCard>

      {result.upgrades.length > 0 && (
        <SectionCard title="Simulated gear upgrades" icon={<SpeedIcon />}>
          <List disablePadding>
            {result.upgrades.map((u, i) => (
              <ListItem
                key={`${u.slot}-${i}`}
                divider={i < result.upgrades.length - 1}
                sx={{ px: 0 }}
              >
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Chip label={u.slot} size="small" variant="outlined" />
                      <Typography component="span" sx={{ fontWeight: 600 }}>
                        {u.item}
                      </Typography>
                    </Box>
                  }
                  secondary={`source: ${u.source}`}
                />
                <Chip
                  label={`+${Math.round(u.gainDps)} DPS`}
                  color="success"
                  size="small"
                  sx={{ fontWeight: 700 }}
                />
              </ListItem>
            ))}
          </List>
        </SectionCard>
      )}

      <SectionCard title="AI feedback" icon={<AutoAwesomeIcon />}>
        <Divider sx={{ mb: 2 }} />
        <FeedbackList feedback={result.feedback} />
      </SectionCard>
    </Box>
  );
}
