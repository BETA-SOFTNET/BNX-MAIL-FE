import { useTranslation } from "../context/LanguageContext";
import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { useLocation } from "react-router-dom";
import { MdArchive, MdUnarchive, MdDelete, MdStar, MdStarBorder, MdAccessTime, MdWbSunny, MdNightsStay, MdToday, MdEvent, MdUpdate, MdDateRange, MdKeyboardArrowLeft, MdKeyboardArrowRight, MdAttachFile, MdRestore, MdAlarmOff, MdPushPin } from "react-icons/md";
import { useAuth } from "../context/AuthContext";
import ResponsiveComposeButton from "./ResponsiveComposeButton";
import { useTheme } from "../context/ThemeContext";
import { useMail } from "../context/MailContext";
import { getEmailPreviewSnippet } from "../utils/htmlUtils";
import {
  formatRecipientsDisplay,
  getRecipientFullTooltip,
  getParsedRecipientGroups,
  extractEmailAddresses,
  isSelfSentEmail
} from "../utils/recipientSuggestions";
import {
  getSnoozeOptions as getStorageSnoozeOptions,
  formatSnoozeSchedule,
  getLocalDatetimeInputString,
  parseLocalDatetimeString,
} from "../utils/snoozeStorage";
import {
  isLabelVisibleInMessageList,
  findSystemLabelDefinition
} from "../utils/labelPreferences";
import { getFullLabelPath } from "../utils/labelHierarchy";
import { getAllInboxEmailSelectionKey } from "../utils/allInboxSelection";
import { getEmailSelectionKey, isEmailRowSelected } from "../utils/paginationSelection";

const EmailList = ({
  emails,
  selectedEmailId,
  selectedRowKey = null,
  onSelectEmail,
  onDelete,
  onRestore,
  onStar,
  onArchive,
  onUnarchive,
  onSnooze,
  onUnsnooze,
  showTo = false,
  selectedIds = new Set(),
  onToggleSelect,
  isArchiveFolder = false,
  isTrash = false,
  isScheduled = false,
  isSpam = false,
  totalEmailsOverride,
  pageEmailCountOverride,
}) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const { theme, emailsPerPage, backgroundImage } = useTheme();
  const { openCompose, isComposeOpen, totalEmails, currentPage, handlePageChange, loading, fetchError, refreshEmails, labels, handleSnooze: contextHandleSnooze, handleUnsnooze: contextHandleUnsnooze, dateFilter, resetDateFilter, currentFolder, isEmailStarred, isEmailRead, isEmailPinned, handleTogglePin } = useMail();
  const isAllInbox = location.pathname === '/all-inbox' || currentFolder?.toLowerCase() === 'all-inbox' || currentFolder?.toLowerCase() === 'allinbox';
  const [, setPrefsTick] = useState(0);
  useEffect(() => {
    const handlePrefsChange = () => setPrefsTick((t) => t + 1);
    window.addEventListener("bnx-label-prefs-changed", handlePrefsChange);
    return () => window.removeEventListener("bnx-label-prefs-changed", handlePrefsChange);
  }, []);
  const isTrashFolder = Boolean(
    isTrash ||
    currentFolder?.toLowerCase() === 'trash' ||
    currentFolder?.toLowerCase() === 'deleted' ||
    location.pathname === '/trash' ||
    location.pathname?.startsWith('/trash') ||
    location.pathname?.includes('trash')
  );
  const isScheduledFolder = Boolean(
    isScheduled ||
    currentFolder?.toLowerCase() === 'scheduled' ||
    location.pathname === '/scheduled' ||
    location.pathname?.startsWith('/scheduled/')
  );
  const isSpamFolder = Boolean(
    isSpam ||
    currentFolder?.toLowerCase() === 'spam' ||
    location.pathname === '/spam' ||
    location.pathname?.startsWith('/spam') ||
    location.pathname?.includes('spam')
  );
  const isSentFolder = Boolean(
    showTo ||
    currentFolder?.toLowerCase() === 'sent' ||
    location.pathname === '/sent' ||
    location.pathname?.startsWith('/sent/')
  );
  const isSnoozedFolder = Boolean(
    currentFolder?.toLowerCase() === 'snoozed' ||
    location.pathname === '/snoozed' ||
    location.pathname?.startsWith('/snoozed/')
  );
  const isAllMailFolder = Boolean(
    currentFolder?.toLowerCase() === 'all-mail' ||
    currentFolder?.toLowerCase() === 'allmail' ||
    location.pathname === '/all-mail' ||
    location.pathname === '/allmail' ||
    location.pathname?.startsWith('/all-mail/') ||
    location.pathname?.startsWith('/allmail/')
  );
  const isImportantFolder = Boolean(
    currentFolder?.toLowerCase() === 'important' ||
    location.pathname === '/important' ||
    location.pathname?.startsWith('/important/')
  );
  const snoozeAction = onSnooze || contextHandleSnooze;
  const unsnoozeAction = onUnsnooze || contextHandleUnsnooze;

  const [snoozeOpenUid, setSnoozeOpenUid] = useState(null);
  const [customPickerUid, setCustomPickerUid] = useState(null);
  const [customDateTime, setCustomDateTime] = useState("");
  const [snoozeCoords, setSnoozeCoords] = useState({ top: 0, right: 0 });

  // Pagination logic
  const isClientPaginated = Boolean(isScheduledFolder || isAllMailFolder || isImportantFolder || isAllInbox);
  const resolvedTotal = totalEmailsOverride !== undefined && totalEmailsOverride !== null
    ? totalEmailsOverride
    : totalEmails;
  const pageCountForSummary = pageEmailCountOverride !== undefined && pageEmailCountOverride !== null
    ? pageEmailCountOverride
    : emails.length;
  const effectiveTotal = isClientPaginated
    ? emails.length
    : Math.max(resolvedTotal || 0, pageCountForSummary);
  const totalPages = Math.ceil(effectiveTotal / emailsPerPage) || 1;
  const safeCurrentPage = Math.min(Math.max(1, currentPage || 1), totalPages);
  const startIndex = (safeCurrentPage - 1) * emailsPerPage;
  const displayedEmails = isClientPaginated
    ? emails.slice(startIndex, startIndex + emailsPerPage)
    : (pageEmailCountOverride !== undefined && pageEmailCountOverride !== null
        ? emails
        : emails.slice(0, emailsPerPage));

  useEffect(() => {
    if (!loading && effectiveTotal > 0 && currentPage > totalPages && typeof handlePageChange === 'function') {
      handlePageChange(totalPages);
    }
  }, [loading, effectiveTotal, currentPage, totalPages, handlePageChange]);

  const getRenderSnoozeOptions = () => {
    const iconMap = {
      later_today: <MdToday size={18} className="text-amber-500" />,
      tomorrow: <MdWbSunny size={18} className="text-yellow-500" />,
      this_weekend: <MdNightsStay size={18} className="text-purple-500" />,
      next_week: <MdUpdate size={18} className="text-emerald-500" />
    };
    return getStorageSnoozeOptions().map((opt) => ({
      ...opt,
      icon: iconMap[opt.key || opt.id] || <MdAccessTime size={18} className="text-blue-500" />
    }));
  };

  const currentPageCount = !isClientPaginated && pageEmailCountOverride !== undefined && pageEmailCountOverride !== null
    ? pageEmailCountOverride
    : displayedEmails.length;
  const displayStart = effectiveTotal > 0 && currentPageCount > 0 ? startIndex + 1 : 0;
  const displayEnd = currentPageCount > 0
    ? Math.min(startIndex + currentPageCount, effectiveTotal)
    : 0;

  const paginationControls = effectiveTotal > 0 && (
    <div className="flex items-center justify-between gap-2 pl-4 pr-4 lg:px-6 py-4 border-t border-gray-100 dark:border-gray-800/60 bg-transparent shrink-0">
      <div className="text-[11px] sm:text-sm text-gray-500 dark:text-gray-400 shrink-0">
        Showing{' '}
        <span className="font-medium text-gray-700 dark:text-gray-300">{displayStart}</span>
        {' '}to{' '}
        <span className="font-medium text-gray-700 dark:text-gray-300">{displayEnd}</span>
        {' '}of <span className="font-medium text-gray-700 dark:text-gray-300">{effectiveTotal}</span>
        {' '}emails
      </div>
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <button
          onClick={() => handlePageChange(Math.max(1, safeCurrentPage - 1))}
          disabled={safeCurrentPage <= 1}
          className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-500 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          <MdKeyboardArrowLeft size={20} />
        </button>
        <span className="text-sm font-medium text-gray-600 dark:text-gray-400 px-2">
          {safeCurrentPage} / {totalPages}
        </span>
        <button
          onClick={() => handlePageChange(Math.min(totalPages, safeCurrentPage + 1))}
          disabled={safeCurrentPage >= totalPages}
          className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-500 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          <MdKeyboardArrowRight size={20} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      {snoozeOpenUid && (
        <>
          {/* Invisible backdrop to capture outside clicks like Gmail */}
          <div
            onClick={(e) => { e.stopPropagation(); setSnoozeOpenUid(null); setCustomPickerUid(null); }}
            className="fixed inset-0 z-[99998]"
          />
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ top: `${snoozeCoords.top}px`, right: `${snoozeCoords.right}px` }}
            className="fixed w-64 rounded-xl shadow-2xl z-[99999] border bg-white dark:bg-neutral-900 border-gray-200 dark:border-neutral-800 overflow-hidden text-sm flex flex-col py-1.5 animate-fadeIn"
          >
            <div className="px-4 py-2 font-semibold text-gray-700 dark:text-gray-200 border-b border-gray-100 dark:border-neutral-800 flex items-center justify-between">
              <span>Snooze until...</span>
              <button
                onClick={() => { setSnoozeOpenUid(null); setCustomPickerUid(null); }}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                ✕
              </button>
            </div>

            {customPickerUid === snoozeOpenUid ? (
              <div className="p-4 flex flex-col gap-3">
                <label className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Select Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={customDateTime}
                  min={getLocalDatetimeInputString(new Date())}
                  onChange={(e) => setCustomDateTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800 text-gray-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex gap-2 justify-end mt-2">
                  <button
                    onClick={() => setCustomPickerUid(null)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800"
                  >
                    Back
                  </button>
                  <button
                    onClick={() => {
                      if (!customDateTime) {
                        toast.error("Please select a valid date and time.");
                        return;
                      }
                      const dateObj = parseLocalDatetimeString(customDateTime);
                      if (!dateObj || isNaN(dateObj.getTime())) {
                        toast.error("Please select a valid date and time.");
                        return;
                      }
                      if (dateObj.getTime() <= Date.now()) {
                        toast.error("Please select a future date and time.");
                        return;
                      }
                      const targetEmail = emails.find((e) => String(e.uid ?? e.id) === String(snoozeOpenUid));
                      const targetFolder = targetEmail?.folderName || currentFolder || 'INBOX';
                      snoozeAction?.(snoozeOpenUid, dateObj.toISOString(), targetFolder, targetEmail);
                      setSnoozeOpenUid(null);
                      setCustomPickerUid(null);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-500/20 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <>
                {isSnoozedFolder && (
                  <>
                    <button
                      onClick={() => {
                        const targetEmail = emails.find((e) => String(e.uid ?? e.id) === String(snoozeOpenUid));
                        unsnoozeAction?.(snoozeOpenUid, targetEmail);
                        setSnoozeOpenUid(null);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] flex items-center gap-3 cursor-pointer transition-colors text-blue-600 dark:text-blue-400 font-semibold"
                    >
                      <MdAlarmOff size={18} className="text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Unsnooze / Return to Inbox</span>
                    </button>
                    <div className="border-t border-gray-100 dark:border-neutral-800 my-1" />
                  </>
                )}
                {getRenderSnoozeOptions().map((opt, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      const targetEmail = emails.find((e) => String(e.uid ?? e.id) === String(snoozeOpenUid));
                      const targetFolder = targetEmail?.folderName || currentFolder || 'INBOX';
                      const snoozeDate = opt.date || opt.time;
                      if (!snoozeDate) return;
                      snoozeAction?.(snoozeOpenUid, snoozeDate.toISOString(), targetFolder, targetEmail);
                      setSnoozeOpenUid(null);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 truncate">
                      {opt.icon}
                      <span className="text-gray-800 dark:text-gray-200 font-medium truncate">{opt.label}</span>
                    </div>
                    <span className="text-xs text-gray-400 dark:text-gray-500 shrink-0">{opt.display}</span>
                  </button>
                ))}

                <div className="border-t border-gray-100 dark:border-neutral-800 my-1"></div>

                <button
                  onClick={() => {
                    setCustomPickerUid(snoozeOpenUid);
                    const defaultCustom = new Date(Date.now() + 3600000);
                    setCustomDateTime(getLocalDatetimeInputString(defaultCustom));
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] flex items-center gap-3 cursor-pointer transition-colors text-blue-500 dark:text-blue-400 font-medium"
                >
                  <MdDateRange size={18} />
                  <span>Select date & time</span>
                </button>
              </>
            )}
          </div>
        </>
      )}

      {loading && (
        <div className="h-0.5 w-full bg-blue-500/20 overflow-hidden relative shrink-0">
          <div className="absolute h-full bg-blue-500 w-1/3 rounded-full animate-bounce" style={{ left: '0', animation: 'indeterminate 1.5s infinite ease-in-out' }} />
          <style>{`
            @keyframes indeterminate {
              0% { left: -33%; width: 33%; }
              50% { left: 50%; width: 50%; }
              100% { left: 100%; width: 33%; }
            }
          `}</style>
        </div>
      )}
      <div className={`flex-1 overflow-y-auto bg-transparent hidden-scrollbar transition-opacity duration-300 pb-16 lg:pb-0 ${loading ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
        {loading && emails.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[50vh] text-gray-400 p-8">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-base font-medium text-gray-500 dark:text-gray-400">Loading messages...</p>
          </div>
        ) : fetchError && emails.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[50vh] text-gray-400 p-8">
            <span className="text-5xl mb-4 opacity-75">⚠️</span>
            <p className="text-base font-medium text-gray-600 dark:text-gray-300">{fetchError}</p>
            {typeof refreshEmails === 'function' && (
              <button
                type="button"
                onClick={() => refreshEmails(currentFolder)}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : emails.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[50vh] text-gray-400 p-8">
            <span className="text-5xl mb-4 opacity-75">📭</span>
            <p className="text-base font-medium text-gray-500 dark:text-gray-400">Your folder is empty</p>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800/60">
            {displayedEmails.map((email, i) => {
              const isSentView = Boolean(
                showTo ||
                currentFolder?.toLowerCase() === 'sent' ||
                location.pathname === '/sent' ||
                location.pathname?.startsWith('/sent/')
              );
              const isInboxView = Boolean(
                currentFolder?.toLowerCase() === 'inbox' ||
                currentFolder?.toLowerCase() === 'all-inbox' ||
                currentFolder?.toLowerCase() === 'allinbox' ||
                currentFolder?.toLowerCase() === 'unread' ||
                location.pathname === '/inbox' ||
                location.pathname === '/all-inbox' ||
                location.pathname === '/unread'
              );
              const isEmailSelfSent = Boolean(isSelfSentEmail(email, user?.email));
              const isSentFolder = isSentView || (!isInboxView && email.folderName?.toLowerCase() === 'sent');
              const isSentByUser = isSentView || (!isInboxView && isSentFolder && !isEmailSelfSent);
              const recipientGroups = isSentByUser ? getParsedRecipientGroups(email) : null;
              const recipientBadge = email._displayRecipientType || (recipientGroups?.to?.length > 0 ? 'TO' : (recipientGroups?.cc?.length > 0 ? 'CC' : (recipientGroups?.bcc?.length > 0 ? 'BCC' : 'TO')));
              const recipientText = email._displayRecipient || (isSentByUser ? formatRecipientsDisplay(email) : '');
              const sender = isSentByUser ? recipientText : (email.from || email.senderEmail);
              const recipientTooltip = isSentByUser
                ? (email._displayRecipient
                    ? `${recipientBadge}: ${email._displayRecipient}`
                    : (getRecipientFullTooltip(email) || recipientText))
                : sender;
              const strUid = String(email.uid ?? email.id ?? '');
              const isRead = typeof isEmailRead === 'function'
                ? isEmailRead(strUid, email)
                : Boolean(email.isRead ?? email.read);
              const isUnread = !isRead;
              const isSelected = selectedRowKey
                ? selectedRowKey === email._rowKey
                : (selectedEmailId === email._rowKey || selectedEmailId === email.uid || selectedEmailId === String(email.uid) || selectedEmailId === `${email.uid}__${email.folderName || ''}`);
              const isActuallyArchived = isArchiveFolder || email.folderName?.toLowerCase() === "archive";
              const isChecked = isEmailRowSelected(email, selectedIds, { isAllInbox });
              const isRowTrash = Boolean(
                isTrashFolder ||
                email.folderName?.toLowerCase() === 'trash' ||
                email.folderName?.toLowerCase() === 'deleted' ||
                email.isTrash === true ||
                email.deleted === true
              );
              const isScheduledRow = Boolean(isScheduledFolder || email.folderName?.toLowerCase() === 'scheduled');
              const isRowSpam = Boolean(
                isSpamFolder ||
                email.folderName?.toLowerCase() === 'spam' ||
                email.isSpam === true
              );
              const itemUid = email.uid ?? email.id;
              const isItemPinned = Boolean(email.isPinned || (typeof isEmailPinned === 'function' && isEmailPinned(itemUid, email)));

              return (
                <div
                  key={email._rowKey || `${email.uid !== undefined && email.uid !== null ? email.uid : (email.id || i)}__${email.folderName || ''}__${i}`}
                  onClick={() => onSelectEmail(email)}
                  className={`group flex items-center gap-1.5 sm:gap-3 py-2 sm:py-2.5 px-2 sm:px-4 cursor-pointer relative transition-colors duration-150 select-none ${snoozeOpenUid === email.uid ? 'z-50' : 'z-10'}
                    ${isChecked
                      ? "bg-blue-50/70 dark:bg-blue-950/30 border-l-[3px] border-blue-500"
                      : isSelected
                        ? "bg-primary/5 dark:bg-primary/10 border-l-[3px] border-primary"
                        : isItemPinned
                          ? isUnread
                            ? "bg-blue-50/25 dark:bg-blue-950/20 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 border-l-[3px] border-blue-500/80"
                            : "bg-blue-50/15 dark:bg-blue-950/10 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 border-l-[3px] border-blue-500/80"
                          : isUnread
                            ? "bg-black/[0.01] dark:bg-white/[0.02] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] border-l-[3px] border-transparent"
                            : "bg-transparent hover:bg-black/[0.02] dark:hover:bg-white/[0.02] border-l-[3px] border-transparent"
                    }`}
                >
                  {/* Checkbox */}
                  <div className="flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer bg-white dark:bg-[#1e1e1e]"
                      checked={isChecked}
                      onChange={(e) => {
                        e.stopPropagation();
                        const toggleKey = isAllInbox
                          ? getAllInboxEmailSelectionKey(email)
                          : getEmailSelectionKey(email, { isAllInbox: false });
                        onToggleSelect?.(toggleKey);
                      }}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>

                  {/* Star Button */}
                  {!isRowTrash && !isRowSpam && (
                    <div className="flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        const isDraft = email.folderName?.toLowerCase() === "draft" ||
                          email.folderName?.toLowerCase() === "drafts" ||
                          email.isDraft === true ||
                          email.draft === true ||
                          currentFolder?.toLowerCase() === "draft" ||
                          currentFolder?.toLowerCase() === "drafts";
                        const itemFolder = isDraft ? "draft" : (email.folderName || currentFolder);
                        const isItemStarred = typeof isEmailStarred === 'function'
                          ? isEmailStarred(itemUid, itemFolder, email)
                          : Boolean(email.starred || email.isStarred);
                        return (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onStar?.(itemUid, itemFolder);
                            }}
                            className="inline-flex items-center justify-center p-1 rounded-full cursor-pointer text-gray-400 dark:text-gray-500 hover:bg-gray-200/75 dark:hover:bg-white/10 transition-colors duration-150"
                            title={isItemStarred ? "Unstar" : "Star"}
                            aria-label={isItemStarred ? "Unstar email" : "Star email"}
                          >
                            {isItemStarred ? (
                              <MdStar size={20} className="text-yellow-500 fill-current" />
                            ) : (
                              <MdStarBorder size={20} className="text-gray-400 dark:text-gray-500" />
                            )}
                          </button>
                        );
                      })()}
                    </div>
                  )}

                  {/* Pinned Visual Indicator */}
                  {isItemPinned && (
                    <div className="flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePin?.(itemUid, email);
                        }}
                        className="inline-flex items-center justify-center p-1 rounded-full cursor-pointer text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors duration-150"
                        title="Pinned - Click to unpin"
                        aria-label="Pinned email - Click to unpin"
                      >
                        <MdPushPin size={18} className="rotate-45 fill-current" />
                      </button>
                    </div>
                  )}

                  {/* Sender Name / Recipient Names */}
                  <div 
                    className={`${isSentByUser ? 'w-36 sm:w-48 md:w-56 lg:w-64 max-w-[280px]' : 'w-24 sm:w-32 md:w-36 lg:w-44'} shrink-0 truncate pr-1 sm:pr-2.5`}
                    title={recipientTooltip}
                  >
                    <span
                      className={`text-xs sm:text-sm ${isUnread
                        ? "font-bold text-gray-900 dark:text-gray-100"
                        : "font-medium text-gray-600 dark:text-gray-300"
                        }`}
                    >
                      {email.folderName?.toLowerCase() === "draft" ||
                      email.folderName?.toLowerCase() === "drafts" ||
                      email.isDraft === true ||
                      email.draft === true ||
                      currentFolder?.toLowerCase() === "draft" ||
                      currentFolder?.toLowerCase() === "drafts" ? (
                        <span className="text-red-500 font-bold italic tracking-wide">Draft</span>
                      ) : isSentByUser ? (
                        <span className="flex items-center gap-1 min-w-0" title={recipientTooltip}>
                          <span className="text-[9px] font-bold border border-current px-0.5 rounded-sm opacity-50 shrink-0">{recipientBadge}</span>
                          <span className="truncate">{recipientText || "Unknown"}</span>
                        </span>
                      ) : (() => {
                        if (!sender) return "Unknown";
                        const isSenderMe = Boolean(user?.email && extractEmailAddresses(sender).includes(user.email.toLowerCase()));
                        if (sender.includes("<")) {
                          const namePart = sender.split("<")[0].replace(/^["'\s]+|["'\s]+$/g, "").trim();
                          if (namePart) return namePart;
                          const emailInside = sender.match(/<([^>]+)>/)?.[1];
                          if (emailInside) return isSenderMe ? "me" : emailInside.split("@")[0];
                        }
                        return isSenderMe ? "me" : (sender.split("@")[0] || sender);
                      })()}
                    </span>
                  </div>

                  {/* Subject & Snippet */}
                  <div className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 pr-1 sm:pr-3">
                    {!isAllInbox && email.accountEmail && (
                      <span className="shrink-0 text-[9px] font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/30 px-1.5 py-0.5 rounded-md select-none hidden md:inline" title={`Account: ${email.accountEmail}`}>
                        {email.accountEmail.split('@')[0].toUpperCase()}
                      </span>
                    )}
                    <div 
                      className="flex-1 min-w-0 truncate text-xs sm:text-sm"
                      title={email.subject || "(No Subject)"}
                    >
                      <span
                        className={`${
                          isUnread
                            ? "font-bold text-gray-900 dark:text-gray-100"
                            : "font-medium text-gray-800 dark:text-gray-200"
                        }`}
                      >
                        {email.subject || "(No Subject)"}
                      </span>
                      {(() => {
                        const snippet = getEmailPreviewSnippet(email);
                        if (!snippet) return null;
                        return (
                          <span className="text-gray-400 dark:text-gray-500 font-normal hidden sm:inline">
                            {" — "}{snippet}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Labels */}
                  {email.labels && email.labels.length > 0 && (
                    <div className="hidden sm:flex gap-1 shrink-0 mr-2 select-none">
                      {email.labels
                        .filter((label) => {
                          const labelId = typeof label === 'string' ? label : (label.id || label.name);
                          return isLabelVisibleInMessageList(labelId, null, label);
                        })
                        .map((label) => {
                        const labelId = typeof label === 'string' ? label : (label.id || label.name);
                        const labelName = typeof label === 'string' ? label : (label.name || label.id);
                        const matchedSys = findSystemLabelDefinition(label);
                        const customObj = typeof label === 'object' ? label : (labels || []).find(l => String(l.id) === String(labelId) || l.name === labelName);
                        const fullPath = customObj ? getFullLabelPath(customObj, labels) : labelName;
                        const labelColor = typeof label === 'string'
                          ? (labels.find(l => l.name === label || l.id === label)?.colorHex || matchedSys?.colorHex || '#135bec')
                          : (label.colorHex || matchedSys?.colorHex || '#135bec');
                        return (
                          <span
                            key={labelId}
                            title={fullPath}
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-tight text-white border border-black/5 dark:border-white/5"
                            style={{ backgroundColor: labelColor }}
                          >
                            {labelName}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Attachment indicator */}
                  {(email.hasAttachments || (email.attachments && email.attachments.length > 0)) && (
                    <span className="text-gray-400 dark:text-gray-500 shrink-0 mr-1.5 flex items-center select-none" title="Has attachments">
                      <MdAttachFile size={16} className="rotate-45" />
                    </span>
                  )}

                  {/* Date / Hover Actions */}
                  <div className={`${isSnoozedFolder || isScheduledFolder || isScheduledRow || email.isSnoozed ? 'min-w-[85px] sm:min-w-[130px]' : 'w-14 sm:w-20'} shrink-0 text-right relative flex justify-end items-center h-full ${snoozeOpenUid === email.uid ? 'z-50' : 'z-10'}`}>
                    <span
                      className={`text-xs whitespace-nowrap transition-opacity duration-100 group-hover:opacity-0 ${isUnread ? "font-bold text-primary" : "text-gray-400 dark:text-gray-500"
                        }`}
                    >
                      {(() => {
                        const snoozeTarget = (isSnoozedFolder || email.isSnoozed) && (email.wakeUpAt || email.snoozedUntil || email.snoozeUntil);
                        if (snoozeTarget) {
                          const formatted = formatSnoozeSchedule(snoozeTarget);
                          if (formatted) return formatted;
                        }
                        const scheduleTarget = (isScheduledFolder || isScheduledRow) && (email.scheduledAt || email.scheduledTime || email.sendAt || email.receivedDate);
                        if (scheduleTarget) {
                          const formatted = formatSnoozeSchedule(scheduleTarget);
                          if (formatted) return formatted;
                        }
                        const raw = email.receivedDate || email.sentDate || email.date || email.createdAt || email.timestamp;
                        if (!raw) return "";
                        const parsed = new Date(raw);
                        return isNaN(parsed.getTime()) ? "" : parsed.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        });
                      })()}
                    </span>

                    {/* Quick actions that fade-in on row hover */}
                    <div
                      className={`absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-0.5 ${backgroundImage ? 'bg-transparent' : 'bg-white/90 dark:bg-gray-900/90'} backdrop-blur-sm rounded-lg px-1 transition-opacity duration-150 ${snoozeOpenUid === email.uid ? 'opacity-100 z-50' : 'opacity-0 group-hover:opacity-100 z-10'}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isSnoozedFolder && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            unsnoozeAction?.(email.uid ?? email.id, email);
                          }}
                          className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-blue-600 dark:text-blue-400 hover:text-blue-700 cursor-pointer"
                          title="Unsnooze (Return to Inbox)"
                        >
                          <MdAlarmOff size={19} />
                        </button>
                      )}
                      {!isRowTrash && !isScheduledRow && !isRowSpam && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isActuallyArchived) {
                              if (onUnarchive) onUnarchive(email.uid, email.folderName);
                              else onArchive?.(email.uid, email.folderName);
                            } else {
                              onArchive?.(email.uid, email.folderName);
                            }
                          }}
                          className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
                          title={isActuallyArchived ? "Unarchive" : "Archive"}
                        >
                          {isActuallyArchived ? <MdUnarchive size={19} /> : <MdArchive size={19} />}
                        </button>
                      )}
                      {isRowTrash && onRestore && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onRestore(email.uid, email.folderName);
                          }}
                          className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 hover:text-green-500 cursor-pointer"
                          title="Restore"
                        >
                          <MdRestore size={19} />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete?.(email.uid, email.folderName);
                        }}
                        className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 hover:text-red-500 cursor-pointer"
                        title={isRowTrash ? "Delete permanently" : "Delete"}
                      >
                        <MdDelete size={19} />
                      </button>
                      <div className="relative">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const menuHeight = 280;
                            const spaceBelow = window.innerHeight - rect.bottom;
                            let topPosition;
                            if (spaceBelow < menuHeight && rect.top > menuHeight) {
                              topPosition = rect.top - menuHeight;
                            } else {
                              topPosition = rect.bottom + 4;
                            }
                            const maxRight = Math.max(8, window.innerWidth - 264);
                            const safeRight = Math.max(8, Math.min(maxRight, window.innerWidth - rect.right));
                            setSnoozeCoords({ top: topPosition, right: safeRight });
                            setSnoozeOpenUid(email.uid);
                            setCustomPickerUid(null);
                          }}
                          className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 hover:text-blue-500 cursor-pointer"
                          title="Snooze"
                        >
                          <MdAccessTime size={19} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

          </div>
        )}
      </div>

      {/* Floating Compose Button - Tablet & Mobile (< 1024px) */}
      <ResponsiveComposeButton
        onClick={() => openCompose({ mode: 'mail' })}
        bottomClass={effectiveTotal > 0 ? 'bottom-[68px]' : 'bottom-4'}
      />

      {/* Pagination Controls */}
      {paginationControls}
    </div>
  );
};

export default EmailList;
