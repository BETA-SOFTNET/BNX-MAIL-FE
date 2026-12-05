import { decodeDisplayContent } from "./encodingUtils";
import { parseTimestamp } from "./casboxDateUtils";
import { extractCasboxPlainText } from "./casboxHtmlUtils";

export const CASBOX_DATE_FILTER_OPTIONS = [
  { label: "All time", value: "ALL" },
  { label: "Today", value: "TODAY" },
  { label: "Yesterday", value: "YESTERDAY" },
  { label: "Last 7 days", value: "LAST_7_DAYS" },
  { label: "Last 30 days", value: "LAST_30_DAYS" },
  { label: "Custom range...", value: "CUSTOM" },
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

const toLocalDayBoundaryMs = (rawDate, isEndOfDay = false) => {
  if (!rawDate) return null;

  if (rawDate instanceof Date) {
    if (isNaN(rawDate.getTime())) return null;
    const d = new Date(
      rawDate.getFullYear(),
      rawDate.getMonth(),
      rawDate.getDate(),
      isEndOfDay ? 23 : 0,
      isEndOfDay ? 59 : 0,
      isEndOfDay ? 59 : 0,
      isEndOfDay ? 999 : 0
    );
    return d.getTime();
  }

  if (typeof rawDate === "string") {
    const trimmed = rawDate.trim();
    const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) {
      const d = new Date(
        Number(ymdMatch[1]),
        Number(ymdMatch[2]) - 1,
        Number(ymdMatch[3]),
        isEndOfDay ? 23 : 0,
        isEndOfDay ? 59 : 0,
        isEndOfDay ? 59 : 0,
        isEndOfDay ? 999 : 0
      );
      return isNaN(d.getTime()) ? null : d.getTime();
    }
  }

  const parsed = new Date(rawDate);
  if (isNaN(parsed.getTime())) return null;
  const d = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
    isEndOfDay ? 23 : 0,
    isEndOfDay ? 59 : 0,
    isEndOfDay ? 59 : 0,
    isEndOfDay ? 999 : 0
  );
  return d.getTime();
};

/**
 * Matches a Casbox message against local calendar-day date filters:
 * - ALL: all messages
 * - TODAY: current local calendar day (00:00:00.000 - 23:59:59.999)
 * - YESTERDAY: previous local calendar day
 * - LAST_7_DAYS: today and previous 6 local calendar days
 * - LAST_30_DAYS: today and previous 29 local calendar days
 * - CUSTOM: inclusive local calendar-day range [startDate, endDate]
 */
export const matchesCasboxDateFilter = (
  msg,
  dateFilter = "ALL",
  customRange = null,
  nowMs = Date.now()
) => {
  if (!dateFilter || dateFilter === "ALL") {
    return true;
  }

  const parsedTs = parseTimestamp(msg?.timestamp ?? msg?.createdAt ?? msg?.sentDate ?? msg?.date);
  const msgTime = parsedTs ? parsedTs.getTime() : 0;
  if (!msgTime || isNaN(msgTime) || msgTime === 0) {
    return false;
  }

  const now = new Date(nowMs);
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  const todayStartMs = new Date(y, m, d, 0, 0, 0, 0).getTime();
  const todayEndMs = new Date(y, m, d, 23, 59, 59, 999).getTime();

  if (dateFilter === "TODAY") {
    return msgTime >= todayStartMs && msgTime <= todayEndMs;
  }

  if (dateFilter === "YESTERDAY") {
    const yStartMs = new Date(y, m, d - 1, 0, 0, 0, 0).getTime();
    const yEndMs = new Date(y, m, d - 1, 23, 59, 59, 999).getTime();
    return msgTime >= yStartMs && msgTime <= yEndMs;
  }

  if (dateFilter === "LAST_7_DAYS") {
    const start7Ms = new Date(y, m, d - 6, 0, 0, 0, 0).getTime();
    return msgTime >= start7Ms && msgTime <= todayEndMs;
  }

  if (dateFilter === "LAST_30_DAYS") {
    const start30Ms = new Date(y, m, d - 29, 0, 0, 0, 0).getTime();
    return msgTime >= start30Ms && msgTime <= todayEndMs;
  }

  if (dateFilter === "CUSTOM") {
    if (!customRange || (!customRange.startDate && !customRange.endDate)) {
      return true;
    }
    const rawStart = customRange.startDate || customRange.endDate;
    const rawEnd = customRange.endDate || customRange.startDate;
    let startMs = toLocalDayBoundaryMs(rawStart, false);
    let endMs = toLocalDayBoundaryMs(rawEnd, true);

    if (startMs === null && endMs === null) return true;
    if (startMs !== null && endMs !== null && startMs > endMs) {
      startMs = toLocalDayBoundaryMs(rawEnd, false);
      endMs = toLocalDayBoundaryMs(rawStart, true);
    }

    if (startMs !== null && msgTime < startMs) return false;
    if (endMs !== null && msgTime > endMs) return false;
    return true;
  }

  return true;
};

const collectContactStrings = (msg, currentUser, contactAliases = {}, connections = []) => {
  const fields = [];
  const candidates = [
    msg?.senderEmail,
    msg?.sender,
    msg?.senderUsername,
    msg?.senderDisplayName,
    msg?.receiverEmail,
    msg?.receiver,
    msg?.receiverUsername,
    msg?.receiverDisplayName,
    msg?.customName,
    msg?.contactDisplayName,
    msg?.contactUsername,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) fields.push(c.trim());
  }

  const isSent = isCasboxMessageSent(msg, currentUser);
  const otherRaw = isSent ? (msg?.receiverEmail || msg?.receiver) : (msg?.senderEmail || msg?.sender);
  const otherNorm = normalizeEmail(otherRaw);
  const otherLocal = otherNorm.includes("@") ? otherNorm.split("@")[0] : otherNorm;

  if (contactAliases && otherNorm) {
    if (contactAliases[otherNorm]) fields.push(contactAliases[otherNorm]);
    if (otherLocal && contactAliases[otherLocal]) fields.push(contactAliases[otherLocal]);
    if (msg?.contactUserId && contactAliases[String(msg.contactUserId)]) {
      fields.push(contactAliases[String(msg.contactUserId)]);
    }
  }

  if (Array.isArray(connections) && otherNorm) {
    for (const conn of connections) {
      const cEmail = normalizeEmail(conn?.contactEmail || conn?.email);
      const cUser = normalizeEmail(conn?.contactUsername || conn?.username);
      if (
        (cEmail && (cEmail === otherNorm || (cEmail.includes("@") ? cEmail.split("@")[0] : cEmail) === otherLocal)) ||
        (cUser && (cUser === otherNorm || cUser === otherLocal))
      ) {
        if (conn.contactDisplayName) fields.push(conn.contactDisplayName);
        if (conn.contactUsername) fields.push(conn.contactUsername);
        if (conn.contactEmail) fields.push(conn.contactEmail);
      }
    }
  }

  return fields.map((s) => s.toLowerCase());
};

export const matchesCasboxKeyword = (
  msg,
  searchQuery = "",
  { currentUser = null, contactAliases = {}, connections = [] } = {}
) => {
  const q = String(searchQuery || "").trim().toLowerCase();
  if (!q) return true;
  if (!msg) return false;

  const subject = getCasboxCleanSubject(msg).toLowerCase();
  if (subject && subject.includes(q)) return true;

  const body = getCasboxCleanBodyText(msg).toLowerCase();
  if (body && body.includes(q)) return true;

  const partyFields = collectContactStrings(msg, currentUser, contactAliases, connections);
  if (partyFields.some((val) => val.includes(q))) return true;

  const attachments = parseCasboxAttachments(msg.attachmentsJson, msg.attachments);
  if (
    attachments.some((att) => {
      const name = typeof att === "string" ? att : att?.fileName || att?.name || "";
      return String(name).toLowerCase().includes(q);
    })
  ) {
    return true;
  }

  return false;
};

export const matchesCasboxSearchAndDate = (
  msg,
  {
    searchQuery = "",
    dateFilter = "ALL",
    customDateRange = null,
    currentUser = null,
    contactAliases = {},
    connections = [],
    nowMs = Date.now(),
  } = {}
) => {
  if (!msg) return false;
  if (!matchesCasboxDateFilter(msg, dateFilter, customDateRange, nowMs)) return false;
  return matchesCasboxKeyword(msg, searchQuery, { currentUser, contactAliases, connections });
};

export const getCasboxCanonicalMessageKey = (msg) => {
  if (!msg) return "";
  const id = msg.id !== undefined && msg.id !== null ? msg.id : msg.uid;
  if (id !== undefined && id !== null && id !== "") {
    return `id:${String(id)}`;
  }
  return `fb:${msg.timestamp || ""}-${msg.senderEmail || msg.sender || ""}-${msg.receiverEmail || msg.receiver || ""}-${msg.body || ""}`;
};
