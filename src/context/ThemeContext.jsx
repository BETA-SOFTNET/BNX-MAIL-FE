import { settingsAPI, mailAPI, userAPI, isSessionInvalidated } from "../services/api";
import { getAccessToken, getActiveEmail, getUserProfile, isAuthRoute, isJwtExpired } from "../utils/tokenStorage";
import {
  normalizeSystemLabelPrefsMap,
  mergeBackendSystemLabelSettings,
  writeUserScopedJson
} from "../utils/labelPreferences";
import {
  DEFAULT_APPEARANCE_PREFS,
  getAppearanceAccountKey,
  normalizeWallpaperPreference,
  isProtectedServerWallpaperUrl,
  extractAppearanceFromSettingsDto,
  readCachedAppearanceForAccount,
  writeCachedAppearanceForAccount,
  clearLegacyGlobalAppearanceStorage,
  shouldAcceptAppearanceResponse,
  shouldReactToAppearanceStorageEvent,
} from "../utils/appearanceSettings";
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";

const ThemeContext = createContext();

export const themes = {
  Classic: {
    mode: "light",
    bg: "#E9F4FF",
    sidebarBg: "#E9F4FF",
    sidebarText: "#1956AC",
    cardBg: "#FFFFFF",
    text: "#1f2937",
    subText: "#4b5563",
    border: "#e5e7eb",
    accent: "#1956AC",
  },
  Dark: {
    mode: "dark",
    bg: "#111827",
    sidebarBg: "#1f2937",
    sidebarText: "#93C5FD",
    cardBg: "#1f2937",
    text: "#F9FAFB",
    subText: "#D1D5DB",
    border: "#374151",
    accent: "#3B82F6",
  },
  Nature: {
    mode: "light",
    bg: "#F1F8E9",
    sidebarBg: "#F1F8E9",
    sidebarText: "#33691E",
    cardBg: "#FFFFFF",
    text: "#1B5E20",
    subText: "#558B2F",
    border: "#C5E1A5",
    accent: "#558B2F",
  },
  Ocean: {
    mode: "light",
    bg: "#C7FDF7",
    sidebarBg: "#C7FDF7",
    sidebarText: "#006660",
    cardBg: "#FFFFFF",
    text: "#0F172A",
    subText: "#008B82",
    border: "#9DF7EE",
    accent: "#008B82",
  },
  Sunset: {
    mode: "light",
    bg: "#FFF3E0",
    sidebarBg: "#FFF3E0",
    sidebarText: "#E65100",
    cardBg: "#FFFFFF",
    text: "#3c1500",
    subText: "#F57C00",
    border: "#FFE0B2",
    accent: "#E65100",
  },
  Minimal: {
    mode: "light",
    bg: "#F9FAFB",
    sidebarBg: "#F9FAFB",
    sidebarText: "#111827",
    cardBg: "#FFFFFF",
    text: "#111827",
    subText: "#6B7280",
    border: "#E5E7EB",
    accent: "#111827",
  },
};

/* Curated preset background images (royalty-free from Unsplash) */
export const PRESET_BACKGROUNDS = [
  { label: "Ocean Sunset", url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1920&q=80" },
  { label: "Cherry Blossom", url: "https://images.unsplash.com/photo-1522383225653-ed111181a951?w=1920&q=80" },
  { label: "Desert Dunes", url: "https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?w=1920&q=80" },
  { label: "Autumn Leaves", url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=1920&q=80" },
];

export const DEFAULT_SIDEBAR_PREFS = {
  Inbox: true,
  Starred: true,
  Snoozed: true,
  Sent: true,
  Draft: true,
  Drafts: true,
  Trash: true,
  Notification: true,
  Archive: true,
  Scheduled: true,
  Spam: true,
  "All Mail": true,
  Unread: true,
  Templates: true,
  Analytics: true,
  Subscriptions: true,
  "Manage Labels": true,
  "Mail Backup": true,
  Important: true,
};

const sanitizeSidebarPrefs = (prefs) => {
  const cleaned = normalizeSystemLabelPrefsMap(prefs || {});
  delete cleaned["Bulk Mail"];
  delete cleaned["bulk mail"];
  delete cleaned["bulk"];
  return {
    ...DEFAULT_SIDEBAR_PREFS,
    ...cleaned,
  };
};

const readStoredSidebarPrefs = () => {
  try {
    if (typeof window !== 'undefined') {
      const activeEmail = getActiveEmail();
      if (activeEmail) {
        const userKey = `bnx_sidebar_prefs_${activeEmail}`;
        const lowerKey = `bnx_sidebar_prefs_${activeEmail.trim().toLowerCase()}`;
        const saved = localStorage.getItem(userKey) || localStorage.getItem(lowerKey);
        if (saved) {
          return sanitizeSidebarPrefs(JSON.parse(saved));
        }
        return { ...DEFAULT_SIDEBAR_PREFS };
      }
      const saved = localStorage.getItem("bnx_sidebar_prefs");
      if (saved) {
        return sanitizeSidebarPrefs(JSON.parse(saved));
      }
    }
  } catch (e) {}
  return { ...DEFAULT_SIDEBAR_PREFS };
};

const readStoredCustomPrefs = () => {
  try {
    if (typeof window !== 'undefined') {
      const activeEmail = getActiveEmail();
      if (activeEmail) {
        const userKey = `bnx_custom_label_prefs_${activeEmail}`;
        const lowerKey = `bnx_custom_label_prefs_${activeEmail.trim().toLowerCase()}`;
        const saved = localStorage.getItem(userKey) || localStorage.getItem(lowerKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
        }
        return {};
      }
      const saved = localStorage.getItem("bnx_custom_label_prefs");
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      }
    }
  } catch (e) {}
  return {};
};

const SIDEBAR_VISIBILITY_PREFS_KEY = "bnx_sidebar_visibility_prefs";

const getActiveSidebarAccountEmail = () => {
  if (typeof window === "undefined") return "";
  const direct = getActiveEmail();
  if (direct && direct.trim()) return direct.trim();
  try {
    const profile = getUserProfile();
    if (profile?.email && String(profile.email).trim()) {
      return String(profile.email).trim();
    }
  } catch (e) {}
  return "";
};

const readStoredSidebarVisibilityPrefs = () => {
  try {
    if (typeof window === "undefined") return {};
    const activeEmail = getActiveSidebarAccountEmail();
    if (activeEmail) {
      const userKey = `${SIDEBAR_VISIBILITY_PREFS_KEY}_${activeEmail}`;
      const lowerKey = `${SIDEBAR_VISIBILITY_PREFS_KEY}_${activeEmail.toLowerCase()}`;
      const saved = localStorage.getItem(userKey) || localStorage.getItem(lowerKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      }
      return {};
    }
    const saved = localStorage.getItem(SIDEBAR_VISIBILITY_PREFS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    }
  } catch (e) {}
  return {};
};

const writeStoredSidebarVisibilityPrefs = (prefs) => {
  if (typeof window === "undefined" || !prefs || typeof prefs !== "object") return;
  try {
    const json = JSON.stringify(prefs);
    const activeEmail = getActiveSidebarAccountEmail();
    if (activeEmail) {
      localStorage.setItem(`${SIDEBAR_VISIBILITY_PREFS_KEY}_${activeEmail}`, json);
      const lower = activeEmail.toLowerCase();
      if (lower !== activeEmail) {
        localStorage.setItem(`${SIDEBAR_VISIBILITY_PREFS_KEY}_${lower}`, json);
      }
    } else {
      localStorage.setItem(SIDEBAR_VISIBILITY_PREFS_KEY, json);
    }
  } catch (e) {}
};

export const ThemeProvider = ({ children }) => {
  const readActiveAccountKey = useCallback(() => {
    if (typeof window === "undefined") return "";
    return getAppearanceAccountKey({
      userProfile: getUserProfile(),
      activeEmail: getActiveEmail(),
      token: getAccessToken(),
    });
  }, []);

  const initialAccountKey =
    typeof window !== "undefined"
      ? getAppearanceAccountKey({
          userProfile: getUserProfile(),
          activeEmail: getActiveEmail(),
          token: getAccessToken(),
        })
      : "";
  const initialCachedAppearance = initialAccountKey
    ? readCachedAppearanceForAccount(initialAccountKey)
    : null;

  const [currentThemeName, setCurrentThemeName] = useState(
    () => (initialCachedAppearance?.themeMode && themes[initialCachedAppearance.themeMode]
      ? initialCachedAppearance.themeMode
      : DEFAULT_APPEARANCE_PREFS.themeMode)
  );
  const [wallpaperPreference, setWallpaperPreferenceState] = useState(
    () => normalizeWallpaperPreference(initialCachedAppearance?.wallpaper)
  );
  const [backgroundImage, setBackgroundImageState] = useState(() => {
    const wp = normalizeWallpaperPreference(initialCachedAppearance?.wallpaper);
    return wp && !isProtectedServerWallpaperUrl(wp) ? wp : null;
  });
  const [dynamicTextColor, setDynamicTextColor] = useState(null);
  const [readingPaneMode, setReadingPaneMode] = useState(
    () => initialCachedAppearance?.readingPaneMode || DEFAULT_APPEARANCE_PREFS.readingPaneMode
  );
  const [density, setDensityState] = useState(
    () => initialCachedAppearance?.density || DEFAULT_APPEARANCE_PREFS.density
  );
  const [isLandscapeImage, setIsLandscapeImage] = useState(true);
  const [emailsPerPage, setEmailsPerPage] = useState(() => {
    try {
      const saved = localStorage.getItem("bnx_emails_per_page");
      const parsed = saved ? parseInt(saved, 10) : NaN;
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } catch { }
    return 20;
  });
  const [customAccentColor, setCustomAccentColor] = useState(
    () => initialCachedAppearance?.accentColor || DEFAULT_APPEARANCE_PREFS.accentColor
  );
  const [customFontSize, setCustomFontSize] = useState(
    () => initialCachedAppearance?.fontSize || DEFAULT_APPEARANCE_PREFS.fontSize
  );

  const activeAccountKeyRef = useRef(initialAccountKey);
  const appearanceSeqRef = useRef(0);
  const activeWallpaperBlobUrlRef = useRef(null);
  const appearanceRef = useRef({
    themeMode: currentThemeName,
    accentColor: customAccentColor,
    fontSize: customFontSize,
    density,
    readingPaneMode,
    wallpaper: wallpaperPreference,
  });
  appearanceRef.current = {
    themeMode: currentThemeName,
    accentColor: customAccentColor,
    fontSize: customFontSize,
    density,
    readingPaneMode,
    wallpaper: wallpaperPreference,
  };

  const revokeActiveBlobUrl = useCallback(() => {
    if (activeWallpaperBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(activeWallpaperBlobUrlRef.current);
      } catch { }
      activeWallpaperBlobUrlRef.current = null;
    }
  }, []);

  const resolveAndSetRenderableWallpaper = useCallback(async (canonicalWallpaper, reqSeq, expectedAccountKey, expectedToken) => {
    const normalized = normalizeWallpaperPreference(canonicalWallpaper);
    if (!normalized) {
      revokeActiveBlobUrl();
      setBackgroundImageState(null);
      return;
    }

    if (!isProtectedServerWallpaperUrl(normalized)) {
      revokeActiveBlobUrl();
      setBackgroundImageState(normalized);
      return;
    }

    if (typeof window === "undefined" || isAuthRoute() || isSessionInvalidated()) {
      return;
    }

    try {
      const res = await settingsAPI.getWallpaperFile(normalized);
      if (
        !shouldAcceptAppearanceResponse({
          startedAccountKey: expectedAccountKey,
          currentAccountKey: readActiveAccountKey(),
          startedToken: expectedToken,
          currentToken: getAccessToken(),
          reqSeq,
          latestSeq: appearanceSeqRef.current,
        })
      ) {
        return;
      }
      if (res?.data instanceof Blob && res.data.size > 0) {
        const objectUrl = URL.createObjectURL(res.data);
        revokeActiveBlobUrl();
        activeWallpaperBlobUrlRef.current = objectUrl;
        setBackgroundImageState(objectUrl);
      }
    } catch (err) {
      // Do not replace with another user's wallpaper on transient fetch error
      if (err?.response?.status === 403 || err?.response?.status === 404) {
        revokeActiveBlobUrl();
        setBackgroundImageState(null);
      }
    }
  }, [readActiveAccountKey, revokeActiveBlobUrl]);

  const applyAppearanceState = useCallback((prefs, { accountKey = null, persistCache = true } = {}) => {
    const clean = {
      themeMode: prefs?.themeMode && themes[prefs.themeMode]
        ? prefs.themeMode
        : DEFAULT_APPEARANCE_PREFS.themeMode,
      accentColor: prefs?.accentColor || null,
      fontSize: Number(prefs?.fontSize) > 0 ? Number(prefs.fontSize) : DEFAULT_APPEARANCE_PREFS.fontSize,
      density: prefs?.density || DEFAULT_APPEARANCE_PREFS.density,
      readingPaneMode: prefs?.readingPaneMode || DEFAULT_APPEARANCE_PREFS.readingPaneMode,
      wallpaper: normalizeWallpaperPreference(prefs?.wallpaper),
    };

    const targetAccountKey = accountKey !== null ? accountKey : readActiveAccountKey();
    activeAccountKeyRef.current = targetAccountKey;

    setCurrentThemeName(clean.themeMode);
    setCustomAccentColor(clean.accentColor);
    setCustomFontSize(clean.fontSize);
    if (typeof document !== "undefined") {
      document.documentElement.style.fontSize = clean.fontSize && clean.fontSize !== 1.0
        ? `${clean.fontSize * 17.6}px`
        : "";
    }
    setDensityState(clean.density);
    setReadingPaneMode(clean.readingPaneMode);
    setWallpaperPreferenceState(clean.wallpaper);

    if (persistCache && targetAccountKey) {
      writeCachedAppearanceForAccount(targetAccountKey, clean);
    }

    const reqSeq = ++appearanceSeqRef.current;
    resolveAndSetRenderableWallpaper(clean.wallpaper, reqSeq, targetAccountKey, getAccessToken());
  }, [readActiveAccountKey, resolveAndSetRenderableWallpaper]);

  const syncAppearanceFromServer = useCallback(async () => {
    if (typeof window === "undefined" || isAuthRoute() || isSessionInvalidated()) return null;
    const tokenAtStart = getAccessToken();
    const accountKeyAtStart = readActiveAccountKey();
    if (!tokenAtStart || isJwtExpired(tokenAtStart) || !accountKeyAtStart) return null;

    const reqSeq = ++appearanceSeqRef.current;
    try {
      const res = await userAPI.getSettings();
      if (
        !shouldAcceptAppearanceResponse({
          startedAccountKey: accountKeyAtStart,
          currentAccountKey: readActiveAccountKey(),
          startedToken: tokenAtStart,
          currentToken: getAccessToken(),
          reqSeq,
          latestSeq: appearanceSeqRef.current,
        })
      ) {
        return null;
      }

      const rawDto = res?.data?.data || res?.data || {};
      let resolvedWallpaper = rawDto.wallpaper;
      if (resolvedWallpaper === undefined || resolvedWallpaper === null || String(resolvedWallpaper).trim() === "") {
        try {
          const wpRes = await settingsAPI.getWallpaper();
          if (
            !shouldAcceptAppearanceResponse({
              startedAccountKey: accountKeyAtStart,
              currentAccountKey: readActiveAccountKey(),
              startedToken: tokenAtStart,
              currentToken: getAccessToken(),
              reqSeq,
              latestSeq: appearanceSeqRef.current,
            })
          ) {
            return null;
          }
          resolvedWallpaper =
            wpRes?.data?.wallpaper ??
            wpRes?.data?.wallpaperUrl ??
            wpRes?.data?.data?.wallpaper ??
            wpRes?.data?.data?.wallpaperUrl;
        } catch { }
      }

      const parsed = extractAppearanceFromSettingsDto(
        { ...rawDto, wallpaper: resolvedWallpaper },
        Object.keys(themes)
      );
      applyAppearanceState(parsed, { accountKey: accountKeyAtStart, persistCache: true });
      return parsed;
    } catch {
      return null;
    }
  }, [readActiveAccountKey, applyAppearanceState]);
  
  const [sidebarPreferences, setSidebarPreferencesState] = useState(() => readStoredSidebarPrefs());

  const [customLabelPreferences, setCustomLabelPreferencesState] = useState(() => readStoredCustomPrefs());

  const [sidebarVisibilityPreferences, setSidebarVisibilityPreferencesState] = useState(() =>
    readStoredSidebarVisibilityPrefs()
  );
  const sidebarVisibilityPrefsRef = useRef(sidebarVisibilityPreferences);

  const [labelPrefsVersion, setLabelPrefsVersion] = useState(0);

  const syncSeqRef = useRef(0);

  const applySidebarVisibilityState = useCallback((nextPrefs) => {
    const clean =
      nextPrefs && typeof nextPrefs === "object" && !Array.isArray(nextPrefs) ? nextPrefs : {};
    sidebarVisibilityPrefsRef.current = clean;
    setSidebarVisibilityPreferencesState(clean);
  }, []);

  const syncSystemLabelSettingsFromServer = useCallback(async () => {
    if (typeof window === "undefined" || isAuthRoute() || isSessionInvalidated()) return null;
    const tokenAtStart = getAccessToken();
    if (!tokenAtStart || isJwtExpired(tokenAtStart)) return null;

    const reqSeq = ++syncSeqRef.current;
    try {
      const response = await mailAPI.getSystemLabelSettings();
      if (reqSeq !== syncSeqRef.current) return null;
      if (getAccessToken() !== tokenAtStart) return null;

      const base = readStoredSidebarPrefs();
      const merged = mergeBackendSystemLabelSettings(response?.data, base);
      if (!merged) return null;

      const cleaned = sanitizeSidebarPrefs(merged);
      setSidebarPreferencesState(cleaned);
      try {
        writeUserScopedJson("bnx_sidebar_prefs", cleaned);
      } catch (e) {}
      setLabelPrefsVersion((v) => v + 1);
      return cleaned;
    } catch (err) {
      // Do not wipe or mutate existing saved state when backend fetch fails
      return null;
    }
  }, []);

  // Global listener for cross-component & account-isolated preference synchronization
  useEffect(() => {
    const handleGlobalPrefsSync = (e) => {
      try {
        if (e?.type === "storage") {
          const currentAccountKey = readActiveAccountKey();
          if (
            shouldReactToAppearanceStorageEvent({
              eventKey: e.key,
              currentAccountKey,
            })
          ) {
            const cached = readCachedAppearanceForAccount(currentAccountKey);
            if (cached) {
              applyAppearanceState(cached, { accountKey: currentAccountKey, persistCache: false });
            }
          }
          // Only update sidebar prefs from storage events belonging to THIS tab's active email
          const activeEmail = (getActiveEmail() || "").trim().toLowerCase();
          if (e.key && activeEmail && e.key.toLowerCase().includes(activeEmail)) {
            setSidebarPreferencesState(readStoredSidebarPrefs());
            setCustomLabelPreferencesState(readStoredCustomPrefs());
            applySidebarVisibilityState(readStoredSidebarVisibilityPrefs());
            setLabelPrefsVersion((v) => v + 1);
          }
          return;
        }

        if (e?.detail?.accountChanged) {
          syncSeqRef.current += 1;
          setSidebarPreferencesState(readStoredSidebarPrefs());
          setCustomLabelPreferencesState(readStoredCustomPrefs());
          applySidebarVisibilityState(readStoredSidebarVisibilityPrefs());
          setLabelPrefsVersion((v) => v + 1);

          const nextAccountKey = readActiveAccountKey();
          activeAccountKeyRef.current = nextAccountKey;
          const cachedAppearance = readCachedAppearanceForAccount(nextAccountKey) || DEFAULT_APPEARANCE_PREFS;
          applyAppearanceState(cachedAppearance, { accountKey: nextAccountKey, persistCache: false });

          if (!isAuthRoute() && !isSessionInvalidated()) {
            const tok = getAccessToken();
            if (tok && !isJwtExpired(tok)) {
              syncSystemLabelSettingsFromServer();
              syncAppearanceFromServer();
            }
          }
          return;
        }

        if (e?.detail?.sidebarVisibilityPrefs) {
          applySidebarVisibilityState(e.detail.sidebarVisibilityPrefs);
          setLabelPrefsVersion((v) => v + 1);
          return;
        }

        if (e?.detail?.sysPrefs) {
          setSidebarPreferencesState(sanitizeSidebarPrefs(e.detail.sysPrefs));
        } else if (typeof window !== 'undefined') {
          setSidebarPreferencesState(readStoredSidebarPrefs());
        }

        if (e?.detail?.customPrefs) {
          setCustomLabelPreferencesState(e.detail.customPrefs);
        } else if (typeof window !== 'undefined') {
          setCustomLabelPreferencesState(readStoredCustomPrefs());
        }

        if (!e?.detail) {
          applySidebarVisibilityState(readStoredSidebarVisibilityPrefs());
        }
        setLabelPrefsVersion((v) => v + 1);
      } catch (err) {}
    };

    const handleAccountChanged = () => {
      const nextAccountKey = readActiveAccountKey();
      const prevAccountKey = activeAccountKeyRef.current;
      activeAccountKeyRef.current = nextAccountKey;
      if (nextAccountKey !== prevAccountKey) {
        const cached = readCachedAppearanceForAccount(nextAccountKey) || DEFAULT_APPEARANCE_PREFS;
        applyAppearanceState(cached, { accountKey: nextAccountKey, persistCache: false });
      }
      if (!isAuthRoute() && !isSessionInvalidated()) {
        const tok = getAccessToken();
        if (tok && !isJwtExpired(tok)) {
          syncAppearanceFromServer();
        }
      }
    };

    const handleSessionCleared = () => {
      appearanceSeqRef.current += 1;
      activeAccountKeyRef.current = "";
      revokeActiveBlobUrl();
      setBackgroundImageState(null);
      setWallpaperPreferenceState(null);
      setCurrentThemeName(DEFAULT_APPEARANCE_PREFS.themeMode);
      setCustomAccentColor(DEFAULT_APPEARANCE_PREFS.accentColor);
      setCustomFontSize(DEFAULT_APPEARANCE_PREFS.fontSize);
      setDensityState(DEFAULT_APPEARANCE_PREFS.density);
      setReadingPaneMode(DEFAULT_APPEARANCE_PREFS.readingPaneMode);
      if (typeof document !== "undefined") {
        document.documentElement.style.fontSize = "";
      }
    };

    window.addEventListener("bnx-label-prefs-changed", handleGlobalPrefsSync);
    window.addEventListener("storage", handleGlobalPrefsSync);
    window.addEventListener("bnx-account-changed", handleAccountChanged);
    window.addEventListener("bnx-session-ended", handleSessionCleared);
    window.addEventListener("bnx-external-logout", handleSessionCleared);
    window.addEventListener("bnx-session-expired", handleSessionCleared);
    return () => {
      window.removeEventListener("bnx-label-prefs-changed", handleGlobalPrefsSync);
      window.removeEventListener("storage", handleGlobalPrefsSync);
      window.removeEventListener("bnx-account-changed", handleAccountChanged);
      window.removeEventListener("bnx-session-ended", handleSessionCleared);
      window.removeEventListener("bnx-external-logout", handleSessionCleared);
      window.removeEventListener("bnx-session-expired", handleSessionCleared);
    };
  }, [applySidebarVisibilityState, readActiveAccountKey, applyAppearanceState, syncAppearanceFromServer, syncSystemLabelSettingsFromServer, revokeActiveBlobUrl]);

  // Clear legacy shared appearance keys and hydrate account-specific settings from backend
  useEffect(() => {
    clearLegacyGlobalAppearanceStorage();
    const accountKey = readActiveAccountKey();
    const cached = accountKey ? readCachedAppearanceForAccount(accountKey) : null;
    if (cached) {
      applyAppearanceState(cached, { accountKey, persistCache: false });
    }
    const savedEmailsPerPage = localStorage.getItem("bnx_emails_per_page");
    if (savedEmailsPerPage) {
      const parsedPerPage = parseInt(savedEmailsPerPage, 10);
      if (Number.isFinite(parsedPerPage) && parsedPerPage > 0) {
        setEmailsPerPage(parsedPerPage);
      }
    }
    setSidebarPreferencesState(readStoredSidebarPrefs());
    setCustomLabelPreferencesState(readStoredCustomPrefs());
    applySidebarVisibilityState(readStoredSidebarVisibilityPrefs());
    if (!isAuthRoute() && !isSessionInvalidated()) {
      const tok = getAccessToken();
      if (tok && !isJwtExpired(tok)) {
        syncSystemLabelSettingsFromServer();
        syncAppearanceFromServer();
      }
    }
    return () => {
      revokeActiveBlobUrl();
    };
  }, []);

  // Calculate brightness of background image to determine font color
  useEffect(() => {
    if (!backgroundImage) {
      setDynamicTextColor(null);
      setIsLandscapeImage(true);
      return;
    }
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.src = backgroundImage;
    img.onload = () => {
      setIsLandscapeImage(img.width >= img.height);
      const canvas = document.createElement("canvas");
      canvas.width = 50;
      canvas.height = 50;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 50, 50);
      try {
        const data = ctx.getImageData(0, 0, 50, 50).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        const pixels = data.length / 4;
        const brightness = (0.299 * (r / pixels) + 0.587 * (g / pixels) + 0.114 * (b / pixels));
        if (brightness > 135) {
          setDynamicTextColor("#000000"); // Light image, black text
        } else {
          setDynamicTextColor("#ffffff"); // Dark image, white text
        }
      } catch (e) {
        console.error("CORS issue calculating brightness, falling back to white", e);
        setDynamicTextColor("#ffffff");
      }
    };
    img.onerror = () => {
      setDynamicTextColor("#ffffff");
    };
  }, [backgroundImage]);

  // Sync Tailwind dark mode class without writing shared global localStorage
  useEffect(() => {
    const theme = themes[currentThemeName] || themes.Classic;
    document.documentElement.classList.toggle(
      "dark",
      theme.mode === "dark"
    );
  }, [currentThemeName]);

  const updateScopedAppearance = useCallback((patch) => {
    const accountKey = readActiveAccountKey();
    const next = {
      ...appearanceRef.current,
      ...patch,
    };
    appearanceRef.current = next;
    if (accountKey) {
      writeCachedAppearanceForAccount(accountKey, next);
    }
  }, [readActiveAccountKey]);

  const changeTheme = (themeName) => {
    if (themes[themeName]) {
      setCurrentThemeName(themeName);
      updateScopedAppearance({ themeMode: themeName });
    }
  };

  const setBackgroundImage = (url) => {
    const normalized = normalizeWallpaperPreference(url);
    setWallpaperPreferenceState(normalized);
    updateScopedAppearance({ wallpaper: normalized });
    const reqSeq = ++appearanceSeqRef.current;
    resolveAndSetRenderableWallpaper(normalized, reqSeq, readActiveAccountKey(), getAccessToken());
  };

  const clearBackgroundImage = () => {
    setWallpaperPreferenceState(null);
    revokeActiveBlobUrl();
    setBackgroundImageState(null);
    updateScopedAppearance({ wallpaper: null });
  };

  const setReadingPaneModeState = (mode) => {
    setReadingPaneMode(mode);
    updateScopedAppearance({ readingPaneMode: mode });
  };

  const setEmailsPerPageState = (count) => {
    const parsed = parseInt(count, 10);
    const nextCount = Number.isFinite(parsed) && parsed > 0 ? parsed : 20;
    setEmailsPerPage(nextCount);
    localStorage.setItem("bnx_emails_per_page", String(nextCount));
  };

  const updateCustomAccentColor = (color) => {
    setCustomAccentColor(color);
    updateScopedAppearance({ accentColor: color || null });
  };

  const updateCustomFontSize = (size) => {
    const parsed = Number(size) || 1.0;
    setCustomFontSize(parsed);
    updateScopedAppearance({ fontSize: parsed });
    if (parsed && parsed !== 1.0) {
      document.documentElement.style.fontSize = `${parsed * 17.6}px`;
    } else {
      document.documentElement.style.fontSize = '';
    }
  };

  const setSidebarPreferences = (prefs) => {
    const cleaned = sanitizeSidebarPrefs(prefs);
    setSidebarPreferencesState(cleaned);
    setLabelPrefsVersion((v) => v + 1);
    try {
      writeUserScopedJson("bnx_sidebar_prefs", cleaned);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("bnx-label-prefs-changed", { detail: { sysPrefs: cleaned } }));
      }
    } catch (e) {}
  };

  const setCustomLabelPreferences = (prefs) => {
    const cleaned = { ...prefs };
    setCustomLabelPreferencesState(cleaned);
    setLabelPrefsVersion((v) => v + 1);
    try {
      writeUserScopedJson("bnx_custom_label_prefs", cleaned);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("bnx-label-prefs-changed", { detail: { customPrefs: cleaned } }));
      }
    } catch (e) {}
  };

  const saveLabelVisibilityPreferences = (sysPrefs, customPrefs) => {
    syncSeqRef.current += 1;
    const cleanedSysPrefs = sysPrefs ? sanitizeSidebarPrefs(sysPrefs) : undefined;

    if (cleanedSysPrefs) {
      setSidebarPreferencesState(cleanedSysPrefs);
      try {
        writeUserScopedJson("bnx_sidebar_prefs", cleanedSysPrefs);
      } catch (e) {}
    }

    if (customPrefs) {
      setCustomLabelPreferencesState(customPrefs);
      try {
        writeUserScopedJson("bnx_custom_label_prefs", customPrefs);
      } catch (e) {}
    }

    setLabelPrefsVersion((v) => v + 1);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("bnx-label-prefs-changed", { detail: { sysPrefs: cleanedSysPrefs, customPrefs } }));
    }
  };

  const setSidebarVisibilityPreferences = useCallback((prefs) => {
    const clean = prefs && typeof prefs === "object" && !Array.isArray(prefs) ? { ...prefs } : {};
    applySidebarVisibilityState(clean);
    writeStoredSidebarVisibilityPrefs(clean);
    setLabelPrefsVersion((v) => v + 1);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("bnx-label-prefs-changed", {
          detail: { sidebarVisibilityPrefs: clean },
        })
      );
    }
  }, [applySidebarVisibilityState]);

  const toggleSidebarVisibilityItem = useCallback((itemKey) => {
    if (!itemKey) return;
    const current = sidebarVisibilityPrefsRef.current || {};
    const nextVal = current[itemKey] === false;
    setSidebarVisibilityPreferences({
      ...current,
      [itemKey]: nextVal,
    });
  }, [setSidebarVisibilityPreferences]);

  // Merge dynamic text color into the current theme
  const activeTheme = { ...themes[currentThemeName] };
  if (customAccentColor) {
    activeTheme.accent = customAccentColor;
  }
  // Removed dynamicTextColor override: with the new glassmorphism and opaque 
  // UI backgrounds, the standard theme text color is always perfectly readable.

  return (
    <ThemeContext.Provider
      value={{
        theme: activeTheme,
        currentThemeName,
        changeTheme,
        themeNames: Object.keys(themes),
        backgroundImage,
        wallpaperPreference,
        setBackgroundImage,
        clearBackgroundImage,
        applyAppearanceState,
        syncAppearanceFromServer,
        density,
        setDensityState,
        dynamicTextColor,
        isLandscapeImage,
        readingPaneMode,
        setReadingPaneModeState,
        emailsPerPage,
        setEmailsPerPageState,
        sidebarPreferences,
        setSidebarPreferences,
        sidebarVisibilityPreferences,
        setSidebarVisibilityPreferences,
        toggleSidebarVisibilityItem,
        customLabelPreferences,
        setCustomLabelPreferences,
        saveLabelVisibilityPreferences,
        refreshSystemLabelSettings: syncSystemLabelSettingsFromServer,
        labelPrefsVersion,
        customAccentColor,
        updateCustomAccentColor,
        customFontSize,
        updateCustomFontSize
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    return {
      theme: {
        mode: 'light',
        cardBg: '#ffffff',
        border: '#e5e7eb',
        text: '#111827',
        subText: '#6b7280',
        accent: '#2563eb',
        bg: '#f8fafc'
      },
      currentThemeName: 'Classic Light',
      readingPaneMode: 'no_split',
      emailsPerPage: 20,
      sidebarPreferences: DEFAULT_SIDEBAR_PREFS,
      sidebarVisibilityPreferences: {},
      customLabelPreferences: {},
      labelPrefsVersion: 0,
      setSidebarPreferences: () => {},
      setSidebarVisibilityPreferences: () => {},
      toggleSidebarVisibilityItem: () => {},
      setCustomLabelPreferences: () => {},
      saveLabelVisibilityPreferences: () => {},
      refreshSystemLabelSettings: async () => null,
      backgroundImage: '',
      wallpaperPreference: null,
      changeTheme: () => {},
      setBackgroundImage: () => {},
      clearBackgroundImage: () => {},
      applyAppearanceState: () => {},
      syncAppearanceFromServer: async () => null,
      density: 'Default',
      setDensityState: () => {},
      setReadingPaneModeState: () => {},
      setEmailsPerPageState: () => {},
      updateCustomAccentColor: () => {},
      updateCustomFontSize: () => {},
    };
  }
  return context;
};


