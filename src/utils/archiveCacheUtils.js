/**
 * Pure state, identity, origin-metadata, and cache reconciliation helpers
 * for optimistic email archiving and restoring in MailContext.
 */

export const ARCHIVE_SUPPRESSION_TTL_MS = 30000;

const ALL_MAIL_FOLDERS = new Set(["all-mail", "allmail"]);
const ARCHIVE_FOLDERS = new Set(["archive"]);
const VIRTUAL_FOLDERS = new Set(["starred", "important", "unread", "all-inbox", "allinbox", "all-mail", "allmail", "archive"]);

export const parseArchiveTargetUid = (rawUid) => {
  if (rawUid === null || rawUid === undefined) return "";
  if (typeof rawUid === "object") {
    const nested = rawUid.uid ?? rawUid.id ?? "";
    return nested === rawUid ? "" : parseArchiveTargetUid(nested);
  }
  const str = String(rawUid).trim();
  if (!str || str === "[object Object]") return "";
  if (str.includes("__")) {
    return str.split("__")[0].trim();
  }
  return str;
};

export const normalizeFolderKey = (folder) => (folder || "inbox").trim().toLowerCase();

export const normalizeMessageId = (messageId) => {
  if (!messageId || typeof messageId !== "string") return "";
  return messageId.trim().toLowerCase();
};

export const extractEmailAddressesSimple = (rawField) => {
  if (!rawField || typeof rawField !== "string") return [];
  const matches = rawField.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  return matches ? matches.map((a) => a.trim().toLowerCase()) : [];
};

export const getEmailTimestampMs = (emailObj) => {
  if (!emailObj) return 0;
  const raw = emailObj.date || emailObj.sentDate || emailObj.receivedDate || emailObj.createdAt || emailObj.updatedAt;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
};

export const getEmailFingerprint = (emailObj) => {
  if (!emailObj || typeof emailObj !== "object") return "";
  const from = (emailObj.senderEmail || emailObj.from || "").trim().toLowerCase();
  const subject = (emailObj.subject || "").trim().toLowerCase();
  const ms = getEmailTimestampMs(emailObj);
  if (!from && !subject) return "";
  // 1-second resolution avoids minor serializer precision differences while keeping distinct messages separate
  const bucket = ms ? Math.floor(ms / 1000) : 0;
  return `fp:${from}|${subject}|${bucket}`;
};

export const getStableEmailKey = (emailObj, fallbackUid = null) => {
  const msgId = normalizeMessageId(emailObj?.messageId);
  if (msgId) return `msg:${msgId}`;
  const fp = getEmailFingerprint(emailObj);
  if (fp) return fp;
  const uid = parseArchiveTargetUid(emailObj?.uid ?? emailObj?.id ?? fallbackUid);
  return uid ? `uid:${uid}` : "";
};

export const shouldKeepInFolderAfterArchive = (folderKey) => {
  const key = normalizeFolderKey(folderKey);
  return ALL_MAIL_FOLDERS.has(key) || ARCHIVE_FOLDERS.has(key);
};

export const matchesEmailIdentity = (
  emailObj,
  targetUid,
  targetMsgId = null,
  { matchByMessageId = true, targetFingerprint = "" } = {}
) => {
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
  const cleanTargetMsgId = normalizeMessageId(targetMsgId);
  const objMsgId = normalizeMessageId(emailObj.messageId);
  if (matchByMessageId && cleanTargetMsgId && objMsgId && objMsgId === cleanTargetMsgId) {
    return true;
  }
  if (targetFingerprint && !objMsgId) {
    const objFp = getEmailFingerprint(emailObj);
    if (objFp && objFp === targetFingerprint) {
      return true;
    }
  }
  return false;
};

export const normalizeRestoreOriginFolder = (rawFolder) => {
  if (!rawFolder || typeof rawFolder !== "string" || !rawFolder.trim()) return null;
  const key = normalizeFolderKey(rawFolder);
  if (key === "sent") return "sent";
  if (key === "draft" || key === "drafts") return "draft";
  if (key === "inbox" || key === "all-inbox" || key === "allinbox" || key === "unread") return "inbox";
  if (VIRTUAL_FOLDERS.has(key) || key.startsWith("label-") || key === "trash" || key === "spam" || key === "snoozed") {
    return null;
  }
  return null;
};

export const toCanonicalFolderName = (folderKey) => {
  const key = normalizeFolderKey(folderKey);
  if (key === "sent") return "Sent";
  if (key === "draft" || key === "drafts") return "Drafts";
  if (key === "archive") return "Archive";
  if (key === "trash") return "Trash";
  if (key === "spam") return "Spam";
  if (key === "snoozed") return "Snoozed";
  return "INBOX";
};

export const isEmailSenderInSet = (emailObj, knownAddressesSet) => {
  if (!emailObj || !(knownAddressesSet instanceof Set) || knownAddressesSet.size === 0) return false;
  const senderAddrs = [
    ...extractEmailAddressesSimple(emailObj.senderEmail),
    ...extractEmailAddressesSimple(emailObj.from)
  ];
  return senderAddrs.some((addr) => knownAddressesSet.has(addr));
};

export const resolveRestoreDestinationFolder = (emailObj, originRecord = null, knownAddressesSet = null) => {
  if (emailObj?.isDraft === true || emailObj?.draft === true) {
    return "draft";
  }
  const recordedOrigin = normalizeRestoreOriginFolder(originRecord?.originalFolder);
  if (recordedOrigin) {
    return recordedOrigin;
  }
  if (isEmailSenderInSet(emailObj, knownAddressesSet)) {
    return "sent";
  }
  return "inbox";
};

export const buildArchivedEmailCopy = (emailObj, fallbackUid = null, { pendingReconcile = false } = {}) => {
  if (!emailObj || typeof emailObj !== "object") {
    return {
      uid: fallbackUid,
      folderName: "Archive",
      ...(pendingReconcile ? { _optimisticPendingUid: true } : {})
    };
  }
  const next = {
    ...emailObj,
    folderName: "Archive",
  };
  if (pendingReconcile) {
    next._optimisticPendingUid = true;
  } else {
    delete next._optimisticPendingUid;
  }
  return next;
};

export const buildRestoredEmailCopy = (
  emailObj,
  targetFolderKey = "inbox",
  resolvedUid = null,
  { pendingReconcile = false } = {}
) => {
  const destKey = normalizeRestoreOriginFolder(targetFolderKey) || "inbox";
  const folderName = toCanonicalFolderName(destKey);
  const isDraft = destKey === "draft";
  if (!emailObj || typeof emailObj !== "object") {
    return {
      uid: resolvedUid,
      id: resolvedUid,
      folderName,
      isDraft,
      draft: isDraft,
      ...(pendingReconcile ? { _optimisticPendingUid: true } : {})
    };
  }
  const next = {
    ...emailObj,
    folderName,
    isDraft,
    draft: isDraft,
  };
  if (resolvedUid !== null && resolvedUid !== undefined && String(resolvedUid) !== "") {
    next.uid = resolvedUid;
    next.id = resolvedUid;
  }
  if (pendingReconcile) {
    next._optimisticPendingUid = true;
  } else {
    delete next._optimisticPendingUid;
  }
  return next;
};

export const applyOptimisticArchiveToList = (
  list,
  { uid, messageId = null, fingerprint = "", currentFolderKey, forceRemove = false }
) => {
  if (!Array.isArray(list)) return { nextList: [], removedEntries: [] };
  const cleanUid = parseArchiveTargetUid(uid);
  const fKey = normalizeFolderKey(currentFolderKey);
  const keepInView = !forceRemove && shouldKeepInFolderAfterArchive(fKey);
  const matchMsgId =
    fKey === "sent" || fKey === "inbox" || ALL_MAIL_FOLDERS.has(fKey) || ARCHIVE_FOLDERS.has(fKey);

  if (keepInView) {
    const nextList = list.map((m) =>
      matchesEmailIdentity(m, cleanUid, messageId, { matchByMessageId: matchMsgId, targetFingerprint: fingerprint })
        ? buildArchivedEmailCopy(m, cleanUid)
        : m
    );
    return { nextList, removedEntries: [] };
  }

  const nextList = [];
  const removedEntries = [];
  list.forEach((m, index) => {
    if (matchesEmailIdentity(m, cleanUid, messageId, { matchByMessageId: matchMsgId, targetFingerprint: fingerprint })) {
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
    const targetFp = getEmailFingerprint(entry.item);
    const alreadyExists = next.some((m) =>
      matchesEmailIdentity(m, targetUid, entry.item.messageId, {
        matchByMessageId: true,
        targetFingerprint: targetFp
      })
    );
    if (alreadyExists) continue;
    const insertAt = Math.max(0, Math.min(typeof entry.index === "number" ? entry.index : next.length, next.length));
    next.splice(insertAt, 0, entry.item);
  }
  return next;
};

const deduplicateFolderList = (items) => {
  const seenUids = new Set();
  const seenMsgIds = new Set();

  return items.filter((m) => {
    if (!m || typeof m !== "object") return false;
    const u = m.uid ?? m.id;
    const msgId = normalizeMessageId(m.messageId);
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
};

export const mergeArchivedEntriesIntoArchiveList = (archiveList, archivedItems) => {
  const base = Array.isArray(archiveList) ? [...archiveList] : [];
  const incoming = [];
  for (const raw of archivedItems || []) {
    if (!raw || typeof raw !== "object") continue;
    incoming.push(buildArchivedEmailCopy(raw, null, { pendingReconcile: Boolean(raw._optimisticPendingUid) }));
  }

  // Incoming optimistic/new items take precedence over older placeholders if duplicate identity exists
  const combined = deduplicateFolderList([...incoming, ...base]);
  combined.sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
  return combined;
};

export const mergeRestoredEntriesIntoFolderList = (folderList, restoredItems, targetFolderKey = "inbox") => {
  const base = Array.isArray(folderList) ? [...folderList] : [];
  const incoming = [];
  for (const raw of restoredItems || []) {
    if (!raw || typeof raw !== "object") continue;
    incoming.push(
      buildRestoredEmailCopy(raw, targetFolderKey, raw.uid ?? raw.id ?? null, {
        pendingReconcile: Boolean(raw._optimisticPendingUid)
      })
    );
  }

  const combined = deduplicateFolderList([...incoming, ...base]);
  combined.sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
  return combined;
};

export const reconcileOptimisticItemWithServer = (list, matchCriteria, serverItem) => {
  if (!serverItem || typeof serverItem !== "object") return Array.isArray(list) ? list : [];
  const base = Array.isArray(list) ? [...list] : [];
  const cleanOldUid = parseArchiveTargetUid(matchCriteria?.uid);
  const oldMsgId = matchCriteria?.messageId || serverItem.messageId || null;
  const oldFp = matchCriteria?.fingerprint || getEmailFingerprint(serverItem);

  const serverUidStr = parseArchiveTargetUid(serverItem.uid ?? serverItem.id);
  let replaced = false;
  const updated = [];

  for (const item of base) {
    const matchesOld = matchesEmailIdentity(item, cleanOldUid, oldMsgId, {
      matchByMessageId: true,
      targetFingerprint: oldFp
    });
    const matchesNew = serverUidStr && matchesEmailIdentity(item, serverUidStr, serverItem.messageId, {
      matchByMessageId: true,
      targetFingerprint: oldFp
    });

    if (matchesOld || matchesNew) {
      if (!replaced) {
        const merged = {
          ...item,
          ...serverItem,
          uid: serverItem.uid ?? serverItem.id,
          id: serverItem.uid ?? serverItem.id,
          folderName: serverItem.folderName || item.folderName,
        };
        delete merged._optimisticPendingUid;
        updated.push(merged);
        replaced = true;
      }
      // Drop duplicate entries
    } else {
      updated.push(item);
    }
  }

  if (!replaced) {
    const cleanServer = { ...serverItem };
    delete cleanServer._optimisticPendingUid;
    updated.unshift(cleanServer);
  }

  updated.sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
  return deduplicateFolderList(updated);
};

export const removeFromListByIdentity = (list, { uid, messageId = null, fingerprint = "" }) => {
  if (!Array.isArray(list)) return [];
  const cleanUid = parseArchiveTargetUid(uid);
  return list.filter(
    (m) =>
      !matchesEmailIdentity(m, cleanUid, messageId, {
        matchByMessageId: true,
        targetFingerprint: fingerprint
      })
  );
};

export const pruneExpiredSuppressionEntries = (map, now = Date.now(), ttlMs = ARCHIVE_SUPPRESSION_TTL_MS) => {
  if (!(map instanceof Map)) return;
  for (const [key, entry] of map.entries()) {
    if (!entry || now - (entry.timestamp || 0) > ttlMs) {
      map.delete(key);
    }
  }
};

export const shouldSuppressEmailInFolder = (emailObj, folderKey, suppressionMap, now = Date.now()) => {
  if (!emailObj || !(suppressionMap instanceof Map) || suppressionMap.size === 0) {
    return false;
  }
  const fKey = normalizeFolderKey(folderKey);
  if (ARCHIVE_FOLDERS.has(fKey) || ALL_MAIL_FOLDERS.has(fKey)) {
    return false;
  }

  pruneExpiredSuppressionEntries(suppressionMap, now);
  const uidStr = emailObj.uid !== undefined && emailObj.uid !== null ? String(emailObj.uid) : "";
  const idStr = emailObj.id !== undefined && emailObj.id !== null ? String(emailObj.id) : "";
  const msgIdStr = normalizeMessageId(emailObj.messageId);
  const objFp = !msgIdStr ? getEmailFingerprint(emailObj) : "";

  for (const entry of suppressionMap.values()) {
    const entryUid = parseArchiveTargetUid(entry.uid);
    const entrySource = entry.sourceFolder ? normalizeFolderKey(entry.sourceFolder) : "";
    const sameSource = !entrySource || entrySource === fKey;

    // Exact UID/ID match suppresses stale responses from the item's source/virtual folders
    if (entryUid && ((uidStr && uidStr === entryUid) || (idStr && idStr === entryUid))) {
      const itemFolder = normalizeFolderKey(emailObj.folderName || fKey);
      if (sameSource || (entrySource && itemFolder === entrySource)) {
        return true;
      }
      if (["starred", "important", "unread", "all-inbox", "allinbox"].includes(fKey) || fKey.startsWith("label-")) {
        return true;
      }
    }

    // Same-folder Message-ID (or header fingerprint) match blocks stale server / self-sent resurrections across UID shifts
    if (sameSource && msgIdStr && entry.messageId && normalizeMessageId(entry.messageId) === msgIdStr) {
      return true;
    }
    if (sameSource && !msgIdStr && objFp && entry.fingerprint && entry.fingerprint === objFp) {
      return true;
    }
  }

  return false;
};
