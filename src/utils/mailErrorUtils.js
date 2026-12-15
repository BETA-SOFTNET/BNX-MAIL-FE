/**
 * Classifies mail folder fetch failures into accurate user-facing messages
 * so HTTP 401/403/429/500 and timeout responses are not misreported as
 * internet connectivity errors.
 */

export const isMailCancelError = (error) => {
  if (!error) return false;
  return Boolean(
    error.__CANCEL__ ||
    error.name === 'CanceledError' ||
    error.name === 'AbortError' ||
    error.code === 'ERR_CANCELED' ||
    error.message === 'canceled'
  );
};

export const formatMailFetchErrorMessage = (
  error,
  fallbackMsg = 'Failed to load emails',
  {
    isImapLimit = false,
    isMailboxAuth = false,
    isOffline = typeof navigator !== 'undefined' && navigator.onLine === false,
  } = {}
) => {
  if (!error) return fallbackMsg;

  if (isImapLimit) {
    return 'Mailbox server is temporarily busy (connection limit reached). Retrying shortly.';
  }

  if (isMailboxAuth) {
    return error?.response?.data?.message || 'Mailbox authentication failed. Please log in again.';
  }

  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '');
  const lowerMsg = msg.toLowerCase();
  const status = error?.response?.status;

  if (code === 'ERR_NETWORK_OFFLINE' || (isOffline && !error?.response)) {
    return 'Connection issue. Please check your internet connection.';
  }

  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || error?.isTimeout || lowerMsg.includes('timeout')) {
    return 'Request timed out while loading messages. Please retry.';
  }

  if (
    !error?.response &&
    (
      code === 'ERR_NETWORK' ||
      code === 'ECONNRESET' ||
      code === 'ECONNREFUSED' ||
      msg.includes('Network Error') ||
      msg.includes('Failed to fetch') ||
      msg.includes('ERR_HTTP2_') ||
      msg.includes('ERR_CONNECTION_')
    )
  ) {
    return 'Connection issue. Please check your internet connection.';
  }

  if (status === 401) {
    return error?.response?.data?.message || 'Session expired. Please login again.';
  }

  if (status === 403) {
    return error?.response?.data?.message || 'Access denied. You do not have permission to open this folder.';
  }

  if (status === 429) {
    return error?.response?.data?.message || 'Too many requests. Please wait a moment and try again.';
  }

  if (status >= 500) {
    return error?.response?.data?.message || 'Server temporarily unavailable while loading messages. Please retry.';
  }

  return error?.response?.data?.message || msg || fallbackMsg;
};
