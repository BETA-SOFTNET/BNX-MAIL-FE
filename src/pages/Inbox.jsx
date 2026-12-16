import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useMail } from "../context/MailContext";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../context/LanguageContext";
import { Calendar, X } from "lucide-react";
import { getDateFilterLabel } from "../utils/dateFilter";
import { mailAPI } from "../services/api";
import EmailList from "../components/EmailList";
import EmailDetails from "../components/EmailDetails";
import { useTheme } from "../context/ThemeContext";
import { MdRefresh, MdInbox, MdLocalOffer, MdPeople, MdInfo, MdLabelImportant, MdSend, MdDrafts, MdStar, MdDelete, MdEdit, MdCheck, MdWork } from "react-icons/md";
import toast from "react-hot-toast";
import BulkActionsToolbar from "../components/BulkActionsToolbar";
import ReadingPaneLayout from "../components/ReadingPaneLayout";
import { isExcludedFromImportant, buildSortedImportantEmailList } from "../utils/importantStorage";
import { canAccessAllInbox } from "../utils/accountUtils";
import {
  getAllInboxEmailSelectionKey,
  getAllInboxPaginatedEmails,
} from "../utils/allInboxSelection";
import {
  getClientPaginatedEmails,
  getServerPageDisplayedEmails,
  getSelectionSummary,
  pruneSelectedIdsToDisplayedEmails,
} from "../utils/paginationSelection";

const Inbox = ({ searchQuery }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, readingPaneMode, emailsPerPage } = useTheme();
  const { user } = useAuth();
  const { emails, loading, isRefreshing, currentPage, fetchEmails, refreshEmails, handleToggleStar, handleMoveToTrash, handleMarkRead, handleSnooze, handleApplyLabel, handleArchive, openCompose, matchesDateFilter, dateFilter, customDateRange, resetDateFilter, isEmailRead, isEmailPinned, pinnedIds, isEmailImportant, isEmailImportantEligible, unreadCounts, recordEmailOpen } = useMail();
  const lastDeepLinkedOpenRef = React.useRef(null);

  const [selectedEmailUid, setSelectedEmailUid] = useState(null);
  const [selectedEmailKey, setSelectedEmailKey] = useState(null);
  const [selectedEmailOverride, setSelectedEmailOverride] = useState(null);
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('tab');
      if (t && ['ALL', 'IMPORTANT', 'PROMOTIONS', 'SOCIAL', 'UPDATES', 'JOB'].includes(t.toUpperCase())) {
        return t.toUpperCase();
      }
    } catch (e) { }
    return 'ALL';
  });

  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const t = sp.get('tab');
    if (t && ['ALL', 'IMPORTANT', 'PROMOTIONS', 'SOCIAL', 'UPDATES', 'JOB'].includes(t.toUpperCase())) {
      setActiveTab(t.toUpperCase());
    }
  }, [location.search]);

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

  const availableTabs = [
    { id: 'ALL', label: 'All', icon: MdInbox, color: theme.accent || '#135bec', category: true },
    { id: 'IMPORTANT', label: 'Important', icon: MdLabelImportant, color: '#eab308', category: true },
    { id: 'PROMOTIONS', label: 'Promotions', icon: MdLocalOffer, color: '#22c55e', category: true },
    { id: 'SOCIAL', label: 'Social', icon: MdPeople, color: '#3b82f6', category: true },
    { id: 'UPDATES', label: 'Updates', icon: MdInfo, color: '#f97316', category: true },
    { id: 'JOB', label: 'Job', icon: MdWork, color: '#0d9488', category: true },
    { id: 'SENT', label: 'Sent', icon: MdSend, color: '#8b5cf6', category: false },
    { id: 'DRAFT', label: 'Drafts', icon: MdDrafts, color: '#64748b', category: false },
    { id: 'STARRED', label: 'Starred', icon: MdStar, color: '#eab308', category: false },
    { id: 'TRASH', label: 'Trash', icon: MdDelete, color: '#ef4444', category: false }
  ];

  const isAllInbox = location.pathname === '/all-inbox';
  const isCategoryTab = ['ALL', 'IMPORTANT', 'PROMOTIONS', 'SOCIAL', 'UPDATES', 'JOB'].includes(activeTab);

  useEffect(() => {
    if (isAllInbox && !canAccessAllInbox(user)) {
      navigate('/inbox', { replace: true });
    }
  }, [isAllInbox, user, navigate]);

  const isInboxImportantTab = !isAllInbox && activeTab === 'IMPORTANT';
  const currentFolder = isAllInbox
    ? 'all-inbox'
    : (activeTab === 'IMPORTANT'
        ? 'important'
        : (availableTabs.find(t => t.id === activeTab)?.category ? 'inbox' : activeTab.toLowerCase()));

  useEffect(() => {
    fetchEmails(currentFolder);
  }, [fetchEmails, currentFolder]);

  const getTabCategory = (e) => {
    const cat = (e.category || 'ALL').toUpperCase();
    if (cat === 'IMPORTANT') return 'ALL';
    return cat === 'PRIMARY' ? 'ALL' : cat;
  };

  const sortedEmails = React.useMemo(() => {
    if (activeTab === 'IMPORTANT') {
      return buildSortedImportantEmailList(emails, {
        user,
        isEmailImportant,
        isEmailImportantEligible,
        isEmailPinned,
        matchesDateFilter,
        viewFolder: 'important',
      });
    }
    const visible = emails.filter((e) => {
      const matchesTab = isCategoryTab
        ? (activeTab === 'ALL' ? true : getTabCategory(e) === activeTab)
        : true;
      return matchesTab &&
        (typeof matchesDateFilter === 'function' ? matchesDateFilter(e) : true);
    });
    if (!visible || visible.length === 0) return [];
    const pinned = [];
    const unpinned = [];
    visible.forEach((email) => {
      const uid = email.uid ?? email.id;
      const isPinned = typeof isEmailPinned === 'function' ? isEmailPinned(uid, email) : false;
      if (isPinned) {
        pinned.push({ ...email, isPinned: true });
      } else {
        unpinned.push({ ...email, isPinned: false });
      }
    });
    return [...pinned, ...unpinned];
  }, [emails, activeTab, isCategoryTab, user, isEmailImportant, isEmailImportantEligible, isEmailPinned, pinnedIds, matchesDateFilter]);

  const allInboxDisplayedEmails = React.useMemo(() => {
    if (!isAllInbox) return sortedEmails;
    return getAllInboxPaginatedEmails(sortedEmails, currentPage, emailsPerPage).displayedEmails;
  }, [isAllInbox, sortedEmails, currentPage, emailsPerPage]);

  const currentPageDisplayedEmails = React.useMemo(() => {
    if (isAllInbox) return allInboxDisplayedEmails;
    if (isInboxImportantTab) {
      return getClientPaginatedEmails(sortedEmails, currentPage, emailsPerPage).displayedEmails;
    }
    return getServerPageDisplayedEmails(sortedEmails, emailsPerPage);
  }, [isAllInbox, allInboxDisplayedEmails, isInboxImportantTab, sortedEmails, currentPage, emailsPerPage]);

  const baseSelectedEmail = (isAllInbox && selectedEmailKey
    ? sortedEmails.find((e) => getAllInboxEmailSelectionKey(e) === selectedEmailKey)
    : null) ||
    sortedEmails.find((e) => String(e.uid ?? e.id) === String(selectedEmailUid)) ||
    emails.find((e) => String(e.uid ?? e.id) === String(selectedEmailUid)) ||
    (selectedEmailOverride && (String(selectedEmailOverride.uid ?? selectedEmailOverride.id) === String(selectedEmailUid)) ? selectedEmailOverride : null);
  const selectedEmail = baseSelectedEmail ? {
    ...baseSelectedEmail,
    isRead: typeof isEmailRead === 'function' ? isEmailRead(baseSelectedEmail.uid ?? baseSelectedEmail.id, baseSelectedEmail) : Boolean(baseSelectedEmail.isRead ?? baseSelectedEmail.read)
  } : null;

  useEffect(() => {
    setSelectedEmailUid(null);
    setSelectedEmailKey(null);
    setSelectedEmailOverride(null);
    setSelectedIds(new Set());
  }, [location.pathname, activeTab, currentPage, emailsPerPage, dateFilter, customDateRange]);

  useEffect(() => {
    setSelectedIds((prev) =>
      pruneSelectedIdsToDisplayedEmails(prev, currentPageDisplayedEmails, { isAllInbox })
    );
  }, [isAllInbox, currentPageDisplayedEmails]);

  useEffect(() => {
    const stateUid = location.state?.openEmailUid;
    const stateEmail = location.state?.openEmail;
    if (stateUid !== undefined && stateUid !== null) {
      if (String(lastDeepLinkedOpenRef.current) !== String(stateUid)) {
        lastDeepLinkedOpenRef.current = String(stateUid);
        if (stateEmail && recordEmailOpen) {
          recordEmailOpen(stateEmail);
        }
      }
      setSelectedEmailUid(stateUid);
      setSelectedEmailKey(stateEmail && isAllInbox ? getAllInboxEmailSelectionKey(stateEmail) : null);
      if (stateEmail) setSelectedEmailOverride(stateEmail);
      if (stateEmail && !stateEmail.isRead && handleMarkRead) {
        handleMarkRead(stateUid, true, stateEmail);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, handleMarkRead, navigate, recordEmailOpen]);

  useEffect(() => {
    const handleOpenEmail = (e) => {
      const email = e.detail?.email;
      const uid = e.detail?.uid;
      if (uid !== undefined && uid !== null) {
        if (String(selectedEmailUid) !== String(uid) && email && recordEmailOpen) {
          recordEmailOpen(email);
        }
        setSelectedEmailUid(uid);
        setSelectedEmailKey(email && isAllInbox ? getAllInboxEmailSelectionKey(email) : null);
        if (email) setSelectedEmailOverride(email);
        if (email && !email.isRead && handleMarkRead) {
          handleMarkRead(uid, true, email);
        }
      }
    };
    window.addEventListener('bnx-open-email', handleOpenEmail);
    return () => window.removeEventListener('bnx-open-email', handleOpenEmail);
  }, [handleMarkRead, recordEmailOpen, selectedEmailUid]);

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
          const { uniqueSelectedEmails } = getSelectionSummary(currentPageDisplayedEmails, selectedIds, { isAllInbox });
          const targets = uniqueSelectedEmails.map((m) => ({
            uid: m.uid ?? m.id,
            folder: m.folderName || currentFolder
          }));
          if (targets.length > 0) {
            handleMoveToTrash(targets, currentFolder, true);
          }
          setSelectedIds(new Set());
        }
      } else if (action === "archive") {
        if (!selectedEmailUid && selectedIds.size > 0) {
          e.detail.handled = true;
          const { uniqueSelectedEmails } = getSelectionSummary(currentPageDisplayedEmails, selectedIds, { isAllInbox });
          const items = uniqueSelectedEmails.map((m) => ({
            uid: m.uid ?? m.id,
            folder: m.folderName || currentFolder,
            email: m
          }));
          setSelectedIds(new Set());
          if (items.length > 0) {
            handleArchive(items, currentFolder).catch(() => {});
          }
        }
      }
    };

    window.addEventListener("bnx-shortcut-action", handleShortcutAction);
    return () => window.removeEventListener("bnx-shortcut-action", handleShortcutAction);
  }, [selectedEmailUid, selectedIds, currentFolder, handleMoveToTrash, handleArchive, isAllInbox, currentPageDisplayedEmails]);

  const handleSelectEmail = (email) => {
    const targetUid = email?.uid ?? email?.id;
    if (String(selectedEmailUid) !== String(targetUid) && recordEmailOpen) {
      recordEmailOpen(email);
    }
    setSelectedEmailOverride(null);
    setSelectedEmailKey(isAllInbox ? getAllInboxEmailSelectionKey(email) : null);
    setSelectedEmailUid(email.uid);
    const unread = typeof isEmailRead === 'function'
      ? !isEmailRead(email.uid ?? email.id, email)
      : (!email.isRead && !email.read);
    if (unread) {
      handleMarkRead(email.uid ?? email.id, true, email);
    }
  };

  const visibleTabsKey = user?.email ? `inbox_visible_tabs_${user.email.trim().toLowerCase()}` : 'inbox_visible_tabs';
  const [activeTabs, setActiveTabs] = useState(() => {
    const saved = localStorage.getItem(visibleTabsKey);
    if (saved) {
      let parsed = JSON.parse(saved);
      if (parsed.includes('PRIMARY')) {
        parsed = parsed.map(t => t === 'PRIMARY' ? 'ALL' : t);
        localStorage.setItem(visibleTabsKey, JSON.stringify(parsed));
      }
      if (parsed.includes('REVIEW')) {
        parsed = parsed.filter(t => t !== 'REVIEW');
        localStorage.setItem(visibleTabsKey, JSON.stringify(parsed));
      }
      if (!parsed.includes('ALL')) parsed.unshift('ALL');
      return parsed;
    }
    return ['ALL'];
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(visibleTabsKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setActiveTabs(parsed.includes('ALL') ? parsed : ['ALL', ...parsed]);
          return;
        }
      }
    } catch { }
    setActiveTabs(['ALL']);
  }, [visibleTabsKey]);

  const [showTabMenu, setShowTabMenu] = useState(false);

  const toggleTab = (tabId) => {
    if (tabId === 'ALL') return;
    setActiveTabs(prev => {
      const next = prev.includes(tabId) ? prev.filter(t => t !== tabId) : [...prev, tabId];
      localStorage.setItem(visibleTabsKey, JSON.stringify(next));
      if (activeTab === tabId && prev.includes(tabId)) {
        setActiveTab('ALL');
      }
      return next;
    });
  };

  const getUnreadCount = (tabId) => {
    if (tabId === 'ALL') return 0; // Unread count badge is shown only beside Inbox in the left sidebar
    if (!availableTabs.find(t => t.id === tabId)?.category) return 0; // Don't show unread for folders here
    const checkUnread = (e) => {
      const uidStr = e?.uid ?? e?.id;
      return typeof isEmailRead === 'function'
        ? !isEmailRead(uidStr, e)
        : (!e?.isRead && !e?.read);
    };
    if (tabId === 'IMPORTANT') {
      if (!isAllInbox && typeof unreadCounts?.important === 'number') {
        return unreadCounts.important;
      }
      return emails.filter(e =>
        !isExcludedFromImportant(e, user) &&
        (typeof isEmailImportant === 'function' ? isEmailImportant(e.uid ?? e.id, e, e.folderName || 'inbox') : false) &&
        checkUnread(e)
      ).length;
    }
    return emails.filter(e => getTabCategory(e) === tabId && checkUnread(e)).length;
  };

  const listComponent = (
    <div className="flex-1 flex flex-col overflow-hidden">
      <EmailList
        emails={sortedEmails}
        selectedEmailId={selectedEmailUid}
        onSelectEmail={handleSelectEmail}
        onDelete={(uid) => handleMoveToTrash(uid, currentFolder)}
        onStar={(uid, f) => handleToggleStar(uid, f || currentFolder || "inbox")}
        onArchive={(uid) => handleArchive(uid, currentFolder)}
        onSnooze={handleSnooze}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        totalEmailsOverride={isInboxImportantTab || isAllInbox || (dateFilter && dateFilter !== 'ALL') || (isCategoryTab && activeTab !== 'ALL') ? sortedEmails.length : undefined}
      />
    </div>
  );

  const renderTab = (tab) => {
    if (!tab) return null;
    const Icon = tab.icon;
    const unread = tab.id === 'ALL' ? 0 : getUnreadCount(tab.id);
    const isActive = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        onClick={() => setActiveTab(tab.id)}
        className={`py-3 px-2 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${isActive ? '' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
        style={isActive ? { borderColor: tab.color, color: tab.color } : {}}
      >
        <Icon size={18} />
        {tab.label}
        {tab.id !== 'ALL' && unread > 0 && <span className="text-[10px] text-white px-1.5 py-0.5 rounded-full font-bold shadow-sm" style={{ backgroundColor: tab.color }}>{unread}</span>}
      </button>
    );
  };

  const headerComponent = selectedIds.size > 0 ? (
    <BulkActionsToolbar
      selectedIds={selectedIds}
      setSelectedIds={setSelectedIds}
      visibleEmails={currentPageDisplayedEmails}
      folder={currentFolder}
      visibilityFolder={activeTab === 'IMPORTANT' ? 'important' : currentFolder}
    />
  ) : (
    <div className="flex flex-col border-b border-gray-100 dark:border-gray-800 bg-transparent shrink-0">
      {/* TABS */}
      <div className="flex px-4 pt-1 items-center gap-2 sm:gap-3 text-sm font-medium">
        {/* Edit Button */}
        <div className="relative shrink-0 border-r border-gray-200 dark:border-gray-700 pr-2">
          <button
            onClick={() => setShowTabMenu(!showTabMenu)}
            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-gray-500 transition-colors cursor-pointer"
            title="Edit Tabs"
          >
            <MdEdit size={18} />
          </button>

          {showTabMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowTabMenu(false)} />
              <div className="absolute left-0 top-full mt-1 w-48 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 z-50 py-2 overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">Customize Tabs</div>
                {availableTabs.map(tab => {
                  const Icon = tab.icon;
                  const isVisible = activeTabs.includes(tab.id);
                  const isPrimary = tab.id === 'ALL';
                  return (
                    <button
                      key={tab.id}
                      onClick={() => toggleTab(tab.id)}
                      disabled={isPrimary}
                      className={`w-full flex items-center justify-between px-3 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer ${isPrimary ? 'opacity-50' : ''}`}
                    >
                      <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                        <Icon size={16} style={{ color: tab.color }} />
                        {tab.label}
                      </div>
                      {isVisible && <MdCheck size={16} className="text-primary" style={{ color: theme.accent || "#135bec" }} />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Refresh Button */}
        <button
          onClick={() => refreshEmails(currentFolder)}
          disabled={loading || isRefreshing}
          className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 disabled:opacity-50 flex items-center justify-center cursor-pointer shrink-0"
          title={t("common.refresh", "Refresh mail")}
        >
          <MdRefresh size={18} className={(loading || isRefreshing) ? "animate-spin" : ""} />
        </button>

        {/* All Tabs */}
        <div className="flex gap-2 sm:gap-6 overflow-x-auto hidden-scrollbar flex-1">
          {availableTabs.filter(t => activeTabs.includes(t.id)).map(tab => renderTab(tab))}
        </div>
      </div>
    </div>
  );

  const detailsComponent = selectedEmail ? (
    <EmailDetails
      visibilityFolder={activeTab === 'IMPORTANT' ? 'important' : currentFolder}
      emailList={sortedEmails}
      onNavigate={(email) => {
        const targetUid = email?.uid ?? email?.id;
        if (String(selectedEmailUid) !== String(targetUid) && recordEmailOpen) {
          recordEmailOpen(email);
        }
        setSelectedEmailOverride(null);
        setSelectedEmailKey(isAllInbox ? getAllInboxEmailSelectionKey(email) : null);
        setSelectedEmailUid(email.uid);
        const unread = typeof isEmailRead === 'function'
          ? !isEmailRead(email.uid ?? email.id, email)
          : (!email.isRead && !email.read);
        if (unread) {
          handleMarkRead(email.uid ?? email.id, true, email);
        }
      }}
      email={selectedEmail}
      onBack={() => {
        setSelectedEmailOverride(null);
        setSelectedEmailKey(null);
        setSelectedEmailUid(null);
      }}
      onDelete={(uid) => {
        handleMoveToTrash(uid, currentFolder);
        setSelectedEmailKey(null);
        setSelectedEmailUid(null);
      }}
      onStar={(uid, f) => handleToggleStar(uid, f || currentFolder || "inbox")}
      onArchive={(uid) => {
        handleArchive(uid, currentFolder);
        setSelectedEmailKey(null);
        setSelectedEmailUid(null);
      }}
      onSnooze={handleSnooze}
      onApplyLabel={handleApplyLabel}
      onReply={(email) =>
        openCompose({
          replyTo: email.from,
          subject: `Re: ${email.subject}`,
          originalBody: email.body,
        })
      }
      onForward={(email) =>
        openCompose({
          forward: true,
          subject: email.subject?.startsWith("Fwd:") ? email.subject : `Fwd: ${email.subject}`,
          originalBody: email.body,
          originalEmail: email,
        })
      }
    />
  ) : null;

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

export default Inbox;
