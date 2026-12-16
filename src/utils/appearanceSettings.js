import { extractJwtPayload, normalizeEmailKey } from "./tokenStorage.js";

export const APPEARANCE_STORAGE_PREFIX = "bnx_appearance_v1_";
export const LEGACY_GLOBAL_APPEARANCE_KEYS = [
  "bnx_bg_image",
  "theme",
  "bnx_reading_pane",
  "bnx_accent_color",
  "bnx_font_size",
];

export const DEFAULT_APPEARANCE_PREFS = Object.freeze({
  themeMode: "Classic",
  accentColor: null,
  fontSize: 1.0,
  density: "Default",
  readingPaneMode: "no_split",
  wallpaper: null,
});

export function getAppearanceAccountKey({
  userProfile = null,
  activeEmail = "",
  token = "",
} = {}) {
  const jwtPayload = token ? extractJwtPayload(token) : null;
  const rawUserId =
    userProfile?.userId ??
    userProfile?.id ??
    jwtPayload?.userId ??
    null;

  if (rawUserId !== undefined && rawUserId !== null && String(rawUserId).trim() !== "") {
    return `uid:${String(rawUserId).trim()}`;
  }

  const email = normalizeEmailKey(
    activeEmail || userProfile?.email || jwtPayload?.sub || ""
  );
  if (email) {
    return `email:${email}`;
  }

  return "";
}

export function getAppearanceStorageKey(accountKey) {
  if (!accountKey || typeof accountKey !== "string") return "";
  return `${APPEARANCE_STORAGE_PREFIX}${accountKey.trim()}`;
}

export function normalizeWallpaperPreference(raw) {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === "default" ||
    trimmed.toLowerCase() === "none" ||
    trimmed.toLowerCase() === "null"
  ) {
    return null;
  }
  if (trimmed.toLowerCase().startsWith("blob:")) {
    return null;
  }
  return trimmed;
}

export function isProtectedServerWallpaperUrl(wallpaperRef) {
  return (
    typeof wallpaperRef === "string" &&
    wallpaperRef.trim().startsWith("/api/settings/wallpaper/file/")
  );
}

export function extractAppearanceFromSettingsDto(dto, validThemeNames = []) {
  if (!dto || typeof dto !== "object") {
    return { ...DEFAULT_APPEARANCE_PREFS };
  }
  const source = dto?.data && typeof dto.data === "object" && !Array.isArray(dto.data)
    ? dto.data
    : dto;

  const themeSet = new Set(Array.isArray(validThemeNames) ? validThemeNames : []);
  const rawTheme = source.themeMode ? String(source.themeMode).trim() : "";
  const themeMode = themeSet.size === 0 || themeSet.has(rawTheme)
    ? (rawTheme || DEFAULT_APPEARANCE_PREFS.themeMode)
    : DEFAULT_APPEARANCE_PREFS.themeMode;

  const parsedFontSize = Number(source.fontSize);
  const fontSize = Number.isFinite(parsedFontSize) && parsedFontSize > 0
    ? parsedFontSize
    : DEFAULT_APPEARANCE_PREFS.fontSize;

  return {
    themeMode,
    accentColor: source.accentColor ? String(source.accentColor).trim() : null,
    fontSize,
    density: source.density ? String(source.density).trim() : DEFAULT_APPEARANCE_PREFS.density,
    readingPaneMode: source.readingPaneMode
      ? String(source.readingPaneMode).trim()
      : DEFAULT_APPEARANCE_PREFS.readingPaneMode,
    wallpaper: normalizeWallpaperPreference(source.wallpaper),
  };
}

export function readCachedAppearanceForAccount(accountKey, storage = null) {
  const key = getAppearanceStorageKey(accountKey);
  if (!key) return null;
  const store = storage || (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      ...DEFAULT_APPEARANCE_PREFS,
      ...parsed,
      wallpaper: normalizeWallpaperPreference(parsed.wallpaper),
    };
  } catch {
    return null;
  }
}

export function writeCachedAppearanceForAccount(accountKey, prefs, storage = null) {
  const key = getAppearanceStorageKey(accountKey);
  if (!key || !prefs || typeof prefs !== "object") return;
  const store = storage || (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  try {
    const payload = {
      themeMode: prefs.themeMode || DEFAULT_APPEARANCE_PREFS.themeMode,
      accentColor: prefs.accentColor || null,
      fontSize: Number(prefs.fontSize) || DEFAULT_APPEARANCE_PREFS.fontSize,
      density: prefs.density || DEFAULT_APPEARANCE_PREFS.density,
      readingPaneMode: prefs.readingPaneMode || DEFAULT_APPEARANCE_PREFS.readingPaneMode,
      wallpaper: normalizeWallpaperPreference(prefs.wallpaper),
    };
    store.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLegacyGlobalAppearanceStorage(storage = null) {
  const store = storage || (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  for (const key of LEGACY_GLOBAL_APPEARANCE_KEYS) {
    try {
      store.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}

export function shouldAcceptAppearanceResponse({
  startedAccountKey = "",
  currentAccountKey = "",
  startedToken = "",
  currentToken = "",
  reqSeq = 0,
  latestSeq = 0,
} = {}) {
  if (reqSeq !== latestSeq) return false;
  if (!startedAccountKey || !currentAccountKey) return false;
  if (startedAccountKey !== currentAccountKey) return false;
  if (startedToken && currentToken && startedToken !== currentToken) return false;
  return true;
}

export function shouldReactToAppearanceStorageEvent({
  eventKey = null,
  currentAccountKey = "",
} = {}) {
  if (!eventKey || !currentAccountKey) return false;
  return eventKey === getAppearanceStorageKey(currentAccountKey);
}
