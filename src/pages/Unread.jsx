import { useTranslation } from "../context/LanguageContext";
import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useMail } from "../context/MailContext";
import { MdMailOutline, MdRefresh } from "react-icons/md";
import EmailList from "../components/EmailList";
import EmailDetails from "../components/EmailDetails";
import { useTheme } from "../context/ThemeContext";

import BulkActionsToolbar from "../components/BulkActionsToolbar";
import ReadingPaneLayout from "../components/ReadingPaneLayout";

const Unread = ({ searchQuery }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, readingPaneMode, emailsPerPage } = useTheme();
  const { emails, loading, isRefreshing, fetchError, fetchEmails, refreshEmails, handleToggleStar, handleMoveToTrash, handleMarkRead, handleApplyLabel, handleArchive, handleUnarchive, handleSnooze, openCompose, matchesDateFilter, unreadCounts, isEmailRead, recordEmailOpen, currentPage, dateFilter } = useMail();
  const [selectedEmailUid, setSelectedEmailUid] = useState(null);
  const [selectedEmailOverride, setSelectedEmailOverride] = useState(null);

  const unreadEmails = emails.filter((e) => {
    const uidStr = String(e.uid ?? e.id ?? '');
    if (typeof isEmailRead === 'function') {
      return !isEmailRead(uidStr, e);
    }
    return !e.isRead && !e.read;
  });
  const isSinglePageUnread = !loading && (currentPage || 1) === 1 && unreadEmails.length < (emailsPerPage || 20);
  const unreadCount = (dateFilter && dateFilter !== 'ALL')
    ? visibleEmails.length
    : (isSinglePageUnread
        ? unreadEmails.length
        : Math.max(unreadEmails.length, unreadCounts?.unread ?? 0));
  const baseSelectedEmail = selectedEmailOverride || emails.find((e) => String(e.uid ?? e.id) === String(selectedEmailUid));
  const selectedEmail = baseSelectedEmail ? {
    ...baseSelectedEmail,
    isRead: typeof isEmailRead === 'function' ? isEmailRead(baseSelectedEmail.uid ?? baseSelectedEmail.id, baseSelectedEmail) : Boolean(baseSelectedEmail.isRead ?? baseSelectedEmail.read)
  } : null;

  const [selectedIds, setSelectedIds] = useState(new Set());
  const handleToggleSelect = (uid) => {
    const strUid = String(uid);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(strUid)) next.delete(strUid);
      else next.add(strUid);
      return next;
    });
  };

  useEffect(() => {
    setSelectedEmailUid(null);
    setSelectedEmailOverride(null);
    setSelectedIds(new Set());
  }, [location.pathname]);

  useEffect(() => {
    fetchEmails('unread');
  }, [fetchEmails]);

  useEffect(() => {
    const handleBnxOpenEmail = (event) => {
      const emailToOpen = event?.detail?.email;
      if (!emailToOpen) return;
      const uidStr = String(emailToOpen.uid ?? emailToOpen.id ?? '');
      if (String(selectedEmailUid) !== uidStr && recordEmailOpen) {
        recordEmailOpen(emailToOpen);
      }
      setSelectedEmailOverride(emailToOpen);
      if (uidStr) setSelectedEmailUid(uidStr);
      if ((!emailToOpen.isRead && !emailToOpen.read) && uidStr) {
        handleMarkRead(uidStr, true, emailToOpen);
      }
    };
    window.addEventListener("bnx-open-email", handleBnxOpenEmail);
    return () => window.removeEventListener("bnx-open-email", handleBnxOpenEmail);
  }, [handleMarkRead, recordEmailOpen, selectedEmailUid]);

  const visibleEmails = unreadEmails.filter((e) =>
    typeof matchesDateFilter === 'function' ? matchesDateFilter(e) : true
  );

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validKeys = new Set();
      visibleEmails.forEach((e) => {
        if (e._rowKey) {
          validKeys.add(e._rowKey);
          validKeys.add(`${e._rowKey}__${e.folderName || ''}`);
        }
        validKeys.add(`${e.uid}__${e.folderName || ''}`);
        validKeys.add(String(e.uid));
      });
      const next = new Set();
      prev.forEach((id) => {
        if (validKeys.has(String(id))) {
          next.add(id);
        }
      });
      return next.size === prev.size ? prev : next;
    });
  }, [visibleEmails]);

  const handleSelectEmail = (email) => {
    const uidStr = String(email.uid ?? email.id ?? '');
    if (String(selectedEmailUid) !== uidStr && recordEmailOpen) {
      recordEmailOpen(email);
    }
    setSelectedEmailOverride(email);
    setSelectedEmailUid(uidStr);
    if (!email.isRead && !email.read) {
      handleMarkRead(uidStr, true, email);
    }
  };

  const handleForward = (email) => {
    openCompose({
      forward: true,
      subject: email.subject?.startsWith("Fwd:") ? email.subject : `Fwd: ${email.subject || ""}`,
      originalBody: email.body,
      originalEmail: email,
    });
  };

  const handleReply = (email) => {
    openCompose({
      replyTo: email.senderEmail || email.from,
      subject: `Re: ${email.subject || ""}`,
      originalBody: email.body,
    });
  };

  /* ---------------- MAIN UI ---------------- */
  const detailsComponent = selectedEmail ? (
    <EmailDetails
      emailList={visibleEmails}
      onNavigate={(email) => {
        const uidStr = String(email?.uid ?? email?.id ?? '');
        if (String(selectedEmailUid) !== uidStr && recordEmailOpen) {
          recordEmailOpen(email);
        }
        setSelectedEmailOverride(email);
        setSelectedEmailUid(email.uid);
        if (!email.isRead && !email.read) {
          handleMarkRead(email.uid, true, email);
        }
      }}
      email={selectedEmail}
      onBack={() => {
        setSelectedEmailOverride(null);
        setSelectedEmailUid(null);
      }}
      onClose={() => {
        setSelectedEmailOverride(null);
        setSelectedEmailUid(null);
      }}
      onDelete={(uid) => {
        handleMoveToTrash(
          { uid, folder: selectedEmail?.folderName || "inbox", email: selectedEmail },
          selectedEmail?.folderName || "inbox"
        );
        setSelectedEmailOverride(null);
        setSelectedEmailUid(null);
      }}
      onStar={(uid) => handleToggleStar(uid, selectedEmail?.folderName || "inbox", selectedEmail)}
      onArchive={(uid) => {
        handleArchive(
          { uid, folder: selectedEmail?.folderName || "inbox", email: selectedEmail },
          selectedEmail?.folderName || "inbox"
        );
        setSelectedEmailOverride(null);
        setSelectedEmailUid(null);
      }}
      onUnarchive={(uid) => {
        handleUnarchive(uid);
        setSelectedEmailOverride(null);
        setSelectedEmailUid(null);
      }}
      onReply={handleReply}
      onForward={handleForward}
      onApplyLabel={handleApplyLabel}
      onSnooze={handleSnooze}
    />
  ) : null;

  const headerComponent = selectedIds.size > 0 ? (
    <BulkActionsToolbar
      selectedIds={selectedIds}
      setSelectedIds={setSelectedIds}
      visibleEmails={visibleEmails}
      folder="unread"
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
        <MdMailOutline size={20} className="text-blue-500" />
        Unread
        <span
          className="ml-2 text-xs font-normal"
          style={{ color: theme.subText }}
        >
          ({unreadCount})
        </span>
      </h2>
      <button
        onClick={() => refreshEmails("unread")}
        disabled={loading || isRefreshing}
        className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 disabled:opacity-50 flex items-center justify-center cursor-pointer shrink-0"
        title={t("common.refresh", "Refresh mail")}
      >
        <MdRefresh size={18} className={(loading || isRefreshing) ? "animate-spin" : ""} />
      </button>
    </div>
  );

  const listComponent = (
    <div className="flex-1 flex flex-col overflow-hidden">
      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[50vh]">
          <p className="text-sm font-medium animate-pulse" style={{ color: theme.subText }}>Loading unread emails...</p>
        </div>
      ) : visibleEmails.length === 0 && !fetchError ? (
        <div className="flex flex-col items-center justify-center min-h-[50vh]">
          <MdMailOutline className="text-5xl mb-4 text-gray-300 dark:text-gray-600 opacity-55" />
          <p className="text-base font-semibold" style={{ color: theme.text }}>No unread messages</p>
          <p className="text-sm mt-1" style={{ color: theme.subText }}>Your unread emails will show up here.</p>
        </div>
      ) : (
        <EmailList
          emails={visibleEmails}
          totalEmailsOverride={(dateFilter && dateFilter !== 'ALL') || isSinglePageUnread ? unreadCount : undefined}
          selectedEmailId={selectedEmailUid}
          onSelectEmail={handleSelectEmail}
          onDelete={(uid, folder) => handleMoveToTrash(uid, folder || "inbox")}
          onStar={(uid, folder) => handleToggleStar(uid, folder || "inbox")}
          onArchive={(uid, folder) => handleArchive(uid, folder || "inbox")}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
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

export default Unread;
