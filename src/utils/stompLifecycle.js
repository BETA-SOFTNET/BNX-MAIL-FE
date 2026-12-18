/**
 * Pure helper functions for STOMP WebSocket error classification and backoff timing.
 */

export const MAX_STOMP_AUTH_FAILURES = 3;
export const BASE_STOMP_RECONNECT_DELAY_MS = 3000;
export const MAX_STOMP_RECONNECT_DELAY_MS = 30000;

export const classifyStompBrokerError = (rawMessage = '') => {
  const errorMsg = typeof rawMessage === 'string' ? rawMessage : String(rawMessage || '');
  const lower = errorMsg.toLowerCase();

  const isExplicitAuthError =
    lower.includes('unauthorized') ||
    lower.includes('authentication') ||
    lower.includes('expired') ||
    lower.includes('invalid') ||
    lower.includes('jwt') ||
    lower.includes('forbidden');

  const isSessionClosed = lower.includes('session closed');

  return {
    errorMsg,
    isExplicitAuthError,
    isSessionClosed,
    // Transient "Session closed." frames should recover cleanly rather than permanently poisoning auth state.
    countsTowardAuthFailureLimit: isExplicitAuthError,
    shouldAttemptTokenRefresh: isExplicitAuthError,
  };
};

export const computeStompReconnectDelay = (attempts = 0) => {
  const safeAttempts = Math.max(0, Number(attempts) || 0);
  return Math.min(
    BASE_STOMP_RECONNECT_DELAY_MS * Math.pow(2, Math.min(safeAttempts, 4)),
    MAX_STOMP_RECONNECT_DELAY_MS
  );
};
