import { AppBar, Toolbar, Typography, Container, Box, Button, CircularProgress } from '@mui/material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../firebase/AuthContext';
import GradientBackground from './ui/GradientBackground';

/** Application shell: ambient background, sticky app bar with auth controls + content. */
export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, loading, signInAnon, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <GradientBackground>
      <AppBar position="static" color="default" sx={{ bgcolor: 'transparent' }}>
        <Toolbar>
          <Typography
            variant="h6"
            component={RouterLink}
            to="/"
            sx={{
              color: 'primary.main',
              textDecoration: 'none',
              fontWeight: 800,
              letterSpacing: '-0.01em',
              flexGrow: 1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
            }}
          >
            <Box
              component="span"
              sx={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                backgroundImage: 'linear-gradient(135deg, #f9d676, #d4a017)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
              }}
            >
              ⚔
            </Box>
            CombatReader
          </Typography>
          {loading ? (
            <CircularProgress size={20} />
          ) : user ? (
            <Button color="inherit" onClick={() => void signOut()}>
              Sign out
            </Button>
          ) : (
            <Button
              color="primary"
              variant="outlined"
              onClick={() => void signInAnon().then(() => navigate('/'))}
            >
              Try as guest
            </Button>
          )}
        </Toolbar>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: 4, flexGrow: 1 }}>
        {children}
      </Container>
    </GradientBackground>
  );
}
