import assert from "node:assert/strict";

// Stub import.meta.env for accountUtils when running under plain Node
globalThis.window = globalThis.window || {
  location: { hostname: "localhost" },
};

import {
  getCachedAvatar,
  seedAvatarCache,
  clearAvatarCache,
  markAvatarUrlFailed,
  isAvatarUrlFailed,
  doesUserMatchEmail,
  fetchDeduplicatedUserAvatar,
} from "./profileAvatarCache.js";
import { mergeRecipientSuggestions, filterRecipientSuggestions } from "./recipientSuggestions.js";

// Test 1: Avatar cache isolation per email + request deduplication
{
  clearAvatarCache();

  let lookupCalls = 0;
  const mockMailAPI = {
    lookupUser: async (email) => {
      lookupCalls += 1;
      await new Promise((r) => setTimeout(r, 10));
      if (email === "alice@bnxmail.com") {
        return { data: { data: { email, avatarUrl: "/api/users/profile-picture/alice@bnxmail.com?v=abc" } } };
      }
      return { data: { data: null } };
    },
  };

  // Concurrent requests for the same email must deduplicate to 1 API call
  const [r1, r2, r3] = await Promise.all([
    fetchDeduplicatedUserAvatar("Alice@bnxmail.com", mockMailAPI),
    fetchDeduplicatedUserAvatar("Alice Sender <alice@bnxmail.com>", mockMailAPI),
    fetchDeduplicatedUserAvatar("alice@bnxmail.com", mockMailAPI),
  ]);

  assert.equal(lookupCalls, 1, "Expected concurrent lookups for same email to deduplicate to 1 call");
  assert.equal(r1, "/api/users/profile-picture/alice@bnxmail.com?v=abc");
  assert.equal(r2, r1);
  assert.equal(r3, r1);

  // Subsequent lookup hits cache (still 1 call)
  const r4 = await fetchDeduplicatedUserAvatar("alice@bnxmail.com", mockMailAPI);
  assert.equal(lookupCalls, 1);
  assert.equal(r4, r1);

  // External email resolves to null & caches negative result without affecting Alice
  const ext1 = await fetchDeduplicatedUserAvatar("alice@gmail.com", mockMailAPI);
  const ext2 = await fetchDeduplicatedUserAvatar("alice@gmail.com", mockMailAPI);
  assert.equal(ext1, null);
  assert.equal(ext2, null);
  assert.equal(lookupCalls, 2);
  assert.equal(getCachedAvatar("alice@bnxmail.com").avatarUrl, r1);

  // clearAvatarCache removes cached state cleanly
  clearAvatarCache("alice@bnxmail.com");
  assert.equal(getCachedAvatar("alice@bnxmail.com").found, false);
}

// Test 2: Failed URL tracking isolates broken URL from updated ?v=2 URL
{
  clearAvatarCache();
  const v1 = "https://api.bnxmail.com/api/users/profile-picture/bob@bnxmail.com?v=old";
  const v2 = "https://api.bnxmail.com/api/users/profile-picture/bob@bnxmail.com?v=new";
  markAvatarUrlFailed(v1);
  assert.equal(isAvatarUrlFailed(v1), true);
  assert.equal(isAvatarUrlFailed(v2), false);
}

// Test 3: doesUserMatchEmail maps multi-mailbox identities cleanly without cross-user collision
{
  const me = {
    email: "primary@bnxmail.com",
    mailboxes: [{ email: "alias@bnxmail.com" }],
  };
  assert.equal(doesUserMatchEmail(me, "PRIMARY@bnxmail.com"), true);
  assert.equal(doesUserMatchEmail(me, "Alias User <alias@bnxmail.com>"), true);
  assert.equal(doesUserMatchEmail(me, "other@bnxmail.com"), false);
}

// Test 4: mergeRecipientSuggestions upgrades existing local contacts with fresh server avatarUrl (and clears removed photos)
{
  clearAvatarCache();
  const localMatches = [
    {
      email: "dilli@bnxmail.com",
      name: "dilli",
      category: "INBOX",
      source: "INBOX",
      isPreviousContact: true,
    },
    {
      email: "stale@bnxmail.com",
      name: "Stale User",
      category: "SENT",
      source: "SENT",
      avatarUrl: "/api/users/profile-picture/stale@bnxmail.com?v=old",
      isPreviousContact: true,
    },
  ];

  const remoteData = [
    {
      email: "dilli@bnxmail.com",
      name: "Dilli Prasath",
      source: "INBOX",
      category: "INBOX",
      avatarUrl: "/api/users/profile-picture/dilli@bnxmail.com?v=fresh123",
      isPreviousContact: true,
    },
    {
      email: "stale@bnxmail.com",
      name: "Stale User",
      source: "SENT",
      category: "SENT",
      avatarUrl: null,
      isPreviousContact: true,
    },
    {
      email: "external@gmail.com",
      name: "external",
      source: "INBOX",
      category: "INBOX",
      avatarUrl: null,
      isPreviousContact: true,
    },
  ];

  const merged = mergeRecipientSuggestions(localMatches, remoteData, "l", 10);
  const dilli = merged.find((m) => m.email === "dilli@bnxmail.com");
  const stale = merged.find((m) => m.email === "stale@bnxmail.com");
  const ext = merged.find((m) => m.email === "external@gmail.com");

  assert.equal(dilli.avatarUrl, "/api/users/profile-picture/dilli@bnxmail.com?v=fresh123");
  assert.equal(dilli.name, "Dilli Prasath");
  assert.equal(dilli.avatarResolved, true);
  assert.equal(stale.avatarUrl, null);
  assert.equal(stale.avatarResolved, true);
  assert.equal(ext.avatarUrl, null);
}

// Test 5: Existing filtering rules preserved (partial unknown query still yields empty matches)
{
  clearAvatarCache();
  seedAvatarCache("hidden@bnxmail.com", "/api/users/profile-picture/hidden@bnxmail.com?v=1");
  const res = filterRecipientSuggestions(
    [{ email: "alice@bnxmail.com", name: "Alice" }],
    "hid",
    8
  );
  assert.equal(res.suggestions.length, 0);
  assert.equal(res.needsDatabaseLookup, false);
}

// Test 6: Failed URL tracking normalizes origin variants and clears cached email lookup
{
  clearAvatarCache();
  seedAvatarCache("carol@bnxmail.com", "https://api.bnxmail.com/api/users/profile-picture/carol@bnxmail.com?v=1");
  markAvatarUrlFailed(
    "https://api.bnxmail.com/api/users/profile-picture/carol@bnxmail.com?v=1",
    "carol@bnxmail.com"
  );
  assert.equal(
    isAvatarUrlFailed("/api/users/profile-picture/carol@bnxmail.com?v=1"),
    true
  );
  assert.equal(
    isAvatarUrlFailed("https://api.bnxmail.com/api/users/profile-picture/carol@bnxmail.com?v=2"),
    false
  );
  assert.equal(getCachedAvatar("carol@bnxmail.com").avatarUrl, null);
}

console.log("profileAvatarDisplay tests passed!");
