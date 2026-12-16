import { getActiveEmail, normalizeEmailKey } from './tokenStorage.js';

export const ALLOWED_UNDO_SEND_DELAYS = [0, 5, 10, 15, 20, 30];
export const DEFAULT_UNDO_SEND_DELAY_SECONDS = 5;
export const UNDO_SEND_SETTINGS_EVENT = 'bnx_undo_send_settings_changed';
const UNDO_SEND_STORAGE_PREFIX = 'bnx_setting_undoSendDelay_';
const LEGACY_UNDO_SEND_STORAGE_KEY = 'bnx_setting_undoSendDelay';

/**
 * Resolves the normalized active account email key for scoping preferences.
 */
export function resolveAccountScopeEmail(email = null) {
  return normalizeEmailKey(email || getActiveEmail() || '');
}

/**
 * Returns the per-account localStorage key for Undo Send Delay.
 */
export function getUndoSendStorageKey(email = null) {
  const emailKey = resolveAccountScopeEmail(email);
  return emailKey ? `${UNDO_SEND_STORAGE_PREFIX}${emailKey}` : LEGACY_UNDO_SEND_STORAGE_KEY;
}

/**
 * Normalizes a raw delay value (number or numeric string) into a valid delay in seconds.
 */
export function normalizeUndoSendDelay(value, fallback = 0) {
  const safeFallback =
    typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 0 ? fallback : 0;

  if (value === undefined || value === null || value === '') {
    return safeFallback;
  }

  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return safeFallback;
  }

  // Handle accidental milliseconds input gracefully if an older value >= 1000 is encountered
  if (num >= 1000 && num % 1000 === 0) {
    const asSeconds = num / 1000;
    if (ALLOWED_UNDO_SEND_DELAYS.includes(asSeconds)) {
      return asSeconds;
    }
  }

  const rounded = Math.round(num);
  return ALLOWED_UNDO_SEND_DELAYS.includes(rounded) ? rounded : safeFallback;
}

/**
 * Reads the persisted Undo Send Delay (in seconds) for the specified or active account.
 */
export function getStoredUndoSendDelay(email = null) {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const key = getUndoSendStorageKey(email);
    const saved = window.localStorage.getItem(key);
    if (saved !== null) {
      return normalizeUndoSendDelay(saved, 0);
    }
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Persists the Undo Send Delay (in seconds) strictly for the specified or active account
 * and optionally broadcasts an event so active editors update immediately.
 */
export function saveStoredUndoSendDelay(email = null, delay, options = {}) {
  const normalized = normalizeUndoSendDelay(delay, 0);
  const emailKey = resolveAccountScopeEmail(email);
  const { broadcast = true } = options;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const key = getUndoSendStorageKey(emailKey);
      window.localStorage.setItem(key, String(normalized));
    } catch {
      // Ignore storage quota errors
    }

    if (broadcast && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(UNDO_SEND_SETTINGS_EVENT, {
          detail: {
            email: emailKey,
            undoSendDelay: normalized,
          },
        })
      );
    }
  }

  return normalized;
}

/**
 * Extracts `undoSendDelay` cleanly from `GET/PATCH /api/users/settings` Axios responses or data objects.
 * Returns null if the field is absent/null so callers do not clobber saved values with 0.
 */
export function extractUndoSendDelayFromResponse(responseOrData) {
  if (!responseOrData || typeof responseOrData !== 'object') return null;

  const candidates = [
    responseOrData?.data?.data?.undoSendDelay,
    responseOrData?.data?.data?.settings?.undoSendDelay,
    responseOrData?.data?.undoSendDelay,
    responseOrData?.data?.settings?.undoSendDelay,
    responseOrData?.settings?.undoSendDelay,
    responseOrData?.undoSendDelay,
  ];

  for (const raw of candidates) {
    if (raw !== undefined && raw !== null && raw !== '') {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return normalizeUndoSendDelay(parsed, 0);
      }
    }
  }

  return null;
}

/**
 * Resolves pending Undo Send metadata consistently across Compose, Reply, and Forward.
 * Prevents showing an Undo Send toast when the backend explicitly sent immediately.
 */
export function resolveUndoSendMetadata(res, clientSendId, effectiveUndoDelay = 0) {
  const topData = res?.data || {};
  const respData = topData?.data || topData || {};
  const rawStatus = String(respData.status || topData.status || '').toUpperCase();
  const explicitImmediate = rawStatus === 'SENT' || rawStatus === 'DELIVERED' || respData.queued === false;

  const backendSendId =
    respData.sendId ||
    respData.pendingId ||
    respData.pendingSendId ||
    topData.sendId ||
    topData.pendingId ||
    topData.pendingSendId ||
    (rawStatus === 'PENDING_UNDO' ? respData.id : null) ||
    null;

  const isQueuedPending = Boolean(
    !explicitImmediate &&
    (rawStatus === 'PENDING_UNDO' || backendSendId || effectiveUndoDelay > 0)
  );

  const resolvedSendId = isQueuedPending ? (backendSendId || clientSendId || null) : null;
  const resolvedDelay = isQueuedPending
    ? (Number(respData.undoDelay ?? respData.delaySeconds ?? topData.undoDelay ?? effectiveUndoDelay) || 5)
    : 0;

  let resolvedExpiresAt = Date.now() + resolvedDelay * 1000;
  const rawExpires = respData.expiresAt || topData.expiresAt;
  if (rawExpires) {
    if (typeof rawExpires === 'number') {
      resolvedExpiresAt = rawExpires < 1e12 ? rawExpires * 1000 : rawExpires;
    } else {
      const parsed = Date.parse(rawExpires);
      if (!Number.isNaN(parsed)) {
        resolvedExpiresAt = parsed;
      }
    }
  }

  return {
    respData,
    isQueuedPending,
    resolvedSendId,
    resolvedDelay,
    resolvedExpiresAt,
  };
}

/**
 * Generates consistent client/server Undo Send tracking metadata for outgoing mail.
 */
export function buildUndoSendRequestMeta(delaySeconds = DEFAULT_UNDO_SEND_DELAY_SECONDS) {
  const sendId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `send-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const normalizedDelay =
    Number.isFinite(Number(delaySeconds)) && Number(delaySeconds) > 0
      ? Number(delaySeconds)
      : DEFAULT_UNDO_SEND_DELAY_SECONDS;
  return {
    sendId,
    undoDelay: normalizedDelay,
  };
}

/**
 * Normalizes a pending/sent mail item into an EmailDetails-compatible email object
 * so "View message" renders inside the standard mail details component without
 * triggering premature delivery.
 */
export function formatPendingEmailForDetails(item, currentUser = null) {
  const emailData = item?.emailData || item || {};
  const snapshot = item?.rawComposeSnapshot || {};
  const sendId = item?.sendId || emailData?.sendId || null;
  const status = String(item?.status || emailData?.status || 'PENDING_UNDO').toUpperCase();
  const isDelivered = status === 'SENT';

  const fromEmail = emailData.from || emailData.senderEmail || currentUser?.email || '';
  const senderName =
    emailData.senderName ||
    emailData.fromName ||
    currentUser?.name ||
    currentUser?.username ||
    (fromEmail ? fromEmail.split('@')[0] : '');

  const rawAttachments =
    (Array.isArray(emailData.attachments) && emailData.attachments.length > 0
      ? emailData.attachments
      : snapshot.attachments) || [];

  const body = emailData.htmlBody || emailData.body || snapshot.body || '';
  const sentTs =
    emailData.sentDate ||
    emailData.sentAt ||
    item?.sentAt ||
    emailData.date ||
    new Date().toISOString();

  return {
    uid: item?.sentUid || emailData.sentUid || emailData.uid || (sendId ? `pending:${sendId}` : `preview-${Date.now()}`),
    id: item?.sentUid || emailData.sentUid || emailData.id || sendId,
    sendId,
    isPendingPreview: true,
    pendingStatus: status,
    expiresAt: item?.expiresAt || emailData.expiresAt || null,
    from: senderName && fromEmail && !String(fromEmail).includes('<') ? `${senderName} <${fromEmail}>` : fromEmail,
    senderEmail: fromEmail,
    senderName,
    to: emailData.to || emailData.recipientEmail || snapshot.to || '',
    recipientEmail: emailData.to || emailData.recipientEmail || snapshot.to || '',
    cc: emailData.cc || snapshot.cc || '',
    bcc: emailData.bcc || snapshot.bcc || '',
    subject: emailData.subject || snapshot.subject || '(No Subject)',
    body,
    htmlBody: body,
    isHtml: emailData.isHtml !== false,
    attachments: rawAttachments,
    hasAttachments: rawAttachments.length > 0,
    sentDate: sentTs,
    receivedDate: sentTs,
    date: sentTs,
    folderName: isDelivered ? 'Sent' : 'Outbox',
    isRead: true,
    read: true,
    isStarred: Boolean(emailData.isStarred || emailData.starred || snapshot.isStarred),
    starred: Boolean(emailData.isStarred || emailData.starred || snapshot.isStarred),
    inReplyTo: emailData.inReplyTo || snapshot.inReplyTo || undefined,
    references: emailData.references || snapshot.references || undefined,
  };
}
