/**
 * Pure selection and client-pagination helpers strictly scoped to the All Inbox view.
 * Prevents Select All from selecting emails on other pagination pages and prevents
 * UID collisions across multiple linked business accounts.
 */

export function getAllInboxEmailSelectionKey(email) {
  if (!email || typeof email !== 'object') return '';
  if (email._rowKey) return String(email._rowKey);

  const account = email.accountEmail
    ? String(email.accountEmail).trim().toLowerCase()
    : '';
  const uidPart =
    email.uid !== undefined && email.uid !== null && email.uid !== ''
      ? String(email.uid)
      : (email.id !== undefined && email.id !== null ? String(email.id) : '');
  const folder = email.folderName ? String(email.folderName).trim() : '';
  const msgId = email.messageId ? String(email.messageId).trim() : '';

  if (account) {
    return `${account}__${uidPart || msgId}__${folder}`;
  }
  if (uidPart) {
    return `${uidPart}__${folder}`;
  }
  return `${msgId}__${folder}`;
}

export function getAllInboxPaginatedEmails(emails = [], currentPage = 1, emailsPerPage = 20) {
  const list = Array.isArray(emails) ? emails : [];
  const perPage = Math.max(1, Number(emailsPerPage) || 20);
  const totalPages = Math.ceil(list.length / perPage) || 1;
  const safeCurrentPage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startIndex = (safeCurrentPage - 1) * perPage;
  const displayedEmails = list.slice(startIndex, startIndex + perPage);

  return {
    totalPages,
    safeCurrentPage,
    startIndex,
    displayedEmails,
  };
}

export function isAllInboxEmailSelected(email, selectedIds) {
  if (!email || !(selectedIds instanceof Set) || selectedIds.size === 0) return false;
  return selectedIds.has(getAllInboxEmailSelectionKey(email));
}

export function areAllCurrentPageEmailsSelected(displayedEmails = [], selectedIds) {
  if (!Array.isArray(displayedEmails) || displayedEmails.length === 0) return false;
  if (!(selectedIds instanceof Set) || selectedIds.size === 0) return false;
  return displayedEmails.every((email) => isAllInboxEmailSelected(email, selectedIds));
}

export function toggleAllInboxCurrentPageSelection(displayedEmails = [], selectedIds) {
  if (areAllCurrentPageEmailsSelected(displayedEmails, selectedIds)) {
    return new Set();
  }
  const next = new Set();
  for (const email of displayedEmails || []) {
    const key = getAllInboxEmailSelectionKey(email);
    if (key) next.add(key);
  }
  return next;
}

export function filterSelectedEmailsForCurrentPage(displayedEmails = [], selectedIds) {
  if (!Array.isArray(displayedEmails) || !(selectedIds instanceof Set) || selectedIds.size === 0) {
    return [];
  }
  const seen = new Set();
  const result = [];
  for (const email of displayedEmails) {
    const key = getAllInboxEmailSelectionKey(email);
    if (key && selectedIds.has(key) && !seen.has(key)) {
      seen.add(key);
      result.push(email);
    }
  }
  return result;
}
