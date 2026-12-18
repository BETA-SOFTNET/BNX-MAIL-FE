/**
 * Profile avatar resolution cache and request deduplication utility.
 * Keyed strictly by normalized email address so different users never share
 * stale or mismatched avatar references.
 */

const AVATAR_CACHE_TTL_MS = 5 * 60 * 1000;

const avatarCache = new Map();
const inFlightLookups = new Map();
const failedUrlCache = new Set();

export const normalizeAvatarEmail = (rawEmail) => {
  if (!rawEmail || typeof rawEmail !== "string") return "";
  let clean = rawEmail.trim();
  const match = clean.match(/<([^>]+)>/);
  if (match && match[1]) {
    clean = match[1].trim();
  }
  clean = clean.toLowerCase();
  return clean.includes("@") ? clean : "";
};

export const getCachedAvatar = (email) => {
  const key = normalizeAvatarEmail(email);
  if (!key) return { found: false, avatarUrl: null };
  const entry = avatarCache.get(key);
  if (!entry) return { found: false, avatarUrl: null };
  if (Date.now() - entry.fetchedAt > AVATAR_CACHE_TTL_MS) {
    avatarCache.delete(key);
    return { found: false, avatarUrl: null };
  }
  return { found: true, avatarUrl: entry.avatarUrl ?? null };
};

export const seedAvatarCache = (email, avatarUrl) => {
  const key = normalizeAvatarEmail(email);
  if (!key) return;
  const cleanUrl =
    typeof avatarUrl === "string" && avatarUrl.trim() ? avatarUrl.trim() : null;
  avatarCache.set(key, {
    avatarUrl: cleanUrl,
    fetchedAt: Date.now(),
  });
};

export const seedAvatarCacheFromUser = (user) => {
  if (!user || typeof user !== "object") return;
  const url =
    typeof user.profilePictureUrl === "string" && user.profilePictureUrl.trim()
      ? user.profilePictureUrl.trim()
      : null;
  if (user.email) {
    seedAvatarCache(user.email, url);
  }
  if (Array.isArray(user.mailboxes)) {
    user.mailboxes.forEach((mb) => {
      if (mb?.email) {
        // Mailboxes might have mailbox-specific pictures, so only clear/override if no specific URL is set
        const existing = getCachedAvatar(mb.email);
        if (!existing.found || mb.isPrimary) {
          seedAvatarCache(mb.email, url);
        }
      }
    });
  }
};

export const clearAvatarCache = (email = null) => {
  if (email) {
    const key = normalizeAvatarEmail(email);
    if (key) {
      avatarCache.delete(key);
      inFlightLookups.delete(key);
    }
    return;
  }
  avatarCache.clear();
  inFlightLookups.clear();
  failedUrlCache.clear();
};

const normalizeFailedAvatarUrlKey = (url) => {
  if (typeof url !== "string" || !url.trim()) return "";
  const trimmed = url.trim();
  const profilePicIdx = trimmed.indexOf("/api/users/profile-picture/");
  if (profilePicIdx !== -1) {
    return trimmed.slice(profilePicIdx);
  }
  return trimmed;
};

export const markAvatarUrlFailed = (url, email = null) => {
  const canonicalKey = normalizeFailedAvatarUrlKey(url);
  if (canonicalKey) {
    failedUrlCache.add(canonicalKey);
  }
  if (typeof url === "string" && url.trim()) {
    failedUrlCache.add(url.trim());
  }
  if (email) {
    const emailKey = normalizeAvatarEmail(email);
    if (emailKey) {
      seedAvatarCache(emailKey, null);
    }
  }
};

export const isAvatarUrlFailed = (url) => {
  if (typeof url !== "string" || !url.trim()) return false;
  const trimmed = url.trim();
  const canonicalKey = normalizeFailedAvatarUrlKey(trimmed);
  return failedUrlCache.has(trimmed) || (canonicalKey ? failedUrlCache.has(canonicalKey) : false);
};

export const doesUserMatchEmail = (user, email) => {
  const target = normalizeAvatarEmail(email);
  if (!user || !target) return false;
  if (normalizeAvatarEmail(user.email) === target) return true;
  if (Array.isArray(user.mailboxes)) {
    return user.mailboxes.some((mb) => normalizeAvatarEmail(mb?.email) === target);
  }
  return false;
};

/**
 * Fetches a user's avatar URL via lookupUser with TTL caching and
 * request deduplication so simultaneous renders share a single API call.
 */
export const fetchDeduplicatedUserAvatar = async (email, mailAPI) => {
  const key = normalizeAvatarEmail(email);
  if (!key || !mailAPI || typeof mailAPI.lookupUser !== "function") {
    return null;
  }

  const cached = getCachedAvatar(key);
  if (cached.found) {
    return cached.avatarUrl;
  }

  if (inFlightLookups.has(key)) {
    return inFlightLookups.get(key);
  }

  const promise = (async () => {
    try {
      const res = await mailAPI.lookupUser(key);
      const data = res?.data?.data ?? (res?.data && res.data.email ? res.data : null);
      const resolvedUrl =
        data?.avatarUrl ||
        data?.profilePictureUrl ||
        data?.profilePicture ||
        data?.avatar ||
        null;
      const url = resolvedUrl && !isAvatarUrlFailed(resolvedUrl) ? resolvedUrl : null;
      seedAvatarCache(key, url);
      return url;
    } catch {
      return null;
    } finally {
      if (inFlightLookups.get(key) === promise) {
        inFlightLookups.delete(key);
      }
    }
  })();

  inFlightLookups.set(key, promise);
  return promise;
};
