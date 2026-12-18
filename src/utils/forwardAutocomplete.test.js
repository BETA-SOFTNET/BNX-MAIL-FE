import assert from "node:assert/strict";
import {
  filterRecipientSuggestions,
  mergeRecipientSuggestions,
  filterOutExistingRecipients,
  resolveEffectiveRecipientList,
  parseRecipientChips,
  extractCleanEmail,
  isValidRecipientEntry,
  normalizeRecipientList,
  splitAddresses,
} from "./recipientSuggestions.js";

const sampleContacts = [
  { email: "alice@bnxmail.com", name: "Alice Johnson", category: "INBOX", count: 5 },
  { email: "bob@example.com", name: "Bob Smith", category: "SENT", count: 3 },
  { email: "carol@bnxmail.com", name: "Carol White", category: "INBOX", count: 2 },
];

// 1. Matches contact names and email addresses from Inbox & Sent
{
  const res = filterRecipientSuggestions(sampleContacts, "ali", 10, new Set());
  assert.equal(res.suggestions.length, 1);
  assert.equal(res.suggestions[0].email, "alice@bnxmail.com");
  assert.equal(res.suggestions[0].category, "INBOX");

  const byName = filterRecipientSuggestions(sampleContacts, "Smith", 10, new Set());
  assert.equal(byName.suggestions.length, 1);
  assert.equal(byName.suggestions[0].email, "bob@example.com");
  assert.equal(byName.suggestions[0].category, "SENT");
}

// 2. Prevents duplicate recipient suggestions for already added Forward recipients
{
  const existing = new Set(["alice@bnxmail.com"]);
  const res = filterRecipientSuggestions(sampleContacts, "a", 10, existing);
  assert.equal(res.suggestions.some((s) => s.email === "alice@bnxmail.com"), false);
  assert.equal(res.suggestions.some((s) => s.email === "carol@bnxmail.com"), true);

  const remoteFiltered = filterOutExistingRecipients(
    mergeRecipientSuggestions(res.suggestions, [{ email: "alice@bnxmail.com", name: "Alice" }], "a", 10),
    existing
  );
  assert.equal(remoteFiltered.some((s) => s.email === "alice@bnxmail.com"), false);
}

// 3. New recipient complete email validation & no "No matches" fallback for partial unknown input
{
  const partialUnknown = filterRecipientSuggestions(sampleContacts, "zzzunknown", 10, new Set());
  assert.equal(partialUnknown.suggestions.length, 0);
  assert.equal(partialUnknown.isCompleteValidEmail, false);

  const validComplete = filterRecipientSuggestions(sampleContacts, "newuser@company.org", 10, new Set());
  assert.equal(validComplete.isCompleteValidEmail, true);
  assert.equal(validComplete.needsDatabaseLookup, true);
  assert.equal(validComplete.suggestions[0].isNewRecipient, true);
  assert.equal(validComplete.suggestions[0].email, "newuser@company.org");
}

// 4. Multiple recipients & trailing typed email resolution on Send
{
  const chips = parseRecipientChips("alice@bnxmail.com, bob@example.com");
  assert.deepEqual(chips, ["alice@bnxmail.com", "bob@example.com"]);

  const resolvedWithValidTrailing = resolveEffectiveRecipientList(
    "alice@bnxmail.com",
    "bob@example.com",
    sampleContacts
  );
  assert.equal(resolvedWithValidTrailing.invalidTrailing, "");
  assert.equal(resolvedWithValidTrailing.recipientString, "alice@bnxmail.com, bob@example.com");

  // Duplicate trailing recipient is deduplicated cleanly
  const resolvedDupTrailing = resolveEffectiveRecipientList(
    "alice@bnxmail.com",
    "ALICE@bnxmail.com",
    sampleContacts
  );
  assert.deepEqual(resolvedDupTrailing.recipients, ["alice@bnxmail.com"]);

  // Incomplete trailing email is flagged cleanly
  const resolvedInvalidTrailing = resolveEffectiveRecipientList(
    "alice@bnxmail.com",
    "not-an-email",
    sampleContacts
  );
  assert.equal(resolvedInvalidTrailing.invalidTrailing, "not-an-email");

  // Display name format is accepted cleanly in Forward / trailing inputs
  const resolvedDisplayName = resolveEffectiveRecipientList(
    "alice@bnxmail.com",
    "\"Dr. Bob\" <bob+test@gmail.com>",
    sampleContacts
  );
  assert.equal(resolvedDisplayName.invalidTrailing, "");
  assert.equal(resolvedDisplayName.recipientString, "alice@bnxmail.com, bob+test@gmail.com");
}

// 5. normalizeRecipientList & splitAddresses handle display names, quoted commas, objects, semicolons, and empty fields
{
  const parsed = normalizeRecipientList(
    "\"Doe, John\" <john@example.com>; alice@bnxmail.com, user+tag@gmail.com",
    "Dr. Carol <carol@bnxmail.com>",
    sampleContacts
  );
  assert.deepEqual(parsed.invalidEntries, []);
  assert.deepEqual(parsed.recipients, [
    "john@example.com",
    "alice@bnxmail.com",
    "user+tag@gmail.com",
    "carol@bnxmail.com",
  ]);

  const unquotedComma = splitAddresses("Doe, John <john@example.com>, alice@bnxmail.com");
  assert.deepEqual(unquotedComma, ["Doe, John <john@example.com>", "alice@bnxmail.com"]);

  const objInput = normalizeRecipientList([{ email: "ext@outlook.com", name: "Ext User" }]);
  assert.deepEqual(objInput.invalidEntries, []);
  assert.deepEqual(objInput.recipients, ["ext@outlook.com"]);

  const emptyOpt = normalizeRecipientList(" , ; ");
  assert.deepEqual(emptyOpt.invalidEntries, []);
  assert.equal(emptyOpt.recipientString, "");

  const badInput = normalizeRecipientList("valid@gmail.com, bad-address");
  assert.deepEqual(badInput.recipients, ["valid@gmail.com"]);
  assert.deepEqual(badInput.invalidEntries, ["bad-address"]);

  assert.equal(extractCleanEmail("Support: BNX <support@bnxmail.com>"), "support@bnxmail.com");
  assert.equal(isValidRecipientEntry("User & Co <team&co@example.com>"), true);
  assert.equal(isValidRecipientEntry("invalid@nodomain"), false);
}

console.log("forwardAutocomplete tests passed!");
