import { decodeDisplayContent } from "./encodingUtils";
import { parseTimestamp } from "./casboxDateUtils";
import { extractCasboxPlainText } from "./casboxHtmlUtils";

export const DEFAULT_CASBOX_FILTERS = {
  from: "",
  to: "",
  subject: "",
  keywords: "",
  datePreset: "ALL", // "ALL" | "TODAY" | "YESTERDAY" | "LAST_7_DAYS" | "LAST_30_DAYS" | "CUSTOM"
  startDate: "",
  endDate: "",
  hasAttachments: false,
  sent: false,
  received: false,
  read: false,
  unread: false,
};

export const CASBOX_DATE_PRESETS = [
  { value: "ALL", label: "All time" },
  { value: "TODAY", label: "Today" },
  { value: "YESTERDAY", label: "Yesterday" },
  { value: "LAST_7_DAYS", label: "Last 7 days" },
  { value: "LAST_30_DAYS", label: "Last 30 days" },
  { value: "CUSTOM", label: "Custom date / range" },
];

const normalizeEmail = (val) => {
  if (!val) return "";
  return String(val).trim().toLowerCase();
};

export const isCurrentUserAddress = (emailOrUsername, user) => {
  if (!emailOrUsername) return false;
  const n = normalizeEmail(emailOrUsername);
  if (!n) return false;
  const nHasAt = n.includes("@");
  const nLocal = nHasAt ? n.split("@")[0] : n;

  const userObj = typeof user === "object" && user !== null ? user : null;
  const uEmail = normalizeEmail(userObj?.email || (typeof user === "string" ? user : ""));
  const uEmailHasAt = uEmail.includes("@");
  const uEmailLocal = uEmailHasAt ? uEmail.split("@")[0] : uEmail;

  const uName = normalizeEmail(userObj?.username || "");
  const uNameHasAt = uName.includes("@");
  const uNameLocal = uNameHasAt ? uName.split("@")[0] : uName;

  if (uEmail) {
    if (n === uEmail) return true;
    if ((!nHasAt || !uEmailHasAt) && nLocal === uEmailLocal) return true;
  }

  if (uName) {
    if (n === uName) return true;
    if ((!nHasAt || !uNameHasAt) && nLocal === uNameLocal) return true;
  }

  return false;
};

export const isCasboxMessageSent = (msg, currentUser) => {
  if (!msg) return false;
  const sender = msg.senderEmail || msg.sender || "";
  return Boolean(
    msg.direction === "SENT" ||
      msg.isSent === true ||
      (msg.direction !== "RECEIVED" &&
        msg.isSent !== false &&
        isCurrentUserAddress(sender, currentUser))
  );
};

export const parseCasboxAttachments = (attachmentsJson, attachments) => {
  if (Array.isArray(attachments) && attachments.length > 0) {
    return attachments;
  }
  if (!attachmentsJson) return [];
  if (Array.isArray(attachmentsJson)) return attachmentsJson;
  if (typeof attachmentsJson === "string" && attachmentsJson.trim()) {
    const trimmed = attachmentsJson.trim();
    if (trimmed === "null" || trimmed === "undefined" || trimmed === "[]") {
      return [];
    }
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

export const hasCasboxMessageAttachments = (msg) => {
  if (!msg) return false;
  if (msg.hasAttachments === true) return true;
  return parseCasboxAttachments(msg.attachmentsJson, msg.attachments).length > 0;
};

export const getCasboxCleanSubject = (msg) => {
  const rawSubject = typeof msg?.subject === "string" ? msg.subject.trim() : "";
  if (!rawSubject) return "";
  const cleanRaw = rawSubject.replace(/^\[(Combine|Combined|Messages)\]\s*/i, "").trim();
  if (!cleanRaw) return "";
  const lower = cleanRaw.toLowerCase();
  if (lower === "null" || lower === "undefined") return "";
  return decodeDisplayContent(cleanRaw);
};

export const getCasboxCleanBodyText = (msg) => {
  const raw = msg?.body ?? msg?.content ?? "";
  if (typeof raw !== "string" || !raw.trim()) return "";
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "null" || lower === "undefined") return "";

  let text = trimmed;
  if (text.startsWith("[Replying to ")) {
    const replyEnd = text.indexOf("]\n");
    if (replyEnd !== -1) {
      text = text.substring(replyEnd + 2);
    }
  }
  if (text.startsWith("[Forwarded")) {
    const fwdEnd = text.indexOf("]\n");
    if (fwdEnd !== -1) {
      text = text.substring(fwdEnd + 2);
    }
  }

  return extractCasboxPlainText(decodeDisplayContent(text)) || "";
};

export const isCasboxMessageUnread = (msg, currentUser, readMessageIds = null) => {
  if (!msg) return false;
  if (isCasboxMessageSent(msg, currentUser)) return false;

  const rec = msg.receiverEmail || msg.receiver;
  if (rec && !isCurrentUserAddress(rec, currentUser)) return false;

  const id = msg.id !== undefined && msg.id !== null ? msg.id : msg.uid;
  if (id !== undefined && id !== null && readMessageIds) {
    if (readMessageIds.has(id) || readMessageIds.has(String(id))) {
      return false;
    }
  }

  if (msg.isRead === true || msg.read === true || msg.isRead === "true" || msg.read === "true") {
    return false;
  }

  const status = String(msg.status || "").trim().toUpperCase();
  if (status === "SEEN" || status === "READ") {
    return false;
  }

  return true;
};

const parseLocalDateBounds = (yyyyMmDd, isEndOfDay = false) => {
  if (!yyyyMmDd || typeof yyyyMmDd !== "string") return null;
  const trimmed = yyyyMmDd.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const d = isEndOfDay
      ? new Date(year, month, day, 23, 59, 59, 999)
      : new Date(year, month, day, 0, 0, 0, 0);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  const d = new Date(trimmed);
  if (isNaN(d.getTime())) return null;
  if (isEndOfDay) {
    d.setHours(23, 59, 59, 999);
  } else {
    d.setHours(0, 0, 0, 0);
  }
  return d.getTime();
};

export const matchesCasboxDateFilter = (msg, filters, nowMs = Date.now()) => {
  if (!filters) return true;
  const hasCustomDates = Boolean(String(filters.startDate || "").trim() || String(filters.endDate || "").trim());
  const preset = filters.datePreset || "ALL";

  if (preset === "ALL" && !hasCustomDates) {
    return true;
  }

  const parsedDate = parseTimestamp(msg?.timestamp ?? msg?.createdAt ?? msg?.sentDate ?? msg?.date);
  const msgTime = parsedDate ? parsedDate.getTime() : 0;
  if (!msgTime || isNaN(msgTime) || msgTime === 0) {
    return false;
  }

  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const nowDate = new Date(nowMs);
  const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 0, 0, 0, 0).getTime();
  const todayEnd = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 23, 59, 59, 999).getTime();
  const yesterdayStart = todayStart - ONE_DAY_MS;

  if (preset === "TODAY") {
    return msgTime >= todayStart && msgTime <= todayEnd;
  }

  if (preset === "YESTERDAY") {
    return msgTime >= yesterdayStart && msgTime < todayStart;
  }

  if (preset === "LAST_7_DAYS") {
    return msgTime >= nowMs - 7 * ONE_DAY_MS && msgTime <= todayEnd;
  }

  if (preset === "LAST_30_DAYS") {
    return msgTime >= nowMs - 30 * ONE_DAY_MS && msgTime <= todayEnd;
  }

  if (preset === "CUSTOM" || hasCustomDates) {
    const rawStart = String(filters.startDate || "").trim();
    const rawEnd = String(filters.endDate || "").trim();
    if (!rawStart && !rawEnd) return true;

    const effectiveStartStr = rawStart || rawEnd;
    const effectiveEndStr = rawEnd || rawStart;

    let startMs = parseLocalDateBounds(effectiveStartStr, false);
    let endMs = parseLocalDateBounds(effectiveEndStr, true);

    if (startMs === null && endMs === null) return true;
    if (startMs !== null && endMs !== null && startMs > endMs) {
      // Swap dates cleanly if user selected end before start
      const swappedStart = parseLocalDateBounds(effectiveEndStr, false);
      const swappedEnd = parseLocalDateBounds(effectiveStartStr, true);
      startMs = swappedStart;
      endMs = swappedEnd;
    }

    if (startMs !== null && msgTime < startMs) return false;
    if (endMs !== null && msgTime > endMs) return false;
    return true;
  }

  return true;
};

export const normalizeCasboxFilters = (rawFilters = {}) => ({
  ...DEFAULT_CASBOX_FILTERS,
  ...rawFilters,
  from: typeof rawFilters.from === "string" ? rawFilters.from : "",
  to: typeof rawFilters.to === "string" ? rawFilters.to : "",
  subject: typeof rawFilters.subject === "string" ? rawFilters.subject : "",
  keywords: typeof rawFilters.keywords === "string" ? rawFilters.keywords : "",
  datePreset: rawFilters.datePreset || "ALL",
  startDate: typeof rawFilters.startDate === "string" ? rawFilters.startDate : "",
  endDate: typeof rawFilters.endDate === "string" ? rawFilters.endDate : "",
  hasAttachments: Boolean(rawFilters.hasAttachments),
  sent: Boolean(rawFilters.sent),
  received: Boolean(rawFilters.received),
  read: Boolean(rawFilters.read),
  unread: Boolean(rawFilters.unread),
});

export const hasActiveCasboxFilters = (filters) => {
  if (!filters) return false;
  return Boolean(
    String(filters.from || "").trim() ||
      String(filters.to || "").trim() ||
      String(filters.subject || "").trim() ||
      String(filters.keywords || "").trim() ||
      (filters.datePreset && filters.datePreset !== "ALL") ||
      String(filters.startDate || "").trim() ||
      String(filters.endDate || "").trim() ||
      filters.hasAttachments ||
      filters.sent ||
      filters.received ||
      filters.read ||
      filters.unread
  );
};

export const isCasboxSearchActive = (searchQuery, filters) =>
  Boolean(String(searchQuery || "").trim()) || hasActiveCasboxFilters(filters);

const collectPartySearchFields = (msg, partyRole, isSent, currentUser, contactAliases = {}, connections = []) => {
  const fields = [];
  const email = partyRole === "from" ? (msg?.senderEmail || msg?.sender || "") : (msg?.receiverEmail || msg?.receiver || "");
  const username = partyRole === "from" ? (msg?.senderUsername || "") : (msg?.receiverUsername || "");
  const displayName = partyRole === "from" ? (msg?.senderDisplayName || "") : (msg?.receiverDisplayName || "");

  if (email) {
    fields.push(email);
    if (email.includes("@")) fields.push(email.split("@")[0]);
  }
  if (username) fields.push(username);
  if (displayName) fields.push(displayName);

  const isPartyCurrentUser = (partyRole === "from" && isSent) || (partyRole === "to" && !isSent);
  if (isPartyCurrentUser && currentUser) {
    if (currentUser.email) fields.push(currentUser.email);
    if (currentUser.username) fields.push(currentUser.username);
    if (currentUser.name) fields.push(currentUser.name);
    if (currentUser.fullName) fields.push(currentUser.fullName);
  } else {
    if (msg?.customName) fields.push(msg.customName);
    if (msg?.contactDisplayName) fields.push(msg.contactDisplayName);
    if (msg?.contactUsername) fields.push(msg.contactUsername);

    const norm = normalizeEmail(email);
    const local = norm.includes("@") ? norm.split("@")[0] : norm;
    if (contactAliases) {
      if (norm && contactAliases[norm]) fields.push(contactAliases[norm]);
      if (local && contactAliases[local]) fields.push(contactAliases[local]);
      if (msg?.contactUserId && contactAliases[String(msg.contactUserId)]) {
        fields.push(contactAliases[String(msg.contactUserId)]);
      }
    }
    if (Array.isArray(connections) && norm) {
      for (const conn of connections) {
        const cEmail = normalizeEmail(conn?.contactEmail || conn?.email);
        const cUser = normalizeEmail(conn?.contactUsername || conn?.username);
        if (
          (cEmail && (cEmail === norm || (cEmail.includes("@") ? cEmail.split("@")[0] : cEmail) === local)) ||
          (cUser && (cUser === norm || cUser === local))
        ) {
          if (conn.contactDisplayName) fields.push(conn.contactDisplayName);
          if (conn.contactUsername) fields.push(conn.contactUsername);
          if (conn.contactEmail) fields.push(conn.contactEmail);
        }
      }
    }
  }

  return fields
    .filter((v) => typeof v === "string" && v.trim())
    .map((v) => v.trim().toLowerCase());
};

/**
 * Evaluates a Casbox message against searchQuery + all applied Casbox filters simultaneously.
 */
export const matchesCasboxMessage = (
  msg,
  {
    searchQuery = "",
    filters = DEFAULT_CASBOX_FILTERS,
    currentUser = null,
    contactAliases = {},
    connections = [],
    readMessageIds = null,
    isMessageUnreadFn = null,
    nowMs = Date.now(),
  } = {}
) => {
  if (!msg) return false;

  const q = String(searchQuery || "").trim().toLowerCase();
  const f = filters || DEFAULT_CASBOX_FILTERS;
  const isSent = isCasboxMessageSent(msg, currentUser);

  // 1. Direction filters (Sent / Received)
  if (f.sent && !f.received && !isSent) return false;
  if (f.received && !f.sent && isSent) return false;

  // 2. Read / Unread status filters
  const isUnread =
    typeof isMessageUnreadFn === "function"
      ? Boolean(isMessageUnreadFn(msg))
      : isCasboxMessageUnread(msg, currentUser, readMessageIds);
  const isRead = !isUnread;

  if (f.read && !f.unread && !isRead) return false;
  if (f.unread && !f.read && !isUnread) return false;

  // 3. Has attachments filter
  if (f.hasAttachments && !hasCasboxMessageAttachments(msg)) return false;

  // 4. Date filter (preset or selected date / range)
  if (!matchesCasboxDateFilter(msg, f, nowMs)) return false;

  // 5. From filter (sender name, alias, or email)
  const fromQuery = String(f.from || "").trim().toLowerCase();
  const fromFields = collectPartySearchFields(msg, "from", isSent, currentUser, contactAliases, connections);
  if (fromQuery && !fromFields.some((val) => val.includes(fromQuery))) {
    return false;
  }

  // 6. To filter (recipient name, alias, or email)
  const toQuery = String(f.to || "").trim().toLowerCase();
  const toFields = collectPartySearchFields(msg, "to", isSent, currentUser, contactAliases, connections);
  if (toQuery && !toFields.some((val) => val.includes(toQuery))) {
    return false;
  }

  // 7. Subject filter
  const cleanSubject = getCasboxCleanSubject(msg).toLowerCase();
  const rawSubject = typeof msg.subject === "string" ? decodeDisplayContent(msg.subject).toLowerCase() : "";
  const subjectQuery = String(f.subject || "").trim().toLowerCase();
  if (subjectQuery) {
    const cleanValid = cleanSubject && cleanSubject !== "null" && cleanSubject !== "undefined";
    const rawValid = rawSubject && rawSubject !== "null" && rawSubject !== "undefined";
    const matchesSubj =
      (cleanValid && cleanSubject.includes(subjectQuery)) ||
      (rawValid && rawSubject.includes(subjectQuery));
    if (!matchesSubj) return false;
  }

  // 8. Keywords filter (message content)
  const bodyText = getCasboxCleanBodyText(msg).toLowerCase();
  const keywordsQuery = String(f.keywords || "").trim().toLowerCase();
  if (keywordsQuery && !bodyText.includes(keywordsQuery)) {
    return false;
  }

  // 9. Global navbar search query (matches sender, recipient, subject, body content, or attachment file names)
  if (q) {
    const attachments = parseCasboxAttachments(msg.attachmentsJson, msg.attachments);
    const attachmentNames = attachments
      .map((a) => (typeof a === "string" ? a : a?.fileName || a?.name || ""))
      .filter(Boolean)
      .map((n) => String(n).toLowerCase());

    const matchesGlobal =
      fromFields.some((val) => val.includes(q)) ||
      toFields.some((val) => val.includes(q)) ||
      (cleanSubject && cleanSubject.includes(q)) ||
      bodyText.includes(q) ||
      attachmentNames.some((n) => n.includes(q));

    if (!matchesGlobal) return false;
  }

  return true;
};

export const getCasboxCanonicalMessageKey = (msg) => {
  if (!msg) return "";
  const id = msg.id !== undefined && msg.id !== null ? msg.id : msg.uid;
  if (id !== undefined && id !== null && id !== "") {
    return `id:${String(id)}`;
  }
  return `fb:${msg.timestamp || ""}-${msg.senderEmail || msg.sender || ""}-${msg.receiverEmail || msg.receiver || ""}-${msg.body || ""}`;
};
