import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import { useMail } from "../context/MailContext";
import { MdSettings, MdEmail, MdLogout, MdLightMode, MdDarkMode, MdNotifications, MdCheckCircle, MdManageAccounts, MdPersonAdd, MdPhotoCamera, MdMenu, MdAdd, MdApps, MdOutlineNoteAlt } from "react-icons/md";
import { userAPI, casboxAPI, chatAPI } from "../services/api";
import toast from "react-hot-toast";
import { getAccessToken, setUserProfile, saveStoredSession } from "../utils/tokenStorage";
import { SlidersHorizontal, Calendar, Check, ChevronRight, Search, X, Pencil } from "lucide-react";
// import logo from "../assets/bnx.jpeg";

import logo from "../assets/bnx-remove.png";
import bitToolLogo from "../assets/BIT-TOOL-2.png";
import AppLauncher from "./AppLauncher";
import CustomDateRangeModal from "./CustomDateRangeModal";
import { useCasboxSearch } from "../context/CasboxSearchContext";
import { parseTimestamp } from "../utils/casboxDateUtils";
import {
  CASBOX_DATE_FILTER_OPTIONS,
  isCasboxMessageSent,
  matchesCasboxSearchAndDate,
  getCasboxCleanSubject,
  getCasboxCleanBodyText,
  getCasboxCanonicalMessageKey,
} from "../utils/casboxSearchUtils";
import {
  getActiveFolderFromPath,
  getFolderDisplayName,
  matchesFolderScope,
  matchesEmailQuery,
  parsePersonAndEmail,
  getSenderDetails,
  formatSuggestionDate
} from "../utils/searchUtils";
import { getEmailPreviewSnippet } from "../utils/htmlUtils";
import { resolveProfilePictureUrl } from "../utils/accountUtils";
import { clearAvatarCache, isAvatarUrlFailed, markAvatarUrlFailed } from "../utils/profileAvatarCache";

const NavBar = ({ searchQuery, setSearchQuery, onOpenMenu, onToggleDesktopSidebar, onToggleBitToolSidebar, isBitToolSidebarOpen = false, onOpenNotes, isDesktopSidebarOpen = true }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, logoutAll, switchAccount, getSessions } = useAuth();
  const { theme, currentThemeName, changeTheme, backgroundImage } = useTheme();
  const { openCompose, emails, getFolderEmails, labels, dateFilter, setDateFilter, customDateRange, setCustomDateRange, matchesDateFilter } = useMail();
  const {
    casboxSearchQuery,
    setCasboxSearchQuery,
    casboxDateFilter,
    setCasboxDateFilter,
    casboxCustomDateRange,
    applyCasboxCustomRange,
    triggerCasboxSearchCommit,
    isCasboxFiltering,
  } = useCasboxSearch();
  const isPrimary = user?.isPrimary || user?.mailboxes?.find(m => m.email === user.email)?.isPrimary;

  const currentTab = location.pathname.startsWith('/colab') || location.pathname.startsWith('/chat') || location.pathname.startsWith('/casbox') ? 'chat'
    : location.pathname.startsWith('/vault') ? 'vault'
      : 'mail';

  const allSessions = getSessions() || [];
  const otherSessions = allSessions.filter(sess => sess && typeof sess === 'object' && sess.email && sess.email !== user?.email);

  const [showDropdown, setShowDropdown] = useState(false);
  const [, setFailedAvatarTick] = useState(0);
  const dropdownRef = useRef(null);
  const getUsableAvatarUrl = (rawUrl) => {
    const resolved = resolveProfilePictureUrl(rawUrl);
    return resolved && !isAvatarUrlFailed(resolved) ? resolved : "";
  };
  const handleAvatarImgError = (failedUrl, email = null) => {
    markAvatarUrlFailed(failedUrl, email);
    setFailedAvatarTick((n) => n + 1);
  };
  const [showAppLauncher, setShowAppLauncher] = useState(false);
  const [showDateFilterDropdown, setShowDateFilterDropdown] = useState(false);
  const [showCustomCalendar, setShowCustomCalendar] = useState(false);
  const dateFilterRef = useRef(null);

  const [allCasboxMessages, setAllCasboxMessages] = useState([]);
  const casboxFetchSeqRef = useRef(0);
  const casboxFetchedOnceRef = useRef(false);
  const [allChatRooms, setAllChatRooms] = useState([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const mobileSearchContainerRef = useRef(null);
  const mobileSearchInputRef = useRef(null);
  const mobileSearchBtnRef = useRef(null);
  const mobileDateFilterRef = useRef(null);

  const activeFolder = getActiveFolderFromPath(location.pathname);
  const folderDisplayName = getFolderDisplayName(activeFolder, labels);
  const isCasboxActive = activeFolder === 'casbox';
  const isChatScope = activeFolder === 'casbox' || activeFolder === 'chat';

  const activeSearchValue = isCasboxActive ? casboxSearchQuery : searchQuery;
  const setActiveSearchValue = isCasboxActive ? setCasboxSearchQuery : setSearchQuery;
  const activeDateFilter = isCasboxActive ? casboxDateFilter : dateFilter;
  const setActiveDateFilter = isCasboxActive ? setCasboxDateFilter : setDateFilter;

  const showCustomCalendarRef = useRef(showCustomCalendar);
  showCustomCalendarRef.current = showCustomCalendar;
  const isCasboxActiveRef = useRef(isCasboxActive);
  isCasboxActiveRef.current = isCasboxActive;
  const casboxSearchQueryRef = useRef(casboxSearchQuery);
  casboxSearchQueryRef.current = casboxSearchQuery;
  const casboxDateFilterRef = useRef(casboxDateFilter);
  casboxDateFilterRef.current = casboxDateFilter;

  useEffect(() => {
    casboxFetchedOnceRef.current = false;
  }, [user?.email]);

  useEffect(() => {
    setShowDateFilterDropdown(false);
    setShowSearchResults(false);
    setShowCustomCalendar(false);
    if (isCasboxActive && (casboxSearchQueryRef.current.trim() || casboxDateFilterRef.current !== "ALL")) {
      setIsSearchOpen(true);
    }
  }, [isCasboxActive]);

  const handleOpenSearch = () => {
    setIsSearchOpen(true);
  };

  const handleCloseSearch = () => {
    setIsSearchOpen(false);
    setShowSearchResults(false);
    setShowDateFilterDropdown(false);
    casboxFetchedOnceRef.current = false;
  };

  useEffect(() => {
    if (isSearchOpen) {
      const timer = setTimeout(() => {
        if (window.innerWidth < 768) {
          mobileSearchInputRef.current?.focus();
        } else {
          searchInputRef.current?.focus();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const handleFocusSearch = () => {
      setIsSearchOpen(true);
      requestAnimationFrame(() => {
        if (window.innerWidth < 768) {
          mobileSearchInputRef.current?.focus();
        } else {
          searchInputRef.current?.focus();
        }
      });
    };
    window.addEventListener("bnx-focus-search", handleFocusSearch);
    return () => window.removeEventListener("bnx-focus-search", handleFocusSearch);
  }, []);

  useEffect(() => {
    if (!user?.email) return;

    const shouldFetchCasbox =
      isCasboxActive &&
      (isSearchOpen || showSearchResults || showDateFilterDropdown || Boolean(casboxSearchQuery.trim()) || casboxDateFilter !== "ALL") &&
      !casboxFetchedOnceRef.current;

    const shouldFetchChat = activeFolder === 'chat' && Boolean(searchQuery.trim());

    if (!shouldFetchCasbox && !shouldFetchChat) return;

    const controller = new AbortController();
    const reqId = ++casboxFetchSeqRef.current;
    const delayMs = shouldFetchChat ? 250 : 0;

    const timer = setTimeout(() => {
      if (shouldFetchCasbox) {
        casboxAPI.getAllMessages({ signal: controller.signal })
          .then(res => {
            if (reqId !== casboxFetchSeqRef.current) return;
            casboxFetchedOnceRef.current = true;
            if (Array.isArray(res.data)) {
              setAllCasboxMessages(res.data);
            } else if (Array.isArray(res.data?.data)) {
              setAllCasboxMessages(res.data.data);
            }
          })
          .catch(err => {
            if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
              console.error("Search fetch casbox messages error:", err);
            }
          });
      }

      if (shouldFetchChat) {
        chatAPI.getUserChats(user.email, { signal: controller.signal })
          .then(res => {
            if (res.data) setAllChatRooms(Array.isArray(res.data) ? res.data : (res.data.data || []));
          })
          .catch(err => {
            if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
              console.error("Search fetch chat rooms error:", err);
            }
          });
      }
    }, delayMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    user?.email,
    isCasboxActive,
    activeFolder,
    isSearchOpen,
    showSearchResults,
    showDateFilterDropdown,
    casboxSearchQuery,
    casboxDateFilter,
    searchQuery,
  ]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (event.target?.closest?.("#virtual-keyboard-root")) {
        return;
      }
      const inDesktopSearch = searchContainerRef.current && searchContainerRef.current.contains(event.target);
      const inMobileSearch = mobileSearchContainerRef.current && mobileSearchContainerRef.current.contains(event.target);
      const inMobileSearchBtn = mobileSearchBtnRef.current && mobileSearchBtnRef.current.contains(event.target);

      if (!inDesktopSearch && !inMobileSearch && !inMobileSearchBtn) {
        if (showCustomCalendarRef.current) {
          return;
        }
        setShowSearchResults(false);
        setShowDateFilterDropdown(false);
        const keepCasboxSearchVisible =
          isCasboxActiveRef.current &&
          (Boolean(casboxSearchQueryRef.current.trim()) || casboxDateFilterRef.current !== "ALL");
        if (!keepCasboxSearchVisible) {
          setIsSearchOpen(false);
        }
      }
      const inDesktopDateFilter = dateFilterRef.current && dateFilterRef.current.contains(event.target);
      const inMobileDateFilter = mobileDateFilterRef.current && mobileDateFilterRef.current.contains(event.target);
      if (!inDesktopDateFilter && !inMobileDateFilter) {
        setShowDateFilterDropdown(false);
      }
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    const handleGlobalKeyDown = (event) => {
      if (event.key === "Escape") {
        if (!showCustomCalendarRef.current) {
          setShowSearchResults(false);
          setShowDateFilterDropdown(false);
          setShowDropdown(false);
          const keepCasboxSearchVisible =
            isCasboxActiveRef.current &&
            (Boolean(casboxSearchQueryRef.current.trim()) || casboxDateFilterRef.current !== "ALL");
          if (!keepCasboxSearchVisible) {
            setIsSearchOpen(false);
          }
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, []);

  const queryVal = activeSearchValue.trim().toLowerCase();

  const candidateEmails = useMemo(() => {
    if (isCasboxActive) return [];
    const folderList = typeof getFolderEmails === 'function' ? getFolderEmails(activeFolder) : [];
    const map = new Map();
    folderList.forEach(item => {
      if (!item) return;
      const uidStr = String(item.uid ?? item.id ?? '');
      if (uidStr && !map.has(uidStr)) {
        map.set(uidStr, item);
      }
    });

    return Array.from(map.values());
  }, [getFolderEmails, activeFolder, isCasboxActive]);

  const matchingEmails = useMemo(() => {
    if (isCasboxActive || !queryVal) return [];

    return candidateEmails
      .filter(e => matchesFolderScope(e, activeFolder, user))
      .filter(e => (typeof matchesDateFilter === 'function' ? matchesDateFilter(e) : true))
      .filter(e => matchesEmailQuery(e, queryVal, activeFolder, user));
  }, [isCasboxActive, candidateEmails, queryVal, activeFolder, user, matchesDateFilter]);

  const matchingCasbox = useMemo(() => {
    if (!isChatScope) return [];

    if (isCasboxActive) {
      if (!isCasboxFiltering) return [];
      const seen = new Set();
      const results = [];
      const nowMs = Date.now();
      for (const m of allCasboxMessages) {
        if (!m) continue;
        const key = getCasboxCanonicalMessageKey(m);
        if (key && seen.has(key)) continue;
        if (
          matchesCasboxSearchAndDate(m, {
            searchQuery: casboxSearchQuery,
            dateFilter: casboxDateFilter,
            customDateRange: casboxCustomDateRange,
            currentUser: user,
            nowMs,
          })
        ) {
          if (key) seen.add(key);
          const isSent = isCasboxMessageSent(m, user);
          const contactEmail = isSent
            ? (m.receiverEmail || m.receiver || "")
            : (m.senderEmail || m.sender || "");
          results.push({ ...m, contactEmail, _isSent: isSent });
        }
      }
      results.sort((a, b) => {
        const tsA = parseTimestamp(a.timestamp)?.getTime() || 0;
        const tsB = parseTimestamp(b.timestamp)?.getTime() || 0;
        return tsB - tsA;
      });
      return results;
    }

    // Colab / Chat view existing quick search
    if (!queryVal) return [];
    const seen = new Set();
    const results = [];
    for (const m of allCasboxMessages) {
      const body = (m.body || '').toLowerCase();
      const sender = (m.senderEmail || '').toLowerCase();
      const receiver = (m.receiverEmail || '').toLowerCase();
      const subject = (m.subject || '').toLowerCase();
      if (body.includes(queryVal) || sender.includes(queryVal) || receiver.includes(queryVal) || subject.includes(queryVal)) {
        const contactEmail = m.senderEmail === user?.email ? m.receiverEmail : m.senderEmail;
        const key = `${contactEmail}_${m.id || m.body}`;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({ ...m, contactEmail });
        }
      }
      if (results.length >= 10) break;
    }
    return results;
  }, [
    isChatScope,
    isCasboxActive,
    isCasboxFiltering,
    allCasboxMessages,
    casboxSearchQuery,
    casboxDateFilter,
    casboxCustomDateRange,
    queryVal,
    user,
  ]);

  const [selectedIndex, setSelectedIndex] = useState(-1);
  const visibleCasboxSuggestions = useMemo(
    () => (isCasboxActive ? matchingCasbox.slice(0, 25) : matchingCasbox),
    [isCasboxActive, matchingCasbox]
  );
  const totalItems = matchingEmails.length + visibleCasboxSuggestions.length;

  useEffect(() => {
    setSelectedIndex(-1);
  }, [activeSearchValue, casboxDateFilter, casboxCustomDateRange, isCasboxActive]);

  const handleSelectEmailSuggestion = (email) => {
    if (!email) return;
    setShowSearchResults(false);
    setIsSearchOpen(false);

    const isDraft = email.isDraft || email.draft ||
      email.folderName?.toLowerCase() === 'draft' || email.folderName?.toLowerCase() === 'drafts';

    if (isDraft && typeof openCompose === 'function') {
      openCompose({ draft: { ...email } });
      return;
    }

    window.dispatchEvent(new CustomEvent('bnx-open-email', {
      detail: {
        email,
        uid: email.uid !== undefined && email.uid !== null ? email.uid : email.id
      }
    }));
  };

  const handleSelectCasboxSuggestion = (message) => {
    setShowSearchResults(false);
    setShowDateFilterDropdown(false);
    const contactEmail = isCasboxMessageSent(message, user)
      ? (message.receiverEmail || message.receiver)
      : (message.senderEmail || message.sender);
    navigate("/casbox", { state: { preselectContact: contactEmail } });
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      if (isCasboxActive && (casboxSearchQuery.trim() || casboxDateFilter !== "ALL")) {
        setShowSearchResults(false);
        setShowDateFilterDropdown(false);
      } else {
        handleCloseSearch();
      }
      return;
    }

    if (!showSearchResults && activeSearchValue.trim().length > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        setShowSearchResults(true);
        return;
      }
    }

    if (e.key === "Enter" && isCasboxActive && selectedIndex < 0) {
      e.preventDefault();
      triggerCasboxSearchCommit();
      setShowSearchResults(false);
      setShowDateFilterDropdown(false);
      return;
    }

    if (totalItems === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex(prev => (prev < totalItems - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : totalItems - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < matchingEmails.length) {
        handleSelectEmailSuggestion(matchingEmails[selectedIndex]);
      } else if (selectedIndex >= matchingEmails.length && selectedIndex < totalItems) {
        handleSelectCasboxSuggestion(visibleCasboxSuggestions[selectedIndex - matchingEmails.length]);
      } else if (!isCasboxActive && matchingEmails.length > 0) {
        handleSelectEmailSuggestion(matchingEmails[0]);
      }
    }
  };
  const fileInputRef = useRef(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const handleProfilePictureUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Profile picture must be under 2MB");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      setUploadingAvatar(true);
      const res = await userAPI.updateProfilePicture(formData);
      if (res.data?.success) {
        clearAvatarCache();
        toast.success("Profile picture updated!");

        // Update user session data in localStorage so the reload picks it up
        const newUrl = res.data.data?.profilePictureUrl;
        if (newUrl && user) {
          const updatedUser = { ...user, profilePictureUrl: newUrl };

          // Update active profile in tab's sessionStorage
          setUserProfile(updatedUser);

          // Update in stored sessions
          if (user?.email) {
            saveStoredSession(user.email, { userProfile: updatedUser });
          }
        }

        if (typeof switchAccount === "function") {
          window.location.reload();
        }
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to update profile picture");
      console.error("Profile picture upload error:", error);
      toast.error(error.response?.data?.message || "Failed to upload picture", { id: toastId });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleThemeToggle = () => {
    changeTheme(currentThemeName === "Dark" ? "Classic" : "Dark");
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (isCasboxActive) {
      if (selectedIndex >= 0 && selectedIndex < visibleCasboxSuggestions.length) {
        handleSelectCasboxSuggestion(visibleCasboxSuggestions[selectedIndex]);
        return;
      }
      triggerCasboxSearchCommit();
      setShowSearchResults(false);
      setShowDateFilterDropdown(false);
      return;
    }

    if (selectedIndex >= 0 && selectedIndex < matchingEmails.length) {
      handleSelectEmailSuggestion(matchingEmails[selectedIndex]);
    } else if (selectedIndex >= matchingEmails.length && selectedIndex < totalItems) {
      handleSelectCasboxSuggestion(visibleCasboxSuggestions[selectedIndex - matchingEmails.length]);
    } else if (matchingEmails.length > 0) {
      handleSelectEmailSuggestion(matchingEmails[0]);
    }
  };

  const renderSearchResults = (onClose) => {
    const hasEmails = !isCasboxActive && matchingEmails.length > 0;
    const hasCasbox = matchingCasbox.length > 0;

    if (!hasEmails && !hasCasbox) {
      return (
        <div className="py-6 px-4 text-center select-none animate-fade-in">
          <div className="w-10 h-10 mx-auto mb-2 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-500 flex items-center justify-center">
            <Search size={18} />
          </div>
          <p className="text-[10px] font-semibold text-gray-800 dark:text-gray-200">
            {isCasboxActive ? "No matching Casbox messages found" : "No matching emails found"}
          </p>
          <p className="text-[9px] text-gray-400 dark:text-gray-500 mt-1">
            {activeSearchValue.trim() ? (
              <>
                No results in <span className="font-semibold text-gray-600 dark:text-gray-300">{folderDisplayName}</span> for &ldquo;{activeSearchValue}&rdquo;
              </>
            ) : (
              <>No results in <span className="font-semibold text-gray-600 dark:text-gray-300">{folderDisplayName}</span> for the selected date range</>
            )}
          </p>
        </div>
      );
    }

    let globalItemIdx = 0;
    const scopeResultCount = isCasboxActive ? matchingCasbox.length : matchingEmails.length;

    return (
      <div className="flex flex-col gap-2.5 py-1 animate-fade-in">
        {/* Scope Header */}
        <div className="flex items-center justify-between px-2 pt-0.5 pb-1 border-b border-gray-100 dark:border-gray-800 text-[9.5px] text-gray-400 dark:text-gray-500">
          <span>Search scope: <strong className="text-blue-600 dark:text-blue-400 uppercase font-bold tracking-wide">{folderDisplayName}</strong></span>
          <span className="text-[9px] bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-full font-semibold">
            {scopeResultCount} {scopeResultCount === 1 ? 'result' : 'results'}
          </span>
        </div>

        {/* Matching Emails */}
        {hasEmails && (
          <div>
            <div className="text-[9px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1.5 px-2 select-none flex items-center justify-between">
              <span>EMAILS ({folderDisplayName})</span>
            </div>
            <div className="flex flex-col gap-1">
              {matchingEmails.map((e) => {
                const currentIdx = globalItemIdx++;
                const isSelected = selectedIndex === currentIdx;
                const senderInfo = getSenderDetails(e, activeFolder);
                const personName = senderInfo.name || 'Unknown';
                const personEmail = senderInfo.email || '';
                const rawDate = e.receivedDate || e.sentDate || e.date || e.createdAt || e.timestamp;
                const dateDisplay = formatSuggestionDate(rawDate);

                return (
                  <div
                    key={`${e.uid || e.id || currentIdx}`}
                    onClick={() => handleSelectEmailSuggestion(e)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-left transition-all border ${isSelected
                        ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 shadow-sm"
                        : "border-transparent hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                  >
                    {/* Sender Profile Image / Avatar */}
                    <div className="shrink-0">
                      {getUsableAvatarUrl(e.avatarUrl) ? (
                        <img
                          src={getUsableAvatarUrl(e.avatarUrl)}
                          alt={personName}
                          className="w-8 h-8 rounded-full object-cover border border-gray-200 dark:border-gray-700 shadow-xs"
                          onError={(err) => {
                            err.currentTarget.style.display = 'none';
                            handleAvatarImgError(getUsableAvatarUrl(e.avatarUrl) || e.avatarUrl, personEmail);
                          }}
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs bg-blue-500 text-white shadow-xs select-none">
                          {(personName || personEmail || 'U').charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>

                    {/* Email Details Body: Compact 2 lines */}
                    <div className="flex-1 min-w-0">
                      {/* Line 1: Sender Name + Email + Date on right */}
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1 truncate">
                          <span className="text-[10px] font-bold text-gray-900 dark:text-gray-100 truncate">
                            {personName}
                          </span>
                          {personEmail && personEmail !== personName && (
                            <span className="text-[9px] text-gray-400 dark:text-gray-500 truncate font-normal hidden sm:inline">
                              &lt;{personEmail}&gt;
                            </span>
                          )}
                        </div>
                        {dateDisplay && (
                          <span className="text-[9px] text-gray-400 dark:text-gray-500 whitespace-nowrap shrink-0">
                            {dateDisplay}
                          </span>
                        )}
                      </div>

                      {/* Line 2: Email Subject */}
                      <div className="text-[10px] text-gray-700 dark:text-gray-300 truncate mt-0.5">
                        {e.subject || "(No Subject)"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Matching Casbox Messages */}
        {hasCasbox && (
          <div className={hasEmails ? "mt-1 pt-2 border-t border-gray-100 dark:border-gray-800" : ""}>
            <div className="text-[9px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1.5 px-2 select-none flex items-center justify-between">
              <span>{t('navbar.casbox_chat', 'Casbox Chat')}</span>
              <span className="text-[8.5px] font-semibold text-gray-400">{matchingCasbox.length}</span>
            </div>
            <div className="flex flex-col gap-1">
              {visibleCasboxSuggestions.map((m) => {
                const currentIdx = globalItemIdx++;
                const isSelected = selectedIndex === currentIdx;
                const contactEmail = m.contactEmail;
                const contactName = (m.customName && m.customName.trim()) || (m.contactDisplayName && m.contactDisplayName.trim()) || contactEmail?.split('@')[0] || "Contact";
                const subjectText = getCasboxCleanSubject(m);
                const snippetText = getCasboxCleanBodyText(m);
                const dateDisplay = formatSuggestionDate(m.timestamp);
                const isSentMsg = m._isSent ?? isCasboxMessageSent(m, user);

                return (
                  <div
                    key={getCasboxCanonicalMessageKey(m) || currentIdx}
                    onClick={() => handleSelectCasboxSuggestion(m)}
                    className={`flex flex-col p-2.5 rounded-xl cursor-pointer text-left transition-all border ${isSelected
                        ? "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 shadow-sm"
                        : "border-transparent hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0 mb-0.5">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="text-[10px] font-semibold text-gray-900 dark:text-gray-100 truncate">
                          {contactName}
                        </span>
                        {isCasboxActive && (
                          <span className={`text-[8.5px] font-semibold px-1.5 py-0.2 rounded-full shrink-0 ${isSentMsg
                              ? "bg-green-50 dark:bg-green-950/40 text-green-600 dark:text-green-400"
                              : "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400"
                            }`}>
                            {isSentMsg ? "Sent" : "Received"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {dateDisplay && (
                          <span className="text-[9px] text-gray-400 dark:text-gray-500 whitespace-nowrap">
                            {dateDisplay}
                          </span>
                        )}
                        <span className="text-[8.5px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-purple-100/60 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300 shrink-0">
                          {isCasboxActive ? "Casbox" : "Chat"}
                        </span>
                      </div>
                    </div>
                    {subjectText && (
                      <div className="text-[9.5px] font-semibold text-gray-700 dark:text-gray-300 truncate">
                        {subjectText}
                      </div>
                    )}
                    <span className="text-[9px] text-gray-500 dark:text-gray-400 truncate italic">
                      {snippetText ? `“${snippetText}”` : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDateFilterDropdown = () => {
    if (!showDateFilterDropdown) return null;
    const options = isCasboxActive
      ? CASBOX_DATE_FILTER_OPTIONS
      : [
          { label: t('navbar.filter_all_time', 'All time'), value: "ALL" },
          { label: t('navbar.filter_today', 'Today'), value: "TODAY" },
          { label: t('navbar.filter_yesterday', 'Yesterday'), value: "YESTERDAY" },
          { label: t('navbar.filter_last_7_days', 'Last 7 days'), value: "LAST_7_DAYS" },
          { label: t('navbar.filter_last_30_days', 'Last 30 days'), value: "LAST_30_DAYS" },
          { label: t('navbar.filter_custom_range', 'Custom range...'), value: "CUSTOM" },
        ];

    return (
      <div
        className="absolute right-0 top-full mt-2 w-48 max-w-[calc(100vw-1rem)] bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 py-1.5 z-50 text-[10px] text-gray-700 dark:text-gray-200 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3 py-1 text-[9px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
          {t('navbar.filter_by_date', 'Filter by Date')}
        </div>
        {options.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => {
              if (item.value === "CUSTOM") {
                setShowDateFilterDropdown(false);
                setShowCustomCalendar(true);
              } else {
                setActiveDateFilter(item.value);
                setShowDateFilterDropdown(false);
                setShowSearchResults(false);
              }
            }}
            className={`w-full text-left px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center justify-between cursor-pointer ${activeDateFilter === item.value
                ? "text-blue-600 dark:text-blue-400 font-medium bg-blue-50/50 dark:bg-blue-900/20"
                : ""
              }`}
          >
            <span>{item.label}</span>
            {activeDateFilter === item.value && <Check size={13} className="text-blue-600 dark:text-blue-400" />}
          </button>
        ))}
      </div>
    );
  };

  return (
    <nav
      className="sticky top-0 z-50 transition-colors duration-300 shrink-0 shadow-md w-full max-w-full box-border relative flex flex-col justify-center"
      style={{ backgroundColor: backgroundImage ? "transparent" : "#195bac" }}
    >
      <div className="h-[64px] px-2 sm:px-3 lg:px-5 flex items-center justify-between w-full max-w-full relative gap-1.5 sm:gap-2 lg:gap-4 box-border min-w-0">
        {/* LEFT */}
        <div className="flex-1 md:flex-initial lg:flex-1 min-w-0 flex items-center justify-start gap-1 sm:gap-1.5 lg:gap-2">
          {/* Mobile Menu Toggle Button */}
          <button
            onClick={onOpenMenu}
            className="p-1 sm:p-1.5 mr-0.5 sm:mr-1 rounded-lg text-white hover:bg-white/10 md:hidden cursor-pointer shrink-0"
            title="Open Menu"
          >
            <MdMenu size={22} />
          </button>

          {/* Logo & Brand Name */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <img
              src={logo}
              alt="BNX Mail"
              className="h-7 sm:h-8 lg:h-9 cursor-pointer drop-shadow-sm transition-transform hover:scale-105 bg-white rounded-lg shrink-0"
              onClick={() => onToggleDesktopSidebar()}
            />
            <span
              onClick={() => onToggleDesktopSidebar()}
              className="text-sm sm:text-base lg:text-lg font-bold tracking-tight cursor-pointer hover:opacity-90 transition-opacity text-white hidden md:inline select-none whitespace-nowrap"
            >
              BNX<span className="font-normal text-white/90">mail</span>
            </span>
          </div>

          {/* Compose Button - Desktop (1440px+) & Laptop (1024px-1439px) */}
          <button
            type="button"
            onClick={() => openCompose({ mode: currentTab === 'chat' ? 'chat' : 'mail' })}
            className="hidden lg:flex items-center justify-center gap-2 lg:gap-2.5 h-9 lg:h-10 px-3.5 lg:px-5 bg-white text-gray-900 rounded-full font-semibold shadow-sm hover:shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer select-none shrink-0 ml-4 lg:ml-16 xl:ml-20 2xl:ml-24"
            title={t('navbar.compose', t('common.compose', 'Compose'))}
          >
            <Pencil size={17} className="text-[#195bac] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-gray-900 leading-none whitespace-nowrap">
              {t('navbar.compose', t('common.compose', 'Compose'))}
            </span>
          </button>
        </div>

        {/* CENTER: SEGMENTED CONTROL */}
        <div className="shrink-0 flex items-center justify-center mx-1 sm:mx-2 lg:mx-3 z-10">
          <div className="flex items-center bg-white/10 backdrop-blur-sm shadow-sm rounded-full p-0.5 sm:p-1 border border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/inbox')}
              className={`px-2.5 sm:px-3.5 lg:px-5 py-1 sm:py-1.5 rounded-full text-[13px] sm:text-sm font-medium transition-colors cursor-pointer select-none whitespace-nowrap text-center ${currentTab === 'mail' ? 'bg-white text-[#1e3a8a] shadow-sm font-semibold' : 'text-white/80 hover:text-white hover:bg-white/10'}`}
            >
              {t('navbar.mail', 'Mail')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/casbox')}
              className={`px-2.5 sm:px-3.5 lg:px-5 py-1 sm:py-1.5 rounded-full text-[13px] sm:text-sm font-medium transition-colors cursor-pointer select-none whitespace-nowrap text-center ${currentTab === 'chat' ? 'bg-white text-[#1e3a8a] shadow-sm font-semibold' : 'text-white/80 hover:text-white hover:bg-white/10'}`}
            >
              {t('navbar.casbox', 'Cashbox')}
            </button>
          </div>
        </div>

        {/* RIGHT */}
        <div className="flex-1 md:flex-initial lg:flex-1 min-w-0 flex items-center justify-end gap-1.5 sm:gap-2 lg:gap-2.5 z-0">

          {/* MOBILE SEARCH TRIGGER BUTTON (mobile view only: < md) */}
          <button
            ref={mobileSearchBtnRef}
            type="button"
            onClick={() => {
              if (isSearchOpen) {
                handleCloseSearch();
              } else {
                handleOpenSearch();
              }
            }}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex md:hidden items-center justify-center text-white/85 hover:text-white hover:bg-white/10 active:bg-white/20 transition-all cursor-pointer shrink-0 border border-transparent hover:border-white/15 ${isSearchOpen ? "bg-white/20 text-white" : ""
              }`}
            title={t('navbar.search_mail', 'Search mail')}
            aria-label={t('navbar.search_mail', 'Search mail')}
            aria-expanded={isSearchOpen}
          >
            <Search size={18} className="text-white" />
          </button>

          {/* DESKTOP EXPANDABLE SEARCH BAR (desktop view only: md+) */}
          <div
            ref={searchContainerRef}
            className={`relative hidden md:flex items-center justify-end transition-all duration-300 ease-in-out shrink-0 ${isSearchOpen
                ? "md:w-64 lg:w-72 xl:w-80 max-w-[48vw]"
                : "w-9"
              }`}
          >
            {!isSearchOpen ? (
              <button
                type="button"
                onClick={handleOpenSearch}
                className="w-9 h-9 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 active:bg-white/20 transition-all cursor-pointer shrink-0 border border-transparent hover:border-white/15"
                title={t('navbar.search_mail', 'Search mail')}
                aria-label={t('navbar.search_mail', 'Search mail')}
                aria-expanded={false}
              >
                <Search size={18} className="text-white" />
              </button>
            ) : (
              <form onSubmit={handleSearch} className="relative w-full flex items-center bg-transparent animate-fade-in">
                <div className="relative w-full flex items-center bg-transparent">
                  <Search
                    className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/80 pointer-events-none"
                  />
                  <input
                    ref={searchInputRef}
                    id="mail-search-input"
                    type="text"
                    autoComplete="off"
                    value={activeSearchValue}
                    onFocus={() => {
                      if (!isCasboxActive || casboxSearchQuery.trim().length > 0 || casboxDateFilter !== "ALL") {
                        setShowSearchResults(true);
                      }
                    }}
                    onChange={(e) => {
                      setActiveSearchValue(e.target.value);
                      setShowSearchResults(true);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={isCasboxActive ? "Search Casbox..." : `${t('navbar.search_placeholder', 'Search mail...')} ${folderDisplayName}...`}
                    className="navbar-search-input w-full h-8 sm:h-9 pl-8 sm:pl-9 pr-16 sm:pr-20 rounded-full text-[11px] sm:text-xs placeholder:text-white/70 focus:placeholder:text-white/70 bg-white/[0.18] text-white border border-white/30 focus-visible:ring-2 focus-visible:ring-white/45 outline-none transition-colors duration-200 truncate"
                  />

                  {/* Actions inside search bar: Clear, Advanced Filter, Close */}
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 sm:gap-1">
                    {activeSearchValue && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSearchValue("");
                          setShowSearchResults(false);
                          searchInputRef.current?.focus();
                        }}
                        className="text-white/70 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                        title="Clear search"
                        aria-label="Clear search"
                      >
                        <X size={13} />
                      </button>
                    )}

                    {/* Date Filter */}
                    <div className="relative" ref={dateFilterRef}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowDateFilterDropdown((prev) => !prev);
                        }}
                        className={`p-1 rounded-full flex items-center justify-center transition-all cursor-pointer relative ${showDateFilterDropdown || (activeDateFilter && activeDateFilter !== "ALL")
                            ? "bg-white/25 text-white shadow-xs"
                            : "text-white/75 hover:text-white hover:bg-white/10"
                          }`}
                        title={t('navbar.filter_by_date', 'Filter options')}
                        aria-label="Filter options"
                        aria-expanded={showDateFilterDropdown}
                      >
                        <SlidersHorizontal size={14} className="text-white" />
                        {activeDateFilter && activeDateFilter !== "ALL" && (
                          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-red-500 rounded-full ring-1 ring-[#195bac]" />
                        )}
                      </button>

                      {/* Filter Dropdown */}
                      {renderDateFilterDropdown()}
                    </div>

                    {/* Close Search Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseSearch();
                      }}
                      className="text-white/75 hover:text-white p-1 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                      title="Close search"
                      aria-label="Close search"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  {/* Suggestions Dropdown */}
                  {showSearchResults && (isCasboxActive ? (casboxSearchQuery.trim().length > 0 || casboxDateFilter !== "ALL") : searchQuery.trim().length > 0) && (
                    <div
                      className="absolute right-0 top-full mt-2 bg-white dark:bg-gray-900 border shadow-2xl rounded-2xl p-2.5 sm:p-3 max-h-[500px] sm:max-h-[540px] overflow-y-auto z-[9999] w-[340px] sm:w-[460px] md:w-[520px] max-w-[95vw] animate-fade-in"
                      style={{ borderColor: theme.border || '#e2e8f0' }}
                    >
                      {renderSearchResults(() => setShowSearchResults(false))}
                    </div>
                  )}
                </div>
              </form>
            )}
          </div>

          {/* USER */}
          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className="flex items-center gap-1.5 sm:gap-2 p-1 sm:pr-2.5 lg:pr-3 rounded-full bg-white/10 hover:bg-white/20 transition-all border border-transparent hover:border-white/20 cursor-pointer"
            >
              {getUsableAvatarUrl(user?.profilePictureUrl) ? (
                <>
                  <img
                    src={getUsableAvatarUrl(user.profilePictureUrl)}
                    alt="Profile"
                    className="h-7 w-7 sm:h-8 sm:w-8 rounded-full object-cover shadow-sm border border-white/20 shrink-0"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      if (e.currentTarget.nextElementSibling) {
                        e.currentTarget.nextElementSibling.style.display = "flex";
                      }
                      handleAvatarImgError(getUsableAvatarUrl(user?.profilePictureUrl) || user?.profilePictureUrl, user?.email);
                    }}
                  />
                  <div
                    style={{ display: "none" }}
                    className="h-7 w-7 sm:h-8 sm:w-8 rounded-full items-center justify-center text-white font-semibold shadow-sm shrink-0 text-[10px] sm:text-[11px] bg-[#135bec]"
                  >
                    {user?.email?.[0]?.toUpperCase() || "U"}
                  </div>
                </>
              ) : (
                <div
                  className="h-7 w-7 sm:h-8 sm:w-8 rounded-full flex items-center justify-center text-white font-semibold shadow-sm shrink-0 text-[10px] sm:text-[11px] bg-[#135bec]"
                >
                  {user?.email?.[0]?.toUpperCase() || "U"}
                </div>
              )}
              <div className="hidden lg:flex items-center gap-1.5">
                <span
                  className="text-[11px] font-medium truncate max-w-[80px] xl:max-w-[110px] text-white"
                >
                  {user?.email?.split('@')[0] || "User"}
                </span>
                {isPrimary && (
                  <MdCheckCircle className="text-white shrink-0" size={13} title={t('navbar.primary_account', 'Primary Account')} />
                )}
              </div>
              <svg
                className="h-3.5 w-3.5 hidden lg:block opacity-80 text-white shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {showDropdown && (
              <div
                className="absolute right-0 mt-3 w-[290px] sm:w-[310px] max-w-[calc(100vw-1.5rem)] rounded-2xl shadow-xl dark:shadow-soft-dark border z-50 overflow-hidden animate-fade-in bg-white dark:bg-gray-900"
                style={{ borderColor: theme.border }}
              >
                {/* Active User Large Header */}
                <div className="flex flex-col items-center px-5 py-5 border-b text-center relative" style={{ borderColor: theme.border }}>
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/jpeg, image/png, image/webp"
                    onChange={handleProfilePictureUpload}
                  />

                  <div className="relative inline-block group cursor-pointer mb-2.5" onClick={() => fileInputRef.current?.click()}>
                    {getUsableAvatarUrl(user?.profilePictureUrl) ? (
                      <>
                        <img
                          src={getUsableAvatarUrl(user.profilePictureUrl)}
                          alt={user?.username}
                          className={`w-16 h-16 rounded-full object-cover border-2 border-primary/20 ${uploadingAvatar ? 'opacity-50' : 'group-hover:opacity-80 transition-opacity'}`}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                            if (e.currentTarget.nextElementSibling) {
                              e.currentTarget.nextElementSibling.style.display = "flex";
                            }
                            handleAvatarImgError(getUsableAvatarUrl(user?.profilePictureUrl) || user?.profilePictureUrl, user?.email);
                          }}
                        />
                        <div
                          style={{ display: "none", backgroundColor: theme.accent || "#135bec" }}
                          className={`w-16 h-16 rounded-full items-center justify-center text-white text-2xl font-bold shadow-sm ${uploadingAvatar ? 'opacity-50' : 'group-hover:opacity-90 transition-opacity'}`}
                        >
                          {(user?.username || user?.email || "U").charAt(0).toUpperCase()}
                        </div>
                      </>
                    ) : (
                      <div className={`w-16 h-16 rounded-full flex items-center justify-center text-white text-2xl font-bold shadow-sm ${uploadingAvatar ? 'opacity-50' : 'group-hover:opacity-90 transition-opacity'}`} style={{ backgroundColor: theme.accent || "#135bec" }}>
                        {(user?.username || user?.email || "U").charAt(0).toUpperCase()}
                      </div>
                    )}

                    {/* Hover Overlay */}
                    <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                      <MdPhotoCamera size={24} className="text-white" />
                    </div>

                    {/* Mini Camera Badge always visible */}
                    <div className="absolute bottom-0 right-0 bg-white dark:bg-gray-800 rounded-full p-1 shadow-sm border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 group-hover:bg-gray-100 dark:group-hover:bg-gray-700 transition-colors">
                      <MdPhotoCamera size={14} />
                    </div>
                  </div>

                  <p className="text-[12.5px] font-bold text-gray-800 dark:text-gray-100 leading-tight">
                    {user?.username || "User"}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 truncate max-w-full">
                    {user?.email}
                  </p>

                  <button
                    onClick={() => {
                      setShowDropdown(false);
                      const token = getAccessToken() || "";
                      window.open(`https://account.beta-softnet.com/security?token=${encodeURIComponent(token)}`, "_blank");
                    }}
                    className="mt-3 px-3.5 py-1.5 border rounded-full text-[9.5px] font-semibold hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-all cursor-pointer flex items-center gap-1.5"
                    style={{ borderColor: theme.border, color: theme.text }}
                  >
                    <MdManageAccounts size={15} /> {t('navbar.manage_accounts', 'Manage your account')}
                  </button>
                </div>

                {/* Other Accounts List */}
                {otherSessions.length > 0 && (
                  <div className="max-h-[150px] overflow-y-auto border-b" style={{ borderColor: theme.border }}>
                    {otherSessions.map((sess) => (
                      <div
                        key={sess.email}
                        onClick={() => {
                          setShowDropdown(false);
                          switchAccount(sess.email);
                        }}
                        className="flex items-center justify-between px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer transition-all border-b last:border-b-0 dark:border-gray-800/30"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          {getUsableAvatarUrl(sess.profilePictureUrl) ? (
                            <>
                              <img
                                src={getUsableAvatarUrl(sess.profilePictureUrl)}
                                alt={sess.username}
                                className="w-7 h-7 rounded-full object-cover shrink-0"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                  if (e.currentTarget.nextElementSibling) {
                                    e.currentTarget.nextElementSibling.style.display = "flex";
                                  }
                                  handleAvatarImgError(getUsableAvatarUrl(sess.profilePictureUrl) || sess.profilePictureUrl, sess.email);
                                }}
                              />
                              <div
                                style={{ display: "none", backgroundColor: theme.accent || "#135bec" }}
                                className="w-7 h-7 rounded-full items-center justify-center text-white text-[10px] font-semibold shrink-0"
                              >
                                {(sess.username || sess.email || "U").charAt(0).toUpperCase()}
                              </div>
                            </>
                          ) : (
                            <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-semibold shrink-0" style={{ backgroundColor: theme.accent || "#135bec" }}>
                              {(sess.username || sess.email || "U").charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="truncate text-left">
                            <p className="text-[10px] font-bold text-gray-800 dark:text-gray-200 leading-tight truncate">
                              {sess.username}
                            </p>
                            <p className="text-[9px] text-gray-500 dark:text-gray-400 truncate">
                              {sess.email}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Actions */}
                <div className="p-1">
                  <button
                    onClick={() => {
                      setShowDropdown(false);
                      localStorage.removeItem("tempToken");
                      navigate("/login", { state: { addAccount: true } });
                    }}
                    className="w-full text-left px-3 py-2 text-[10.5px] rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors flex items-center gap-3 font-semibold text-gray-600 dark:text-gray-300"
                  >
                    <MdPersonAdd size={18} className="text-gray-400" /> {t('navbar.add_account', 'Add another account')}
                  </button>

                  <button
                    onClick={() => {
                      setShowDropdown(false);
                      logout();
                    }}
                    className="w-full text-left px-3 py-2 text-[10.5px] rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors flex items-center gap-3 font-semibold text-gray-600 dark:text-gray-300"
                  >
                    <MdLogout size={18} className="text-gray-400" /> {t('navbar.logout', 'Sign out of this account')}
                  </button>
                </div>

                <div className="border-t p-1" style={{ borderColor: theme.border }}>
                  <button
                    onClick={() => {
                      setShowDropdown(false);
                      logoutAll();
                    }}
                    className="w-full text-left px-3 py-2 text-[10.5px] rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors flex items-center gap-3 font-bold"
                  >
                    <MdLogout size={18} className="text-red-400" /> {t('navbar.sign_out_all', 'Sign out of all accounts')}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleBitToolSidebar}
            className={`w-8 h-8 sm:w-9 sm:h-9 p-1 rounded-lg border border-white/20 hover:border-white/30 flex items-center justify-center shrink-0 cursor-pointer transition-all duration-200 active:scale-95 translate-x-1 sm:translate-x-1.5 ${
              isBitToolSidebarOpen
                ? "bg-white/25 border-white/40"
                : "bg-white/10 hover:bg-white/20 active:bg-white/25"
            }`}
            title="Bit Tools"
            aria-label="Bit Tools"
          >
            <img
              src={bitToolLogo}
              alt="Bit Tools"
              className="w-full h-full object-contain pointer-events-none"
            />
          </button>
        </div>
      </div>

      {/* SEPARATE MOBILE SEARCH ROW: activated below the header in mobile view */}
      {isSearchOpen && (
        <div
          ref={mobileSearchContainerRef}
          className="w-full px-2.5 sm:px-3 pb-2.5 pt-1 border-t border-white/10 md:hidden animate-fade-in box-border"
        >
          <form onSubmit={handleSearch} className="relative w-full flex items-center bg-transparent">
            <div className="relative w-full flex items-center bg-transparent">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/80 pointer-events-none"
              />
              <input
                ref={mobileSearchInputRef}
                id="mobile-mail-search-input"
                type="text"
                autoComplete="off"
                value={activeSearchValue}
                onFocus={() => {
                  if (!isCasboxActive || casboxSearchQuery.trim().length > 0 || casboxDateFilter !== "ALL") {
                    setShowSearchResults(true);
                  }
                }}
                onChange={(e) => {
                  setActiveSearchValue(e.target.value);
                  setShowSearchResults(true);
                }}
                onKeyDown={handleKeyDown}
                placeholder={isCasboxActive ? "Search Casbox..." : `${t('navbar.search_placeholder', 'Search mail...')} ${folderDisplayName}...`}
                className="navbar-search-input w-full h-[34px] pl-[34px] pr-20 rounded-full text-xs placeholder:text-white/70 focus:placeholder:text-white/70 bg-white/[0.18] text-white border border-white/30 focus-visible:ring-2 focus-visible:ring-white/45 outline-none transition-colors duration-200"
              />

              {/* Actions inside mobile search bar: Clear, Date Filter, Close */}
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 sm:gap-1">
                {activeSearchValue && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveSearchValue("");
                      setShowSearchResults(false);
                      mobileSearchInputRef.current?.focus();
                    }}
                    className="text-white/70 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                    title="Clear search"
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}

                {/* Mobile Date Filter */}
                <div className="relative" ref={mobileDateFilterRef}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowDateFilterDropdown((prev) => !prev);
                    }}
                    className={`p-1 rounded-full flex items-center justify-center transition-all cursor-pointer relative ${showDateFilterDropdown || (activeDateFilter && activeDateFilter !== "ALL")
                        ? "bg-white/25 text-white shadow-xs"
                        : "text-white/75 hover:text-white hover:bg-white/10"
                      }`}
                    title={t('navbar.filter_by_date', 'Filter options')}
                    aria-label="Filter options"
                    aria-expanded={showDateFilterDropdown}
                  >
                    <SlidersHorizontal size={14} className="text-white" />
                    {activeDateFilter && activeDateFilter !== "ALL" && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-red-500 rounded-full ring-1 ring-[#195bac]" />
                    )}
                  </button>

                  {/* Filter Dropdown */}
                  {renderDateFilterDropdown()}
                </div>

                {/* Close Search Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseSearch();
                  }}
                  className="text-white/75 hover:text-white p-1 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                  title="Close search"
                  aria-label="Close search"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Suggestions Dropdown for Mobile */}
              {showSearchResults && (isCasboxActive ? (casboxSearchQuery.trim().length > 0 || casboxDateFilter !== "ALL") : searchQuery.trim().length > 0) && (
                <div
                  className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-gray-900 border shadow-2xl rounded-2xl p-2.5 max-h-[60vh] overflow-y-auto z-[9999] w-full animate-fade-in"
                  style={{ borderColor: theme.border || '#e2e8f0' }}
                >
                  {renderSearchResults(() => setShowSearchResults(false))}
                </div>
              )}
            </div>
          </form>
        </div>
      )}
      <CustomDateRangeModal
        isOpen={showCustomCalendar}
        onClose={() => setShowCustomCalendar(false)}
        initialRange={isCasboxActive ? casboxCustomDateRange : customDateRange}
        onApply={(range) => {
          if (isCasboxActive) {
            applyCasboxCustomRange(range);
            setShowCustomCalendar(false);
            setShowDateFilterDropdown(false);
            setShowSearchResults(false);
          } else {
            setDateFilter("CUSTOM");
            if (setCustomDateRange) setCustomDateRange(range);
            setShowCustomCalendar(false);
            setShowDateFilterDropdown(false);
          }
        }}
      />
    </nav>
  );
};

export default NavBar;
