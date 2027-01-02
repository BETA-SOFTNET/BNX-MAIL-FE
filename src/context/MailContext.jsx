import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { mailAPI, api, isSessionInvalidated, isMailboxAuthError, isTerminalAuthError, isImapConnectionLimitError, getImapCooldownRemainingMs, clearImapCooldown } from '../services/api';
import { API_ENDPOINTS } from '../Data/constants';
import { useAuth } from './AuthContext';
import { getSessionGeneration, getActiveEmail, normalizeEmailKey, isAuthRoute, getAccessToken } from '../utils/tokenStorage';
import { useTheme } from './ThemeContext';
import { filterDuplicateSpamEmails } from '../utils/spamFilter';
import { isClientPaginatedFolder, normalizeCanonicalFolderKey } from '../utils/paginationSelection';
import { isMailCancelError, formatMailFetchErrorMessage } from '../utils/mailErrorUtils';
import { matchesDateRange } from '../utils/dateFilter';
import toast from 'react-hot-toast';
import { useNotificationPreferences } from './NotificationPreferenceContext';
import { showNewEmailDesktopNotification } from '../utils/desktopNotification';
import UndoDeleteToast from '../components/UndoDeleteToast';
import UndoSendToast from '../components/UndoSendToast';
import { formatPendingEmailForDetails, DEFAULT_UNDO_SEND_DELAY_SECONDS } from '../utils/undoSendSettings';
import { clearDraftAttachments } from '../utils/draftAttachmentStorage';
import {
    getStoredStarredIds,
    saveStoredStarredIds,
    getStoredStarredEmailsMap,
    saveStoredStarredEmail,
    removeStoredStarredEmail,
    isEmailIdStarred,
    normalizeFolderName,
    getEmailStarKey,
    getUserKey,
    matchesScheduledAndSentEmail,
    isEmailValidScheduled,
    deduplicateStarredEmails,
    isSpamEmailItem,
    collectSpamIdentitySets,
    addSpamStarredExclusions,
    removeSpamStarredExclusions,
    isExcludedFromStarred,
    removeStarredEntriesForEmail,
} from '../utils/starredStorage';
import {
    getStoredPinnedIds,
    saveStoredPinnedIds,
    getEmailPinKey,
    isEmailPinned as checkEmailPinned
} from '../utils/pinnedStorage';
import {
    getStoredImportantIds,
    saveStoredImportantIds,
    getEmailImportantKey,
    isEmailIdImportant,
    isExcludedFromImportant,
    setManualImportantPreference,
    recordGenuineEmailOpen,
    getStoredImportantEmailsMap,
    removeStoredImportantEmail,
    saveStoredImportantEmail,
    updateStoredImportantEmailReadState,
    isEmailClassifiedImportant,
    getImportantLookupKeys,
    isEligibleForImportantOption,
    getCanonicalReadFolder,
    getReadOverrideLookupKeys,
    matchesReadOverrideSet,
    addToReadOverrideSet,
    removeFromReadOverrideSet,
    registerResolvedMailboxAddress
} from '../utils/importantStorage';
import { deduplicateAllMailEmails } from '../utils/allMailDeduplication';
import {
    extractEmailAddresses,
    isSelfSentEmail
} from '../utils/recipientSuggestions';
import {
    getUserSnoozeKey,
    saveSnoozedEmail,
    markEmailUnsnoozed,
    markEmailReturned,
    removeSnoozedEmail,
    updateSnoozedEmailReadState,
    reconcileSnoozedWithServer,
    getSnoozeMetadata,
    isEmailActivelySnoozed,
    isEmailCurrentlySnoozed,
    getActiveSnoozedCount,
    deduplicateSnoozedEmails,
    getDueSnoozedEmails,
    syncSnoozedList,
    syncInboxList
} from '../utils/snoozeStorage';
import {
    parseArchiveTargetUid,
    normalizeFolderKey,
    normalizeMessageId,
    getEmailFingerprint,
    getStableEmailKey,
    shouldKeepInFolderAfterArchive,
    matchesEmailIdentity,
    normalizeRestoreOriginFolder,
    resolveRestoreDestinationFolder,
    buildArchivedEmailCopy,
    buildRestoredEmailCopy,
    applyOptimisticArchiveToList,
    restoreArchivedEntriesToList,
    mergeArchivedEntriesIntoArchiveList,
    mergeRestoredEntriesIntoFolderList,
    reconcileOptimisticItemWithServer,
    removeFromListByIdentity,
    pruneExpiredSuppressionEntries,
    shouldSuppressEmailInFolder
} from '../utils/archiveCacheUtils';
import {
    canAccessAllInbox,
    getAssociatedBusinessEmails,
    deduplicateAllInboxEmails
} from '../utils/accountUtils';
import {
    findSystemLabelDefinition,
    getStoredSystemEmailLabels,
    matchesLabelIdentity,
    mergeEmailWithStoredSystemLabels,
    saveAppliedSystemLabel,
    removeAppliedSystemLabel,
    removeCustomLabelVisibility
} from '../utils/labelPreferences';

// Clean up any legacy persisted read UIDs from previous sessions to prevent stale overrides
try {
    if (typeof window !== 'undefined' && window.localStorage) {
        Object.keys(localStorage).forEach(k => {
            if (k.startsWith('bnx_read_emails')) {
                localStorage.removeItem(k);
            }
        });
    }
} catch (e) { }

export const getStoredSelfSentEmails = (userEmail) => {
    if (!userEmail || typeof window === 'undefined') return [];
    try {
        const cleanUser = userEmail.trim().toLowerCase();
        const raw = localStorage.getItem(`bnx_self_sent_${cleanUser}`);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
};

export const saveStoredSelfSentEmail = (emailObj, userEmail) => {
    if (!emailObj || !userEmail || typeof window === 'undefined') return;
    try {
        const cleanUser = userEmail.trim().toLowerCase();
        const list = getStoredSelfSentEmails(cleanUser);
        const uid = String(emailObj.uid ?? emailObj.id ?? emailObj.messageId ?? '');
        const messageId = emailObj.messageId ? String(emailObj.messageId) : null;

        const existingIdx = list.findIndex(m => {
            const mUid = String(m.uid ?? m.id ?? m.messageId ?? '');
            if (uid && mUid && mUid === uid) return true;
            if (messageId && m.messageId && String(m.messageId) === messageId) return true;
            if (m.subject && emailObj.subject && m.subject.trim() === emailObj.subject.trim()) {
                const dateA = new Date(m.date || m.sentDate || m.receivedDate || 0).getTime();
                const dateB = new Date(emailObj.date || emailObj.sentDate || emailObj.receivedDate || 0).getTime();
                if (dateA && dateB && Math.abs(dateA - dateB) < 300000) return true;
            }
            return false;
        });

        const entryToSave = {
            ...emailObj,
            uid: emailObj.uid ?? emailObj.id ?? (existingIdx >= 0 ? list[existingIdx].uid : String(Date.now())),
            id: emailObj.id ?? emailObj.uid ?? (existingIdx >= 0 ? list[existingIdx].id : String(Date.now())),
            messageId: emailObj.messageId || (existingIdx >= 0 ? list[existingIdx].messageId : null)
        };

        if (existingIdx >= 0) {
            list[existingIdx] = { ...list[existingIdx], ...entryToSave };
        } else {
            list.unshift(entryToSave);
        }

        const trimmed = list.slice(0, 100);
        localStorage.setItem(`bnx_self_sent_${cleanUser}`, JSON.stringify(trimmed));
    } catch (e) {
        console.warn('Failed to save self-sent email:', e);
    }
};

export const syncSelfSentEmails = (folder, emailsList, userEmail, isEmailStarredFn, readUids, unreadUids, options = {}) => {
    const { includeLocalAdditions = true } = options || {};
    if (!userEmail || !Array.isArray(emailsList)) return emailsList;
    const fKey = (folder || '').toLowerCase();
    const selfSentList = getStoredSelfSentEmails(userEmail);
    if (!Array.isArray(selfSentList) || selfSentList.length === 0) return emailsList;

    let result = [...emailsList];

    if (fKey === 'sent') {
        if (includeLocalAdditions) {
            selfSentList.forEach(sMail => {
                if (sMail.archivedFromSent) return;
                const uidStr = String(sMail.uid ?? sMail.id ?? '');
                const msgId = sMail.messageId ? String(sMail.messageId) : null;

                const existingIdx = result.findIndex(m => {
                    const mUid = String(m.uid ?? m.id ?? '');
                    if (uidStr && mUid && mUid === uidStr) return true;
                    if (msgId && m.messageId && String(m.messageId) === msgId) return true;
                    if (isSelfSentEmail(m, userEmail) && m.subject && sMail.subject && m.subject.trim() === sMail.subject.trim()) {
                        const dateA = new Date(m.date || m.sentDate || m.receivedDate || 0).getTime();
                        const dateB = new Date(sMail.date || sMail.sentDate || sMail.receivedDate || 0).getTime();
                        if (dateA && dateB && Math.abs(dateA - dateB) < 300000) return true;
                    }
                    return false;
                });

                if (existingIdx >= 0) {
                    // Preserve confirmed server IMAP UID (UIDs change across Archive/Restore cycles); only backfill if missing
                    if (!result[existingIdx].uid && sMail.uid) {
                        result[existingIdx].uid = sMail.uid;
                        result[existingIdx].id = sMail.uid;
                    } else if (result[existingIdx].uid && String(result[existingIdx].uid) !== String(sMail.uid)) {
                        saveStoredSelfSentEmail({ ...sMail, uid: result[existingIdx].uid, id: result[existingIdx].uid }, userEmail);
                    }
                } else {
                    result.push({
                        ...sMail,
                        folderName: 'Sent',
                        isDraft: false,
                        draft: false,
                        isRead: true,
                        read: true,
                        sentDate: sMail.sentDate || sMail.date || sMail.receivedDate,
                        date: sMail.sentDate || sMail.date || sMail.receivedDate
                    });
                }
            });
        }

        // Deduplicate Sent by canonical Message-ID or folder-scoped UID
        const seenSentKeys = new Set();
        result = result.filter(m => {
            const msgId = m.messageId ? String(m.messageId).trim() : '';
            const u = String(m.uid ?? m.id ?? '');
            const key = msgId ? `msg:${msgId}` : (u ? `${m.folderName || 'Sent'}:${u}` : '');
            if (!key) return true;
            if (seenSentKeys.has(key)) return false;
            seenSentKeys.add(key);
            return true;
        });

        sortEmailsByDateDesc(result);
        return result;
    }

    if (['inbox', 'all-inbox', 'allinbox', 'unread'].includes(fKey)) {
        // Rely on authoritative backend IMAP delivery for self-sent emails in Inbox;
        // do not inject synthetic localStorage duplicates that collide with real server UIDs/read states.
        const hiddenInboxItems = selfSentList.filter(s => s.deletedFromInbox || s.archivedFromInbox);
        if (hiddenInboxItems.length > 0) {
            const hiddenUids = new Set(hiddenInboxItems.map(s => String(s.uid ?? s.id ?? '')).filter(Boolean));
            const hiddenMsgIds = new Set(hiddenInboxItems.map(s => normalizeMessageId(s.messageId)).filter(Boolean));
            result = result.filter(m => {
                const u = String(m.uid ?? m.id ?? '');
                const mId = normalizeMessageId(m.messageId);
                if (u && hiddenUids.has(u)) return false;
                if (mId && hiddenMsgIds.has(mId)) return false;
                return true;
            });
        }

        // Deduplicate Inbox by canonical Message-ID or folder-scoped UID
        const seenInboxKeys = new Set();
        result = result.filter(m => {
            const msgId = normalizeMessageId(m.messageId);
            const u = String(m.uid ?? m.id ?? '');
            const key = msgId ? `msg:${msgId}` : (u ? `${m.folderName || 'INBOX'}:${u}` : '');
            if (!key) return true;
            if (seenInboxKeys.has(key)) return false;
            seenInboxKeys.add(key);
            return true;
        });

        sortEmailsByDateDesc(result);
        return result;
    }

    return result;
};

const updateSelfSentItemFlags = (identifier, userEmail, updater) => {
    if (!identifier || !userEmail || typeof window === 'undefined') return;
    try {
        const cleanUser = userEmail.trim().toLowerCase();
        const list = getStoredSelfSentEmails(cleanUser);
        const strId = String(identifier).trim();
        const normMsgId = normalizeMessageId(strId);
        let changed = false;
        list.forEach(item => {
            const u = String(item.uid ?? item.id ?? '');
            const mId = normalizeMessageId(item.messageId);
            if ((u && u === strId) || (normMsgId && mId && mId === normMsgId)) {
                updater(item);
                changed = true;
            }
        });
        if (changed) {
            localStorage.setItem(`bnx_self_sent_${cleanUser}`, JSON.stringify(list));
        }
    } catch { }
};

export const markSelfSentDeletedFromInbox = (uid, userEmail) => {
    updateSelfSentItemFlags(uid, userEmail, (item) => { item.deletedFromInbox = true; });
};

export const unmarkSelfSentDeletedFromInbox = (uid, userEmail) => {
    updateSelfSentItemFlags(uid, userEmail, (item) => { delete item.deletedFromInbox; });
};

export const markSelfSentArchivedFromSent = (uid, userEmail) => {
    updateSelfSentItemFlags(uid, userEmail, (item) => { item.archivedFromSent = true; });
};

export const unmarkSelfSentArchivedFromSent = (uid, userEmail) => {
    updateSelfSentItemFlags(uid, userEmail, (item) => { delete item.archivedFromSent; });
};

export const markSelfSentArchivedFromInbox = (uid, userEmail) => {
    updateSelfSentItemFlags(uid, userEmail, (item) => { item.archivedFromInbox = true; });
};

export const unmarkSelfSentArchivedFromInbox = (uid, userEmail) => {
    updateSelfSentItemFlags(uid, userEmail, (item) => { delete item.archivedFromInbox; });
};

const ARCHIVE_ORIGIN_MAX_ENTRIES = 200;

const getStoredArchiveOrigins = (userEmail) => {
    if (!userEmail || typeof window === 'undefined') return [];
    try {
        const cleanUser = userEmail.trim().toLowerCase();
        const raw = localStorage.getItem(`bnx_archive_origin_${cleanUser}`);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const saveStoredArchiveOrigin = (userEmail, record) => {
    if (!userEmail || !record?.originalFolder || typeof window === 'undefined') return;
    try {
        const cleanUser = userEmail.trim().toLowerCase();
        const list = getStoredArchiveOrigins(cleanUser).filter(existing => {
            if (record.stableKey && existing.stableKey === record.stableKey) return false;
            if (record.messageId && existing.messageId && normalizeMessageId(existing.messageId) === normalizeMessageId(record.messageId)) return false;
            return true;
        });
        list.unshift({
            ...record,
            archivedAt: record.archivedAt || Date.now()
        });
        localStorage.setItem(`bnx_archive_origin_${cleanUser}`, JSON.stringify(list.slice(0, ARCHIVE_ORIGIN_MAX_ENTRIES)));
    } catch { }
};

const findStoredArchiveOrigin = (userEmail, emailObj, uid = null) => {
    if (!userEmail || typeof window === 'undefined') return null;
    const list = getStoredArchiveOrigins(userEmail);
    if (!list.length) return null;
    const targetMsgId = normalizeMessageId(emailObj?.messageId);
    const targetFp = getEmailFingerprint(emailObj);
    const cleanUid = parseArchiveTargetUid(uid ?? emailObj?.uid ?? emailObj?.id);

    return list.find(entry => {
        if (targetMsgId && entry.messageId && normalizeMessageId(entry.messageId) === targetMsgId) return true;
        if (targetFp && entry.fingerprint && entry.fingerprint === targetFp) return true;
        if (cleanUid && entry.archiveUid && String(entry.archiveUid) === cleanUid) return true;
        if (cleanUid && entry.uid && String(entry.uid) === cleanUid) return true;
        return false;
    }) || null;
};

const removeStoredArchiveOrigin = (userEmail, emailObj, uid = null) => {
    if (!userEmail || typeof window === 'undefined') return;
    try {
        const cleanUser = userEmail.trim().toLowerCase();
        const list = getStoredArchiveOrigins(cleanUser);
        if (!list.length) return;
        const targetMsgId = normalizeMessageId(emailObj?.messageId);
        const targetFp = getEmailFingerprint(emailObj);
        const cleanUid = parseArchiveTargetUid(uid ?? emailObj?.uid ?? emailObj?.id);
        const filtered = list.filter(entry => {
            if (targetMsgId && entry.messageId && normalizeMessageId(entry.messageId) === targetMsgId) return false;
            if (targetFp && entry.fingerprint && entry.fingerprint === targetFp) return false;
            if (cleanUid && entry.archiveUid && String(entry.archiveUid) === cleanUid) return false;
            if (cleanUid && entry.uid && String(entry.uid) === cleanUid) return false;
            return true;
        });
        localStorage.setItem(`bnx_archive_origin_${cleanUser}`, JSON.stringify(filtered));
    } catch { }
};

// Helper functions for session-scoped read UIDs to preserve read status across in-session refreshes
const getStoredReadUids = (email) => {
    if (!email || typeof window === 'undefined') return new Set();
    try {
        const norm = normalizeEmailKey(email);
        const raw = sessionStorage.getItem(`bnx_read_uids_${norm}`) ?? sessionStorage.getItem(`bnx_read_uids_${email}`);
        // Only retain folder- or messageId-scoped keys (`inbox:1`, `sent:1`, `mid:...`) so bare UIDs never collide across folders
        return raw ? new Set(JSON.parse(raw).map(v => String(v)).filter(v => v.includes(':'))) : new Set();
    } catch {
        return new Set();
    }
};

const saveStoredReadUids = (email, set) => {
    if (!email || typeof window === 'undefined') return;
    try {
        const norm = normalizeEmailKey(email);
        sessionStorage.setItem(`bnx_read_uids_${norm}`, JSON.stringify(Array.from(set)));
    } catch { }
};

const getStoredUnreadUids = (email) => {
    if (!email || typeof window === 'undefined') return new Set();
    try {
        const norm = normalizeEmailKey(email);
        const raw = sessionStorage.getItem(`bnx_unread_uids_${norm}`) ?? sessionStorage.getItem(`bnx_unread_uids_${email}`);
        return raw ? new Set(JSON.parse(raw).map(v => String(v)).filter(v => v.includes(':'))) : new Set();
    } catch {
        return new Set();
    }
};

const saveStoredUnreadUids = (email, set) => {
    if (!email || typeof window === 'undefined') return;
    try {
        const norm = normalizeEmailKey(email);
        sessionStorage.setItem(`bnx_unread_uids_${norm}`, JSON.stringify(Array.from(set)));
    } catch { }
};

const FOLDER_CACHE_FRESH_MS = 15000;

const normalizeFolderKeyForDedup = (folderKey = '') => {
    const k = String(folderKey || '').toLowerCase();
    if (k === 'drafts') return 'draft';
    if (k === 'allmail') return 'all-mail';
    if (k === 'allinbox') return 'all-inbox';
    return k;
};

const createCancelError = (message = 'canceled') => {
    const err = new Error(message);
    err.name = 'CanceledError';
    err.code = 'ERR_CANCELED';
    return err;
};

const formatMailFetchError = (error, fallbackMsg = 'Failed to load emails') => (
    formatMailFetchErrorMessage(error, fallbackMsg, {
        isImapLimit: isImapConnectionLimitError(error),
        isMailboxAuth: isMailboxAuthError(error),
    })
);

const runWithConcurrency = async (taskFns = [], maxConcurrent = 2, signal = null) => {
    if (!Array.isArray(taskFns) || taskFns.length === 0) return [];
    const results = new Array(taskFns.length);
    let nextIndex = 0;
    let abortedOrLimitedError = null;
    const workerCount = Math.min(Math.max(1, maxConcurrent), taskFns.length);

    const workers = Array.from({ length: workerCount }, async () => {
        while (true) {
            if (abortedOrLimitedError) return;
            if (signal?.aborted) {
                abortedOrLimitedError = createCancelError('canceled');
                return;
            }
            const idx = nextIndex++;
            if (idx >= taskFns.length) return;
            try {
                results[idx] = await taskFns[idx]();
            } catch (err) {
                if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) {
                    abortedOrLimitedError = err;
                    return;
                }
                throw err;
            }
        }
    });

    await Promise.all(workers);
    if (abortedOrLimitedError) throw abortedOrLimitedError;
    return results;
};

const sortEmailsByDateDesc = (list) => {
    if (!Array.isArray(list)) return list;
    return list.sort((a, b) => {
        const getTimestamp = (m) => {
            if (!m) return 0;
            const d = m.receivedDate || m.sentDate || m.date || m.createdAt || m.timestamp;
            if (!d) return 0;
            const t = new Date(d).getTime();
            return isNaN(t) ? 0 : t;
        };
        const timeA = getTimestamp(a);
        const timeB = getTimestamp(b);
        if (timeA === 0 && timeB === 0) return 0;
        if (timeA === 0) return 1;
        if (timeB === 0) return -1;
        if (timeB !== timeA) return timeB - timeA;
        const uidA = Number(a.uid);
        const uidB = Number(b.uid);
        if (!isNaN(uidA) && !isNaN(uidB)) return uidB - uidA;
        return 0;
    });
};

const MailContext = createContext();

export const MailProvider = ({ children }) => {
    const { user } = useAuth();
    const userRef = useRef(user);
    userRef.current = user;
    const activeUserKey = normalizeEmailKey(user?.email) || (user?.userId ? String(user.userId) : '');
    const { emailsPerPage: limit } = useTheme();
    const limitRef = useRef(limit);
    limitRef.current = limit;
    const notifPrefs = useNotificationPreferences();
    const notifPrefsRef = useRef(notifPrefs);
    useEffect(() => {
        notifPrefsRef.current = notifPrefs;
    }, [notifPrefs]);
    const [emails, setEmails] = useState([]);
    const emailsRef = useRef(emails);
    useEffect(() => {
        emailsRef.current = emails;
    }, [emails]);
    const inFlightLabelOpsRef = useRef(new Map());

    const readUidsRef = useRef(getStoredReadUids(user?.email));
    const unreadUidsRef = useRef(getStoredUnreadUids(user?.email));
    const activeMailboxEmailRef = useRef('');
    const knownInboxIdsRef = useRef(new Set());
    const inboxBaselineReadyRef = useRef(false);

    useEffect(() => {
        readUidsRef.current = getStoredReadUids(user?.email);
        unreadUidsRef.current = getStoredUnreadUids(user?.email);
        activeMailboxEmailRef.current = '';
        knownInboxIdsRef.current = new Set();
        inboxBaselineReadyRef.current = false;
    }, [user?.email]);

    const recordResolvedMailboxEmail = useCallback((mailboxEmail) => {
        if (!mailboxEmail || typeof mailboxEmail !== 'string') return;
        const clean = mailboxEmail.trim().toLowerCase();
        if (!clean) return;
        activeMailboxEmailRef.current = clean;
        registerResolvedMailboxAddress(userRef.current || user?.email, clean);
    }, [user?.email]);

    const getEffectiveUserIdentity = useCallback(() => {
        const base = userRef.current || user?.email;
        const resolved = activeMailboxEmailRef.current;
        if (!resolved) return base;
        if (!base) return { email: resolved, mailboxEmail: resolved, resolvedMailboxEmail: resolved };
        if (typeof base === 'string') {
            return {
                email: base,
                mailboxEmail: resolved,
                resolvedMailboxEmail: resolved,
                aliases: [base, resolved]
            };
        }
        const existingAliases = Array.isArray(base.aliases) ? base.aliases : [];
        return {
            ...base,
            mailboxEmail: base.mailboxEmail || resolved,
            resolvedMailboxEmail: resolved,
            aliases: [...existingAliases, resolved]
        };
    }, [user]);

    const processIncomingInboxEmails = useCallback((normalizedEmails, targetPage) => {
        if (targetPage !== 1 || !Array.isArray(normalizedEmails)) return;

        const getIds = (e) => {
            const ids = [];
            const uid = e?.uid ?? e?.id;
            if (uid !== undefined && uid !== null && uid !== '') ids.push(`uid:${String(uid)}`);
            if (e?.messageId) ids.push(`msg:${String(e.messageId).trim()}`);
            return ids;
        };

        if (!inboxBaselineReadyRef.current) {
            for (const email of normalizedEmails) {
                for (const key of getIds(email)) {
                    knownInboxIdsRef.current.add(key);
                }
            }
            inboxBaselineReadyRef.current = true;
            return;
        }

        const newEmails = [];
        for (const email of normalizedEmails) {
            const keys = getIds(email);
            if (keys.length === 0) continue;
            const alreadySeen = keys.some((k) => knownInboxIdsRef.current.has(k));
            for (const k of keys) {
                knownInboxIdsRef.current.add(k);
            }
            if (!alreadySeen) {
                newEmails.push(email);
            }
        }

        if (
            newEmails.length > 0 &&
            notifPrefsRef.current?.inboxNotifications !== false &&
            notifPrefsRef.current?.desktopNotifications === true
        ) {
            // Cap to 5 notifications per batch to avoid flooding the OS notification center
            for (const email of newEmails.slice(0, 5)) {
                showNewEmailDesktopNotification(email, userRef.current?.email);
            }
        }
    }, []);

    const isEmailRead = useCallback((uid, emailObj = null) => {
        if (uid === undefined || uid === null) return false;
        const strUid = String(uid);
        const item = emailObj || emailsRef.current?.find(m => String(m.uid ?? m.id) === strUid);
        const folder = item?.folderName || currentFolderRef.current || 'inbox';
        if (matchesReadOverrideSet(unreadUidsRef.current, strUid, folder, item)) return false;
        if (matchesReadOverrideSet(readUidsRef.current, strUid, folder, item)) return true;
        if (emailObj && (emailObj.isRead !== undefined || emailObj.read !== undefined)) {
            return Boolean(emailObj.isRead ?? emailObj.read);
        }
        return item ? Boolean(item.isRead ?? item.read) : false;
    }, []);
    const [dateFilter, setDateFilter] = useState("ALL");
    const [customDateRange, setCustomDateRange] = useState(null);

    const resetDateFilter = useCallback(() => {
        setDateFilter("ALL");
        setCustomDateRange(null);
    }, []);

    const matchesDateFilter = useCallback((email) => {
        return matchesDateRange(email, dateFilter, customDateRange);
    }, [dateFilter, customDateRange]);

    const [currentFolder, setCurrentFolder] = useState('inbox');
    const currentFolderRef = useRef('inbox');
    const pagesCache = useRef({});
    const recentlyArchivedRef = useRef(new Map());
    const recentlyUnarchivedRef = useRef(new Map());
    const folderMutationVersionRef = useRef(new Map());
    const archiveOpQueuesRef = useRef(new Map());
    const confirmedServerUidRef = useRef(new Map());
    const reconcileInFlightRef = useRef(new Map());
    const unsnoozeInFlightRef = useRef(new Set());
    const silentFetchInFlight = useRef(new Set());
    const activeFetchInFlight = useRef(new Map());
    const forceFetchInFlightRef = useRef(new Set());
    const folderFetchSeqRef = useRef(new Map());
    const folderFetchedAtRef = useRef(new Map());
    const activeFolderAbortControllerRef = useRef(null);
    const silentFetchAbortControllersRef = useRef(new Map());
    const silentRefreshQueueRef = useRef(Promise.resolve());
    const activeExplicitFetchIdRef = useRef(0);

    const getFolderMutationVersion = useCallback((folder) => {
        const key = normalizeFolderKey(folder);
        return folderMutationVersionRef.current.get(key) || 0;
    }, []);

    const bumpFolderMutationVersion = useCallback((folders = []) => {
        folders.forEach(f => {
            if (!f) return;
            const key = normalizeFolderKey(f);
            folderMutationVersionRef.current.set(key, (folderMutationVersionRef.current.get(key) || 0) + 1);
            if (key === 'drafts') {
                folderMutationVersionRef.current.set('draft', (folderMutationVersionRef.current.get('draft') || 0) + 1);
            } else if (key === 'draft') {
                folderMutationVersionRef.current.set('drafts', (folderMutationVersionRef.current.get('drafts') || 0) + 1);
            }
            const clearKeys = [key];
            if (key === 'draft' || key === 'drafts') clearKeys.push('draft', 'drafts');
            if (key === 'all-mail' || key === 'allmail') clearKeys.push('all-mail', 'allmail');
            for (const fKey of Array.from(folderFetchedAtRef.current.keys())) {
                if (clearKeys.some(ck => fKey.includes(`_${ck}_`))) {
                    folderFetchedAtRef.current.delete(fKey);
                }
            }
        });
    }, []);

    const enqueueEmailArchiveOp = useCallback((stableKey, taskFn) => {
        if (!stableKey) return taskFn();
        const prev = archiveOpQueuesRef.current.get(stableKey) || Promise.resolve();
        const next = prev.catch(() => { }).then(taskFn);
        let cleanup;
        cleanup = next.finally(() => {
            if (archiveOpQueuesRef.current.get(stableKey) === cleanup) {
                archiveOpQueuesRef.current.delete(stableKey);
            }
        });
        archiveOpQueuesRef.current.set(stableKey, cleanup);
        return next;
    }, []);

    const invalidateCache = useCallback((folder) => {
        if (!folder) return;
        const folderKey = folder.toLowerCase();
        delete pagesCache.current[folderKey];
        delete pagesCache.current[`${folderKey}_total`];
        const aliasKeys = [folderKey];
        if (folderKey === 'draft' || folderKey === 'drafts') aliasKeys.push('draft', 'drafts');
        if (folderKey === 'all-mail' || folderKey === 'allmail') aliasKeys.push('all-mail', 'allmail');
        for (const fKey of Array.from(folderFetchedAtRef.current.keys())) {
            if (aliasKeys.some(ak => fKey.includes(`_${ak}_`))) {
                folderFetchedAtRef.current.delete(fKey);
            }
        }
        if (folderKey === 'scheduled' && typeof window !== 'undefined') {
            delete window.__bnx_scheduled_cache;
        }
    }, []);

    const invalidateStalePagesExceptPage1 = useCallback((folder) => {
        if (!folder) return;
        const folderKey = folder.toLowerCase();
        const folderCache = pagesCache.current[folderKey];
        if (folderCache && typeof folderCache === 'object') {
            Object.keys(folderCache).forEach(pKey => {
                if (String(pKey) !== '1') {
                    delete folderCache[pKey];
                }
            });
        }
    }, []);
    const [loading, setLoading] = useState(false);
    const [fetchError, setFetchError] = useState(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const isRefreshingRef = useRef(false);
    const [unreadCounts, setUnreadCounts] = useState(() => ({
        inbox: 0,
        unread: 0,
        spam: 0,
        trash: 0,
        important: 0,
        snoozed: getActiveSnoozedCount(user?.email)
    }));

    useEffect(() => {
        setUnreadCounts(prev => ({
            ...prev,
            snoozed: getActiveSnoozedCount(user?.email)
        }));
    }, [user?.email]);

    // Reset folder page caches, emails, and loading/error states strictly when active account identity changes
    const prevActiveUserKeyRef = useRef(activeUserKey);
    useEffect(() => {
        if (prevActiveUserKeyRef.current !== activeUserKey) {
            prevActiveUserKeyRef.current = activeUserKey;
            activeMailboxEmailRef.current = '';
            pagesCache.current = {};
            recentlyArchivedRef.current.clear();
            recentlyUnarchivedRef.current.clear();
            folderMutationVersionRef.current.clear();
            archiveOpQueuesRef.current.clear();
            confirmedServerUidRef.current.clear();
            reconcileInFlightRef.current.clear();
            silentFetchInFlight.current.clear();
            activeFetchInFlight.current.clear();
            forceFetchInFlightRef.current.clear();
            folderFetchSeqRef.current.clear();
            folderFetchedAtRef.current.clear();
            activeExplicitFetchIdRef.current += 1;
            if (activeFolderAbortControllerRef.current) {
                try { activeFolderAbortControllerRef.current.abort(); } catch { }
                activeFolderAbortControllerRef.current = null;
            }
            silentFetchAbortControllersRef.current.forEach((ctrl) => {
                try { ctrl.abort(); } catch { }
            });
            silentFetchAbortControllersRef.current.clear();
            if (typeof window !== 'undefined') {
                delete window.__bnx_scheduled_cache;
            }
            if (undoCountdownTimerRef.current) {
                clearInterval(undoCountdownTimerRef.current);
                undoCountdownTimerRef.current = null;
            }
            pendingUndoDeleteRef.current = null;
            setPendingUndoDelete(null);
            invalidateCache('all-inbox');
            invalidateCache('allinbox');
            invalidateCache('inbox');
            setEmails([]);
            setTotalEmails(0);
            setLabels([]);
            setFetchError(null);
            setLoading(false);
            setIsRefreshing(false);
            isRefreshingRef.current = false;
            setUnreadCounts({
                inbox: 0,
                unread: 0,
                spam: 0,
                trash: 0,
                important: 0,
                snoozed: getActiveSnoozedCount(userRef.current?.email)
            });
        }

        return () => {
            if (activeFolderAbortControllerRef.current) {
                try { activeFolderAbortControllerRef.current.abort(); } catch { }
                activeFolderAbortControllerRef.current = null;
            }
            silentFetchAbortControllersRef.current.forEach((ctrl) => {
                try { ctrl.abort(); } catch { }
            });
            silentFetchAbortControllersRef.current.clear();
        };
    }, [activeUserKey, invalidateCache]);

    const [labels, setLabels] = useState([]);
    const labelsRef = useRef(labels);
    labelsRef.current = labels;
    const [totalEmails, setTotalEmails] = useState(0);
    const [pendingUndoDelete, setPendingUndoDelete] = useState(null);
    const pendingUndoDeleteRef = useRef(null);
    const undoCountdownTimerRef = useRef(null);
    const [currentPage, setCurrentPage] = useState(1);
    const currentPageRef = useRef(1);
    const prevLimitRef = useRef(limit);

    const updateCurrentPage = useCallback((page) => {
        currentPageRef.current = page;
        setCurrentPage(page);
    }, []);

    // Invalidate cached pages and reset to Page 1 whenever items-per-page limit changes
    useEffect(() => {
        if (prevLimitRef.current === limit) return;
        prevLimitRef.current = limit;
        if (activeFolderAbortControllerRef.current) {
            try { activeFolderAbortControllerRef.current.abort(); } catch { }
            activeFolderAbortControllerRef.current = null;
        }
        silentFetchAbortControllersRef.current.forEach((ctrl) => {
            try { ctrl.abort(); } catch { }
        });
        silentFetchAbortControllersRef.current.clear();
        activeFetchInFlight.current.clear();
        silentFetchInFlight.current.clear();
        pagesCache.current = {};
        folderFetchedAtRef.current.clear();
        updateCurrentPage(1);
    }, [limit, updateCurrentPage]);

    const upsertIntoAllMailState = useCallback((incomingItems) => {
        const items = (Array.isArray(incomingItems) ? incomingItems : [incomingItems]).filter(Boolean);
        if (items.length === 0) return;

        ['all-mail', 'allmail'].forEach(amKey => {
            const folderCache = pagesCache.current[amKey];
            if (folderCache && Array.isArray(folderCache[1])) {
                const next = deduplicateAllMailEmails([...items, ...folderCache[1]]);
                sortEmailsByDateDesc(next);
                folderCache[1] = next;
                pagesCache.current[`${amKey}_total`] = next.length;
            }
        });

        const curLower = currentFolderRef.current?.toLowerCase() || '';
        if (curLower === 'all-mail' || curLower === 'allmail') {
            const base = Array.isArray(emailsRef.current) ? emailsRef.current : [];
            const nextActive = deduplicateAllMailEmails([...items, ...base]);
            sortEmailsByDateDesc(nextActive);
            emailsRef.current = nextActive;
            setEmails(nextActive);
            setTotalEmails(nextActive.length);
        }

        bumpFolderMutationVersion(['all-mail', 'allmail']);
    }, [bumpFolderMutationVersion]);

    const patchAllMailState = useCallback((matcherFn, updaterOrNull) => {
        if (typeof matcherFn !== 'function') return;

        const transformList = (list) => {
            if (!Array.isArray(list)) return list;
            if (updaterOrNull === null) {
                return list.filter(m => !matcherFn(m));
            }
            return list.map(m => (matcherFn(m) ? updaterOrNull(m) : m)).filter(Boolean);
        };

        ['all-mail', 'allmail'].forEach(amKey => {
            const folderCache = pagesCache.current[amKey];
            if (folderCache && typeof folderCache === 'object') {
                Object.keys(folderCache).forEach(pKey => {
                    if (Array.isArray(folderCache[pKey])) {
                        folderCache[pKey] = transformList(folderCache[pKey]);
                        if (String(pKey) === '1') {
                            pagesCache.current[`${amKey}_total`] = folderCache[pKey].length;
                        }
                    }
                });
            }
        });

        const curLower = currentFolderRef.current?.toLowerCase() || '';
        if (curLower === 'all-mail' || curLower === 'allmail') {
            const base = Array.isArray(emailsRef.current) ? emailsRef.current : [];
            const nextActive = transformList(base);
            emailsRef.current = nextActive;
            setEmails(nextActive);
            setTotalEmails(nextActive.length);
        }

        bumpFolderMutationVersion(['all-mail', 'allmail']);
    }, [bumpFolderMutationVersion]);

    const [starredIds, setStarredIds] = useState(() => getStoredStarredIds(user?.email));
    const starredIdsRef = useRef(starredIds);

    const getInitialSentDraftUids = (email) => {
        try {
            const key = getUserKey('bnx_sent_draft_uids', email);
            const stored = sessionStorage.getItem(key);
            return stored ? new Set(JSON.parse(stored)) : new Set();
        } catch (e) {
            return new Set();
        }
    };
    const sentDraftUidsRef = useRef(getInitialSentDraftUids(user?.email));

    const getInitialSentEmailLabels = (email) => {
        try {
            const key = getUserKey('bnx_sent_email_labels', email);
            const stored = localStorage.getItem(key) || sessionStorage.getItem(key);
            return stored ? JSON.parse(stored) : {};
        } catch (e) {
            return {};
        }
    };
    const sentEmailLabelsRef = useRef(getInitialSentEmailLabels(user?.email));

    useEffect(() => {
        sentDraftUidsRef.current = getInitialSentDraftUids(user?.email);
        sentEmailLabelsRef.current = getInitialSentEmailLabels(user?.email);
    }, [user?.email]);

    const updateSentEmailLabels = useCallback((uid, labelsList) => {
        if (!uid) return;
        const normalizedList = Array.isArray(labelsList) ? labelsList : [];
        sentEmailLabelsRef.current[String(uid)] = normalizedList;
        try {
            const key = getUserKey('bnx_sent_email_labels', user?.email);
            localStorage.setItem(key, JSON.stringify(sentEmailLabelsRef.current));
            sessionStorage.setItem(key, JSON.stringify(sentEmailLabelsRef.current));
        } catch (e) { }
    }, [user?.email]);

    const attachStoredSystemLabels = useCallback((emailList) => {
        if (!Array.isArray(emailList)) return emailList;
        const sysLabelsMap = getStoredSystemEmailLabels();
        return emailList.map((m) => mergeEmailWithStoredSystemLabels(m, sysLabelsMap));
    }, []);

    useEffect(() => {
        starredIdsRef.current = starredIds;
    }, [starredIds]);

    useEffect(() => {
        const loaded = getStoredStarredIds(user?.email);
        setStarredIds(loaded);
        starredIdsRef.current = loaded;
    }, [user?.email]);

    useEffect(() => {
        const handleSync = (e) => {
            const loaded = getStoredStarredIds(user?.email);
            setStarredIds(loaded);
            starredIdsRef.current = loaded;

            if (e?.detail) {
                const { uid, starred } = e.detail;
                const uidStr = String(uid);
                setEmails(prev => {
                    if (currentFolderRef.current?.toLowerCase() === 'starred' && !starred) {
                        return prev.filter(m => String(m.uid ?? m.id ?? '') !== uidStr);
                    }
                    return prev.map(m => {
                        const mUid = String(m.uid ?? m.id ?? '');
                        if (mUid === uidStr) {
                            return { ...m, starred: Boolean(starred), isStarred: Boolean(starred) };
                        }
                        return m;
                    });
                });
            }
        };
        window.addEventListener('storage', handleSync);
        window.addEventListener('bnx-starred-updated', handleSync);

        const handleLabelsSync = (e) => {
            const { uid, labels: updatedLabels, action, label, labelId } = e.detail || {};
            const uidStr = uid != null ? String(uid) : null;
            if (!uidStr) return;

            setEmails(prev => prev.map(m => {
                const mUid = String(m.uid ?? m.id ?? '');
                if (mUid === uidStr) {
                    if (Array.isArray(updatedLabels)) {
                        return { ...m, labels: updatedLabels };
                    }
                    if (action === 'add' && label) {
                        const existing = Array.isArray(m.labels) ? m.labels : [];
                        if (!existing.some(l => matchesLabelIdentity(l, label))) {
                            return { ...m, labels: [...existing, label] };
                        }
                    } else if (action === 'remove' && labelId) {
                        const existing = Array.isArray(m.labels) ? m.labels : [];
                        return { ...m, labels: existing.filter(l => !matchesLabelIdentity(l, labelId) && String(l?.id ?? l) !== String(labelId)) };
                    }
                }
                return m;
            }));

            // Sync with sent labels cache if target is in sent folder
            if (Array.isArray(updatedLabels)) {
                updateSentEmailLabels(uidStr, updatedLabels);
            }
        };
        window.addEventListener('bnx-email-labels-updated', handleLabelsSync);

        return () => {
            window.removeEventListener('storage', handleSync);
            window.removeEventListener('bnx-starred-updated', handleSync);
            window.removeEventListener('bnx-email-labels-updated', handleLabelsSync);
        };
    }, [user?.email]);

    const isEmailStarred = useCallback((uid, folder = '', email = null) => {
        if (!uid && uid !== 0 && !email) return false;
        const u = uid ?? email?.uid ?? email?.id;
        const isDraft = folder === 'draft' || folder === 'drafts' ||
            email?.isDraft === true || email?.draft === true ||
            email?.folderName?.toLowerCase()?.includes('draft') ||
            currentFolderRef.current?.toLowerCase() === 'draft' ||
            currentFolderRef.current?.toLowerCase() === 'drafts';
        const f = isDraft ? 'draft' : (folder || email?.folderName || '');
        return isEmailIdStarred(u, user?.email, f, email);
    }, [user?.email]);

    /* ---------------- PINNED EMAILS SYSTEM ---------------- */
    const [pinnedIds, setPinnedIds] = useState(() => getStoredPinnedIds(user?.email));
    const pinnedIdsRef = useRef(pinnedIds);

    useEffect(() => {
        pinnedIdsRef.current = pinnedIds;
    }, [pinnedIds]);

    useEffect(() => {
        const loaded = getStoredPinnedIds(user?.email);
        setPinnedIds(loaded);
        pinnedIdsRef.current = loaded;
    }, [user?.email]);

    useEffect(() => {
        const handlePinnedSync = () => {
            const loaded = getStoredPinnedIds(user?.email);
            setPinnedIds(loaded);
            pinnedIdsRef.current = loaded;
        };
        window.addEventListener('storage', handlePinnedSync);
        window.addEventListener('bnx-pinned-emails-changed', handlePinnedSync);
        return () => {
            window.removeEventListener('storage', handlePinnedSync);
            window.removeEventListener('bnx-pinned-emails-changed', handlePinnedSync);
        };
    }, [user?.email]);

    const isEmailPinned = useCallback((uid, email = null) => {
        if (!uid && uid !== 0 && !email) return false;
        if (email && email.isPinned === true) return true;
        const key = getEmailPinKey(uid, email);
        if (!key) return false;
        const currentSet = pinnedIdsRef.current || pinnedIds;
        return currentSet.has(key);
    }, [pinnedIds]);

    const handleTogglePin = useCallback((uid, email = null) => {
        const key = getEmailPinKey(uid, email);
        if (!key) return false;
        const next = new Set(pinnedIdsRef.current || []);
        let isNowPinned = false;
        if (next.has(key)) {
            next.delete(key);
            isNowPinned = false;
        } else {
            next.add(key);
            isNowPinned = true;
        }
        saveStoredPinnedIds(next, user?.email);
        setPinnedIds(next);
        pinnedIdsRef.current = next;
        return isNowPinned;
    }, [user?.email]);

    const handlePinEmails = useCallback((uids) => {
        if (!Array.isArray(uids) || uids.length === 0) return;
        const next = new Set(pinnedIdsRef.current || []);
        uids.forEach(uid => {
            const key = getEmailPinKey(uid);
            if (key) next.add(key);
        });
        saveStoredPinnedIds(next, user?.email);
        setPinnedIds(next);
        pinnedIdsRef.current = next;
    }, [user?.email]);

    const handleUnpinEmails = useCallback((uids) => {
        if (!Array.isArray(uids) || uids.length === 0) return;
        const next = new Set(pinnedIdsRef.current || []);
        uids.forEach(uid => {
            const key = getEmailPinKey(uid);
            if (key) next.delete(key);
        });
        saveStoredPinnedIds(next, user?.email);
        setPinnedIds(next);
        pinnedIdsRef.current = next;
    }, [user?.email]);

    /* ---------------- IMPORTANT EMAILS SYSTEM ---------------- */
    const [importantIds, setImportantIds] = useState(() => getStoredImportantIds(user?.email));
    const importantIdsRef = useRef(importantIds);

    useEffect(() => {
        importantIdsRef.current = importantIds;
    }, [importantIds]);

    useEffect(() => {
        const loaded = getStoredImportantIds(user?.email);
        setImportantIds(loaded);
        importantIdsRef.current = loaded;
    }, [user?.email]);

    const isEmailImportant = useCallback((uid, email = null, folder = null) => {
        if (!uid && uid !== 0 && !email) return false;
        const activeUser = getEffectiveUserIdentity();
        const strUid = String(uid ?? email?.uid ?? email?.id ?? '');
        const resolvedFolder = folder || email?.folderName || currentFolderRef.current || 'inbox';
        return isEmailClassifiedImportant(strUid, resolvedFolder, email, activeUser, importantIdsRef.current);
    }, [getEffectiveUserIdentity]);

    const isEmailImportantEligible = useCallback((email, folder = '') => {
        if (!email || typeof email !== 'object') return false;
        const activeUser = getEffectiveUserIdentity();
        return isEligibleForImportantOption(email, activeUser, folder || email?.folderName || currentFolderRef.current || '');
    }, [getEffectiveUserIdentity]);

    const computeImportantUnreadCount = useCallback((overrideImportantList = null) => {
        const activeUser = getEffectiveUserIdentity();
        const activeEmail = normalizeEmailKey(activeUser?.email || activeUser || getActiveEmail());
        if (!activeEmail) return 0;

        // Track exclusions by Message-ID, folder-free fingerprint (when Message-ID is absent), or explicit Inbox undo-delete UID
        // Never use bare non-Inbox UIDs (e.g. Sent UID 1), because Dovecot IMAP numbers every folder's UIDs starting at 1
        const pendingInboxDeleteUids = new Set();
        const excludedMids = new Set();
        const excludedFingerprints = new Set();
        const getWeakFingerprint = (m) => {
            if (!m) return '';
            const subj = String(m.subject || '').trim().toLowerCase();
            const from = String(m.senderEmail || m.from || '').trim().toLowerCase();
            const dt = String(m.receivedDate || m.sentDate || m.date || '').trim();
            return (subj || from || dt) ? `${from}|${subj}|${dt}` : '';
        };
        const collectExcluded = (list) => {
            if (!Array.isArray(list)) return;
            list.forEach((m) => {
                const mid = normalizeMessageId(m?.messageId);
                if (mid) {
                    excludedMids.add(mid);
                } else {
                    const fp = getWeakFingerprint(m);
                    if (fp) excludedFingerprints.add(fp);
                }
            });
        };
        ['trash', 'spam', 'sent', 'draft', 'drafts', 'archive', 'snoozed', 'scheduled'].forEach((fk) => {
            const fc = pagesCache.current?.[fk];
            if (fc && typeof fc === 'object') {
                Object.values(fc).forEach(collectExcluded);
            }
        });
        if (pendingUndoDeleteRef.current?.items) {
            pendingUndoDeleteRef.current.items.forEach((it) => {
                const itFolder = normalizeFolderName(it?.fKey || it?.folder || it?.email?.folderName || '', it?.email);
                if (it?.uid !== undefined && it?.uid !== null && ['inbox', 'important', 'unread', 'allinbox', 'all-inbox'].includes(itFolder)) {
                    pendingInboxDeleteUids.add(String(it.uid).trim());
                }
                const mid = normalizeMessageId(it?.email?.messageId);
                if (mid) excludedMids.add(mid);
            });
        }

        let sourceItems = [];
        if (Array.isArray(overrideImportantList)) {
            sourceItems = overrideImportantList;
        } else {
            const impCache = pagesCache.current?.['important'];
            const cachedImpItems = [];
            if (impCache && typeof impCache === 'object') {
                Object.values(impCache).forEach((pageArr) => {
                    if (Array.isArray(pageArr)) cachedImpItems.push(...pageArr);
                });
            }
            const inboxCache = pagesCache.current?.['inbox'];
            const cachedInboxItems = [];
            if (inboxCache && typeof inboxCache === 'object') {
                Object.values(inboxCache).forEach((pageArr) => {
                    if (Array.isArray(pageArr)) cachedInboxItems.push(...pageArr);
                });
            }
            const storedMap = getStoredImportantEmailsMap(activeUser);
            sourceItems = [
                ...cachedInboxItems,
                ...cachedImpItems,
                ...Array.from(storedMap.values()),
            ];
        }

        const seenKeys = new Set();
        let unreadTotal = 0;
        sourceItems.forEach((item) => {
            if (!item) return;
            const uidStr = String(item.uid ?? item.id ?? '').trim();
            const mid = normalizeMessageId(item.messageId);
            if ((uidStr && pendingInboxDeleteUids.has(uidStr)) || (mid && excludedMids.has(mid))) {
                return;
            }
            if (!mid) {
                const fp = getWeakFingerprint(item);
                if (fp && excludedFingerprints.has(fp)) return;
            }
            if (isExcludedFromImportant(item, activeUser)) {
                return;
            }
            const normFolder = normalizeFolderName(item.folderName || 'inbox', item);
            if (!isEmailClassifiedImportant(uidStr, normFolder, item, activeUser, importantIdsRef.current)) {
                return;
            }
            const dedupeKey = mid ? `mid:${mid}` : (uidStr ? `${normFolder}:${uidStr}` : '');
            if (dedupeKey && seenKeys.has(dedupeKey)) {
                return;
            }
            if (dedupeKey) seenKeys.add(dedupeKey);

            const effectiveRead = matchesReadOverrideSet(unreadUidsRef.current, uidStr, normFolder, item)
                ? false
                : (matchesReadOverrideSet(readUidsRef.current, uidStr, normFolder, item) ? true : Boolean(item.isRead ?? item.read));
            if (!effectiveRead) {
                unreadTotal += 1;
            }
        });

        return Math.max(0, unreadTotal);
    }, [getEffectiveUserIdentity]);

    const handleToggleImportant = useCallback(async (uid, folder = 'INBOX', emailObj = null, requestedStatus = null) => {
        if (!uid && uid !== 0 && !emailObj) return false;
        const activeUser = getEffectiveUserIdentity();
        const strUid = String(uid ?? emailObj?.uid ?? emailObj?.id ?? '');
        if (!strUid) return false;

        let resolvedEmail = emailObj || emailsRef.current.find(m => String(m.uid ?? m.id) === strUid);
        if (!resolvedEmail && pagesCache.current) {
            const pref = [String(folder || currentFolderRef.current || '').toLowerCase(), 'inbox', 'important', 'sent', 'all-mail', 'allmail', 'starred'];
            for (const fk of pref) {
                if (!fk || !pagesCache.current[fk]) continue;
                for (const p of Object.keys(pagesCache.current[fk])) {
                    const list = pagesCache.current[fk][p];
                    if (Array.isArray(list)) {
                        const match = list.find(m => String(m.uid ?? m.id) === strUid);
                        if (match) {
                            resolvedEmail = match;
                            break;
                        }
                    }
                }
                if (resolvedEmail) break;
            }
        }

        const targetFolder = folder || resolvedEmail?.folderName || currentFolderRef.current || 'INBOX';
        if (resolvedEmail) {
            if (!isEligibleForImportantOption(resolvedEmail, activeUser, targetFolder)) {
                return false;
            }
        } else {
            const normTarget = normalizeFolderName(targetFolder);
            if (['trash', 'deleted', 'spam', 'junk', 'draft', 'drafts', 'scheduled', 'outbox'].includes(normTarget)) {
                return false;
            }
        }

        const virtualFolders = ['unread', 'all-inbox', 'allinbox', 'starred', 'important', 'all-mail', 'allmail'];
        const toBackendImapFolder = (f) => {
            const lower = String(f || '').trim().toLowerCase();
            if (!lower || lower === 'inbox') return 'INBOX';
            if (lower === 'sent' || lower === 'send') return 'Sent';
            if (lower === 'draft' || lower === 'drafts') return 'Drafts';
            if (lower === 'spam' || lower === 'junk') return 'Spam';
            if (lower === 'trash' || lower === 'deleted') return 'Trash';
            if (lower === 'archive' || lower === 'archived') return 'Archive';
            if (lower === 'snoozed') return 'Snoozed';
            return f;
        };
        const rawFolderForApi = resolvedEmail?.originalFolderName
            || (resolvedEmail?.folderName && !virtualFolders.includes(String(resolvedEmail.folderName).toLowerCase()) ? resolvedEmail.folderName : '')
            || (!virtualFolders.includes(String(targetFolder).toLowerCase()) ? targetFolder : 'INBOX');
        const apiFolder = toBackendImapFolder(rawFolderForApi);

        emailObj = resolvedEmail;
        const targetCanon = getCanonicalReadFolder(targetFolder, emailObj);
        const targetMid = normalizeMessageId(emailObj?.messageId);
        const currentStatus = isEmailImportant(strUid, emailObj, targetFolder);
        const nextStatus = requestedStatus !== null ? Boolean(requestedStatus) : !currentStatus;

        const currentReadStatus = matchesReadOverrideSet(unreadUidsRef.current, strUid, targetFolder, emailObj)
            ? false
            : (matchesReadOverrideSet(readUidsRef.current, strUid, targetFolder, emailObj) ? true : Boolean(emailObj?.isRead ?? emailObj?.read));
        const normalizedEmailObj = emailObj
            ? { ...emailObj, isRead: currentReadStatus, read: currentReadStatus }
            : emailObj;

        setManualImportantPreference(strUid, targetFolder, normalizedEmailObj, nextStatus, activeUser);
        const nextSet = getStoredImportantIds(activeUser);
        setImportantIds(nextSet);
        importantIdsRef.current = nextSet;

        const matchesTarget = (m, cacheFolder = '') => {
            if (!m) return false;
            const mMid = normalizeMessageId(m.messageId);
            if (targetMid && mMid) return targetMid === mMid;
            const mUid = String(m.uid ?? m.id ?? '').trim();
            if (!mUid || mUid !== strUid) return false;
            return getCanonicalReadFolder(cacheFolder || m.folderName, m) === targetCanon;
        };

        // Optimistically update in state (remove immediately if currently viewing /important and marked Not Important)
        const curLower = (currentFolderRef.current || '').toLowerCase();
        let removedFromActive = 0;
        setEmails(prev => {
            if (curLower === 'important' && !nextStatus) {
                const next = prev.filter(m => !matchesTarget(m, curLower));
                removedFromActive = prev.length - next.length;
                emailsRef.current = next;
                return next;
            }
            const next = prev.map(m => (matchesTarget(m, curLower) ? { ...m, isImportant: nextStatus, important: nextStatus } : m));
            emailsRef.current = next;
            return next;
        });
        if (curLower === 'important' && !nextStatus && removedFromActive > 0) {
            setTotalEmails(t => Math.max(0, t - removedFromActive));
        }

        if (pagesCache.current) {
            let removedFromImportantCache = false;
            Object.keys(pagesCache.current).forEach(fKey => {
                if (fKey.endsWith('_total') || !pagesCache.current[fKey]) return;
                Object.keys(pagesCache.current[fKey]).forEach(pKey => {
                    if (!Array.isArray(pagesCache.current[fKey][pKey])) return;
                    if (fKey === 'important' && !nextStatus) {
                        const beforeLen = pagesCache.current[fKey][pKey].length;
                        pagesCache.current[fKey][pKey] = pagesCache.current[fKey][pKey].filter(m => !matchesTarget(m, fKey));
                        if (pagesCache.current[fKey][pKey].length < beforeLen) {
                            removedFromImportantCache = true;
                        }
                    } else {
                        pagesCache.current[fKey][pKey] = pagesCache.current[fKey][pKey].map(m =>
                            matchesTarget(m, fKey) ? { ...m, isImportant: nextStatus, important: nextStatus } : m
                        );
                    }
                });
            });
            let addedToImportantCache = false;
            if (nextStatus && normalizedEmailObj && !isExcludedFromImportant(normalizedEmailObj, activeUser) && pagesCache.current['important']?.[1]) {
                const p1 = pagesCache.current['important'][1];
                if (!p1.some(m => matchesTarget(m, 'important'))) {
                    pagesCache.current['important'][1] = [{ ...normalizedEmailObj, folderName: normalizedEmailObj.folderName || apiFolder || 'INBOX', isImportant: true, important: true }, ...p1];
                    addedToImportantCache = true;
                }
            }
            if (typeof pagesCache.current['important_total'] === 'number') {
                if (!nextStatus && removedFromImportantCache) {
                    pagesCache.current['important_total'] = Math.max(0, pagesCache.current['important_total'] - 1);
                } else if (nextStatus && addedToImportantCache) {
                    pagesCache.current['important_total'] += 1;
                }
            } else if (pagesCache.current['important']?.[1]) {
                pagesCache.current['important_total'] = pagesCache.current['important'][1].length;
            }
        }

        const updatedImportantUnread = computeImportantUnreadCount();
        setUnreadCounts(c => ({
            ...c,
            important: updatedImportantUnread
        }));

        invalidateCache('all-mail');
        invalidateCache('allmail');

        try {
            await mailAPI.toggleImportant(strUid, apiFolder, nextStatus);
        } catch (err) {
            console.error("Failed to update important status:", err);
        }

        return nextStatus;
    }, [getEffectiveUserIdentity, isEmailImportant, computeImportantUnreadCount, invalidateCache]);

    const recordEmailOpen = useCallback((emailObj) => {
        if (!emailObj) return null;
        const activeUser = getEffectiveUserIdentity();
        const folder = emailObj.folderName || currentFolderRef.current || 'INBOX';
        const uidStr = String(emailObj.uid ?? emailObj.id ?? '');
        const currentReadStatus = matchesReadOverrideSet(unreadUidsRef.current, uidStr, folder, emailObj)
            ? false
            : (matchesReadOverrideSet(readUidsRef.current, uidStr, folder, emailObj) ? true : Boolean(emailObj.isRead ?? emailObj.read));
        const normalizedEmailObj = { ...emailObj, isRead: currentReadStatus, read: currentReadStatus };
        const outcome = recordGenuineEmailOpen(normalizedEmailObj, activeUser, folder);
        if (!outcome?.recorded) return outcome;

        if (outcome.becameImportant) {
            const targetCanon = getCanonicalReadFolder(folder, normalizedEmailObj);
            const targetMid = normalizeMessageId(normalizedEmailObj.messageId);
            const matchesTarget = (m, cacheFolder = '') => {
                if (!m) return false;
                const mMid = normalizeMessageId(m.messageId);
                if (targetMid && mMid) return targetMid === mMid;
                const mUid = String(m.uid ?? m.id ?? '').trim();
                if (!mUid || mUid !== uidStr) return false;
                return getCanonicalReadFolder(cacheFolder || m.folderName, m) === targetCanon;
            };

            setEmails(prev => {
                const next = prev.map(m => (matchesTarget(m, currentFolderRef.current) ? { ...m, isImportant: true, important: true } : m));
                emailsRef.current = next;
                return next;
            });

            if (pagesCache.current) {
                Object.keys(pagesCache.current).forEach(fKey => {
                    if (fKey.endsWith('_total') || !pagesCache.current[fKey]) return;
                    Object.keys(pagesCache.current[fKey]).forEach(pKey => {
                        if (Array.isArray(pagesCache.current[fKey][pKey])) {
                            pagesCache.current[fKey][pKey] = pagesCache.current[fKey][pKey].map(m =>
                                matchesTarget(m, fKey) ? { ...m, isImportant: true, important: true } : m
                            );
                        }
                    });
                });
                if (!isExcludedFromImportant(normalizedEmailObj, activeUser) && pagesCache.current['important']?.[1]) {
                    const p1 = pagesCache.current['important'][1];
                    if (!p1.some(m => matchesTarget(m, 'important'))) {
                        pagesCache.current['important'][1] = [{ ...normalizedEmailObj, folderName: normalizedEmailObj.folderName || 'INBOX', isImportant: true, important: true }, ...p1];
                        if (typeof pagesCache.current['important_total'] === 'number') {
                            pagesCache.current['important_total'] += 1;
                        } else {
                            pagesCache.current['important_total'] = pagesCache.current['important'][1].length;
                        }
                    }
                }
            }

            if (pagesCache.current?.['all-mail']) {
                delete pagesCache.current['all-mail'];
                delete pagesCache.current['all-mail_total'];
            }

            setUnreadCounts(c => ({
                ...c,
                important: computeImportantUnreadCount()
            }));

            if (uidStr) {
                mailAPI.toggleImportant(uidStr, folder, true).catch(() => {});
            }
        }

        return outcome;
    }, [getEffectiveUserIdentity, computeImportantUnreadCount]);

    useEffect(() => {
        currentFolderRef.current = currentFolder;
    }, [currentFolder]);

    const fetchEmailsSilentlyRef = useRef(null);

    const fetchLabelEmails = useCallback(async (labelId, silent = false, page = null, force = false) => {
        const cacheKey = `label-${labelId}`;
        const folderKey = `label-${String(labelId).toLowerCase()}`;
        const prevFolder = currentFolderRef.current || '';
        const prevPage = currentPageRef.current || 1;
        const isFolderChange = prevFolder.toLowerCase() !== folderKey;
        const targetPage = isFolderChange
            ? (page !== null && page !== undefined ? page : 1)
            : (page !== null && page !== undefined ? page : currentPageRef.current);

        const activeUser = userRef.current;
        if (!activeUser || isAuthRoute() || isSessionInvalidated()) {
            setLoading(false);
            if (force) {
                setIsRefreshing(false);
                isRefreshingRef.current = false;
            }
            return;
        }
        const startedGen = getSessionGeneration();
        const startedEmail = normalizeEmailKey(activeUser?.email || getActiveEmail());
        const reqKey = `${startedEmail}_${folderKey}_${targetPage}_${limit}`;

        if (force) {
            setIsRefreshing(true);
            isRefreshingRef.current = true;
            const existingSilentCtrl = silentFetchAbortControllersRef.current.get(`${startedEmail}_${folderKey}_${targetPage}`);
            if (existingSilentCtrl) {
                try { existingSilentCtrl.abort(); } catch { }
            }
        } else if (!silent && pagesCache.current[cacheKey] && pagesCache.current[cacheKey][targetPage]) {
            if (activeFolderAbortControllerRef.current) {
                try { activeFolderAbortControllerRef.current.abort(); } catch { }
                activeFolderAbortControllerRef.current = null;
            }
            updateCurrentPage(targetPage);
            const cachedList = pagesCache.current[cacheKey][targetPage];
            const cachedTotal = pagesCache.current[`${cacheKey}_total`] ?? cachedList.length;
            emailsRef.current = cachedList;
            setEmails(cachedList);
            setTotalEmails(cachedTotal);
            setFetchError(null);
            setCurrentFolder(cacheKey);
            currentFolderRef.current = cacheKey;
            setLoading(false);
            const lastFetchedAt = folderFetchedAtRef.current.get(reqKey) || 0;
            if (Date.now() - lastFetchedAt >= FOLDER_CACHE_FRESH_MS) {
                fetchEmailsSilentlyRef.current?.(cacheKey, targetPage);
            }
            return;
        }

        if (!force && activeFetchInFlight.current.has(reqKey)) {
            return activeFetchInFlight.current.get(reqKey);
        }

        updateCurrentPage(targetPage);

        let requestController = null;
        let explicitFetchId = null;
        if (!silent || force) {
            if (activeFolderAbortControllerRef.current) {
                try { activeFolderAbortControllerRef.current.abort(); } catch { }
            }
            if (isFolderChange) {
                silentFetchAbortControllersRef.current.forEach((ctrl, sKey) => {
                    if (!sKey.includes(`_${folderKey}_`)) {
                        try { ctrl.abort(); } catch { }
                    }
                });
            }
            requestController = typeof AbortController !== 'undefined' ? new AbortController() : null;
            activeFolderAbortControllerRef.current = requestController;
            explicitFetchId = ++activeExplicitFetchIdRef.current;
            setLoading(true);
            setFetchError(null);
        }
        // Only clear if the folder actually changed to avoid flashing on auto-polling/refresh
        if (isFolderChange) {
            emailsRef.current = [];
            setEmails([]);
            setTotalEmails(0);
        }
        setCurrentFolder(cacheKey);
        currentFolderRef.current = cacheKey;

        const runLabelFetch = async () => {
            try {
                // Fetching all emails for a specific label
                // Endpoint follows the pattern /api/mail/labels/{id}
                const res = await api.get(
                    `${API_ENDPOINTS.MAIL.LABELS}/${labelId}?page=${targetPage}&limit=${limit}`,
                    requestController ? { signal: requestController.signal } : {}
                );
                if (getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
                    return;
                }
                if (res.data?.success) {
                    setFetchError(null);
                    folderFetchedAtRef.current.set(reqKey, Date.now());
                    const data = res.data.data;
                    const totalCount = data.totalCount || 0;
                    setTotalEmails(totalCount);

                    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
                    if (targetPage > totalPages) {
                        const validPage = totalPages;
                        updateCurrentPage(validPage);
                        if (validPage !== targetPage) {
                            return await fetchLabelEmails(labelId, silent, validPage, force);
                        }
                    }

                    const customLabelTarget = (labelsRef.current || []).find(l => String(l.id) === String(labelId)) || { id: labelId, name: `label-${labelId}` };
                    const rawEmails = data.emails || (Array.isArray(data) ? data : []);
                    const normalizedEmails = rawEmails.map(m => {
                        const uidStr = String(m.uid ?? m.id ?? '');
                        const f = m.folderName || `label-${labelId}`;
                        const isStarred = isEmailStarred(uidStr, f, m);
                        const isMarkedRead = matchesReadOverrideSet(readUidsRef.current, uidStr, f, m);
                        const isMarkedUnread = matchesReadOverrideSet(unreadUidsRef.current, uidStr, f, m);
                        const isRead = !isMarkedUnread && (isMarkedRead || (m.isRead !== undefined ? Boolean(m.isRead) : (m.read !== undefined ? Boolean(m.read) : false)));

                        // Ensure the target label is attached
                        let emailLabels = Array.isArray(m.labels) ? [...m.labels] : [];
                        if (customLabelTarget) {
                            const hasTarget = emailLabels.some(l => matchesLabelIdentity(l, customLabelTarget) || String(l?.id ?? l) === String(labelId));
                            if (!hasTarget) {
                                emailLabels.push(customLabelTarget);
                            }
                        }

                        return {
                            ...m,
                            labels: emailLabels,
                            isRead,
                            read: isRead,
                            starred: isStarred,
                            isStarred: isStarred
                        };
                    }).filter(m => {
                        const isTrash = m.folderName?.toLowerCase() === 'trash' || m.folderName?.toLowerCase() === 'deleted' || m.isTrash === true || m.isDeleted === true || m.deleted === true;
                        if (isTrash) return false;
                        return true;
                    });

                    normalizedEmails.sort((a, b) => {
                        const dateA = new Date(a.date || a.receivedDate || a.sentDate || 0);
                        const dateB = new Date(b.date || b.receivedDate || b.sentDate || 0);
                        return dateB - dateA;
                    });

                    const finalEmails = attachStoredSystemLabels(normalizedEmails);
                    // Cache the page for instant tab/folder switching
                    if (!pagesCache.current[cacheKey]) pagesCache.current[cacheKey] = {};
                    pagesCache.current[cacheKey][targetPage] = finalEmails;
                    pagesCache.current[`${cacheKey}_total`] = Math.max(totalCount, finalEmails.length);

                    emailsRef.current = finalEmails;
                    setEmails(finalEmails);
                }
            } catch (error) {
                if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED' || error?.message === 'canceled' || getSessionGeneration() !== startedGen) {
                    return;
                }
                if (!isFolderChange && !silent && !force && targetPage !== prevPage && !pagesCache.current[cacheKey]?.[targetPage]) {
                    updateCurrentPage(prevPage);
                }
                const msg = formatMailFetchError(error, 'Failed to load labeled emails');
                if (emailsRef.current.length === 0) {
                    setFetchError(msg);
                }
                if (isMailboxAuthError(error)) {
                    toast.error(msg, { id: 'bnx-mailbox-auth-error' });
                } else if (!isSessionInvalidated() && !isTerminalAuthError(error) && error?.response?.status !== 401) {
                    console.error('Failed to fetch label emails:', error);
                    if (!silent) toast.error(msg, { id: `mail-fetch-err-${folderKey}` });
                }
            } finally {
                if (!silent || force) {
                    if (activeExplicitFetchIdRef.current === explicitFetchId) {
                        if (force) {
                            setIsRefreshing(false);
                            isRefreshingRef.current = false;
                        }
                        setLoading(false);
                        if (activeFolderAbortControllerRef.current === requestController) {
                            activeFolderAbortControllerRef.current = null;
                        }
                    }
                }
            }
        };

        let fetchPromise = null;
        fetchPromise = runLabelFetch().finally(() => {
            if (fetchPromise && activeFetchInFlight.current.get(reqKey) === fetchPromise) {
                activeFetchInFlight.current.delete(reqKey);
            }
        });
        activeFetchInFlight.current.set(reqKey, fetchPromise);
        return fetchPromise;
    }, [activeUserKey, limit, updateCurrentPage, isEmailStarred, attachStoredSystemLabels]);

    const getStarredWithDrafts = useCallback(async (targetPage = 1, pageLimit = limit, force = false, reqConfig = {}) => {
        let apiEmails = [];
        let apiTotalCount = 0;
        let apiHasMore = false;
        let apiSuccess = false;

        try {
            const apiRes = await mailAPI.getStarred(targetPage, pageLimit, reqConfig);
            if (apiRes?.data?.success && apiRes.data.data) {
                const dataObj = apiRes.data.data;
                apiEmails = Array.isArray(dataObj) ? dataObj : (dataObj.emails || []);
                apiTotalCount = typeof dataObj.totalCount === 'number' ? dataObj.totalCount : apiEmails.length;
                apiHasMore = Boolean(dataObj.hasMore || apiTotalCount > targetPage * pageLimit);
                apiSuccess = true;
            }
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || err?.message === 'canceled') {
                throw err;
            }
            console.warn('[Starred] Backend mailAPI.getStarred failed:', err?.message || err);
            if (force) {
                throw err;
            }
        }

        const rawStarredList = [];
        const storedMap = getStoredStarredEmailsMap(user?.email);
        const currentStarredIds = getStoredStarredIds(user?.email);
        const nextStarredIds = new Set(currentStarredIds);
        let excludedApiCount = 0;

        // 1. Merge in server starred emails if API succeeded (authoritative server body, attachments, labels)
        if (apiSuccess && Array.isArray(apiEmails)) {
            apiEmails.forEach(item => {
                const isDraft = item.isDraft === true || item.draft === true || item.folderName?.toLowerCase()?.includes('draft');
                const isTrash = item.folderName?.toLowerCase() === 'trash' || item.isTrash === true || item.deleted === true;
                const isArchivedItem = item.folderName?.toLowerCase() === 'archive' || item.folderName?.toLowerCase() === 'archived' || item.isArchived === true || item.archived === true;
                const isSnoozedItem = item.isSnoozed === true || item.snoozed === true || item.folderName?.toLowerCase() === 'snoozed' || getSnoozeMetadata(item, user?.email)?.status === 'snoozed';
                if (isTrash || isArchivedItem || isSnoozedItem) {
                    excludedApiCount += 1;
                    return;
                }

                const uidStr = String(item.uid ?? item.id ?? '');
                const normFolder = isDraft ? 'draft' : normalizeFolderName(item.folderName || 'inbox', item);
                const starKey = getEmailStarKey(uidStr, normFolder, item);

                if (starKey) {
                    nextStarredIds.add(starKey);
                }

                rawStarredList.push({
                    ...item,
                    folderName: isDraft ? 'Drafts' : (item.folderName || normFolder),
                    isDraft: isDraft,
                    draft: isDraft,
                    starred: true,
                    isStarred: true
                });
            });
        }

        // 2. Populate from locally stored starred emails only on page 1 (or offline fallback)
        if (targetPage === 1 || !apiSuccess) {
            storedMap.forEach((email) => {
                const isDraft = email.isDraft === true || email.draft === true || email.folderName?.toLowerCase()?.includes('draft');
                const isTrash = email.folderName?.toLowerCase() === 'trash' || email.isTrash === true || email.deleted === true;
                const uidStr = String(email.uid ?? email.id ?? '');
                const isArchivedItem = email.folderName?.toLowerCase() === 'archive' || email.folderName?.toLowerCase() === 'archived' || email.isArchived === true || email.archived === true || Boolean(findStoredArchiveOrigin(user?.email, email, uidStr));
                const isSnoozedItem = email.isSnoozed === true || email.snoozed === true || email.folderName?.toLowerCase() === 'snoozed' || getSnoozeMetadata(email, user?.email)?.status === 'snoozed';
                if (isTrash || isArchivedItem || isSnoozedItem) return;
                const normFolder = isDraft ? 'draft' : (normalizeFolderName(email.folderName, email) || 'inbox');

                if (isEmailIdStarred(uidStr, user?.email, normFolder, email)) {
                    rawStarredList.push({
                        ...email,
                        folderName: isDraft ? 'Drafts' : (email.folderName || normFolder),
                        isDraft: isDraft,
                        draft: isDraft,
                        starred: true,
                        isStarred: true
                    });
                }
            });
        }

        saveStoredStarredIds(nextStarredIds, user?.email);
        setStarredIds(nextStarredIds);
        starredIdsRef.current = nextStarredIds;

        // 3. Filter and deduplicate: strictly one entry per unique email
        const deduplicatedEmails = deduplicateStarredEmails(rawStarredList);

        sortEmailsByDateDesc(deduplicatedEmails);
        const unreadCount = deduplicatedEmails.filter(e => !e.isRead && !e.read).length;

        const effectiveApiTotal = Math.max(0, apiTotalCount - excludedApiCount);
        const resolvedTotalCount = (apiSuccess && (apiHasMore || apiEmails.length >= pageLimit || targetPage > 1))
            ? Math.max(deduplicatedEmails.length, effectiveApiTotal)
            : deduplicatedEmails.length;

        return {
            data: {
                success: true,
                data: {
                    emails: deduplicatedEmails,
                    totalCount: resolvedTotalCount,
                    hasMore: apiHasMore,
                    unreadCount: unreadCount
                }
            }
        };
    }, [user?.email, limit]);

    const fetchAllPages = useCallback(async (fetchPageFn, pageSize = 200, signal = null) => {
        if (signal?.aborted) throw createCancelError('canceled');
        const reqCfg = signal ? { signal } : {};
        const firstRes = await fetchPageFn(1, pageSize, reqCfg);
        if (signal?.aborted) throw createCancelError('canceled');
        if (!firstRes?.data?.success) {
            return { success: false, emails: [], totalCount: 0, unreadCount: 0 };
        }
        const firstData = firstRes.data.data || {};
        const mailboxEmail = typeof firstData.email === 'string' ? firstData.email.trim().toLowerCase() : '';
        const firstBatch = Array.isArray(firstData) ? firstData : (firstData.emails || []);
        const totalCount = typeof firstData.totalCount === 'number' ? firstData.totalCount : firstBatch.length;
        const unreadCount = typeof firstData.unreadCount === 'number' ? firstData.unreadCount : 0;

        if (firstBatch.length === 0 || totalCount <= firstBatch.length) {
            return { success: true, emails: firstBatch, totalCount, unreadCount, mailboxEmail };
        }

        const totalPages = Math.ceil(totalCount / pageSize);
        const collected = [...firstBatch];
        const remainingPages = [];
        for (let p = 2; p <= totalPages; p++) {
            remainingPages.push(p);
        }

        const BATCH_SIZE = 4;
        for (let i = 0; i < remainingPages.length; i += BATCH_SIZE) {
            if (signal?.aborted) throw createCancelError('canceled');
            const slice = remainingPages.slice(i, i + BATCH_SIZE);
            const batchResults = await Promise.all(
                slice.map(p => fetchPageFn(p, pageSize, reqCfg).catch((err) => {
                    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
                    return null;
                }))
            );
            for (const r of batchResults) {
                if (r?.data?.success) {
                    const d = r.data.data || {};
                    const items = Array.isArray(d) ? d : (d.emails || []);
                    collected.push(...items);
                }
            }
        }

        return { success: true, emails: collected, totalCount: Math.max(totalCount, collected.length), unreadCount, mailboxEmail };
    }, []);

    const fetchAllInboxEmails = useCallback(async (targetPage = 1, pageLimit = limit, reqConfig = {}) => {
        const signal = reqConfig?.signal || null;
        const activeUser = userRef.current;
        // Personal accounts or unauthorized users must never access or fetch All Inbox
        if (!canAccessAllInbox(activeUser)) {
            return {
                data: {
                    success: true,
                    data: {
                        emails: [],
                        totalCount: 0,
                        unreadCount: 0
                    }
                }
            };
        }

        const sessionsStr = typeof window !== 'undefined' ? localStorage.getItem('bnx_sessions') : null;
        let sessions = {};
        try {
            sessions = sessionsStr ? JSON.parse(sessionsStr) : {};
        } catch (e) { }

        const currentEmail = (activeUser?.email || '').trim().toLowerCase();
        const authorizedBusinessEmails = getAssociatedBusinessEmails(activeUser, sessions);
        const authorizedEmailSet = new Set(authorizedBusinessEmails.map(e => e.trim().toLowerCase()));

        // Filter sessions so we ONLY query authorized accounts belonging to the current business
        const sessionKeys = Object.keys(sessions).filter(k => authorizedEmailSet.has(k.trim().toLowerCase()));
        let allEmails = [];

        const fetchPromises = sessionKeys.map(async (email) => {
            const sessionObj = sessions[email];
            const token = sessionObj?.accessToken;
            if (!token) return [];
            try {
                const paged = await fetchAllPages(
                    (p, l, cfg) => api.get(`${API_ENDPOINTS.MAIL.INBOX}?page=${p}&limit=${l}`, {
                        ...(cfg || {}),
                        headers: { Authorization: `Bearer ${token}` }
                    }),
                    200,
                    signal
                );
                if (paged.success) {
                    return paged.emails.map(e => ({
                        ...e,
                        accountEmail: email
                    }));
                }
            } catch (err) {
                if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
                console.error(`Failed to fetch all-inbox for ${email}:`, err);
            }
            return [];
        });

        // Ensure the active logged-in business account's inbox is included if not fetched via sessions
        const isCurrentFetched = sessionKeys.some(k => k.trim().toLowerCase() === currentEmail);
        if (!isCurrentFetched && currentEmail) {
            fetchPromises.push((async () => {
                try {
                    const paged = await fetchAllPages((p, l, cfg) => mailAPI.getInbox(p, l, cfg), 200, signal);
                    if (paged.success) {
                        return paged.emails.map(e => ({
                            ...e,
                            accountEmail: currentEmail
                        }));
                    }
                } catch (err) {
                    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
                    console.error("Failed to fetch fallback inbox for all-inbox:", err);
                }
                return [];
            })());
        }

        const results = await Promise.all(fetchPromises);
        allEmails = results.flat();

        if (allEmails.length === 0 && isCurrentFetched) {
            try {
                const paged = await fetchAllPages((p, l, cfg) => mailAPI.getInbox(p, l, cfg), 200, signal);
                if (paged.success) {
                    allEmails = paged.emails.map(e => ({
                        ...e,
                        accountEmail: currentEmail
                    }));
                }
            } catch (err) {
                if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
                console.error("Failed to fetch fallback inbox for all-inbox:", err);
            }
        }

        // Strictly keep emails belonging to authorized business accounts/mailboxes only
        const filteredEmails = allEmails.filter(item => {
            if (!item) return false;
            const acc = (item.accountEmail || currentEmail).trim().toLowerCase();
            return authorizedEmailSet.has(acc);
        });

        // Deduplicate emails across accounts/mailboxes
        const uniqueEmails = deduplicateAllInboxEmails(filteredEmails);

        uniqueEmails.sort((a, b) => {
            const dateA = new Date(a.date || a.receivedDate || a.sentDate || 0);
            const dateB = new Date(b.date || b.receivedDate || b.sentDate || 0);
            return dateB - dateA;
        });

        const totalUnreadCount = uniqueEmails.filter(e => !e.isRead && !e.read).length;

        return {
            data: {
                success: true,
                data: {
                    emails: uniqueEmails,
                    totalCount: uniqueEmails.length,
                    unreadCount: totalUnreadCount
                }
            }
        };
    }, [activeUserKey, limit, fetchAllPages]);

    const fetchAllMailEmails = useCallback(async (targetPage = 1, pageLimit = limit, reqConfig = {}) => {
        const signal = reqConfig?.signal || null;
        if (signal?.aborted) throw createCancelError('canceled');
        const startedGen = getSessionGeneration();
        const startedEmail = normalizeEmailKey(userRef.current?.email || getActiveEmail());
        let mergedEmails = [];

        // Fetch retained core folders sequentially/bounded (max 2 concurrent) to prevent Dovecot IMAP connection-limit exhaustion
        const runSafeAllMailSource = (fn, label) => () => fn().catch(err => {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) throw err;
            console.warn(`[AllMail] Failed to fetch ${label}:`, err?.message || err);
            return label === 'scheduled' ? null : (label === 'labels' ? [] : { success: false, emails: [], error: err });
        });

        const currentLabels = labelsRef.current;
        const [
            backendAll,
            spamRes,
            starredRes,
            importantRes,
            scheduledRes,
            resolvedLabels
        ] = await runWithConcurrency([
            () => fetchAllPages((p, l, cfg) => mailAPI.getAllMail(p, l, cfg), 200, signal).catch(err => {
                if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) throw err;
                console.warn('[AllMail] /api/mail/all-mail unavailable, falling back to per-folder full pagination:', err?.message || err);
                return { success: false, emails: [], error: err };
            }),
            runSafeAllMailSource(() => fetchAllPages((p, l, cfg) => mailAPI.getSpam(p, l, cfg), 200, signal), 'Spam emails'),
            runSafeAllMailSource(() => fetchAllPages((p, l, cfg) => mailAPI.getStarred(p, l, cfg), 200, signal), 'Starred emails'),
            runSafeAllMailSource(() => fetchAllPages((p, l, cfg) => mailAPI.getImportant(p, l, cfg), 200, signal), 'Important emails'),
            runSafeAllMailSource(() => mailAPI.getScheduled(signal ? { signal } : {}), 'scheduled'),
            runSafeAllMailSource(() => (Array.isArray(currentLabels) && currentLabels.length > 0)
                ? Promise.resolve(currentLabels)
                : mailAPI.getLabels(signal ? { signal } : {}).then(r => (r?.data?.success ? (r.data.data || []) : [])), 'labels')
        ], 2, signal);

        if (signal?.aborted) throw createCancelError('canceled');

        if (isSessionInvalidated() || getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
            return { data: { success: false, data: { emails: [], totalCount: 0, unreadCount: 0 } } };
        }

        if (backendAll.success) {
            mergedEmails.push(...backendAll.emails.map(e => {
                const folderLower = (e.folderName || 'INBOX').toLowerCase();
                const isDraft = folderLower.includes('draft') || e.isDraft === true || e.draft === true;
                const isSent = folderLower.includes('sent');
                const isSnoozed = folderLower.includes('snooz');
                const isSpamItem = folderLower === 'spam' || e.isSpam === true || e.spam === true;
                return {
                    ...e,
                    folderName: isDraft ? 'Drafts' : (e.folderName || 'INBOX'),
                    isDraft,
                    draft: isDraft,
                    isSent,
                    isSnoozed,
                    isSpam: isSpamItem,
                    spam: isSpamItem
                };
            }));
        } else {
            const [inboxRes, sentRes, draftRes, archiveRes, snoozedRes] = await runWithConcurrency([
                () => fetchAllPages((p, l, cfg) => mailAPI.getInbox(p, l, cfg), 200, signal).catch(err => {
                    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) throw err;
                    return { success: false, emails: [], error: err };
                }),
                () => fetchAllPages((p, l, cfg) => mailAPI.getSent(p, l, cfg), 200, signal).catch(err => {
                    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) throw err;
                    return { success: false, emails: [], error: err };
                }),
                () => fetchAllPages((p, l, cfg) => mailAPI.getDrafts(p, l, cfg), 200, signal).catch(err => {
                    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) throw err;
                    return { success: false, emails: [], error: err };
                }),
                () => fetchAllPages((p, l, cfg) => mailAPI.getArchive(p, l, cfg), 200, signal).catch(err => {
                    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) throw err;
                    return { success: false, emails: [], error: err };
                }),
                () => fetchAllPages((p, l, cfg) => mailAPI.getSnoozed(p, l, cfg), 200, signal).catch(err => {
                    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || isImapConnectionLimitError(err)) throw err;
                    return { success: false, emails: [], error: err };
                })
            ], 2, signal);

            if (!inboxRes.success && !sentRes.success && !draftRes.success && !archiveRes.success && !snoozedRes.success && !spamRes.success && !starredRes.success && !importantRes.success) {
                throw backendAll.error || inboxRes.error || new Error('Unable to load All Mail messages.');
            }

            if (inboxRes.success) {
                mergedEmails.push(...inboxRes.emails.map(e => ({
                    ...e,
                    folderName: e.folderName || 'INBOX'
                })));
            }
            if (sentRes.success) {
                mergedEmails.push(...sentRes.emails.map(e => ({
                    ...e,
                    folderName: e.folderName || 'Sent',
                    isSent: true
                })));
            }
            if (draftRes.success) {
                mergedEmails.push(...draftRes.emails.map(d => ({
                    ...d,
                    folderName: d.folderName || 'Drafts',
                    isDraft: true,
                    draft: true
                })));
            }
            if (archiveRes.success) {
                mergedEmails.push(...archiveRes.emails.map(e => ({
                    ...e,
                    folderName: e.folderName || 'Archive'
                })));
            }
            if (snoozedRes.success) {
                const syncedSnoozed = syncSnoozedList(snoozedRes.emails, user?.email, { includeLocalAdditions: true });
                mergedEmails.push(...syncedSnoozed.map(e => ({
                    ...e,
                    folderName: e.folderName || 'Snoozed',
                    isSnoozed: true
                })));
            }
        }

        // Include locally tracked Snoozed & Draft entries when API omitted them
        const localSnoozed = syncSnoozedList([], user?.email, { includeLocalAdditions: true });
        if (localSnoozed.length > 0) {
            mergedEmails.push(...localSnoozed.map(e => ({
                ...e,
                folderName: e.folderName || 'Snoozed',
                isSnoozed: true
            })));
        }
        ['draft', 'drafts'].forEach(f => {
            if (pagesCache.current[f]) {
                Object.values(pagesCache.current[f]).forEach(pageList => {
                    if (Array.isArray(pageList)) {
                        pageList.forEach(d => {
                            if (d) {
                                mergedEmails.push({
                                    ...d,
                                    folderName: d.folderName || 'Drafts',
                                    isDraft: true,
                                    draft: true
                                });
                            }
                        });
                    }
                });
            }
        });

        // Spam emails MUST be included in All Mail (preserve starred status)
        if (spamRes.success && Array.isArray(spamRes.emails)) {
            mergedEmails.push(...spamRes.emails.map(e => {
                const uidStr = String(e.uid ?? e.id ?? '');
                const folderName = e.folderName || 'Spam';
                const isStarredSpam = isEmailStarred(uidStr, folderName, e);
                return {
                    ...e,
                    folderName,
                    isSpam: true,
                    spam: true,
                    starred: isStarredSpam,
                    isStarred: isStarredSpam
                };
            }));
        }

        // Starred emails (server + local starred drafts + starred spam)
        if (starredRes.success && Array.isArray(starredRes.emails)) {
            mergedEmails.push(...starredRes.emails
                .map(e => {
                    const isDraft = e.isDraft === true || e.draft === true || e.folderName?.toLowerCase()?.includes('draft');
                    return {
                        ...e,
                        folderName: isDraft ? 'Drafts' : (e.folderName || 'INBOX'),
                        isDraft,
                        draft: isDraft,
                        starred: true,
                        isStarred: true
                    };
                }));
        }
        const storedStarredMap = getStoredStarredEmailsMap(user?.email);
        storedStarredMap.forEach((email) => {
            if (!email) return;
            const fLower = (email.folderName || '').toLowerCase();
            if (fLower === 'trash' || fLower === 'deleted' || email.isTrash || email.deleted) return;
            const uidStr = String(email.uid ?? email.id ?? '');
            const isDraft = email.isDraft === true || email.draft === true || fLower.includes('draft');
            const normFolder = isDraft ? 'draft' : (normalizeFolderName(email.folderName, email) || 'inbox');
            if (isEmailIdStarred(uidStr, user?.email, normFolder, email)) {
                mergedEmails.push({
                    ...email,
                    folderName: isDraft ? 'Drafts' : (email.folderName || 'INBOX'),
                    isDraft,
                    draft: isDraft,
                    starred: true,
                    isStarred: true
                });
            }
        });

        // Important emails (never auto-promote outgoing or unqualified messages from API alone)
        if (importantRes.success && Array.isArray(importantRes.emails)) {
            mergedEmails.push(...importantRes.emails.map(e => ({
                ...e,
                folderName: e.folderName || 'INBOX',
            })));
        }

        // Scheduled emails
        if (scheduledRes?.data?.success) {
            const schedData = scheduledRes.data.data || {};
            const schedList = Array.isArray(schedData) ? schedData : (schedData.emails || []);
            const validScheduled = schedList.filter(isEmailValidScheduled);
            mergedEmails.push(...validScheduled.map(e => ({
                ...e,
                folderName: e.folderName || 'scheduled',
                date: e.date || e.receivedDate || e.scheduledAt
            })));
        }

        // Custom Labels across all pages (bounded concurrency to avoid IMAP connection bursts)
        if (Array.isArray(resolvedLabels) && resolvedLabels.length > 0) {
            const LABEL_BATCH_SIZE = 2;
            for (let i = 0; i < resolvedLabels.length; i += LABEL_BATCH_SIZE) {
                const slice = resolvedLabels.slice(i, i + LABEL_BATCH_SIZE);
                const labelResults = await Promise.all(
                    slice.map(async (lbl) => {
                        if (!lbl?.id) return [];
                        try {
                            const lblRes = await fetchAllPages(
                                (p, l, cfg) => api.get(`${API_ENDPOINTS.MAIL.LABELS}/${lbl.id}?page=${p}&limit=${l}`, cfg),
                                200,
                                signal
                            );
                            if (!lblRes.success) return [];
                            return lblRes.emails.map(m => {
                                const existingLbls = Array.isArray(m.labels) ? [...m.labels] : [];
                                const hasTarget = existingLbls.some(
                                    x => matchesLabelIdentity(x, lbl) || String(x?.id ?? x) === String(lbl.id)
                                );
                                if (!hasTarget) existingLbls.push(lbl);
                                return {
                                    ...m,
                                    folderName: m.folderName || 'INBOX',
                                    labels: existingLbls
                                };
                            });
                        } catch (err) {
                            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
                            console.warn(`[AllMail] Failed to fetch custom label ${lbl.id}:`, err?.message || err);
                            return [];
                        }
                    })
                );
                mergedEmails.push(...labelResults.flat());
            }
        }

        if (isSessionInvalidated() || getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
            return { data: { success: false, data: { emails: [], totalCount: 0, unreadCount: 0 } } };
        }

        // Apply client draft overrides and exclude already-sent drafts cleanly
        let starOverrides = {};
        try {
            const key = getUserKey('bnx_draft_star_overrides', user?.email);
            const stored = localStorage.getItem(key);
            if (stored) starOverrides = JSON.parse(stored);
        } catch (e) { }

        mergedEmails = mergedEmails.map(item => {
            const uidStr = String(item.uid ?? item.id ?? '');
            if ((item.isDraft || item.draft) && sentDraftUidsRef.current?.has(uidStr)) {
                return null;
            }
            if ((item.isDraft || item.draft) && starOverrides[uidStr] !== undefined) {
                return { ...item, starred: starOverrides[uidStr], isStarred: starOverrides[uidStr] };
            }
            return item;
        }).filter(Boolean);

        // Exclude ONLY Trash / Deleted emails; Spam emails MUST remain included
        mergedEmails = mergedEmails.filter(e => {
            const fLower = (e.folderName || '').toLowerCase();
            const isTrash = fLower === 'trash' || fLower === 'deleted' || e.isTrash === true || e.isDeleted === true || e.deleted === true;
            return !isTrash;
        });

        // Deduplicate All Mail while preserving metadata, flags, labels, and timestamps
        const uniqueEmails = attachStoredSystemLabels(deduplicateAllMailEmails(mergedEmails)).map(email => {
            const uidStr = String(email.uid ?? email.id ?? '');
            const folder = (email.folderName || '').toLowerCase();
            const isStarred = isEmailStarred(uidStr, folder, email);
            const isImportant = isEmailImportant(uidStr, email, folder);
            return {
                ...email,
                starred: isStarred,
                isStarred,
                important: isImportant,
                isImportant
            };
        });

        // Sort descending by date (newest first)
        uniqueEmails.sort((a, b) => {
            const dateA = new Date(a.date || a.sentDate || a.receivedDate || a.scheduledAt || a.createdAt || a.updatedAt || 0);
            const dateB = new Date(b.date || b.sentDate || b.receivedDate || b.scheduledAt || b.createdAt || b.updatedAt || 0);
            return dateB - dateA;
        });

        const unreadCount = uniqueEmails.filter(e => !e.isRead && !e.read && !e.isDraft).length;

        return {
            data: {
                success: true,
                data: {
                    emails: uniqueEmails,
                    totalCount: uniqueEmails.length,
                    unreadCount
                }
            }
        };
    }, [activeUserKey, limit, fetchAllPages, isEmailStarred, isEmailImportant, attachStoredSystemLabels]);

    const getImportantWithRules = useCallback(async (reqConfig = {}) => {
        const signal = reqConfig?.signal || null;
        let activeUser = getEffectiveUserIdentity();
        const startedEmail = normalizeEmailKey(activeUser?.email || activeUser || getActiveEmail());
        const startedGen = getSessionGeneration();

        let apiImportantEmails = [];
        try {
            const impRes = await fetchAllPages((p, l, cfg) => mailAPI.getImportant(p, l, cfg), 200, signal);
            if (impRes?.mailboxEmail) {
                recordResolvedMailboxEmail(impRes.mailboxEmail);
                activeUser = getEffectiveUserIdentity();
            }
            if (impRes?.success && Array.isArray(impRes.emails)) {
                apiImportantEmails = impRes.emails;
            }
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || err?.message === 'canceled') {
                throw err;
            }
            console.warn('[Important] mailAPI.getImportant fetch failed, using local rules:', err?.message || err);
        }

        if (isSessionInvalidated() || getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
            return { data: { success: false, data: { emails: [], totalCount: 0, unreadCount: 0 } } };
        }

        // Also include eligible received emails from Inbox cache or full inbox fetch (for threshold-qualified emails not yet returned by backend)
        let inboxEmails = [];
        const cachedInbox = pagesCache.current?.['inbox'];
        const cachedInboxTotal = Number(pagesCache.current?.['inbox_total'] || 0);
        if (cachedInbox && typeof cachedInbox === 'object') {
            Object.values(cachedInbox).forEach((pageArr) => {
                if (Array.isArray(pageArr)) inboxEmails.push(...pageArr);
            });
        }
        if (inboxEmails.length === 0 || (cachedInboxTotal > 0 && inboxEmails.length < cachedInboxTotal)) {
            try {
                const inboxPaged = await fetchAllPages((p, l, cfg) => mailAPI.getInbox(p, l, cfg), 200, signal);
                if (inboxPaged?.mailboxEmail) {
                    recordResolvedMailboxEmail(inboxPaged.mailboxEmail);
                    activeUser = getEffectiveUserIdentity();
                }
                if (inboxPaged?.success && Array.isArray(inboxPaged.emails)) {
                    inboxEmails = inboxPaged.emails.map((m) => ({ ...m, folderName: m.folderName || 'INBOX' }));
                }
            } catch (err) {
                if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || err?.message === 'canceled') {
                    throw err;
                }
            }
        }

        // Build known Trash/Spam/Sent/Draft/Archive/Snoozed/Scheduled exclusions by Message-ID / weak fingerprint / Inbox delete UID
        // Never match bare UIDs from non-Inbox folders (e.g. Sent UID 1 must not hide INBOX UID 1)
        const pendingInboxDeleteUids = new Set();
        const excludedMids = new Set();
        const excludedFingerprints = new Set();
        const getWeakFingerprint = (m) => {
            if (!m) return '';
            const subj = String(m.subject || '').trim().toLowerCase();
            const from = String(m.senderEmail || m.from || '').trim().toLowerCase();
            const dt = String(m.receivedDate || m.sentDate || m.date || '').trim();
            return (subj || from || dt) ? `${from}|${subj}|${dt}` : '';
        };
        const collectExcluded = (list) => {
            if (!Array.isArray(list)) return;
            list.forEach((m) => {
                const mid = normalizeMessageId(m?.messageId);
                if (mid) {
                    excludedMids.add(mid);
                } else {
                    const fp = getWeakFingerprint(m);
                    if (fp) excludedFingerprints.add(fp);
                }
            });
        };
        ['trash', 'spam', 'draft', 'drafts', 'scheduled'].forEach((fk) => {
            const fc = pagesCache.current?.[fk];
            if (fc && typeof fc === 'object') {
                Object.values(fc).forEach(collectExcluded);
            }
        });
        if (pendingUndoDeleteRef.current?.items) {
            pendingUndoDeleteRef.current.items.forEach((it) => {
                const itFolder = normalizeFolderName(it?.fKey || it?.folder || it?.email?.folderName || '', it?.email);
                if (it?.uid !== undefined && it?.uid !== null && ['inbox', 'important', 'unread', 'allinbox', 'all-inbox'].includes(itFolder)) {
                    pendingInboxDeleteUids.add(String(it.uid).trim());
                }
                const mid = normalizeMessageId(it?.email?.messageId);
                if (mid) excludedMids.add(mid);
            });
        }

        const taggedApiImportant = (apiImportantEmails || []).map((item) => {
            if (!item || typeof item !== 'object') return item;
            return {
                ...item,
                _fromImportantApi: true,
                isImportant: true,
                important: true,
            };
        });

        const storedMap = getStoredImportantEmailsMap(activeUser);
        const candidates = [
            ...taggedApiImportant,
            ...inboxEmails,
            ...Array.from(storedMap.values()),
        ];

        const seenKeys = new Set();
        const filtered = [];
        candidates.forEach((item) => {
            if (!item) return;
            const uidStr = String(item.uid ?? item.id ?? '').trim();
            const mid = normalizeMessageId(item.messageId);
            const weakFp = !mid ? getWeakFingerprint(item) : '';
            const isExcludedFolderState = Boolean(
                item.isTrash === true ||
                item.isDeleted === true ||
                item.deleted === true ||
                item.isSpam === true ||
                item.spam === true ||
                item.isDraft === true ||
                item.draft === true ||
                item.isScheduled === true ||
                item.scheduled === true ||
                item.isOutbox === true ||
                ['trash', 'deleted', 'spam', 'junk', 'draft', 'drafts', 'scheduled', 'outbox'].includes(
                    normalizeFolderName(item.folderName || '', item)
                )
            );
            if (isExcludedFolderState) {
                removeStoredImportantEmail(uidStr, activeUser, item);
                return;
            }
            if (uidStr && pendingInboxDeleteUids.has(uidStr)) {
                removeStoredImportantEmail(uidStr, activeUser, item);
                return;
            }
            if (!item._fromImportantApi) {
                if ((mid && excludedMids.has(mid)) || (weakFp && excludedFingerprints.has(weakFp))) {
                    removeStoredImportantEmail(uidStr, activeUser, item);
                    return;
                }
                if (isExcludedFromImportant(item, activeUser)) {
                    removeStoredImportantEmail(uidStr, activeUser, item);
                    return;
                }
            }
            const normFolder = normalizeFolderName(item.folderName || 'inbox', item);
            if (!isEmailClassifiedImportant(uidStr, normFolder, item, activeUser, importantIdsRef.current)) {
                return;
            }
            const dedupeKey = mid ? `mid:${mid}` : (uidStr ? `${normFolder}:${uidStr}` : '');
            if (dedupeKey && seenKeys.has(dedupeKey)) {
                return;
            }
            if (dedupeKey) seenKeys.add(dedupeKey);

            const effectiveRead = matchesReadOverrideSet(unreadUidsRef.current, uidStr, normFolder, item)
                ? false
                : (matchesReadOverrideSet(readUidsRef.current, uidStr, normFolder, item) ? true : Boolean(item.isRead ?? item.read));

            filtered.push({
                ...item,
                folderName: item.folderName || 'INBOX',
                isRead: effectiveRead,
                read: effectiveRead,
                important: true,
                isImportant: true,
            });
        });

        sortEmailsByDateDesc(filtered);
        const unreadCount = filtered.filter((e) => !e.isRead && !e.read).length;

        return {
            data: {
                success: true,
                data: {
                    emails: filtered,
                    totalCount: filtered.length,
                    unreadCount,
                },
            },
        };
    }, [activeUserKey, getEffectiveUserIdentity, recordResolvedMailboxEmail, fetchAllPages]);

    const getImportantWithRulesRef = useRef(getImportantWithRules);
    getImportantWithRulesRef.current = getImportantWithRules;
    const getStarredWithDraftsRef = useRef(getStarredWithDrafts);
    getStarredWithDraftsRef.current = getStarredWithDrafts;
    const fetchAllInboxEmailsRef = useRef(fetchAllInboxEmails);
    fetchAllInboxEmailsRef.current = fetchAllInboxEmails;
    const fetchAllMailEmailsRef = useRef(fetchAllMailEmails);
    fetchAllMailEmailsRef.current = fetchAllMailEmails;

    const normalizeAndFilterFolderEmails = useCallback((folder, data, targetPage) => {
        const folderKey = (folder || '').toLowerCase();
        if (typeof data?.email === 'string' && data.email.trim()) {
            recordResolvedMailboxEmail(data.email);
        }
        const rawEmails = Array.isArray(data) ? data : (data?.emails || []);
        const isDraftFolder = folderKey === 'draft' || folderKey === 'drafts';
        const liveSpamIdentities = folderKey === 'spam'
            ? collectSpamIdentitySets(rawEmails)
            : collectSpamIdentitySets(pagesCache.current?.['spam']);

        let normalizedEmails = rawEmails.map(m => {
            const uidStr = String(m.uid ?? m.id ?? '');
            const isDraftItem = isDraftFolder || Boolean(m.isDraft || m.draft || m.folderName?.toLowerCase()?.includes('draft'));
            const f = isDraftItem ? 'draft' : (m.folderName || folderKey);
            const isStarred = folderKey === 'starred' ? true : isEmailStarred(uidStr, f, m);
            const isImportant = isEmailImportant(uidStr, m, f);
            const isMarkedRead = matchesReadOverrideSet(readUidsRef.current, uidStr, f, m);
            const isMarkedUnread = matchesReadOverrideSet(unreadUidsRef.current, uidStr, f, m);
            const isRead = !isMarkedUnread && (isMarkedRead || (m.isRead !== undefined ? Boolean(m.isRead) : (m.read !== undefined ? Boolean(m.read) : false)));
            return {
                ...m,
                folderName: isDraftItem ? 'Drafts' : (m.folderName || folderKey),
                isDraft: isDraftItem,
                draft: isDraftItem,
                isRead,
                read: isRead,
                starred: isStarred,
                isStarred: isStarred,
                important: isImportant,
                isImportant
            };
        });

        if (folderKey !== 'trash') {
            normalizedEmails = normalizedEmails.filter(m => {
                const isTrash = m.folderName?.toLowerCase() === 'trash' || m.folderName?.toLowerCase() === 'deleted' || m.isTrash === true || m.isDeleted === true || m.deleted === true;
                return !isTrash;
            });
        }

        if (isDraftFolder) {
            normalizedEmails = normalizedEmails.filter(m => {
                const uidStr = String(m.uid ?? m.id ?? '');
                return !sentDraftUidsRef.current.has(uidStr);
            });
        }

        if (folderKey === 'sent') {
            const seenSentKeys = new Set();
            normalizedEmails = normalizedEmails.filter(m => {
                const msgId = m.messageId ? String(m.messageId).trim() : '';
                const uidStr = String(m.uid ?? m.id ?? '');
                const key = msgId ? `msg:${msgId}` : (uidStr ? `${m.folderName || 'Sent'}:${uidStr}` : '');
                if (!key) return true;
                if (seenSentKeys.has(key)) return false;
                seenSentKeys.add(key);
                return true;
            }).map(m => {
                const uidStr = String(m.uid ?? m.id ?? '');
                const serverLabels = Array.isArray(m.labels) ? m.labels : [];
                const localCached = (sentEmailLabelsRef.current && sentEmailLabelsRef.current[uidStr]) || [];
                const mergedLabels = [...serverLabels];
                localCached.forEach(lbl => {
                    if (!mergedLabels.some(s => matchesLabelIdentity(s, lbl))) {
                        mergedLabels.push(lbl);
                        const labelId = typeof lbl === 'object' ? lbl.id : lbl;
                        if (labelId && (/^\d+$/.test(String(labelId)) || typeof labelId === 'number')) {
                            handleApplyLabel(uidStr, labelId, 'Sent', true).catch(() => { });
                        }
                    }
                });
                if (serverLabels.length > 0 && (!sentEmailLabelsRef.current || sentEmailLabelsRef.current[uidStr] === undefined)) {
                    updateSentEmailLabels(uidStr, serverLabels);
                }
                return {
                    ...m,
                    labels: mergedLabels
                };
            });
        }

        if (folderKey === 'spam') {
            normalizedEmails = filterDuplicateSpamEmails(normalizedEmails);
        }

        const excludedStarredSpamCount = 0;
        if (folderKey === 'starred') {
            normalizedEmails = deduplicateStarredEmails(normalizedEmails);
        }

        if (folderKey === 'all-mail' || folderKey === 'allmail') {
            normalizedEmails = deduplicateAllMailEmails(normalizedEmails);
        }

        if (folderKey.startsWith('label-')) {
            const lblId = folderKey.replace('label-', '');
            const customLabelTarget = (labels || []).find(l => String(l.id) === String(lblId));
            if (customLabelTarget) {
                normalizedEmails = normalizedEmails.map(m => {
                    let emailLabels = Array.isArray(m.labels) ? [...m.labels] : [];
                    const hasTarget = emailLabels.some(l => matchesLabelIdentity(l, customLabelTarget) || String(l?.id ?? l) === String(lblId));
                    if (!hasTarget) {
                        emailLabels.push(customLabelTarget);
                    }
                    return { ...m, labels: emailLabels };
                }).filter(m => (m.labels || []).some(l => matchesLabelIdentity(l, customLabelTarget) || String(l?.id ?? l) === String(lblId)));
            }
        }

        normalizedEmails = attachStoredSystemLabels(normalizedEmails);

        if (folderKey === 'scheduled') {
            normalizedEmails = normalizedEmails.filter(isEmailValidScheduled);
        }

        if (folderKey === 'snoozed') {
            const pruneMissing = targetPage === 1 && !data?.hasMore && rawEmails.length < limit;
            reconcileSnoozedWithServer(normalizedEmails, user?.email, { pruneMissing });
            normalizedEmails = syncSnoozedList(normalizedEmails, user?.email, { includeLocalAdditions: targetPage === 1 });
        } else if (['inbox', 'all-inbox', 'allinbox'].includes(folderKey)) {
            normalizedEmails = syncInboxList(normalizedEmails, user?.email, { includeReturned: targetPage === 1 });
        }

        // Re-apply session read/unread overrides cleanly after snooze/inbox local merge
        normalizedEmails = normalizedEmails.map(m => {
            const uStr = String(m?.uid ?? m?.id ?? '');
            if (!uStr) return m;
            const itemFolder = m.folderName || folderKey;
            if (matchesReadOverrideSet(unreadUidsRef.current, uStr, itemFolder, m)) {
                return { ...m, isRead: false, read: false };
            }
            if (matchesReadOverrideSet(readUidsRef.current, uStr, itemFolder, m)) {
                return { ...m, isRead: true, read: true };
            }
            return m;
        });

        if (folderKey !== 'snoozed') {
            sortEmailsByDateDesc(normalizedEmails);
        }

        // Preserve all valid emails in Inbox/Sent including legacy domains, aliases, and secondary mailboxes
        if (user?.email || activeMailboxEmailRef.current) {
            const knownAddresses = new Set();
            const addAddress = (addr) => {
                if (!addr || typeof addr !== 'string') return;
                const clean = addr.trim().toLowerCase();
                if (!clean) return;
                knownAddresses.add(clean);
                if (clean.includes('@')) {
                    const local = clean.split('@')[0];
                    if (local) {
                        knownAddresses.add(`${local}@bnxmail.com`);
                        knownAddresses.add(`${local}@btctech.shop`);
                    }
                }
            };
            addAddress(user?.email);
            addAddress(user?.recoveryEmail);
            addAddress(activeMailboxEmailRef.current);
            if (user?.username) {
                addAddress(user.username.includes('@') ? user.username : `${user.username}@bnxmail.com`);
            }
            if (Array.isArray(user?.mailboxes)) {
                user.mailboxes.forEach(mb => addAddress(mb?.email));
            }

            const matchesAnyAddress = (emailField, targetSet) => {
                if (!emailField) return false;
                const addrs = extractEmailAddresses(emailField);
                return addrs.some(a => targetSet.has(a));
            };

            if (['inbox', 'all-inbox', 'allinbox', 'unread'].includes(folderKey)) {
                normalizedEmails = normalizedEmails.filter(m => {
                    const normF = normalizeFolderName(m.folderName || 'inbox', m);
                    const isNonInbox = (m.folderName && !['inbox', 'all-inbox', 'allinbox', 'unread'].includes(normF))
                        || normF === 'sent'
                        || normF === 'draft'
                        || normF === 'scheduled'
                        || normF === 'outbox'
                        || normF === 'trash'
                        || normF === 'spam'
                        || normF === 'archive'
                        || normF === 'snoozed'
                        || m.isDraft === true
                        || m.draft === true
                        || m.isSent === true
                        || m.sent === true
                        || String(m.category || '').trim().toUpperCase() === 'SENT';
                    if (isNonInbox) return false;

                    const targetSet = new Set(knownAddresses);
                    if (['all-inbox', 'allinbox'].includes(folderKey) && m.accountEmail) {
                        targetSet.add(m.accountEmail.trim().toLowerCase());
                    }

                    const isSenderMe = matchesAnyAddress(m.senderEmail, targetSet) || matchesAnyAddress(m.from, targetSet);
                    if (!isSenderMe) return true;

                    const hasRecipientHeaders = Boolean(m.recipientEmail || m.to || m.cc || m.bcc);
                    if (!hasRecipientHeaders) return false;

                    const isRecipientMe = matchesAnyAddress(m.recipientEmail, targetSet) ||
                        matchesAnyAddress(m.to, targetSet) ||
                        matchesAnyAddress(m.cc, targetSet) ||
                        matchesAnyAddress(m.bcc, targetSet);
                    return isRecipientMe;
                });
            } else if (folderKey === 'sent') {
                // Keep all non-draft emails from the authenticated user's IMAP Sent folder
                normalizedEmails = normalizedEmails.filter(m => {
                    const isDraft = m.folderName?.toLowerCase() === 'draft' || m.folderName?.toLowerCase() === 'drafts' || m.isDraft === true || m.draft === true;
                    return !isDraft;
                });
            }
        }

        if (folderKey === 'sent' && user?.email) {
            normalizedEmails.forEach(sMail => {
                if (isSelfSentEmail(sMail, user.email)) {
                    saveStoredSelfSentEmail(sMail, user.email);
                }
            });
        }

        normalizedEmails = syncSelfSentEmails(
            folderKey,
            normalizedEmails,
            user?.email,
            isEmailStarred,
            readUidsRef.current,
            unreadUidsRef.current,
            { includeLocalAdditions: targetPage === 1 }
        );

        // Apply optimistic archive / unarchive tracking to prevent stale API or silent refreshes from reverting UI
        pruneExpiredSuppressionEntries(recentlyArchivedRef.current);
        pruneExpiredSuppressionEntries(recentlyUnarchivedRef.current);

        if (folderKey === 'archive') {
            if (recentlyUnarchivedRef.current.size > 0) {
                normalizedEmails = normalizedEmails.filter(m => !shouldSuppressEmailInFolder(m, 'unarchive_target', recentlyUnarchivedRef.current));
            }
            if (targetPage === 1 && recentlyArchivedRef.current.size > 0) {
                // Only prepend pending archived items not yet returned by server Archive; keep source suppression active
                const pendingArchivedItems = [];
                recentlyArchivedRef.current.forEach(entry => {
                    if (!entry?.emailData) return;
                    const entryFp = getEmailFingerprint(entry.emailData);
                    const alreadyOnServer = normalizedEmails.some(m =>
                        matchesEmailIdentity(m, entry.uid, entry.messageId, {
                            matchByMessageId: true,
                            targetFingerprint: entryFp
                        })
                    );
                    if (!alreadyOnServer) {
                        pendingArchivedItems.push(entry.emailData);
                    }
                });
                normalizedEmails = mergeArchivedEntriesIntoArchiveList(normalizedEmails, pendingArchivedItems);
            } else {
                normalizedEmails = mergeArchivedEntriesIntoArchiveList(normalizedEmails, []);
            }
            sortEmailsByDateDesc(normalizedEmails);
        } else if (['all-mail', 'allmail'].includes(folderKey)) {
            if (recentlyArchivedRef.current.size > 0 || recentlyUnarchivedRef.current.size > 0) {
                normalizedEmails = normalizedEmails.map(m => {
                    const mFp = getEmailFingerprint(m);
                    for (const entry of recentlyArchivedRef.current.values()) {
                        if (matchesEmailIdentity(m, entry.uid, entry.messageId, { matchByMessageId: true, targetFingerprint: mFp })) {
                            return buildArchivedEmailCopy(m, entry.uid);
                        }
                    }
                    for (const entry of recentlyUnarchivedRef.current.values()) {
                        if (matchesEmailIdentity(m, entry.uid, entry.messageId, { matchByMessageId: true, targetFingerprint: mFp })) {
                            return buildRestoredEmailCopy(m, entry.targetFolder || 'inbox', m.uid ?? m.id);
                        }
                    }
                    return m;
                });
            }
        } else {
            if (recentlyArchivedRef.current.size > 0) {
                normalizedEmails = normalizedEmails.filter(m => !shouldSuppressEmailInFolder(m, folderKey, recentlyArchivedRef.current));
            }
            const normalizedDestKey = normalizeRestoreOriginFolder(folderKey);
            if (targetPage === 1 && normalizedDestKey && recentlyUnarchivedRef.current.size > 0) {
                const pendingRestoredItems = [];
                recentlyUnarchivedRef.current.forEach(entry => {
                    if (!entry?.emailData) return;
                    if (normalizeRestoreOriginFolder(entry.targetFolder) !== normalizedDestKey) return;
                    if (shouldSuppressEmailInFolder(entry.emailData, folderKey, recentlyArchivedRef.current)) return;
                    const entryFp = getEmailFingerprint(entry.emailData);
                    const alreadyOnServer = normalizedEmails.some(m =>
                        matchesEmailIdentity(m, entry.uid, entry.messageId, {
                            matchByMessageId: true,
                            targetFingerprint: entryFp
                        })
                    );
                    if (!alreadyOnServer) {
                        pendingRestoredItems.push(entry.emailData);
                    }
                });
                if (pendingRestoredItems.length > 0) {
                    normalizedEmails = mergeRestoredEntriesIntoFolderList(normalizedEmails, pendingRestoredItems, normalizedDestKey);
                }
            }
        }

        if (folderKey === 'unread') {
            normalizedEmails = normalizedEmails.filter(m => {
                const uStr = String(m.uid ?? m.id ?? '');
                const f = m.folderName || 'inbox';
                if (matchesReadOverrideSet(unreadUidsRef.current, uStr, f, m)) return true;
                if (matchesReadOverrideSet(readUidsRef.current, uStr, f, m)) return false;
                return !m.isRead && !m.read;
            });
        }

        if (folderKey === 'important') {
            normalizedEmails = normalizedEmails.filter(m => {
                const activeUser = getEffectiveUserIdentity();
                if (isExcludedFromImportant(m, activeUser)) return false;
                return isEmailClassifiedImportant(m.uid ?? m.id, m.folderName || 'INBOX', m, activeUser, importantIdsRef.current);
            });
        }

        if (folderKey === 'trash' || folderKey === 'spam') {
            normalizedEmails.forEach(m => removeStoredImportantEmail(m.uid ?? m.id, user?.email, m));
        }

        let calculatedTotal = normalizedEmails.length;
        if (['all-inbox', 'allinbox', 'all-mail', 'allmail', 'scheduled', 'important'].includes(folderKey)) {
            calculatedTotal = normalizedEmails.length;
        } else if (folderKey === 'starred' && targetPage === 1 && !data?.hasMore && rawEmails.length < limit) {
            calculatedTotal = normalizedEmails.length;
        } else if (folderKey === 'starred' && data?.totalCount !== undefined && data?.totalCount !== null) {
            calculatedTotal = Math.max(normalizedEmails.length, Math.max(0, (Number(data.totalCount) || 0) - excludedStarredSpamCount));
        } else if (folderKey === 'snoozed' && targetPage === 1 && (!data?.hasMore || normalizedEmails.length < limit)) {
            calculatedTotal = normalizedEmails.length;
        } else if (folderKey === 'unread' && targetPage === 1 && !data?.hasMore && rawEmails.length < limit) {
            calculatedTotal = normalizedEmails.length;
        } else if (data?.totalCount !== undefined && data?.totalCount !== null) {
            calculatedTotal = Math.max(normalizedEmails.length, Number(data.totalCount) || 0);
        }

        const cacheTargetPage = isClientPaginatedFolder(folderKey) ? 1 : targetPage;
        if (!pagesCache.current[folderKey]) pagesCache.current[folderKey] = {};
        pagesCache.current[folderKey][cacheTargetPage] = normalizedEmails;
        pagesCache.current[`${folderKey}_total`] = calculatedTotal;

        return { normalizedEmails, calculatedTotal };
    }, [user, labels, isEmailStarred, isEmailImportant, attachStoredSystemLabels, updateSentEmailLabels, getEffectiveUserIdentity, recordResolvedMailboxEmail]);

    const normalizeAndFilterFolderEmailsRef = useRef(normalizeAndFilterFolderEmails);
    normalizeAndFilterFolderEmailsRef.current = normalizeAndFilterFolderEmails;

    const fetchEmailsSilently = useCallback(async (folder, page = null) => {
        const activeUser = userRef.current;
        if (!activeUser || isAuthRoute() || isSessionInvalidated() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
        const startedGen = getSessionGeneration();
        const startedEmail = normalizeEmailKey(activeUser?.email || getActiveEmail());
        if (getImapCooldownRemainingMs(startedEmail) > 0) {
            return;
        }
        const folderKey = folder.toLowerCase();
        const dedupKeyFolder = normalizeFolderKeyForDedup(folderKey);
        const targetPage = (page !== null && page !== undefined)
            ? page
            : (normalizeCanonicalFolderKey(currentFolderRef.current) === normalizeCanonicalFolderKey(folderKey) ? currentPageRef.current : 1);
        const startMutVer = getFolderMutationVersion(folderKey);
        const startedLimit = limit;
        const reqKey = `${startedEmail}_${dedupKeyFolder}_${targetPage}`;
        const activeReqKey = `${startedEmail}_${dedupKeyFolder}_${targetPage}_${startedLimit}`;

        // Avoid duplicate concurrent refreshes when an explicit or silent fetch is already running for this folder/page
        if (silentFetchInFlight.current.has(reqKey) || activeFetchInFlight.current.has(activeReqKey)) {
            return;
        }
        silentFetchInFlight.current.add(reqKey);

        const runSilentTask = async () => {
        if (
            isAuthRoute() ||
            isSessionInvalidated() ||
            getSessionGeneration() !== startedGen ||
            normalizeEmailKey(getActiveEmail()) !== startedEmail ||
            getImapCooldownRemainingMs(startedEmail) > 0
        ) {
            silentFetchInFlight.current.delete(reqKey);
            return;
        }
        const silentController = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (silentController) {
            silentFetchAbortControllersRef.current.set(reqKey, silentController);
        }
        const silentReqConfig = silentController ? { signal: silentController.signal } : {};

        try {
            let res;
            switch (folderKey) {
                case 'inbox': res = await mailAPI.getInbox(targetPage, limit, silentReqConfig); break;
                case 'all-inbox':
                case 'allinbox': res = await fetchAllInboxEmailsRef.current(targetPage, limit, silentReqConfig); break;
                case 'all-mail':
                case 'allmail': res = await fetchAllMailEmailsRef.current(targetPage, limit, silentReqConfig); break;
                case 'sent': res = await mailAPI.getSent(targetPage, limit, silentReqConfig); break;
                case 'draft':
                case 'drafts': res = await mailAPI.getDrafts(targetPage, limit, silentReqConfig); break;
                case 'starred': res = await getStarredWithDraftsRef.current(targetPage, limit, false, silentReqConfig); break;
                case 'important': res = await getImportantWithRulesRef.current(silentReqConfig); break;
                case 'trash': res = await mailAPI.getTrash(targetPage, limit, silentReqConfig); break;
                case 'spam': res = await mailAPI.getSpam(targetPage, limit, silentReqConfig); break;
                case 'snoozed': res = await mailAPI.getSnoozed(targetPage, limit, silentReqConfig); break;
                case 'archive': res = await mailAPI.getArchive(targetPage, limit, silentReqConfig); break;
                case 'scheduled': res = await mailAPI.getScheduled(silentReqConfig); break;
                case 'unread': {
                    let usedInboxFallback = false;
                    try {
                        res = await mailAPI.getUnread(targetPage, limit, silentReqConfig);
                    } catch (err) {
                        if (err?.response?.status === 401 || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
                        usedInboxFallback = true;
                        res = await mailAPI.getInbox(targetPage, limit, silentReqConfig);
                    }
                    if (res?.data?.success && res.data.data) {
                        const rawList = res.data.data.emails || (Array.isArray(res.data.data) ? res.data.data : []);
                        const unreadItems = rawList.filter(m => {
                            const uStr = String(m.uid ?? m.id ?? '');
                            const f = m.folderName || 'inbox';
                            if (matchesReadOverrideSet(unreadUidsRef.current, uStr, f, m)) return true;
                            if (matchesReadOverrideSet(readUidsRef.current, uStr, f, m)) return false;
                            return !m.isRead && !m.read;
                        });
                        const isSingleUnreadPage = targetPage === 1 && !res.data.data.hasMore && rawList.length < limit;
                        const serverTotal = !usedInboxFallback && typeof res.data.data.totalCount === 'number'
                            ? res.data.data.totalCount
                            : unreadItems.length;
                        const serverUnread = !usedInboxFallback && typeof res.data.data.unreadCount === 'number'
                            ? res.data.data.unreadCount
                            : serverTotal;
                        res.data.data = {
                            ...(Array.isArray(res.data.data) ? {} : res.data.data),
                            emails: unreadItems,
                            totalCount: isSingleUnreadPage ? unreadItems.length : Math.max(unreadItems.length, serverTotal),
                            unreadCount: isSingleUnreadPage ? unreadItems.length : Math.max(unreadItems.length, serverUnread)
                        };
                    }
                    break;
                }
                default: {
                    if (folderKey.startsWith('label-')) {
                        const lblId = folderKey.replace('label-', '');
                        res = await api.get(`${API_ENDPOINTS.MAIL.LABELS}/${lblId}?page=${targetPage}&limit=${limit}`, silentReqConfig);
                    } else {
                        res = await mailAPI.getInbox(targetPage, limit, silentReqConfig);
                    }
                    break;
                }
            }

            if (
                getSessionGeneration() !== startedGen ||
                normalizeEmailKey(getActiveEmail()) !== startedEmail ||
                limitRef.current !== startedLimit
            ) {
                return;
            }
            if (getFolderMutationVersion(folderKey) !== startMutVer) {
                return;
            }
            if (res && res.data?.success) {
                folderFetchedAtRef.current.set(activeReqKey, Date.now());
                const data = res.data.data || {};
                const { normalizedEmails, calculatedTotal } = normalizeAndFilterFolderEmailsRef.current(folder, data, targetPage);
                if (folderKey === 'inbox' && targetPage === 1) {
                    processIncomingInboxEmails(normalizedEmails, targetPage);
                }

                // Sync unread counts in real-time across all tabs and folders
                const countKey = folderKey.replace('-', '').replace(' ', '');
                if (countKey === 'snoozed') {
                    setUnreadCounts(prev => ({
                        ...prev,
                        snoozed: calculatedTotal
                    }));
                } else if (countKey === 'inbox' || countKey === 'unread') {
                    const pendingUids = new Set((pendingUndoDeleteRef.current?.items || []).map(it => String(it.uid)));
                    const effectiveEmails = pendingUids.size > 0
                        ? normalizedEmails.filter(e => !pendingUids.has(String(e.uid)) && !pendingUids.has(String(e.id)))
                        : normalizedEmails;
                    const rawListLen = Array.isArray(data) ? data.length : ((data?.emails || []).length);
                    const isSinglePage = targetPage === 1 && !data?.hasMore && rawListLen < limit;
                    const localUnread = effectiveEmails.filter(e => !e.isRead && !e.read).length;
                    const pendingUnreadCount = (pendingUndoDeleteRef.current?.items || []).filter(
                        it => it.wasUnread && it.fKey !== 'spam'
                    ).length;
                    const serverUnreadAdjusted = data.unreadCount !== undefined
                        ? Math.max(0, Number(data.unreadCount) - pendingUnreadCount)
                        : localUnread;
                    const unread = (targetPage === 1 && effectiveEmails.length === 0)
                        ? 0
                        : (isSinglePage ? localUnread : serverUnreadAdjusted);
                    setUnreadCounts(prev => ({
                        ...prev,
                        inbox: unread,
                        unread: unread,
                        important: computeImportantUnreadCount()
                    }));
                } else if (countKey === 'spam') {
                    const unread = normalizedEmails.filter(e => !e.isRead).length;
                    setUnreadCounts(prev => ({
                        ...prev,
                        spam: unread
                    }));
                } else if (countKey === 'allinbox') {
                    const unread = canAccessAllInbox(userRef.current) ? normalizedEmails.filter(e => !e.isRead).length : 0;
                    setUnreadCounts(prev => ({
                        ...prev,
                        allinbox: unread,
                        important: computeImportantUnreadCount()
                    }));
                } else if (countKey === 'allmail') {
                    const unread = normalizedEmails.filter(e => !e.isRead && !e.isDraft).length;
                    setUnreadCounts(prev => ({
                        ...prev,
                        allmail: unread,
                        important: computeImportantUnreadCount()
                    }));
                } else if (countKey === 'important') {
                    const unread = computeImportantUnreadCount(normalizedEmails);
                    setUnreadCounts(prev => ({
                        ...prev,
                        important: unread
                    }));
                }

                // Only update active screen if it matches the current folder & page
                if (
                    normalizeCanonicalFolderKey(currentFolderRef.current) === normalizeCanonicalFolderKey(folderKey) &&
                    (isClientPaginatedFolder(folderKey) || Number(currentPageRef.current || 1) === Number(targetPage || 1))
                ) {
                    setFetchError(null);
                    setTotalEmails(calculatedTotal);
                    const pendingUids = new Set((pendingUndoDeleteRef.current?.items || []).map(it => String(it.uid)));
                    const filteredScreen = pendingUids.size > 0
                        ? normalizedEmails.filter(e => !pendingUids.has(String(e.uid)) && !pendingUids.has(String(e.id)))
                        : normalizedEmails;
                    emailsRef.current = filteredScreen;
                    setEmails(filteredScreen);
                }
            }
        } catch (e) {
            if (e?.code === 'ECONNABORTED' || e?.message?.includes('timeout')) {
                // Timeout on silent refresh, will retry on next cycle
            } else if (e?.message === 'Network Error' || e?.code === 'ERR_NETWORK') {
                // Transient network glitch or connection reset; background sync will retry on next interval
            } else if (isSessionInvalidated() || isTerminalAuthError(e) || e?.response?.status === 401) {
                // Auth error handled by centralized interceptor, suppress noisy repetitive background logs
            } else if (e?.name !== 'CanceledError' && e?.code !== 'ERR_CANCELED') {
                console.warn(`[Silent Refresh] Background sync skipped for ${folder}:`, e?.message || e);
            }
        } finally {
            silentFetchInFlight.current.delete(reqKey);
            if (silentFetchAbortControllersRef.current.get(reqKey) === silentController) {
                silentFetchAbortControllersRef.current.delete(reqKey);
            }
        }
        };

        const queued = silentRefreshQueueRef.current.catch(() => { }).then(runSilentTask);
        silentRefreshQueueRef.current = queued;
        return queued;
    }, [activeUserKey, limit, getFolderMutationVersion]);

    fetchEmailsSilentlyRef.current = fetchEmailsSilently;

    const fetchEmails = useCallback(async (folder = currentFolderRef.current, silent = false, page = null, force = false) => {
        const folderKey = (folder || currentFolderRef.current).toLowerCase();

        if (folderKey.startsWith('label-')) {
            const labelId = folder.replace(/^label-/i, '');
            return await fetchLabelEmails(labelId, silent, page, force);
        }

        const prevPage = currentPageRef.current || 1;
        const isClientFolder = isClientPaginatedFolder(folderKey);
        const isFolderChange = normalizeCanonicalFolderKey(currentFolderRef.current) !== normalizeCanonicalFolderKey(folderKey);
        const targetPage = isFolderChange
            ? (page !== null && page !== undefined ? page : 1)
            : (page !== null && page !== undefined ? page : currentPageRef.current);

        const activeUser = userRef.current;
        if (!activeUser || isAuthRoute() || isSessionInvalidated()) {
            setLoading(false);
            if (force) {
                setIsRefreshing(false);
                isRefreshingRef.current = false;
            }
            return;
        }
        const startedGen = getSessionGeneration();
        const startedEmail = normalizeEmailKey(activeUser?.email || getActiveEmail());
        const startedLimit = limit;
        const dedupKeyFolder = normalizeFolderKeyForDedup(folderKey);
        const cacheLookupPage = isClientFolder ? 1 : targetPage;
        const reqKey = `${startedEmail}_${dedupKeyFolder}_${cacheLookupPage}_${startedLimit}`;
        const silentKey = `${startedEmail}_${dedupKeyFolder}_${cacheLookupPage}`;

        if (force) {
            if (activeFetchInFlight.current.has(reqKey) && forceFetchInFlightRef.current.has(reqKey)) {
                return activeFetchInFlight.current.get(reqKey);
            }
            clearImapCooldown(startedEmail);
            // Preserve existing cached folder pages until the forced refresh actually succeeds
            setIsRefreshing(true);
            isRefreshingRef.current = true;
            setFetchError(null);
            const existingSilentCtrl = silentFetchAbortControllersRef.current.get(silentKey);
            if (existingSilentCtrl) {
                try { existingSilentCtrl.abort(); } catch { }
            }
        } else if (pagesCache.current[folderKey] && pagesCache.current[folderKey][cacheLookupPage]) {
            if (silent) {
                // Silent background polls only need fetchEmailsSilently (no redundant state reset / duplicate fetch)
                return fetchEmailsSilently(folder, cacheLookupPage);
            }

            // Cancel any slow superseded explicit fetch from another folder/page before switching to cache
            if (activeFolderAbortControllerRef.current) {
                try { activeFolderAbortControllerRef.current.abort(); } catch { }
                activeFolderAbortControllerRef.current = null;
            }

            // Instant render: if in-memory cache has data for this folder & page, display it immediately!
            let cachedList = pagesCache.current[folderKey][cacheLookupPage];
            pruneExpiredSuppressionEntries(recentlyArchivedRef.current);
            pruneExpiredSuppressionEntries(recentlyUnarchivedRef.current);
            if (folderKey === 'archive') {
                if (recentlyUnarchivedRef.current.size > 0) {
                    cachedList = cachedList.filter(m => !shouldSuppressEmailInFolder(m, 'unarchive_target', recentlyUnarchivedRef.current));
                }
            } else if (folderKey !== 'all-mail' && folderKey !== 'allmail' && recentlyArchivedRef.current.size > 0) {
                cachedList = cachedList.filter(m => !shouldSuppressEmailInFolder(m, folderKey, recentlyArchivedRef.current));
            }
            const cachedTotal = pagesCache.current[`${folderKey}_total`] ?? cachedList.length;
            const totalPagesForCached = Math.max(1, Math.ceil((isClientFolder ? cachedList.length : cachedTotal) / Math.max(1, Number(startedLimit) || 20)));
            const resolvedCachePage = Math.min(Math.max(1, Number(targetPage) || 1), totalPagesForCached);
            updateCurrentPage(resolvedCachePage);
            emailsRef.current = cachedList;
            setEmails(cachedList);
            setTotalEmails(isClientFolder ? cachedList.length : cachedTotal);
            setFetchError(null);
            setCurrentFolder(folder);
            currentFolderRef.current = folder;
            setLoading(false);
            const lastFetchedAt = folderFetchedAtRef.current.get(reqKey) || 0;
            if (Date.now() - lastFetchedAt >= FOLDER_CACHE_FRESH_MS) {
                fetchEmailsSilently(folder, cacheLookupPage);
            }
            return;
        }

        // Deduplicate concurrent in-flight requests for the exact same account, folder and page
        if (!force && activeFetchInFlight.current.has(reqKey)) {
            if (!silent) {
                if (isFolderChange) {
                    emailsRef.current = [];
                    setEmails([]);
                    setTotalEmails(0);
                }
                setCurrentFolder(folder);
                currentFolderRef.current = folder;
                updateCurrentPage(targetPage);
                setFetchError(null);
                setLoading(emailsRef.current.length === 0);
            }
            return activeFetchInFlight.current.get(reqKey);
        }

        updateCurrentPage(targetPage);

        let requestController = null;
        let explicitFetchId = null;
        if (!silent || force) {
            // Cancel any superseded explicit folder/page request before dispatching the new one
            if (activeFolderAbortControllerRef.current) {
                try { activeFolderAbortControllerRef.current.abort(); } catch { }
            }
            if (isFolderChange) {
                silentFetchAbortControllersRef.current.forEach((ctrl, sKey) => {
                    if (!sKey.includes(`_${folderKey}_`)) {
                        try { ctrl.abort(); } catch { }
                    }
                });
            }
            requestController = typeof AbortController !== 'undefined' ? new AbortController() : null;
            activeFolderAbortControllerRef.current = requestController;
            explicitFetchId = ++activeExplicitFetchIdRef.current;
            setLoading(true);
            setFetchError(null);
        }
        const reqConfig = {
            ...(requestController ? { signal: requestController.signal } : {}),
            ...(force ? { skipDeduplication: true } : {}),
        };

        // Clear emails & reset total count if switching folders to avoid flashing stale content
        if (isFolderChange) {
            emailsRef.current = [];
            setEmails([]);
            setTotalEmails(0);
        }
        setCurrentFolder(folder);
        currentFolderRef.current = folder;

        const startMutVer = getFolderMutationVersion(folderKey);
        const fetchSeq = (folderFetchSeqRef.current.get(folderKey) || 0) + 1;
        folderFetchSeqRef.current.set(folderKey, fetchSeq);

        const runFetch = async () => {
            try {
            let res;
            switch (folder.toLowerCase()) {
                case 'inbox': res = await mailAPI.getInbox(targetPage, limit, reqConfig); break;
                case 'sent': res = await mailAPI.getSent(targetPage, limit, reqConfig); break;
                case 'draft':
                case 'drafts': res = await mailAPI.getDrafts(targetPage, limit, reqConfig); break;
                case 'starred': res = await getStarredWithDraftsRef.current(targetPage, limit, force, reqConfig); break;
                case 'important': res = await getImportantWithRulesRef.current(reqConfig); break;
                case 'trash': res = await mailAPI.getTrash(targetPage, limit, reqConfig); break;
                case 'spam': res = await mailAPI.getSpam(targetPage, limit, reqConfig); break;
                case 'snoozed': res = await mailAPI.getSnoozed(targetPage, limit, reqConfig); break;
                case 'archive': res = await mailAPI.getArchive(targetPage, limit, reqConfig); break;
                case 'scheduled': res = await mailAPI.getScheduled(reqConfig); break;
                case 'unread': {
                    let usedInboxFallback = false;
                    try {
                        res = await mailAPI.getUnread(targetPage, limit, reqConfig);
                    } catch (err) {
                        if (err?.response?.status === 401 || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
                        usedInboxFallback = true;
                        res = await mailAPI.getInbox(targetPage, limit, reqConfig);
                    }
                    if (res?.data?.success && res.data.data) {
                        const rawList = res.data.data.emails || (Array.isArray(res.data.data) ? res.data.data : []);
                        const unreadItems = rawList.filter(m => {
                            const uStr = String(m.uid ?? m.id ?? '');
                            const f = m.folderName || 'inbox';
                            if (matchesReadOverrideSet(unreadUidsRef.current, uStr, f, m)) return true;
                            if (matchesReadOverrideSet(readUidsRef.current, uStr, f, m)) return false;
                            return !m.isRead && !m.read;
                        });
                        const isSingleUnreadPage = targetPage === 1 && !res.data.data.hasMore && rawList.length < limit;
                        const serverTotal = !usedInboxFallback && typeof res.data.data.totalCount === 'number'
                            ? res.data.data.totalCount
                            : unreadItems.length;
                        const serverUnread = !usedInboxFallback && typeof res.data.data.unreadCount === 'number'
                            ? res.data.data.unreadCount
                            : serverTotal;
                        res.data.data = {
                            ...(Array.isArray(res.data.data) ? {} : res.data.data),
                            emails: unreadItems,
                            totalCount: isSingleUnreadPage ? unreadItems.length : Math.max(unreadItems.length, serverTotal),
                            unreadCount: isSingleUnreadPage ? unreadItems.length : Math.max(unreadItems.length, serverUnread)
                        };
                    }
                    break;
                }
                case 'all-inbox':
                case 'allinbox': {
                    res = await fetchAllInboxEmailsRef.current(targetPage, limit, reqConfig);
                    break;
                }
                case 'all-mail':
                case 'allmail': {
                    res = await fetchAllMailEmailsRef.current(targetPage, limit, reqConfig);
                    break;
                }
                default: res = await mailAPI.getInbox(targetPage, limit, reqConfig);
            }

                if (
                    getSessionGeneration() !== startedGen ||
                    normalizeEmailKey(getActiveEmail()) !== startedEmail ||
                    limitRef.current !== startedLimit
                ) {
                    return;
                }
                if (getFolderMutationVersion(folderKey) !== startMutVer) {
                    const latestCached = pagesCache.current[folderKey]?.[cacheLookupPage];
                    if (
                        latestCached &&
                        normalizeCanonicalFolderKey(currentFolderRef.current) === normalizeCanonicalFolderKey(folderKey) &&
                        (isClientFolder || Number(currentPageRef.current || 1) === Number(targetPage || 1)) &&
                        folderFetchSeqRef.current.get(folderKey) === fetchSeq
                    ) {
                        const cachedTotal = pagesCache.current[`${folderKey}_total`] ?? latestCached.length;
                        emailsRef.current = latestCached;
                        setEmails(latestCached);
                        setTotalEmails(isClientFolder ? latestCached.length : cachedTotal);
                    }
                    return;
                }
                if (res.data?.success) {
                    setFetchError(null);
                    folderFetchedAtRef.current.set(reqKey, Date.now());
                    const data = res.data.data || {};
                    const { normalizedEmails, calculatedTotal } = normalizeAndFilterFolderEmailsRef.current(folder, data, targetPage);
                    if (folderKey === 'inbox' && targetPage === 1) {
                        processIncomingInboxEmails(normalizedEmails, targetPage);
                    }

                    // Sync unread counts in real-time across all tabs and folders
                    const countKey = folderKey.replace('-', '').replace(' ', '');
                    if (countKey === 'snoozed') {
                        setUnreadCounts(prev => ({
                            ...prev,
                            snoozed: calculatedTotal
                        }));
                    } else {
                        const pendingUids = new Set((pendingUndoDeleteRef.current?.items || []).map(it => String(it.uid)));
                        const effectiveEmails = pendingUids.size > 0
                            ? normalizedEmails.filter(e => !pendingUids.has(String(e.uid)) && !pendingUids.has(String(e.id)))
                            : normalizedEmails;
                        const rawListLen = Array.isArray(data) ? data.length : ((data?.emails || []).length);
                        const isSinglePage = targetPage === 1 && !data?.hasMore && rawListLen < limit;
                        const localUnread = effectiveEmails.filter(e => !e.isRead && !e.read).length;
                        const pendingUnreadCount = (pendingUndoDeleteRef.current?.items || []).filter(
                            it => it.wasUnread && it.fKey !== 'spam'
                        ).length;
                        const serverUnreadAdjusted = data.unreadCount !== undefined
                            ? Math.max(0, Number(data.unreadCount) - pendingUnreadCount)
                            : localUnread;
                        const unread = folderKey === 'spam'
                            ? effectiveEmails.filter(e => !e.isRead).length
                            : (folderKey === 'scheduled'
                                ? effectiveEmails.length
                                : (folderKey === 'important'
                                    ? computeImportantUnreadCount(effectiveEmails)
                                    : (folderKey === 'inbox' || folderKey === 'unread')
                                        ? ((targetPage === 1 && effectiveEmails.length === 0)
                                            ? 0
                                            : (isSinglePage ? localUnread : serverUnreadAdjusted))
                                        : (data.unreadCount !== undefined ? data.unreadCount : localUnread)));

                        setUnreadCounts(prev => {
                            const next = { ...prev, [countKey]: unread };
                            if (countKey === 'inbox') {
                                next.unread = unread;
                                next.important = computeImportantUnreadCount();
                            } else if (countKey === 'unread') {
                                next.inbox = unread;
                                next.important = computeImportantUnreadCount();
                            } else if (countKey === 'allinbox') {
                                next.allinbox = canAccessAllInbox(userRef.current) ? unread : 0;
                                next.important = computeImportantUnreadCount();
                            } else if (countKey === 'allmail') {
                                next.allmail = unread;
                                next.important = computeImportantUnreadCount();
                            } else if (countKey === 'important') {
                                next.important = unread;
                            }
                            return next;
                        });
                    }

                    // Only update active screen if it matches the current folder, page, and latest fetch sequence
                    if (
                        normalizeCanonicalFolderKey(currentFolderRef.current) === normalizeCanonicalFolderKey(folderKey) &&
                        (isClientFolder || Number(currentPageRef.current || 1) === Number(targetPage || 1)) &&
                        folderFetchSeqRef.current.get(folderKey) === fetchSeq
                    ) {
                        setTotalEmails(calculatedTotal);

                        const totalPages = Math.max(1, Math.ceil(calculatedTotal / Math.max(1, Number(startedLimit) || 20)));
                        if (targetPage > totalPages) {
                            const validPage = totalPages;
                            updateCurrentPage(validPage);
                            if (!isClientFolder && validPage !== targetPage) {
                                return await fetchEmails(folder, silent, validPage, force);
                            }
                        }

                        const pendingUids = new Set((pendingUndoDeleteRef.current?.items || []).map(it => String(it.uid)));
                        const filteredScreen = pendingUids.size > 0
                            ? normalizedEmails.filter(e => !pendingUids.has(String(e.uid)) && !pendingUids.has(String(e.id)))
                            : normalizedEmails;
                        emailsRef.current = filteredScreen;
                        setEmails(filteredScreen);
                    }
                }
            } catch (error) {
                if (
                    isMailCancelError(error) ||
                    requestController?.signal?.aborted ||
                    getSessionGeneration() !== startedGen ||
                    normalizeEmailKey(getActiveEmail()) !== startedEmail ||
                    normalizeCanonicalFolderKey(currentFolderRef.current) !== normalizeCanonicalFolderKey(folderKey) ||
                    limitRef.current !== startedLimit
                ) {
                    return;
                }

                if (!isFolderChange && !silent && !force && targetPage !== prevPage && !pagesCache.current[folderKey]?.[cacheLookupPage]) {
                    updateCurrentPage(prevPage);
                }

                const errMsg = formatMailFetchError(error, 'Failed to load emails');
                if (!silent && emailsRef.current.length === 0) {
                    setFetchError(errMsg);
                }

                if (isMailboxAuthError(error)) {
                    console.warn(`Mailbox auth failed for ${folder}:`, errMsg);
                    if (!silent) {
                        toast.error(errMsg, { id: 'bnx-mailbox-auth-error' });
                    }
                } else if (isSessionInvalidated() || isTerminalAuthError(error) || error?.response?.status === 401) {
                    // Centralized api.js interceptor handles single session-expired notification and redirect;
                    // never spam duplicate per-request "Session expired" toasts.
                    console.warn(`Auth rejection while fetching ${folder}:`, errMsg);
                } else if (!silent) {
                    console.error(`Failed to fetch ${folder}:`, error);
                    toast.error(force ? `Failed to refresh ${folder}: ${errMsg}` : errMsg, { id: `mail-fetch-err-${folderKey}` });
                }
            } finally {
                if (force) {
                    forceFetchInFlightRef.current.delete(reqKey);
                }
                if (!silent || force) {
                    if (activeExplicitFetchIdRef.current === explicitFetchId) {
                        if (force) {
                            setIsRefreshing(false);
                            isRefreshingRef.current = false;
                        }
                        setLoading(false);
                        if (activeFolderAbortControllerRef.current === requestController) {
                            activeFolderAbortControllerRef.current = null;
                        }
                    }
                }
            }
        };

        if (force) {
            forceFetchInFlightRef.current.add(reqKey);
        }
        let fetchPromise = null;
        fetchPromise = runFetch().finally(() => {
            if (force) {
                forceFetchInFlightRef.current.delete(reqKey);
            }
            if (fetchPromise && activeFetchInFlight.current.get(reqKey) === fetchPromise) {
                activeFetchInFlight.current.delete(reqKey);
            }
        });
        activeFetchInFlight.current.set(reqKey, fetchPromise);
        return fetchPromise;
    }, [activeUserKey, limit, getFolderMutationVersion, updateCurrentPage, fetchEmailsSilently, fetchLabelEmails]);

    // Restore real-time folder emails automatically when network recovers
    useEffect(() => {
        const handleOnline = () => {
            if (!userRef.current || isAuthRoute() || isSessionInvalidated()) return;
            if (currentFolderRef.current) {
                fetchEmails(currentFolderRef.current, true, currentPageRef.current, true);
            }
        };
        window.addEventListener('online', handleOnline);
        return () => window.removeEventListener('online', handleOnline);
    }, [fetchEmails]);

    const refreshEmails = useCallback(async (folder) => {
        if (!userRef.current || isAuthRoute() || isSessionInvalidated()) return;
        if (isRefreshingRef.current) return;
        isRefreshingRef.current = true;
        setIsRefreshing(true);
        setLoading(true);

        const targetFolder = folder || currentFolderRef.current || 'inbox';
        const targetPage = currentPageRef.current || 1;

        try {
            if (targetFolder.toLowerCase().startsWith('label-')) {
                const labelId = targetFolder.replace(/^label-/i, '');
                await fetchLabelEmails(labelId, false, targetPage, true);
            } else {
                await fetchEmails(targetFolder, false, targetPage, true);
            }
        } catch (err) {
            if (
                err?.name !== 'CanceledError' &&
                err?.code !== 'ERR_CANCELED' &&
                !isSessionInvalidated() &&
                !isTerminalAuthError(err) &&
                !isMailboxAuthError(err) &&
                err?.response?.status !== 401
            ) {
                console.error(`Failed to refresh ${targetFolder}:`, err);
            }
        } finally {
            setIsRefreshing(false);
            isRefreshingRef.current = false;
            if (!activeFolderAbortControllerRef.current) {
                setLoading(false);
            }
        }
    }, [fetchEmails, fetchLabelEmails]);

    const fetchLabels = useCallback(async () => {
        const activeUser = userRef.current;
        if (!activeUser || isAuthRoute() || isSessionInvalidated()) {
            setLabels([]);
            return;
        }
        const startedGen = getSessionGeneration();
        const startedEmail = normalizeEmailKey(activeUser?.email || getActiveEmail());
        try {
            const res = await mailAPI.getLabels();
            if (getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
                return;
            }
            if (res.data?.success) {
                setLabels(res.data.data || []);
            }
        } catch (error) {
            if (
                error?.name !== 'CanceledError' &&
                error?.code !== 'ERR_CANCELED' &&
                !isSessionInvalidated() &&
                !isTerminalAuthError(error) &&
                error?.response?.status !== 401
            ) {
                console.error('Failed to fetch labels:', error);
            }
        }
    }, [activeUserKey]);

    useEffect(() => {
        if (activeUserKey) {
            setLabels([]);
            fetchLabels();
        } else {
            setLabels([]);
        }
    }, [activeUserKey, fetchLabels]);

    const handlePageChange = useCallback((newPage) => {
        const curFolder = currentFolderRef.current || '';
        if (curFolder.startsWith('label-')) {
            const labelId = curFolder.replace('label-', '');
            fetchLabelEmails(labelId, false, newPage);
            return;
        }
        const curLower = curFolder.toLowerCase();
        if (isClientPaginatedFolder(curLower)) {
            const loadedList = (Array.isArray(emailsRef.current) && emailsRef.current.length > 0)
                ? emailsRef.current
                : (pagesCache.current?.[curLower]?.[1] || []);
            if (loadedList.length > 0) {
                const perPage = Math.max(1, Number(limitRef.current) || 20);
                const totalPages = Math.max(1, Math.ceil(loadedList.length / perPage));
                const safePage = Math.min(Math.max(1, Number(newPage) || 1), totalPages);
                updateCurrentPage(safePage);
                return;
            }
        }
        fetchEmails(curFolder, false, newPage);
    }, [fetchLabelEmails, fetchEmails, updateCurrentPage]);

    // Background auto-polling for the currently active folder every 45 seconds (serialized & skipped during active user fetches)
    useEffect(() => {
        if (!activeUserKey) return;

        let isSyncing = false;
        const syncAllMailStatus = async () => {
            const activeAccountKey = normalizeEmailKey(userRef.current?.email || getActiveEmail());
            if (
                isSyncing ||
                isRefreshingRef.current ||
                activeFetchInFlight.current.size > 0 ||
                silentFetchInFlight.current.size > 0 ||
                activeFolderAbortControllerRef.current != null ||
                isAuthRoute() ||
                isSessionInvalidated() ||
                (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) ||
                getImapCooldownRemainingMs(activeAccountKey) > 0 ||
                (typeof navigator !== 'undefined' && !navigator.onLine)
            ) {
                return;
            }
            // Cross-tab background refresh lease: avoid duplicate periodic polling across open tabs for the same account
            const crossTabLockKey = activeAccountKey ? `bnx_mail_bg_sync_${activeAccountKey}` : null;
            if (crossTabLockKey && typeof localStorage !== 'undefined') {
                try {
                    const lastSyncAt = Number(localStorage.getItem(crossTabLockKey) || 0);
                    if (lastSyncAt > 0 && (Date.now() - lastSyncAt) < 35000) {
                        return;
                    }
                    localStorage.setItem(crossTabLockKey, String(Date.now()));
                } catch { }
            }
            const isChatMode = typeof window !== 'undefined' &&
                (window.location.pathname.startsWith('/colab') ||
                    window.location.pathname.startsWith('/chat') ||
                    window.location.pathname.startsWith('/casbox'));
            if (isChatMode) return;

            isSyncing = true;
            try {
                const cur = currentFolderRef.current.toLowerCase();
                if (cur.startsWith('label-')) {
                    const labelId = cur.replace('label-', '');
                    await fetchLabelEmails(labelId, true, currentPageRef.current);
                } else {
                    await fetchEmails(cur, true, currentPageRef.current);
                }

                if (isSessionInvalidated()) return;

                // If there are starred scheduled emails that have reached delivery time, fetch sent emails to migrate stars
                const currentUserEmail = userRef.current?.email;
                const map = getStoredStarredEmailsMap(currentUserEmail);
                let hasPastDueScheduled = false;
                const now = Date.now();
                for (const [k, item] of map.entries()) {
                    if (k.startsWith('scheduled:') || item?.folderName?.toLowerCase() === 'scheduled') {
                        const sTime = new Date(item.scheduledAt || item.date || item.createdAt || 0).getTime();
                        if (sTime <= now) {
                            hasPastDueScheduled = true;
                            break;
                        }
                    }
                }
                if (hasPastDueScheduled && cur !== 'sent') {
                    await fetchEmailsSilently('sent');
                }

                if (isSessionInvalidated()) return;

                // Check if any snoozed emails have reached wake-up time
                const dueSnoozed = getDueSnoozedEmails(currentUserEmail);
                if (dueSnoozed.length > 0) {
                    const dueIds = new Set(dueSnoozed.map(d => String(d.uid)));
                    const dueMsgIds = new Set(dueSnoozed.map(d => normalizeMessageId(d.messageId)).filter(Boolean));
                    let dueUnreadCount = 0;
                    const returnedItems = [];
                    dueSnoozed.forEach(item => {
                        const marked = markEmailReturned(currentUserEmail, item.uid || item.messageId);
                        const resolvedItem = marked || item;
                        const uStr = String(resolvedItem.uid ?? resolvedItem.originalUid ?? '');
                        const snoozeOrigFolder = resolvedItem.originalFolderName || resolvedItem.emailData?.folderName || 'inbox';
                        const isReadFlag = matchesReadOverrideSet(unreadUidsRef.current, uStr, snoozeOrigFolder, resolvedItem.emailData || resolvedItem)
                            ? false
                            : (matchesReadOverrideSet(readUidsRef.current, uStr, snoozeOrigFolder, resolvedItem.emailData || resolvedItem)
                                ? true
                                : Boolean(resolvedItem.isRead ?? resolvedItem.emailData?.isRead ?? resolvedItem.emailData?.read));
                        if (!isReadFlag) dueUnreadCount += 1;
                        if (resolvedItem.emailData) {
                            returnedItems.push({
                                ...resolvedItem.emailData,
                                uid: resolvedItem.originalUid || resolvedItem.uid,
                                folderName: resolvedItem.originalFolderName || 'INBOX',
                                isRead: isReadFlag,
                                read: isReadFlag,
                                isSnoozed: false,
                                snoozedUntil: null,
                                wakeUpAt: null,
                                snoozeUntil: null
                            });
                        }
                        if (notifPrefsRef.current?.snoozedNotifications) {
                            toast(`Snoozed email "${item.subject || 'Reminder'}" is now back in Inbox`, {
                                icon: '⏰',
                                id: `snooze-wake-${item.uid || item.messageId}`
                            });
                        }
                    });
                    bumpFolderMutationVersion(['snoozed', 'inbox', 'all-inbox', 'allmail', 'unread']);
                    invalidateCache('snoozed');
                    invalidateCache('inbox');
                    invalidateCache('all-inbox');
                    invalidateCache('allinbox');
                    invalidateCache('unread');

                    patchAllMailState(
                        m => dueIds.has(String(m.uid ?? m.id)) || (m.messageId && dueMsgIds.has(normalizeMessageId(m.messageId))),
                        m => ({ ...m, folderName: 'INBOX', isSnoozed: false, snoozedUntil: null, wakeUpAt: null, snoozeUntil: null })
                    );

                    // Synchronize sidebar Snoozed count & Inbox unread count
                    setUnreadCounts(prev => ({
                        ...prev,
                        snoozed: getActiveSnoozedCount(currentUserEmail),
                        ...(dueUnreadCount > 0 ? {
                            inbox: (prev.inbox || 0) + dueUnreadCount,
                            unread: (prev.unread || 0) + dueUnreadCount
                        } : {})
                    }));

                    const activeFolderLower = currentFolderRef.current?.toLowerCase();
                    if (activeFolderLower === 'snoozed') {
                        setEmails(prev => {
                            const next = prev.filter(m => !dueIds.has(String(m.uid ?? m.id)) && !(m.messageId && dueMsgIds.has(normalizeMessageId(m.messageId))));
                            emailsRef.current = next;
                            return next;
                        });
                        setTotalEmails(prev => Math.max(0, prev - dueSnoozed.length));
                    } else if (['inbox', 'all-inbox', 'allinbox', 'unread'].includes(activeFolderLower)) {
                        if (['inbox', 'all-inbox', 'allinbox'].includes(activeFolderLower) && currentPageRef.current === 1 && returnedItems.length > 0) {
                            setEmails(prev => {
                                const merged = syncInboxList([...returnedItems, ...prev], currentUserEmail, { includeReturned: false });
                                emailsRef.current = merged;
                                return merged;
                            });
                        }
                        fetchEmailsSilently(currentFolderRef.current);
                    }
                }
            } catch (err) {
                console.debug('Background mail status sync note:', err?.message);
            } finally {
                isSyncing = false;
            }
        };

        const interval = setInterval(syncAllMailStatus, 45000);

        return () => clearInterval(interval);
    }, [activeUserKey, fetchEmails, fetchEmailsSilently, fetchLabelEmails, invalidateCache, patchAllMailState]);

    useEffect(() => {
        if (!activeUserKey) return;
        const handleScheduledChanged = () => {
            if (isSessionInvalidated()) return;
            invalidateCache('scheduled');
            const curLower = currentFolderRef.current?.toLowerCase() || '';
            if (curLower === 'all-mail' || curLower === 'allmail' || pagesCache.current['all-mail'] || pagesCache.current['allmail']) {
                fetchEmailsSilently('all-mail');
            }
        };
        window.addEventListener('bnx_scheduled_changed', handleScheduledChanged);
        return () => window.removeEventListener('bnx_scheduled_changed', handleScheduledChanged);
    }, [activeUserKey, invalidateCache, fetchEmailsSilently]);

    useEffect(() => {
        if (!activeUserKey) return;
        const checkSnoozeReturns = () => {
            if (isAuthRoute() || isSessionInvalidated()) return;
            const currentUserEmail = userRef.current?.email;
            const dueSnoozed = getDueSnoozedEmails(currentUserEmail);
            if (dueSnoozed.length > 0) {
                const dueIds = new Set(dueSnoozed.map(d => String(d.uid)));
                const dueMsgIds = new Set(dueSnoozed.map(d => normalizeMessageId(d.messageId)).filter(Boolean));
                let dueUnreadCount = 0;
                const returnedItems = [];
                dueSnoozed.forEach(item => {
                    const marked = markEmailReturned(currentUserEmail, item.uid || item.messageId);
                    const resolvedItem = marked || item;
                    const uStr = String(resolvedItem.uid ?? resolvedItem.originalUid ?? '');
                    const snoozeOrigFolder = resolvedItem.originalFolderName || resolvedItem.emailData?.folderName || 'inbox';
                    const isReadFlag = matchesReadOverrideSet(unreadUidsRef.current, uStr, snoozeOrigFolder, resolvedItem.emailData || resolvedItem)
                        ? false
                        : (matchesReadOverrideSet(readUidsRef.current, uStr, snoozeOrigFolder, resolvedItem.emailData || resolvedItem)
                            ? true
                            : Boolean(resolvedItem.isRead ?? resolvedItem.emailData?.isRead ?? resolvedItem.emailData?.read));
                    if (!isReadFlag) dueUnreadCount += 1;
                    if (resolvedItem.emailData) {
                        returnedItems.push({
                            ...resolvedItem.emailData,
                            uid: resolvedItem.originalUid || resolvedItem.uid,
                            folderName: resolvedItem.originalFolderName || 'INBOX',
                            isRead: isReadFlag,
                            read: isReadFlag,
                            isSnoozed: false,
                            snoozedUntil: null,
                            wakeUpAt: null,
                            snoozeUntil: null
                        });
                    }
                    if (notifPrefsRef.current?.snoozedNotifications) {
                        toast(`Snoozed email "${item.subject || 'Reminder'}" is now back in Inbox`, {
                            icon: '⏰',
                            id: `snooze-wake-${item.uid || item.messageId}`
                        });
                    }
                });
                bumpFolderMutationVersion(['snoozed', 'inbox', 'all-inbox', 'allmail', 'unread']);
                invalidateCache('snoozed');
                invalidateCache('inbox');
                invalidateCache('all-inbox');
                invalidateCache('allinbox');
                invalidateCache('unread');

                patchAllMailState(
                    m => dueIds.has(String(m.uid ?? m.id)) || (m.messageId && dueMsgIds.has(normalizeMessageId(m.messageId))),
                    m => ({ ...m, folderName: 'INBOX', isSnoozed: false, snoozedUntil: null, wakeUpAt: null, snoozeUntil: null })
                );

                // Synchronize sidebar Snoozed count
                setUnreadCounts(prev => ({
                    ...prev,
                    snoozed: getActiveSnoozedCount(currentUserEmail),
                    ...(dueUnreadCount > 0 ? {
                        inbox: (prev.inbox || 0) + dueUnreadCount,
                        unread: (prev.unread || 0) + dueUnreadCount
                    } : {})
                }));

                const activeFolderLower = currentFolderRef.current?.toLowerCase();
                if (activeFolderLower === 'snoozed') {
                    setEmails(prev => {
                        const next = prev.filter(m => !dueIds.has(String(m.uid ?? m.id)) && !(m.messageId && dueMsgIds.has(normalizeMessageId(m.messageId))));
                        emailsRef.current = next;
                        return next;
                    });
                    setTotalEmails(prev => Math.max(0, prev - dueSnoozed.length));
                } else if (['inbox', 'all-inbox', 'allinbox', 'unread'].includes(activeFolderLower)) {
                    if (['inbox', 'all-inbox', 'allinbox'].includes(activeFolderLower) && currentPageRef.current === 1 && returnedItems.length > 0) {
                        setEmails(prev => {
                            const merged = syncInboxList([...returnedItems, ...prev], currentUserEmail, { includeReturned: false });
                            emailsRef.current = merged;
                            return merged;
                        });
                    }
                    fetchEmailsSilently(currentFolderRef.current);
                }
            } else {
                // Keep sidebar Snoozed count synchronized with active snoozed list
                const currentCount = getActiveSnoozedCount(currentUserEmail);
                setUnreadCounts(prev => {
                    if (prev.snoozed !== currentCount) {
                        return { ...prev, snoozed: currentCount };
                    }
                    return prev;
                });
            }
        };

        const handleCrossTabSnoozeSync = (e) => {
            if (isAuthRoute() || isSessionInvalidated()) return;
            const currentUserEmail = userRef.current?.email;
            const targetKey = getUserSnoozeKey(currentUserEmail);
            if (e?.type === 'storage' && e.key && e.key !== targetKey) return;

            const updatedCount = getActiveSnoozedCount(currentUserEmail);
            setUnreadCounts(prev => ({ ...prev, snoozed: updatedCount }));
            invalidateCache('snoozed');
            invalidateCache('inbox');
            invalidateCache('all-inbox');
            invalidateCache('allinbox');
            invalidateCache('unread');

            const activeFolderLower = currentFolderRef.current?.toLowerCase();
            if (activeFolderLower === 'snoozed') {
                setEmails(prev => {
                    const next = syncSnoozedList(prev, currentUserEmail, { includeLocalAdditions: currentPageRef.current === 1 });
                    emailsRef.current = next;
                    return next;
                });
                if (e?.type === 'storage') fetchEmailsSilently('snoozed');
            } else if (['inbox', 'all-inbox', 'allinbox', 'unread', 'all-mail', 'allmail'].includes(activeFolderLower)) {
                if (['inbox', 'all-inbox', 'allinbox'].includes(activeFolderLower)) {
                    setEmails(prev => {
                        const next = syncInboxList(prev, currentUserEmail, { includeReturned: currentPageRef.current === 1 });
                        emailsRef.current = next;
                        return next;
                    });
                }
                if (e?.type === 'storage') fetchEmailsSilently(currentFolderRef.current);
            }
        };

        window.addEventListener('storage', handleCrossTabSnoozeSync);
        window.addEventListener('bnx_snoozed_changed', handleCrossTabSnoozeSync);
        const timer = setInterval(checkSnoozeReturns, 5000);
        return () => {
            clearInterval(timer);
            window.removeEventListener('storage', handleCrossTabSnoozeSync);
            window.removeEventListener('bnx_snoozed_changed', handleCrossTabSnoozeSync);
        };
    }, [activeUserKey, fetchEmailsSilently, invalidateCache, bumpFolderMutationVersion, patchAllMailState]);

    const handleToggleStar = useCallback(async (uid, folder, emailObj = null) => {
        if (!uid && uid !== 0) return;
        const strUid = String(uid);
        const isCurrentDraftFolder = currentFolderRef.current?.toLowerCase() === 'draft' || currentFolderRef.current?.toLowerCase() === 'drafts';
        const isTargetDraft = folder === 'draft' || folder === 'drafts' || isCurrentDraftFolder;
        const targetFolder = isTargetDraft ? 'draft' : normalizeFolderName(folder || currentFolderRef.current || 'inbox');

        // 1. Determine target email object matching UID and folder
        let targetEmail = emailObj || emails.find(m =>
            String(m.uid ?? m.id) === strUid &&
            (!targetFolder || (isTargetDraft ? (m.isDraft || m.draft || m.folderName?.toLowerCase()?.includes('draft') || isCurrentDraftFolder) : normalizeFolderName(m.folderName, m) === targetFolder))
        );
        if (!targetEmail) {
            targetEmail = emails.find(m => String(m.uid ?? m.id) === strUid);
        }
        if (!targetEmail && targetFolder === 'scheduled' && typeof window !== 'undefined' && window.__bnx_scheduled_cache) {
            const list = window.__bnx_scheduled_cache.emails || [];
            targetEmail = list.find(m => String(m.uid ?? m.id) === strUid);
        }
        if (!targetEmail && pagesCache.current) {
            const folderCachesToCheck = isTargetDraft ? ['draft', 'drafts'] : (targetFolder ? [targetFolder] : []);
            for (const f of folderCachesToCheck) {
                if (pagesCache.current[f]) {
                    for (const p of Object.values(pagesCache.current[f])) {
                        if (Array.isArray(p)) {
                            const found = p.find(m => String(m.uid ?? m.id) === strUid);
                            if (found) { targetEmail = found; break; }
                        }
                    }
                }
                if (targetEmail) break;
            }
        }
        if (!targetEmail) {
            const storedMap = getStoredStarredEmailsMap(user?.email);
            const starKey = getEmailStarKey(strUid, targetFolder);
            if (storedMap.has(starKey)) {
                targetEmail = storedMap.get(starKey);
            } else if (storedMap.has(`draft:${strUid}`)) {
                targetEmail = storedMap.get(`draft:${strUid}`);
            } else if (storedMap.has(strUid)) {
                targetEmail = storedMap.get(strUid);
            }
        }
        if (!targetEmail && pagesCache.current) {
            for (const f of ['inbox', 'all-inbox', 'starred', 'sent', 'draft', 'drafts', 'archive', 'spam', 'all-mail', 'allmail']) {
                if (pagesCache.current[f]) {
                    for (const p of Object.values(pagesCache.current[f])) {
                        if (Array.isArray(p)) {
                            const found = p.find(m => String(m.uid ?? m.id) === strUid && (!targetFolder || normalizeFolderName(m.folderName, m) === targetFolder));
                            if (found) { targetEmail = found; break; }
                        }
                    }
                }
                if (targetEmail) break;
            }
        }

        // 2. Toggle star status in frontend localStorage
        const emailFolder = isTargetDraft ? 'draft' : normalizeFolderName(targetEmail?.folderName || targetFolder, targetEmail);
        const starKey = getEmailStarKey(strUid, emailFolder, targetEmail);
        const isCurrentlyStarred = isEmailStarred(strUid, emailFolder, targetEmail);
        const nextStarred = !isCurrentlyStarred;

        const currentSet = getStoredStarredIds(user?.email);
        const nextSet = new Set(currentSet);
        if (nextStarred) {
            removeSpamStarredExclusions(strUid, user?.email, emailFolder, targetEmail);
            nextSet.add(starKey);
            if (emailFolder === 'draft') {
                nextSet.add(`draft:${strUid}`);
            }
            const emailToSave = targetEmail ? {
                ...targetEmail,
                folderName: emailFolder === 'draft' ? 'Drafts' : (targetEmail.folderName || emailFolder),
                isDraft: emailFolder === 'draft' ? true : Boolean(targetEmail.isDraft || targetEmail.draft),
                draft: emailFolder === 'draft' ? true : Boolean(targetEmail.isDraft || targetEmail.draft),
                starred: true,
                isStarred: true
            } : {
                uid: strUid,
                id: strUid,
                folderName: emailFolder === 'draft' ? 'Drafts' : emailFolder,
                isDraft: emailFolder === 'draft',
                draft: emailFolder === 'draft',
                starred: true,
                isStarred: true
            };
            saveStoredStarredEmail(emailToSave, user?.email, emailFolder);
        } else {
            nextSet.delete(starKey);
            if (emailFolder === 'draft') {
                nextSet.delete(`draft:${strUid}`);
                nextSet.delete(`drafts:${strUid}`);
            }
            if (emailFolder === 'sent') {
                nextSet.delete(`sent:${strUid}`);
                const map = getStoredStarredEmailsMap(user?.email);
                for (const [k, item] of map.entries()) {
                    if (k.startsWith('scheduled:') && matchesScheduledAndSentEmail(item, targetEmail || { uid: strUid, folderName: 'sent' })) {
                        nextSet.delete(k);
                        const sUid = String(item.uid ?? item.id ?? '');
                        if (sUid) {
                            nextSet.delete(`scheduled:${sUid}`);
                            nextSet.delete(sUid);
                        }
                    }
                }
            }
            if (emailFolder === 'scheduled') {
                nextSet.delete(`scheduled:${strUid}`);
                const map = getStoredStarredEmailsMap(user?.email);
                for (const [k, item] of map.entries()) {
                    if (k.startsWith('sent:') && matchesScheduledAndSentEmail(targetEmail || { uid: strUid, folderName: 'scheduled' }, item)) {
                        nextSet.delete(k);
                        const sUid = String(item.uid ?? item.id ?? '');
                        if (sUid) {
                            nextSet.delete(`sent:${sUid}`);
                            nextSet.delete(sUid);
                        }
                        removeStoredStarredEmail(sUid, user?.email, 'sent', item);
                    }
                }
            }
            nextSet.delete(strUid);
            nextSet.delete(`starred:${strUid}`);
            nextSet.delete(`inbox:${strUid}`);
            nextSet.delete(`sent:${strUid}`);
            nextSet.delete(`draft:${strUid}`);
            nextSet.delete(`drafts:${strUid}`);
            nextSet.delete(`archive:${strUid}`);
            nextSet.delete(`spam:${strUid}`);
            for (const id of Array.from(nextSet)) {
                if (id === strUid || id.endsWith(`:${strUid}`)) {
                    nextSet.delete(id);
                }
            }
            const cleanMsgId = targetEmail?.messageId ? String(targetEmail.messageId).trim().toLowerCase().replace(/^<|>$/g, '') : '';
            if (cleanMsgId) {
                nextSet.delete(`mid:${cleanMsgId}`);
            }
            removeStoredStarredEmail(strUid, user?.email, emailFolder, targetEmail);
        }

        saveStoredStarredIds(nextSet, user?.email);
        setStarredIds(nextSet);
        starredIdsRef.current = nextSet;

        // Also update draft star overrides if it's a draft
        const isDraft = emailFolder === 'draft' || targetEmail?.isDraft === true || targetEmail?.draft === true;
        if (isDraft) {
            try {
                const saveOverride = (key) => {
                    const stored = localStorage.getItem(key);
                    const overrides = stored ? JSON.parse(stored) : {};
                    overrides[strUid] = nextStarred;
                    overrides[`draft:${strUid}`] = nextStarred;
                    localStorage.setItem(key, JSON.stringify(overrides));
                };
                saveOverride('bnx_draft_star_overrides');
                if (user?.email) {
                    saveOverride(getUserKey('bnx_draft_star_overrides', user.email));
                }
            } catch (e) { }
        }

        const isTargetMatch = (m) => {
            const mUid = String(m.uid ?? m.id ?? '');
            if (mUid === strUid) {
                if (currentFolderRef.current?.toLowerCase() === 'starred') return true;
                const isMDraft = isDraft || m.isDraft === true || m.draft === true || m.folderName?.toLowerCase()?.includes('draft') || isCurrentDraftFolder;
                const mFolder = isMDraft ? 'draft' : normalizeFolderName(m.folderName, m);
                if (emailFolder && mFolder && mFolder !== emailFolder) return false;
                return true;
            }
            const cleanTargetMsgId = targetEmail?.messageId ? String(targetEmail.messageId).trim().toLowerCase().replace(/^<|>$/g, '') : '';
            const mMsgId = m.messageId ? String(m.messageId).trim().toLowerCase().replace(/^<|>$/g, '') : '';
            if (cleanTargetMsgId && mMsgId && cleanTargetMsgId === mMsgId) {
                return true;
            }
            return false;
        };

        // 3. Update active screen emails immediately
        setEmails(prev => {
            if (currentFolderRef.current?.toLowerCase() === 'starred') {
                if (!nextStarred) {
                    return prev.filter(m => !isTargetMatch(m));
                }
                const exists = prev.some(m => isTargetMatch(m));
                if (!exists && targetEmail) {
                    return [{
                        ...targetEmail,
                        folderName: isDraft ? 'Drafts' : (targetEmail.folderName || 'starred'),
                        isDraft: isDraft ? true : Boolean(targetEmail.isDraft || targetEmail.draft),
                        draft: isDraft ? true : Boolean(targetEmail.isDraft || targetEmail.draft),
                        starred: true,
                        isStarred: true
                    }, ...prev];
                }
                return prev;
            }
            return prev.map(m => isTargetMatch(m) ? {
                ...m,
                folderName: isDraft ? 'Drafts' : (m.folderName || emailFolder),
                isDraft: isDraft ? true : Boolean(m.isDraft || m.draft),
                draft: isDraft ? true : Boolean(m.isDraft || m.draft),
                starred: nextStarred,
                isStarred: nextStarred
            } : m);
        });

        if (currentFolderRef.current?.toLowerCase() === 'starred') {
            if (!nextStarred) {
                setTotalEmails(prev => Math.max(0, prev - 1));
            } else {
                setTotalEmails(prev => prev + 1);
            }
        }

        // 4. Update memory caches across folders - ONLY update the matching folder!
        if (pagesCache.current) {
            // Update starred cache
            if (!pagesCache.current['starred']) {
                pagesCache.current['starred'] = { 1: [] };
            }
            if (pagesCache.current['starred']) {
                if (nextStarred) {
                    const p1 = pagesCache.current['starred'][1] || [];
                    const exists = p1.some(m => isTargetMatch(m));
                    if (!exists && targetEmail) {
                        pagesCache.current['starred'][1] = [
                            {
                                ...targetEmail,
                                folderName: isDraft ? 'Drafts' : (targetEmail.folderName || 'starred'),
                                isDraft: isDraft ? true : Boolean(targetEmail.isDraft || targetEmail.draft),
                                draft: isDraft ? true : Boolean(targetEmail.isDraft || targetEmail.draft),
                                starred: true,
                                isStarred: true
                            },
                            ...p1
                        ];
                    }
                } else {
                    Object.keys(pagesCache.current['starred']).forEach(p => {
                        if (Array.isArray(pagesCache.current['starred'][p])) {
                            pagesCache.current['starred'][p] = pagesCache.current['starred'][p].filter(m =>
                                !isTargetMatch(m)
                            );
                        }
                    });
                }
            }

            // Update only the specific folder cache matching emailFolder (and All Mail if applicable)
            const targetFolderCaches = emailFolder === 'draft' ? ['draft', 'drafts'] : [emailFolder];
            targetFolderCaches.forEach(f => {
                if (pagesCache.current[f]) {
                    Object.keys(pagesCache.current[f]).forEach(p => {
                        if (Array.isArray(pagesCache.current[f][p])) {
                            pagesCache.current[f][p] = pagesCache.current[f][p].map(m =>
                                isTargetMatch(m) ? {
                                    ...m,
                                    folderName: isDraft ? 'Drafts' : (m.folderName || emailFolder),
                                    isDraft: isDraft ? true : Boolean(m.isDraft || m.draft),
                                    draft: isDraft ? true : Boolean(m.isDraft || m.draft),
                                    starred: nextStarred,
                                    isStarred: nextStarred
                                } : m
                            );
                        }
                    });
                }
            });

            // In All Mail, update only the item matching UID and folder
            ['all-mail', 'allmail'].forEach(f => {
                if (pagesCache.current[f]) {
                    Object.keys(pagesCache.current[f]).forEach(p => {
                        if (Array.isArray(pagesCache.current[f][p])) {
                            pagesCache.current[f][p] = pagesCache.current[f][p].map(m =>
                                isTargetMatch(m) ? { ...m, starred: nextStarred, isStarred: nextStarred } : m
                            );
                        }
                    });
                }
            });
        }

        // 5. Notify UI across components
        window.dispatchEvent(new CustomEvent('bnx-starred-updated', {
            detail: { uid: strUid, folder: emailFolder, starred: nextStarred }
        }));

        if (nextStarred && notifPrefsRef.current?.starredNotifications) {
            const subjectSnippet = targetEmail?.subject ? ` "${targetEmail.subject.slice(0, 25)}${targetEmail.subject.length > 25 ? '...' : ''}"` : '';
            toast.success(`Email${subjectSnippet} added to Starred`, { id: `starred-${strUid}`, icon: '⭐' });
        }

        // 6. Persist star status in backend database via existing API (skip frontend-only scheduled folder)
        if (targetFolder !== 'scheduled' && emailFolder !== 'scheduled') {
            const backendFolder = targetFolder === 'draft'
                ? 'Drafts'
                : (targetEmail?.folderName || (targetFolder === 'spam' ? 'Spam' : targetFolder) || 'INBOX');
            mailAPI.toggleStar(strUid, backendFolder)
                .then(() => {
                    bumpFolderMutationVersion(['starred']);
                    if (currentFolderRef.current?.toLowerCase() !== 'starred') {
                        fetchEmailsSilently('starred');
                    }
                })
                .catch(err => {
                    console.warn('[Star] Failed to sync star status to backend:', err?.message || err);
                });
        }
    }, [emails, user, isEmailStarred]);

    const handleMarkRead = useCallback(async (uid, silent = false, emailObj = null) => {
        if (uid === undefined || uid === null) return;
        const strUid = String(uid);
        const currentFolderLower = currentFolderRef.current?.toLowerCase() || '';

        // Prefer matching email from current active folder / Inbox-backed caches before scanning other folders
        // so Dovecot sequential UIDs (e.g. Sent UID 1 vs INBOX UID 1) never cross-match
        let foundEmail = emailObj || emailsRef.current.find(m => String(m.uid ?? m.id) === strUid);
        if (!foundEmail && pagesCache.current) {
            const preferredOrder = [];
            if (currentFolderLower && pagesCache.current[currentFolderLower]) {
                preferredOrder.push(currentFolderLower);
            }
            ['inbox', 'important', 'unread', 'all-inbox', 'allinbox'].forEach((fk) => {
                if (!preferredOrder.includes(fk)) preferredOrder.push(fk);
            });
            Object.keys(pagesCache.current).forEach((fk) => {
                if (!fk.endsWith('_total') && !preferredOrder.includes(fk)) preferredOrder.push(fk);
            });
            for (const f of preferredOrder) {
                if (!pagesCache.current[f]) continue;
                for (const p of Object.keys(pagesCache.current[f])) {
                    const list = pagesCache.current[f][p];
                    if (Array.isArray(list)) {
                        foundEmail = list.find(m => String(m.uid ?? m.id) === strUid);
                        if (foundEmail) break;
                    }
                }
                if (foundEmail) break;
            }
        }

        const targetFolder = foundEmail?.folderName || currentFolderLower || 'inbox';
        const targetCanon = getCanonicalReadFolder(targetFolder, foundEmail);
        const targetMid = normalizeMessageId(foundEmail?.messageId);

        // If already marked as read for this canonical folder/message in session, avoid duplicate decrements
        if (matchesReadOverrideSet(readUidsRef.current, strUid, targetFolder, foundEmail)) {
            return;
        }

        const wasMarkedUnread = matchesReadOverrideSet(unreadUidsRef.current, strUid, targetFolder, foundEmail);
        const wasUnread = foundEmail ? (wasMarkedUnread || !(foundEmail.isRead || foundEmail.read)) : true;

        // Snapshot prior read/unread override keys for rollback if backend request fails
        const lookupKeys = getReadOverrideLookupKeys(strUid, targetFolder, foundEmail);
        const prevReadKeys = lookupKeys.filter(k => readUidsRef.current.has(k));
        const prevUnreadKeys = lookupKeys.filter(k => unreadUidsRef.current.has(k));

        // Mark in folder- and Message-ID-scoped session sets
        addToReadOverrideSet(readUidsRef.current, strUid, targetFolder, foundEmail);
        removeFromReadOverrideSet(unreadUidsRef.current, strUid, targetFolder, foundEmail);
        saveStoredReadUids(user?.email, readUidsRef.current);
        saveStoredUnreadUids(user?.email, unreadUidsRef.current);
        updateSnoozedEmailReadState(user?.email, strUid, true, foundEmail?.messageId);
        const effectiveUser = getEffectiveUserIdentity();
        updateStoredImportantEmailReadState(strUid, true, effectiveUser, foundEmail);

        const matchesTargetEmail = (m, cacheFolder = '') => {
            if (!m) return false;
            const mMid = normalizeMessageId(m.messageId);
            if (targetMid && mMid) return targetMid === mMid;
            if (String(m.uid ?? m.id) !== strUid) return false;
            return getCanonicalReadFolder(cacheFolder || m.folderName, m) === targetCanon;
        };

        // 1. Immediately update active emails state
        if (currentFolderLower === 'unread') {
            setEmails(prev => {
                const next = prev.filter(m => !matchesTargetEmail(m, currentFolderLower));
                emailsRef.current = next;
                return next;
            });
            setTotalEmails(total => Math.max(0, total - 1));
        } else {
            setEmails(prev => {
                const next = prev.map(m =>
                    matchesTargetEmail(m, currentFolderLower) ? { ...m, isRead: true, read: true } : m
                );
                emailsRef.current = next;
                return next;
            });
        }

        // 2. Immediately update in-memory pagesCache for matching folder/identity only (never cross-pollute Sent UID 1 -> INBOX UID 1)
        if (pagesCache.current) {
            Object.keys(pagesCache.current).forEach(f => {
                if (f.endsWith('_total') || !pagesCache.current[f]) return;
                Object.keys(pagesCache.current[f]).forEach(p => {
                    if (Array.isArray(pagesCache.current[f][p])) {
                        if (f === 'unread') {
                            pagesCache.current[f][p] = pagesCache.current[f][p].filter(m => !matchesTargetEmail(m, f));
                        } else {
                            pagesCache.current[f][p] = pagesCache.current[f][p].map(m =>
                                matchesTargetEmail(m, f) ? { ...m, isRead: true, read: true } : m
                            );
                        }
                    }
                });
            });
            if (wasUnread && targetCanon === 'inbox' && pagesCache.current['unread_total'] !== undefined) {
                pagesCache.current['unread_total'] = Math.max(0, pagesCache.current['unread_total'] - 1);
            }
        }

        // 3. Immediately decrement unread counts ONLY when transitioning from unread -> read
        const isSpamTarget = targetCanon === 'spam';
        const isInboxTarget = targetCanon === 'inbox';
        if (wasUnread) {
            const recomputedImp = isInboxTarget ? computeImportantUnreadCount() : undefined;
            setUnreadCounts(counts => ({
                ...counts,
                inbox: isInboxTarget ? Math.max(0, (counts.inbox || 0) - 1) : counts.inbox,
                unread: isInboxTarget ? Math.max(0, (counts.unread || 0) - 1) : counts.unread,
                allinbox: isInboxTarget ? Math.max(0, (counts.allinbox || 0) - 1) : counts.allinbox,
                allmail: !isSpamTarget ? Math.max(0, (counts.allmail || 0) - 1) : counts.allmail,
                important: isInboxTarget ? recomputedImp : counts.important,
                spam: isSpamTarget ? Math.max(0, (counts.spam || 0) - 1) : counts.spam,
                notification: isInboxTarget ? Math.max(0, (counts.notification || 0) - 1) : counts.notification
            }));
        }

        if (targetCanon === 'inbox') {
            invalidateCache('unread');
        }

        if (!wasUnread) {
            return;
        }

        // 4. Call backend API and roll back optimistic read state on failure
        try {
            await mailAPI.markRead(uid);
        } catch (apiErr) {
            console.warn('Backend markRead API call failed, rolling back optimistic read state:', apiErr);
            lookupKeys.forEach(k => {
                readUidsRef.current.delete(k);
                unreadUidsRef.current.delete(k);
            });
            prevReadKeys.forEach(k => readUidsRef.current.add(k));
            prevUnreadKeys.forEach(k => unreadUidsRef.current.add(k));
            saveStoredReadUids(user?.email, readUidsRef.current);
            saveStoredUnreadUids(user?.email, unreadUidsRef.current);
            updateSnoozedEmailReadState(user?.email, strUid, false, foundEmail?.messageId);
            updateStoredImportantEmailReadState(strUid, false, effectiveUser, foundEmail);

            const unreadRestored = foundEmail ? { ...foundEmail, isRead: false, read: false } : null;
            if (currentFolderRef.current?.toLowerCase() === 'unread') {
                if (unreadRestored) {
                    setEmails(prev => {
                        const exists = prev.some(m => matchesTargetEmail(m, 'unread'));
                        const next = exists
                            ? prev.map(m => matchesTargetEmail(m, 'unread') ? unreadRestored : m)
                            : [unreadRestored, ...prev];
                        emailsRef.current = next;
                        return next;
                    });
                    setTotalEmails(total => total + 1);
                }
            } else {
                setEmails(prev => {
                    const next = prev.map(m =>
                        matchesTargetEmail(m, currentFolderRef.current?.toLowerCase() || '') ? { ...m, isRead: false, read: false } : m
                    );
                    emailsRef.current = next;
                    return next;
                });
            }

            if (pagesCache.current) {
                Object.keys(pagesCache.current).forEach(f => {
                    if (f.endsWith('_total') || !pagesCache.current[f]) return;
                    Object.keys(pagesCache.current[f]).forEach(p => {
                        if (Array.isArray(pagesCache.current[f][p])) {
                            pagesCache.current[f][p] = pagesCache.current[f][p].map(m =>
                                matchesTargetEmail(m, f) ? { ...m, isRead: false, read: false } : m
                            );
                        }
                    });
                });
                if (isInboxTarget && pagesCache.current['unread_total'] !== undefined) {
                    pagesCache.current['unread_total'] = pagesCache.current['unread_total'] + 1;
                }
            }

            const rolledBackImp = isInboxTarget ? computeImportantUnreadCount() : undefined;
            setUnreadCounts(counts => ({
                ...counts,
                inbox: isInboxTarget ? (counts.inbox || 0) + 1 : counts.inbox,
                unread: isInboxTarget ? (counts.unread || 0) + 1 : counts.unread,
                allinbox: isInboxTarget ? (counts.allinbox || 0) + 1 : counts.allinbox,
                allmail: !isSpamTarget ? (counts.allmail || 0) + 1 : counts.allmail,
                important: isInboxTarget ? rolledBackImp : counts.important,
                spam: isSpamTarget ? (counts.spam || 0) + 1 : counts.spam,
                notification: isInboxTarget ? (counts.notification || 0) + 1 : counts.notification
            }));

            if (!silent) {
                toast.error('Failed to mark email as read');
            }
        }
    }, [user?.email, getEffectiveUserIdentity, computeImportantUnreadCount, invalidateCache]);

    const handleMarkUnread = useCallback(async (uid, silent = false, emailObj = null) => {
        if (uid === undefined || uid === null) return;
        const strUid = String(uid);
        const currentFolderLower = currentFolderRef.current?.toLowerCase() || '';

        let foundEmail = emailObj || emailsRef.current.find(m => String(m.uid ?? m.id) === strUid);
        if (!foundEmail && pagesCache.current) {
            const preferredOrder = [];
            if (currentFolderLower && pagesCache.current[currentFolderLower]) {
                preferredOrder.push(currentFolderLower);
            }
            ['inbox', 'important', 'unread', 'all-inbox', 'allinbox'].forEach((fk) => {
                if (!preferredOrder.includes(fk)) preferredOrder.push(fk);
            });
            Object.keys(pagesCache.current).forEach((fk) => {
                if (!fk.endsWith('_total') && !preferredOrder.includes(fk)) preferredOrder.push(fk);
            });
            for (const f of preferredOrder) {
                if (!pagesCache.current[f]) continue;
                for (const p of Object.keys(pagesCache.current[f])) {
                    const list = pagesCache.current[f][p];
                    if (Array.isArray(list)) {
                        foundEmail = list.find(m => String(m.uid ?? m.id) === strUid);
                        if (foundEmail) break;
                    }
                }
                if (foundEmail) break;
            }
        }

        const targetFolder = foundEmail?.folderName || currentFolderLower || 'inbox';
        const targetCanon = getCanonicalReadFolder(targetFolder, foundEmail);
        const targetMid = normalizeMessageId(foundEmail?.messageId);

        const isMarkedUnread = matchesReadOverrideSet(unreadUidsRef.current, strUid, targetFolder, foundEmail);
        const isMarkedRead = matchesReadOverrideSet(readUidsRef.current, strUid, targetFolder, foundEmail);
        const wasRead = !isMarkedUnread && (foundEmail
            ? Boolean(foundEmail.isRead || foundEmail.read || isMarkedRead)
            : isMarkedRead);

        const lookupKeys = getReadOverrideLookupKeys(strUid, targetFolder, foundEmail);
        const prevReadKeys = lookupKeys.filter(k => readUidsRef.current.has(k));
        const prevUnreadKeys = lookupKeys.filter(k => unreadUidsRef.current.has(k));

        removeFromReadOverrideSet(readUidsRef.current, strUid, targetFolder, foundEmail);
        addToReadOverrideSet(unreadUidsRef.current, strUid, targetFolder, foundEmail);
        saveStoredReadUids(user?.email, readUidsRef.current);
        saveStoredUnreadUids(user?.email, unreadUidsRef.current);
        updateSnoozedEmailReadState(user?.email, strUid, false, foundEmail?.messageId);
        const effectiveUser = getEffectiveUserIdentity();
        updateStoredImportantEmailReadState(strUid, false, effectiveUser, foundEmail);

        const matchesTargetEmail = (m, cacheFolder = '') => {
            if (!m) return false;
            const mMid = normalizeMessageId(m.messageId);
            if (targetMid && mMid) return targetMid === mMid;
            if (String(m.uid ?? m.id) !== strUid) return false;
            return getCanonicalReadFolder(cacheFolder || m.folderName, m) === targetCanon;
        };

        if (currentFolderLower === 'unread') {
            if (foundEmail) {
                const unreadItem = { ...foundEmail, isRead: false, read: false };
                setEmails(prev => {
                    const exists = prev.some(m => matchesTargetEmail(m, currentFolderLower));
                    const next = exists
                        ? prev.map(m => matchesTargetEmail(m, currentFolderLower) ? unreadItem : m)
                        : [unreadItem, ...prev];
                    emailsRef.current = next;
                    return next;
                });
                setTotalEmails(total => total + 1);
            }
        } else {
            setEmails(prev => {
                const next = prev.map(m =>
                    matchesTargetEmail(m, currentFolderLower) ? { ...m, isRead: false, read: false } : m
                );
                emailsRef.current = next;
                return next;
            });
        }

        if (pagesCache.current) {
            Object.keys(pagesCache.current).forEach(f => {
                if (f.endsWith('_total') || !pagesCache.current[f]) return;
                Object.keys(pagesCache.current[f]).forEach(p => {
                    if (Array.isArray(pagesCache.current[f][p])) {
                        pagesCache.current[f][p] = pagesCache.current[f][p].map(m =>
                            matchesTargetEmail(m, f) ? { ...m, isRead: false, read: false } : m
                        );
                    }
                });
            });
            if (targetCanon === 'inbox' && pagesCache.current['unread'] && foundEmail) {
                const unreadItem = { ...foundEmail, isRead: false, read: false };
                const p1 = pagesCache.current['unread']['1'] || pagesCache.current['unread'][1];
                if (Array.isArray(p1)) {
                    const exists = p1.some(m => matchesTargetEmail(m, 'unread'));
                    if (!exists) {
                        p1.unshift(unreadItem);
                    }
                }
            }
            if (wasRead && targetCanon === 'inbox' && pagesCache.current['unread_total'] !== undefined) {
                pagesCache.current['unread_total'] = pagesCache.current['unread_total'] + 1;
            }
        }

        const isSpamTarget = targetCanon === 'spam';
        const isInboxTarget = targetCanon === 'inbox';
        if (wasRead) {
            const recomputedImp = isInboxTarget ? computeImportantUnreadCount() : undefined;
            setUnreadCounts(counts => ({
                ...counts,
                inbox: isInboxTarget ? (counts.inbox || 0) + 1 : counts.inbox,
                unread: isInboxTarget ? (counts.unread || 0) + 1 : counts.unread,
                allinbox: isInboxTarget ? (counts.allinbox || 0) + 1 : counts.allinbox,
                allmail: !isSpamTarget ? (counts.allmail || 0) + 1 : counts.allmail,
                important: isInboxTarget ? recomputedImp : counts.important,
                spam: isSpamTarget ? (counts.spam || 0) + 1 : counts.spam,
                notification: isInboxTarget ? (counts.notification || 0) + 1 : counts.notification
            }));
        }

        if (targetCanon === 'inbox') {
            invalidateCache('unread');
        }

        if (!wasRead) {
            return;
        }

        try {
            await mailAPI.markUnread(uid);
        } catch (apiErr) {
            console.warn('Backend markUnread API call failed, rolling back optimistic unread state:', apiErr);
            lookupKeys.forEach(k => {
                readUidsRef.current.delete(k);
                unreadUidsRef.current.delete(k);
            });
            prevReadKeys.forEach(k => readUidsRef.current.add(k));
            prevUnreadKeys.forEach(k => unreadUidsRef.current.add(k));
            saveStoredReadUids(user?.email, readUidsRef.current);
            saveStoredUnreadUids(user?.email, unreadUidsRef.current);
            updateSnoozedEmailReadState(user?.email, strUid, true, foundEmail?.messageId);
            updateStoredImportantEmailReadState(strUid, true, effectiveUser, foundEmail);

            if (currentFolderRef.current?.toLowerCase() === 'unread') {
                setEmails(prev => {
                    const next = prev.filter(m => !matchesTargetEmail(m, 'unread'));
                    emailsRef.current = next;
                    return next;
                });
                setTotalEmails(total => Math.max(0, total - 1));
            } else {
                setEmails(prev => {
                    const next = prev.map(m =>
                        matchesTargetEmail(m, currentFolderRef.current?.toLowerCase() || '') ? { ...m, isRead: true, read: true } : m
                    );
                    emailsRef.current = next;
                    return next;
                });
            }

            if (pagesCache.current) {
                Object.keys(pagesCache.current).forEach(f => {
                    if (f.endsWith('_total') || !pagesCache.current[f]) return;
                    Object.keys(pagesCache.current[f]).forEach(p => {
                        if (Array.isArray(pagesCache.current[f][p])) {
                            if (f === 'unread') {
                                pagesCache.current[f][p] = pagesCache.current[f][p].filter(m => !matchesTargetEmail(m, f));
                            } else {
                                pagesCache.current[f][p] = pagesCache.current[f][p].map(m =>
                                    matchesTargetEmail(m, f) ? { ...m, isRead: true, read: true } : m
                                );
                            }
                        }
                    });
                });
                if (isInboxTarget && pagesCache.current['unread_total'] !== undefined) {
                    pagesCache.current['unread_total'] = Math.max(0, pagesCache.current['unread_total'] - 1);
                }
            }

            const rolledBackImp = isInboxTarget ? computeImportantUnreadCount() : undefined;
            setUnreadCounts(counts => ({
                ...counts,
                inbox: isInboxTarget ? Math.max(0, (counts.inbox || 0) - 1) : counts.inbox,
                unread: isInboxTarget ? Math.max(0, (counts.unread || 0) - 1) : counts.unread,
                allinbox: isInboxTarget ? Math.max(0, (counts.allinbox || 0) - 1) : counts.allinbox,
                allmail: !isSpamTarget ? Math.max(0, (counts.allmail || 0) - 1) : counts.allmail,
                important: isInboxTarget ? rolledBackImp : counts.important,
                spam: isSpamTarget ? Math.max(0, (counts.spam || 0) - 1) : counts.spam,
                notification: isInboxTarget ? Math.max(0, (counts.notification || 0) - 1) : counts.notification
            }));

            if (!silent) {
                toast.error('Failed to mark email as unread');
            }
        }
    }, [user?.email, getEffectiveUserIdentity, computeImportantUnreadCount, invalidateCache]);

    const commitPendingDelete = useCallback(async ({ keepalive = false } = {}) => {
        const pending = pendingUndoDeleteRef.current;
        if (!pending) return;

        if (pending.timerId) clearTimeout(pending.timerId);
        if (undoCountdownTimerRef.current) clearInterval(undoCountdownTimerRef.current);
        pendingUndoDeleteRef.current = null;
        setPendingUndoDelete(null);

        const items = pending.items || [];
        const baseUrl = api?.defaults?.baseURL || '';
        const token = keepalive ? getAccessToken() : null;

        for (const item of items) {
            try {
                const rawF = (item.folder || item.email?.folderName || 'INBOX').toLowerCase();
                const apiFolder = ['unread', 'all-inbox', 'allinbox', 'starred', 'important', 'all-mail', 'allmail'].includes(rawF)
                    ? (item.email?.folderName && !['unread', 'all-inbox', 'allinbox', 'starred', 'important', 'all-mail', 'allmail'].includes(item.email.folderName.toLowerCase()) ? item.email.folderName : 'INBOX')
                    : (item.folder || 'INBOX');
                if (keepalive && typeof fetch === 'function') {
                    fetch(`${baseUrl}${API_ENDPOINTS.MAIL.MOVE_TRASH}/${item.uid}?folder=${encodeURIComponent(apiFolder)}`, {
                        method: 'POST',
                        keepalive: true,
                        headers: token ? { Authorization: `Bearer ${token}` } : {},
                    }).catch(() => {});
                } else {
                    await mailAPI.trash(item.uid, apiFolder);
                }
            } catch (err) {
                console.warn(`Failed to commit move-to-trash for email ${item.uid}:`, err);
            }
            if (['inbox', 'all-inbox', 'allinbox', 'unread'].includes((item.folder || '').toLowerCase())) {
                markSelfSentDeletedFromInbox(item.uid, user?.email);
            }
        }

        if (!keepalive) {
            invalidateCache('trash');
            invalidateCache('unread');
            invalidateCache('inbox');
            invalidateCache('starred');
            if (pending.folder) invalidateCache(pending.folder);
            if (currentFolderRef.current) invalidateCache(currentFolderRef.current);
        }
    }, [invalidateCache, user?.email]);

    const handleUndoDelete = useCallback(() => {
        const pending = pendingUndoDeleteRef.current;
        if (!pending) return;

        if (pending.timerId) clearTimeout(pending.timerId);
        if (undoCountdownTimerRef.current) clearInterval(undoCountdownTimerRef.current);
        pendingUndoDeleteRef.current = null;
        setPendingUndoDelete(null);

        const itemsToRestore = pending.items || [];
        if (!itemsToRestore.length) return;

        itemsToRestore.forEach(item => {
            unmarkSelfSentDeletedFromInbox(item.uid, user?.email);
            if (item.wasStarred && item.email) {
                const sUid = String(item.email.uid ?? item.email.id ?? item.uid);
                const origFolder = normalizeFolderName(item.email.folderName || item.folder || 'inbox', item.email) || 'inbox';
                const starKey = getEmailStarKey(sUid, origFolder, item.email);
                const restoredStarObj = { ...item.email, starred: true, isStarred: true };
                saveStoredStarredEmail(restoredStarObj, user?.email, origFolder);
                if (starKey) {
                    const nextSet = new Set(getStoredStarredIds(user?.email));
                    nextSet.add(starKey);
                    saveStoredStarredIds(nextSet, user?.email);
                    starredIdsRef.current = nextSet;
                    setStarredIds(nextSet);
                }
            }
            if (item.wasImportant && item.email) {
                saveStoredImportantEmail({ ...item.email, isImportant: true, important: true }, getEffectiveUserIdentity());
            }
        });

        // Sort items by original index ascending so restoring them in order preserves exact positions
        const sortedItems = [...itemsToRestore].sort((a, b) => a.index - b.index);
        const curLower = currentFolderRef.current?.toLowerCase() || '';

        const itemsForCurrentView = sortedItems.filter(item => {
            const sUid = String(item.email?.uid ?? item.email?.id ?? item.uid);
            if (curLower === 'starred') {
                return Boolean(item.wasStarred);
            }
            if (curLower === 'unread') {
                return !isEmailRead(sUid, item.email);
            }
            if (!item.fKey || item.fKey === curLower) return true;
            if (curLower === 'inbox' && ['unread', 'all-inbox', 'allinbox'].includes(item.fKey)) return true;
            return false;
        });

        if (itemsForCurrentView.length > 0) {
            setEmails(prev => {
                const next = [...prev];
                itemsForCurrentView.forEach(item => {
                    const sUid = String(item.email.uid ?? item.email.id);
                    const exists = next.some(m => String(m.uid ?? m.id) === sUid);
                    if (!exists) {
                        const insertAt = Math.min(Math.max(0, item.index), next.length);
                        next.splice(insertAt, 0, item.email);
                    }
                });
                emailsRef.current = next;
                return next;
            });
            setTotalEmails(prev => prev + itemsForCurrentView.length);
        }

        // Keep cached folders (e.g. inbox, unread, starred) synchronized with restored emails
        sortedItems.forEach(item => {
            const originKey = (item.email?.folderName || item.fKey || 'inbox').toLowerCase();
            const targetCacheKeys = ['unread', 'all-inbox', 'allinbox'].includes(originKey) ? ['inbox'] : [originKey];
            if (!isEmailRead(String(item.email?.uid ?? item.email?.id ?? item.uid), item.email)) {
                targetCacheKeys.push('unread');
            }
            if (item.wasStarred && !targetCacheKeys.includes('starred')) {
                targetCacheKeys.push('starred');
            }
            targetCacheKeys.forEach(cKey => {
                if (pagesCache.current[cKey]?.[1] && Array.isArray(pagesCache.current[cKey][1])) {
                    const sUid = String(item.email?.uid ?? item.email?.id ?? item.uid);
                    if (!pagesCache.current[cKey][1].some(m => String(m.uid ?? m.id) === sUid)) {
                        pagesCache.current[cKey][1] = [item.email, ...pagesCache.current[cKey][1]];
                        if (typeof pagesCache.current[`${cKey}_total`] === 'number') {
                            pagesCache.current[`${cKey}_total`] += 1;
                        }
                    }
                }
            });
        });

        if (curLower !== 'all-mail' && curLower !== 'allmail') {
            upsertIntoAllMailState(sortedItems.map(it => it.email));
        } else {
            bumpFolderMutationVersion(['all-mail', 'allmail']);
        }

        // Restore unread counts
        let unreadRestored = 0;
        let spamUnreadRestored = 0;
        sortedItems.forEach(item => {
            if (item.wasUnread) {
                if (item.fKey === 'spam') {
                    spamUnreadRestored++;
                } else {
                    unreadRestored++;
                }
            }
        });

        if (unreadRestored > 0) {
            setUnreadCounts(c => ({
                ...c,
                inbox: (c.inbox || 0) + unreadRestored,
                unread: (c.unread || 0) + unreadRestored
            }));
        }
        if (spamUnreadRestored > 0) {
            setUnreadCounts(c => ({
                ...c,
                spam: (c.spam || 0) + spamUnreadRestored
            }));
        }
    }, [upsertIntoAllMailState, bumpFolderMutationVersion, isEmailRead]);

    const handleDismissUndo = useCallback(() => {
        commitPendingDelete();
    }, [commitPendingDelete]);

    const handleMoveToTrash = useCallback(async (target, folder, silent = false) => {
        const now = Date.now();
        const existing = pendingUndoDeleteRef.current;
        const isRapidBatch = existing && (now - existing.createdAt < 150);

        if (existing && !isRapidBatch) {
            commitPendingDelete();
        }

        // Normalize target into array of { uid, folder, email }
        let targetList = [];
        if (Array.isArray(target)) {
            targetList = target.map(t => {
                if (typeof t === 'object' && t !== null) {
                    return { uid: t.uid ?? t.id, folder: t.folder || folder, email: t.email || null };
                }
                return { uid: t, folder, email: null };
            });
        } else if (typeof target === 'object' && target !== null && (target.uid !== undefined || target.id !== undefined)) {
            targetList = [{ uid: target.uid ?? target.id, folder: target.folder || folder, email: target.email || (target.subject || target.from ? target : null) }];
        } else {
            targetList = [{ uid: target, folder, email: null }];
        }

        const targetFolder = folder || currentFolderRef.current || 'inbox';

        // Extract and remove emails optimistically, recording original index
        const itemsToTrash = [];
        const currentList = Array.isArray(emailsRef.current) ? [...emailsRef.current] : [];
        let removedFromCurrentCount = 0;

        targetList.forEach(tItem => {
            const sUid = String(tItem.uid);
            const idx = currentList.findIndex(m => String(m.uid) === sUid || String(m.id) === sUid);
            if (idx !== -1) {
                const removed = currentList[idx];
                removedFromCurrentCount += 1;
                const removedFolder = removed.folderName || tItem.folder || targetFolder;
                itemsToTrash.push({
                    email: removed,
                    uid: tItem.uid,
                    folder: removedFolder,
                    fKey: removedFolder.toLowerCase(),
                    index: idx,
                    wasStarred: Boolean(removed?.starred || removed?.isStarred || isEmailStarred(sUid, removedFolder, removed)),
                    wasImportant: Boolean(removed?.isImportant || removed?.important || isEmailImportant(sUid, removed, removedFolder)),
                    wasUnread: Boolean(
                        removed &&
                        !matchesReadOverrideSet(readUidsRef.current, sUid, removedFolder, removed) &&
                        (matchesReadOverrideSet(unreadUidsRef.current, sUid, removedFolder, removed) || (!removed.isRead && !removed.read))
                    )
                });
                currentList.splice(idx, 1);
            } else {
                let fallbackEmail = tItem.email;
                if (!fallbackEmail && pagesCache.current) {
                    for (const f of Object.keys(pagesCache.current)) {
                        if (!pagesCache.current[f] || f.endsWith('_total')) continue;
                        for (const p of Object.keys(pagesCache.current[f])) {
                            const pList = pagesCache.current[f][p];
                            if (Array.isArray(pList)) {
                                const match = pList.find(m => String(m.uid ?? m.id) === sUid);
                                if (match) {
                                    fallbackEmail = match;
                                    break;
                                }
                            }
                        }
                        if (fallbackEmail) break;
                    }
                }
                const resolvedEmail = fallbackEmail || { uid: tItem.uid, folderName: tItem.folder || targetFolder };
                const resolvedFolder = resolvedEmail.folderName || tItem.folder || targetFolder;
                itemsToTrash.push({
                    email: resolvedEmail,
                    uid: tItem.uid,
                    folder: resolvedFolder,
                    fKey: resolvedFolder.toLowerCase(),
                    index: 0,
                    wasStarred: Boolean(resolvedEmail?.starred || resolvedEmail?.isStarred || isEmailStarred(sUid, resolvedFolder, resolvedEmail)),
                    wasImportant: Boolean(resolvedEmail?.isImportant || resolvedEmail?.important || isEmailImportant(sUid, resolvedEmail, resolvedFolder)),
                    wasUnread: Boolean(
                        fallbackEmail &&
                        !matchesReadOverrideSet(readUidsRef.current, sUid, resolvedFolder, fallbackEmail) &&
                        (matchesReadOverrideSet(unreadUidsRef.current, sUid, resolvedFolder, fallbackEmail) || (!fallbackEmail.isRead && !fallbackEmail.read))
                    )
                });
            }
        });

        if (!itemsToTrash.length) return;

        emailsRef.current = currentList;
        setEmails(currentList);

        const trashUids = new Set(itemsToTrash.map(it => String(it.uid)));
        const trashMsgIds = new Set(itemsToTrash.map(it => normalizeMessageId(it.email?.messageId)).filter(Boolean));
        itemsToTrash.forEach(it => {
            removeStoredImportantEmail(it.uid, user?.email, it.email);
            if (it.wasStarred) {
                const updatedStarredSet = removeStarredEntriesForEmail(it.uid, user?.email, it.folder, it.email);
                starredIdsRef.current = updatedStarredSet;
                setStarredIds(updatedStarredSet);
            }
        });
        invalidateCache('important');
        invalidateCache('starred');
        patchAllMailState(
            m => trashUids.has(String(m.uid ?? m.id)) || (m.messageId && trashMsgIds.has(normalizeMessageId(m.messageId))),
            null
        );

        // Decrement unread counts and total count
        let unreadRemoved = 0;
        let spamUnreadRemoved = 0;
        itemsToTrash.forEach(item => {
            if (item.wasUnread) {
                if (item.fKey === 'spam') spamUnreadRemoved++;
                else unreadRemoved++;
            }
        });

        if (unreadRemoved > 0) {
            setUnreadCounts(c => ({
                ...c,
                inbox: Math.max(0, (c.inbox || 0) - unreadRemoved),
                unread: Math.max(0, (c.unread || 0) - unreadRemoved),
                important: computeImportantUnreadCount()
            }));
        }
        if (spamUnreadRemoved > 0) {
            setUnreadCounts(c => ({
                ...c,
                spam: Math.max(0, (c.spam || 0) - spamUnreadRemoved),
                important: computeImportantUnreadCount()
            }));
        }

        if (removedFromCurrentCount > 0) {
            setTotalEmails(prev => Math.max(0, prev - removedFromCurrentCount));
        }
        // Also prune trashed items from cached folders so switching views doesn't flash deleted items
        if (pagesCache.current) {
            Object.keys(pagesCache.current).forEach(cKey => {
                if (cKey.endsWith('_total') || cKey === 'trash') return;
                const fCache = pagesCache.current[cKey];
                if (!fCache || typeof fCache !== 'object') return;
                let removedInCache = 0;
                Object.keys(fCache).forEach(pKey => {
                    if (!Array.isArray(fCache[pKey])) return;
                    const beforeLen = fCache[pKey].length;
                    fCache[pKey] = fCache[pKey].filter(m => !trashUids.has(String(m.uid ?? m.id)));
                    removedInCache += (beforeLen - fCache[pKey].length);
                });
                if (removedInCache > 0 && typeof pagesCache.current[`${cKey}_total`] === 'number') {
                    pagesCache.current[`${cKey}_total`] = Math.max(0, pagesCache.current[`${cKey}_total`] - removedInCache);
                }
            });
        }
        targetList.forEach(tItem => {
            removeSnoozedEmail(user?.email, tItem.uid);
        });
        setUnreadCounts(c => ({
            ...c,
            snoozed: getActiveSnoozedCount(user?.email),
            important: computeImportantUnreadCount()
        }));

        // If part of rapid batch (< 150ms), append items to existing pending undo
        if (isRapidBatch && pendingUndoDeleteRef.current) {
            pendingUndoDeleteRef.current.items.push(...itemsToTrash);
            return;
        }

        // Create new pending undo operation
        const opId = `undo_delete_${now}_${Math.random().toString(36).substring(2, 7)}`;
        let countdown = 5;

        const timerId = setTimeout(() => {
            commitPendingDelete();
        }, 5000);

        const newPending = {
            opId,
            items: itemsToTrash,
            folder: targetFolder,
            timerId,
            countdown: 5,
            createdAt: now,
            label: "Conversation moved to Trash"
        };

        pendingUndoDeleteRef.current = newPending;
        setPendingUndoDelete({ ...newPending });

        if (undoCountdownTimerRef.current) clearInterval(undoCountdownTimerRef.current);
        undoCountdownTimerRef.current = setInterval(() => {
            countdown -= 1;
            if (countdown <= 0) {
                if (undoCountdownTimerRef.current) clearInterval(undoCountdownTimerRef.current);
            } else {
                setPendingUndoDelete(prev => {
                    if (!prev || prev.opId !== opId) return prev;
                    return { ...prev, countdown };
                });
            }
        }, 1000);
    }, [commitPendingDelete, user?.email, patchAllMailState]);

    useEffect(() => {
        const handleBeforeUnload = () => {
            if (pendingUndoDeleteRef.current) {
                commitPendingDelete({ keepalive: true });
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            if (pendingUndoDeleteRef.current) {
                commitPendingDelete();
            }
        };
    }, [commitPendingDelete]);

    const handleDeletePermanently = async (uid, silent = false) => {
        try {
            removeSnoozedEmail(user?.email, uid);
            removeStoredImportantEmail(uid, user?.email);
            invalidateCache('important');
            setUnreadCounts(c => ({
                ...c,
                snoozed: getActiveSnoozedCount(user?.email)
            }));
            await mailAPI.permanentDelete(uid);
            setEmails(prev => prev.filter(m => String(m.uid) !== String(uid)));
            invalidateCache('trash');
            if (currentFolder) invalidateCache(currentFolder);
            if (!silent) toast.success('Permanently deleted');
        } catch (error) {
            if (!silent) toast.error('Failed to delete permanently');
        }
    };

    const handleSnooze = async (uid, wakeUpAt, folderOrEmail = 'INBOX', emailObjOrSilent = null, silent = false) => {
        let targetFolder = 'INBOX';
        let passedEmailObj = null;
        let isSilent = false;

        if (typeof folderOrEmail === 'object' && folderOrEmail !== null) {
            passedEmailObj = folderOrEmail;
            targetFolder = folderOrEmail.folderName || currentFolderRef.current || 'INBOX';
            if (typeof emailObjOrSilent === 'boolean') {
                isSilent = emailObjOrSilent;
            }
        } else if (typeof folderOrEmail === 'string' && folderOrEmail.trim()) {
            targetFolder = folderOrEmail.trim();
            if (typeof emailObjOrSilent === 'object' && emailObjOrSilent !== null) {
                passedEmailObj = emailObjOrSilent;
                if (typeof silent === 'boolean') isSilent = silent;
            } else if (typeof emailObjOrSilent === 'boolean') {
                isSilent = emailObjOrSilent;
            }
        } else {
            targetFolder = currentFolderRef.current || 'INBOX';
        }

        if (typeof targetFolder !== 'string') {
            targetFolder = 'INBOX';
        }
        const curLower = currentFolderRef.current?.toLowerCase() || '';
        const isInSnoozedFolder = curLower === 'snoozed' || targetFolder.toLowerCase() === 'snoozed' || Boolean(passedEmailObj?.isSnoozed);
        const virtualFolders = ['unread', 'all-inbox', 'allinbox', 'starred', 'important', 'all-mail', 'allmail'];
        const toBackendImapFolder = (f) => {
            const lower = String(f || '').trim().toLowerCase();
            if (!lower || lower === 'inbox') return 'INBOX';
            if (lower === 'sent') return 'Sent';
            if (lower === 'draft' || lower === 'drafts') return 'Drafts';
            if (lower === 'spam' || lower === 'junk') return 'Spam';
            if (lower === 'trash' || lower === 'deleted') return 'Trash';
            if (lower === 'archive' || lower === 'archived') return 'Archive';
            if (lower === 'snoozed') return 'Snoozed';
            return f;
        };
        const resolvedOriginFolder = virtualFolders.includes(targetFolder.toLowerCase())
            ? toBackendImapFolder(
                passedEmailObj?.originalFolderName ||
                (passedEmailObj?.folderName && !virtualFolders.includes(passedEmailObj.folderName.toLowerCase()) ? passedEmailObj.folderName : 'INBOX')
              )
            : toBackendImapFolder(targetFolder);
        const originalFolderName = isInSnoozedFolder
            ? toBackendImapFolder(passedEmailObj?.originalFolderName || 'INBOX')
            : resolvedOriginFolder;
        const apiFolder = isInSnoozedFolder ? 'Snoozed' : resolvedOriginFolder;

        const strUid = String(uid);

        if (!wakeUpAt) {
            if (!isSilent) toast.error('Please select a valid date and time.');
            return false;
        }
        const wakeDate = new Date(wakeUpAt);
        if (isNaN(wakeDate.getTime()) || wakeDate.getTime() <= Date.now()) {
            if (!isSilent) toast.error('Please select a future date and time.');
            return false;
        }

        // Synchronously locate the email object BEFORE queued state update
        let snoozedItem = passedEmailObj || emailsRef.current.find(m => String(m.uid ?? m.id) === strUid);
        if (!snoozedItem) {
            for (const fKey of Object.keys(pagesCache.current)) {
                if (pagesCache.current[fKey]) {
                    for (const pKey of Object.keys(pagesCache.current[fKey])) {
                        const match = pagesCache.current[fKey][pKey]?.find?.(m => String(m.uid ?? m.id) === strUid);
                        if (match) {
                            snoozedItem = match;
                            break;
                        }
                    }
                }
                if (snoozedItem) break;
            }
        }

        const isAllMailActive = curLower === 'all-mail' || curLower === 'allmail';
        const wakeIso = wakeDate.toISOString();

        // Snapshot prior state for clean rollback on failure
        const prevEmails = Array.isArray(emailsRef.current) ? [...emailsRef.current] : [];
        const prevSnoozeMeta = getSnoozeMetadata(snoozedItem || { uid: strUid }, user?.email);
        const prevIsRead = typeof isEmailRead === 'function'
            ? isEmailRead(strUid, snoozedItem)
            : Boolean(snoozedItem?.isRead ?? snoozedItem?.read);
        const prevIsStarred = Boolean(
            snoozedItem?.starred ||
            snoozedItem?.isStarred ||
            (typeof isEmailStarred === 'function' && isEmailStarred(strUid, originalFolderName, snoozedItem))
        );
        const itemWithCurrentRead = snoozedItem
            ? { ...snoozedItem, isRead: prevIsRead, read: prevIsRead, starred: prevIsStarred, isStarred: prevIsStarred }
            : { uid: strUid, isRead: prevIsRead, read: prevIsRead, starred: prevIsStarred, isStarred: prevIsStarred };

        bumpFolderMutationVersion(['snoozed', 'inbox', 'all-inbox', 'allmail', 'unread', targetFolder]);

        // 1. Persist in snoozeStorage
        const snoozeRecord = saveSnoozedEmail(user?.email, {
            email: itemWithCurrentRead,
            wakeUpAt: wakeIso,
            originalFolderName
        });

        // 2. Optimistically update active list: remove from Inbox/other folders, or update schedule in-place inside Snoozed / All Mail
        if (isInSnoozedFolder) {
            setEmails(prev => {
                const next = prev.map(m =>
                    String(m.uid ?? m.id) === strUid
                        ? { ...m, wakeUpAt: wakeIso, snoozedUntil: wakeIso, snoozeUntil: wakeIso, isSnoozed: true }
                        : m
                );
                emailsRef.current = next;
                return next;
            });
        } else if (!isAllMailActive) {
            setEmails(prev => {
                const next = prev.filter(m => String(m.uid ?? m.id) !== strUid);
                emailsRef.current = next;
                return next;
            });
            setTotalEmails(prev => Math.max(0, prev - 1));
        }

        // 3. Purge from in-memory pages cache (except snoozed and All Mail) BEFORE recomputing Important unread counts
        if (!isInSnoozedFolder) {
            Object.keys(pagesCache.current).forEach(fKey => {
                if (fKey !== 'snoozed' && fKey !== 'all-mail' && fKey !== 'allmail' && pagesCache.current[fKey]) {
                    Object.keys(pagesCache.current[fKey]).forEach(pKey => {
                        if (Array.isArray(pagesCache.current[fKey][pKey])) {
                            pagesCache.current[fKey][pKey] = pagesCache.current[fKey][pKey].filter(
                                m => String(m.uid ?? m.id) !== strUid
                            );
                        }
                    });
                }
            });
        }

        // 4. Update unread & snoozed counts
        const updatedSnoozedCount = getActiveSnoozedCount(user?.email);
        if (!isInSnoozedFolder && !prevIsRead) {
            setUnreadCounts(c => ({
                ...c,
                inbox: Math.max(0, (c.inbox || 0) - 1),
                unread: Math.max(0, (c.unread || 0) - 1),
                important: computeImportantUnreadCount(),
                snoozed: updatedSnoozedCount
            }));
        } else {
            setUnreadCounts(c => ({
                ...c,
                snoozed: updatedSnoozedCount
            }));
        }

        const snoozeMsgId = normalizeMessageId(snoozedItem?.messageId);
        patchAllMailState(
            m => String(m.uid ?? m.id) === strUid || (snoozeMsgId && normalizeMessageId(m.messageId) === snoozeMsgId),
            m => ({
                ...m,
                folderName: 'Snoozed',
                isSnoozed: true,
                snoozedUntil: wakeIso,
                wakeUpAt: wakeIso,
                snoozeUntil: wakeIso
            })
        );

        // 5. Optimistically update pagesCache['snoozed']
        if (snoozeRecord) {
            if (!pagesCache.current['snoozed']) pagesCache.current['snoozed'] = {};
            const existingSnoozed = pagesCache.current['snoozed'][1] || [];
            const updatedSnoozed = [
                snoozeRecord.emailData,
                ...existingSnoozed.filter(m => String(m.uid ?? m.id) !== strUid && (!snoozeRecord.messageId || normalizeMessageId(m.messageId) !== normalizeMessageId(snoozeRecord.messageId)))
            ];
            pagesCache.current['snoozed'][1] = updatedSnoozed;
            pagesCache.current['snoozed_total'] = updatedSnoozed.length;
        }

        // 6. Invalidate affected folder caches (preserve All Mail real-time view)
        invalidateCache('inbox');
        invalidateCache('all-inbox');
        invalidateCache('allinbox');
        invalidateCache('unread');
        invalidateCache('starred');
        if (currentFolderRef.current && currentFolderRef.current !== 'snoozed' && !isAllMailActive) {
            invalidateCache(currentFolderRef.current);
        }

        try {
            const snoozeRes = await mailAPI.snooze(uid, wakeIso, apiFolder);
            if (snoozeRes?.data?.success === false) {
                throw new Error(snoozeRes?.data?.message || 'Failed to snooze email');
            }
            fetchEmailsSilently('snoozed');
            if (!isSilent && notifPrefsRef.current?.snoozedNotifications) toast.success('Email snoozed');
            return true;
        } catch (error) {
            console.warn('Backend mailAPI.snooze failed:', error?.message || error);

            // Roll back snoozeStorage cleanly
            if (prevSnoozeMeta && prevSnoozeMeta.status === 'snoozed') {
                saveSnoozedEmail(user?.email, {
                    email: prevSnoozeMeta.emailData || itemWithCurrentRead,
                    wakeUpAt: prevSnoozeMeta.wakeUpAt,
                    originalFolderName: prevSnoozeMeta.originalFolderName || originalFolderName
                });
            } else {
                removeSnoozedEmail(user?.email, strUid);
                if (snoozeMsgId) removeSnoozedEmail(user?.email, snoozeMsgId);
            }

            // Roll back active email list & caches
            emailsRef.current = prevEmails;
            setEmails(prevEmails);
            if (!isInSnoozedFolder && !isAllMailActive) {
                setTotalEmails(prev => prev + 1);
            }
            if (snoozedItem) {
                patchAllMailState(
                    m => String(m.uid ?? m.id) === strUid || (snoozeMsgId && normalizeMessageId(m.messageId) === snoozeMsgId),
                    () => snoozedItem
                );
            }
            invalidateCache('snoozed');
            const restoredSnoozedCount = getActiveSnoozedCount(user?.email);
            if (!isInSnoozedFolder && !prevIsRead) {
                setUnreadCounts(c => ({
                    ...c,
                    inbox: (c.inbox || 0) + 1,
                    unread: (c.unread || 0) + 1,
                    snoozed: restoredSnoozedCount
                }));
            } else {
                setUnreadCounts(c => ({
                    ...c,
                    snoozed: restoredSnoozedCount
                }));
            }

            const errMsg = error?.response?.data?.message || error?.message || 'Failed to snooze email';
            if (!isSilent) {
                if (isMailboxAuthError(error)) {
                    toast.error(errMsg || 'Mailbox authentication failed.', { id: 'bnx-mailbox-auth-error' });
                } else if (!isSessionInvalidated() && !isTerminalAuthError(error) && error?.response?.status !== 401) {
                    toast.error(errMsg);
                }
            }
            return false;
        }
    };

    const handleUnsnooze = async (uid, emailObj = null, silent = false, options = {}) => {
        const resolvedUid = uid ?? emailObj?.uid ?? emailObj?.id;
        if (resolvedUid === undefined || resolvedUid === null || resolvedUid === '') {
            if (!silent) toast.error('Unable to unsnooze: missing email identifier');
            return false;
        }

        const strUid = String(resolvedUid);
        if (unsnoozeInFlightRef.current.has(strUid)) {
            return false;
        }
        unsnoozeInFlightRef.current.add(strUid);

        try {
            const findCachedEmail = (cacheBucket) => {
                if (!cacheBucket || typeof cacheBucket !== 'object') return null;
                for (const pageItems of Object.values(cacheBucket)) {
                    if (!Array.isArray(pageItems)) continue;
                    const found = pageItems.find(m => String(m?.uid ?? m?.id) === strUid);
                    if (found) return found;
                }
                return null;
            };
            const targetEmail =
                emailObj ||
                emailsRef.current.find(m => String(m?.uid ?? m?.id) === strUid) ||
                findCachedEmail(pagesCache.current['snoozed']) ||
                findCachedEmail(pagesCache.current['all-mail']) ||
                findCachedEmail(pagesCache.current['allmail']);

            const pastIso = new Date(Date.now() - 60000).toISOString();
            const toBackendImapFolder = (f) => {
                const lower = String(f || '').trim().toLowerCase();
                if (!lower || lower === 'inbox') return 'INBOX';
                if (lower === 'sent') return 'Sent';
                if (lower === 'draft' || lower === 'drafts') return 'Drafts';
                if (lower === 'spam' || lower === 'junk') return 'Spam';
                if (lower === 'trash' || lower === 'deleted') return 'Trash';
                if (lower === 'archive' || lower === 'archived') return 'Archive';
                if (lower === 'snoozed') return 'Snoozed';
                return f;
            };
            const originalImapFolder = toBackendImapFolder(targetEmail?.originalFolderName || 'INBOX');
            const rawPreferred = targetEmail?.folderName || (currentFolderRef.current?.toLowerCase() === 'snoozed' ? 'Snoozed' : 'INBOX');
            const preferredFolder = toBackendImapFolder(rawPreferred);

            // 1. Execute backend unsnooze request (try canonical Snoozed / current folder, fallback to original IMAP folder)
            let snoozeRes;
            try {
                snoozeRes = await mailAPI.snooze(resolvedUid, pastIso, preferredFolder);
                if (snoozeRes?.data?.success === false) {
                    throw new Error(snoozeRes?.data?.message || 'Unsnooze rejected for primary folder');
                }
            } catch (primaryErr) {
                if (primaryErr?.response?.status === 401 || preferredFolder === originalImapFolder) {
                    throw primaryErr;
                }
                const fallbackUid = targetEmail?.originalUid || resolvedUid;
                snoozeRes = await mailAPI.snooze(fallbackUid, pastIso, originalImapFolder);
                if (snoozeRes?.data?.success === false) {
                    throw new Error(snoozeRes?.data?.message || 'Failed to unsnooze email');
                }
            }

            // 2. Clear local snooze schedule & tracking for this email after backend confirms success
            bumpFolderMutationVersion(['snoozed', 'inbox', 'all-inbox', 'allinbox', 'all-mail', 'allmail', 'unread', 'starred', 'important']);
            const unsnoozeRecord = markEmailUnsnoozed(user?.email, strUid);
            const unsnoozeMsgId = normalizeMessageId((targetEmail || unsnoozeRecord?.emailData)?.messageId);
            if (unsnoozeMsgId) {
                markEmailUnsnoozed(user?.email, unsnoozeMsgId);
            }
            if (targetEmail?.originalUid && String(targetEmail.originalUid) !== strUid) {
                markEmailUnsnoozed(user?.email, targetEmail.originalUid);
            }

            const matchesUnsnoozedEmail = (m) => {
                if (!m) return false;
                const mUid = String(m.uid ?? m.id ?? '');
                if (mUid && mUid === strUid) return true;
                if (unsnoozeMsgId && normalizeMessageId(m.messageId) === unsnoozeMsgId) return true;
                return false;
            };

            // 3. Remove from snoozed cache & active list immediately
            if (pagesCache.current['snoozed']) {
                Object.keys(pagesCache.current['snoozed']).forEach(pKey => {
                    if (Array.isArray(pagesCache.current['snoozed'][pKey])) {
                        pagesCache.current['snoozed'][pKey] = pagesCache.current['snoozed'][pKey].filter(
                            m => !matchesUnsnoozedEmail(m)
                        );
                    }
                });
                if (typeof pagesCache.current['snoozed_total'] === 'number') {
                    pagesCache.current['snoozed_total'] = Math.max(0, pagesCache.current['snoozed_total'] - 1);
                }
            }

            if (currentFolderRef.current?.toLowerCase() === 'snoozed') {
                setEmails(prev => {
                    const next = prev.filter(m => !matchesUnsnoozedEmail(m));
                    emailsRef.current = next;
                    return next;
                });
                setTotalEmails(prev => Math.max(0, prev - 1));
            }

            setUnreadCounts(prev => ({
                ...prev,
                snoozed: Math.max(0, (prev.snoozed || 0) > 0 ? prev.snoozed - 1 : getActiveSnoozedCount(user?.email))
            }));

            // 4. Invalidate affected caches and clear snooze date/time in All Mail, Starred & Important
            invalidateCache('snoozed');
            invalidateCache('inbox');
            invalidateCache('all-inbox');
            invalidateCache('allinbox');
            invalidateCache('unread');
            invalidateCache('starred');
            invalidateCache('important');

            const restoredFolder = unsnoozeRecord?.originalFolderName || targetEmail?.originalFolderName || 'INBOX';
            const clearSnoozeFields = (m) => ({
                ...m,
                folderName: restoredFolder,
                isSnoozed: false,
                snoozedUntil: null,
                wakeUpAt: null,
                snoozeUntil: null
            });

            patchAllMailState(matchesUnsnoozedEmail, clearSnoozeFields);

            // 5. If viewing inbox, immediately add to emails list
            const itemData = targetEmail || unsnoozeRecord?.emailData;
            const originalRead = matchesReadOverrideSet(unreadUidsRef.current, strUid, 'inbox', itemData)
                ? false
                : (matchesReadOverrideSet(readUidsRef.current, strUid, 'inbox', itemData)
                    ? true
                    : (unsnoozeRecord?.isRead !== undefined ? unsnoozeRecord.isRead : Boolean(itemData?.isRead ?? itemData?.read)));

            if (['inbox', 'all-inbox', 'allinbox'].includes(currentFolderRef.current?.toLowerCase()) && itemData) {
                let insertedToInbox = false;
                setEmails(prev => {
                    const exists = prev.some(m => String(m.uid ?? m.id) === strUid || (itemData.messageId && normalizeMessageId(m.messageId) === normalizeMessageId(itemData.messageId)));
                    if (exists) return prev;
                    insertedToInbox = true;
                    const next = [{
                        ...clearSnoozeFields(itemData),
                        isRead: originalRead,
                        read: originalRead
                    }, ...prev];
                    emailsRef.current = next;
                    return next;
                });
                if (insertedToInbox) {
                    setTotalEmails(prev => prev + 1);
                }
            }

            // 6. Restore unread counts if originally unread
            if (!originalRead) {
                setUnreadCounts(c => ({
                    ...c,
                    inbox: (c.inbox || 0) + 1,
                    unread: (c.unread || 0) + 1,
                    important: computeImportantUnreadCount()
                }));
            }

            // 7. Synchronize Snoozed & Inbox with authoritative backend data (unless batched)
            if (!options?.skipRefresh) {
                if (currentFolderRef.current?.toLowerCase() === 'snoozed') {
                    await fetchEmails('snoozed', true, currentPageRef.current, true);
                } else {
                    await fetchEmailsSilently('snoozed');
                }
                fetchEmailsSilently('inbox');

                const snoozedListAfterRefresh = currentFolderRef.current?.toLowerCase() === 'snoozed'
                    ? emailsRef.current
                    : (pagesCache.current['snoozed']?.[currentPageRef.current || 1] || []);
                const stillReturnedByServer = (snoozedListAfterRefresh || []).some(matchesUnsnoozedEmail);
                if (stillReturnedByServer) {
                    console.error(
                        `[Unsnooze] Backend GET /api/mail/snoozed still returned email ${strUid} after POST /api/mail/snooze completed.`
                    );
                    if (!silent) {
                        toast.error('Failed to unsnooze: server still lists this email in Snoozed');
                    }
                    return false;
                }
            }

            if (!silent) toast.success('Email unsnoozed and returned to Inbox');
            return true;
        } catch (err) {
            console.error('Failed to unsnooze email:', err);
            if (!silent) {
                toast.error(err?.response?.data?.message || 'Failed to unsnooze email');
            }
            return false;
        } finally {
            unsnoozeInFlightRef.current.delete(strUid);
        }
    };

    const handleCreateLabel = async (name, colorHex, parentId = null) => {
        try {
            const res = await mailAPI.createLabel({ name, colorHex, parentId });
            if (res.data?.success) {
                toast.success('Label created');
                fetchLabels();
                return res.data.data;
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to create label');
        }
    };

    const handleUpdateLabel = async (id, name, colorHex, parentId = null) => {
        try {
            const res = await mailAPI.updateLabel(id, { name, colorHex, parentId });
            if (res.data.success) {
                toast.success('Label updated');
                fetchLabels();
                return true;
            }
        } catch (error) {
            console.error('Update label error:', error);
        }
        return false;
    };

    const handleDeleteLabel = async (labelId) => {
        try {
            const res = await mailAPI.deleteLabel(labelId);
            if (res.data?.success) {
                const deletedStrId = String(labelId);
                setLabels(prev => (prev || []).filter(l => String(l.id) !== deletedStrId && String(l.parentId ?? '') !== deletedStrId));
                removeCustomLabelVisibility(labelId);
                toast.success('Label deleted');
                fetchLabels();
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to delete label');
        }
    };

    const handleApplyLabel = async (uid, labelId, folder = currentFolderRef.current || 'INBOX', silent = false) => {
        const targetFolder = folder || currentFolderRef.current || 'INBOX';
        const strUid = String(uid);
        const strLabelId = String(labelId);
        const opKey = `apply_${strUid}_${strLabelId}`;

        // Return existing in-flight operation if already running to prevent duplicate API requests
        if (inFlightLabelOpsRef.current.has(opKey)) {
            return inFlightLabelOpsRef.current.get(opKey);
        }

        const customTarget = labels.find(l => String(l.id) === strLabelId);
        const sysDef = !customTarget ? findSystemLabelDefinition(strLabelId) : null;
        const targetLabel = customTarget || (sysDef ? {
            id: sysDef.id,
            name: sysDef.name,
            prefKey: sysDef.prefKey,
            colorHex: sysDef.colorHex,
            type: 'SYSTEM',
            isSystem: true
        } : null);
        if (!targetLabel) {
            if (!silent) toast.error('Label not found');
            return false;
        }
        const labelToAdd = targetLabel;

        // Optimistically apply label in active emails list
        setEmails(prev => {
            const index = prev.findIndex(m => String(m.uid ?? m.id) === strUid);
            if (index === -1) {
                // If viewing this label's folder, add email to the list immediately
                if (currentFolderRef.current === `label-${strLabelId}` && emailInList) {
                    return [{ ...emailInList, labels: [...(emailInList.labels || []), labelToAdd] }, ...prev];
                }
                return prev;
            }
            const currentLabels = Array.isArray(prev[index].labels) ? prev[index].labels : [];
            if (currentLabels.some(l => matchesLabelIdentity(l, labelToAdd) || String(l?.id ?? l) === strLabelId)) {
                return prev;
            }
            const updated = [...prev];
            updated[index] = {
                ...updated[index],
                labels: [...currentLabels, labelToAdd]
            };
            return updated;
        });

        if (currentFolderRef.current === `label-${strLabelId}`) {
            setTotalEmails(prev => prev + 1);
        }

        // Update in-memory pagesCache
        Object.keys(pagesCache.current).forEach(fKey => {
            if (pagesCache.current[fKey]) {
                Object.keys(pagesCache.current[fKey]).forEach(pKey => {
                    if (Array.isArray(pagesCache.current[fKey][pKey])) {
                        pagesCache.current[fKey][pKey] = pagesCache.current[fKey][pKey].map(m => {
                            if (String(m.uid) === strUid || String(m.id) === strUid) {
                                const currentLabels = Array.isArray(m.labels) ? m.labels : [];
                                if (currentLabels.some(l => matchesLabelIdentity(l, labelToAdd) || String(l?.id ?? l) === strLabelId)) return m;
                                return {
                                    ...m,
                                    labels: [...currentLabels, labelToAdd]
                                };
                            }
                            return m;
                        });
                    }
                });
            }
        });

        if (targetFolder && targetFolder.toLowerCase() === 'sent') {
            const currentSentLabels = sentEmailLabelsRef.current[strUid] || [];
            if (!currentSentLabels.some(l => matchesLabelIdentity(l, labelToAdd))) {
                updateSentEmailLabels(strUid, [...currentSentLabels, labelToAdd]);
            }
        }

        invalidateCache(`label-${labelId}`);
        if (currentFolderRef.current) {
            invalidateCache(currentFolderRef.current);
        }

        const isNumeric = /^\d+$/.test(strLabelId) || typeof labelId === 'number';

        if (isNumeric) {
            const opPromise = (async () => {
                try {
                    if (targetFolder && targetFolder.toLowerCase() === 'sent') {
                        // Ensure any stale mapping with folderName='INBOX' is purged first so the backend saves with folder='Sent'
                        try {
                            await mailAPI.removeLabel(uid, labelId, targetFolder);
                        } catch (_) { }
                    }
                    await mailAPI.applyLabel(uid, labelId, targetFolder);
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('bnx-email-labels-updated', {
                            detail: { uid: strUid, action: 'add', label: labelToAdd }
                        }));
                    }
                    if (!silent) toast.success('Label applied');
                    return true;
                } catch (error) {
                    console.error('Failed to apply label:', error);
                    const isTimeout = error.code === 'ECONNABORTED' || error.message?.includes('timeout');
                    if (!isTimeout) {
                        // Revert optimistic update only on non-timeout server errors (as timeout mutation may have succeeded in DB)
                        setEmails(prev => prev.map(m => {
                            if (String(m.uid) === strUid || String(m.id) === strUid) {
                                return {
                                    ...m,
                                    labels: (m.labels || []).filter(l => !matchesLabelIdentity(l, labelToAdd) && String(l?.id ?? l) !== strLabelId)
                                };
                            }
                            return m;
                        }));
                    }
                    if (!silent) {
                        if (isTimeout) {
                            toast.error('Applying label timed out. It may have been applied; please refresh.');
                        } else {
                            toast.error(error.response?.data?.message || 'Failed to apply label');
                        }
                    }
                    throw error;
                } finally {
                    inFlightLabelOpsRef.current.delete(opKey);
                }
            })();

            inFlightLabelOpsRef.current.set(opKey, opPromise);
            return opPromise;
        } else {
            saveAppliedSystemLabel(strUid, labelToAdd);
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('bnx-email-labels-updated', {
                    detail: { uid: strUid, action: 'add', label: labelToAdd }
                }));
            }
            if (!silent) toast.success('Label applied');
            return true;
        }
    };

    const handleRemoveLabel = async (uid, labelId, folder = currentFolderRef.current || 'INBOX', silent = false) => {
        const targetFolder = folder || currentFolderRef.current || 'INBOX';
        const strUid = String(uid);
        const strLabelId = String(labelId);
        const opKey = `remove_${strUid}_${strLabelId}`;

        // Return existing in-flight operation if already running to prevent duplicate API requests
        if (inFlightLabelOpsRef.current.has(opKey)) {
            return inFlightLabelOpsRef.current.get(opKey);
        }

        const sysDef = findSystemLabelDefinition(strLabelId);
        const targetMatch = sysDef || strLabelId;

        // Synchronously check if email even has this label to avoid redundant API call
        const emailInList = emailsRef.current?.find(m => String(m.uid ?? m.id) === strUid);
        if (emailInList && currentFolderRef.current !== `label-${labelId}`) {
            const currentLabels = Array.isArray(emailInList.labels) ? emailInList.labels : [];
            const hasLabel = currentLabels.some(l => matchesLabelIdentity(l, targetMatch) || String(l?.id ?? l) === strLabelId);
            if (!hasLabel) {
                return true;
            }
        }

        let removedLabel = null;

        // Optimistically remove label from active list
        setEmails(prev => {
            if (currentFolderRef.current === `label-${labelId}`) {
                return prev.filter(m => String(m.uid) !== strUid && String(m.id) !== strUid);
            }
            return prev.map(m => {
                if (String(m.uid) === strUid || String(m.id) === strUid) {
                    removedLabel = (m.labels || []).find(l => matchesLabelIdentity(l, targetMatch) || String(l?.id ?? l) === strLabelId);
                    return {
                        ...m,
                        labels: (m.labels || []).filter(l => !matchesLabelIdentity(l, targetMatch) && String(l?.id ?? l) !== strLabelId)
                    };
                }
                return m;
            });
        });

        if (currentFolderRef.current === `label-${labelId}`) {
            setTotalEmails(prev => Math.max(0, prev - 1));
        }

        // Update in-memory pagesCache
        Object.keys(pagesCache.current).forEach(fKey => {
            if (pagesCache.current[fKey]) {
                Object.keys(pagesCache.current[fKey]).forEach(pKey => {
                    if (Array.isArray(pagesCache.current[fKey][pKey])) {
                        if (fKey === `label-${labelId}`) {
                            pagesCache.current[fKey][pKey] = pagesCache.current[fKey][pKey].filter(
                                m => String(m.uid) !== strUid && String(m.id) !== strUid
                            );
                        } else {
                            pagesCache.current[fKey][pKey] = pagesCache.current[fKey][pKey].map(m => {
                                if (String(m.uid) === strUid || String(m.id) === strUid) {
                                    return {
                                        ...m,
                                        labels: (m.labels || []).filter(l => !matchesLabelIdentity(l, targetMatch) && String(l?.id ?? l) !== strLabelId)
                                    };
                                }
                                return m;
                            });
                        }
                    }
                });
            }
        });

        if (targetFolder && targetFolder.toLowerCase() === 'sent') {
            const currentSentLabels = sentEmailLabelsRef.current[strUid] || [];
            updateSentEmailLabels(strUid, currentSentLabels.filter(l => !matchesLabelIdentity(l, targetMatch) && String(l?.id ?? l) !== strLabelId));
        }

        invalidateCache(`label-${labelId}`);
        if (currentFolderRef.current) {
            invalidateCache(currentFolderRef.current);
        }

        const isNumeric = /^\d+$/.test(strLabelId) || typeof labelId === 'number';

        if (isNumeric) {
            const opPromise = (async () => {
                try {
                    await mailAPI.removeLabel(uid, labelId, targetFolder);
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('bnx-email-labels-updated', {
                            detail: { uid: strUid, action: 'remove', labelId: strLabelId, label: removedLabel }
                        }));
                    }
                    if (!silent) toast.success('Label removed');
                    return true;
                } catch (error) {
                    console.error('Failed to remove label:', error);
                    const isTimeout = error.code === 'ECONNABORTED' || error.message?.includes('timeout');
                    if (!isTimeout && removedLabel) {
                        setEmails(prev => prev.map(m => {
                            if (String(m.uid) === strUid || String(m.id) === strUid) {
                                return {
                                    ...m,
                                    labels: [...(m.labels || []), removedLabel]
                                };
                            }
                            return m;
                        }));
                    }
                    if (!silent) {
                        if (isTimeout) {
                            toast.error('Removing label timed out. Please refresh to verify.');
                        } else {
                            toast.error(error.response?.data?.message || 'Failed to remove label');
                        }
                    }
                    throw error;
                } finally {
                    inFlightLabelOpsRef.current.delete(opKey);
                }
            })();

            inFlightLabelOpsRef.current.set(opKey, opPromise);
            return opPromise;
        } else {
            removeAppliedSystemLabel(strUid, strLabelId);
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('bnx-email-labels-updated', {
                    detail: { uid: strUid, action: 'remove', labelId: strLabelId, label: removedLabel || sysDef }
                }));
            }
            if (!silent) toast.success('Label removed');
            return true;
        }
    };

    const getKnownUserAddressesSet = useCallback(() => {
        const set = new Set();
        const addAddr = (addr) => {
            if (!addr || typeof addr !== 'string') return;
            const clean = addr.trim().toLowerCase();
            if (!clean) return;
            set.add(clean);
            if (clean.includes('@')) {
                const local = clean.split('@')[0];
                if (local) {
                    set.add(`${local}@bnxmail.com`);
                    set.add(`${local}@btctech.shop`);
                }
            }
        };
        if (user) {
            addAddr(user.email);
            addAddr(user.recoveryEmail);
            if (user.username) {
                addAddr(user.username.includes('@') ? user.username : `${user.username}@bnxmail.com`);
            }
            if (Array.isArray(user.mailboxes)) {
                user.mailboxes.forEach(mb => addAddr(mb?.email));
            }
        }
        return set;
    }, [user]);

    const fetchFolderPage1ForReconcile = useCallback(async (folderKey) => {
        const fKey = normalizeFolderKey(folderKey);
        const inflightKey = `reconcile_${fKey}`;
        if (reconcileInFlightRef.current.has(inflightKey)) {
            return reconcileInFlightRef.current.get(inflightKey);
        }

        const promise = (async () => {
            try {
                let res;
                if (fKey === 'archive') res = await mailAPI.getArchive(1, limit);
                else if (fKey === 'sent') res = await mailAPI.getSent(1, limit);
                else if (fKey === 'draft' || fKey === 'drafts') res = await mailAPI.getDrafts(1, limit);
                else if (fKey === 'inbox') res = await mailAPI.getInbox(1, limit);
                else return [];

                if (!res?.data?.success) return [];
                const data = res.data.data || {};
                const rawList = Array.isArray(data) ? data : (data.emails || []);
                return rawList.map(m => {
                    const uidStr = String(m.uid ?? m.id ?? '');
                    const isDraftItem = fKey === 'draft' || fKey === 'drafts' || Boolean(m.isDraft || m.draft || m.folderName?.toLowerCase()?.includes('draft'));
                    const f = isDraftItem ? 'draft' : (m.folderName || fKey);
                    const isStarred = isEmailStarred(uidStr, f, m);
                    const isMarkedRead = matchesReadOverrideSet(readUidsRef.current, uidStr, f, m);
                    const isMarkedUnread = matchesReadOverrideSet(unreadUidsRef.current, uidStr, f, m);
                    const isRead = !isMarkedUnread && (isMarkedRead || (m.isRead !== undefined ? Boolean(m.isRead) : (m.read !== undefined ? Boolean(m.read) : false)));
                    return {
                        ...m,
                        folderName: fKey === 'archive' ? 'Archive' : (isDraftItem ? 'Drafts' : (m.folderName || (fKey === 'sent' ? 'Sent' : 'INBOX'))),
                        isDraft: isDraftItem,
                        draft: isDraftItem,
                        isRead,
                        read: isRead,
                        starred: isStarred,
                        isStarred: isStarred
                    };
                });
            } catch (err) {
                console.warn(`Reconcile fetch skipped for ${fKey}:`, err?.message || err);
                return null;
            } finally {
                if (reconcileInFlightRef.current.get(inflightKey) === promise) {
                    reconcileInFlightRef.current.delete(inflightKey);
                }
            }
        })();

        reconcileInFlightRef.current.set(inflightKey, promise);
        return promise;
    }, [limit, isEmailStarred]);

    const applyReconciledItemToCacheAndActive = useCallback((targetFolderKey, matchCriteria, serverItem) => {
        if (!serverItem) return;
        const fKey = normalizeFolderKey(targetFolderKey);
        const cacheKey = fKey === 'drafts' ? 'draft' : fKey;
        const mutKey = fKey;

        if (!pagesCache.current[cacheKey]) pagesCache.current[cacheKey] = {};
        if (Array.isArray(pagesCache.current[cacheKey][1])) {
            pagesCache.current[cacheKey][1] = reconcileOptimisticItemWithServer(
                pagesCache.current[cacheKey][1],
                matchCriteria,
                serverItem
            );
        }

        const curKey = normalizeFolderKey(currentFolderRef.current);
        const curNormalized = curKey === 'drafts' ? 'draft' : curKey;
        if (curNormalized === cacheKey || (cacheKey === 'inbox' && ['all-inbox', 'allinbox'].includes(curKey))) {
            setEmails(prev => {
                const updated = reconcileOptimisticItemWithServer(prev, matchCriteria, serverItem);
                emailsRef.current = updated;
                return updated;
            });
        }
        bumpFolderMutationVersion([mutKey, cacheKey]);
    }, [bumpFolderMutationVersion]);

    const handleArchive = async (targetOrTargets, folder, silent = false) => {
        const rawList = Array.isArray(targetOrTargets)
            ? targetOrTargets
            : (typeof targetOrTargets === 'object' && targetOrTargets !== null
                ? [targetOrTargets]
                : [{ uid: targetOrTargets, folder }]);

        const defaultSourceFolder = folder || currentFolderRef.current || 'inbox';
        const seenUids = new Set();
        const targets = [];

        for (const entry of rawList) {
            const rawUid = typeof entry === 'object' && entry !== null ? (entry.uid ?? entry.id) : entry;
            const cleanUid = parseArchiveTargetUid(rawUid);
            if (!cleanUid || seenUids.has(cleanUid)) continue;
            seenUids.add(cleanUid);
            const itemFolder = typeof entry === 'object' && entry !== null && entry.folder ? entry.folder : defaultSourceFolder;
            const providedEmail = typeof entry === 'object' && entry !== null ? entry.email : null;
            targets.push({ uid: cleanUid, folder: itemFolder, providedEmail });
        }

        if (targets.length === 0) return;

        const activeFolderKey = normalizeFolderKey(currentFolderRef.current);
        const isBulk = Array.isArray(targetOrTargets) && targets.length > 1;
        const snapshots = [];

        let workingEmails = Array.isArray(emailsRef.current) ? [...emailsRef.current] : [];
        let totalRemovedFromActive = 0;

        for (const t of targets) {
            const sourceKey = normalizeFolderKey(t.folder || activeFolderKey);
            let foundItem = t.providedEmail || null;

            const { nextList, removedEntries } = applyOptimisticArchiveToList(workingEmails, {
                uid: t.uid,
                messageId: foundItem?.messageId || null,
                fingerprint: getEmailFingerprint(foundItem),
                currentFolderKey: activeFolderKey
            });
            workingEmails = nextList;

            if (removedEntries.length > 0 && !foundItem) {
                foundItem = removedEntries[0].item;
            }

            if (!foundItem && pagesCache.current[sourceKey]) {
                for (const pKey of Object.keys(pagesCache.current[sourceKey])) {
                    const pList = pagesCache.current[sourceKey][pKey];
                    if (Array.isArray(pList)) {
                        const match = pList.find(m => String(m.uid ?? m.id) === t.uid);
                        if (match) {
                            foundItem = match;
                            break;
                        }
                    }
                }
            }

            const itemFp = getEmailFingerprint(foundItem);
            let extraRemoved = [];
            if ((foundItem?.messageId || itemFp) && !shouldKeepInFolderAfterArchive(activeFolderKey)) {
                const secondPass = applyOptimisticArchiveToList(workingEmails, {
                    uid: t.uid,
                    messageId: foundItem?.messageId || null,
                    fingerprint: itemFp,
                    currentFolderKey: activeFolderKey
                });
                workingEmails = secondPass.nextList;
                extraRemoved = secondPass.removedEntries;
            }

            const allRemovedForItem = [...removedEntries, ...extraRemoved];
            if (allRemovedForItem.length > 0) {
                totalRemovedFromActive += 1;
            }

            const itemSourceKey = normalizeFolderKey(foundItem?.folderName || sourceKey);
            const trueOriginFolder =
                normalizeRestoreOriginFolder(foundItem?.folderName) ||
                normalizeRestoreOriginFolder(t.folder) ||
                normalizeRestoreOriginFolder(activeFolderKey) ||
                (itemSourceKey === 'sent' ? 'sent' : (itemSourceKey.includes('draft') ? 'draft' : null));
            const stableKey = getStableEmailKey(foundItem, t.uid);
            const wasUnread = Boolean(foundItem && !foundItem.isRead && !foundItem.read && itemSourceKey !== 'archive');

            const cacheRemovals = [];
            Object.keys(pagesCache.current).forEach(cacheKey => {
                if (cacheKey.endsWith('_total')) return;
                const folderCache = pagesCache.current[cacheKey];
                if (!folderCache || typeof folderCache !== 'object') return;
                if (cacheKey === 'archive') return;

                Object.keys(folderCache).forEach(pageKey => {
                    const pageList = folderCache[pageKey];
                    if (!Array.isArray(pageList)) return;

                    if (cacheKey === 'all-mail' || cacheKey === 'allmail') {
                        folderCache[pageKey] = pageList.map(m =>
                            matchesEmailIdentity(m, t.uid, foundItem?.messageId, { matchByMessageId: true, targetFingerprint: itemFp })
                                ? buildArchivedEmailCopy(m, t.uid, { pendingReconcile: true })
                                : m
                        );
                        return;
                    }

                    const { nextList: nextCachePage, removedEntries: cachedRemoved } = applyOptimisticArchiveToList(pageList, {
                        uid: t.uid,
                        messageId: foundItem?.messageId || null,
                        fingerprint: itemFp,
                        currentFolderKey: cacheKey
                    });
                    if (cachedRemoved.length > 0) {
                        folderCache[pageKey] = nextCachePage;
                        cacheRemovals.push({ cacheKey, pageKey, entries: cachedRemoved });
                        const totalKey = `${cacheKey}_total`;
                        if (typeof pagesCache.current[totalKey] === 'number') {
                            pagesCache.current[totalKey] = Math.max(0, pagesCache.current[totalKey] - 1);
                        }
                    }
                });
            });

            const archiveRecord = buildArchivedEmailCopy(foundItem || { uid: t.uid }, t.uid, { pendingReconcile: true });
            const supKey = `${itemSourceKey}:${t.uid}`;
            recentlyArchivedRef.current.set(supKey, {
                uid: t.uid,
                id: foundItem?.id ?? null,
                messageId: foundItem?.messageId || null,
                fingerprint: itemFp,
                sourceFolder: itemSourceKey,
                timestamp: Date.now(),
                emailData: archiveRecord
            });

            // Clear any conflicting recent-unarchive suppression for this message
            for (const [uk, uEntry] of recentlyUnarchivedRef.current.entries()) {
                if (
                    String(uEntry?.uid) === t.uid ||
                    (foundItem?.messageId && uEntry?.messageId && normalizeMessageId(uEntry.messageId) === normalizeMessageId(foundItem.messageId)) ||
                    (itemFp && uEntry?.fingerprint && uEntry.fingerprint === itemFp)
                ) {
                    recentlyUnarchivedRef.current.delete(uk);
                }
            }

            const prevOrigin = findStoredArchiveOrigin(user?.email, foundItem, t.uid);
            if (trueOriginFolder) {
                saveStoredArchiveOrigin(user?.email, {
                    stableKey,
                    uid: t.uid,
                    messageId: foundItem?.messageId || null,
                    fingerprint: itemFp,
                    originalFolder: trueOriginFolder,
                    archivedAt: Date.now()
                });
            }

            snapshots.push({
                uid: t.uid,
                folder: t.folder,
                supKey,
                stableKey,
                itemFp,
                itemSourceKey,
                trueOriginFolder,
                prevOrigin,
                activeFolderKey,
                foundItem: foundItem || { uid: t.uid },
                archiveRecord,
                removedFromActive: allRemovedForItem,
                cacheRemovals,
                wasUnread
            });
        }

        emailsRef.current = workingEmails;
        setEmails(workingEmails);

        if (totalRemovedFromActive > 0 && !shouldKeepInFolderAfterArchive(activeFolderKey)) {
            setTotalEmails(prev => Math.max(0, prev - totalRemovedFromActive));
        }

        if (!pagesCache.current['archive']) pagesCache.current['archive'] = {};
        const existingArchivePage1 = Array.isArray(pagesCache.current['archive'][1]) ? pagesCache.current['archive'][1] : [];
        const updatedArchivePage1 = mergeArchivedEntriesIntoArchiveList(
            existingArchivePage1,
            snapshots.map(s => s.archiveRecord)
        );
        pagesCache.current['archive'][1] = updatedArchivePage1;
        pagesCache.current['archive_total'] = Math.max(
            updatedArchivePage1.length,
            (typeof pagesCache.current['archive_total'] === 'number' ? pagesCache.current['archive_total'] : existingArchivePage1.length) + snapshots.length
        );

        bumpFolderMutationVersion([
            activeFolderKey,
            'archive',
            'inbox',
            'sent',
            'draft',
            'drafts',
            'unread',
            'all-inbox',
            'allinbox',
            'all-mail',
            'allmail',
            'starred',
            'important',
            ...snapshots.map(s => s.itemSourceKey),
            ...snapshots.map(s => s.folder)
        ]);

        let unreadInboxDelta = 0;
        let unreadSpamDelta = 0;
        let unreadImportantDelta = 0;
        snapshots.forEach(s => {
            removeSnoozedEmail(user?.email, s.uid);
            if (s.wasUnread) {
                if (s.itemSourceKey === 'spam') unreadSpamDelta += 1;
                else if (s.itemSourceKey === 'important') unreadImportantDelta += 1;
                else unreadInboxDelta += 1;
            }
        });
        const nextSnoozedCount = getActiveSnoozedCount(user?.email);
        const recomputedImpAfterArchive = computeImportantUnreadCount();
        setUnreadCounts(c => ({
            ...c,
            inbox: Math.max(0, (c.inbox || 0) - unreadInboxDelta),
            unread: Math.max(0, (c.unread || 0) - unreadInboxDelta),
            spam: Math.max(0, (c.spam || 0) - unreadSpamDelta),
            important: recomputedImpAfterArchive,
            snoozed: nextSnoozedCount
        }));

        const results = await Promise.allSettled(
            snapshots.map(snap =>
                enqueueEmailArchiveOp(snap.stableKey, async () => {
                    let liveUid = snap.uid;
                    let liveSourceFolder = snap.trueOriginFolder || snap.itemSourceKey || snap.folder;
                    if (['unread', 'all-inbox', 'allinbox', 'starred', 'important', 'all-mail', 'allmail'].includes((liveSourceFolder || '').toLowerCase())) {
                        liveSourceFolder = 'INBOX';
                    }
                    if (liveSourceFolder === 'draft') liveSourceFolder = 'Drafts';
                    else if (liveSourceFolder === 'inbox') liveSourceFolder = 'INBOX';
                    else if (liveSourceFolder === 'sent') liveSourceFolder = 'Sent';

                    const confirmed = confirmedServerUidRef.current.get(snap.stableKey);
                    const normalizedSnapOrigin = snap.trueOriginFolder || normalizeRestoreOriginFolder(snap.itemSourceKey) || snap.itemSourceKey;
                    if (confirmed?.uid && normalizeFolderKey(confirmed.folderKey) === normalizeFolderKey(normalizedSnapOrigin)) {
                        liveUid = String(confirmed.uid);
                    } else if (snap.foundItem?._optimisticPendingUid && normalizedSnapOrigin) {
                        const serverFolderItems = await fetchFolderPage1ForReconcile(normalizedSnapOrigin);
                        if (Array.isArray(serverFolderItems)) {
                            const matchedLive = serverFolderItems.find(m =>
                                matchesEmailIdentity(m, null, snap.foundItem?.messageId, {
                                    matchByMessageId: true,
                                    targetFingerprint: snap.itemFp
                                })
                            );
                            if (matchedLive?.uid) {
                                liveUid = String(matchedLive.uid);
                            }
                        }
                    }

                    const archiveRes = await mailAPI.archive(liveUid, liveSourceFolder);
                    if (archiveRes?.data?.success === false) {
                        throw new Error(archiveRes?.data?.message || 'Failed to archive email');
                    }
                    const returnedUid = archiveRes?.data?.data?.uid ? String(archiveRes.data.data.uid) : null;

                    if (snap.trueOriginFolder === 'sent' || snap.itemSourceKey === 'sent') {
                        markSelfSentArchivedFromSent(liveUid, user?.email);
                        markSelfSentArchivedFromSent(snap.uid, user?.email);
                        if (snap.foundItem?.messageId) {
                            markSelfSentArchivedFromSent(snap.foundItem.messageId, user?.email);
                        }
                    } else if (snap.trueOriginFolder === 'inbox' || snap.itemSourceKey === 'inbox') {
                        markSelfSentArchivedFromInbox(liveUid, user?.email);
                        markSelfSentArchivedFromInbox(snap.uid, user?.email);
                        if (snap.foundItem?.messageId) {
                            markSelfSentArchivedFromInbox(snap.foundItem.messageId, user?.email);
                        }
                    }

                    let serverArchiveItem = null;
                    if (returnedUid) {
                        serverArchiveItem = buildArchivedEmailCopy(snap.foundItem, returnedUid);
                        serverArchiveItem.uid = returnedUid;
                        serverArchiveItem.id = returnedUid;
                    } else {
                        const serverArchiveItems = await fetchFolderPage1ForReconcile('archive');
                        if (Array.isArray(serverArchiveItems)) {
                            serverArchiveItem = serverArchiveItems.find(m =>
                                matchesEmailIdentity(m, snap.uid, snap.foundItem?.messageId, {
                                    matchByMessageId: true,
                                    targetFingerprint: snap.itemFp
                                })
                            ) || null;
                        }
                    }

                    if (serverArchiveItem?.uid) {
                        const confirmedArchiveUid = String(serverArchiveItem.uid);
                        confirmedServerUidRef.current.set(snap.stableKey, {
                            uid: confirmedArchiveUid,
                            folderKey: 'archive',
                            item: serverArchiveItem,
                            updatedAt: Date.now()
                        });
                        if (snap.trueOriginFolder) {
                            saveStoredArchiveOrigin(user?.email, {
                                stableKey: snap.stableKey,
                                uid: liveUid,
                                archiveUid: confirmedArchiveUid,
                                messageId: snap.foundItem?.messageId || null,
                                fingerprint: snap.itemFp,
                                originalFolder: snap.trueOriginFolder,
                                archivedAt: Date.now()
                            });
                        }
                        applyReconciledItemToCacheAndActive(
                            'archive',
                            { uid: snap.uid, messageId: snap.foundItem?.messageId, fingerprint: snap.itemFp },
                            serverArchiveItem
                        );
                    }

                    invalidateStalePagesExceptPage1('archive');
                    ['starred', 'important', 'unread', 'all-inbox', 'allinbox', 'all-mail', 'allmail'].forEach(invalidateCache);
                    [snap.itemSourceKey, snap.trueOriginFolder].forEach(fk => {
                        if (fk && fk !== 'archive') invalidateStalePagesExceptPage1(fk);
                    });

                    return snap;
                })
            )
        );

        const failedSnapshots = [];
        results.forEach((res, idx) => {
            const snap = snapshots[idx];
            if (res.status === 'rejected') {
                failedSnapshots.push({ snap, reason: res.reason });
            }
        });

        if (failedSnapshots.length === 0) {
            if (!silent) {
                toast.success(isBulk ? 'Emails archived' : 'Email archived');
            }
            return;
        }

        let restoreInboxUnread = 0;
        let restoreSpamUnread = 0;
        let restoreImportantUnread = 0;
        let restoreActiveCount = 0;

        failedSnapshots.forEach(({ snap, reason }) => {
            console.error(`Failed to archive UID ${snap.uid}:`, reason);
            recentlyArchivedRef.current.delete(snap.supKey);
            confirmedServerUidRef.current.delete(snap.stableKey);

            if (snap.prevOrigin) {
                saveStoredArchiveOrigin(user?.email, snap.prevOrigin);
            } else {
                removeStoredArchiveOrigin(user?.email, snap.foundItem, snap.uid);
            }

            if (pagesCache.current['archive']) {
                Object.keys(pagesCache.current['archive']).forEach(pKey => {
                    if (Array.isArray(pagesCache.current['archive'][pKey])) {
                        pagesCache.current['archive'][pKey] = removeFromListByIdentity(pagesCache.current['archive'][pKey], {
                            uid: snap.uid,
                            messageId: snap.foundItem?.messageId,
                            fingerprint: snap.itemFp
                        });
                    }
                });
                if (typeof pagesCache.current['archive_total'] === 'number') {
                    pagesCache.current['archive_total'] = Math.max(0, pagesCache.current['archive_total'] - 1);
                }
            }

            snap.cacheRemovals.forEach(({ cacheKey, pageKey, entries }) => {
                if (!pagesCache.current[cacheKey]) pagesCache.current[cacheKey] = {};
                pagesCache.current[cacheKey][pageKey] = restoreArchivedEntriesToList(pagesCache.current[cacheKey][pageKey], entries);
                const totalKey = `${cacheKey}_total`;
                if (typeof pagesCache.current[totalKey] === 'number') {
                    pagesCache.current[totalKey] += 1;
                }
            });

            if (snap.wasUnread) {
                if (snap.itemSourceKey === 'spam') restoreSpamUnread += 1;
                else if (snap.itemSourceKey === 'important') restoreImportantUnread += 1;
                else restoreInboxUnread += 1;
            }
        });

        setEmails(prev => {
            let restored = [...prev];
            const curKey = normalizeFolderKey(currentFolderRef.current);
            if (curKey === 'archive') {
                failedSnapshots.forEach(({ snap }) => {
                    restored = removeFromListByIdentity(restored, {
                        uid: snap.uid,
                        messageId: snap.foundItem?.messageId,
                        fingerprint: snap.itemFp
                    });
                });
            } else {
                failedSnapshots.forEach(({ snap }) => {
                    if (curKey === snap.activeFolderKey && snap.removedFromActive.length > 0) {
                        restored = restoreArchivedEntriesToList(restored, snap.removedFromActive);
                        restoreActiveCount += 1;
                    } else if (shouldKeepInFolderAfterArchive(curKey)) {
                        restored = restored.map(m =>
                            matchesEmailIdentity(m, snap.uid, snap.foundItem?.messageId, { matchByMessageId: true, targetFingerprint: snap.itemFp })
                                ? snap.foundItem
                                : m
                        );
                    }
                });
            }
            emailsRef.current = restored;
            return restored;
        });

        if (restoreActiveCount > 0) {
            setTotalEmails(prev => prev + restoreActiveCount);
        }
        if (restoreInboxUnread > 0 || restoreSpamUnread > 0 || restoreImportantUnread > 0) {
            setUnreadCounts(c => ({
                ...c,
                inbox: (c.inbox || 0) + restoreInboxUnread,
                unread: (c.unread || 0) + restoreInboxUnread,
                spam: (c.spam || 0) + restoreSpamUnread,
                important: (c.important || 0) + restoreImportantUnread
            }));
        }

        if (!silent) {
            toast.error(isBulk ? 'Failed to archive some emails' : 'Failed to archive email');
        }
        if (failedSnapshots.length > 0) {
            throw failedSnapshots[0].reason || new Error('Failed to archive email');
        }
    };

    const handleUnarchive = async (targetOrTargets, silentOrOptions = false) => {
        const silent = typeof silentOrOptions === 'boolean'
            ? silentOrOptions
            : Boolean(silentOrOptions && typeof silentOrOptions === 'object' && silentOrOptions.silent);

        const rawList = Array.isArray(targetOrTargets)
            ? targetOrTargets
            : [targetOrTargets];

        const seenUids = new Set();
        const targets = [];
        for (const entry of rawList) {
            const rawUid = typeof entry === 'object' && entry !== null ? (entry.uid ?? entry.id) : entry;
            const cleanUid = parseArchiveTargetUid(rawUid);
            if (!cleanUid || seenUids.has(cleanUid)) continue;
            seenUids.add(cleanUid);
            const providedEmail = typeof entry === 'object' && entry !== null ? entry.email : null;
            targets.push({ uid: cleanUid, providedEmail });
        }

        if (targets.length === 0) return;

        const activeKey = normalizeFolderKey(currentFolderRef.current);
        const isBulk = Array.isArray(targetOrTargets) && targets.length > 1;
        const knownAddresses = getKnownUserAddressesSet();
        const snapshots = [];

        let workingEmails = Array.isArray(emailsRef.current) ? [...emailsRef.current] : [];
        let removedFromArchiveActiveCount = 0;

        for (const t of targets) {
            let unarchivedItem = t.providedEmail || workingEmails.find(m => String(m.uid ?? m.id) === t.uid) || null;

            if (!unarchivedItem && pagesCache.current['archive']) {
                for (const pageList of Object.values(pagesCache.current['archive'])) {
                    if (!Array.isArray(pageList)) continue;
                    const match = pageList.find(m => String(m.uid ?? m.id) === t.uid);
                    if (match) {
                        unarchivedItem = match;
                        break;
                    }
                }
            }

            if (!unarchivedItem) {
                for (const folderKey of ['all-mail', 'allmail', 'starred', 'important']) {
                    const folderCache = pagesCache.current[folderKey];
                    if (!folderCache || typeof folderCache !== 'object') continue;
                    for (const pageList of Object.values(folderCache)) {
                        if (!Array.isArray(pageList)) continue;
                        const match = pageList.find(m => String(m.uid ?? m.id) === t.uid);
                        if (match) {
                            unarchivedItem = match;
                            break;
                        }
                    }
                    if (unarchivedItem) break;
                }
            }

            const msgId = unarchivedItem?.messageId || null;
            const itemFp = getEmailFingerprint(unarchivedItem);
            const stableKey = getStableEmailKey(unarchivedItem, t.uid);
            const originRecord = findStoredArchiveOrigin(user?.email, unarchivedItem, t.uid);
            const targetDestKey = resolveRestoreDestinationFolder(unarchivedItem, originRecord, knownAddresses);
            const optimisticRestored = buildRestoredEmailCopy(unarchivedItem || { uid: t.uid }, targetDestKey, t.uid, { pendingReconcile: true });
            const wasUnread = Boolean(unarchivedItem && !unarchivedItem.isRead && !unarchivedItem.read);

            // Clear matching recentlyArchived suppression
            for (const [k, entry] of recentlyArchivedRef.current.entries()) {
                if (
                    String(entry?.uid) === t.uid ||
                    (msgId && entry?.messageId && normalizeMessageId(entry.messageId) === normalizeMessageId(msgId)) ||
                    (itemFp && entry?.fingerprint && entry.fingerprint === itemFp)
                ) {
                    recentlyArchivedRef.current.delete(k);
                }
            }

            const unarchiveSupKey = `archive:${t.uid}`;
            recentlyUnarchivedRef.current.set(unarchiveSupKey, {
                uid: t.uid,
                id: unarchivedItem?.id ?? null,
                messageId: msgId,
                fingerprint: itemFp,
                sourceFolder: 'unarchive_target',
                targetFolder: targetDestKey,
                emailData: optimisticRestored,
                timestamp: Date.now()
            });

            let removedFromActive = [];
            if (activeKey === 'archive') {
                const { nextList, removedEntries } = applyOptimisticArchiveToList(workingEmails, {
                    uid: t.uid,
                    messageId: msgId,
                    fingerprint: itemFp,
                    currentFolderKey: 'inbox',
                    forceRemove: true
                });
                workingEmails = nextList;
                removedFromActive = removedEntries;
                if (removedEntries.length > 0) {
                    removedFromArchiveActiveCount += 1;
                }
            } else if (shouldKeepInFolderAfterArchive(activeKey)) {
                workingEmails = workingEmails.map(m =>
                    matchesEmailIdentity(m, t.uid, msgId, { matchByMessageId: true, targetFingerprint: itemFp })
                        ? optimisticRestored
                        : m
                );
            } else if (normalizeRestoreOriginFolder(activeKey) === targetDestKey) {
                workingEmails = mergeRestoredEntriesIntoFolderList(workingEmails, [optimisticRestored], targetDestKey);
            }

            const archiveCacheRemovals = [];
            if (pagesCache.current['archive']) {
                Object.keys(pagesCache.current['archive']).forEach(pageKey => {
                    const pageList = pagesCache.current['archive'][pageKey];
                    if (!Array.isArray(pageList)) return;
                    const { nextList, removedEntries } = applyOptimisticArchiveToList(pageList, {
                        uid: t.uid,
                        messageId: msgId,
                        fingerprint: itemFp,
                        currentFolderKey: 'inbox',
                        forceRemove: true
                    });
                    if (removedEntries.length > 0) {
                        pagesCache.current['archive'][pageKey] = nextList;
                        archiveCacheRemovals.push({ pageKey, entries: removedEntries });
                        if (typeof pagesCache.current['archive_total'] === 'number') {
                            pagesCache.current['archive_total'] = Math.max(0, pagesCache.current['archive_total'] - 1);
                        }
                    }
                });
            }

            // Optimistically place into destination folder page 1 cache (so switching immediately works!)
            if (!pagesCache.current[targetDestKey]) pagesCache.current[targetDestKey] = {};
            const existingDestPage1 = Array.isArray(pagesCache.current[targetDestKey][1]) ? pagesCache.current[targetDestKey][1] : [];
            const nextDestPage1 = mergeRestoredEntriesIntoFolderList(existingDestPage1, [optimisticRestored], targetDestKey);
            pagesCache.current[targetDestKey][1] = nextDestPage1;
            pagesCache.current[`${targetDestKey}_total`] = Math.max(
                nextDestPage1.length,
                (typeof pagesCache.current[`${targetDestKey}_total`] === 'number' ? pagesCache.current[`${targetDestKey}_total`] : existingDestPage1.length) + 1
            );

            // Also update All-Mail cache if loaded
            ['all-mail', 'allmail'].forEach(amKey => {
                if (pagesCache.current[amKey]) {
                    Object.keys(pagesCache.current[amKey]).forEach(pKey => {
                        if (Array.isArray(pagesCache.current[amKey][pKey])) {
                            pagesCache.current[amKey][pKey] = pagesCache.current[amKey][pKey].map(m =>
                                matchesEmailIdentity(m, t.uid, msgId, { matchByMessageId: true, targetFingerprint: itemFp })
                                    ? optimisticRestored
                                    : m
                            );
                        }
                    });
                }
            });

            snapshots.push({
                uid: t.uid,
                msgId,
                itemFp,
                stableKey,
                unarchivedItem: unarchivedItem || { uid: t.uid },
                originRecord,
                targetDestKey,
                optimisticRestored,
                wasUnread,
                unarchiveSupKey,
                removedFromActive,
                archiveCacheRemovals
            });
        }

        emailsRef.current = workingEmails;
        setEmails(workingEmails);

        if (activeKey === 'archive' && removedFromArchiveActiveCount > 0) {
            setTotalEmails(prev => Math.max(0, prev - removedFromArchiveActiveCount));
        } else {
            const addedToActive = snapshots.filter(s => normalizeRestoreOriginFolder(activeKey) === s.targetDestKey).length;
            if (addedToActive > 0) {
                setTotalEmails(prev => prev + addedToActive);
            }
        }

        const unreadRestoredInbox = snapshots.filter(s => s.wasUnread && s.targetDestKey === 'inbox').length;
        if (unreadRestoredInbox > 0) {
            setUnreadCounts(c => ({
                ...c,
                inbox: (c.inbox || 0) + unreadRestoredInbox,
                unread: (c.unread || 0) + unreadRestoredInbox
            }));
        }

        bumpFolderMutationVersion([
            activeKey,
            'archive',
            'inbox',
            'sent',
            'draft',
            'drafts',
            'unread',
            'all-inbox',
            'allinbox',
            'all-mail',
            'allmail',
            'starred',
            'important'
        ]);

        const results = await Promise.allSettled(
            snapshots.map(snap =>
                enqueueEmailArchiveOp(snap.stableKey, async () => {
                    let liveArchiveUid = snap.uid;
                    const confirmed = confirmedServerUidRef.current.get(snap.stableKey);
                    if (confirmed?.uid && normalizeFolderKey(confirmed.folderKey) === 'archive') {
                        liveArchiveUid = String(confirmed.uid);
                    } else if (snap.unarchivedItem?._optimisticPendingUid) {
                        const archiveItems = await fetchFolderPage1ForReconcile('archive');
                        if (Array.isArray(archiveItems)) {
                            const matched = archiveItems.find(m =>
                                matchesEmailIdentity(m, null, snap.msgId, {
                                    matchByMessageId: true,
                                    targetFingerprint: snap.itemFp
                                })
                            );
                            if (matched?.uid) {
                                liveArchiveUid = String(matched.uid);
                            }
                        }
                    }

                    const unarchiveRes = await mailAPI.unarchive(liveArchiveUid);
                    const apiReportedFolder = normalizeRestoreOriginFolder(
                        unarchiveRes?.data?.data?.folder || unarchiveRes?.data?.data?.restoredFolder
                    );
                    const apiReportedUid = unarchiveRes?.data?.data?.uid ? String(unarchiveRes.data.data.uid) : null;

                    unmarkSelfSentArchivedFromSent(liveArchiveUid, user?.email);
                    unmarkSelfSentArchivedFromSent(snap.uid, user?.email);
                    unmarkSelfSentArchivedFromInbox(liveArchiveUid, user?.email);
                    unmarkSelfSentArchivedFromInbox(snap.uid, user?.email);
                    if (snap.msgId) {
                        unmarkSelfSentArchivedFromSent(snap.msgId, user?.email);
                        unmarkSelfSentArchivedFromInbox(snap.msgId, user?.email);
                    }

                    // Verify persistence against server Archive (detect backend 200 OK silent no-op if UID shifted)
                    const archiveAfterItems = await fetchFolderPage1ForReconcile('archive');
                    if (Array.isArray(archiveAfterItems)) {
                        const stillInArchive = archiveAfterItems.find(m =>
                            matchesEmailIdentity(m, liveArchiveUid, snap.msgId, {
                                matchByMessageId: true,
                                targetFingerprint: snap.itemFp
                            })
                        );
                        if (stillInArchive) {
                            const actualUid = String(stillInArchive.uid ?? '');
                            if (actualUid && actualUid !== liveArchiveUid) {
                                await mailAPI.unarchive(actualUid);
                                const verifyRetryItems = await fetchFolderPage1ForReconcile('archive');
                                const stillPresentAfterRetry = Array.isArray(verifyRetryItems) && verifyRetryItems.some(m =>
                                    matchesEmailIdentity(m, actualUid, snap.msgId, {
                                        matchByMessageId: true,
                                        targetFingerprint: snap.itemFp
                                    })
                                );
                                if (stillPresentAfterRetry) {
                                    throw new Error('Server failed to remove restored email from Archive');
                                }
                            } else {
                                throw new Error('Server failed to remove restored email from Archive');
                            }
                        }
                    }

                    // Reconcile destination folder & confirmed server UID
                    let confirmedDestKey = apiReportedFolder || snap.targetDestKey;
                    let confirmedDestItem = null;

                    if (apiReportedUid) {
                        confirmedDestItem = buildRestoredEmailCopy(snap.unarchivedItem, confirmedDestKey, apiReportedUid);
                    } else {
                        const primaryItems = await fetchFolderPage1ForReconcile(confirmedDestKey);
                        if (Array.isArray(primaryItems)) {
                            confirmedDestItem = primaryItems.find(m =>
                                matchesEmailIdentity(m, null, snap.msgId, {
                                    matchByMessageId: true,
                                    targetFingerprint: snap.itemFp
                                })
                            ) || null;
                        }

                        // If backend placed it in alternate folder (e.g. Sent vs INBOX), sync with backend truth rather than faking
                        if (!confirmedDestItem && (confirmedDestKey === 'inbox' || confirmedDestKey === 'sent')) {
                            const altKey = confirmedDestKey === 'inbox' ? 'sent' : 'inbox';
                            const altItems = await fetchFolderPage1ForReconcile(altKey);
                            if (Array.isArray(altItems)) {
                                const altMatch = altItems.find(m =>
                                    matchesEmailIdentity(m, null, snap.msgId, {
                                        matchByMessageId: true,
                                        targetFingerprint: snap.itemFp
                                    })
                                );
                                if (altMatch) {
                                    confirmedDestItem = altMatch;
                                    confirmedDestKey = altKey;
                                }
                            }
                        }
                    }

                    if (confirmedDestItem?.uid) {
                        const confirmedUidStr = String(confirmedDestItem.uid);
                        confirmedServerUidRef.current.set(snap.stableKey, {
                            uid: confirmedUidStr,
                            folderKey: confirmedDestKey,
                            item: confirmedDestItem,
                            updatedAt: Date.now()
                        });

                        // If backend placed it in a different folder than optimistic prediction, clean old placeholder
                        if (confirmedDestKey !== snap.targetDestKey && pagesCache.current[snap.targetDestKey]) {
                            Object.keys(pagesCache.current[snap.targetDestKey]).forEach(pKey => {
                                if (Array.isArray(pagesCache.current[snap.targetDestKey][pKey])) {
                                    pagesCache.current[snap.targetDestKey][pKey] = removeFromListByIdentity(
                                        pagesCache.current[snap.targetDestKey][pKey],
                                        { uid: snap.uid, messageId: snap.msgId, fingerprint: snap.itemFp }
                                    );
                                }
                            });
                            const curKey = normalizeFolderKey(currentFolderRef.current);
                            if (curKey === snap.targetDestKey) {
                                setEmails(prev => {
                                    const cleaned = removeFromListByIdentity(prev, {
                                        uid: snap.uid,
                                        messageId: snap.msgId,
                                        fingerprint: snap.itemFp
                                    });
                                    emailsRef.current = cleaned;
                                    return cleaned;
                                });
                            }
                        }

                        applyReconciledItemToCacheAndActive(
                            confirmedDestKey,
                            { uid: snap.uid, messageId: snap.msgId, fingerprint: snap.itemFp },
                            confirmedDestItem
                        );

                        // Update recentlyUnarchivedRef with confirmed UID/folder
                        recentlyUnarchivedRef.current.set(snap.unarchiveSupKey, {
                            uid: confirmedUidStr,
                            id: confirmedDestItem.id ?? null,
                            messageId: snap.msgId,
                            fingerprint: snap.itemFp,
                            sourceFolder: 'unarchive_target',
                            targetFolder: confirmedDestKey,
                            emailData: confirmedDestItem,
                            timestamp: Date.now()
                        });
                    }

                    removeStoredArchiveOrigin(user?.email, snap.unarchivedItem, liveArchiveUid);
                    invalidateStalePagesExceptPage1('archive');
                    invalidateStalePagesExceptPage1(confirmedDestKey);
                    ['starred', 'important', 'unread', 'all-inbox', 'allinbox', 'all-mail', 'allmail'].forEach(invalidateCache);
                    if (confirmedDestKey !== 'sent') invalidateStalePagesExceptPage1('sent');
                    if (confirmedDestKey !== 'inbox') invalidateStalePagesExceptPage1('inbox');

                    return { snap, confirmedDestKey };
                })
            )
        );

        const failedSnapshots = [];
        results.forEach((res, idx) => {
            const snap = snapshots[idx];
            if (res.status === 'rejected') {
                failedSnapshots.push({ snap, reason: res.reason });
            }
        });

        if (failedSnapshots.length === 0) {
            if (!silent) toast.success(isBulk ? 'Emails restored' : 'Email restored');
            return;
        }

        let rollbackUnreadInbox = 0;
        let rollbackArchiveActiveCount = 0;

        failedSnapshots.forEach(({ snap, reason }) => {
            console.error(`Failed to unarchive UID ${snap.uid}:`, reason);
            recentlyUnarchivedRef.current.delete(snap.unarchiveSupKey);

            if (snap.originRecord) {
                saveStoredArchiveOrigin(user?.email, snap.originRecord);
            }

            if (pagesCache.current[snap.targetDestKey]) {
                Object.keys(pagesCache.current[snap.targetDestKey]).forEach(pKey => {
                    if (Array.isArray(pagesCache.current[snap.targetDestKey][pKey])) {
                        pagesCache.current[snap.targetDestKey][pKey] = removeFromListByIdentity(
                            pagesCache.current[snap.targetDestKey][pKey],
                            { uid: snap.uid, messageId: snap.msgId, fingerprint: snap.itemFp }
                        );
                    }
                });
                const destTotalKey = `${snap.targetDestKey}_total`;
                if (typeof pagesCache.current[destTotalKey] === 'number') {
                    pagesCache.current[destTotalKey] = Math.max(0, pagesCache.current[destTotalKey] - 1);
                }
            }

            snap.archiveCacheRemovals.forEach(({ pageKey, entries }) => {
                if (!pagesCache.current['archive']) pagesCache.current['archive'] = {};
                pagesCache.current['archive'][pageKey] = restoreArchivedEntriesToList(
                    pagesCache.current['archive'][pageKey],
                    entries
                );
                if (typeof pagesCache.current['archive_total'] === 'number') {
                    pagesCache.current['archive_total'] += 1;
                }
            });

            if (snap.wasUnread && snap.targetDestKey === 'inbox') {
                rollbackUnreadInbox += 1;
            }
        });

        setEmails(prev => {
            let rolled = [...prev];
            const curKey = normalizeFolderKey(currentFolderRef.current);
            if (curKey === 'archive') {
                failedSnapshots.forEach(({ snap }) => {
                    if (snap.removedFromActive.length > 0) {
                        rolled = restoreArchivedEntriesToList(rolled, snap.removedFromActive);
                        rollbackArchiveActiveCount += 1;
                    }
                });
            } else if (shouldKeepInFolderAfterArchive(curKey)) {
                failedSnapshots.forEach(({ snap }) => {
                    rolled = rolled.map(m =>
                        matchesEmailIdentity(m, snap.uid, snap.msgId, { matchByMessageId: true, targetFingerprint: snap.itemFp })
                            ? snap.unarchivedItem
                            : m
                    );
                });
            } else {
                failedSnapshots.forEach(({ snap }) => {
                    if (normalizeRestoreOriginFolder(curKey) === snap.targetDestKey) {
                        rolled = removeFromListByIdentity(rolled, {
                            uid: snap.uid,
                            messageId: snap.msgId,
                            fingerprint: snap.itemFp
                        });
                    }
                });
            }
            emailsRef.current = rolled;
            return rolled;
        });

        if (rollbackArchiveActiveCount > 0) {
            setTotalEmails(prev => prev + rollbackArchiveActiveCount);
        }
        if (rollbackUnreadInbox > 0) {
            setUnreadCounts(c => ({
                ...c,
                inbox: Math.max(0, (c.inbox || 0) - rollbackUnreadInbox),
                unread: Math.max(0, (c.unread || 0) - rollbackUnreadInbox)
            }));
        }

        if (!silent) {
            toast.error(isBulk ? 'Failed to restore some emails' : 'Failed to restore email');
        }
        if (failedSnapshots.length > 0) {
            throw failedSnapshots[0].reason || new Error('Failed to restore email');
        }
    };

    const handleMarkSpam = async (uid, folder = currentFolder, silent = false, options = {}) => {
        const strUid = String(uid);
        const curLower = currentFolderRef.current?.toLowerCase() || '';
        const isAllMailActive = curLower === 'all-mail' || curLower === 'allmail';
        const reqFolderNorm = normalizeFolderName(folder || curLower);
        const activeList = Array.isArray(emailsRef.current) ? [...emailsRef.current] : [];

        const findInListByUidAndFolder = (list, preferFolder = '') => {
            if (!Array.isArray(list)) return null;
            if (preferFolder) {
                const exact = list.find(m => (String(m.uid) === strUid || String(m.id) === strUid) && normalizeFolderName(m.folderName || preferFolder, m) === preferFolder);
                if (exact) return exact;
            }
            return list.find(m => String(m.uid) === strUid || String(m.id) === strUid) || null;
        };

        let spamItem = null;
        if (reqFolderNorm && reqFolderNorm !== 'starred' && pagesCache.current?.[reqFolderNorm]) {
            for (const pList of Object.values(pagesCache.current[reqFolderNorm])) {
                spamItem = findInListByUidAndFolder(pList, reqFolderNorm);
                if (spamItem) break;
            }
        }
        if (!spamItem) {
            spamItem = findInListByUidAndFolder(activeList, reqFolderNorm);
        }
        if (!spamItem && pagesCache.current) {
            for (const fKey of Object.keys(pagesCache.current)) {
                if (fKey.endsWith('_total') || fKey === 'spam') continue;
                const fCache = pagesCache.current[fKey];
                if (!fCache || typeof fCache !== 'object') continue;
                for (const pList of Object.values(fCache)) {
                    spamItem = findInListByUidAndFolder(pList, reqFolderNorm);
                    if (spamItem) break;
                }
                if (spamItem) break;
            }
        }

        const spamMsgId = normalizeMessageId(spamItem?.messageId);
        const spamSourceFolder = normalizeFolderName(spamItem?.folderName || (reqFolderNorm !== 'starred' ? reqFolderNorm : '') || '');

        const matchesMarkedSpam = (m, cacheFolderKey = '') => {
            if (!m) return false;
            const mMid = normalizeMessageId(m.messageId);
            if (spamMsgId && mMid) {
                return spamMsgId === mMid;
            }
            const mUid = String(m.uid ?? m.id ?? '');
            if (mUid !== strUid) return false;
            const mFolderNorm = normalizeFolderName(m.folderName || cacheFolderKey, m);
            if (spamSourceFolder && mFolderNorm && ['starred', 'unread', 'important', 'allinbox', 'all-inbox', 'allmail', 'all-mail'].includes(mFolderNorm) === false) {
                return mFolderNorm === spamSourceFolder;
            }
            return true;
        };

        const virtualFolders = ['unread', 'all-inbox', 'allinbox', 'starred', 'important', 'all-mail', 'allmail'];
        const toBackendImapFolder = (f) => {
            const lower = String(f || '').trim().toLowerCase();
            if (!lower || lower === 'inbox') return 'INBOX';
            if (lower === 'sent' || lower === 'send') return 'Sent';
            if (lower === 'draft' || lower === 'drafts') return 'Drafts';
            if (lower === 'spam' || lower === 'junk') return 'Spam';
            if (lower === 'trash' || lower === 'deleted') return 'Trash';
            if (lower === 'archive' || lower === 'archived') return 'Archive';
            if (lower === 'snoozed') return 'Snoozed';
            return f;
        };
        const rawApiFolder = spamItem?.originalFolderName
            || (spamItem?.folderName && !virtualFolders.includes(String(spamItem.folderName).toLowerCase()) ? spamItem.folderName : '')
            || (!virtualFolders.includes(String(folder || '').toLowerCase()) ? folder : 'INBOX');
        const apiFolder = toBackendImapFolder(rawApiFolder || 'INBOX');
        const wasStarred = isEmailStarred(strUid, spamSourceFolder || apiFolder, spamItem) || reqFolderNorm === 'starred' || curLower === 'starred';

        try {
            // Execute backend API first so any failure preserves Starred & original state intact
            await mailAPI.markSpam(uid, apiFolder);

            // 1. Remove from Important, Snoozed, and Starred status after Spam API succeeds
            removeStoredImportantEmail(strUid, getEffectiveUserIdentity(), spamItem);
            removeSnoozedEmail(user?.email, strUid);
            if (wasStarred) {
                const updatedStarredSet = removeStarredEntriesForEmail(strUid, user?.email, spamSourceFolder || apiFolder, spamItem);
                if (updatedStarredSet) {
                    starredIdsRef.current = updatedStarredSet;
                    setStarredIds(updatedStarredSet);
                }
                addSpamStarredExclusions(strUid, user?.email, spamSourceFolder || apiFolder, spamItem);
                mailAPI.toggleStar(uid, apiFolder).catch(() => {});
            }

            // 2. Immediately update active folder state & total count
            if (isAllMailActive) {
                patchAllMailState(
                    m => matchesMarkedSpam(m, 'all-mail'),
                    m => ({ ...m, folderName: 'Spam', isSpam: true, spam: true })
                );
            } else if (curLower !== 'spam') {
                const prevSnapshot = Array.isArray(emailsRef.current) ? emailsRef.current : [];
                const nextSnapshot = prevSnapshot.filter(m => !matchesMarkedSpam(m, curLower));
                const removedFromActive = Math.max(0, prevSnapshot.length - nextSnapshot.length);
                emailsRef.current = nextSnapshot;
                setEmails(nextSnapshot);
                if (removedFromActive > 0) {
                    setTotalEmails(prevTotal => Math.max(0, prevTotal - removedFromActive));
                }
            }

            // 4. Synchronize cached folder pages immediately (Starred, Important, Inbox, Unread, All Inbox, etc.)
            if (pagesCache.current) {
                const foldersToClean = ['starred', 'important', 'inbox', 'unread', 'all-inbox', 'allinbox', 'archive'];
                if (spamSourceFolder && !foldersToClean.includes(spamSourceFolder) && spamSourceFolder !== 'spam') {
                    foldersToClean.push(spamSourceFolder);
                }
                const normReqKey = normalizeFolderName(folder);
                if (normReqKey && !foldersToClean.includes(normReqKey) && normReqKey !== 'spam') {
                    foldersToClean.push(normReqKey);
                }

                foldersToClean.forEach(fKey => {
                    const fCache = pagesCache.current[fKey];
                    if (!fCache || typeof fCache !== 'object') return;
                    let removedInFolder = 0;
                    Object.keys(fCache).forEach(pKey => {
                        if (!Array.isArray(fCache[pKey])) return;
                        const beforeLen = fCache[pKey].length;
                        fCache[pKey] = fCache[pKey].filter(m => !matchesMarkedSpam(m, fKey));
                        removedInFolder += Math.max(0, beforeLen - fCache[pKey].length);
                    });
                    if (removedInFolder > 0 && typeof pagesCache.current[`${fKey}_total`] === 'number') {
                        pagesCache.current[`${fKey}_total`] = Math.max(0, pagesCache.current[`${fKey}_total`] - removedInFolder);
                    }
                });

                // Optimistically reflect in cached Spam page 1 if Spam cache exists
                if (spamItem && pagesCache.current['spam'] && Array.isArray(pagesCache.current['spam'][1])) {
                    const movedSpamEntry = {
                        ...spamItem,
                        folderName: 'Spam',
                        isSpam: true,
                        spam: true,
                        starred: false,
                        isStarred: false,
                    };
                    const filteredSpamP1 = pagesCache.current['spam'][1].filter(m => !matchesMarkedSpam(m, 'spam'));
                    pagesCache.current['spam'][1] = [movedSpamEntry, ...filteredSpamP1];
                    pagesCache.current['spam_total'] = typeof pagesCache.current['spam_total'] === 'number'
                        ? pagesCache.current['spam_total'] + (filteredSpamP1.length === pagesCache.current['spam'][1].length - 1 ? 1 : 0)
                        : pagesCache.current['spam'][1].length;
                }
            }

            // 5. Update unread counts accurately (Spam unread increments if unread; Inbox/Unread decrement if from Inbox)
            const wasUnread = spamItem
                ? !isEmailRead(strUid, spamItem)
                : false;
            const wasInboxOrigin = ['inbox', 'allinbox', 'all-inbox', 'unread', 'important', ''].includes(spamSourceFolder);
            const activeSnoozedCnt = getActiveSnoozedCount(user?.email);
            const updatedImportantUnread = computeImportantUnreadCount();
            setUnreadCounts(c => ({
                ...c,
                inbox: (wasUnread && wasInboxOrigin) ? Math.max(0, (c.inbox || 0) - 1) : c.inbox,
                unread: (wasUnread && wasInboxOrigin) ? Math.max(0, (c.unread || 0) - 1) : c.unread,
                allinbox: (wasUnread && wasInboxOrigin) ? Math.max(0, (c.allinbox || 0) - 1) : c.allinbox,
                important: updatedImportantUnread,
                spam: wasUnread ? (c.spam || 0) + 1 : c.spam,
                snoozed: activeSnoozedCnt
            }));

            invalidateCache('spam');
            invalidateCache('inbox');
            invalidateCache('unread');
            invalidateCache('snoozed');
            invalidateCache('starred');
            if (folder && !['all-mail', 'allmail', 'starred', 'spam'].includes(folder.toLowerCase())) {
                invalidateCache(folder);
            }
            if (!options?.skipBackgroundSync && fetchEmailsSilentlyRef.current) {
                fetchEmailsSilentlyRef.current('spam');
            }
            if (!silent) toast.success('Reported as spam');
            return true;
        } catch (error) {
            console.error('Failed to report spam:', error);
            if (!silent) {
                const errMsg = error?.response?.data?.message || error?.message || 'Failed to report spam';
                toast.error(errMsg);
            }
            throw error;
        }
    };

    const handleRestoreSpam = async (uid, silent = false) => {
        const strUid = String(uid);
        const curLower = currentFolderRef.current?.toLowerCase() || '';
        const isAllMailActive = curLower === 'all-mail' || curLower === 'allmail';
        const activeList = Array.isArray(emailsRef.current) ? [...emailsRef.current] : [];
        let restoredItem = activeList.find(m => String(m.uid ?? m.id) === strUid) || null;
        if (!restoredItem && pagesCache.current?.['spam']) {
            for (const pList of Object.values(pagesCache.current['spam'])) {
                if (!Array.isArray(pList)) continue;
                const match = pList.find(m => String(m.uid ?? m.id) === strUid);
                if (match) {
                    restoredItem = match;
                    break;
                }
            }
        }
        const restoredMsgId = normalizeMessageId(restoredItem?.messageId);
        const matchesRestored = (m) => {
            if (!m) return false;
            const mUid = String(m.uid ?? m.id ?? '');
            if (mUid && mUid === strUid) return true;
            if (restoredMsgId && normalizeMessageId(m.messageId) === restoredMsgId) return true;
            return false;
        };

        try {
            // 1. Execute backend restore-spam API first so failures never drop the email from Spam UI
            const res = await mailAPI.restoreSpam(uid);
            if (res?.data?.success === false) {
                throw new Error(res?.data?.message || 'Failed to restore from spam');
            }

            // 2. Prevent stale in-flight fetches from overwriting restored state
            bumpFolderMutationVersion(['spam', 'inbox', 'all-inbox', 'allinbox', 'unread', 'all-mail', 'allmail', 'important']);

            removeStoredImportantEmail(strUid, getEffectiveUserIdentity(), restoredItem);
            removeSpamStarredExclusions(strUid, user?.email, 'spam', restoredItem);

            // 3. Immediately update active folder state & total count
            if (isAllMailActive) {
                patchAllMailState(
                    matchesRestored,
                    m => ({ ...m, folderName: 'INBOX', isSpam: false, spam: false })
                );
            } else {
                const prevSnapshot = Array.isArray(emailsRef.current) ? emailsRef.current : [];
                const nextActive = prevSnapshot.filter(m => !matchesRestored(m));
                const removedCount = Math.max(0, prevSnapshot.length - nextActive.length);
                emailsRef.current = nextActive;
                setEmails(nextActive);
                if (removedCount > 0 && curLower === 'spam') {
                    setTotalEmails(prev => Math.max(0, prev - removedCount));
                }
                patchAllMailState(
                    matchesRestored,
                    m => ({ ...m, folderName: 'INBOX', isSpam: false, spam: false })
                );
            }

            // 4. Clean cached Spam pages immediately
            if (pagesCache.current?.['spam']) {
                let removedInCache = 0;
                Object.keys(pagesCache.current['spam']).forEach(pKey => {
                    if (!Array.isArray(pagesCache.current['spam'][pKey])) return;
                    const beforeLen = pagesCache.current['spam'][pKey].length;
                    pagesCache.current['spam'][pKey] = pagesCache.current['spam'][pKey].filter(m => !matchesRestored(m));
                    removedInCache += Math.max(0, beforeLen - pagesCache.current['spam'][pKey].length);
                });
                if (removedInCache > 0 && typeof pagesCache.current['spam_total'] === 'number') {
                    pagesCache.current['spam_total'] = Math.max(0, pagesCache.current['spam_total'] - removedInCache);
                }
            }

            // 5. Update unread counts if restored email was unread
            const wasUnread = restoredItem ? !isEmailRead(strUid, restoredItem) : false;
            if (wasUnread) {
                setUnreadCounts(c => ({
                    ...c,
                    spam: Math.max(0, (c.spam || 0) - 1),
                    inbox: (c.inbox || 0) + 1,
                    unread: (c.unread || 0) + 1,
                    allinbox: (c.allinbox || 0) + 1
                }));
            }

            // 6. Invalidate affected caches and synchronize Inbox & Spam with backend
            invalidateCache('important');
            invalidateCache('spam');
            invalidateCache('inbox');
            invalidateCache('unread');
            invalidateCache('all-inbox');
            invalidateCache('allinbox');
            invalidateCache('all-mail');
            invalidateCache('allmail');
            const syncTasks = [];
            if (fetchEmailsSilentlyRef.current) {
                syncTasks.push(fetchEmailsSilentlyRef.current('inbox'));
                if (curLower === 'spam') {
                    syncTasks.push(fetchEmailsSilentlyRef.current('spam'));
                }
            }
            if (isAllMailActive || pagesCache.current['all-mail'] || pagesCache.current['allmail']) {
                syncTasks.push(fetchEmailsSilently('all-mail'));
            }
            if (syncTasks.length > 0) {
                await Promise.allSettled(syncTasks);
            }
            if (!silent) toast.success('Restored from spam');
            return true;
        } catch (error) {
            console.error('Failed to restore from spam:', error);
            if (!silent) {
                toast.error(error?.response?.data?.message || error?.message || 'Failed to restore from spam');
            }
            throw error;
        }
    };

    const handleRestore = async (uid, silent = false) => {
        const strUid = String(uid);
        const activeList = Array.isArray(emailsRef.current) ? [...emailsRef.current] : [];
        let restoredItem = activeList.find(m => String(m.uid) === strUid || String(m.id) === strUid) || null;
        if (!restoredItem && pagesCache.current['trash']) {
            for (const pList of Object.values(pagesCache.current['trash'])) {
                if (!Array.isArray(pList)) continue;
                const match = pList.find(m => String(m.uid) === strUid || String(m.id) === strUid);
                if (match) {
                    restoredItem = match;
                    break;
                }
            }
        }
        try {
            const nextActive = activeList.filter(m => String(m.uid) !== strUid && String(m.id) !== strUid);
            emailsRef.current = nextActive;
            setEmails(nextActive);
            if (restoredItem && !restoredItem.isRead) {
                setUnreadCounts(c => ({
                    ...c,
                    trash: Math.max(0, (c.trash || 0) - 1),
                    inbox: (c.inbox || 0) + 1,
                    unread: (c.unread || 0) + 1
                }));
            }
            invalidateCache('trash');
            invalidateCache('inbox');
            invalidateCache('all-inbox');
            invalidateCache('allinbox');
            invalidateCache('unread');
            if (restoredItem) {
                upsertIntoAllMailState({
                    ...restoredItem,
                    folderName: restoredItem.isDraft ? 'Drafts' : 'INBOX',
                    isTrash: false,
                    isDeleted: false,
                    deleted: false
                });
            }
            await mailAPI.restore(uid);
            if (!silent) toast.success('Email restored');
            fetchEmailsSilently('inbox');
            if (pagesCache.current['all-mail'] || pagesCache.current['allmail']) {
                fetchEmailsSilently('all-mail');
            }
        } catch (error) {
            console.error('Failed to restore from trash:', error);
            if (restoredItem) {
                patchAllMailState(
                    m => String(m.uid ?? m.id) === strUid,
                    null
                );
            }
            if (restoredItem && !restoredItem.isRead) {
                setUnreadCounts(c => ({
                    ...c,
                    trash: (c.trash || 0) + 1,
                    inbox: Math.max(0, (c.inbox || 0) - 1),
                    unread: Math.max(0, (c.unread || 0) - 1)
                }));
            }
            fetchEmails(currentFolderRef.current, true, currentPageRef.current);
            if (!silent) toast.error('Failed to restore email');
        }
    };

    const handleUnsubscribe = async (senderEmail, silent = false) => {
        try {
            const promises = [];
            if (mailAPI.unsubscribe) promises.push(mailAPI.unsubscribe(senderEmail));
            if (blockedContactsAPI?.blockSender) promises.push(blockedContactsAPI.blockSender(senderEmail));

            const results = await Promise.allSettled(promises);
            const hasSuccess = results.some(r => r.status === 'fulfilled' && (
                (typeof r.value?.status === 'number' && r.value.status >= 200 && r.value.status < 300 && r.value?.data?.success !== false) ||
                (r.value?.success !== false && !r.value?.error)
            ));

            if (!hasSuccess) {
                const err = results.find(r => r.status === 'rejected')?.reason;
                throw err || new Error('Failed to unsubscribe');
            }

            if (!silent) toast.success('Unsubscribed from ' + senderEmail);
            return true;
        } catch (error) {
            console.error('Failed to unsubscribe:', error);
            if (!silent) toast.error('Failed to unsubscribe');
            return false;
        }
    };

    const nextComposeOrderRef = useRef(0);
    const [composeWindows, setComposeWindows] = useState([]);
    const [isComposeOpen, setIsComposeOpen] = useState(false);
    const [isComposeMinimized, setIsComposeMinimized] = useState(false);
    const [isComposeMaximized, setIsComposeMaximized] = useState(false);
    const [composeData, setComposeData] = useState(null);

    const openCompose = useCallback((data = null) => {
        let cleanData = data ? { ...data } : {};
        if (cleanData.replyTo) {
            const match = cleanData.replyTo.match(/<([^>]+)>/);
            if (match) {
                cleanData.replyTo = match[1];
            }
        }
        // Initialize Label selection as empty; never carry over previous label
        if (!cleanData.draft || !Array.isArray(cleanData.draft.labels)) {
            delete cleanData.labels;
            delete cleanData.selectedLabels;
        }
        setComposeWindows((prev) => {
            const currentOrder = prev.length === 0 ? 0 : nextComposeOrderRef.current;
            nextComposeOrderRef.current = currentOrder + 1;
            const newWindow = {
                id: `compose-${Date.now()}-${Math.random().toString(36).substr(2, 7)}`,
                data: cleanData,
                order: currentOrder,
                createdAt: Date.now()
            };
            return [...prev, newWindow];
        });
        setIsComposeOpen(true);
        setIsComposeMinimized(false);
        setIsComposeMaximized(false);
        setComposeData(cleanData);
    }, []);

    const closeComposeWindow = useCallback((windowId) => {
        setComposeWindows((prev) => {
            const next = prev.filter((w) => w.id !== windowId);
            if (next.length === 0) {
                setIsComposeOpen(false);
                setComposeData(null);
                nextComposeOrderRef.current = 0;
            } else {
                setComposeData(next[next.length - 1].data);
            }
            return next;
        });
    }, []);

    const closeCompose = useCallback((windowId) => {
        if (windowId && typeof windowId === 'string') {
            closeComposeWindow(windowId);
        } else {
            setComposeWindows((prev) => {
                if (prev.length === 0) {
                    nextComposeOrderRef.current = 0;
                    return prev;
                }
                const next = prev.slice(0, prev.length - 1);
                if (next.length === 0) {
                    setIsComposeOpen(false);
                    setComposeData(null);
                    nextComposeOrderRef.current = 0;
                } else {
                    setComposeData(next[next.length - 1].data);
                }
                return next;
            });
        }
    }, [closeComposeWindow]);

    const commitDeliveredEmailEffects = useCallback(async ({
        draftId,
        draftUid,
        imapDraftUid,
        sentEmail,
        wasStarred,
        emailData,
        runCleanup = false,
    } = {}) => {
        const targetDraftUids = [draftId, draftUid, imapDraftUid].filter(Boolean).map(String);

        // Record all target draft UIDs into sentDraftUidsRef and persist to sessionStorage
        if (targetDraftUids.length > 0) {
            targetDraftUids.forEach(uid => sentDraftUidsRef.current.add(String(uid)));
            try {
                const key = getUserKey('bnx_sent_draft_uids', user?.email);
                sessionStorage.setItem(key, JSON.stringify(Array.from(sentDraftUidsRef.current)));
            } catch (e) { }
        }

        const sentUid = sentEmail?.uid !== undefined && sentEmail?.uid !== null
            ? String(sentEmail.uid)
            : (sentEmail?.sentUid !== undefined && sentEmail?.sentUid !== null
                ? String(sentEmail.sentUid)
                : (sentEmail?.id !== undefined && sentEmail?.id !== null && String(sentEmail?.status || '').toUpperCase() !== 'PENDING_UNDO'
                    ? String(sentEmail.id)
                    : null));

        let sentEmailObj = null;
        let isSelfSentDelivery = false;
        const explicitLabels = Array.isArray(emailData?.labels) ? emailData.labels : [];
        const isSentStarred = Boolean(
            wasStarred ||
            sentEmail?.isStarred ||
            sentEmail?.starred ||
            emailData?.isStarred ||
            emailData?.starred ||
            targetDraftUids.some(uid => isEmailIdStarred(uid, user?.email, 'draft'))
        );
        if (sentEmail || emailData) {
            const rawSentDate = sentEmail?.sentAt ? new Date(sentEmail.sentAt).toISOString() : new Date().toISOString();
            const userEmail = user?.email?.trim().toLowerCase();
            const fromEmail = sentEmail?.from || sentEmail?.senderEmail || emailData?.from || emailData?.senderEmail || userEmail;
            const senderName = user?.name || emailData?.senderName || fromEmail?.split('@')[0] || '';
            const toEmail = emailData?.to || sentEmail?.to || '';
            const commonUid = sentUid || (sentEmail?.id ? String(sentEmail.id) : null) || String(Date.now());

            const rawSentAtts = emailData?.attachments || sentEmail?.attachments || [];
            const normalizedSentAtts = (Array.isArray(rawSentAtts) ? rawSentAtts : [])
                .map((att) => (typeof att === 'string' ? att : (att?.fileName || att?.name || '')))
                .filter(Boolean);

            const explicitReceiptRequested = sentEmail?.readReceiptRequested === true || emailData?.readReceiptRequested === true;
            sentEmailObj = {
                ...(emailData || {}),
                ...(sentEmail || {}),
                uid: commonUid,
                id: commonUid,
                from: fromEmail,
                senderEmail: fromEmail,
                senderName: senderName,
                sender: senderName ? `${senderName} <${fromEmail}>` : fromEmail,
                to: toEmail,
                recipientEmail: toEmail,
                cc: emailData?.cc || sentEmail?.cc || '',
                bcc: emailData?.bcc || sentEmail?.bcc || '',
                subject: emailData?.subject || sentEmail?.subject || '',
                body: emailData?.body || sentEmail?.body || '',
                htmlBody: emailData?.htmlBody || emailData?.body || sentEmail?.body || '',
                folderName: 'Sent',
                starred: isSentStarred,
                isStarred: isSentStarred,
                important: false,
                isImportant: false,
                readReceiptRequested: explicitReceiptRequested,
                readReceiptId: explicitReceiptRequested ? (sentEmail?.readReceiptId || emailData?.readReceiptId || null) : null,
                readReceiptStatus: explicitReceiptRequested ? (sentEmail?.readReceiptStatus || 'PENDING') : null,
                readReceiptRespondedAt: null,
                readReceiptRecipient: null,
                readReceiptRecipientName: null,
                readReceiptAcceptedRecipients: [],
                isRead: true,
                read: true,
                sentDate: rawSentDate,
                date: rawSentDate,
                attachments: normalizedSentAtts,
                hasAttachments: normalizedSentAtts.length > 0,
                labels: explicitLabels
            };

            if (isSelfSentEmail(sentEmailObj, userEmail)) {
                isSelfSentDelivery = true;
            }
        }

        if (sentUid) {
            updateSentEmailLabels(sentUid, explicitLabels);
        }

        setEmails(prev => {
            let next = prev.filter(m => {
                const mUid = String(m.uid || m.id || '');
                return !targetDraftUids.includes(mUid);
            });
            const cur = (currentFolderRef.current || '').toLowerCase();
            if (cur === 'sent' && sentEmailObj) {
                next = [sentEmailObj, ...next.filter(m => String(m.uid || m.id || '') !== String(sentEmailObj.uid))];
            } else if (cur === 'starred' && isSentStarred && sentEmailObj) {
                next = [sentEmailObj, ...next.filter(m => String(m.uid || m.id || '') !== String(sentEmailObj.uid))];
            }
            return next;
        });

        const currentSet = getStoredStarredIds(user?.email);
        const nextSet = new Set(currentSet);
        if (targetDraftUids.length > 0) {
            targetDraftUids.forEach(uid => {
                const uStr = String(uid);
                nextSet.delete(`draft:${uStr}`);
                nextSet.delete(`drafts:${uStr}`);
                nextSet.delete(uStr);
                removeStoredStarredEmail(uStr, user?.email, 'draft');
            });
        }
        if (isSentStarred && sentEmailObj) {
            const sentStarKey = getEmailStarKey(sentEmailObj.uid, 'sent', sentEmailObj);
            if (sentStarKey) {
                nextSet.add(sentStarKey);
            }
            nextSet.add(`sent:${sentEmailObj.uid}`);
            saveStoredStarredEmail(sentEmailObj, user?.email, 'sent');

            mailAPI.toggleStar(sentEmailObj.uid, 'Sent').catch(err => {
                console.warn('[Star] Failed to sync sent email star status to backend:', err?.message || err);
            });
        }
        saveStoredStarredIds(nextSet, user?.email);
        setStarredIds(nextSet);
        starredIdsRef.current = nextSet;

        if (targetDraftUids.length > 0) {
            try {
                const key = getUserKey('bnx_draft_star_overrides', user?.email);
                const stored = localStorage.getItem(key);
                if (stored) {
                    const overrides = JSON.parse(stored);
                    targetDraftUids.forEach(uid => { delete overrides[String(uid)]; });
                    localStorage.setItem(key, JSON.stringify(overrides));
                }
            } catch (e) { }
        }

        targetDraftUids.forEach((dUid) => removeStoredImportantEmail(dUid, getEffectiveUserIdentity(), { folderName: 'draft' }));
        invalidateCache('draft');
        invalidateCache('drafts');
        invalidateCache('starred');
        invalidateCache('sent');
        if (isSelfSentDelivery) {
            invalidateCache('inbox');
            invalidateCache('all-inbox');
            invalidateCache('allinbox');
            invalidateCache('unread');
            if (fetchEmailsSilentlyRef.current) {
                fetchEmailsSilentlyRef.current('inbox');
            }
        }

        if (targetDraftUids.length > 0 || sentEmailObj) {
            Object.keys(pagesCache.current).forEach(folderKey => {
                const folderCache = pagesCache.current[folderKey];
                if (folderCache) {
                    Object.keys(folderCache).forEach(pageKey => {
                        if (Array.isArray(folderCache[pageKey])) {
                            folderCache[pageKey] = folderCache[pageKey].filter(m => {
                                const mUid = String(m.uid || m.id || '');
                                return !targetDraftUids.includes(mUid);
                            });
                        }
                    });
                }
            });

            if (isSentStarred && sentEmailObj) {
                if (!pagesCache.current['starred']) {
                    pagesCache.current['starred'] = {};
                }
                const p1 = pagesCache.current['starred'][1] || [];
                pagesCache.current['starred'][1] = [
                    sentEmailObj,
                    ...p1.filter(m => String(m.uid || m.id || '') !== String(sentEmailObj.uid))
                ];
            }
            if (sentEmailObj) {
                if (!pagesCache.current['sent']) {
                    pagesCache.current['sent'] = {};
                }
                const p1 = pagesCache.current['sent'][1] || [];
                pagesCache.current['sent'][1] = [
                    sentEmailObj,
                    ...p1.filter(m => String(m.uid || m.id || '') !== String(sentEmailObj.uid))
                ];
                pagesCache.current['sent_total'] = Math.max(pagesCache.current['sent_total'] || 0, pagesCache.current['sent'][1].length);
            }
            if (inboxEmailObj) {
                ['inbox', 'all-inbox', 'allinbox', 'unread'].forEach(fKey => {
                    if (!pagesCache.current[fKey]) {
                        pagesCache.current[fKey] = {};
                    }
                    const p1 = pagesCache.current[fKey][1] || [];
                    pagesCache.current[fKey][1] = [
                        inboxEmailObj,
                        ...p1.filter(m => String(m.uid || m.id || '') !== String(inboxEmailObj.uid))
                    ];
                    pagesCache.current[`${fKey}_total`] = Math.max(pagesCache.current[`${fKey}_total`] || 0, pagesCache.current[fKey][1].length);
                });

                setUnreadCounts(prev => ({
                    ...prev,
                    inbox: (prev.inbox || 0) + 1,
                    unread: (prev.unread || 0) + 1,
                    allinbox: (prev.allinbox || 0) + 1
                }));
            }

            if (targetDraftUids.length > 0) {
                patchAllMailState(
                    m => targetDraftUids.includes(String(m.uid ?? m.id ?? '')),
                    null
                );
            }
            const sentOrInboxCopy = sentEmailObj || inboxEmailObj;
            if (sentOrInboxCopy) {
                upsertIntoAllMailState(sentOrInboxCopy);
            }
        }

        clearDraftAttachments({
            draftId,
            uid: imapDraftUid || draftUid,
            to: emailData?.to || sentEmail?.to || '',
            subject: emailData?.subject || sentEmail?.subject || '',
        });

        if (runCleanup) {
            const cleanupPromises = [];
            if (imapDraftUid) {
                cleanupPromises.push(mailAPI.trash(imapDraftUid, "Drafts").catch(() => { }));
            }
            if (draftUid && String(draftUid) !== String(imapDraftUid) && String(draftUid) !== String(draftId)) {
                cleanupPromises.push(mailAPI.trash(draftUid, "Drafts").catch(() => { }));
            }
            if (draftId) {
                cleanupPromises.push(api.delete(`/api/mail/drafts/${draftId}`).catch(() => { }));
            }
            if (cleanupPromises.length > 0) {
                await Promise.allSettled(cleanupPromises);
            }
        }

        const curFolder = (currentFolderRef.current || '').toLowerCase();
        if (curFolder.startsWith('label-')) {
            const labelId = currentFolderRef.current.replace(/^label-/i, '');
            fetchLabelEmails(labelId, true, currentPageRef.current);
        } else if (curFolder === 'draft' || curFolder === 'drafts') {
            fetchEmails(currentFolderRef.current, true, currentPageRef.current);
        } else if (curFolder === 'sent') {
            fetchEmailsSilently('sent');
            if (inboxEmailObj) fetchEmailsSilently('inbox');
        } else if (curFolder === 'all-mail' || curFolder === 'allmail') {
            fetchEmailsSilently('all-mail');
        } else if (curFolder !== '') {
            fetchEmails(currentFolderRef.current, true, currentPageRef.current);
        }

        fetchEmailsSilently('drafts');
        fetchEmailsSilently('sent');
        if (inboxEmailObj) fetchEmailsSilently('inbox');
        if (curFolder !== 'all-mail' && curFolder !== 'allmail' && (pagesCache.current['all-mail'] || pagesCache.current['allmail'])) {
            fetchEmailsSilently('all-mail');
        }
    }, [fetchEmails, fetchEmailsSilently, fetchLabelEmails, invalidateCache, isEmailStarred, user?.email, updateSentEmailLabels, patchAllMailState, upsertIntoAllMailState]);

    const restoreComposeEditorFromSnapshot = useCallback((backendData = {}, snapshot = {}) => {
        const restoredTo = backendData.to || snapshot.to || '';
        const restoredCc = backendData.cc || snapshot.cc || '';
        const restoredBcc = backendData.bcc || snapshot.bcc || '';
        const restoredSubject = backendData.subject || snapshot.subject || '';
        const restoredBody = backendData.body || snapshot.body || '';
        const restoredReplyMode = backendData.replyMode || snapshot.replyMode || 'compose';
        const restoredAttachments = (backendData.attachments && backendData.attachments.length > 0)
            ? backendData.attachments
            : (snapshot.attachments || []);
        const restoredDraftId = backendData.draftId || snapshot.draftId || null;
        const restoredDraftUid = backendData.draftUid || snapshot.draftUid || null;
        const restoredInReplyTo = backendData.inReplyTo || snapshot.inReplyTo || undefined;
        const restoredReferences = backendData.references || snapshot.references || undefined;

        let handledInlineRestore = false;
        if (snapshot.editorType === 'inline' && typeof window !== 'undefined' && typeof CustomEvent === 'function') {
            const restoreEvent = new CustomEvent('bnx-restore-inline-reply', {
                detail: {
                    handled: false,
                    sourceEmailUid: backendData.sourceEmailUid || snapshot.sourceEmailUid || snapshot.originalEmail?.uid || null,
                    replyMode: restoredReplyMode === 'compose' ? 'reply' : restoredReplyMode,
                    to: restoredTo,
                    cc: restoredCc,
                    forwardTo: snapshot.forwardTo || restoredTo,
                    subject: restoredSubject,
                    body: restoredBody,
                    attachments: restoredAttachments,
                    draftId: restoredDraftId,
                    draftUid: restoredDraftUid,
                    inReplyTo: restoredInReplyTo || '',
                },
            });
            window.dispatchEvent(restoreEvent);
            handledInlineRestore = Boolean(restoreEvent.detail?.handled);
        }

        if (!handledInlineRestore && typeof openCompose === 'function') {
            openCompose({
                restorePending: true,
                mode: snapshot.mode || 'mail',
                replyTo: (restoredReplyMode === 'reply' || restoredReplyMode === 'replyAll')
                    ? (snapshot.replyTo || restoredTo)
                    : undefined,
                forward: restoredReplyMode === 'forward' ? (snapshot.forward || true) : undefined,
                to: restoredTo,
                cc: restoredCc,
                bcc: restoredBcc,
                subject: restoredSubject,
                body: restoredBody,
                quotedMessage: snapshot.quotedMessage || '',
                attachments: restoredAttachments,
                draftId: restoredDraftId,
                draftUid: restoredDraftUid,
                inReplyTo: restoredInReplyTo,
                references: restoredReferences,
                originalEmail: snapshot.originalEmail || undefined,
                isStarred: Boolean(backendData.isStarred || snapshot.isStarred),
            });
        }
    }, [openCompose]);

    const handleEmailSent = useCallback(async ({ draftId, draftUid, imapDraftUid, sentEmail, wasStarred, emailData, rawComposeSnapshot } = {}) => {
        const rawStatus = String(sentEmail?.status || '').toUpperCase();
        const sentUid = sentEmail?.uid !== undefined && sentEmail?.uid !== null
            ? String(sentEmail.uid)
            : (sentEmail?.sentUid !== undefined && sentEmail?.sentUid !== null
                ? String(sentEmail.sentUid)
                : (sentEmail?.id !== undefined && sentEmail?.id !== null && rawStatus !== 'PENDING_UNDO' ? String(sentEmail.id) : null));

        const isPendingUndo = Boolean(
            sentEmail?.isPendingUndo ||
            rawStatus === 'PENDING_UNDO' ||
            (Number(sentEmail?.delaySeconds) > 0 && sentEmail?.sendId) ||
            (sentEmail?.sendId && !sentUid)
        );

        if (!isPendingUndo) {
            await commitDeliveredEmailEffects({
                draftId,
                draftUid,
                imapDraftUid,
                sentEmail,
                wasStarred,
                emailData,
                runCleanup: true,
            });
            return;
        }

        const sendIdKey = String(sentEmail?.sendId || `pending_${Date.now()}`);
        const rawDelayMs = sentEmail?.expiresAt
            ? Math.max(0, Number(sentEmail.expiresAt) - Date.now())
            : ((Number(sentEmail?.delaySeconds) || DEFAULT_UNDO_SEND_DELAY_SECONDS) * 1000);

        const prevEntry = deferredSendTimersRef.current.get(sendIdKey);
        if (prevEntry) {
            if (prevEntry.cleanupTimer) clearTimeout(prevEntry.cleanupTimer);
            if (prevEntry.refreshTimer) clearTimeout(prevEntry.refreshTimer);
        }

        let finalized = false;
        const pollUntilDelivered = async (attempt = 0) => {
            if (isSessionInvalidated() || finalized) {
                deferredSendTimersRef.current.delete(sendIdKey);
                return;
            }
            if (!deferredSendTimersRef.current.has(sendIdKey)) {
                return;
            }
            try {
                const pendingRes = await mailAPI.getPendingEmail(sendIdKey);
                const pendingPayload = pendingRes?.data?.data || pendingRes?.data || {};
                const st = String(pendingPayload.status || '').toUpperCase();
                if (st === 'CANCELLED') {
                    deferredSendTimersRef.current.delete(sendIdKey);
                    return;
                }
                if ((st === 'PENDING_UNDO' || st === 'SENDING') && attempt < 30) {
                    const retryDelay = st === 'PENDING_UNDO' ? 1200 : 1500;
                    const retryTimer = setTimeout(() => pollUntilDelivered(attempt + 1), retryDelay);
                    const existing = deferredSendTimersRef.current.get(sendIdKey) || {};
                    deferredSendTimersRef.current.set(sendIdKey, { ...existing, cleanupTimer: retryTimer });
                    return;
                }
                if (st === 'FAILED') {
                    deferredSendTimersRef.current.delete(sendIdKey);
                    const pendingItem = (pendingUndoSendsRef.current || []).find((p) => String(p.sendId) === sendIdKey);
                    const nextPending = (pendingUndoSendsRef.current || []).filter((p) => String(p.sendId) !== sendIdKey);
                    pendingUndoSendsRef.current = nextPending;
                    setPendingUndoSends(nextPending);
                    setViewedSentEmail((prev) => (prev?.sendId === sendIdKey ? null : prev));
                    toast.error(pendingPayload.errorMessage || 'Failed to deliver email', { id: 'send-email-toast' });
                    restoreComposeEditorFromSnapshot(
                        pendingPayload,
                        rawComposeSnapshot || pendingItem?.rawComposeSnapshot || {
                            editorType: 'floating',
                            ...(emailData || {}),
                            draftId,
                            draftUid,
                        }
                    );
                    return;
                }
                if (st !== 'SENT') {
                    // Never treat an unconfirmed/queued state as completed delivery after polling exhaustion
                    deferredSendTimersRef.current.delete(sendIdKey);
                    return;
                }
                finalized = true;
                deferredSendTimersRef.current.delete(sendIdKey);
                const mergedSentEmail = {
                    ...(sentEmail || {}),
                    ...pendingPayload,
                    uid: pendingPayload.sentUid || sentEmail?.uid || null,
                    sentUid: pendingPayload.sentUid || sentEmail?.sentUid || null,
                    status: 'SENT',
                };
                setViewedSentEmail((prev) => {
                    if (!prev || prev.sendId !== sendIdKey) return prev;
                    return formatPendingEmailForDetails(
                        {
                            sendId: sendIdKey,
                            status: 'SENT',
                            sentUid: mergedSentEmail.sentUid,
                            sentAt: mergedSentEmail.sentAt,
                            emailData: { ...(emailData || {}), ...mergedSentEmail },
                        },
                        user
                    );
                });
                await commitDeliveredEmailEffects({
                    draftId,
                    draftUid,
                    imapDraftUid,
                    sentEmail: mergedSentEmail,
                    wasStarred,
                    emailData,
                    runCleanup: true,
                });
            } catch {
                if (attempt < 4 && deferredSendTimersRef.current.has(sendIdKey)) {
                    const retryTimer = setTimeout(() => pollUntilDelivered(attempt + 1), 1500);
                    const existing = deferredSendTimersRef.current.get(sendIdKey) || {};
                    deferredSendTimersRef.current.set(sendIdKey, { ...existing, cleanupTimer: retryTimer });
                    return;
                }
                deferredSendTimersRef.current.delete(sendIdKey);
            }
        };

        const cleanupTimer = setTimeout(() => {
            pollUntilDelivered(0);
        }, rawDelayMs + 700);

        deferredSendTimersRef.current.set(sendIdKey, { cleanupTimer, refreshTimer: null });
    }, [commitDeliveredEmailEffects, restoreComposeEditorFromSnapshot, user]);

const updateDraftInState = useCallback((targetId, updatedFields) => {
    if (!targetId) return;
    const strTargetId = String(targetId);

    const applyDraftFields = (email) => {
        const isStarred = Boolean(email.starred || email.isStarred);
        return {
            ...email,
            ...updatedFields,
            uid: email.uid,
            id: email.id,
            folderName: 'Drafts',
            isDraft: true,
            draft: true,
            starred: isStarred,
            isStarred,
            labels: email.labels,
        };
    };

    // 1. Immutably update the active emails array for matching draft ID
    let foundInActive = false;
    setEmails(prevEmails => {
        if (!Array.isArray(prevEmails)) return prevEmails;
        const mapped = prevEmails.map(email => {
            const emailUid = email.uid !== undefined && email.uid !== null ? String(email.uid) : null;
            const emailId = email.id !== undefined && email.id !== null ? String(email.id) : null;
            if (emailUid === strTargetId || emailId === strTargetId) {
                foundInActive = true;
                return applyDraftFields(email);
            }
            return email;
        });
        emailsRef.current = mapped;
        return mapped;
    });

    // 2. Immutably update cached pages across draft and All Mail folders
    ['draft', 'drafts', 'all-mail', 'allmail'].forEach(folderKey => {
        const folderCache = pagesCache.current[folderKey];
        if (folderCache) {
            Object.keys(folderCache).forEach(pageKey => {
                if (Array.isArray(folderCache[pageKey])) {
                    folderCache[pageKey] = folderCache[pageKey].map(email => {
                        const emailUid = email.uid !== undefined && email.uid !== null ? String(email.uid) : null;
                        const emailId = email.id !== undefined && email.id !== null ? String(email.id) : null;
                        if (emailUid === strTargetId || emailId === strTargetId) {
                            return applyDraftFields(email);
                        }
                        return email;
                    });
                }
            });
        }
    });

    // If newly saved draft wasn't in All Mail yet, upsert it cleanly
    const draftCopy = {
        uid: targetId,
        id: targetId,
        from: user?.email || '',
        senderEmail: user?.email || '',
        ...updatedFields,
        folderName: 'Drafts',
        isDraft: true,
        draft: true,
        isRead: true,
        read: true,
        date: updatedFields?.date || new Date().toISOString()
    };
    const curLower = currentFolderRef.current?.toLowerCase() || '';
    const allMailExists = Boolean(
        pagesCache.current['all-mail']?.[1]?.some(m => String(m.uid ?? m.id) === strTargetId) ||
        pagesCache.current['allmail']?.[1]?.some(m => String(m.uid ?? m.id) === strTargetId)
    );
    if (!allMailExists || ((curLower === 'all-mail' || curLower === 'allmail') && !foundInActive)) {
        upsertIntoAllMailState(draftCopy);
    }
}, [user?.email, upsertIntoAllMailState]);

const updateDraftUidInState = useCallback((oldTargetId, newUid) => {
    if (!oldTargetId || !newUid) return;
    const strOld = String(oldTargetId);
    const strNew = String(newUid);

    // Check if old draft was starred
    const currentSet = getStoredStarredIds(user?.email);
    const wasStarred = isEmailStarred(strOld, 'draft') ||
        currentSet.has(`draft:${strOld}`) ||
        currentSet.has(`drafts:${strOld}`) ||
        currentSet.has(strOld);

    let updatedDraftObj = null;

    setEmails(prev => prev.map(m => {
        const mUid = m.uid !== undefined && m.uid !== null ? String(m.uid) : null;
        const mId = m.id !== undefined && m.id !== null ? String(m.id) : null;
        if (mUid === strOld || mId === strOld) {
            const updated = {
                ...m,
                uid: newUid,
                id: newUid,
                folderName: 'Drafts',
                isDraft: true,
                draft: true,
                starred: wasStarred ? true : m.starred,
                isStarred: wasStarred ? true : m.isStarred
            };
            updatedDraftObj = updated;
            return updated;
        }
        return m;
    }));

    try {
        const migrateOverride = (key) => {
            const stored = localStorage.getItem(key);
            if (stored) {
                const overrides = JSON.parse(stored);
                if (overrides[strOld] !== undefined || overrides[`draft:${strOld}`] !== undefined) {
                    const val = overrides[strOld] ?? overrides[`draft:${strOld}`];
                    overrides[strNew] = val;
                    overrides[`draft:${strNew}`] = val;
                    delete overrides[strOld];
                    delete overrides[`draft:${strOld}`];
                    localStorage.setItem(key, JSON.stringify(overrides));
                }
            }
        };
        migrateOverride('bnx_draft_star_overrides');
        if (user?.email) {
            migrateOverride(getUserKey('bnx_draft_star_overrides', user.email));
        }
    } catch (e) { }

    // Migrate starred IDs and stored full email data if the draft was starred
    if (wasStarred) {
        const nextSet = new Set(currentSet);
        nextSet.delete(strOld);
        nextSet.delete(`draft:${strOld}`);
        nextSet.delete(`drafts:${strOld}`);
        nextSet.add(`draft:${strNew}`);
        saveStoredStarredIds(nextSet, user?.email);
        setStarredIds(nextSet);
        starredIdsRef.current = nextSet;

        const existingMap = getStoredStarredEmailsMap(user?.email);
        const savedEmail = updatedDraftObj || existingMap.get(`draft:${strOld}`) || existingMap.get(strOld);
        if (savedEmail) {
            saveStoredStarredEmail({
                ...savedEmail,
                uid: strNew,
                id: strNew,
                folderName: 'Drafts',
                isDraft: true,
                draft: true,
                starred: true,
                isStarred: true
            }, user?.email, 'draft');
        }

        removeStoredStarredEmail(strOld, user?.email, 'draft');

        const updatedDraftObj = {
            uid: strNew,
            id: strNew,
            folderName: 'Drafts',
            isDraft: true,
            draft: true,
            starred: true,
            isStarred: true
        };
        saveStoredStarredEmail(updatedDraftObj, user?.email, 'draft');

        if (pagesCache.current['starred']) {
            Object.keys(pagesCache.current['starred']).forEach(pageKey => {
                if (Array.isArray(pagesCache.current['starred'][pageKey])) {
                    pagesCache.current['starred'][pageKey] = pagesCache.current['starred'][pageKey].map(m => {
                        const mUid = m.uid !== undefined && m.uid !== null ? String(m.uid) : null;
                        const mId = m.id !== undefined && m.id !== null ? String(m.id) : null;
                        if (mUid === strOld || mId === strOld) {
                            return {
                                ...m,
                                uid: newUid,
                                id: newUid,
                                folderName: 'Drafts',
                                isDraft: true,
                                draft: true,
                                starred: true,
                                isStarred: true
                            };
                        }
                        return m;
                    });
                }
            });
        }

        mailAPI.toggleStar(strNew, 'Drafts').catch(err => {
            console.warn('[Star] Failed to sync updated draft UID to backend:', err?.message || err);
        });
    }

    ['draft', 'drafts', 'starred'].forEach(folderKey => {
        const folderCache = pagesCache.current[folderKey];
        if (folderCache) {
            Object.keys(folderCache).forEach(pageKey => {
                if (Array.isArray(folderCache[pageKey])) {
                    folderCache[pageKey] = folderCache[pageKey].map(m => {
                        const mUid = m.uid !== undefined && m.uid !== null ? String(m.uid) : null;
                        const mId = m.id !== undefined && m.id !== null ? String(m.id) : null;
                        if (mUid === strOld || mId === strOld) {
                            return {
                                ...m,
                                uid: newUid,
                                id: newUid,
                                folderName: 'Drafts',
                                isDraft: true,
                                draft: true,
                                starred: wasStarred ? true : m.starred,
                                isStarred: wasStarred ? true : m.isStarred
                            };
                        }
                        return m;
                    });
                }
            });
        }
    });
}, [user?.email, isEmailStarred]);

const getFolderEmails = useCallback((folder) => {
    let folderKey = (folder || currentFolderRef.current || 'inbox').toLowerCase();
    if (folderKey === 'drafts') folderKey = 'draft';
    if (folderKey === 'allmail') folderKey = 'all-mail';
    const list = [];
    const seenUids = new Set();

    const currentNormalized = (currentFolderRef.current || '').toLowerCase();
    const isCurrent = currentNormalized === folderKey ||
        (folderKey === 'draft' && currentNormalized === 'drafts') ||
        (folderKey === 'all-mail' && currentNormalized === 'allmail');

    if (isCurrent && Array.isArray(emails)) {
        emails.forEach(e => {
            const uidStr = String(e.uid ?? e.id ?? '');
            if (uidStr && !seenUids.has(uidStr)) {
                seenUids.add(uidStr);
                list.push(e);
            }
        });
    }

    const keysToCheck = [folderKey];
    if (folderKey === 'draft') keysToCheck.push('drafts');
    if (folderKey === 'all-mail') keysToCheck.push('allmail');

    keysToCheck.forEach(k => {
        if (pagesCache.current[k]) {
            Object.values(pagesCache.current[k]).forEach(pageList => {
                if (Array.isArray(pageList)) {
                    pageList.forEach(e => {
                        const uidStr = String(e.uid ?? e.id ?? '');
                        if (uidStr && !seenUids.has(uidStr)) {
                            seenUids.add(uidStr);
                            list.push(e);
                        }
                    });
                }
            });
        }
    });
    return list;
}, [emails]);

/* ---------------- UNDO SEND SYSTEM ---------------- */
const [pendingUndoSends, setPendingUndoSends] = useState([]);
const [viewedSentEmail, setViewedSentEmail] = useState(null);
const pendingUndoSendsRef = useRef([]);
const undoInFlightRef = useRef(new Set());
const deferredSendTimersRef = useRef(new Map());

// Keep pendingUndoSend pointing to the most recent pending email for backwards compatibility
const pendingUndoSend = pendingUndoSends[pendingUndoSends.length - 1] || null;

const openComposeRef = useRef(openCompose);
useEffect(() => {
    openComposeRef.current = openCompose;
}, [openCompose]);

const openViewSentMessage = useCallback(async (item) => {
    if (!item) return;
    const previewEmail = formatPendingEmailForDetails(item, user);
    setViewedSentEmail(previewEmail);

    const targetSendId = item?.sendId || item?.sentUid || null;
    if (!targetSendId) return;
    try {
        const res = await mailAPI.getPendingEmail(targetSendId);
        const latest = res?.data?.data || res?.data || null;
        if (!latest || typeof latest !== 'object') return;
        const nextStatus = String(latest.status || '').toUpperCase();
        if (nextStatus === 'CANCELLED') return;

        let deliveredEmailDetails = null;
        if (nextStatus === 'SENT' && latest.sentUid) {
            try {
                const sentRes = await mailAPI.getEmail(latest.sentUid);
                if (sentRes?.data?.success && sentRes?.data?.data) {
                    deliveredEmailDetails = sentRes.data.data;
                }
            } catch {
                // Keep pending record payload cleanly if IMAP fetch is unavailable
            }
        }

        setViewedSentEmail((prev) => {
            if (!prev || (prev.sendId !== targetSendId && prev.uid !== targetSendId)) return prev;
            const formatted = formatPendingEmailForDetails(
                {
                    ...item,
                    ...latest,
                    emailData: {
                        ...(item.emailData || {}),
                        ...latest,
                        ...(deliveredEmailDetails || {}),
                    },
                },
                user
            );
            if (nextStatus === 'SENT' && latest.sentUid && deliveredEmailDetails) {
                return {
                    ...formatted,
                    uid: latest.sentUid,
                    id: latest.sentUid,
                    folderName: 'Sent',
                    isPendingPreview: false,
                    pendingStatus: 'SENT',
                };
            }
            return formatted;
        });
    } catch {
        // Keep optimistic preview if query fails
    }
}, [user]);

const closeViewSentMessage = useCallback(() => {
    setViewedSentEmail(null);
}, []);

const startUndoSend = useCallback((details) => {
    if (!details || !details.sendId) return;
    const now = Date.now();
    const delaySeconds = Number(details.delaySeconds) > 0 ? Number(details.delaySeconds) : DEFAULT_UNDO_SEND_DELAY_SECONDS;
    const parsedExpires = details.expiresAt ? Number(details.expiresAt) : NaN;
    const rawDurationMs = Number.isFinite(parsedExpires) ? (parsedExpires - now) : (delaySeconds * 1000);
    const boundedDurationMs = Math.max(1000, Math.min(delaySeconds * 1000 + 250, rawDurationMs));
    const clientDeadlineMs = now + boundedDurationMs;
    const expiresAt = Number.isFinite(parsedExpires) ? parsedExpires : clientDeadlineMs;

    const newPending = {
        sendId: details.sendId,
        delaySeconds,
        expiresAt,
        clientDeadlineMs,
        emailData: details.emailData || {},
        rawComposeSnapshot: details.rawComposeSnapshot || null
    };

    const nextList = [
        ...(pendingUndoSendsRef.current || []).filter(p => p.sendId !== newPending.sendId),
        newPending
    ];
    pendingUndoSendsRef.current = nextList;
    setPendingUndoSends(nextList);
}, []);

const handleDismissUndoSend = useCallback((sendId) => {
    const nextList = sendId
        ? (pendingUndoSendsRef.current || []).filter(p => p.sendId !== sendId)
        : [];
    pendingUndoSendsRef.current = nextList;
    setPendingUndoSends(nextList);
}, []);

const handleUndoSend = useCallback(async (sendId) => {
    const list = pendingUndoSendsRef.current || [];
    const targetItem = sendId
        ? list.find(p => p.sendId === sendId)
        : list[list.length - 1];
    const targetSendId = targetItem?.sendId || sendId;
    if (!targetSendId) return;

    if (undoInFlightRef.current.has(targetSendId)) {
        return;
    }

    undoInFlightRef.current.add(targetSendId);

    try {
        const res = await mailAPI.undoSend(targetSendId);
        if (res.data?.success) {
            const deferredEntry = deferredSendTimersRef.current.get(String(targetSendId));
            if (deferredEntry) {
                if (deferredEntry.cleanupTimer) clearTimeout(deferredEntry.cleanupTimer);
                if (deferredEntry.refreshTimer) clearTimeout(deferredEntry.refreshTimer);
                deferredSendTimersRef.current.delete(String(targetSendId));
            }
            handleDismissUndoSend(targetSendId);
            setViewedSentEmail((prev) => (prev?.sendId === targetSendId ? null : prev));
            toast.success('Sending cancelled', { duration: 3000 });

            const backendData = res.data.data || {};
            const snapshot = targetItem?.rawComposeSnapshot || {};
            restoreComposeEditorFromSnapshot(backendData, snapshot);
        } else {
            const rawMsg = res.data?.message || '';
            const friendlyMsg = /pending email not found/i.test(rawMsg)
                ? 'Unable to cancel — the email has already been sent or the Undo window expired.'
                : (rawMsg || 'Message could not be cancelled.');
            toast.error(friendlyMsg, { duration: 4000 });
            handleDismissUndoSend(targetSendId);
        }
    } catch (err) {
        console.error('Failed to undo send:', err);
        const rawErr = err.response?.data?.message || err.message || '';
        const friendlyErr =
            err.response?.status === 404 || /pending email not found/i.test(rawErr)
                ? 'Unable to cancel — the email has already been sent or the Undo window expired.'
                : (rawErr || 'Unable to cancel sending. Please check your connection.');
        toast.error(friendlyErr, { duration: 4000 });
        handleDismissUndoSend(targetSendId);
    } finally {
        undoInFlightRef.current.delete(targetSendId);
    }
}, [openCompose, handleDismissUndoSend]);

// Rehydrate active server-side pending deliveries after page reload without duplicating delivery
useEffect(() => {
    try {
        sessionStorage.removeItem('bnx_pending_undo_sends');
        sessionStorage.removeItem('bnx_pending_undo_send');
        localStorage.removeItem('bnx_pending_undo_sends');
        localStorage.removeItem('bnx_pending_undo_send');
    } catch (e) { }

    let cancelled = false;
    if (user?.email && !isSessionInvalidated()) {
        mailAPI.getActivePendingEmails()
            .then((res) => {
                if (cancelled) return;
                const items = res?.data?.data;
                if (!Array.isArray(items) || items.length === 0) return;
                items.forEach((p) => {
                    if (!p || !p.sendId || String(p.status || '').toUpperCase() !== 'PENDING_UNDO') return;
                    const parsedExp = p.expiresAt ? Date.parse(p.expiresAt) : NaN;
                    const remainingSec = Number(p.remainingSeconds) > 0
                        ? Number(p.remainingSeconds)
                        : (Number.isFinite(parsedExp) ? Math.max(0, Math.ceil((parsedExp - Date.now()) / 1000)) : 0);
                    if (remainingSec <= 0) return;

                    const expiresAtMs = Number.isFinite(parsedExp) ? parsedExp : (Date.now() + remainingSec * 1000);
                    const emailDataPayload = {
                        from: p.fromEmail || user.email,
                        senderEmail: p.fromEmail || user.email,
                        senderName: user?.name || (user.email ? user.email.split('@')[0] : ''),
                        to: p.to || '',
                        recipientEmail: p.to || '',
                        cc: p.cc || '',
                        bcc: p.bcc || '',
                        subject: p.subject || '',
                        body: p.body || '',
                        htmlBody: p.body || '',
                        isHtml: p.isHtml !== false,
                        attachments: Array.isArray(p.attachments) ? p.attachments : [],
                        inReplyTo: p.inReplyTo,
                        references: p.references,
                    };
                    startUndoSend({
                        sendId: p.sendId,
                        expiresAt: expiresAtMs,
                        delaySeconds: remainingSec,
                        emailData: emailDataPayload,
                        rawComposeSnapshot: {
                            editorType: 'floating',
                            replyMode: p.replyMode || 'compose',
                            to: p.to || '',
                            cc: p.cc || '',
                            bcc: p.bcc || '',
                            subject: p.subject || '',
                            body: p.body || '',
                            attachments: Array.isArray(p.attachments) ? p.attachments : [],
                            draftId: p.draftId || null,
                            draftUid: p.draftUid || null,
                            inReplyTo: p.inReplyTo,
                            references: p.references,
                            sourceEmailUid: p.sourceEmailUid || null,
                            sourceFolder: p.sourceFolder || null,
                            mode: 'mail',
                        },
                    });
                    handleEmailSent({
                        draftId: p.draftId || null,
                        draftUid: p.draftUid || null,
                        sentEmail: {
                            sendId: p.sendId,
                            status: 'PENDING_UNDO',
                            expiresAt: expiresAtMs,
                            delaySeconds: remainingSec,
                            isPendingUndo: true,
                        },
                        wasStarred: Boolean(p.isStarred),
                        emailData: emailDataPayload,
                    });
                });
            })
            .catch(() => { });
    }

    return () => {
        cancelled = true;
        deferredSendTimersRef.current.forEach((entry) => {
            if (entry?.cleanupTimer) clearTimeout(entry.cleanupTimer);
            if (entry?.refreshTimer) clearTimeout(entry.refreshTimer);
        });
        deferredSendTimersRef.current.clear();
    };
}, [user?.email, startUndoSend, handleEmailSent]);

return (
    <MailContext.Provider value={{
        emails,
        getFolderEmails,
        loading,
        fetchError,
        isRefreshing,
        currentFolder,
        setCurrentFolder,
        unreadCounts,
        labels,
        fetchEmails,
        fetchEmailsSilently,
        refreshEmails,
        invalidateCache,
        fetchLabels,
        fetchLabelEmails,
        handleToggleStar,
        isEmailStarred,
        starredIds,
        handleToggleImportant,
        isEmailImportant,
        isEmailImportantEligible,
        importantIds,
        recordEmailOpen,
        pinnedIds,
        isEmailPinned,
        handleTogglePin,
        handlePinEmails,
        handleUnpinEmails,
        handleMarkRead,
        handleMarkUnread,
        isEmailRead,
        totalEmails,
        setTotalEmails,
        currentPage,
        handlePageChange,
        handleMoveToTrash,
        handleDeletePermanently,
        handleSnooze,
        handleUnsnooze,
        handleCreateLabel,
        handleUpdateLabel,
        handleApplyLabel,
        handleRemoveLabel,
        handleArchive,
        handleUnarchive,
        handleMarkSpam,
        handleRestoreSpam,
        handleRestore,
        handleUnsubscribe,
        handleDeleteLabel,
        handleEmailSent,
        composeWindows,
        closeComposeWindow,
        isComposeOpen: composeWindows.length > 0 || isComposeOpen,
        setIsComposeOpen,
        isComposeMinimized,
        setIsComposeMinimized,
        isComposeMaximized,
        setIsComposeMaximized,
        composeData: composeWindows.length > 0 ? composeWindows[composeWindows.length - 1].data : composeData,
        setComposeData,
        openCompose,
        closeCompose,
        dateFilter,
        setDateFilter,
        customDateRange,
        setCustomDateRange,
        resetDateFilter,
        matchesDateFilter,
        updateDraftInState,
        updateDraftUidInState,
        pendingUndoDelete,
        handleUndoDelete,
        handleDismissUndo,
        commitPendingDelete,
        pendingUndoSend,
        pendingUndoSends,
        viewedSentEmail,
        openViewSentMessage,
        closeViewSentMessage,
        startUndoSend,
        handleUndoSend,
        handleDismissUndoSend
    }}>
        {children}
        <UndoDeleteToast
            pending={pendingUndoDelete}
            onUndo={handleUndoDelete}
            onDismiss={handleDismissUndo}
        />
        <UndoSendToast
            pending={pendingUndoSends}
            onUndo={handleUndoSend}
            onViewMessage={openViewSentMessage}
            onDismiss={handleDismissUndoSend}
        />
    </MailContext.Provider>
);
};

export default MailProvider;
export const useMail = () => {
    const context = useContext(MailContext);
    if (!context) {
        return {
            emails: [],
            getFolderEmails: () => [],
            loading: false,
            fetchError: null,
            isRefreshing: false,
            labels: [],
            unreadCounts: { inbox: 0, unread: 0, spam: 0, trash: 0 },
            totalEmails: 0,
            currentPage: 1,
            fetchEmails: async () => { },
            fetchEmailsSilently: async () => { },
            refreshEmails: async () => { },
            fetchLabelEmails: async () => { },
            handleToggleStar: async () => { },
            isEmailStarred: () => false,
            starredIds: new Set(),
            handleToggleImportant: async () => false,
            isEmailImportant: () => false,
            isEmailImportantEligible: () => false,
            importantIds: new Set(),
            recordEmailOpen: () => null,
            pinnedIds: new Set(),
            isEmailPinned: () => false,
            handleTogglePin: () => false,
            handlePinEmails: () => { },
            handleUnpinEmails: () => { },
            handleMoveToTrash: async () => { },
            handleDeletePermanently: async () => { },
            handleArchive: async () => { },
            handleUnarchive: async () => { },
            handleSnooze: async () => { },
            handleUnsnooze: async () => { },
            handleApplyLabel: async () => { },
            handleRemoveLabel: async () => { },
            handleCreateLabel: async () => { },
            handleUpdateLabel: async () => { },
            handleDeleteLabel: async () => { },
            handleMarkRead: async () => { },
            handleMarkUnread: async () => { },
            isEmailRead: () => false,
            handleMarkSpam: async () => { },
            handleRestoreSpam: async () => { },
            handleRestore: async () => { },
            handleUnsubscribe: async () => { },
            composeWindows: [],
            closeComposeWindow: () => { },
            openCompose: () => { },
            closeCompose: () => { },
            isComposeOpen: false,
            composeData: null,
            handleEmailSent: () => { },
            invalidateCache: () => { },
            handlePageChange: () => { },
            dateFilter: "ALL",
            setDateFilter: () => { },
            customDateRange: null,
            setCustomDateRange: () => { },
            resetDateFilter: () => { },
            matchesDateFilter: () => true,
            updateDraftInState: () => { },
            updateDraftUidInState: () => { },
            startUndoSend: () => { },
            handleUndoSend: () => { },
            handleDismissUndoSend: () => { },
            pendingUndoSend: null,
            pendingUndoSends: [],
            viewedSentEmail: null,
            openViewSentMessage: () => { },
            closeViewSentMessage: () => { },
        };
    }
    return context;
};

