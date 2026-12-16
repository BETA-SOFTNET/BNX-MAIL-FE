import {
  getAllInboxEmailSelectionKey,
  getAllInboxPaginatedEmails,
} from "./allInboxSelection.js";

const CLIENT_PAGINATED_FOLDERS = new Set([
  "all-inbox",
  "allinbox",
  "all-mail",
  "allmail",
  "important",
  "scheduled",
]);

export function normalizeCanonicalFolderKey(folder = "") {
  const lower = String(folder || "").trim().toLowerCase();
  if (lower === "all-inbox" || lower === "allinbox") return "allinbox";
  if (lower === "all-mail" || lower === "allmail") return "allmail";
  if (lower === "draft" || lower === "drafts") return "drafts";
  return lower;
}

export function isClientPaginatedFolder(folder = "") {
  return CLIENT_PAGINATED_FOLDERS.has(String(folder || "").trim().toLowerCase());
}

export function getClientPaginatedEmails(
  emails = [],
  currentPage = 1,
  emailsPerPage = 20
) {
  return getAllInboxPaginatedEmails(emails, currentPage, emailsPerPage);
}

export function getServerPageDisplayedEmails(emails = [], emailsPerPage = 20) {
  const list = Array.isArray(emails) ? emails : [];
  const perPage = Math.max(1, Number(emailsPerPage) || 20);
  return list.slice(0, perPage);
}

export function getCurrentPageDisplayedEmails({
  emails = [],
  folder = "",
  currentPage = 1,
  emailsPerPage = 20,
  isClientPaginated = null,
} = {}) {
  const clientPaginated =
    typeof isClientPaginated === "boolean"
      ? isClientPaginated
      : isClientPaginatedFolder(folder);
  if (clientPaginated) {
    return getClientPaginatedEmails(emails, currentPage, emailsPerPage).displayedEmails;
  }
  return getServerPageDisplayedEmails(emails, emailsPerPage);
}

export function getEmailSelectionKey(email, { isAllInbox = false } = {}) {
  if (!email || typeof email !== "object") return "";
  if (isAllInbox) {
    return getAllInboxEmailSelectionKey(email);
  }
  if (email._rowKey) return String(email._rowKey);
  const uidPart =
    email.uid !== undefined && email.uid !== null && email.uid !== ""
      ? String(email.uid)
      : email.id !== undefined && email.id !== null && email.id !== ""
        ? String(email.id)
        : "";
  const folder = email.folderName ? String(email.folderName).trim() : "";
  if (uidPart) {
    return `${uidPart}__${folder}`;
  }
  const msgId = email.messageId ? String(email.messageId).trim() : "";
  return `${msgId}__${folder}`;
}

export function isEmailRowSelected(
  email,
  selectedIds,
  { isAllInbox = false } = {}
) {
  if (!email || !(selectedIds instanceof Set) || selectedIds.size === 0) {
    return false;
  }
  if (isAllInbox) {
    return selectedIds.has(getAllInboxEmailSelectionKey(email));
  }
  if (
    email._rowKey &&
    (selectedIds.has(String(email._rowKey)) ||
      selectedIds.has(`${email._rowKey}__${email.folderName || ""}`))
  ) {
    return true;
  }
  const canonicalKey = getEmailSelectionKey(email, { isAllInbox: false });
  if (canonicalKey && selectedIds.has(canonicalKey)) {
    return true;
  }
  if (email._rowKey) {
    // Multi-recipient expanded rows with _rowKey must match only their specific row key or explicit legacy folder/UID if not expanded
    return false;
  }
  return Boolean(
    selectedIds.has(`${email.uid}__${email.folderName || ""}`) ||
      (email.uid !== undefined &&
        email.uid !== null &&
        (selectedIds.has(String(email.uid)) || selectedIds.has(Number(email.uid))))
  );
}

export function getSelectionSummary(
  displayedEmails = [],
  selectedIds,
  { isAllInbox = false } = {}
) {
  const list = Array.isArray(displayedEmails) ? displayedEmails : [];
  const selectedRows = list.filter((email) =>
    isEmailRowSelected(email, selectedIds, { isAllInbox })
  );

  const seen = new Set();
  const uniqueSelectedEmails = [];
  for (const email of selectedRows) {
    const uidPart =
      email.uid !== undefined && email.uid !== null && email.uid !== ""
        ? String(email.uid)
        : email.id !== undefined && email.id !== null && email.id !== ""
          ? String(email.id)
          : "";
    const folderPart = email.folderName ? String(email.folderName).trim().toLowerCase() : "";
    const dedupeKey = isAllInbox
      ? getAllInboxEmailSelectionKey(email)
      : (uidPart ? `${uidPart}__${folderPart}` : getEmailSelectionKey(email, { isAllInbox }));
    if (dedupeKey && !seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      uniqueSelectedEmails.push(email);
    }
  }

  const totalCount = list.length;
  const selectedRowCount = selectedRows.length;
  const isAllSelected = totalCount > 0 && selectedRowCount === totalCount;
  const isPartiallySelected = selectedRowCount > 0 && selectedRowCount < totalCount;
  const checkboxState = isAllSelected
    ? "checked"
    : isPartiallySelected
      ? "indeterminate"
      : "unchecked";

  return {
    selectedRows,
    uniqueSelectedEmails,
    selectedRowCount,
    selectedUniqueCount: uniqueSelectedEmails.length,
    isAllSelected,
    isPartiallySelected,
    checkboxState,
  };
}

export function toggleCurrentPageSelectAll(
  displayedEmails = [],
  selectedIds,
  { isAllInbox = false } = {}
) {
  const list = Array.isArray(displayedEmails) ? displayedEmails : [];
  if (list.length === 0) return new Set();

  const { isAllSelected } = getSelectionSummary(list, selectedIds, { isAllInbox });
  if (isAllSelected) {
    return new Set();
  }

  const next = new Set();
  for (const email of list) {
    const key = getEmailSelectionKey(email, { isAllInbox });
    if (key) next.add(key);
  }
  return next;
}

export function pruneSelectedIdsToDisplayedEmails(
  selectedIds,
  displayedEmails = [],
  { isAllInbox = false } = {}
) {
  if (!(selectedIds instanceof Set) || selectedIds.size === 0) {
    return selectedIds;
  }
  const list = Array.isArray(displayedEmails) ? displayedEmails : [];
  if (list.length === 0) {
    return new Set();
  }

  const next = new Set();
  for (const email of list) {
    if (isEmailRowSelected(email, selectedIds, { isAllInbox })) {
      const key = getEmailSelectionKey(email, { isAllInbox });
      if (key) next.add(key);
    }
  }

  if (next.size === selectedIds.size) {
    let exactMatch = true;
    for (const k of next) {
      if (!selectedIds.has(k)) {
        exactMatch = false;
        break;
      }
    }
    if (exactMatch) return selectedIds;
  }
  return next;
}
