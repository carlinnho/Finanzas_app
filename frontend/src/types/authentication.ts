export type AuthenticationStatus =
  | 'locked'
  | 'authenticating'
  | 'unavailable'
  | 'unlocked';

export type AuthenticationOutcome =
  | { kind: 'success' }
  | { kind: 'unavailable'; message: string }
  | { kind: 'denied'; message: string };
