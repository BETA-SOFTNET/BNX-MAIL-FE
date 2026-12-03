/**
 * Utility for deduplicating emails in the BNXmail All Mail view.
 */

const VIRTUAL_FOLDER_NAMES = new Set([
  'starred',
  'important',
  'unread',
  'allmail',
  'allinbox',
]);

/**
 * Normalizes a message ID by trimming, lowercasing, and stripping surrounding angle brackets.
 */
export const normalizeMessageId = (mid) => {
  if (!mid || typeof mid !== 'string') return '';
  return mid.trim().toLowerCase().replace(/^<|>$/g, '');
};

const getRawMessageId = (email) =>
  email?.messageId || email?.['message-id'] || email?.['message-ID'] || email?.msgId || '';

const isVirtualFolder = (folderLower) => {
  const norm = (folderLower || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return VIRTUAL_FOLDER_NAMES.has(norm) || (folderLower || '').toLowerCase().startsWith('label-');
};

const mergeLabelLists = (existingLabels, incomingLabels) => {
  const combined = [...(Array.isArray(existingLabels) ? existingLabels : []), ...(Array.isArray(incomingLabels) ? incomingLabels : [])];
  if (combined.length === 0) return Array.isArray(existingLabels) ? existingLabels : incomingLabels;

  const result = [];
  const seen = new Set();
  for (const lbl of combined) {
    if (!lbl) continue;
    const key = typeof lbl === 'object'
      ? (lbl.id !== undefined && lbl.id !== null ? `id:${String(lbl.id)}` : `name:${String(lbl.name || '').trim().toLowerCase()}`)
      : `str:${String(lbl).trim().toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(lbl);
    }
  }
  return result;
};

/**
 * Deduplicates a list of emails for the All Mail view.
 *
 * Requirements satisfied:
 * 1. Includes Inbox, Sent, Drafts, Spam, Snoozed, Archive, Starred, Important, Scheduled, and Custom Labels; excludes only Trash.
 * 2. Identifies duplicates using canonical RFC 5322 Message-ID and folder-scoped UID / ID.
 * 3. Strictly preserves different emails from the same sender or with identical subject/content.
 * 4. Merges metadata (read/unread, starred, important, labels, attachments, original timestamps) without overwriting real folder ownership with virtual labels.
 */
export const deduplicateAllMailEmails = (emailsList) => {
  if (!Array.isArray(emailsList) || emailsList.length === 0) return [];

  const seenMessageIds = new Map(); // mid -> index in result
  const seenFolderUids = new Map(); // `${normFolder}_${uid}` -> index in result
  const seenUids = new Map();       // uid -> index in result (only for snoozed originalUid matching)
  const seenIdentities = new Map(); // exact signature -> index in result
  const result = [];

  for (const email of emailsList) {
    if (!email) continue;

    // Exclude ONLY Trash / Deleted emails; Spam MUST remain included in All Mail
    const folder = (email.folderName || '').toLowerCase();
    if (folder === 'trash' || folder === 'deleted' || email.isTrash === true || email.deleted === true || email.isDeleted === true) {
      continue;
    }

    const rawMid = getRawMessageId(email);
    const mid = normalizeMessageId(rawMid);

    const rawUid = email.uid ?? email.id;
    const uidStr = (rawUid !== undefined && rawUid !== null && String(rawUid).trim() !== '')
      ? String(rawUid).trim()
      : '';

    const origUid = (email.originalUid !== undefined && email.originalUid !== null && String(email.originalUid).trim() !== '')
      ? String(email.originalUid).trim()
      : '';

    const normFolder = folder.replace(/[^a-z0-9]/g, '');

    let isDuplicate = false;
    let matchedIndex = -1;

    // 1. Primary check: Normalized Message-ID (canonical RFC 5322 identifier)
    if (mid && seenMessageIds.has(mid)) {
      isDuplicate = true;
      matchedIndex = seenMessageIds.get(mid);
    }

    // 2. Secondary check: UID within the same mailbox folder
    if (!isDuplicate && uidStr && normFolder) {
      const folderUidKey = `${normFolder}_${uidStr}`;
      if (seenFolderUids.has(folderUidKey)) {
        isDuplicate = true;
        matchedIndex = seenFolderUids.get(folderUidKey);
      }
    }

    // 3. Cross-folder check: Snoozed originalUid matching ONLY when Message-IDs do not conflict
    //    and either originalUid is explicitly set or sender/subject match a message without Message-ID.
    if (!isDuplicate) {
      const targetUid = origUid || (!mid ? uidStr : '');
      if (targetUid && seenUids.has(targetUid)) {
        const existing = result[seenUids.get(targetUid)];
        const existingMid = normalizeMessageId(getRawMessageId(existing));
        const existingFolder = (existing?.folderName || '').toLowerCase();
        const midConflicts = Boolean(mid && existingMid && mid !== existingMid);
        if (!midConflicts && (folder === 'snoozed' || existingFolder === 'snoozed')) {
          const subjA = (email.subject || '').trim().toLowerCase();
          const subjB = (existing?.subject || '').trim().toLowerCase();
          const subjectsMatch = !subjA || !subjB || subjA === subjB;
          if (origUid || (!mid && !existingMid && subjectsMatch)) {
            isDuplicate = true;
            matchedIndex = seenUids.get(targetUid);
          }
        }
      }
    }

    // 4. Strict fallback check ONLY when neither Message-ID nor UID exists:
    // Requires identical sender, recipient, subject, exact timestamp, and snippet.
    if (!isDuplicate && !mid && !uidStr) {
      const sender = (email.from || email.senderEmail || '').trim().toLowerCase();
      const recipient = (email.to || email.recipientEmail || '').trim().toLowerCase();
      const subject = (email.subject || '').trim().toLowerCase();
      const rawDate = email.receivedDate || email.sentDate || email.date || email.scheduledAt || email.createdAt || email.timestamp;
      const timestamp = rawDate ? new Date(rawDate).getTime() : 0;
      const snippet = (email.body || email.htmlBody || email.snippet || '').slice(0, 50).trim().toLowerCase();

      if (timestamp && (subject || snippet)) {
        const identityKey = `${sender}__${recipient}__${subject}__${timestamp}__${snippet}`;
        if (seenIdentities.has(identityKey)) {
          isDuplicate = true;
          matchedIndex = seenIdentities.get(identityKey);
        } else {
          seenIdentities.set(identityKey, result.length);
        }
      }
    }

    if (isDuplicate && matchedIndex >= 0 && matchedIndex < result.length) {
      const existing = result[matchedIndex];
      const existingFolder = (existing.folderName || '').toLowerCase();
      const preferExistingOrigin = !isVirtualFolder(existingFolder) && isVirtualFolder(folder);

      const isRead = Boolean(existing.isRead || existing.read || email.isRead || email.read);
      const isStarred = Boolean(existing.starred || existing.isStarred || email.starred || email.isStarred);
      const isImportant = Boolean(existing.important || existing.isImportant || email.important || email.isImportant);
      const isSpam = Boolean(existing.isSpam || existing.spam || email.isSpam || email.spam || existingFolder === 'spam' || folder === 'spam');
      const hasAttachments = Boolean(
        existing.hasAttachments ||
        email.hasAttachments ||
        (existing.attachments?.length > 0) ||
        (email.attachments?.length > 0)
      );

      result[matchedIndex] = {
        ...existing,
        ...email,
        uid: preferExistingOrigin ? existing.uid : (email.uid ?? existing.uid),
        id: preferExistingOrigin ? existing.id : (email.id ?? existing.id),
        folderName: preferExistingOrigin ? existing.folderName : (email.folderName || existing.folderName),
        body: email.body || existing.body,
        htmlBody: email.htmlBody || existing.htmlBody,
        attachments: (email.attachments && email.attachments.length > 0) ? email.attachments : existing.attachments,
        attachmentsJson: email.attachmentsJson || existing.attachmentsJson,
        labels: mergeLabelLists(existing.labels, email.labels),
        hasAttachments,
        isRead,
        read: isRead,
        starred: isStarred,
        isStarred,
        important: isImportant,
        isImportant,
        importanceScore: email.importanceScore ?? existing.importanceScore,
        isSpam,
        spam: isSpam,
        isSnoozed: Boolean(existing.isSnoozed || email.isSnoozed),
        wakeUpAt: existing.wakeUpAt || email.wakeUpAt,
        snoozedUntil: existing.snoozedUntil || email.snoozedUntil,
        date: existing.date || email.date,
        receivedDate: existing.receivedDate || email.receivedDate,
        sentDate: existing.sentDate || email.sentDate,
      };

      if (mid) seenMessageIds.set(mid, matchedIndex);
      if (uidStr) {
        if (normFolder) seenFolderUids.set(`${normFolder}_${uidStr}`, matchedIndex);
        seenUids.set(uidStr, matchedIndex);
      }
      if (origUid) seenUids.set(origUid, matchedIndex);
    } else {
      const nextIndex = result.length;
      if (mid) seenMessageIds.set(mid, nextIndex);
      if (uidStr) {
        if (normFolder) seenFolderUids.set(`${normFolder}_${uidStr}`, nextIndex);
        seenUids.set(uidStr, nextIndex);
      }
      if (origUid) seenUids.set(origUid, nextIndex);

      result.push(email);
    }
  }

  return result;
};
