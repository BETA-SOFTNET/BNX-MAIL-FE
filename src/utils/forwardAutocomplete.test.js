import assert from "node:assert/strict";
import {
  filterRecipientSuggestions,
  mergeRecipientSuggestions,
  filterOutExistingRecipients,
  resolveEffectiveRecipientList,
  parseRecipientChips,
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
}

console.log("forwardAutocomplete tests passed!");
