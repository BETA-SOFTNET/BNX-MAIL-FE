import { useTranslation } from "../context/LanguageContext";
import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useMail } from "../context/MailContext";
import { useAuth } from "../context/AuthContext";
import { MdLabelImportant } from "react-icons/md";
import EmailList from "../components/EmailList";
import EmailDetails from "../components/EmailDetails";
import { useTheme } from "../context/ThemeContext";
import BulkActionsToolbar from "../components/BulkActionsToolbar";
import ReadingPaneLayout from "../components/ReadingPaneLayout";
import { getDraftAttachments } from "../utils/draftAttachmentStorage";
import { isExcludedFromImportant, buildSortedImportantEmailList } from "../utils/importantStorage";

const isDraftEmail = (email) => {
  if (!email) return false;
  const folder = email.folderName?.toLowerCase();
  return folder === 'draft' || folder === 'drafts' || email.isDraft === true || email.draft === true;
};

const Important = ({ searchQuery }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { theme, readingPaneMode } = useTheme();
  const {
    emails,
    loading,
    isRefreshing,
    fetchEmails,
    refreshEmails,
    handleToggleStar,
    handleToggleImportant,
    isEmailImportant,
    isEmailImportantEligible,
    recordEmailOpen,
    handleMoveToTrash,
    handleMarkRead,
    handleApplyLabel,
    handleArchive,
    handleUnarchive,
    handleSnooze,
    openCompose,
    matchesDateFilter,
    dateFilter,
    currentPage,
    isEmailRead,
    isEmailPinned,
    pinnedIds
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
    setSelectedIds(new Set());
  }, [currentPage]);

  useEffect(() => {
    const handleOpenEmail = (e) => {
      const email = e.detail?.email;
      const uid = e.detail?.uid;
      if (uid !== undefined && uid !== null) {
        if (String(selectedEmailUid) !== String(uid) && email && recordEmailOpen) {
          recordEmailOpen(email);
        }
        setSelectedEmailUid(uid);
        if (email) setSelectedEmailOverride(email);
        const unread = email && (typeof isEmailRead === 'function'
          ? !isEmailRead(uid, email)
          : (!email.isRead && !email.read));
        if (unread && handleMarkRead) {
          handleMarkRead(uid, true, email);
        }
      }
    };
    window.addEventListener('bnx-open-email', handleOpenEmail);
    return () => window.removeEventListener('bnx-open-email', handleOpenEmail);
  }, [handleMarkRead, isEmailRead, recordEmailOpen, selectedEmailUid]);

  useEffect(() => {
    const handleShortcutAction = (e) => {
      if (e.detail?.handled) return;
      const action = e.detail?.action;
      if (!action) return;

      if (action === "back") {
        if (selectedEmailUid) {
          e.detail.handled = true;
          setSelectedEmailUid(null);
        } else if (selectedIds.size > 0) {
          e.detail.handled = true;
          setSelectedIds(new Set());
        }
      } else if (action === "delete") {
        if (!selectedEmailUid && selectedIds.size > 0) {
          e.detail.handled = true;
          handleMoveToTrash(Array.from(selectedIds), "important");
          setSelectedIds(new Set());
        }
      } else if (action === "archive") {
        if (!selectedEmailUid && selectedIds.size > 0) {
          e.detail.handled = true;
          const items = Array.from(selectedIds).map((id) => ({ uid: id, folder: "important" }));
          setSelectedIds(new Set());
          handleArchive(items, "important").catch(() => {});
        }
      }
    };

    window.addEventListener("bnx-shortcut-action", handleShortcutAction);
    return () => window.removeEventListener("bnx-shortcut-action", handleShortcutAction);
  }, [selectedEmailUid, selectedIds, handleMoveToTrash, handleArchive]);

  useEffect(() => {
    fetchEmails('important');
  }, [fetchEmails]);

  const sortedEmails = useMemo(() => {
    return buildSortedImportantEmailList(emails, {
      user,
      isEmailImportant,
      isEmailImportantEligible,
      isEmailPinned,
      matchesDateFilter,
      viewFolder: 'important',
    });
  }, [emails, user, isEmailImportant, isEmailImportantEligible, isEmailPinned, pinnedIds, matchesDateFilter]);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validKeys = new Set();
      sortedEmails.forEach((e) => {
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
  }, [sortedEmails]);

  const baseSelectedEmail = sortedEmails.find((e) => String(e.uid ?? e.id) === String(selectedEmailUid)) ||
    (selectedEmailOverride && (String(selectedEmailOverride.uid ?? selectedEmailOverride.id) === String(selectedEmailUid)) ? selectedEmailOverride : null);
  const selectedEmail = baseSelectedEmail ? {
    ...baseSelectedEmail,
    isRead: typeof isEmailRead === 'function' ? isEmailRead(baseSelectedEmail.uid ?? baseSelectedEmail.id, baseSelectedEmail) : Boolean(baseSelectedEmail.isRead ?? baseSelectedEmail.read)
  } : null;

  const handleSelectEmail = (email) => {
    if (isDraftEmail(email)) {
      const restored = getDraftAttachments(email);
      const enrichedEmail = {
        ...email,
        attachments: (restored && restored.length > 0) ? restored : email.attachments,
        attachmentsJson: (restored && restored.length > 0) ? JSON.stringify(restored) : email.attachmentsJson,
      };
      openCompose({ draft: enrichedEmail });
      return;
    }
    const targetUid = email.uid ?? email.id;
    if (String(selectedEmailUid) !== String(targetUid) && recordEmailOpen) {
      recordEmailOpen(email);
    }
    setSelectedEmailOverride(null);
    setSelectedEmailUid(email.uid);
    const unread = typeof isEmailRead === 'function'
      ? !isEmailRead(email.uid ?? email.id, email)
      : (!email.isRead && !email.read);
    if (unread && handleMarkRead) {
      handleMarkRead(email.uid ?? email.id, true, email);
    }
  };

  const handleDelete = (uid, folder) => {
    const email = sortedEmails.find((e) => String(e.uid) === String(uid));
    const targetFolder = folder || email?.folderName || 'important';
    handleMoveToTrash(uid, targetFolder);
    setSelectedEmailUid(null);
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
      visibilityFolder="important"
      emailList={sortedEmails}
      onNavigate={(email) => {
        const targetUid = email.uid ?? email.id;
        if (String(selectedEmailUid) !== String(targetUid) && recordEmailOpen) {
          recordEmailOpen(email);
        }
        setSelectedEmailOverride(null);
        setSelectedEmailUid(email.uid);
        const unread = typeof isEmailRead === 'function'
          ? !isEmailRead(email.uid ?? email.id, email)
          : (!email.isRead && !email.read);
        if (unread && handleMarkRead) {
          handleMarkRead(email.uid ?? email.id, true, email);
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
        handleDelete(uid, selectedEmail?.folderName);
      }}
      onStar={(uid, f) => handleToggleStar(uid, f || "important")}
      onArchive={(uid) => {
        handleArchive(uid, "important");
        setSelectedEmailUid(null);
      }}
      onUnarchive={(uid) => {
        handleUnarchive(uid);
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
      visibleEmails={sortedEmails}
      folder="important"
      visibilityFolder="important"
    />
  ) : (
    <div className="flex flex-col border-b border-gray-100 dark:border-gray-800 bg-transparent shrink-0">
      <div className="flex px-4 pt-1 items-center gap-2 sm:gap-3 text-sm font-medium">
        {/* Important Heading */}
        <div className="flex items-center gap-2 py-3 px-2 whitespace-nowrap cursor-default font-medium text-sm text-black dark:text-white">
          <MdLabelImportant size={18} className="text-[#eab308] shrink-0" />
          <span className="text-black dark:text-white font-medium text-sm leading-none">
            {t("sidebar.important", "Important")}
          </span>
        </div>
      </div>
    </div>
  );

  const listComponent = (
    <div className="flex-1 flex flex-col overflow-hidden">
      {loading && <div className="p-4 text-center text-xs opacity-60">Loading emails...</div>}
      <EmailList
        emails={sortedEmails}
        selectedEmailId={selectedEmailUid}
        onSelectEmail={handleSelectEmail}
        onDelete={(uid) => handleMoveToTrash(uid, "important")}
        onStar={(uid, f) => handleToggleStar(uid, f || "important")}
        onArchive={(uid) => handleArchive(uid, "important")}
        onSnooze={handleSnooze}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        totalEmailsOverride={dateFilter && dateFilter !== 'ALL' ? sortedEmails.length : undefined}
      />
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

export default Important;
