import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { authenticateDevice } from '../services/deviceAuthentication';
import type {
  AuthenticationOutcome,
  AuthenticationStatus,
} from '../types/authentication';

export function useDeviceAuthentication() {
  const [status, setStatus] = useState<AuthenticationStatus>('authenticating');
  const [message, setMessage] = useState<string | null>(null);
  const inFlight = useRef(false);
  const requestId = useRef(0);
  const mounted = useRef(false);
  const appState = useRef(AppState.currentState);
  const pendingOutcome = useRef<{
    requestId: number;
    outcome: AuthenticationOutcome;
  } | null>(null);

  const showOutcome = useCallback((outcome: AuthenticationOutcome) => {
    if (outcome.kind === 'success') {
      setStatus('unlocked');
    } else {
      setStatus(outcome.kind === 'unavailable' ? 'unavailable' : 'locked');
      setMessage(outcome.message);
    }
  }, []);

  const lock = useCallback(() => {
    // A result from a prompt opened before locking must never unlock the app.
    requestId.current += 1;
    pendingOutcome.current = null;
    setStatus('locked');
    setMessage(null);
  }, []);

  const authenticate = useCallback(async () => {
    if (inFlight.current || appState.current === 'background') {
      return;
    }

    inFlight.current = true;
    const currentRequest = ++requestId.current;
    setStatus('authenticating');
    setMessage(null);

    try {
      const outcome = await authenticateDevice();
      if (!mounted.current || currentRequest !== requestId.current) {
        return;
      }

      if (appState.current === 'background') {
        // Android may background the activity for its own credential screen.
        // Keep the app locked until that native flow returns to the foreground.
        pendingOutcome.current = { requestId: currentRequest, outcome };
        return;
      }

      showOutcome(outcome);
    } finally {
      if (pendingOutcome.current?.requestId !== currentRequest) {
        inFlight.current = false;
      }
    }
  }, [showOutcome]);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', (nextState) => {
      appState.current = nextState;
      if (nextState === 'background' && !inFlight.current) {
        lock();
      } else if (nextState === 'active' && pendingOutcome.current) {
        const pending = pendingOutcome.current;
        pendingOutcome.current = null;
        inFlight.current = false;
        if (pending.requestId === requestId.current) {
          showOutcome(pending.outcome);
        }
      }
    });

    // Exactly one automatic prompt on launch. Returning to the foreground
    // leaves the app locked until the user explicitly retries.
    void authenticate();

    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [authenticate, lock, showOutcome]);

  return { status, message, authenticate, lock };
}
