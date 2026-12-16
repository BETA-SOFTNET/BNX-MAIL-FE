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

export function isClientPaginatedPathname(pathname = "") {
  const lower = String(pathname || "").trim().toLowerCase();
  return (
    lower === "/important" ||
    lower.startsWith("/important/") ||
    lower === "/all-inbox" ||
    lower.startsWith("/all-inbox/") ||
    lower === "/allinbox" ||
    lower.startsWith("/allinbox/") ||
    lower === "/all-mail" ||
    lower.startsWith("/all-mail/") ||
    lower === "/allmail" ||
    lower.startsWith("/allmail/") ||
    lower === "/scheduled" ||
    lower.startsWith("/scheduled/")
  );
}

/**
 * Computes consistent 1-based position and total count for EmailDetails
 * Prev/Next navigation across both client-paginated folders (e.g., Important,
 * All Inbox, All Mail, Scheduled) and server-paginated folders.
 */
export function computeEmailDetailsPagination({
  email = null,
  emailList = [],
  currentFolder = "",
  visibilityFolder = "",
  pathname = "",
  isScheduled = false,
  dateFilter = "ALL",
  currentPage = 1,
  emailsPerPage = 20,
  totalEmails = 0,
  canChangePage = false,
} = {}) {
  const list = Array.isArray(emailList) ? emailList : [];
  if (list.length === 0) {
    return null;
  }

  const isClientPaginatedView = Boolean(
    isScheduled ||
    isClientPaginatedFolder(currentFolder) ||
    isClientPaginatedFolder(visibilityFolder) ||
    isClientPaginatedPathname(pathname) ||
    (dateFilter && dateFilter !== "ALL")
  );

  const pageSize = Math.max(1, Number(emailsPerPage) || 20);
  const safePage = isClientPaginatedView ? 1 : Math.max(1, Number(currentPage) || 1);
  const startOffset = isClientPaginatedView ? 0 : (safePage - 1) * pageSize;

  const targetRowKey = email?._rowKey ? String(email._rowKey) : null;
  const targetAccountEmail = email?.accountEmail
    ? String(email.accountEmail).trim().toLowerCase()
    : null;
  const targetUid = email?.uid ?? email?.id;
  const targetUidStr = targetUid !== undefined && targetUid !== null ? String(targetUid) : null;
  const targetFolder = email?.folderName ? String(email.folderName).toLowerCase() : null;

  let localIdx = -1;
  if (targetRowKey) {
    localIdx = list.findIndex((e) => e?._rowKey && String(e._rowKey) === targetRowKey);
  }
  if (localIdx === -1 && targetAccountEmail && targetUidStr !== null) {
    localIdx = list.findIndex((e) => {
      const eAcc = e?.accountEmail ? String(e.accountEmail).trim().toLowerCase() : "";
      const eUid = String(e?.uid ?? e?.id ?? "");
      if (eAcc !== targetAccountEmail || eUid !== targetUidStr) return false;
      if (targetFolder && e?.folderName) {
        return String(e.folderName).toLowerCase() === targetFolder;
      }
      return true;
    });
  }
  if (localIdx === -1 && targetUidStr !== null && targetFolder) {
    localIdx = list.findIndex(
      (e) =>
        String(e?.uid ?? e?.id ?? "") === targetUidStr &&
        String(e?.folderName || "").toLowerCase() === targetFolder
    );
  }
  if (localIdx === -1 && targetUidStr !== null) {
    localIdx = list.findIndex((e) => String(e?.uid ?? e?.id ?? "") === targetUidStr);
  }

  const globalPos = localIdx !== -1 ? startOffset + localIdx + 1 : 0;
  const globalTotal = isClientPaginatedView
    ? list.length
    : Math.max(Number(totalEmails) || 0, startOffset + list.length);

  const canGoPrev =
    localIdx > 0 ||
    (!isClientPaginatedView && localIdx === 0 && safePage > 1 && canChangePage);
  const canGoNext =
    (localIdx !== -1 && localIdx < list.length - 1) ||
    (!isClientPaginatedView && localIdx !== -1 && globalPos < globalTotal && canChangePage);

  return {
    isClientPaginatedView,
    safePage,
    startOffset,
    localIdx,
    globalPos,
    globalTotal,
    canGoPrev,
    canGoNext,
  };
}
