import assert from "node:assert/strict";
import {
  getAppearanceAccountKey,
  getAppearanceStorageKey,
  normalizeWallpaperPreference,
  isProtectedServerWallpaperUrl,
  extractAppearanceFromSettingsDto,
  readCachedAppearanceForAccount,
  writeCachedAppearanceForAccount,
  clearLegacyGlobalAppearanceStorage,
  shouldAcceptAppearanceResponse,
  shouldReactToAppearanceStorageEvent,
  LEGACY_GLOBAL_APPEARANCE_KEYS,
} from "./appearanceSettings.js";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    has: (k) => map.has(k),
  };
}

// 1. Account key isolation by unique user ID
const keyUserA = getAppearanceAccountKey({
  userProfile: { userId: 101, email: "alice@bnxmail.com" },
});
const keyUserB = getAppearanceAccountKey({
  userProfile: { userId: 202, email: "bob@bnxmail.com" },
});
assert.equal(keyUserA, "uid:101");
assert.equal(keyUserB, "uid:202");
assert.notEqual(getAppearanceStorageKey(keyUserA), getAppearanceStorageKey(keyUserB));

// 2. Email fallback when userId absent
assert.equal(
  getAppearanceAccountKey({ activeEmail: " Alice@BNXMail.com " }),
  "email:alice@bnxmail.com"
);

// 3. Normalization drops "default", "null", empty, and temporary blob URLs
assert.equal(normalizeWallpaperPreference("default"), null);
assert.equal(normalizeWallpaperPreference("DEFAULT"), null);
assert.equal(normalizeWallpaperPreference(""), null);
assert.equal(normalizeWallpaperPreference("blob:https://bnxmail.com/abc"), null);
assert.equal(
  normalizeWallpaperPreference("https://images.unsplash.com/photo-1?w=1920"),
  "https://images.unsplash.com/photo-1?w=1920"
);
assert.equal(
  normalizeWallpaperPreference("/api/settings/wallpaper/file/101/wp.png"),
  "/api/settings/wallpaper/file/101/wp.png"
);
assert.equal(isProtectedServerWallpaperUrl("/api/settings/wallpaper/file/101/wp.png"), true);
assert.equal(isProtectedServerWallpaperUrl("https://images.unsplash.com/x.jpg"), false);

// 4. Separate cache state per account ID in the same browser
const store = createMemoryStorage({
  bnx_bg_image: "https://legacy-shared.example/old.jpg",
  theme: "Dark",
});
clearLegacyGlobalAppearanceStorage(store);
for (const legacyKey of LEGACY_GLOBAL_APPEARANCE_KEYS) {
  assert.equal(store.has(legacyKey), false);
}

writeCachedAppearanceForAccount(keyUserA, {
  themeMode: "Ocean",
  accentColor: "#008B82",
  fontSize: 1.1,
  density: "Compact",
  readingPaneMode: "right_split",
  wallpaper: "/api/settings/wallpaper/file/101/bg.jpg",
}, store);

assert.equal(
  readCachedAppearanceForAccount(keyUserA, store).wallpaper,
  "/api/settings/wallpaper/file/101/bg.jpg"
);
assert.equal(readCachedAppearanceForAccount(keyUserB, store), null);

// 5. Storage event isolation across tabs in the same Chrome browser
assert.equal(
  shouldReactToAppearanceStorageEvent({
    eventKey: getAppearanceStorageKey(keyUserB),
    currentAccountKey: keyUserA,
  }),
  false
);
assert.equal(
  shouldReactToAppearanceStorageEvent({
    eventKey: "bnx_bg_image",
    currentAccountKey: keyUserA,
  }),
  false
);
assert.equal(
  shouldReactToAppearanceStorageEvent({
    eventKey: getAppearanceStorageKey(keyUserA),
    currentAccountKey: keyUserA,
  }),
  true
);

// 6. Stale API responses rejected if account switched or newer request fired
assert.equal(
  shouldAcceptAppearanceResponse({
    startedAccountKey: keyUserA,
    currentAccountKey: keyUserB,
    startedToken: "tokA",
    currentToken: "tokB",
    reqSeq: 1,
    latestSeq: 1,
  }),
  false
);
assert.equal(
  shouldAcceptAppearanceResponse({
    startedAccountKey: keyUserA,
    currentAccountKey: keyUserA,
    startedToken: "tokA",
    currentToken: "tokA",
    reqSeq: 1,
    latestSeq: 2,
  }),
  false
);
assert.equal(
  shouldAcceptAppearanceResponse({
    startedAccountKey: keyUserA,
    currentAccountKey: keyUserA,
    startedToken: "tokA",
    currentToken: "tokA",
    reqSeq: 2,
    latestSeq: 2,
  }),
  true
);

// 7. Backend DTO parsing extracts wallpaper and layout preferences cleanly
const extracted = extractAppearanceFromSettingsDto(
  {
    data: {
      themeMode: "Sunset",
      accentColor: "#E65100",
      fontSize: 1.2,
      density: "Comfortable",
      readingPaneMode: "bottom_split",
      wallpaper: "/api/settings/wallpaper/file/101/custom.png",
    },
  },
  ["Classic", "Dark", "Sunset"]
);
assert.deepEqual(extracted, {
  themeMode: "Sunset",
  accentColor: "#E65100",
  fontSize: 1.2,
  density: "Comfortable",
  readingPaneMode: "bottom_split",
  wallpaper: "/api/settings/wallpaper/file/101/custom.png",
});

console.log("appearanceSettings tests passed!");
