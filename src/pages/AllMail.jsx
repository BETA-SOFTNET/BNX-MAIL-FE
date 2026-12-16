import { useTranslation } from "../context/LanguageContext";
import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMail } from "../context/MailContext";
import { MdMail, MdFilterList, MdLabel, MdRefresh, MdArrowDropDown } from "react-icons/md";
import EmailList from "../components/EmailList";
import EmailDetails from "../components/EmailDetails";
import { useTheme } from "../context/ThemeContext";

import BulkActionsToolbar from "../components/BulkActionsToolbar";
import ReadingPaneLayout from "../components/ReadingPaneLayout";
import toast from "react-hot-toast";
import { getTodayDateString } from "../utils/dateFilter";
import { deduplicateAllMailEmails } from "../utils/allMailDeduplication";
import { matchesLabelIdentity } from "../utils/labelPreferences";
import {
  getClientPaginatedEmails,
  getServerPageDisplayedEmails,
  pruneSelectedIdsToDisplayedEmails,
} from "../utils/paginationSelection";

const AllMail = ({ searchQuery }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { labelId } = useParams();
  const { theme, readingPaneMode, emailsPerPage } = useTheme();
  const { emails, loading, isRefreshing, fetchError, fetchEmails, refreshEmails, fetchLabelEmails, handleToggleStar, handleMoveToTrash, handleMarkRead, handleApplyLabel, handleSnooze, labels, currentFolder, currentPage, dateFilter, customDateRange, handleArchive, handleUnarchive, openCompose, matchesDateFilter, recordEmailOpen } = useMail();
  const [selectedEmailUid, setSelectedEmailUid] = useState(null);
  const [selectedEmailOverride, setSelectedEmailOverride] = useState(null);

  // Filter emails strictly by labelId if on a custom label route (/label/:labelId)
  const filteredEmails = useMemo(() => {
    if (!labelId) return emails;
    // When on /label/:labelId, emails are already scoped to this label
    return emails || [];
  }, [emails, labelId]);

  const uniqueEmails = useMemo(() => {
    // Only deduplicate in All Mail view, NOT in specific label folders where every returned message belongs
    if (!labelId) {
      return deduplicateAllMailEmails(filteredEmails);
    }
    // In label view, only deduplicate exact same UID in same folder
    const seen = new Set();
    return (filteredEmails || []).filter(e => {
      const key = `${e.folderName || ''}_${e.uid ?? e.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [filteredEmails, labelId]);

  const selectedEmail = selectedEmailOverride || uniqueEmails.find(
    (e) => `${e.uid}__${e.folderName || ''}` === String(selectedEmailUid)
  ) || uniqueEmails.find(
    (e) => String(e.uid) === String(selectedEmailUid)
  ) || emails.find(
    (e) => `${e.uid}__${e.folderName || ''}` === String(selectedEmailUid) || String(e.uid) === String(selectedEmailUid)
  );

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
    setSelectedIds(new Set());
    setSelectedEmailUid(null);
    setSelectedEmailOverride(null);
  }, [labelId]);

  const activeLabel = labels.find(l => l.id.toString() === labelId);

  // Filter states
  const [showTime, setShowTime] = useState(false);
  const [showFrom, setShowFrom] = useState(false);
  const [showTo, setShowTo] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [filterHasAttachment, setFilterHasAttachment] = useState(null);
  const [filterReadStatus, setFilterReadStatus] = useState("all");
  const [filterStarred, setFilterStarred] = useState(null);

  const visibleEmails = useMemo(() => {
    return uniqueEmails.filter((e) => {
    if (typeof matchesDateFilter === 'function' && !matchesDateFilter(e)) return false;

    // 2. From filter
    if (filterFrom) {
      const q = filterFrom.toLowerCase();
      const matchFrom =
        e.from?.toLowerCase().includes(q) ||
        e.senderEmail?.toLowerCase().includes(q);
      if (!matchFrom) return false;
    }

    // 3. To filter
    if (filterTo) {
      const q = filterTo.toLowerCase();
      const matchTo =
        e.to?.toLowerCase().includes(q) ||
        e.recipientEmail?.toLowerCase().includes(q);
      if (!matchTo) return false;
    }

    // 4. Date filter
    const rawEmailDate = e.receivedDate || e.sentDate || e.date || e.scheduledAt;
    if (filterDate && rawEmailDate) {
      const emailDate = new Date(rawEmailDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (filterDate === "Today") {
        const start = new Date(today);
        if (emailDate < start) return false;
      } else if (filterDate === "Yesterday") {
        const start = new Date(today);
        start.setDate(start.getDate() - 1);
        const end = new Date(today);
        if (emailDate < start || emailDate >= end) return false;
      } else if (filterDate === "Last 7 days") {
        const start = new Date(today);
        start.setDate(start.getDate() - 7);
        if (emailDate < start) return false;
      } else if (filterDate === "Last 30 days") {
        const start = new Date(today);
        start.setDate(start.getDate() - 30);
        if (emailDate < start) return false;
      } else if (filterDate === "This month") {
        const start = new Date(today.getFullYear(), today.getMonth(), 1);
        if (emailDate < start) return false;
      } else if (filterDate === "Custom date range") {
        const todayMax = new Date();
        todayMax.setHours(23, 59, 59, 999);
        if (customStartDate) {
          const start = new Date(customStartDate);
          start.setHours(0, 0, 0, 0);
          if (start > todayMax) return false;
          if (emailDate < start) return false;
        }
        if (customEndDate) {
          const end = new Date(customEndDate);
          end.setHours(23, 59, 59, 999);
          if (emailDate > Math.min(end.getTime(), todayMax.getTime())) return false;
        }
      }
    }

    // 5. Starred filter
    if (filterStarred && !e.starred) {
      return false;
    }

    // 6. Has attachment filter
    if (filterHasAttachment) {
      const hasAtt = e.hasAttachments || (e.attachments && e.attachments.length > 0) || (e.attachmentsJson && e.attachmentsJson.length > 2);
      if (!hasAtt) return false;
    }

    // 7. Read/Unread filter
    if (filterReadStatus === "unread" && e.isRead) {
      return false;
    }
    if (filterReadStatus === "read" && !e.isRead) {
      return false;
    }

    return true;
    });
  }, [uniqueEmails, matchesDateFilter, filterFrom, filterTo, filterDate, customStartDate, customEndDate, filterStarred, filterHasAttachment, filterReadStatus]);

  const displayedEmails = useMemo(() => {
    if (labelId) {
      return getServerPageDisplayedEmails(visibleEmails, emailsPerPage);
    }
    return getClientPaginatedEmails(visibleEmails, currentPage, emailsPerPage).displayedEmails;
  }, [labelId, visibleEmails, currentPage, emailsPerPage]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [
    labelId,
    currentPage,
    emailsPerPage,
    dateFilter,
    customDateRange,
    filterFrom,
    filterTo,
    filterDate,
    customStartDate,
    customEndDate,
    filterStarred,
    filterHasAttachment,
    filterReadStatus,
  ]);

  useEffect(() => {
    setSelectedIds((prev) => pruneSelectedIdsToDisplayedEmails(prev, displayedEmails));
  }, [displayedEmails]);

  useEffect(() => {
    if (labelId) {
      fetchLabelEmails(labelId);
    } else {
      fetchEmails('all-mail');
    }
  }, [fetchEmails, fetchLabelEmails, labelId]);

  useEffect(() => {
    const handleBnxOpenEmail = (event) => {
      const emailToOpen = event?.detail?.email;
      if (!emailToOpen) return;
      if (emailToOpen.folderName?.toLowerCase() === "drafts" || emailToOpen.folderName?.toLowerCase() === "draft") {
        openCompose({ draft: emailToOpen });
      } else {
        const rowId = `${emailToOpen.uid}__${emailToOpen.folderName || ''}`;
        if (String(selectedEmailUid) !== rowId && recordEmailOpen) {
          recordEmailOpen(emailToOpen);
        }
        setSelectedEmailOverride(emailToOpen);
        if (emailToOpen.uid) setSelectedEmailUid(rowId);
        if (!emailToOpen.isRead && emailToOpen.uid) {
          handleMarkRead(emailToOpen.uid);
        }
      }
    };
    window.addEventListener("bnx-open-email", handleBnxOpenEmail);
    return () => window.removeEventListener("bnx-open-email", handleBnxOpenEmail);
  }, [openCompose, handleMarkRead, recordEmailOpen, selectedEmailUid]);

  const handleSelectEmail = (email) => {
    if (email.folderName?.toLowerCase() === "drafts" || email.folderName?.toLowerCase() === "draft") {
      openCompose({ draft: email });
    } else {
      const rowId = `${email.uid}__${email.folderName || ''}`;
      if (String(selectedEmailUid) !== rowId && recordEmailOpen) {
        recordEmailOpen(email);
      }
      setSelectedEmailOverride(null);
      setSelectedEmailUid(rowId);
      if (!email.isRead) {
        handleMarkRead(email.uid);
      }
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
        const rowId = `${email.uid}__${email.folderName || ''}`;
        if (String(selectedEmailUid) !== rowId && recordEmailOpen) {
          recordEmailOpen(email);
        }
        setSelectedEmailOverride(null);
        setSelectedEmailUid(rowId);
        if (!email.isRead && !email.read) {
          handleMarkRead(email.uid, true, email);
        }
      }}
          email={selectedEmail}
          onBack={() => {
            setSelectedEmailOverride(null);
            setSelectedEmailUid(null);
          }}
          onDelete={(uid) => {
            handleMoveToTrash(uid, selectedEmail?.folderName || currentFolder || "inbox");
            setSelectedEmailOverride(null);
            setSelectedEmailUid(null);
          }}
          onStar={(uid) => handleToggleStar(uid, selectedEmail?.folderName || currentFolder || "inbox", selectedEmail)}
          onArchive={(uid) => {
            handleArchive(uid, selectedEmail?.folderName || currentFolder || "inbox");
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
              visibleEmails={displayedEmails}
              folder={labelId ? `label-${labelId}` : "all-mail"}
            />
          
  ) : (

            <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-transparent">
              <div className="flex items-center gap-3">
                <span
                  className="px-4 py-1.5 text-xs font-bold rounded-full shadow-sm text-white tracking-wide flex items-center gap-1.5 uppercase select-none"
                  style={{ background: activeLabel ? activeLabel.colorHex : `linear-gradient(135deg, ${theme.accent || "#135bec"} 0%, #3b82f6 100%)` }}
                >
                  {activeLabel && <MdLabel size={14} />}
                  {activeLabel ? activeLabel.name : "All Mail"} ({uniqueEmails.length})
                </span>

                <button
                  onClick={() => {
                    if (labelId) {
                      refreshEmails(`label-${labelId}`);
                    } else {
                      refreshEmails("all-mail");
                    }
                  }}
                  disabled={loading || isRefreshing}
                  className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 disabled:opacity-50 flex items-center justify-center cursor-pointer"
                  title="Refresh mail"
                >
                  <MdRefresh size={18} className={(loading || isRefreshing) ? "animate-spin" : ""} />
                </button>
              </div>

              {/* RESTORED FILTERS */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* From filter */}
                <FilterButton 
                  label={filterFrom ? `From: ${filterFrom}` : "From"} 
                  open={showFrom} 
                  setOpen={(val) => {
                    setShowFrom(val);
                    if (val) { setShowTo(false); setShowTime(false); setShowMore(false); }
                  }}
                  active={!!filterFrom}
                >
                  <div className="flex flex-col gap-2">
                    <div className="font-semibold text-gray-700 dark:text-gray-300">Filter by sender</div>
                    <input
                      type="text"
                      placeholder="Sender name or email..."
                      value={filterFrom}
                      onChange={(e) => setFilterFrom(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-xs bg-transparent text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    {filterFrom && (
                      <button
                        onClick={() => setFilterFrom("")}
                        className="text-xs text-red-500 hover:text-red-600 text-left mt-1 cursor-pointer font-medium border-0 bg-transparent p-0"
                      >
                        Clear Filter
                      </button>
                    )}
                  </div>
                </FilterButton>

                {/* To filter */}
                <FilterButton 
                  label={filterTo ? `To: ${filterTo}` : "To"} 
                  open={showTo} 
                  setOpen={(val) => {
                    setShowTo(val);
                    if (val) { setShowFrom(false); setShowTime(false); setShowMore(false); }
                  }}
                  active={!!filterTo}
                >
                  <div className="flex flex-col gap-2">
                    <div className="font-semibold text-gray-700 dark:text-gray-300">Filter by recipient</div>
                    <input
                      type="text"
                      placeholder="Recipient name or email..."
                      value={filterTo}
                      onChange={(e) => setFilterTo(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-xs bg-transparent text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    {filterTo && (
                      <button
                        onClick={() => setFilterTo("")}
                        className="text-xs text-red-500 hover:text-red-600 text-left mt-1 cursor-pointer font-medium border-0 bg-transparent p-0"
                      >
                        Clear Filter
                      </button>
                    )}
                  </div>
                </FilterButton>

                {/* Date filter */}
                <FilterButton 
                  label={filterDate ? `Date: ${filterDate}` : "Date"} 
                  open={showTime} 
                  setOpen={(val) => {
                    setShowTime(val);
                    if (val) { setShowFrom(false); setShowTo(false); setShowMore(false); }
                  }}
                  active={!!filterDate}
                  align="right"
                >
                  <div className="flex flex-col gap-2.5">
                    <div className="font-semibold text-gray-700 dark:text-gray-300 mb-1">Filter by date</div>
                    <div className="flex flex-col gap-1.5">
                      {["Any time", "Today", "Yesterday", "Last 7 days", "Last 30 days", "This month", "Custom date range"].map((opt) => (
                        <label key={opt} className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-655 dark:text-gray-355 hover:text-gray-900 dark:hover:text-gray-200 py-0.5">
                          <input
                            type="radio"
                            name="dateFilter"
                            checked={(opt === "Any time" && !filterDate) || filterDate === opt}
                            onChange={() => {
                              if (opt === "Any time") {
                                setFilterDate("");
                              } else {
                                setFilterDate(opt);
                              }
                            }}
                            className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>

                    {filterDate === "Custom date range" && (
                      <div className="flex flex-col gap-2 mt-2 border-t border-gray-100 dark:border-gray-700 pt-2 animate-in slide-in-from-top-2 duration-150">
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-gray-450 uppercase font-semibold">Start Date</span>
                          <input
                            type="date"
                            value={customStartDate}
                            max={getTodayDateString()}
                            onChange={(e) => {
                              const val = e.target.value;
                              const todayStr = getTodayDateString();
                              if (val && val > todayStr) {
                                toast.error("Future dates are not allowed");
                                return;
                              }
                              setCustomStartDate(val);
                            }}
                            className="px-2 py-1.5 border border-gray-250 dark:border-gray-700 rounded-lg text-xs bg-transparent dark:text-white"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-gray-450 uppercase font-semibold">End Date</span>
                          <input
                            type="date"
                            value={customEndDate}
                            max={getTodayDateString()}
                            onChange={(e) => {
                              const val = e.target.value;
                              const todayStr = getTodayDateString();
                              if (val && val > todayStr) {
                                toast.error("Future dates are not allowed");
                                return;
                              }
                              setCustomEndDate(val);
                            }}
                            className="px-2 py-1.5 border border-gray-250 dark:border-gray-700 rounded-lg text-xs bg-transparent dark:text-white"
                          />
                        </div>
                      </div>
                    )}
                    
                    {filterDate && (
                      <button
                        onClick={() => {
                          setFilterDate("");
                          setCustomStartDate("");
                          setCustomEndDate("");
                        }}
                        className="text-xs text-red-500 hover:text-red-600 text-left mt-1 cursor-pointer font-medium border-0 bg-transparent p-0"
                      >
                        Clear Date Filter
                      </button>
                    )}
                  </div>
                </FilterButton>

                {/* More filters */}
                <FilterButton 
                  label="More Filters" 
                  open={showMore} 
                  setOpen={(val) => {
                    setShowMore(val);
                    if (val) { setShowFrom(false); setShowTo(false); setShowTime(false); }
                  }}
                  active={filterHasAttachment !== null || filterReadStatus !== "all" || filterStarred !== null}
                  align="right"
                >
                  <div className="flex flex-col gap-3">
                    <div className="font-semibold text-gray-700 dark:text-gray-300">More filters</div>
                    
                    {/* Starred status */}
                    <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-650 dark:text-gray-350 hover:text-gray-900 dark:hover:text-gray-250">
                      <input
                        type="checkbox"
                        checked={filterStarred === true}
                        onChange={(e) => setFilterStarred(e.target.checked ? true : null)}
                        className="rounded border-gray-350 dark:border-gray-750 text-blue-600 focus:ring-blue-500 w-4 h-4 bg-transparent cursor-pointer"
                      />
                      <span className="whitespace-nowrap">Starred messages only</span>
                    </label>

                    {/* Attachments status */}
                    <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-650 dark:text-gray-350 hover:text-gray-900 dark:hover:text-gray-250">
                      <input
                        type="checkbox"
                        checked={filterHasAttachment === true}
                        onChange={(e) => setFilterHasAttachment(e.target.checked ? true : null)}
                        className="rounded border-gray-350 dark:border-gray-755 text-blue-600 focus:ring-blue-500 w-4 h-4 bg-transparent cursor-pointer"
                      />
                      <span className="whitespace-nowrap">Has attachment</span>
                    </label>

                    {/* Read/Unread Status */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-gray-450 uppercase font-semibold">Message Status</span>
                      <select
                        value={filterReadStatus}
                        onChange={(e) => setFilterReadStatus(e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-250 dark:border-gray-750 rounded-lg text-xs bg-white dark:bg-gray-850 text-gray-850 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="all">All Messages</option>
                        <option value="unread">Unread only</option>
                        <option value="read">Read only</option>
                      </select>
                    </div>

                    {(filterHasAttachment !== null || filterReadStatus !== "all" || filterStarred !== null) && (
                      <button
                        onClick={() => {
                          setFilterHasAttachment(null);
                          setFilterReadStatus("all");
                          setFilterStarred(null);
                        }}
                        className="text-xs text-red-500 hover:text-red-600 text-left mt-1 cursor-pointer font-medium border-0 bg-transparent p-0"
                      >
                        Clear More Filters
                      </button>
                    )}
                  </div>
                </FilterButton>
              </div>
            </div>
          
  );

  const listComponent = (
    <div className="flex-1 flex flex-col overflow-hidden">
      {uniqueEmails.length === 0 && !fetchError ? (
              <div className="flex flex-col items-center justify-center min-h-[50vh] opacity-85">
                <MdMail className="text-5xl mb-4 text-gray-300 dark:text-gray-600 drop-shadow-sm" />
                <p className="text-base font-semibold text-gray-500 dark:text-gray-400">No emails found</p>
              </div>
            ) : (
              <EmailList
                emails={visibleEmails}
                selectedEmailId={selectedEmail ? `${selectedEmail.uid}__${selectedEmail.folderName || ''}` : null}
                onSelectEmail={handleSelectEmail}
                onDelete={(uid, folder) => handleMoveToTrash(uid, folder || currentFolder || "inbox")}
                onStar={(uid, folder) => handleToggleStar(uid, folder || currentFolder || "inbox")}
                onArchive={(uid, folder) => handleArchive(uid, folder || currentFolder || "inbox")}
                onUnarchive={(uid) => handleUnarchive(uid)}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                totalEmailsOverride={
                  !labelId ||
                  (dateFilter && dateFilter !== 'ALL') ||
                  Boolean(filterFrom || filterTo || filterDate || filterStarred || filterHasAttachment !== null || filterReadStatus !== 'all')
                    ? visibleEmails.length
                    : undefined
                }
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

/* ---------------- FILTER BUTTON ---------------- */
const FilterButton = ({ label, open, setOpen, children, active = false, align = "left" }) => {
  const containerRef = React.useRef(null);

  React.useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, setOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setOpen(!open)}
        className={`px-3 py-1 border rounded-full text-sm font-medium transition-colors cursor-pointer select-none flex items-center gap-1
          ${active 
            ? "border-blue-500 bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400" 
            : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750"
          }
        `}
      >
        <span>{label}</span>
        <MdArrowDropDown size={16} className="-mr-0.5 text-gray-500 dark:text-gray-400" />
      </button>

      {open && (
        <div className={`absolute mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-gray-800 shadow-2xl rounded-2xl p-4 z-50 text-sm border border-gray-100 dark:border-gray-700 animate-in fade-in zoom-in duration-150 ${
          align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"
        }`}>
          {children}
        </div>
      )}
    </div>
  );
};

export default AllMail;
