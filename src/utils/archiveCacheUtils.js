/**
 * Pure state and cache helpers for optimistic email archiving and rollback in MailContext.
 */

export const ARCHIVE_SUPPRESSION_TTL_MS = 30000;

const ALL_MAIL_FOLDERS = new Set(["all-mail", "allmail"]);
const ARCHIVE_FOLDERS = new Set(["archive"]);

export const parseArchiveTargetUid = (rawUid) => {
  if (rawUid === null || rawUid === undefined) return "";
  const str = String(rawUid).trim();
  if (!str) return "";
  if (str.includes("__")) {
    return str.split("__")[0].trim();
  }
  return str;
};

export const normalizeFolderKey = (folder) => (folder || "inbox").trim().toLowerCase();

export const shouldKeepInFolderAfterArchive = (folderKey) => {
  const key = normalizeFolderKey(folderKey);
  return ALL_MAIL_FOLDERS.has(key) || ARCHIVE_FOLDERS.has(key);
};

export const matchesEmailIdentity = (emailObj, targetUid, targetMsgId = null, { matchByMessageId = true } = {}) => {
  if (!emailObj) return false;
  const cleanUid = parseArchiveTargetUid(targetUid);
  if (cleanUid) {
    if (emailObj.uid !== undefined && emailObj.uid !== null && String(emailObj.uid) === cleanUid) {
      return true;
    }
    if (emailObj.id !== undefined && emailObj.id !== null && String(emailObj.id) === cleanUid) {
      return true;
    }
  }
  if (matchByMessageId && targetMsgId && emailObj.messageId) {
    return String(emailObj.messageId).trim() === String(targetMsgId).trim();
  }
  return false;
};

export const buildArchivedEmailCopy = (emailObj, fallbackUid = null) => {
  if (!emailObj || typeof emailObj !== "object") {
    return { uid: fallbackUid, folderName: "Archive" };
  }
  return {
    ...emailObj,
    folderName: "Archive",
  };
};

export const applyOptimisticArchiveToList = (list, { uid, messageId = null, currentFolderKey }) => {
  if (!Array.isArray(list)) return { nextList: [], removedEntries: [] };
  const cleanUid = parseArchiveTargetUid(uid);
  const fKey = normalizeFolderKey(currentFolderKey);
  const keepInView = shouldKeepInFolderAfterArchive(fKey);
  const matchMsgId = fKey === "sent" || fKey === "inbox" || ALL_MAIL_FOLDERS.has(fKey) || ARCHIVE_FOLDERS.has(fKey);

  if (keepInView) {
    const nextList = list.map((m) =>
      matchesEmailIdentity(m, cleanUid, messageId, { matchByMessageId: matchMsgId })
        ? buildArchivedEmailCopy(m, cleanUid)
        : m
    );
    return { nextList, removedEntries: [] };
  }

  const nextList = [];
  const removedEntries = [];
  list.forEach((m, index) => {
    if (matchesEmailIdentity(m, cleanUid, messageId, { matchByMessageId: matchMsgId })) {
      removedEntries.push({ item: m, index });
    } else {
      nextList.push(m);
    }
  });

  return { nextList, removedEntries };
};

export const restoreArchivedEntriesToList = (list, entries) => {
  if (!Array.isArray(entries) || entries.length === 0) return Array.isArray(list) ? list : [];
  const next = Array.isArray(list) ? [...list] : [];
  const sorted = [...entries].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

  for (const entry of sorted) {
    if (!entry?.item) continue;
    const targetUid = entry.item.uid ?? entry.item.id;
    const alreadyExists = next.some((m) =>
      matchesEmailIdentity(m, targetUid, entry.item.messageId, { matchByMessageId: true })
    );
    if (alreadyExists) continue;
    const insertAt = Math.max(0, Math.min(typeof entry.index === "number" ? entry.index : next.length, next.length));
    next.splice(insertAt, 0, entry.item);
  }
  return next;
};

export const mergeArchivedEntriesIntoArchiveList = (archiveList, archivedItems) => {
  const base = Array.isArray(archiveList) ? [...archiveList] : [];
  const seenUids = new Set();
  const seenMsgIds = new Set();

  const dedupedBase = base.filter((m) => {
    const u = m?.uid ?? m?.id;
    const msgId = m?.messageId ? String(m.messageId).trim() : "";
    if (msgId) {
      if (seenMsgIds.has(msgId)) return false;
      seenMsgIds.add(msgId);
    }
    if (u !== undefined && u !== null && String(u) !== "") {
      const s = String(u);
      if (seenUids.has(s)) return false;
      seenUids.add(s);
    }
    return true;
  });

  const additions = [];
  for (const raw of archivedItems || []) {
    if (!raw || typeof raw !== "object") continue;
    const copy = buildArchivedEmailCopy(raw);
    const u = copy.uid ?? copy.id;
    const msgId = copy.messageId ? String(copy.messageId).trim() : "";
    const exists =
      (u !== undefined && u !== null && seenUids.has(String(u))) ||
      (msgId && seenMsgIds.has(msgId));

    if (!exists) {
      if (u !== undefined && u !== null && String(u) !== "") seenUids.add(String(u));
      if (msgId) seenMsgIds.add(msgId);
      additions.push(copy);
    }
  }

  return [...additions, ...dedupedBase];
};

export const removeFromListByIdentity = (list, { uid, messageId = null }) => {
  if (!Array.isArray(list)) return [];
  const cleanUid = parseArchiveTargetUid(uid);
  return list.filter((m) => !matchesEmailIdentity(m, cleanUid, messageId, { matchByMessageId: true }));
};

export const pruneExpiredSuppressionEntries = (map, now = Date.now(), ttlMs = ARCHIVE_SUPPRESSION_TTL_MS) => {
  if (!(map instanceof Map)) return;
  for (const [key, entry] of map.entries()) {
    if (!entry || now - (entry.timestamp || 0) > ttlMs) {
      map.delete(key);
    }
  }
};

export const shouldSuppressEmailInFolder = (emailObj, folderKey, recentlyArchivedMap, now = Date.now()) => {
  if (!emailObj || !(recentlyArchivedMap instanceof Map) || recentlyArchivedMap.size === 0) {
    return false;
  }
  const fKey = normalizeFolderKey(folderKey);
  if (ARCHIVE_FOLDERS.has(fKey) || ALL_MAIL_FOLDERS.has(fKey)) {
    return false;
  }

  pruneExpiredSuppressionEntries(recentlyArchivedMap, now);
  const uidStr = emailObj.uid !== undefined && emailObj.uid !== null ? String(emailObj.uid) : "";
  const idStr = emailObj.id !== undefined && emailObj.id !== null ? String(emailObj.id) : "";
  const msgIdStr = emailObj.messageId ? String(emailObj.messageId).trim() : "";

  for (const entry of recentlyArchivedMap.values()) {
    const entryUid = parseArchiveTargetUid(entry.uid);
    const sameSource = !entry.sourceFolder || normalizeFolderKey(entry.sourceFolder) === fKey;

    // Exact UID/ID match suppresses stale responses from the archived item's source/virtual folders
    if (entryUid && ((uidStr && uidStr === entryUid) || (idStr && idStr === entryUid))) {
      // If archived from Sent, don't suppress an Inbox copy that happens to have a different folderName unless same source
      const itemFolder = normalizeFolderKey(emailObj.folderName || fKey);
      if (sameSource || itemFolder === normalizeFolderKey(entry.sourceFolder)) {
        return true;
      }
      if (["starred", "important", "unread", "all-inbox", "allinbox"].includes(fKey) || fKey.startsWith("label-")) {
        return true;
      }
    }

    // Same-folder Message-ID match prevents localStorage self-sent or legacy copies from resurrecting
    if (sameSource && msgIdStr && entry.messageId && String(entry.messageId).trim() === msgIdStr) {
      return true;
    }
  }

  return false;
};
