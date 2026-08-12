import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  CircularProgress,
  Alert,
  TextField,
  Typography,
  MenuItem,
  InputAdornment,
} from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import PersonIcon from '@mui/icons-material/Person';
import TagIcon from '@mui/icons-material/Tag';
import SpeedIcon from '@mui/icons-material/Speed';
import { callAnalysis, parseReportUrl } from '../api/analysisClient';
import { useAuth } from '../firebase/AuthContext';
import type { AnalysisMetric, AnalysisRequest, AnalysisResult } from '../types';
import SectionCard from '../components/ui/SectionCard';
import HowItWorks from '../components/HowItWorks';

const METRICS: AnalysisMetric[] = ['dps', 'hps', 'bossdps', 'tankhps', 'playerscore', 'execution'];

/** Report submission page: paste a WarcraftLogs URL + player, run analysis. */
export default function HomePage() {
  const { user, signInAnon } = useAuth();
  const navigate = useNavigate();

  const [reportUrl, setReportUrl] = useState('');
  const [fightId, setFightId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [metric, setMetric] = useState<AnalysisMetric>('dps');
  const [spec, setSpec] = useState('');
  const [simcString, setSimcString] = useState('');
  const [region, setRegion] = useState('');
  const [realm, setRealm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    try {
      let reqUser = user;
      if (!reqUser) reqUser = ((await signInAnon()), await waitForUser());

      const { reportCode, fightId: parsedFight } = parseReportUrl(reportUrl);
      const fight = parsedFight ?? Number(fightId);
      if (!Number.isFinite(fight) || fight <= 0) {
        throw new Error('A valid fight ID is required (from the report URL ?fight= or the field).');
      }
      if (!playerName.trim()) throw new Error('Player name is required.');

      const req: AnalysisRequest = {
        reportCode,
        fightId: fight,
        playerName: playerName.trim(),
        metric,
      };
      if (spec.trim()) req.spec = spec.trim();
      if (simcString.trim()) req.simcString = simcString.trim();
      if (region.trim()) req.region = region.trim();
      if (realm.trim()) req.realm = realm.trim();

      setLoading(true);
      const result: AnalysisResult = await callAnalysis(req);
      navigate(`/result/${result.analysisId}`, { state: { result } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Wait a tick for anonymous auth to resolve so the callable carries uid.
  async function waitForUser() {
    return new Promise<ReturnType<typeof useAuth>['user']>((resolve) => {
      const check = () => resolve(user);
      setTimeout(check, 300);
    });
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h2" sx={{ fontWeight: 800, lineHeight: 1.1 }}>
          Master your raid performance
        </Typography>
        <Typography variant="h6" color="text.secondary" sx={{ fontWeight: 500, mt: 1, maxWidth: 720 }}>
          Paste a WarcraftLogs report, we benchmark you against the top 1% and simulate your gear
          upgrades, then an AI coach delivers prioritized feedback you can act on.
        </Typography>
      </Box>

      <HowItWorks />

      <SectionCard title="Run an analysis" icon={<SpeedIcon />}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <TextField
            label="WarcraftLogs report URL"
            placeholder="https://www.warcraftlogs.com/reports/AbCd1234"
            value={reportUrl}
            onChange={(e) => setReportUrl(e.target.value)}
            fullWidth
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <LinkIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              label="Fight ID"
              placeholder="e.g. 12"
              helperText="From the report URL ?fight="
              value={fightId}
              onChange={(e) => setFightId(e.target.value)}
              sx={{ flex: 1, minWidth: 140 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <TagIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label="Your character name"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              sx={{ flex: 1, minWidth: 180 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <PersonIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              select
              label="Metric"
              value={metric}
              onChange={(e) => setMetric(e.target.value as AnalysisMetric)}
              sx={{ minWidth: 140 }}
            >
              {METRICS.map((m) => (
                <MenuItem key={m} value={m}>
                  {m.toUpperCase()}
                </MenuItem>
              ))}
            </TextField>
          </Box>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              label="Spec (optional override)"
              value={spec}
              onChange={(e) => setSpec(e.target.value)}
              sx={{ flex: 1, minWidth: 160 }}
            />
            <TextField
              label="Region (optional)"
              placeholder="US"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              sx={{ minWidth: 140 }}
            />
            <TextField
              label="Realm (optional)"
              value={realm}
              onChange={(e) => setRealm(e.target.value)}
              sx={{ minWidth: 160 }}
            />
          </Box>
          <TextField
            label="SimulationCraft string (optional — enables upgrade sims)"
            placeholder="Found in-game via /simc or exported from RaidBots"
            value={simcString}
            onChange={(e) => setSimcString(e.target.value)}
            multiline
            minRows={3}
            fullWidth
          />

          {error && <Alert severity="error">{error}</Alert>}

          <Box>
            <Button
              variant="contained"
              size="large"
              onClick={() => void handleSubmit()}
              disabled={loading}
              startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <SpeedIcon />}
            >
              {loading ? 'Analyzing…' : 'Analyze'}
            </Button>
          </Box>
        </Box>
      </SectionCard>
    </Box>
  );
}
