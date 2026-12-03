import { parseActivityTimestamp, sortActivityLogs } from "./activityDateUtils.js";

/**
 * Parses a User-Agent string (with optional backend-provided fallbacks)
 * into device name, browser name, and device icon type.
 * Does not fabricate missing values.
 */
export const parseSessionUserAgent = (ua, fallbackDeviceName = "", fallbackBrowser = "") => {
  if (!ua || typeof ua !== "string" || !ua.trim()) {
    return {
      name: fallbackDeviceName || "Unknown Device",
      browser: fallbackBrowser || "Browser",
      type: "monitor",
    };
  }

  const lowerUA = ua.toLowerCase();

  let name = fallbackDeviceName || "Unknown Device";
  let type = "monitor";
  if (lowerUA.includes("iphone")) {
    name = "iPhone";
    type = "phone";
  } else if (lowerUA.includes("android")) {
    name = "Android Phone";
    type = "phone";
  } else if (lowerUA.includes("ipad")) {
    name = "iPad";
    type = "tablet";
  } else if (lowerUA.includes("macintosh") || lowerUA.includes("mac os")) {
    name = "MacBook";
    type = "monitor";
  } else if (lowerUA.includes("windows")) {
    name = "Windows PC";
    type = "monitor";
  } else if (lowerUA.includes("linux")) {
    name = "Linux PC";
    type = "monitor";
  }

  let browser = fallbackBrowser || "Web Browser";
  if (lowerUA.includes("firefox") || lowerUA.includes("fxios")) {
    browser = "Firefox";
  } else if (lowerUA.includes("opr/") || lowerUA.includes("opera")) {
    browser = "Opera";
  } else if (
    lowerUA.includes("edg/") ||
    lowerUA.includes("edga/") ||
    lowerUA.includes("edgios/") ||
    lowerUA.includes("edge")
  ) {
    browser = "Edge";
  } else if (lowerUA.includes("chrome") || lowerUA.includes("crios")) {
    browser = "Chrome";
  } else if (lowerUA.includes("safari") && !lowerUA.includes("chrome") && !lowerUA.includes("crios")) {
    browser = "Safari";
  }

  return { name, browser, type };
};

/**
 * Checks whether a session object represents an active (non-revoked) session.
 */
export const isSessionActive = (session) => {
  if (!session || typeof session !== "object") return false;
  if (session.active === false || session.isActive === false) return false;
  if (session.revoked === true || session.isRevoked === true || session.loggedOut === true) return false;

  const status = String(session.status || "").trim().toUpperCase();
  if (["REVOKED", "INACTIVE", "LOGGED_OUT", "EXPIRED", "TERMINATED"].includes(status)) {
    return false;
  }

  return true;
};

/**
 * Returns the unique session identifier if present on the session object.
 */
export const getSessionUniqueId = (session) => {
  if (!session || typeof session !== "object") return null;
  const id = session.id ?? session.sessionId;
  return id !== undefined && id !== null && id !== "" ? id : null;
};

/**
 * Normalizes active sessions from the backend API response:
 * - Filters out inactive/revoked sessions
 * - Preserves separate browser sessions (never merges distinct session IDs)
 * - Deduplicates only exact duplicate session IDs
 * - Sorts current session first, then by most recent activity/login timestamp
 */
export const normalizeActiveSessions = (rawList) => {
  if (!Array.isArray(rawList)) return [];

  const seenIds = new Set();
  const active = [];

  for (const session of rawList) {
    if (!isSessionActive(session)) continue;

    const uid = getSessionUniqueId(session);
    if (uid !== null) {
      const key = String(uid);
      if (seenIds.has(key)) continue;
      seenIds.add(key);
    }

    active.push(session);
  }

  return active.sort((a, b) => {
    const aCurr = Boolean(a.isCurrentSession || a.current);
    const bCurr = Boolean(b.isCurrentSession || b.current);
    if (aCurr !== bCurr) return aCurr ? -1 : 1;

    const rawA = a.lastActiveAt || a.lastAccessedAt || a.lastActivityAt || a.updatedAt || a.createdAt;
    const rawB = b.lastActiveAt || b.lastAccessedAt || b.lastActivityAt || b.updatedAt || b.createdAt;
    const timeA = parseActivityTimestamp(rawA)?.getTime() || 0;
    const timeB = parseActivityTimestamp(rawB)?.getTime() || 0;
    return timeB - timeA;
  });
};

/**
 * Normalizes and deduplicates activity log entries, sorted most-recent first.
 */
export const normalizeActivityLogs = (rawLogs) => {
  if (!Array.isArray(rawLogs)) return [];

  const seen = new Set();
  const deduped = [];

  for (const log of rawLogs) {
    if (!log || typeof log !== "object") continue;

    const actionText = log.action || log.activity || log.event || log.description || log.type || "";
    const ip = log.ipAddress || log.ip || log.clientIp || "";
    const rawTime = log.timestamp || log.createdAt || log.created_at || log.time || log.date || log.loginTime || "";
    const ua = log.userAgent || log.browser || log.deviceName || "";

    const key =
      log.id !== undefined && log.id !== null && log.id !== ""
        ? `id:${log.id}`
        : `cmp:${actionText}|${ip}|${String(rawTime)}|${ua}`;

    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(log);
  }

  return sortActivityLogs(deduped);
};
