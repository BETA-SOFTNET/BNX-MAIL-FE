/**
 * Utility for persisting and evaluating Important Emails state on the frontend.
 * Enforces strict outgoing/spam/trash exclusions, account-isolated storage,
 * manual Not Important preferences, and genuine interaction-based classification.
 */
import { extractEmailAddresses } from './recipientSuggestions';

const STORAGE_KEY_IDS = 'bnx_important_email_ids';
const STORAGE_KEY_MANUAL = 'bnx_important_manual_prefs';
const STORAGE_KEY_INTERACTIONS = 'bnx_important_interactions';
const STORAGE_KEY_EMAILS = 'bnx_important_emails';
const STORAGE_KEY_THRESHOLD = 'bnx_important_open_threshold';

export const IMPORTANT_OPEN_THRESHOLD = 3;

export const getUserKey = (prefix, userEmail) => {
  if (!userEmail) return prefix;
  const clean = String(userEmail).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return `${prefix}_${clean}`;
};

const resolveUserEmailString = (userOrEmail) => {
  if (!userOrEmail) return '';
  if (typeof userOrEmail === 'string') return userOrEmail.trim().toLowerCase();
  if (typeof userOrEmail === 'object') {
    const primary = userOrEmail.mailboxes?.find((m) => m?.isPrimary)?.email;
    return String(userOrEmail.email || primary || userOrEmail.username || '').trim().toLowerCase();
  }
  return '';
};

export const getImportantOpenThreshold = (userOrEmail = null) => {
  if (typeof window === 'undefined') return IMPORTANT_OPEN_THRESHOLD;
  try {
    const emailStr = resolveUserEmailString(userOrEmail);
    const raw =
      localStorage.getItem(getUserKey(STORAGE_KEY_THRESHOLD, emailStr)) ||
      localStorage.getItem(STORAGE_KEY_THRESHOLD);
    const parsed = raw ? parseInt(raw, 10) : NaN;
    if (!Number.isNaN(parsed) && parsed >= IMPORTANT_OPEN_THRESHOLD) {
      return parsed;
    }
  } catch {
    // Ignore storage access errors
  }
  return IMPORTANT_OPEN_THRESHOLD;
};

const registeredMailboxAddressesMap = new Map();

export const registerResolvedMailboxAddress = (userOrEmail, mailboxEmail) => {
  const userKey = resolveUserEmailString(userOrEmail) || '__default__';
  if (!mailboxEmail || typeof mailboxEmail !== 'string') return;
  const clean = mailboxEmail.trim().toLowerCase();
  if (!clean) return;
  if (!registeredMailboxAddressesMap.has(userKey)) {
    registeredMailboxAddressesMap.set(userKey, new Set());
  }
  registeredMailboxAddressesMap.get(userKey).add(clean);
};

export const buildAccountAddressSet = (userOrEmail, extraAddresses = null) => {
  const set = new Set();
  const addAddr = (val) => {
    if (!val || typeof val !== 'string') return;
    const extracted = extractEmailAddresses(val);
    extracted.forEach((e) => set.add(e));
    const trimmed = val.trim().toLowerCase();
    if (trimmed.includes('@')) {
      set.add(trimmed);
      const local = trimmed.split('@')[0];
      if (local) {
        set.add(`${local}@bnxmail.com`);
        set.add(`${local}@btctech.shop`);
      }
    } else if (trimmed) {
      set.add(`${trimmed}@bnxmail.com`);
      set.add(`${trimmed}@btctech.shop`);
    }
  };

  const inspect = (target) => {
    if (!target) return;
    if (Array.isArray(target)) {
      target.forEach(inspect);
      return;
    }
    if (typeof target === 'string') {
      addAddr(target);
      return;
    }
    if (typeof target === 'object') {
      addAddr(target.email);
      addAddr(target.recoveryEmail);
      addAddr(target.username);
      addAddr(target.mailboxEmail);
      addAddr(target.resolvedMailboxEmail);
      addAddr(target.mailbox);
      addAddr(target.primaryEmail);
      if (Array.isArray(target.aliases)) {
        target.aliases.forEach((alias) => addAddr(typeof alias === 'string' ? alias : alias?.email));
      }
      if (Array.isArray(target.mailboxes)) {
        target.mailboxes.forEach((mb) => addAddr(mb?.email));
      }
    }
  };

  inspect(userOrEmail);
  inspect(extraAddresses);
  const resolvedKey = resolveUserEmailString(userOrEmail);
  if (resolvedKey && registeredMailboxAddressesMap.has(resolvedKey)) {
    registeredMailboxAddressesMap.get(resolvedKey).forEach((addr) => addAddr(addr));
  }
  return set;
};

export const normalizeFolderName = (folder, email = null) => {
  const rawFolder = folder || email?.folderName || '';
  if (!rawFolder) return 'inbox';
  const f = String(rawFolder).trim().toLowerCase();
  if (f.includes('draft')) return 'draft';
  if (f.includes('sent')) return 'sent';
  if (f.includes('schedule')) return 'scheduled';
  if (f.includes('outbox')) return 'outbox';
  if (f.includes('inbox')) return 'inbox';
  if (f.includes('trash') || f.includes('deleted')) return 'trash';
  if (f.includes('spam') || f.includes('junk')) return 'spam';
  if (f.includes('archive')) return 'archive';
  if (f.includes('snooze')) return 'snoozed';
  return f;
};

export const getNormalizedSenderEmail = (email) => {
  if (!email) return '';
  const candidates = [email.senderEmail, email.from, email.sender].filter(Boolean);
  for (const cand of candidates) {
    const addrs = extractEmailAddresses(cand);
    if (addrs.length > 0 && addrs[0]) {
      return addrs[0].trim().toLowerCase();
    }
  }
  return '';
};

export const getNormalizedMessageId = (email) => {
  if (!email?.messageId) return '';
  return String(email.messageId).trim().toLowerCase().replace(/^<|>$/g, '');
};

export const getEmailImportantKey = (uid, folder = '', email = null) => {
  const rawUid = uid ?? email?.uid ?? email?.id ?? '';
  const uidStr = String(rawUid).trim();
  if (!uidStr) return '';
  const normFolder = normalizeFolderName(folder || email?.folderName, email);
  return normFolder ? `${normFolder}:${uidStr}` : uidStr;
};

export const getImportantLookupKeys = (uid, folder = '', email = null) => {
  const rawUid = uid ?? email?.uid ?? email?.id ?? '';
  const uidStr = String(rawUid).trim();
  const mid = getNormalizedMessageId(email);
  const midKey = mid ? `mid:${mid}` : '';
  const folderUidKey = getEmailImportantKey(uidStr, folder, email);
  const keys = [];
  if (midKey) keys.push(midKey);
  if (folderUidKey) keys.push(folderUidKey);
  if (uidStr) keys.push(uidStr);
  return {
    primaryKey: midKey || folderUidKey || uidStr,
    midKey,
    folderUidKey,
    uidStr,
    keys,
  };
};

// Folder-aware + Message-ID read/unread state keys (prevents Sent/Trash UID 1 colliding with INBOX UID 1)
export const getCanonicalReadFolder = (folder = '', email = null) => {
  const emailFolder = email?.folderName ? normalizeFolderName(email.folderName, email) : '';
  const argFolder = folder ? normalizeFolderName(folder, email) : '';
  let resolved = emailFolder || argFolder || 'inbox';

  if (email && typeof email === 'object') {
    if (email.isTrash || email.isDeleted || email.deleted) return 'trash';
    if (email.isSpam || email.spam) return 'spam';
    if (email.isArchive || email.archived) return 'archive';
    if (email.isSnoozed || email.snoozed) return 'snoozed';
    if (email.isDraft || email.draft) return 'draft';
    if (email.isScheduled || email.scheduled) return 'scheduled';
    if (email.isSent || email.sent || String(email.direction || '').trim().toUpperCase() === 'OUTGOING') return 'sent';
    const cat = String(email.category || '').trim().toUpperCase();
    if (cat === 'SENT' || cat === 'OUTGOING') return 'sent';
    if (cat === 'TRASH') return 'trash';
    if (cat === 'SPAM' || cat === 'JUNK') return 'spam';
    if (cat === 'DRAFTS' || cat === 'DRAFT') return 'draft';
  }

  if (
    resolved === 'important' ||
    resolved === 'unread' ||
    resolved === 'all-inbox' ||
    resolved === 'allinbox' ||
    resolved === 'all' ||
    resolved === 'starred'
  ) {
    resolved = 'inbox';
  }
  return resolved || 'inbox';
};

export const getReadOverrideLookupKeys = (uid, folder = '', email = null) => {
  const rawUid = uid ?? email?.uid ?? email?.id ?? '';
  const uidStr = String(rawUid).trim();
  const mid = getNormalizedMessageId(email);
  const canonicalFolder = getCanonicalReadFolder(folder, email);
  const keys = [];
  if (mid) keys.push(`mid:${mid}`);
  if (uidStr && canonicalFolder) keys.push(`${canonicalFolder}:${uidStr}`);
  return keys;
};

export const matchesReadOverrideSet = (set, uid, folder = '', email = null) => {
  if (!set || set.size === 0) return false;
  const keys = getReadOverrideLookupKeys(uid, folder, email);
  return keys.some((k) => set.has(k));
};

export const addToReadOverrideSet = (set, uid, folder = '', email = null) => {
  if (!set) return;
  const keys = getReadOverrideLookupKeys(uid, folder, email);
  keys.forEach((k) => set.add(k));
};

export const removeFromReadOverrideSet = (set, uid, folder = '', email = null) => {
  if (!set) return;
  const keys = getReadOverrideLookupKeys(uid, folder, email);
  keys.forEach((k) => set.delete(k));
  const rawUid = String(uid ?? email?.uid ?? email?.id ?? '').trim();
  if (rawUid) set.delete(rawUid);
};

export const isOutgoingEmailForImportant = (email, userOrEmail = null) => {
  if (!email || typeof email !== 'object') return false;

  const normFolder = normalizeFolderName(email.folderName, email);
  if (
    normFolder === 'sent' ||
    normFolder === 'draft' ||
    normFolder === 'scheduled' ||
    normFolder === 'outbox'
  ) {
    return true;
  }

  if (
    email.isSent === true ||
    email.sent === true ||
    email.isDraft === true ||
    email.draft === true ||
    email.isScheduled === true ||
    email.scheduled === true ||
    email.isOutbox === true ||
    email.isOutgoing === true ||
    email.outgoing === true ||
    email.sentByMe === true ||
    email.fromMe === true
  ) {
    return true;
  }

  const direction = String(email.direction || '').trim().toUpperCase();
  if (direction === 'OUTGOING' || direction === 'SENT' || direction === 'OUTBOUND') {
    return true;
  }

  const senderEmail = getNormalizedSenderEmail(email);
  if (senderEmail) {
    const accountAddresses = buildAccountAddressSet(userOrEmail);
    if (accountAddresses.has(senderEmail)) {
      return true;
    }
  }

  // Fallback metadata check: outgoing record with sentDate/status but no receivedDate
  const statusUpper = String(email.status || '').trim().toUpperCase();
  if (['SENT', 'PENDING_UNDO', 'SENDING', 'SCHEDULED', 'DRAFT'].includes(statusUpper)) {
    return true;
  }

  const catUpper = String(email.category || '').trim().toUpperCase();
  if (['SENT', 'OUTBOX', 'DRAFT', 'DRAFTS', 'SCHEDULED', 'OUTGOING'].includes(catUpper)) {
    return true;
  }

  return false;
};

export const isExcludedFromImportant = (email, userOrEmail = null) => {
  if (!email || typeof email !== 'object') return true;

  if (isOutgoingEmailForImportant(email, userOrEmail)) {
    return true;
  }

  // Only received Inbox emails are eligible for Important; exclude Trash, Spam, Archive, Snoozed, and all non-Inbox folders
  const rawFolder = String(email.folderName || '').trim();
  if (rawFolder) {
    const normFolder = normalizeFolderName(rawFolder, email);
    if (normFolder !== 'inbox' && normFolder !== 'important' && normFolder !== 'all-inbox' && normFolder !== 'allinbox' && normFolder !== 'unread') {
      return true;
    }
  }

  if (
    email.isTrash === true ||
    email.isDeleted === true ||
    email.deleted === true ||
    email.isSpam === true ||
    email.spam === true ||
    email.isArchive === true ||
    email.archived === true ||
    email.isSnoozed === true ||
    email.snoozed === true
  ) {
    return true;
  }

  const cat = String(email.category || '').trim().toUpperCase();
  if (cat === 'SPAM' || cat === 'TRASH' || cat === 'JUNK') {
    return true;
  }

  return false;
};

export const isEligibleForImportantOption = (email, userOrEmail = null, folder = '') => {
  if (!email || typeof email !== 'object') return false;

  if (isExcludedFromImportant(email, userOrEmail)) {
    return false;
  }

  const nonInboxFolders = ['sent', 'draft', 'scheduled', 'outbox', 'trash', 'spam', 'archive', 'snoozed'];
  const normViewFolder = folder ? normalizeFolderName(folder, email) : '';
  if (normViewFolder && nonInboxFolders.includes(normViewFolder)) {
    return false;
  }

  // Require received Inbox classification (either explicit INBOX/Important/Unread metadata or absent folderName in non-excluded folder)
  if (email.folderName) {
    const normEmailFolder = normalizeFolderName(email.folderName, email);
    if (!['inbox', 'important', 'all-inbox', 'allinbox', 'unread'].includes(normEmailFolder)) {
      return false;
    }
  }

  return true;
};

export const getStoredImportantIds = (userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  const ids = new Set();
  try {
    const raw = localStorage.getItem(getUserKey(STORAGE_KEY_IDS, emailStr));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (id !== undefined && id !== null && String(id).trim()) {
            ids.add(String(id).trim());
          }
        });
      }
    }
  } catch (err) {
    console.error('Failed to load important email IDs:', err);
  }
  return ids;
};

export const saveStoredImportantIds = (idsSet, userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  try {
    const arr = Array.from(idsSet || []);
    localStorage.setItem(getUserKey(STORAGE_KEY_IDS, emailStr), JSON.stringify(arr));
  } catch (err) {
    console.error('Failed to save important email IDs:', err);
  }
};

export const getManualImportantPreferences = (userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  try {
    const raw = localStorage.getItem(getUserKey(STORAGE_KEY_MANUAL, emailStr));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load manual important preferences:', err);
  }
  return {};
};

const saveManualImportantPreferences = (prefs, userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  try {
    localStorage.setItem(getUserKey(STORAGE_KEY_MANUAL, emailStr), JSON.stringify(prefs || {}));
  } catch (err) {
    console.error('Failed to save manual important preferences:', err);
  }
};

export const getManualImportantPreference = (uid, folder = '', email = null, userOrEmail = null) => {
  const prefs = getManualImportantPreferences(userOrEmail);
  const { keys } = getImportantLookupKeys(uid, folder, email);
  for (const key of keys) {
    if (typeof prefs[key] === 'boolean') {
      return prefs[key];
    }
  }
  return null;
};

export const setManualImportantPreference = (uid, folder = '', email = null, status = true, userOrEmail = null) => {
  const prefs = getManualImportantPreferences(userOrEmail);
  const { keys } = getImportantLookupKeys(uid, folder, email);
  const boolStatus = Boolean(status);
  keys.forEach((key) => {
    prefs[key] = boolStatus;
  });
  saveManualImportantPreferences(prefs, userOrEmail);

  const ids = getStoredImportantIds(userOrEmail);
  if (boolStatus && (!email || !isExcludedFromImportant(email, userOrEmail))) {
    keys.forEach((key) => ids.add(key));
  } else {
    keys.forEach((key) => ids.delete(key));
  }
  saveStoredImportantIds(ids, userOrEmail);

  if (email) {
    if (boolStatus && !isExcludedFromImportant(email, userOrEmail)) {
      saveStoredImportantEmail({ ...email, isImportant: true, important: true }, userOrEmail);
    } else {
      removeStoredImportantEmail(uid, userOrEmail, email);
    }
  }

  return prefs;
};

const emptyInteractions = () => ({ messages: {}, senders: {} });

export const getImportantInteractions = (userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  try {
    const raw = localStorage.getItem(getUserKey(STORAGE_KEY_INTERACTIONS, emailStr));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          messages: parsed.messages && typeof parsed.messages === 'object' ? parsed.messages : {},
          senders: parsed.senders && typeof parsed.senders === 'object' ? parsed.senders : {},
        };
      }
    }
  } catch (err) {
    console.error('Failed to load important interactions:', err);
  }
  return emptyInteractions();
};

const saveImportantInteractions = (data, userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  try {
    localStorage.setItem(getUserKey(STORAGE_KEY_INTERACTIONS, emailStr), JSON.stringify(data || emptyInteractions()));
  } catch (err) {
    console.error('Failed to save important interactions:', err);
  }
};

export const getInteractionCountsForEmail = (email, userOrEmail = null, folder = '') => {
  const threshold = getImportantOpenThreshold(userOrEmail);
  if (!email) {
    return { messageOpenCount: 0, senderOpenCount: 0, threshold, thresholdMet: false };
  }
  const interactions = getImportantInteractions(userOrEmail);
  const { keys } = getImportantLookupKeys(email.uid ?? email.id, folder || email.folderName, email);

  let messageOpenCount = 0;
  for (const key of keys) {
    const count = Number(interactions.messages?.[key]?.openCount || 0);
    if (count > messageOpenCount) {
      messageOpenCount = count;
    }
  }

  const senderEmail = getNormalizedSenderEmail(email);
  const accountAddresses = buildAccountAddressSet(userOrEmail);
  const senderOpenCount =
    senderEmail && !accountAddresses.has(senderEmail)
      ? Number(interactions.senders?.[senderEmail]?.openCount || 0)
      : 0;

  return {
    messageOpenCount,
    senderOpenCount,
    threshold,
    thresholdMet: messageOpenCount >= threshold || senderOpenCount >= threshold,
  };
};

export const recordGenuineEmailOpen = (email, userOrEmail = null, folder = '') => {
  const threshold = getImportantOpenThreshold(userOrEmail);
  if (!email || isExcludedFromImportant(email, userOrEmail)) {
    return {
      recorded: false,
      messageOpenCount: 0,
      senderOpenCount: 0,
      thresholdMet: false,
      becameImportant: false,
      isImportant: false,
    };
  }

  const { primaryKey, keys } = getImportantLookupKeys(email.uid ?? email.id, folder || email.folderName, email);
  if (!primaryKey) {
    return {
      recorded: false,
      messageOpenCount: 0,
      senderOpenCount: 0,
      thresholdMet: false,
      becameImportant: false,
      isImportant: false,
    };
  }

  const manualPref = getManualImportantPreference(email.uid ?? email.id, folder || email.folderName, email, userOrEmail);
  const interactions = getImportantInteractions(userOrEmail);
  const now = Date.now();

  let prevMsgCount = 0;
  let prevLastOpenedAt = 0;
  for (const key of keys) {
    const entry = interactions.messages?.[key];
    const count = Number(entry?.openCount || 0);
    const openedAt = Number(entry?.lastOpenedAt || 0);
    if (count > prevMsgCount) prevMsgCount = count;
    if (openedAt > prevLastOpenedAt) prevLastOpenedAt = openedAt;
  }

  const senderEmail = getNormalizedSenderEmail(email);
  const accountAddresses = buildAccountAddressSet(userOrEmail);
  const validSender = senderEmail && !accountAddresses.has(senderEmail) ? senderEmail : '';
  const prevSenderEntry = validSender ? interactions.senders?.[validSender] : null;
  const prevSenderCount = Number(prevSenderEntry?.openCount || 0);

  const wasThresholdMet = prevMsgCount >= threshold || prevSenderCount >= threshold;

  // Ignore duplicate rapid dispatches / React double-invocations for the same message within 250ms
  if (prevLastOpenedAt > 0 && now - prevLastOpenedAt < 250) {
    const isImportantNow = manualPref === false ? false : (manualPref === true || wasThresholdMet);
    return {
      recorded: false,
      messageOpenCount: prevMsgCount,
      senderOpenCount: prevSenderCount,
      thresholdMet: wasThresholdMet,
      becameImportant: false,
      isImportant: isImportantNow,
    };
  }

  const nextMsgCount = prevMsgCount + 1;
  keys.forEach((key) => {
    interactions.messages[key] = {
      openCount: nextMsgCount,
      lastOpenedAt: now,
      senderEmail: validSender || undefined,
    };
  });

  let nextSenderCount = prevSenderCount;
  if (validSender) {
    nextSenderCount = prevSenderCount + 1;
    const prevMsgKeys = Array.isArray(prevSenderEntry?.messageKeys) ? prevSenderEntry.messageKeys : [];
    const nextMsgKeys = prevMsgKeys.includes(primaryKey) ? prevMsgKeys : [...prevMsgKeys, primaryKey].slice(-50);
    interactions.senders[validSender] = {
      openCount: nextSenderCount,
      messageKeys: nextMsgKeys,
      lastOpenedAt: now,
    };
  }

  saveImportantInteractions(interactions, userOrEmail);

  const isThresholdMet = nextMsgCount >= threshold || nextSenderCount >= threshold;
  const isImportantNow = manualPref === false ? false : (manualPref === true || isThresholdMet);
  const becameImportant = manualPref !== false && !wasThresholdMet && isThresholdMet;

  if (isImportantNow) {
    saveStoredImportantEmail({ ...email, isImportant: true, important: true }, userOrEmail);
  }

  return {
    recorded: true,
    messageOpenCount: nextMsgCount,
    senderOpenCount: nextSenderCount,
    thresholdMet: isThresholdMet,
    becameImportant,
    isImportant: isImportantNow,
  };
};

export const getStoredImportantEmailsMap = (userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  const map = new Map();
  try {
    const raw = localStorage.getItem(getUserKey(STORAGE_KEY_EMAILS, emailStr));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.entries(parsed).forEach(([k, v]) => {
          if (v && typeof v === 'object') {
            map.set(k, v);
          }
        });
      }
    }
  } catch (err) {
    console.error('Failed to load stored important emails:', err);
  }
  return map;
};

const saveStoredImportantEmailsMap = (map, userOrEmail) => {
  const emailStr = resolveUserEmailString(userOrEmail);
  try {
    const obj = {};
    map.forEach((v, k) => {
      obj[k] = v;
    });
    localStorage.setItem(getUserKey(STORAGE_KEY_EMAILS, emailStr), JSON.stringify(obj));
  } catch (err) {
    console.error('Failed to save stored important emails:', err);
  }
};

export const saveStoredImportantEmail = (email, userOrEmail) => {
  if (!email || isExcludedFromImportant(email, userOrEmail)) return;
  const { primaryKey } = getImportantLookupKeys(email.uid ?? email.id, email.folderName, email);
  if (!primaryKey) return;
  const map = getStoredImportantEmailsMap(userOrEmail);
  map.set(primaryKey, { ...email, isImportant: true, important: true });
  saveStoredImportantEmailsMap(map, userOrEmail);
};

export const updateStoredImportantEmailReadState = (uid, isRead, userOrEmail, email = null) => {
  if (email && isExcludedFromImportant(email, userOrEmail)) return;
  const targetFolder = normalizeFolderName(email?.folderName || 'inbox', email);
  const { keys } = getImportantLookupKeys(uid, email?.folderName || '', email);
  const uidStr = String(uid ?? email?.uid ?? email?.id ?? '').trim();
  const map = getStoredImportantEmailsMap(userOrEmail);
  if (map.size === 0) return;
  let changed = false;
  const boolRead = Boolean(isRead);

  keys.forEach((k) => {
    if (k === uidStr) return; // Require midKey or folderUidKey here to avoid cross-folder UID collision
    if (map.has(k)) {
      const existing = map.get(k);
      if (existing && (existing.isRead !== boolRead || existing.read !== boolRead)) {
        map.set(k, { ...existing, isRead: boolRead, read: boolRead });
        changed = true;
      }
    }
  });

  if (uidStr) {
    const targetMid = getNormalizedMessageId(email);
    for (const [k, item] of map.entries()) {
      const itemUid = String(item?.uid ?? item?.id ?? '').trim();
      const itemMid = getNormalizedMessageId(item);
      const itemFolder = normalizeFolderName(item?.folderName || 'inbox', item);
      const midMatches = targetMid && itemMid && targetMid === itemMid;
      const sameFolderUidMatch = itemUid === uidStr && itemFolder === targetFolder;
      if (midMatches || sameFolderUidMatch) {
        if (item.isRead !== boolRead || item.read !== boolRead) {
          map.set(k, { ...item, isRead: boolRead, read: boolRead });
          changed = true;
        }
      }
    }
  }

  if (changed) {
    saveStoredImportantEmailsMap(map, userOrEmail);
  }
};

export const removeStoredImportantEmail = (uid, userOrEmail, email = null) => {
  const { keys } = getImportantLookupKeys(uid, email?.folderName || '', email);
  if (keys.length === 0) return;
  const map = getStoredImportantEmailsMap(userOrEmail);
  let changed = false;
  const targetFolder = normalizeFolderName(email?.folderName || 'inbox', email);
  const uidStr = String(uid ?? email?.uid ?? email?.id ?? '').trim();
  keys.forEach((k) => {
    if (k === uidStr && email && targetFolder !== 'inbox') return;
    if (map.delete(k)) changed = true;
  });
  if (uidStr) {
    const targetMid = getNormalizedMessageId(email);
    for (const [k, item] of map.entries()) {
      const itemUid = String(item?.uid ?? item?.id ?? '').trim();
      const itemMid = getNormalizedMessageId(item);
      const itemFolder = normalizeFolderName(item?.folderName || 'inbox', item);
      const midMatches = targetMid && itemMid && targetMid === itemMid;
      const sameFolderUidMatch = itemUid === uidStr && (!email || itemFolder === targetFolder);
      if (midMatches || sameFolderUidMatch) {
        map.delete(k);
        changed = true;
      }
    }
  }
  if (changed) {
    saveStoredImportantEmailsMap(map, userOrEmail);
  }
};

export const isEmailClassifiedImportant = (uid, folder = '', email = null, userOrEmail = null, importantIdsSet = null) => {
  if (email && isExcludedFromImportant(email, userOrEmail)) {
    return false;
  }

  const manualPref = getManualImportantPreference(uid, folder, email, userOrEmail);
  if (manualPref === false) {
    return false;
  }
  if (manualPref === true) {
    return true;
  }

  if (email) {
    const { thresholdMet } = getInteractionCountsForEmail(email, userOrEmail, folder);
    if (thresholdMet) {
      return true;
    }
  }

  if (importantIdsSet && importantIdsSet instanceof Set) {
    const normFolder = normalizeFolderName(folder || email?.folderName || 'inbox', email);
    const { midKey, folderUidKey, uidStr } = getImportantLookupKeys(uid, folder, email);
    if (midKey && importantIdsSet.has(midKey)) return true;
    if (folderUidKey && importantIdsSet.has(folderUidKey)) return true;
    if (uidStr && (normFolder === 'inbox' || normFolder === 'important') && importantIdsSet.has(uidStr)) {
      return true;
    }
  }

  return false;
};

export const isEmailIdImportant = (uid, folder = '', email = null, importantIdsSet = null, userOrEmail = null) => {
  return isEmailClassifiedImportant(uid, folder, email, userOrEmail, importantIdsSet);
};

/**
 * Builds the single shared, deduplicated, chronologically sorted (pinned-first) Important email list
 * used by both the Sidebar Important folder and the Inbox Important tab.
 */
export const buildSortedImportantEmailList = (
  emailsList,
  {
    user = null,
    isEmailImportant = null,
    isEmailImportantEligible = null,
    isEmailPinned = null,
    matchesDateFilter = null,
    viewFolder = 'important',
  } = {}
) => {
  if (!Array.isArray(emailsList) || emailsList.length === 0) return [];

  const visible = emailsList.filter((e) => {
    if (!e) return false;
    if (isExcludedFromImportant(e, user)) return false;
    if (typeof isEmailImportantEligible === 'function' && !isEmailImportantEligible(e, viewFolder)) {
      return false;
    }
    const isItemImp = typeof isEmailImportant === 'function'
      ? isEmailImportant(e.uid ?? e.id, e, e.folderName || viewFolder)
      : false;
    if (!isItemImp) return false;
    if (typeof matchesDateFilter === 'function' && !matchesDateFilter(e)) {
      return false;
    }
    return true;
  });

  const seenKeys = new Set();
  const uniqueEmails = [];
  visible.forEach((email) => {
    const uidStr = String(email.uid ?? email.id ?? '').trim();
    const mid = getNormalizedMessageId(email);
    const normFolder = normalizeFolderName(email.folderName || 'inbox', email);
    const dedupeKey = mid ? `mid:${mid}` : (uidStr ? `${normFolder}:${uidStr}` : '');
    if (!dedupeKey || !seenKeys.has(dedupeKey)) {
      if (dedupeKey) seenKeys.add(dedupeKey);
      uniqueEmails.push(email);
    }
  });

  const getTimestamp = (item) => {
    if (!item) return 0;
    const raw = item.receivedDate || item.sentDate || item.date || item.createdAt || item.timestamp;
    if (!raw) return 0;
    const t = new Date(raw).getTime();
    return Number.isNaN(t) ? 0 : t;
  };

  uniqueEmails.sort((a, b) => {
    const timeA = getTimestamp(a);
    const timeB = getTimestamp(b);
    if (timeA === 0 && timeB === 0) return 0;
    if (timeA === 0) return 1;
    if (timeB === 0) return -1;
    if (timeB !== timeA) return timeB - timeA;
    const uidA = Number(a.uid);
    const uidB = Number(b.uid);
    if (!Number.isNaN(uidA) && !Number.isNaN(uidB)) return uidB - uidA;
    return 0;
  });

  const pinned = [];
  const unpinned = [];
  uniqueEmails.forEach((email) => {
    const uid = email.uid ?? email.id;
    const isPinned = typeof isEmailPinned === 'function' ? isEmailPinned(uid, email) : false;
    if (isPinned) {
      pinned.push({ ...email, isPinned: true });
    } else {
      unpinned.push({ ...email, isPinned: false });
    }
  });

  return [...pinned, ...unpinned];
};
