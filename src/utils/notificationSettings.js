import { getActiveEmail, normalizeEmailKey } from './tokenStorage.js';

export const NOTIFICATION_SETTINGS_EVENT = 'bnx_notification_settings_changed';
const NOTIFICATION_STORAGE_PREFIX = 'bnx_setting_notificationPrefs_';
const LEGACY_NOTIFICATION_STORAGE_KEY = 'bnx_setting_notificationPrefs';

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  inboxNotifications: true,
  sentNotifications: false,
  starredNotifications: true,
  snoozedNotifications: true,
  desktopNotifications: false,
};

export function resolveNotificationScopeEmail(email = null) {
  return normalizeEmailKey(email || getActiveEmail() || '');
}

export function getNotificationStorageKey(email = null) {
  const emailKey = resolveNotificationScopeEmail(email);
  return emailKey ? `${NOTIFICATION_STORAGE_PREFIX}${emailKey}` : LEGACY_NOTIFICATION_STORAGE_KEY;
}

export function normalizeNotificationPreferences(raw, fallback = DEFAULT_NOTIFICATION_PREFERENCES) {
  const base = fallback || DEFAULT_NOTIFICATION_PREFERENCES;
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    inboxNotifications:
      src.inboxNotifications !== undefined && src.inboxNotifications !== null
        ? Boolean(src.inboxNotifications)
        : Boolean(base.inboxNotifications),
    sentNotifications:
      src.sentNotifications !== undefined && src.sentNotifications !== null
        ? Boolean(src.sentNotifications)
        : Boolean(base.sentNotifications),
    starredNotifications:
      src.starredNotifications !== undefined && src.starredNotifications !== null
        ? Boolean(src.starredNotifications)
        : Boolean(base.starredNotifications),
    snoozedNotifications:
      src.snoozedNotifications !== undefined && src.snoozedNotifications !== null
        ? Boolean(src.snoozedNotifications)
        : Boolean(base.snoozedNotifications),
    desktopNotifications:
      src.desktopNotifications !== undefined && src.desktopNotifications !== null
        ? Boolean(src.desktopNotifications)
        : Boolean(base.desktopNotifications),
  };
}

export function getStoredNotificationPreferences(email = null) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  try {
    const key = getNotificationStorageKey(email);
    const raw = window.localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const parsed = JSON.parse(raw);
    return normalizeNotificationPreferences(parsed, DEFAULT_NOTIFICATION_PREFERENCES);
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

export function saveStoredNotificationPreferences(email = null, prefs = {}) {
  const emailKey = resolveNotificationScopeEmail(email);
  const existing = getStoredNotificationPreferences(emailKey);
  const normalized = normalizeNotificationPreferences(prefs, existing);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const key = getNotificationStorageKey(emailKey);
      window.localStorage.setItem(key, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota errors
    }
  }

  return normalized;
}

export function extractNotificationPreferencesFromResponse(resOrData) {
  if (!resOrData || typeof resOrData !== 'object') return null;
  const data =
    resOrData?.data?.data?.settings ||
    resOrData?.data?.data ||
    resOrData?.data?.settings ||
    resOrData?.data ||
    resOrData;
  if (!data || typeof data !== 'object') return null;

  const hasAny =
    data.inboxNotifications !== undefined ||
    data.sentNotifications !== undefined ||
    data.starredNotifications !== undefined ||
    data.snoozedNotifications !== undefined ||
    data.desktopNotifications !== undefined;

  if (!hasAny) return null;

  return {
    ...(data.inboxNotifications !== undefined && data.inboxNotifications !== null
      ? { inboxNotifications: Boolean(data.inboxNotifications) }
      : {}),
    ...(data.sentNotifications !== undefined && data.sentNotifications !== null
      ? { sentNotifications: Boolean(data.sentNotifications) }
      : {}),
    ...(data.starredNotifications !== undefined && data.starredNotifications !== null
      ? { starredNotifications: Boolean(data.starredNotifications) }
      : {}),
    ...(data.snoozedNotifications !== undefined && data.snoozedNotifications !== null
      ? { snoozedNotifications: Boolean(data.snoozedNotifications) }
      : {}),
    ...(data.desktopNotifications !== undefined && data.desktopNotifications !== null
      ? { desktopNotifications: Boolean(data.desktopNotifications) }
      : {}),
  };
}

/**
 * Determines whether a sidebar folder should display its unread count badge.
 * Hides the Inbox badge when Inbox Mail Alerts (`inboxNotifications`) is OFF,
 * while leaving all other folders' unread badges unaffected.
 */
export function shouldShowFolderUnreadBadge(folderName, count, inboxNotifications = true) {
  if (!folderName || Number(count) <= 0) return false;
  if (folderName === 'Starred' || folderName === 'Snoozed') return false;
  if (folderName === 'Inbox' && inboxNotifications === false) return false;
  return true;
}
