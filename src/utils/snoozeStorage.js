/**
 * Utility for persisting and managing Snoozed Emails completely on the frontend.
 * Provides user-scoped persistence in localStorage, timezone-aware snooze scheduling,
 * expiration checks, active snooze filtering, and seamless synchronization between
 * Snoozed and Inbox views.
 */

const SNOOZE_STORAGE_KEY = 'bnx_snoozed_emails';

const normalizeSnoozeMsgId = (val) => (
  val ? String(val).replace(/^<|>$/g, '').trim().toLowerCase() : ''
);

const emitSnoozeStorageChange = () => {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('bnx_snoozed_changed'));
    } catch { }
  }
};

/**
 * Generates a clean user-scoped key for localStorage.
 */
export const getUserSnoozeKey = (userEmail) => {
  if (!userEmail) return SNOOZE_STORAGE_KEY;
  const clean = String(userEmail).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return `${SNOOZE_STORAGE_KEY}_${clean}`;
};

/**
 * Returns formatted local datetime string for <input type="datetime-local" />
 * Format: "YYYY-MM-DDTHH:mm" using the user's local timezone.
 */
export const getLocalDatetimeInputString = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

/**
 * Accurately parses a "YYYY-MM-DDTHH:mm" local datetime string into a JavaScript Date
 * strictly within the user's local timezone.
 */
export const parseLocalDatetimeString = (dtStr) => {
  if (!dtStr) return null;
  if (dtStr instanceof Date) return isNaN(dtStr.getTime()) ? null : dtStr;
  const parts = String(dtStr).split('T');
  if (parts.length === 2) {
    const [datePart, timePart] = parts;
    const [year, month, day] = datePart.split('-').map(Number);
    const [hour, min] = timePart.split(':').map(Number);
    if (!isNaN(year) && !isNaN(month) && !isNaN(day) && !isNaN(hour) && !isNaN(min)) {
      const d = new Date(year, month - 1, day, hour, min, 0, 0);
      return isNaN(d.getTime()) ? null : d;
    }
  }
  const fallback = new Date(dtStr);
  return isNaN(fallback.getTime()) ? null : fallback;
};

/**
 * Calculates standard snooze options relative to the user's current local date/time.
 * Options:
 * 1. Later Today (e.g. 6:00 PM today, or +3 hours if past 5:00 PM)
 * 2. Tomorrow (8:00 AM tomorrow)
 * 3. This Weekend (Saturday 8:00 AM)
 * 4. Next Week (Next Monday 8:00 AM)
 */
export const getSnoozeOptions = (baseDate = new Date()) => {
  const now = new Date(baseDate);

  // 1. Later today: stay strictly within the user's current local calendar day
  let laterToday = new Date(now);
  if (now.getHours() < 17) {
    laterToday.setHours(18, 0, 0, 0);
  } else {
    laterToday.setHours(now.getHours() + 3, 0, 0, 0);
    if (laterToday.toDateString() !== now.toDateString()) {
      const lateTodayCutoff = new Date(now);
      lateTodayCutoff.setHours(23, 30, 0, 0);
      if (lateTodayCutoff.getTime() > now.getTime() + 15 * 60 * 1000) {
        laterToday = lateTodayCutoff;
      } else {
        laterToday = null;
      }
    }
  }

  // 2. Tomorrow: 8:00 AM
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(8, 0, 0, 0);

  // 3. This weekend: Saturday 8:00 AM
  const thisWeekend = new Date(now);
  const currentDay = now.getDay();
  let daysToSaturday;
  if (currentDay === 6) {
    daysToSaturday = now.getHours() < 8 ? 0 : 7;
  } else if (currentDay === 0) {
    daysToSaturday = 6;
  } else {
    daysToSaturday = 6 - currentDay;
  }
  thisWeekend.setDate(now.getDate() + daysToSaturday);
  thisWeekend.setHours(8, 0, 0, 0);

  // 4. Next week: Next Monday 8:00 AM (never today even on Monday before 8 AM)
  const nextWeek = new Date(now);
  const daysToMonday = ((1 - currentDay + 7) % 7) || 7;
  nextWeek.setDate(now.getDate() + daysToMonday);
  nextWeek.setHours(8, 0, 0, 0);

  const formatDisplay = (d) => {
    const weekday = d.toLocaleDateString(undefined, { weekday: 'short' });
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${weekday}, ${hours}:${minutes} ${ampm}`;
  };

  const options = [];
  if (laterToday && laterToday.getTime() > now.getTime()) {
    options.push({
      id: "later_today",
      key: "later_today",
      label: "Later today",
      time: laterToday,
      date: laterToday,
      display: formatDisplay(laterToday),
    });
  }
  options.push(
    {
      id: "tomorrow",
      key: "tomorrow",
      label: "Tomorrow",
      time: tomorrow,
      date: tomorrow,
      display: formatDisplay(tomorrow),
    },
    {
      id: "this_weekend",
      key: "this_weekend",
      label: "This weekend",
      time: thisWeekend,
      date: thisWeekend,
      display: formatDisplay(thisWeekend),
    },
    {
      id: "next_week",
      key: "next_week",
      label: "Next week",
      time: nextWeek,
      date: nextWeek,
      display: formatDisplay(nextWeek),
    }
  );
  return options;
};

/**
 * Formats a scheduled snooze return date and time using the user's local timezone.
 * Examples: "Today, 6:00 PM", "Tomorrow, 8:00 AM", "Nov 8, 8:00 AM"
 */
export const formatSnoozeSchedule = (target) => {
  if (!target) return "";
  const d = new Date(target);
  if (isNaN(d.getTime())) return String(target);

  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow = d.toDateString() === tomorrow.toDateString();

  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (isToday) {
    return `Today, ${timeStr}`;
  }
  if (isTomorrow) {
    return `Tomorrow, ${timeStr}`;
  }

  const isThisYear = d.getFullYear() === now.getFullYear();
  const dateStr = d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(isThisYear ? {} : { year: 'numeric' })
  });

  return `${dateStr}, ${timeStr}`;
};

/**
 * Reads all stored snooze records from localStorage.
 */
export const getStoredSnoozedList = (userEmail) => {
  try {
    const userKey = getUserSnoozeKey(userEmail);
    const raw = localStorage.getItem(userKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Failed to read snoozed emails from localStorage:", err);
    return [];
  }
};

/**
 * Derives a canonical identity string for an email to detect duplicates across UID reassignments.
 */
export const getEmailCanonicalId = (email) => {
  if (!email) return '';
  const msgId = normalizeSnoozeMsgId(email.messageId);
  if (msgId) {
    return `msg:${msgId}`;
  }
  if (email.originalUid && String(email.originalUid).trim()) {
    return `uid:${String(email.originalUid).trim()}`;
  }
  const uid = email.uid ?? email.id;
  if (uid !== undefined && uid !== null && String(uid).trim() !== '') {
    return `uid:${String(uid).trim()}`;
  }
  const from = (email.from || email.senderEmail || '').trim().toLowerCase();
  const date = email.sentDate || email.receivedDate || email.date || email.createdAt || '';
  const subj = (email.subject || '').trim().toLowerCase();
  if (from || subj) {
    return `fp:${from}|${date}|${subj}`;
  }
  return '';
};

/**
 * Strictly deduplicates a list of emails by messageId, UID, originalUid, and canonical key.
 * Guarantees each email appears at most once.
 */
export const deduplicateSnoozedEmails = (emails = []) => {
  if (!Array.isArray(emails)) return [];
  const result = [];
  const seenKeys = new Set();

  for (const email of emails) {
    if (!email) continue;
    const msgId = normalizeSnoozeMsgId(email.messageId);
    const origUid = email.originalUid ? String(email.originalUid).trim() : '';
    const uid = (email.uid ?? email.id) !== undefined && (email.uid ?? email.id) !== null ? String(email.uid ?? email.id).trim() : '';
    const canon = getEmailCanonicalId(email);

    const isSeen = (
      (msgId && seenKeys.has(`msg:${msgId}`)) ||
      (origUid && seenKeys.has(`uid:${origUid}`)) ||
      (uid && seenKeys.has(`uid:${uid}`)) ||
      (canon && seenKeys.has(canon))
    );

    if (!isSeen) {
      if (msgId) seenKeys.add(`msg:${msgId}`);
      if (origUid) seenKeys.add(`uid:${origUid}`);
      if (uid) seenKeys.add(`uid:${uid}`);
      if (canon) seenKeys.add(canon);
      result.push(email);
    }
  }

  return result;
};

/**
 * Checks if an email is genuinely in active Snoozed status:
 * 1. Not in Trash, Spam, or Draft.
 * 2. Not marked unsnoozed or returned.
 * 3. Has an active scheduled wake-up time strictly in the future.
 */
const parseSnoozeTimestampMs = (rawWake) => {
  if (rawWake === null || rawWake === undefined) return NaN;
  if (typeof rawWake === 'number') {
    return rawWake < 10000000000 ? rawWake * 1000 : rawWake;
  }
  if (typeof rawWake === 'string') {
    const trimmed = rawWake.trim();
    if (!trimmed) return NaN;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      return num < 10000000000 ? num * 1000 : num;
    }
    if (trimmed.endsWith('Z') || trimmed.includes('+') || /-\d{2}:\d{2}$/.test(trimmed)) {
      return new Date(trimmed).getTime();
    }
    // Backend stores LocalDateTime created from ISO UTC strings without 'Z'
    const asUtc = new Date(`${trimmed}Z`).getTime();
    const asLocal = new Date(trimmed).getTime();
    const now = Date.now();
    if (!isNaN(asUtc) && asUtc > now) return asUtc;
    if (!isNaN(asLocal) && asLocal > now) return asLocal;
    if (!isNaN(asUtc)) return asUtc;
    return asLocal;
  }
  return new Date(rawWake).getTime();
};

export const isEmailCurrentlySnoozed = (email, userEmail) => {
  if (!email) return false;

  // 1. Exclude Trash, Spam, Drafts
  const folder = (email.folderName || '').toLowerCase();
  if (folder === 'trash' || email.isTrash || email.deleted || email.isDeleted) return false;
  if (folder === 'spam' || email.isSpam) return false;
  if (folder.includes('draft') || email.isDraft || email.draft) return false;

  // 2. Exclude if explicitly marked returned or unsnoozed
  if (isEmailReturnedOrUnsnoozed(email, userEmail)) return false;

  const now = Date.now();
  const uidStr = String(email.uid ?? email.id ?? '');
  const msgId = normalizeSnoozeMsgId(email.messageId);

  // 3. Check storage for active record
  const list = getStoredSnoozedList(userEmail);
  const stored = list.find(item => {
    if (uidStr && (String(item.uid) === uidStr || String(item.originalUid) === uidStr)) return true;
    if (msgId && normalizeSnoozeMsgId(item.messageId) === msgId) return true;
    if (item.subject && email.subject && item.subject.trim() === email.subject.trim()) {
      const itemSender = (item.from || '').toLowerCase();
      const emailSender = (email.from || email.senderEmail || '').toLowerCase();
      if (itemSender && emailSender && (itemSender.includes(emailSender) || emailSender.includes(itemSender))) {
        return true;
      }
    }
    return false;
  });

  if (stored) {
    if (stored.status !== 'snoozed') return false;
    return Boolean(stored.wakeUpTime && stored.wakeUpTime > now);
  }

  // 4. Check email object's own scheduled return timestamp (from API) or authoritative Snoozed folder membership
  const rawWake = email.wakeUpAt || email.snoozedUntil || email.snoozeUntil;
  if (rawWake) {
    const wakeTime = parseSnoozeTimestampMs(rawWake);
    if (!isNaN(wakeTime)) {
      return wakeTime > now;
    }
  }

  return folder === 'snoozed' || email.isSnoozed === true;
};

/**
 * Returns total count of unique currently snoozed emails for sidebar display.
 */
export const getActiveSnoozedCount = (userEmail) => {
  const activeRecords = getActiveSnoozedEmails(userEmail);
  const deduped = deduplicateSnoozedEmails(activeRecords.map(r => ({
    uid: r.uid,
    originalUid: r.originalUid,
    messageId: r.messageId,
    subject: r.subject,
    from: r.from,
    sentDate: r.sentDate,
    receivedDate: r.receivedDate
  })));
  return deduped.length;
};

/**
 * Saves or updates a snoozed email entry in localStorage.
 */
export const saveSnoozedEmail = (userEmail, { email, wakeUpAt, originalFolderName = 'INBOX' }) => {
  if (!email || !wakeUpAt) return null;
  const uid = String(email.uid ?? email.id ?? '');
  const wakeUpDate = new Date(wakeUpAt);
  const wakeUpTime = wakeUpDate.getTime();
  if (isNaN(wakeUpTime)) return null;

  const userKey = getUserSnoozeKey(userEmail);
  const existing = getStoredSnoozedList(userEmail);

  const messageId = email.messageId || '';
  const isRead = Boolean(email.isRead ?? email.read);

  const record = {
    uid,
    originalUid: email.originalUid || uid,
    messageId,
    subject: email.subject || '',
    from: email.from || email.senderEmail || '',
    to: email.to || email.recipientEmail || '',
    sentDate: email.sentDate || email.date || email.createdAt,
    receivedDate: email.receivedDate || email.createdAt,
    wakeUpAt: wakeUpDate.toISOString(),
    wakeUpTime,
    snoozedAt: new Date().toISOString(),
    originalFolderName: originalFolderName || email.folderName || 'INBOX',
    isRead,
    status: 'snoozed',
    emailData: {
      ...email,
      folderName: 'Snoozed',
      isSnoozed: true,
      wakeUpAt: wakeUpDate.toISOString(),
      snoozedUntil: wakeUpDate.toISOString(),
      snoozeUntil: wakeUpDate.toISOString(),
      originalFolderName: originalFolderName || email.folderName || 'INBOX',
      isRead,
      read: isRead,
    }
  };

  // Remove any previous record matching this email by UID, originalUid, messageId, or subject+sender
  const normMsgId = normalizeSnoozeMsgId(messageId);
  const filtered = existing.filter(item => {
    if (uid && (String(item.uid) === uid || String(item.originalUid) === uid)) return false;
    if (normMsgId && normalizeSnoozeMsgId(item.messageId) === normMsgId) return false;
    if (item.subject && email.subject && item.subject.trim() === email.subject.trim()) {
      const itemSender = (item.from || '').toLowerCase();
      const emailSender = (email.from || email.senderEmail || '').toLowerCase();
      if (itemSender && emailSender && (itemSender.includes(emailSender) || emailSender.includes(itemSender))) {
        return false;
      }
    }
    return true;
  });

  filtered.push(record);
  try {
    localStorage.setItem(userKey, JSON.stringify(filtered));
    emitSnoozeStorageChange();
  } catch (e) {
    console.error('Failed to save snoozed email to localStorage:', e);
  }

  return record;
};

/**
 * Updates persisted read/unread status inside snooze records without overwriting snooze schedule.
 */
export const updateSnoozedEmailReadState = (userEmail, identifier, isRead, messageId = '') => {
  if ((identifier === undefined || identifier === null || identifier === '') && !messageId) return;
  const strId = identifier !== undefined && identifier !== null ? String(identifier).trim() : '';
  const normMsgId = normalizeSnoozeMsgId(messageId || (strId.includes('@') ? strId : ''));
  const userKey = getUserSnoozeKey(userEmail);
  const list = getStoredSnoozedList(userEmail);
  if (!list.length) return;

  let changed = false;
  const updated = list.map(item => {
    const match = (
      (strId && (String(item.uid) === strId || String(item.originalUid) === strId)) ||
      (normMsgId && normalizeSnoozeMsgId(item.messageId) === normMsgId)
    );
    if (!match) return item;
    changed = true;
    const nextRead = Boolean(isRead);
    return {
      ...item,
      isRead: nextRead,
      emailData: item.emailData
        ? { ...item.emailData, isRead: nextRead, read: nextRead }
        : item.emailData
    };
  });

  if (changed) {
    try {
      localStorage.setItem(userKey, JSON.stringify(updated));
      emitSnoozeStorageChange();
    } catch (e) {}
  }
};

/**
 * Marks a snoozed email as unsnoozed: clears its snooze schedule metadata,
 * removes active snooze tracking from localStorage (without leaving permanent
 * exclusion filters), and returns the cleared snapshot for Inbox UI updates.
 */
export const markEmailUnsnoozed = (userEmail, identifier) => {
  if (!identifier && identifier !== 0) return null;
  const strId = String(identifier).trim();
  const normId = normalizeSnoozeMsgId(strId);
  const userKey = getUserSnoozeKey(userEmail);
  const list = getStoredSnoozedList(userEmail);

  let target = null;
  const remaining = [];
  for (const item of list) {
    const match = (
      String(item.uid) === strId ||
      String(item.originalUid) === strId ||
      (normId && normalizeSnoozeMsgId(item.messageId) === normId)
    );
    if (match) {
      const cleanedEmailData = item.emailData
        ? {
            ...item.emailData,
            folderName: item.originalFolderName || item.emailData.originalFolderName || 'INBOX',
            isSnoozed: false,
            wakeUpAt: null,
            snoozedUntil: null,
            snoozeUntil: null,
          }
        : item.emailData;
      target = {
        ...item,
        status: 'unsnoozed',
        wakeUpAt: null,
        wakeUpTime: null,
        unsnoozedAt: new Date().toISOString(),
        emailData: cleanedEmailData,
      };
    } else {
      remaining.push(item);
    }
  }

  if (target) {
    try {
      localStorage.setItem(userKey, JSON.stringify(remaining));
      emitSnoozeStorageChange();
    } catch (e) {}
  }

  return target;
};

/**
 * Marks a snoozed email as returned to Inbox.
 */
export const markEmailReturned = (userEmail, identifier) => {
  if (!identifier && identifier !== 0) return null;
  const strId = String(identifier).trim();
  const normId = normalizeSnoozeMsgId(strId);
  const userKey = getUserSnoozeKey(userEmail);
  const list = getStoredSnoozedList(userEmail);

  let target = null;
  const updated = list.map(item => {
    const match = (
      String(item.uid) === strId ||
      String(item.originalUid) === strId ||
      (normId && normalizeSnoozeMsgId(item.messageId) === normId)
    );
    if (match) {
      target = { ...item, status: 'returned', returnedAt: new Date().toISOString() };
      return target;
    }
    return item;
  });

  try {
    localStorage.setItem(userKey, JSON.stringify(updated));
    emitSnoozeStorageChange();
  } catch (e) {}

  return target;
};

/**
 * Removes an email completely from snooze records (e.g. deleted or moved to trash).
 */
export const removeSnoozedEmail = (userEmail, identifier) => {
  if (!identifier && identifier !== 0) return;
  const strId = String(identifier).trim();
  const normId = normalizeSnoozeMsgId(strId);
  const userKey = getUserSnoozeKey(userEmail);
  const list = getStoredSnoozedList(userEmail);

  const filtered = list.filter(item => {
    return !(
      String(item.uid) === strId ||
      String(item.originalUid) === strId ||
      (normId && normalizeSnoozeMsgId(item.messageId) === normId)
    );
  });

  try {
    localStorage.setItem(userKey, JSON.stringify(filtered));
    emitSnoozeStorageChange();
  } catch (e) {}
};

/**
 * Checks if an email is actively snoozed (wakeUpTime in future, status === 'snoozed').
 */
export const isEmailActivelySnoozed = (email, userEmail) => {
  return isEmailCurrentlySnoozed(email, userEmail);
};

/**
 * Checks if an email has already been returned or unsnoozed.
 */
export const isEmailReturnedOrUnsnoozed = (email, userEmail) => {
  if (!email) return false;
  const list = getStoredSnoozedList(userEmail);
  const uid = String(email.uid ?? email.id ?? '');
  const messageId = normalizeSnoozeMsgId(email.messageId);

  const found = list.find(item => {
    if (uid && (String(item.uid) === uid || String(item.originalUid) === uid)) return true;
    if (messageId && normalizeSnoozeMsgId(item.messageId) === messageId) return true;
    return false;
  });

  if (found) {
    if (found.status === 'returned') return true;
    if (found.wakeUpTime && found.wakeUpTime <= Date.now()) return true;
  }
  return false;
};

/**
 * Retrieves snooze metadata for an email (if exists in storage).
 */
export const getSnoozeMetadata = (email, userEmail) => {
  if (!email) return null;
  const list = getStoredSnoozedList(userEmail);
  const uid = String(email.uid ?? email.id ?? '');
  const messageId = normalizeSnoozeMsgId(email.messageId);

  return list.find(item => {
    if (uid && (String(item.uid) === uid || String(item.originalUid) === uid)) return true;
    if (messageId && normalizeSnoozeMsgId(item.messageId) === messageId) return true;
    return false;
  }) || null;
};

/**
 * Returns all active snoozed records (wakeUpTime > now).
 */
export const getActiveSnoozedEmails = (userEmail) => {
  const list = getStoredSnoozedList(userEmail);
  const now = Date.now();
  return list.filter(item => item.status === 'snoozed' && item.wakeUpTime > now);
};

/**
 * Returns all snoozed records that have reached their wake-up time (wakeUpTime <= now).
 */
export const getDueSnoozedEmails = (userEmail) => {
  const list = getStoredSnoozedList(userEmail);
  const now = Date.now();
  return list.filter(item => item.status === 'snoozed' && item.wakeUpTime <= now);
};

/**
 * Synchronizes the Snoozed folder view:
 * 1. Attaches stored wakeUpAt & schedule metadata to API emails.
 * 2. Filters out expired, unsnoozed, or returned emails.
 * 3. Incorporates active locally-snoozed emails awaiting backend IMAP sync.
 * 4. Deduplicates strictly by messageId or UID.
 * 5. Orders by scheduled return date/time ascending.
 */
/**
 * Reconciles locally cached snooze entries against authoritative server Snoozed list.
 * Keeps UIDs & read status accurate and drops stale records removed on other devices/tabs.
 */
export const reconcileSnoozedWithServer = (apiEmails = [], userEmail, options = {}) => {
  const { pruneMissing = false } = options || {};
  const userKey = getUserSnoozeKey(userEmail);
  const list = getStoredSnoozedList(userEmail);
  if (!list.length) return;

  const now = Date.now();
  const findMatch = (item) => {
    const iUid = String(item.uid ?? '');
    const iOrig = String(item.originalUid ?? '');
    const iMsgId = normalizeSnoozeMsgId(item.messageId);
    return (apiEmails || []).find(apiEmail => {
      if (!apiEmail) return false;
      const aUid = String(apiEmail.uid ?? apiEmail.id ?? '');
      const aMsgId = normalizeSnoozeMsgId(apiEmail.messageId);
      if (aUid && (aUid === iUid || aUid === iOrig)) return true;
      if (iMsgId && aMsgId && iMsgId === aMsgId) return true;
      if (item.subject && apiEmail.subject && item.subject.trim() === apiEmail.subject.trim()) {
        const iFrom = (item.from || '').toLowerCase();
        const aFrom = (apiEmail.from || apiEmail.senderEmail || '').toLowerCase();
        if (iFrom && aFrom && (iFrom.includes(aFrom) || aFrom.includes(iFrom))) return true;
      }
      return false;
    });
  };

  let changed = false;
  const nextList = [];
  for (const item of list) {
    const matched = findMatch(item);
    if (matched) {
      const apiUid = String(matched.uid ?? matched.id ?? item.uid ?? '');
      const apiRead = matched.isRead !== undefined ? Boolean(matched.isRead) : (matched.read !== undefined ? Boolean(matched.read) : item.isRead);
      const nextUid = apiUid || item.uid;
      if (nextUid !== item.uid || apiRead !== item.isRead) {
        changed = true;
        nextList.push({
          ...item,
          uid: nextUid,
          isRead: apiRead,
          emailData: item.emailData ? { ...item.emailData, uid: nextUid, isRead: apiRead, read: apiRead } : item.emailData
        });
      } else {
        nextList.push(item);
      }
    } else if (pruneMissing && item.status === 'snoozed') {
      const snoozedAtMs = item.snoozedAt ? new Date(item.snoozedAt).getTime() : 0;
      if (snoozedAtMs && (now - snoozedAtMs) < 15000) {
        nextList.push(item);
      } else {
        changed = true;
      }
    } else if (pruneMissing && item.status === 'returned') {
      const actionAtMs = new Date(item.returnedAt || 0).getTime();
      if (actionAtMs && (now - actionAtMs) < 120000) {
        nextList.push(item);
      } else {
        changed = true;
      }
    } else if (item.status === 'unsnoozed') {
      changed = true;
    } else {
      nextList.push(item);
    }
  }

  if (changed) {
    try {
      localStorage.setItem(userKey, JSON.stringify(nextList));
    } catch (e) {}
  }
};

export const syncSnoozedList = (apiEmails = [], userEmail, options = {}) => {
  const { includeLocalAdditions = true } = options || {};
  const list = getStoredSnoozedList(userEmail);
  const now = Date.now();

  const activeRecords = includeLocalAdditions
    ? list.filter(item => item.status === 'snoozed' && item.wakeUpTime > now)
    : [];
  const result = [];
  const matchedStoredKeys = new Set();

  // 1. Process API emails from backend
  (apiEmails || []).forEach(apiEmail => {
    if (!apiEmail) return;

    // Check if Trash, Spam, or Draft
    const folder = (apiEmail.folderName || '').toLowerCase();
    if (folder === 'trash' || apiEmail.isTrash || apiEmail.deleted || apiEmail.isDeleted) return;
    if (folder === 'spam' || apiEmail.isSpam) return;
    if (folder.includes('draft') || apiEmail.isDraft || apiEmail.draft) return;

    // Check if marked returned or unsnoozed
    if (isEmailReturnedOrUnsnoozed(apiEmail, userEmail)) return;

    const uidStr = String(apiEmail.uid ?? apiEmail.id ?? '');
    const msgId = normalizeSnoozeMsgId(apiEmail.messageId);

    // Match with storage
    const stored = list.find(item => {
      if (uidStr && (String(item.uid) === uidStr || String(item.originalUid) === uidStr)) return true;
      if (msgId && normalizeSnoozeMsgId(item.messageId) === msgId) return true;
      if (item.subject && apiEmail.subject && item.subject.trim() === apiEmail.subject.trim()) {
        const itemSender = (item.from || '').toLowerCase();
        const apiSender = (apiEmail.from || apiEmail.senderEmail || '').toLowerCase();
        if (itemSender && apiSender && (itemSender.includes(apiSender) || apiSender.includes(itemSender))) {
          return true;
        }
      }
      return false;
    });

    if (stored) {
      // If the email has expired or was unsnoozed/returned, DO NOT show in Snoozed
      if (stored.status !== 'snoozed' || stored.wakeUpTime <= now) {
        return;
      }
      if (stored.uid) matchedStoredKeys.add(String(stored.uid));
      if (stored.originalUid) matchedStoredKeys.add(String(stored.originalUid));
      if (stored.messageId) matchedStoredKeys.add(normalizeSnoozeMsgId(stored.messageId));
      if (uidStr) matchedStoredKeys.add(uidStr);
      if (msgId) matchedStoredKeys.add(msgId);

      const apiHasRead = apiEmail.isRead !== undefined || apiEmail.read !== undefined;
      const resolvedRead = apiHasRead
        ? Boolean(apiEmail.isRead ?? apiEmail.read)
        : (stored.isRead !== undefined ? Boolean(stored.isRead) : Boolean(stored.emailData?.isRead ?? stored.emailData?.read));
      const mergedLabels = Array.isArray(apiEmail.labels) && apiEmail.labels.length > 0
        ? apiEmail.labels
        : (stored.emailData?.labels || []);
      const merged = {
        ...stored.emailData,
        ...apiEmail,
        uid: apiEmail.uid || stored.uid,
        originalUid: stored.originalUid || stored.uid,
        labels: mergedLabels,
        isRead: resolvedRead,
        read: resolvedRead,
        wakeUpAt: stored.wakeUpAt,
        snoozedUntil: stored.wakeUpAt,
        snoozeUntil: stored.wakeUpAt,
        originalFolderName: apiEmail.originalFolderName || stored.originalFolderName || 'INBOX',
        isSnoozed: true,
        folderName: 'Snoozed',
      };
      result.push(merged);
    } else {
      // Email returned by authoritative IMAP Snoozed folder (e.g. fresh session / after logout-login)
      const rawWake = apiEmail.wakeUpAt || apiEmail.snoozedUntil || apiEmail.snoozeUntil;
      if (rawWake) {
        const parsed = parseSnoozeTimestampMs(rawWake);
        if (!isNaN(parsed) && parsed > now) {
          const isoWake = new Date(parsed).toISOString();
          result.push({
            ...apiEmail,
            wakeUpAt: isoWake,
            snoozedUntil: isoWake,
            snoozeUntil: isoWake,
            folderName: 'Snoozed',
            isSnoozed: true,
          });
        }
      } else {
        result.push({
          ...apiEmail,
          folderName: 'Snoozed',
          isSnoozed: true,
        });
      }
    }
  });

  // 2. Add active snoozed emails from storage not yet reflected in backend response
  activeRecords.forEach(stored => {
    const normStoredMsg = normalizeSnoozeMsgId(stored.messageId);
    const isAlreadyMatched = (
      (stored.uid && matchedStoredKeys.has(String(stored.uid))) ||
      (stored.originalUid && matchedStoredKeys.has(String(stored.originalUid))) ||
      (normStoredMsg && matchedStoredKeys.has(normStoredMsg))
    );
    if (!isAlreadyMatched) {
      if (stored.uid) matchedStoredKeys.add(String(stored.uid));
      if (stored.originalUid) matchedStoredKeys.add(String(stored.originalUid));
      if (normStoredMsg) matchedStoredKeys.add(normStoredMsg);
      result.push({
        ...stored.emailData,
        uid: stored.uid || stored.originalUid,
        originalUid: stored.originalUid || stored.uid,
        wakeUpAt: stored.wakeUpAt,
        snoozedUntil: stored.wakeUpAt,
        snoozeUntil: stored.wakeUpAt,
        originalFolderName: stored.originalFolderName || 'INBOX',
        folderName: 'Snoozed',
        isSnoozed: true,
      });
    }
  });

  // 3. Sort by scheduled wake-up time ascending (earliest to return first)
  result.sort((a, b) => {
    const timeA = a.wakeUpAt ? new Date(a.wakeUpAt).getTime() : 0;
    const timeB = b.wakeUpAt ? new Date(b.wakeUpAt).getTime() : 0;
    if (timeA && timeB) return timeA - timeB;
    if (timeA) return -1;
    if (timeB) return 1;
    return 0;
  });

  // 4. Strict ID-based deduplication
  return deduplicateSnoozedEmails(result);
};

/**
 * Synchronizes the Inbox view:
 * 1. Excludes any email actively snoozed (wakeUpTime > now).
 * 2. Seamlessly restores returned/unsnoozed emails with original read/unread status.
 * 3. Eliminates any duplicates.
 */
export const syncInboxList = (apiEmails = [], userEmail, options = {}) => {
  const { includeReturned = true } = options || {};
  const list = getStoredSnoozedList(userEmail);
  const now = Date.now();

  const seenDedupKeys = new Set();
  const result = [];

  // 1. Process API emails, filtering out actively snoozed ones
  (apiEmails || []).forEach(apiEmail => {
    if (!apiEmail) return;

    if (isEmailCurrentlySnoozed(apiEmail, userEmail)) {
      // Actively snoozed -> Exclude from Inbox!
      return;
    }

    const uidStr = String(apiEmail.uid ?? apiEmail.id ?? '');
    const msgId = normalizeSnoozeMsgId(apiEmail.messageId);
    const canon = getEmailCanonicalId(apiEmail);

    const isSeen = (
      (msgId && seenDedupKeys.has(`msg:${msgId}`)) ||
      (uidStr && seenDedupKeys.has(`uid:${uidStr}`)) ||
      (canon && seenDedupKeys.has(canon))
    );

    if (!isSeen) {
      if (msgId) seenDedupKeys.add(`msg:${msgId}`);
      if (uidStr) seenDedupKeys.add(`uid:${uidStr}`);
      if (canon) seenDedupKeys.add(canon);
      result.push(apiEmail);
    }
  });

  // 2. Re-insert recently returned or unsnoozed emails only on page 1 so older pages/deleted items are never polluted
  const RECENT_RETURN_WINDOW_MS = 120000;
  const returnedOrUnsnoozed = includeReturned ? list.filter(item => {
    if (item.status === 'snoozed' && item.wakeUpTime <= now) {
      return (now - item.wakeUpTime) <= RECENT_RETURN_WINDOW_MS;
    }
    if (item.status === 'returned' || item.status === 'unsnoozed') {
      const actionTs = new Date(item.returnedAt || item.unsnoozedAt || item.wakeUpAt || 0).getTime();
      return actionTs > 0 && (now - actionTs) <= RECENT_RETURN_WINDOW_MS;
    }
    return false;
  }) : [];

  returnedOrUnsnoozed.forEach(item => {
    const msgId = normalizeSnoozeMsgId(item.messageId);
    const origUid = item.originalUid ? String(item.originalUid).trim() : '';
    const uid = item.uid ? String(item.uid).trim() : '';

    const isSeen = (
      (msgId && seenDedupKeys.has(`msg:${msgId}`)) ||
      (origUid && seenDedupKeys.has(`uid:${origUid}`)) ||
      (uid && seenDedupKeys.has(`uid:${uid}`))
    );

    if (!isSeen) {
      if (msgId) seenDedupKeys.add(`msg:${msgId}`);
      if (origUid) seenDedupKeys.add(`uid:${origUid}`);
      if (uid) seenDedupKeys.add(`uid:${uid}`);
      const emailObj = item.emailData || {};
      const originalRead = item.isRead !== undefined ? item.isRead : Boolean(emailObj.isRead ?? emailObj.read);
      result.unshift({
        ...emailObj,
        uid: item.originalUid || item.uid,
        folderName: item.originalFolderName || 'INBOX',
        isRead: originalRead,
        read: originalRead,
        isSnoozed: false,
        snoozedUntil: null,
        wakeUpAt: null,
        snoozeUntil: null,
      });
    }
  });

  return result;
};
