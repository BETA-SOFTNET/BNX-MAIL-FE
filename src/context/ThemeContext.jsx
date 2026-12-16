import { settingsAPI, mailAPI, isSessionInvalidated } from "../services/api";
import { getAccessToken, getActiveEmail, getUserProfile, isAuthRoute, isJwtExpired } from "../utils/tokenStorage";
import {
  normalizeSystemLabelPrefsMap,
  mergeBackendSystemLabelSettings,
  writeUserScopedJson
} from "../utils/labelPreferences";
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
  const [currentThemeName, setCurrentThemeName] = useState("Classic");
  const [backgroundImage, setBackgroundImageState] = useState(null);
  const [dynamicTextColor, setDynamicTextColor] = useState(null);
  const [readingPaneMode, setReadingPaneMode] = useState("no_split");
  const [isLandscapeImage, setIsLandscapeImage] = useState(true);
  const [emailsPerPage, setEmailsPerPage] = useState(() => {
    try {
      const saved = localStorage.getItem("bnx_emails_per_page");
      const parsed = saved ? parseInt(saved, 10) : NaN;
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } catch { }
    return 20;
  });
  const [customAccentColor, setCustomAccentColor] = useState(null);
  const [customFontSize, setCustomFontSize] = useState(1.0);
  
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

  // Global listener for cross-component preference synchronization
  useEffect(() => {
    const handleGlobalPrefsSync = (e) => {
      try {
        if (e?.detail?.accountChanged) {
          syncSeqRef.current += 1;
          setSidebarPreferencesState(readStoredSidebarPrefs());
          setCustomLabelPreferencesState(readStoredCustomPrefs());
          applySidebarVisibilityState(readStoredSidebarVisibilityPrefs());
          setLabelPrefsVersion((v) => v + 1);
          if (!isAuthRoute() && !isSessionInvalidated()) {
            const tok = getAccessToken();
            if (tok && !isJwtExpired(tok)) {
              syncSystemLabelSettingsFromServer();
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

    window.addEventListener("bnx-label-prefs-changed", handleGlobalPrefsSync);
    window.addEventListener("storage", handleGlobalPrefsSync);
    return () => {
      window.removeEventListener("bnx-label-prefs-changed", handleGlobalPrefsSync);
      window.removeEventListener("storage", handleGlobalPrefsSync);
    };
  }, [applySidebarVisibilityState]);

  // Load theme + background on first mount
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme && themes[savedTheme]) {
      setCurrentThemeName(savedTheme);
    }
    const savedBg = localStorage.getItem("bnx_bg_image");
    if (savedBg) {
      setBackgroundImageState(savedBg);
    }
    const savedReadingPane = localStorage.getItem("bnx_reading_pane");
    if (savedReadingPane) {
      setReadingPaneMode(savedReadingPane);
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
      }
    }
    const savedAccent = localStorage.getItem("bnx_accent_color");
    if (savedAccent) setCustomAccentColor(savedAccent);
    const savedFontSize = localStorage.getItem("bnx_font_size");
    if (savedFontSize) {
      const parsed = parseFloat(savedFontSize);
      setCustomFontSize(parsed);
      document.documentElement.style.fontSize = `${parsed * 17.6}px`;
    }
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

  // Sync theme changes
  useEffect(() => {
    const theme = themes[currentThemeName];
    localStorage.setItem("theme", currentThemeName);

    // Tailwind dark mode sync
    document.documentElement.classList.toggle(
      "dark",
      theme.mode === "dark"
    );
  }, [currentThemeName]);

  const changeTheme = (themeName) => {
    if (themes[themeName]) {
      setCurrentThemeName(themeName);
    }
  };

  const setBackgroundImage = (url) => {
    setBackgroundImageState(url);
    if (url) {
      localStorage.setItem("bnx_bg_image", url);
    } else {
      localStorage.removeItem("bnx_bg_image");
    }
  };

  const clearBackgroundImage = () => {
    setBackgroundImageState(null);
    localStorage.removeItem("bnx_bg_image");
  };

  const setReadingPaneModeState = (mode) => {
    setReadingPaneMode(mode);
    localStorage.setItem("bnx_reading_pane", mode);
  };

  const setEmailsPerPageState = (count) => {
    const parsed = parseInt(count, 10);
    const nextCount = Number.isFinite(parsed) && parsed > 0 ? parsed : 20;
    setEmailsPerPage(nextCount);
    localStorage.setItem("bnx_emails_per_page", String(nextCount));
  };

  const updateCustomAccentColor = (color) => {
    setCustomAccentColor(color);
    if (color) localStorage.setItem("bnx_accent_color", color);
    else localStorage.removeItem("bnx_accent_color");
  };

  const updateCustomFontSize = (size) => {
    setCustomFontSize(size);
    if (size) {
      localStorage.setItem("bnx_font_size", size.toString());
      document.documentElement.style.fontSize = `${size * 17.6}px`;
    } else {
      localStorage.removeItem("bnx_font_size");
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
        setBackgroundImage,
        clearBackgroundImage,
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
      changeTheme: () => {},
      setBackgroundImage: () => {},
      clearBackgroundImage: () => {},
      setReadingPaneModeState: () => {},
      setEmailsPerPageState: () => {},
      updateCustomAccentColor: () => {},
      updateCustomFontSize: () => {},
    };
  }
  return context;
};


