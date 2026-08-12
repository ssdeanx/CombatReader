import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock the Firebase modules so the component tree mounts without credentials.
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})), getApps: () => [] }));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({})), onAuthStateChanged: vi.fn(() => () => {}),
  signInWithEmailAndPassword: vi.fn(), createUserWithEmailAndPassword: vi.fn(), signInAnonymously: vi.fn(), signOut: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({ getFirestore: vi.fn(() => ({})) }));
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: vi.fn() }));

import App from './App';

describe('App', () => {
  it('renders the CombatReader title and submit screen', () => {
    render(<App />);
    expect(screen.getByText(/CombatReader/i)).toBeTruthy();
    expect(screen.getByText(/Master your raid performance/i)).toBeTruthy();
    // New visual shell: hero subhead + how-it-works strip.
    expect(screen.getByText(/benchmark you against the top 1%/i)).toBeTruthy();
    expect(screen.getByText(/Paste your log/i)).toBeTruthy();
    expect(screen.getByText(/Get AI coaching/i)).toBeTruthy();
  });
});
