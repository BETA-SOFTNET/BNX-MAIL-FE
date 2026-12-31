import { useTranslation } from "../context/LanguageContext";
import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useMail } from "../context/MailContext";
import { useAuth } from "../context/AuthContext";
import { MdAccessTime, MdRefresh } from "react-icons/md";
import EmailList from "../components/EmailList";
import EmailDetails from "../components/EmailDetails";
import { useTheme } from "../context/ThemeContext";
import { isEmailCurrentlySnoozed, deduplicateSnoozedEmails } from "../utils/snoozeStorage";

import BulkActionsToolbar from "../components/BulkActionsToolbar";
import ReadingPaneLayout from "../components/ReadingPaneLayout";

const Snoozed = ({ searchQuery }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, readingPaneMode, emailsPerPage } = useTheme();
  const { user } = useAuth();
  const {
    emails,
    loading,
    isRefreshing,
    fetchError,
    totalEmails,
    currentPage,
    dateFilter,
    fetchEmails,
    refreshEmails,
    handleToggleStar,
    handleMoveToTrash,
    handleApplyLabel,
    handleArchive,
    handleUnarchive,
    handleMarkRead,
    handleSnooze,
    handleUnsnooze,
    isEmailRead,
    openCompose,
    matchesDateFilter,
    recordEmailOpen
  } = useMail();
  const [selectedEmailUid, setSelectedEmailUid] = useState(null);
  const [selectedEmailOverride, setSelectedEmailOverride] = useState(null);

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
    fetchEmails('snoozed');
  }, [fetchEmails]);

  useEffect(() => {
    const handleBnxOpenEmail = (event) => {
      const emailToOpen = event?.detail?.email;
      if (!emailToOpen) return;
      setSelectedEmailOverride(emailToOpen);
      const targetUid = emailToOpen.uid ?? emailToOpen.id;
      if (targetUid !== undefined && targetUid !== null) {
        setSelectedEmailUid(targetUid);
        const unread = typeof isEmailRead === 'function'
          ? !isEmailRead(targetUid, emailToOpen)
          : (!emailToOpen.isRead && !emailToOpen.read);
        if (unread && handleMarkRead) {
          handleMarkRead(targetUid, true, emailToOpen);
        }
      }
    };
    window.addEventListener("bnx-open-email", handleBnxOpenEmail);
    return () => window.removeEventListener("bnx-open-email", handleBnxOpenEmail);
  }, [handleMarkRead, isEmailRead]);

  const visibleEmails = useMemo(() => {
    // 1. Ensure only genuinely snoozed emails are displayed
    const snoozedOnly = (emails || []).filter((e) => e && isEmailCurrentlySnoozed(e, user?.email));
    // 2. Prevent duplicate entries using unique identifier deduplication
    const deduped = deduplicateSnoozedEmails(snoozedOnly);
    // 3. Apply date filter if set
    return deduped.filter((e) =>
      typeof matchesDateFilter === 'function' ? matchesDateFilter(e) : true
    );
  }, [emails, user?.email, matchesDateFilter]);

  const effectiveSnoozedTotal = useMemo(() => {
    if (dateFilter && dateFilter !== 'ALL') {
      return visibleEmails.length;
    }
    if ((currentPage || 1) === 1 && visibleEmails.length < (emailsPerPage || 20)) {
      return visibleEmails.length;
    }
    return Math.max(totalEmails || 0, visibleEmails.length);
  }, [dateFilter, currentPage, emailsPerPage, totalEmails, visibleEmails.length]);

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

  const baseSelectedEmail = selectedEmailOverride || visibleEmails.find((e) => String(e.uid ?? e.id) === String(selectedEmailUid));
  const selectedEmail = baseSelectedEmail ? {
    ...baseSelectedEmail,
    isRead: typeof isEmailRead === 'function' ? isEmailRead(baseSelectedEmail.uid ?? baseSelectedEmail.id, baseSelectedEmail) : Boolean(baseSelectedEmail.isRead ?? baseSelectedEmail.read),
    read: typeof isEmailRead === 'function' ? isEmailRead(baseSelectedEmail.uid ?? baseSelectedEmail.id, baseSelectedEmail) : Boolean(baseSelectedEmail.isRead ?? baseSelectedEmail.read)
  } : null;

  const handleSelectEmail = (email) => {
    const targetUid = email?.uid ?? email?.id;
    if (String(selectedEmailUid) !== String(targetUid) && recordEmailOpen) {
      recordEmailOpen(email);
    }
    setSelectedEmailOverride(null);
    setSelectedEmailUid(targetUid);
    const unread = typeof isEmailRead === 'function'
      ? !isEmailRead(targetUid, email)
      : (!email?.isRead && !email?.read);
    if (unread && handleMarkRead && targetUid !== undefined && targetUid !== null) {
      handleMarkRead(targetUid, true, email);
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
        const targetUid = email?.uid ?? email?.id;
        if (String(selectedEmailUid) !== String(targetUid) && recordEmailOpen) {
          recordEmailOpen(email);
        }
        setSelectedEmailOverride(null);
        setSelectedEmailUid(targetUid);
        const unread = typeof isEmailRead === 'function'
          ? !isEmailRead(targetUid, email)
          : (!email?.isRead && !email?.read);
        if (unread && handleMarkRead && targetUid !== undefined && targetUid !== null) {
          handleMarkRead(targetUid, true, email);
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
        handleMoveToTrash(uid, "snoozed");
        setSelectedEmailOverride(null);
        setSelectedEmailUid(null);
      }}
      onStar={(uid) => handleToggleStar(uid, "snoozed")}
      onArchive={(uid) => {
        handleArchive(uid, "snoozed");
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
      onUnsnooze={async (uid, emailObj) => {
        const ok = await handleUnsnooze(uid, emailObj);
        if (ok) {
          setSelectedEmailOverride(null);
          setSelectedEmailUid(null);
          navigate('/inbox');
        }
        return ok;
      }}
    />
  ) : null;

  const headerComponent = selectedIds.size > 0 ? (

    <BulkActionsToolbar
      selectedIds={selectedIds}
      setSelectedIds={setSelectedIds}
      visibleEmails={visibleEmails}
      folder="snoozed"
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
        <MdAccessTime className="text-blue-500" size={20} /> Snoozed
        <span
          className="ml-2 text-xs font-normal"
          style={{ color: theme.subText }}
        >
          ({effectiveSnoozedTotal})
        </span>
      </h2>
      <button
        onClick={() => {
          setSelectedEmailOverride(null);
          setSelectedIds(new Set());
          refreshEmails("snoozed");
        }}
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
      {visibleEmails.length === 0 && !fetchError ? (
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
          <MdAccessTime className="text-5xl mb-4 text-blue-500 opacity-50" />
          <p
            className="text-base font-semibold mb-1"
            style={{ color: theme.text }}
          >
            No snoozed emails
          </p>
          <p className="text-sm" style={{ color: theme.subText }}>
            Snooze emails to hide them from your inbox until a later time
          </p>
        </div>
      ) : (
        <EmailList
          emails={visibleEmails}
          totalEmailsOverride={effectiveSnoozedTotal}
          selectedEmailId={selectedEmailUid}
          onSelectEmail={handleSelectEmail}
          onStar={(uid) => handleToggleStar(uid, "snoozed")}
          onArchive={(uid) => handleArchive(uid, "snoozed")}
          onUnarchive={(uid) => handleUnarchive(uid)}
          onDelete={(uid) => handleMoveToTrash(uid, "snoozed")}
          onSnooze={handleSnooze}
          onUnsnooze={handleUnsnooze}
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

export default Snoozed;
