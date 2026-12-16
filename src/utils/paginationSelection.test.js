import assert from "node:assert/strict";
import {
  normalizeCanonicalFolderKey,
  isClientPaginatedFolder,
  getClientPaginatedEmails,
  getServerPageDisplayedEmails,
  getCurrentPageDisplayedEmails,
  getEmailSelectionKey,
  isEmailRowSelected,
  getSelectionSummary,
  toggleCurrentPageSelectAll,
  pruneSelectedIdsToDisplayedEmails,
} from "./paginationSelection.js";

function makeEmails(count, { folderName = "INBOX", startUid = 1, expandRecipientsEvery = 0 } = {}) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const uid = startUid + i;
    if (expandRecipientsEvery > 0 && i % expandRecipientsEvery === 0) {
      list.push({
        uid,
        folderName,
        subject: `Subject ${uid}`,
        _rowKey: `${uid}__to__a${uid}@bnxmail.com__0`,
        _displayRecipient: `a${uid}@bnxmail.com`,
      });
    } else if (folderName.toLowerCase() === "sent") {
      list.push({
        uid,
        folderName,
        subject: `Sent ${uid}`,
        _rowKey: `${uid}__to__user${uid}@bnxmail.com__0`,
        _displayRecipient: `user${uid}@bnxmail.com`,
      });
    } else {
      list.push({
        uid,
        folderName,
        subject: `Subject ${uid}`,
      });
    }
  }
  return list;
}

// 1. Canonical folder keys and client vs server pagination classification
assert.equal(normalizeCanonicalFolderKey("all-mail"), "allmail");
assert.equal(normalizeCanonicalFolderKey("AllMail"), "allmail");
assert.equal(normalizeCanonicalFolderKey("all-inbox"), "allinbox");
assert.equal(normalizeCanonicalFolderKey("draft"), "drafts");
assert.equal(normalizeCanonicalFolderKey("INBOX"), "inbox");
assert.equal(normalizeCanonicalFolderKey("Sent"), "sent");

assert.equal(isClientPaginatedFolder("important"), true);
assert.equal(isClientPaginatedFolder("all-mail"), true);
assert.equal(isClientPaginatedFolder("all-inbox"), true);
assert.equal(isClientPaginatedFolder("scheduled"), true);
assert.equal(isClientPaginatedFolder("inbox"), false);
assert.equal(isClientPaginatedFolder("sent"), false);

// 2. Sent folder scenario: 28 total emails, 20 per page, Page 1 has 22 items from local merge/expansion
{
  const sentPage1Raw = makeEmails(22, { folderName: "Sent", startUid: 1001 });
  const page1Displayed = getServerPageDisplayedEmails(sentPage1Raw, 20);
  assert.equal(page1Displayed.length, 20);

  // Clicking Select All selects ONLY the 20 rendered rows on Page 1, NOT 22
  const allSelectedSet = toggleCurrentPageSelectAll(page1Displayed, new Set());
  assert.equal(allSelectedSet.size, 20);

  const summaryAll = getSelectionSummary(page1Displayed, allSelectedSet);
  assert.equal(summaryAll.selectedRowCount, 20);
  assert.equal(summaryAll.selectedUniqueCount, 20);
  assert.equal(summaryAll.isAllSelected, true);
  assert.equal(summaryAll.isPartiallySelected, false);
  assert.equal(summaryAll.checkboxState, "checked");

  // Rows beyond index 19 (the extra 2 unsliced items) are NOT selected
  assert.equal(isEmailRowSelected(sentPage1Raw[20], allSelectedSet), false);
  assert.equal(isEmailRowSelected(sentPage1Raw[21], allSelectedSet), false);

  // Deselecting 1 row -> indeterminate state + 19 selected
  const firstKey = getEmailSelectionKey(page1Displayed[0]);
  const partialSet = new Set(allSelectedSet);
  partialSet.delete(firstKey);
  const summaryPartial = getSelectionSummary(page1Displayed, partialSet);
  assert.equal(summaryPartial.selectedUniqueCount, 19);
  assert.equal(summaryPartial.isAllSelected, false);
  assert.equal(summaryPartial.isPartiallySelected, true);
  assert.equal(summaryPartial.checkboxState, "indeterminate");

  // Unselected state -> unchecked
  const summaryEmpty = getSelectionSummary(page1Displayed, new Set());
  assert.equal(summaryEmpty.selectedUniqueCount, 0);
  assert.equal(summaryEmpty.checkboxState, "unchecked");

  // Toggling Select All when all 20 are selected clears selection
  const cleared = toggleCurrentPageSelectAll(page1Displayed, allSelectedSet);
  assert.equal(cleared.size, 0);

  // Page 2 (remaining 8 emails out of 28) prunes stale Page 1 IDs cleanly
  const sentPage2Displayed = getServerPageDisplayedEmails(
    makeEmails(8, { folderName: "Sent", startUid: 2001 }),
    20
  );
  const prunedOnPage2 = pruneSelectedIdsToDisplayedEmails(allSelectedSet, sentPage2Displayed);
  assert.equal(prunedOnPage2.size, 0);

  const page2Selected = toggleCurrentPageSelectAll(sentPage2Displayed, new Set());
  const page2Summary = getSelectionSummary(sentPage2Displayed, page2Selected);
  assert.equal(page2Summary.selectedUniqueCount, 8);
  assert.equal(page2Summary.checkboxState, "checked");
}

// 3. Sent multi-recipient expansion sharing same UID on the same page: unique message count & _rowKey cleanup
{
  const sharedUidRows = [
    { uid: 55, folderName: "Sent", _rowKey: "55__to__alice@x.com__0" },
    { uid: 55, folderName: "Sent", _rowKey: "55__cc__bob@x.com__1" },
    { uid: 56, folderName: "Sent", _rowKey: "56__to__carol@x.com__0" },
  ];
  const onlyFirstSelected = new Set(["55__to__alice@x.com__0"]);
  assert.equal(isEmailRowSelected(sharedUidRows[0], onlyFirstSelected), true);
  assert.equal(isEmailRowSelected(sharedUidRows[1], onlyFirstSelected), false);
  assert.equal(getSelectionSummary(sharedUidRows, onlyFirstSelected).checkboxState, "indeterminate");

  const allThree = toggleCurrentPageSelectAll(sharedUidRows, new Set());
  const summaryShared = getSelectionSummary(sharedUidRows, allThree);
  assert.equal(summaryShared.selectedRowCount, 3);
  assert.equal(summaryShared.selectedUniqueCount, 2);
  assert.equal(summaryShared.checkboxState, "checked");
}

// 4. Stale + duplicate selection keys pruning on non-AllInbox folders
{
  const inboxPage = makeEmails(3, { folderName: "INBOX", startUid: 10 });
  const dirtySelection = new Set(["10", 10, "10__INBOX", "999__INBOX", "stale-from-page-2"]);
  const cleaned = pruneSelectedIdsToDisplayedEmails(dirtySelection, inboxPage);
  assert.deepEqual(Array.from(cleaned), ["10__INBOX"]);
}

// 5. Client pagination: All Inbox (66), Important (111), All Mail (242) across page sizes 50 & 100
{
  const importantEmails = makeEmails(111, { folderName: "INBOX", startUid: 1 });
  const imp50P1 = getClientPaginatedEmails(importantEmails, 1, 50);
  const imp50P3 = getClientPaginatedEmails(importantEmails, 3, 50);
  assert.equal(imp50P1.totalPages, 3);
  assert.equal(imp50P1.displayedEmails.length, 50);
  assert.equal(imp50P3.displayedEmails.length, 11);

  const imp100P1 = getClientPaginatedEmails(importantEmails, 1, 100);
  const imp100P2 = getClientPaginatedEmails(importantEmails, 2, 100);
  assert.equal(imp100P1.totalPages, 2);
  assert.equal(imp100P1.displayedEmails.length, 100);
  assert.equal(imp100P2.displayedEmails.length, 11);

  // Select All in Important Page 1 selects only 50, NOT all 111
  const impSelectedP1 = toggleCurrentPageSelectAll(imp50P1.displayedEmails, new Set());
  assert.equal(impSelectedP1.size, 50);
  assert.equal(isEmailRowSelected(importantEmails[50], impSelectedP1), false);

  const allMailEmails = makeEmails(242, { folderName: "INBOX", startUid: 1 });
  const am50P5 = getCurrentPageDisplayedEmails({
    emails: allMailEmails,
    folder: "all-mail",
    currentPage: 5,
    emailsPerPage: 50,
  });
  assert.equal(am50P5.length, 42);

  const am100P3 = getCurrentPageDisplayedEmails({
    emails: allMailEmails,
    folder: "all-mail",
    currentPage: 3,
    emailsPerPage: 100,
  });
  assert.equal(am100P3.length, 42);

  const allInboxEmails = makeEmails(66, { folderName: "INBOX", startUid: 1 }).map((e, idx) => ({
    ...e,
    accountEmail: idx % 2 === 0 ? "biz1@bnxmail.com" : "biz2@bnxmail.com",
  }));
  const aiPage1 = getCurrentPageDisplayedEmails({
    emails: allInboxEmails,
    folder: "all-inbox",
    currentPage: 1,
    emailsPerPage: 50,
  });
  const aiPage2 = getCurrentPageDisplayedEmails({
    emails: allInboxEmails,
    folder: "all-inbox",
    currentPage: 2,
    emailsPerPage: 50,
  });
  assert.equal(aiPage1.length, 50);
  assert.equal(aiPage2.length, 16);

  const aiSelP1 = toggleCurrentPageSelectAll(aiPage1, new Set(), { isAllInbox: true });
  assert.equal(getSelectionSummary(aiPage1, aiSelP1, { isAllInbox: true }).selectedUniqueCount, 50);
  assert.equal(getSelectionSummary(aiPage2, aiSelP1, { isAllInbox: true }).selectedUniqueCount, 0);
}

console.log("paginationSelection tests passed!");
