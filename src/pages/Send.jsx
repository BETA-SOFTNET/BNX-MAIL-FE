import { useTranslation } from "../context/LanguageContext";
import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useMail } from "../context/MailContext";
import { MdSend, MdRefresh } from "react-icons/md";
import EmailList from "../components/EmailList";
import EmailDetails from "../components/EmailDetails";
import { useTheme } from "../context/ThemeContext";

import BulkActionsToolbar from "../components/BulkActionsToolbar";
import ReadingPaneLayout from "../components/ReadingPaneLayout";
import { formatRecipientsDisplay, expandEmailByRecipients } from "../utils/recipientSuggestions";
import {
  getServerPageDisplayedEmails,
  pruneSelectedIdsToDisplayedEmails,
} from "../utils/paginationSelection";

const Send = ({ searchQuery }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, readingPaneMode, emailsPerPage } = useTheme();
  const { emails, totalEmails, currentPage, dateFilter, customDateRange, loading, isRefreshing, fetchError, fetchEmails, refreshEmails, handleToggleStar, handleMoveToTrash, handleArchive, handleSnooze, handleApplyLabel, handleRemoveLabel, openCompose, matchesDateFilter } = useMail();
  const [selectedEmailUid, setSelectedEmailUid] = useState(null);
  const [selectedRowKey, setSelectedRowKey] = useState(null);
  const [selectedEmailOverride, setSelectedEmailOverride] = useState(null);

  // Slice unique Sent emails to current page size BEFORE recipient expansion so no emails on the page are dropped
  const pageUniqueEmails = useMemo(() => {
    const filtered = emails.filter(
      (e) => typeof matchesDateFilter === 'function' ? matchesDateFilter(e) : true
    );
    const perPage = Math.max(1, Number(emailsPerPage) || 20);
    return filtered.slice(0, perPage);
  }, [emails, matchesDateFilter, emailsPerPage]);

  // Expand each email into separate display rows per recipient (To, Cc, Bcc)
  const visibleEmails = useMemo(
    () => pageUniqueEmails.flatMap((e) => expandEmailByRecipients(e)),
    [pageUniqueEmails]
  );

  const displayedEmails = visibleEmails;

  const selectedEmail = useMemo(() => {
    if (!selectedEmailUid) return null;
    return emails.find((e) => String(e.uid) === String(selectedEmailUid) || (e.id && String(e.id) === String(selectedEmailUid))) ||
      (selectedEmailOverride && (String(selectedEmailOverride.uid) === String(selectedEmailUid) || String(selectedEmailOverride.id) === String(selectedEmailUid)) ? selectedEmailOverride : null);
  }, [emails, selectedEmailUid, selectedEmailOverride]);

  const [selectedIds, setSelectedIds] = useState(new Set());
  const handleToggleSelect = (rowId) => {
    const strId = String(rowId);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(strId)) next.delete(strId);
      else next.add(strId);
      return next;
    });
  };

  useEffect(() => {
    setSelectedEmailUid(null);
    setSelectedRowKey(null);
    setSelectedEmailOverride(null);
    setSelectedIds(new Set());
  }, [location.pathname, currentPage, emailsPerPage, dateFilter, customDateRange]);

  useEffect(() => {
    setSelectedIds((prev) => pruneSelectedIdsToDisplayedEmails(prev, displayedEmails));
  }, [displayedEmails]);

  useEffect(() => {
    const handleOpenEmail = (e) => {
      const email = e.detail?.email;
      const uid = e.detail?.uid;
      if (uid !== undefined && uid !== null) {
        setSelectedEmailUid(uid);
        setSelectedRowKey(email?._rowKey || null);
        if (email) setSelectedEmailOverride(email);
      }
    };
    window.addEventListener('bnx-open-email', handleOpenEmail);
    return () => window.removeEventListener('bnx-open-email', handleOpenEmail);
  }, []);

  useEffect(() => {
    fetchEmails('sent');
  }, [fetchEmails]);

  const handleSelectEmail = (email) => {
    setSelectedEmailUid(email.uid ?? email.id);
    setSelectedRowKey(email._rowKey || null);
    setSelectedEmailOverride(email);
  };

  const handleDelete = (uid) => {
    handleMoveToTrash(uid, 'Sent');
    setSelectedEmailUid(null);
    setSelectedRowKey(null);
  };

  const handleReply = (email) => {
    openCompose({
      replyTo: formatRecipientsDisplay(email) || email.to || email.recipientEmail || email.senderEmail || email.from, // For sent mail, reply to the recipient(s)
      subject: email.subject?.startsWith('Re:') ? email.subject : `Re: ${email.subject || ""}`,
      originalBody: email.body,
      originalEmail: email,
    });
  };

  const handleForward = (email) => {
    openCompose({
      forward: true,
      subject: email.subject?.startsWith('Fwd:') ? email.subject : `Fwd: ${email.subject || ""}`,
      originalBody: email.body,
      originalEmail: email,
    });
  };

  /* ---------------- LOADING ---------------- */
  if (loading && emails.length === 0) {
    return (
      <div
        className="flex items-center justify-center h-screen"
        style={{ backgroundColor: theme.bg }}
      >
        <div className="text-center">
          <div
            className="animate-spin rounded-full h-10 w-10 border-b-2 mx-auto mb-4"
            style={{ borderColor: theme.accent }}
          />
          <p style={{ color: theme.subText }}>Loading sent mail...</p>
        </div>
      </div>
    );
  }

  /* ---------------- MAIN UI ---------------- */
  const detailsComponent = selectedEmail ? (
    <EmailDetails
      emailList={pageUniqueEmails}
      onNavigate={(email) => handleSelectEmail(email)}
      email={selectedEmail}
      onReply={handleReply}
      onForward={handleForward}
      onBack={() => {
        setSelectedEmailUid(null);
        setSelectedRowKey(null);
      }}
      onClose={() => {
        setSelectedEmailUid(null);
        setSelectedRowKey(null);
      }}
      onDelete={(uid) => {
        handleMoveToTrash(uid, "Sent");
        setSelectedEmailUid(null);
        setSelectedRowKey(null);
      }}
      onStar={(uid, f) => handleToggleStar(uid, f || "Sent")}
      onArchive={(uid) => {
        setSelectedEmailUid(null);
        setSelectedRowKey(null);
        setSelectedEmailOverride(null);
        setSelectedIds(new Set());
        handleArchive(uid, "Sent").catch(() => {});
      }}
      onApplyLabel={handleApplyLabel}
      handleRemoveLabel={handleRemoveLabel}
      onRemoveLabel={handleRemoveLabel}
      onSnooze={handleSnooze}
    />
  ) : null;

  const headerComponent = selectedIds.size > 0 ? (
    <BulkActionsToolbar
      selectedIds={selectedIds}
      setSelectedIds={setSelectedIds}
      visibleEmails={displayedEmails}
      folder="sent"
    />
  ) : (
    <div
      className="p-4 sm:p-5 border-b flex items-center justify-between shrink-0 bg-transparent"
      style={{ borderColor: theme.border }}
    >
      <h2
        className="text-base font-bold flex items-center gap-2"
        style={{ color: theme.text }}
      >
        Sent
        <span
          className="ml-2 text-xs font-normal"
          style={{ color: theme.subText }}
        >
          ({totalEmails > 0 ? totalEmails : visibleEmails.length})
        </span>
      </h2>
      <button
        onClick={() => refreshEmails("sent")}
        disabled={loading || isRefreshing}
        className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 disabled:opacity-50 flex items-center justify-center cursor-pointer shrink-0"
        title={t("common.refresh", "Refresh mail")}
      >
        <MdRefresh size={18} className={(loading || isRefreshing) ? "animate-spin" : ""} />
      </button>
    </div>
  );

  const listComponent = (
    <div className="flex-1 flex flex-col overflow-hidden ">
      {emails.length === 0 && !fetchError ? (
        <div className="flex flex-col items-center justify-center min-h-[50vh]">
          <MdSend className="text-5xl mb-4 text-gray-300 dark:text-gray-600 opacity-55" />
          <p className="text-base font-semibold" style={{ color: theme.text }}>No sent emails</p>
        </div>
      ) : (
        <EmailList
          emails={visibleEmails}
          selectedEmailId={selectedEmailUid}
          selectedRowKey={selectedRowKey}
          onSelectEmail={handleSelectEmail}
          onStar={(uid, f) => handleToggleStar(uid, f || "Sent")}
          onDelete={(uid) => {
            handleMoveToTrash(uid, "Sent");
            setSelectedEmailUid(null);
            setSelectedRowKey(null);
          }}
          onArchive={(uid) => {
            setSelectedEmailUid(null);
            setSelectedRowKey(null);
            setSelectedEmailOverride(null);
            setSelectedIds(new Set());
            handleArchive(uid, "Sent").catch(() => {});
          }}
          onSnooze={handleSnooze}
          showTo={true}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          pageEmailCountOverride={pageUniqueEmails.length}
          totalEmailsOverride={dateFilter && dateFilter !== 'ALL' ? pageUniqueEmails.length : undefined}
        />
      )}
    </div>
  );

  return (
    <ReadingPaneLayout
      mode={readingPaneMode || 'no_split'}
      hasSelection={!!selectedEmail}
      listComponent={listComponent}
      detailsComponent={detailsComponent}
      headerComponent={headerComponent}
    />
  );
};

export default Send;
