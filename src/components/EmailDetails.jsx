import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import ReactQuill, { Quill } from "react-quill";
import "react-quill/dist/quill.snow.css";
import "../utils/quillPatch";
import FontSizeDropdown from "./FontSizeDropdown";
import {
  getAvailableLabelAsOptions,
  findSystemLabelDefinition,
  isLabelAsOptionVisibleInFolder,
  matchesLabelIdentity,
  resolveViewFolderForVisibility,
} from "../utils/labelPreferences";
import { getFullLabelPath } from "../utils/labelHierarchy";
import {
  isEligibleForImportantOption,
  buildAccountAddressSet,
  isOutgoingEmailForImportant,
  getNormalizedMessageId,
} from "../utils/importantStorage";
import { computeEmailDetailsPagination } from "../utils/paginationSelection";

const Size = Quill.import('attributors/style/size');
Size.whitelist = [
  'small', 'normal', 'large', 'big', 'huge',
  '10px', '12px', '14px', '16px', '18px', '20px', '24px', '32px'
];
Quill.register(Size, true);
import { 
  MdArchive, 
  MdUnarchive, 
  MdDelete, 
  MdStar, 
  MdAccessTime, 
  MdLabel, 
  MdReply, 
  MdReplyAll,
  MdForward,
  MdStarBorder,
  MdLabelImportant,
  MdLabelImportantOutline,
  MdFileDownload,
  MdRemoveRedEye,
  MdClose,
  MdWbSunny, 
  MdNightsStay, 
  MdToday, 
  MdEvent, 
  MdUpdate, 
  MdDateRange,
  MdChevronLeft,
  MdChevronRight,
  MdOpenInFull,
  MdCloseFullscreen,
  MdPrint,
  MdMarkEmailUnread,
  MdBlock,
  MdAdd,
  MdReport,
  MdArrowDropDown,
  MdFormatSize,
  MdAutoAwesome,
  MdAttachFile,
  MdLink,
  MdSentimentSatisfiedAlt,
  MdCloudQueue,
  MdImage,
  MdLock,
  MdEditDocument,
  MdCheck,
  MdAlarmOff,
  MdMoreVert,
  MdOutlineAddReaction,
  MdOpenInNew,
  MdPersonOutline
} from "react-icons/md";
import { useMail } from "../context/MailContext";
import { useNotificationPreferences } from "../context/NotificationPreferenceContext";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useTranslation } from "../context/LanguageContext";
import { api, mailAPI, reportAPI, blockedContactsAPI, readReceiptAPI, userAPI, connectionAPI } from "../services/api";
import { isBusinessAccount } from "../utils/accountUtils";
import toast from "react-hot-toast";
import logo from "../assets/bnx-remove.png";
import html2pdf from "html2pdf.js";
import { sanitizeAndTargetEmailLinks, linkifyPlainText, isHtmlContentString } from "../utils/htmlUtils";
import RecipientAutocomplete from "./RecipientAutocomplete";
import UserAvatar from "./UserAvatar";
import {
  doesUserMatchEmail,
  fetchDeduplicatedUserAvatar,
  getCachedAvatar,
  seedAvatarCache,
} from "../utils/profileAvatarCache";
import {
  formatRecipientsDisplay,
  formatRecipientGroupDisplay,
  getRecipientFullTooltip,
  getParsedRecipientGroups,
  getStoredContacts,
  fetchAndSyncContacts,
  filterRecipientSuggestions,
  mergeRecipientSuggestions,
  parseRecipientChips,
  isValidEmailAddress,
  isValidRecipientEntry,
  extractCleanEmail,
  splitAddresses,
  normalizeRecipientList,
  recordSentRecipient,
  filterOutExistingRecipients,
  resolveEffectiveRecipientList,
} from "../utils/recipientSuggestions";
import { computeRecipientDetailsPosition } from "../utils/recipientDetailsPosition";
import { computeMoreOptionsPosition } from "../utils/moreOptionsPosition";
import {
  storeInMemoryFile,
  getInMemoryFile,
  saveDraftAttachments,
  removeDraftAttachmentFromStorage,
  clearDraftAttachments,
  formatFileSize,
} from "../utils/draftAttachmentStorage";
import {
  getMimeType,
  isImageFileName,
  isVideoFileName,
  prepareUploadFile,
  isDuplicateAttachment,
  uploadDraftAttachmentWithRecovery,
  clampDraftSubject,
  formatUploadErrorMessage,
  getForwardableAttachmentNames,
  fetchOriginalAttachmentFile,
  resolveEmailFolderForAttachment,
  buildCleanAttachmentsPayload,
  hasIncompleteOrMissingServerPath,
  validateAttachmentFiles,
  validateSingleAttachmentFile,
} from "../utils/forwardAttachments";
import {
  getSnoozeOptions as getStorageSnoozeOptions,
  formatSnoozeSchedule,
  getLocalDatetimeInputString,
  parseLocalDatetimeString,
} from "../utils/snoozeStorage";
import { attachLinkValidation } from "../utils/quillPatch";
import { validateAndNormalizeUrl } from "../utils/urlValidator";
import { attachQuillAutoCorrect } from "../utils/autoCorrect";
import {
  UNDO_SEND_SETTINGS_EVENT,
  DEFAULT_UNDO_SEND_DELAY_SECONDS,
  resolveAccountScopeEmail,
  getUndoSendStorageKey,
  getStoredUndoSendDelay,
  saveStoredUndoSendDelay,
  extractUndoSendDelayFromResponse,
  resolveUndoSendMetadata,
  buildUndoSendRequestMeta,
} from "../utils/undoSendSettings";

const getFileIcon = (fileName) => {
  const ext = fileName.split('.').pop().toLowerCase();
  switch (ext) {
    case 'pdf':
      return { icon: '📄', color: '#ea4335', name: 'PDF' };
    case 'doc':
    case 'docx':
      return { icon: '📝', color: '#1a73e8', name: 'Word' };
    case 'xls':
    case 'xlsx':
      return { icon: '📊', color: '#1e8e3e', name: 'Excel' };
    case 'ppt':
    case 'pptx':
      return { icon: '📈', color: '#f86734', name: 'PowerPoint' };
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'webp':
    case 'svg':
      return { icon: '🖼️', color: '#12a4b4', name: 'Image' };
    case 'zip':
    case 'rar':
    case '7z':
    case 'tar':
    case 'gz':
      return { icon: '📦', color: '#e37400', name: 'Archive' };
    case 'mp3':
    case 'wav':
    case 'ogg':
      return { icon: '🎵', color: '#aa00ff', name: 'Audio' };
    case 'mp4':
    case 'avi':
    case 'mov':
    case 'mkv':
    case 'webm':
    case 'm4v':
    case '3gp':
    case 'wmv':
    case 'flv':
    case 'ogv':
      return { icon: '🎥', color: '#d500f9', name: 'Video' };
    default:
      return { icon: '📎', color: '#5f6368', name: 'File' };
  }
};

const EmailDetails = ({
  visibilityFolder = null,
  email,
  onBack,
  onReply,
  onForward,
  onDelete,
  onStar,
  onArchive,
  onUnarchive,
  onSnooze,
  onUnsnooze,
  onApplyLabel,
  onRemoveLabel,
  handleRemoveLabel: propHandleRemoveLabel,
  onClose,
  isArchiveFolder = false,
  isTrash = false,
  isScheduled = false,
  isSpam = false,
  onRestore,
  emailList = [],
  onNavigate,
}) => {
  const { theme, readingPaneMode, emailsPerPage, sidebarPreferences, customLabelPreferences, labelPrefsVersion } = useTheme();
  const { sentNotifications } = useNotificationPreferences();
  const { user } = useAuth();
  const { t } = useTranslation();
  const { openCompose, labels, fetchLabels, handleRemoveLabel, handleCreateLabel, fetchEmails, currentFolder, totalEmails, currentPage, handlePageChange, dateFilter, handleMarkRead, handleMarkUnread, handleEmailSent, handleApplyLabel, handleSnooze: contextHandleSnooze, handleUnsnooze: contextHandleUnsnooze, isEmailStarred, handleToggleStar, isEmailImportant, isEmailImportantEligible, handleToggleImportant, handleMarkSpam, handleRestoreSpam, startUndoSend } = useMail();
  const pendingPageNavRef = useRef(null);

  useEffect(() => {
    const pending = pendingPageNavRef.current;
    if (!pending) return;
    if (Number(currentPage) !== pending.targetPage) return;
    if (!Array.isArray(emailList) || emailList.length === 0) return;
    const isStillOldPage = emailList.some(
      (e) => String(e.uid ?? e.id) === String(email?.uid ?? email?.id)
    );
    if (isStillOldPage) return;
    pendingPageNavRef.current = null;
    const targetEmail = pending.direction === 'prev'
      ? emailList[emailList.length - 1]
      : emailList[0];
    if (targetEmail) {
      if (!targetEmail.isRead && !targetEmail.read) {
        handleMarkRead?.(targetEmail.uid ?? targetEmail.id, true, targetEmail);
      }
      onNavigate?.(targetEmail);
    }
  }, [currentPage, emailList, email?.uid, email?.id, handleMarkRead, onNavigate]);

  const [prefsTick, setPrefsTick] = useState(0);
  useEffect(() => {
    const onPrefsChanged = () => setPrefsTick((tick) => tick + 1);
    window.addEventListener("bnx-label-prefs-changed", onPrefsChanged);
    window.addEventListener("storage", onPrefsChanged);
    return () => {
      window.removeEventListener("bnx-label-prefs-changed", onPrefsChanged);
      window.removeEventListener("storage", onPrefsChanged);
    };
  }, []);

  const availableLabelOptions = useMemo(() => {
    return getAvailableLabelAsOptions(labels, sidebarPreferences, customLabelPreferences);
  }, [labels, sidebarPreferences, customLabelPreferences, labelPrefsVersion, prefsTick]);

  const activeVisibilityFolder = resolveViewFolderForVisibility({
    visibilityFolder,
    pathname: typeof window !== "undefined" ? window.location.pathname : "",
    search: typeof window !== "undefined" ? window.location.search : "",
    currentFolder,
  });

  const isTrashMode = Boolean(
    isTrash ||
    email?.folderName?.toLowerCase() === 'trash' ||
    email?.folderName?.toLowerCase() === 'deleted' ||
    email?.isTrash === true ||
    email?.deleted === true ||
    currentFolder?.toLowerCase() === 'trash' ||
    currentFolder?.toLowerCase() === 'deleted' ||
    (typeof window !== 'undefined' && (
      window.location.pathname === '/trash' ||
      window.location.pathname?.startsWith('/trash') ||
      window.location.pathname?.includes('trash')
    ))
  );
  const isScheduledMode = Boolean(
    isScheduled ||
    email?.folderName?.toLowerCase() === 'scheduled' ||
    currentFolder?.toLowerCase() === 'scheduled'
  );
  const isSpamMode = Boolean(
    isSpam ||
    email?.folderName?.toLowerCase() === 'spam' ||
    email?.isSpam === true ||
    currentFolder?.toLowerCase() === 'spam' ||
    (typeof window !== 'undefined' && (
      window.location.pathname === '/spam' ||
      window.location.pathname?.startsWith('/spam') ||
      window.location.pathname?.includes('spam')
    ))
  );

  const isLabelAsMenuVisible = useMemo(() => {
    if (isTrashMode || isSpamMode) return false;
    return true;
  }, [isTrashMode, isSpamMode]);
  const snoozeAction = onSnooze || contextHandleSnooze;
  const unsnoozeAction = onUnsnooze || contextHandleUnsnooze;
  const canUseImportantOption = useMemo(() => {
    if (!email || isTrashMode || isSpamMode || isScheduledMode) return false;
    const viewFolder = activeVisibilityFolder || currentFolder || '';
    if (typeof isEmailImportantEligible === 'function') {
      return isEmailImportantEligible(email, viewFolder);
    }
    return isEligibleForImportantOption(email, user, viewFolder);
  }, [email, isTrashMode, isSpamMode, isScheduledMode, activeVisibilityFolder, currentFolder, isEmailImportantEligible, user]);

  const isStarred = typeof isEmailStarred === 'function' ? isEmailStarred(email?.uid ?? email?.id, email?.folderName || currentFolder, email) : Boolean(email?.starred || email?.isStarred);
  const isImportant = canUseImportantOption && (typeof isEmailImportant === 'function' ? isEmailImportant(email?.uid ?? email?.id, email, email?.folderName || currentFolder) : Boolean(email?.isImportant || email?.important));

  const handleImportantClick = () => {
    if (!canUseImportantOption) return;
    const targetUid = email?.uid ?? email?.id;
    const targetFolder = email?.folderName || currentFolder || 'INBOX';
    if (handleToggleImportant) {
      handleToggleImportant(targetUid, targetFolder, email);
    }
  };
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lastAutoMarkAttemptKeyRef = useRef(null);

  useEffect(() => {
    if (email && !email.isPendingPreview) {
      const emailUid = email.uid ?? email.id;
      const autoMarkKey = emailUid !== undefined && emailUid !== null
        ? `${email.folderName || currentFolder || ''}:${String(emailUid)}`
        : null;
      if (autoMarkKey && lastAutoMarkAttemptKeyRef.current !== autoMarkKey) {
        lastAutoMarkAttemptKeyRef.current = autoMarkKey;
        if (!email.isRead && !email.read) {
          handleMarkRead?.(emailUid, true, email);
        }
      }
    }
  }, [email?.uid, email?.id, email?.folderName, email?.isRead, email?.read, email?.isPendingPreview, currentFolder, handleMarkRead]);

  const applyLabelAction = onApplyLabel || handleApplyLabel;
  const removeLabelAction = onRemoveLabel || propHandleRemoveLabel || handleRemoveLabel;

  const [localLabels, setLocalLabels] = useState(email?.labels || []);
  const [isSnoozing, setIsSnoozing] = useState(false);
  const [isApplyingLabel, setIsApplyingLabel] = useState(false);
  const [isLocallySnoozed, setIsLocallySnoozed] = useState(false);
  const [localSnoozeUntil, setLocalSnoozeUntil] = useState(null);
  const [imagePreviews, setImagePreviews] = useState({});

  useEffect(() => {
    setIsLocallySnoozed(false);
    setLocalSnoozeUntil(null);
  }, [email?.uid, email?.id, user?.email]);

  const isSnoozedMode = Boolean(
    email?.folderName?.toLowerCase() === 'snoozed' ||
    currentFolder?.toLowerCase() === 'snoozed' ||
    (typeof window !== 'undefined' && (
      window.location.pathname === '/snoozed' ||
      window.location.pathname?.startsWith('/snoozed') ||
      window.location.pathname?.includes('snoozed')
    ))
  );

  const isSnoozed = Boolean(
    isLocallySnoozed ||
    isSnoozedMode ||
    email?.isSnoozed ||
    email?.snoozed ||
    email?.snoozedUntil ||
    email?.wakeUpAt
  );

  const snoozedUntilValue = localSnoozeUntil || email?.wakeUpAt || email?.snoozedUntil || email?.snoozeUntil;
  const snoozedUntilText = useMemo(() => {
    if (!snoozedUntilValue) return null;
    return formatSnoozeSchedule(snoozedUntilValue);
  }, [snoozedUntilValue]);

  const isHtmlContent = Boolean(
    email?.htmlBody ||
    (email?.isHtml && email?.body) ||
    (email?.body && isHtmlContentString(email.body))
  );

  const processedHtmlBody = useMemo(() => {
    const raw = email?.htmlBody || email?.body || "";
    let sanitized = sanitizeAndTargetEmailLinks(raw);
    if (imagePreviews && Object.keys(imagePreviews).length > 0 && typeof DOMParser !== 'undefined') {
      try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(sanitized, "text/html");
        const cidImgs = doc.querySelectorAll("img[data-cid]");
        let modified = false;
        cidImgs.forEach((img) => {
          const cid = (img.getAttribute("data-cid") || "").trim();
          if (!cid) return;
          const matchedKey = Object.keys(imagePreviews).find((k) =>
            k.toLowerCase() === cid.toLowerCase() ||
            k.toLowerCase().includes(cid.toLowerCase()) ||
            cid.toLowerCase().includes(k.toLowerCase())
          );
          if (matchedKey && imagePreviews[matchedKey]) {
            img.setAttribute("src", imagePreviews[matchedKey]);
            modified = true;
          }
        });
        if (modified) {
          sanitized = doc.body.innerHTML;
        }
      } catch (err) {
        // Fallback
      }
    }
    return sanitized;
  }, [email?.htmlBody, email?.body, imagePreviews]);

  const processedPlainBody = useMemo(() => {
    const raw = email?.body || email?.textPlain || "(No content available)";
    return linkifyPlainText(raw);
  }, [email?.body, email?.textPlain]);

  const handleEmailBodyClick = (e) => {
    const link = e.target.closest("a");
    if (!link) return;

    const href = (link.getAttribute("href") || "").trim();
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) {
      e.preventDefault();
      return;
    }

    // Handle mailto: protocol cleanly without opening a blank browser tab (which triggers ERR_UNKNOWN_URL_SCHEME)
    if (/^mailto:/i.test(href)) {
      e.preventDefault();
      e.stopPropagation();
      const mailtoContent = href.replace(/^mailto:/i, "");
      const [toPart, queryPart] = mailtoContent.split("?");
      let subject = "";
      let body = "";
      if (queryPart) {
        const params = new URLSearchParams(queryPart);
        subject = params.get("subject") || "";
        body = params.get("body") || "";
      }
      if (typeof openCompose === "function") {
        openCompose({
          to: decodeURIComponent(toPart || ""),
          subject: subject ? decodeURIComponent(subject) : "",
          body: body ? decodeURIComponent(body) : "",
          mode: "mail"
        });
      } else {
        window.location.href = href;
      }
      return;
    }

    // For external hyperlinks (http, https, //), guarantee opening in a new tab without altering current tab
    if (
      href.startsWith("http://") ||
      href.startsWith("https://") ||
      href.startsWith("//") ||
      /^https?:\/\//i.test(link.href)
    ) {
      e.preventDefault();
      e.stopPropagation();
      window.open(link.href, "_blank", "noopener,noreferrer");
      return;
    }

    // Block any other unsupported schemes to prevent browser net::ERR_UNKNOWN_URL_SCHEME
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) {
      e.preventDefault();
      e.stopPropagation();
      console.warn("Blocked navigation to unsupported scheme:", href);
    }
  };

  useEffect(() => {
    setLocalLabels(email?.labels || []);
  }, [email?.labels, email?.uid]);

  useEffect(() => {
    const handleLabelsUpdated = (e) => {
      const { uid, labels: updatedLabels } = e.detail || {};
      const currentUid = email?.uid ?? email?.id;
      if (uid && currentUid && String(uid) === String(currentUid) && Array.isArray(updatedLabels)) {
        setLocalLabels(updatedLabels);
      }
    };
    window.addEventListener("bnx-email-labels-updated", handleLabelsUpdated);
    return () => window.removeEventListener("bnx-email-labels-updated", handleLabelsUpdated);
  }, [email?.uid, email?.id, user?.email]);

  useEffect(() => {
    const handleShortcutAction = (e) => {
      if (e.detail?.handled) return;
      const action = e.detail?.action;
      if (!action || !email) return;

      if (action === "reply") {
        if (onReply) {
          e.detail.handled = true;
          onReply(email);
        }
      } else if (action === "forward") {
        if (onForward) {
          e.detail.handled = true;
          onForward(email);
        }
      } else if (action === "archive") {
        if (onArchive && !isScheduledMode && !isTrashMode && !isSpamMode) {
          e.detail.handled = true;
          onArchive(email.uid);
        }
      } else if (action === "delete") {
        if (onDelete) {
          e.detail.handled = true;
          onDelete(email.uid);
        }
      } else if (action === "back") {
        if (onBack) {
          e.detail.handled = true;
          onBack();
        } else if (onClose) {
          e.detail.handled = true;
          onClose();
        }
      }
    };

    window.addEventListener("bnx-shortcut-action", handleShortcutAction);
    return () => window.removeEventListener("bnx-shortcut-action", handleShortcutAction);
  }, [email, onReply, onForward, onArchive, onDelete, onBack, onClose]);

  const snoozeRef = React.useRef(null);
  const snoozeButtonRef = React.useRef(null);
  const snoozeDropdownRef = React.useRef(null);
  const [snoozeCoords, setSnoozeCoords] = useState({ top: 0, right: 0 });
  const labelsRef = React.useRef(null);
  const labelsButtonRef = React.useRef(null);
  const labelsDropdownRef = React.useRef(null);
  const [labelsCoords, setLabelsCoords] = useState({ top: 0, right: 0 });
  const [selectedLabelIds, setSelectedLabelIds] = useState(new Set());
  const [isSavingLabels, setIsSavingLabels] = useState(false);

  const normalizeEmail = (addr) => {
    if (!addr) return "";
    let clean = addr;
    if (clean.includes("<")) {
      clean = clean.split("<")[1].split(">")[0];
    }
    return clean.trim().toLowerCase();
  };

  const normalizedSender = normalizeEmail(email?.from);

  const cleanSenderEmail = extractCleanEmail(email?.from);

  const isSystemEmail = cleanSenderEmail.toLowerCase().includes("mailer-daemon") || 
                        cleanSenderEmail.toLowerCase().includes("postmaster") || 
                        cleanSenderEmail.toLowerCase().includes("noreply") ||
                        cleanSenderEmail.toLowerCase().includes("no-reply");

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const parsed = new Date(dateString);
    if (isNaN(parsed.getTime())) return "";
    return parsed.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const [showRecipientDetails, setShowRecipientDetails] = useState(false);
  const [recipientDetailsCoords, setRecipientDetailsCoords] = useState({
    placement: "bottom",
    left: 0,
    top: 0,
    bottom: null,
    width: 420,
    maxHeight: 360,
  });

  // Read Receipt state and handlers
  const isBusinessUser = isBusinessAccount(user);
  const accountAddressSet = useMemo(() => buildAccountAddressSet(user), [user, email?.uid, email?.messageId]);
  const isSender = Boolean(cleanSenderEmail && accountAddressSet.has(cleanSenderEmail.toLowerCase()));
  const isNonReceiptFolder = Boolean(
    isTrashMode ||
    isSpamMode ||
    isScheduledMode ||
    email?.isDraft === true ||
    email?.draft === true ||
    String(email?.folderName || '').toLowerCase().includes('draft')
  );
  const isSentMail = Boolean(
    isSender ||
    isOutgoingEmailForImportant(email, user) ||
    (currentFolder && currentFolder.toLowerCase() === 'sent') ||
    (email?.category && String(email.category).toUpperCase() === 'SENT') ||
    (email?.folderName && email.folderName.toLowerCase().includes('sent'))
  );

  const currentEmailKey = String(
    `${email?.folderName || currentFolder || ''}:${email?.uid ?? email?.id ?? ''}::${getNormalizedMessageId(email) || ''}`
  );

  const [isRespondingReceipt, setIsRespondingReceipt] = useState(false);
  const [receiptDismissed, setReceiptDismissed] = useState(false);
  const [localReceiptStatusState, setLocalReceiptStatusState] = useState({ key: '', status: null });
  const [liveReceiptState, setLiveReceiptState] = useState({ key: '', data: null, mismatch: false });
  const [showDeclineModal, setShowDeclineModal] = useState(false);
  const dismissedReceiptUidsRef = useRef(new Set());
  const localReceiptStatusMapRef = useRef(new Map());

  const currentLocalReceiptStatus =
    localReceiptStatusMapRef.current.get(currentEmailKey) ||
    (localReceiptStatusState.key === currentEmailKey ? localReceiptStatusState.status : null);
  const liveReceiptData = liveReceiptState.key === currentEmailKey ? liveReceiptState.data : null;
  const isLiveReceiptMismatch = liveReceiptState.key === currentEmailKey && liveReceiptState.mismatch;

  const isReceiptDismissed =
    receiptDismissed ||
    (Boolean(currentEmailKey) && dismissedReceiptUidsRef.current.has(currentEmailKey));

  useEffect(() => {
    dismissedReceiptUidsRef.current.clear();
    localReceiptStatusMapRef.current.clear();
  }, [user?.email]);

  useEffect(() => {
    setReceiptDismissed(false);
    setLocalReceiptStatusState({ key: currentEmailKey, status: localReceiptStatusMapRef.current.get(currentEmailKey) || null });
    setLiveReceiptState({ key: currentEmailKey, data: null, mismatch: false });
    setShowDeclineModal(false);
  }, [currentEmailKey, email?.uid, email?.id, email?.folderName, email?.messageId, email?.readReceiptId, user?.email]);

  const validateReceiptAgainstEmail = useCallback((emailObj, receiptRecord = null, senderSide = false) => {
    if (!emailObj || emailObj.readReceiptRequested !== true || isNonReceiptFolder) {
      return { valid: false, mismatch: false };
    }

    const emailMid = getNormalizedMessageId(emailObj);
    if (receiptRecord) {
      const recMid = getNormalizedMessageId(receiptRecord);
      if (emailMid && recMid && emailMid !== recMid) {
        return { valid: false, mismatch: true };
      }
      const emailSubj = String(emailObj.subject || '').trim().toLowerCase();
      const recSubj = String(receiptRecord.subject || '').trim().toLowerCase();
      if (emailSubj && recSubj && emailSubj !== recSubj) {
        return { valid: false, mismatch: true };
      }
      if (senderSide && receiptRecord.senderEmail) {
        const recSender = normalizeEmail(receiptRecord.senderEmail);
        if (recSender && !accountAddressSet.has(recSender)) {
          return { valid: false, mismatch: true };
        }
      }
    }

    // Causality guard: reject historical recycled-UID receipt records that predate this email
    const emailRawDate = emailObj.sentDate || emailObj.receivedDate || emailObj.date;
    const emailTs = emailRawDate ? Date.parse(emailRawDate) : NaN;
    if (!Number.isNaN(emailTs)) {
      const toleranceMs = 10 * 60 * 1000;
      const reqRaw = receiptRecord?.requestedAt;
      const reqTs = reqRaw ? Date.parse(reqRaw) : NaN;
      if (!Number.isNaN(reqTs) && reqTs < emailTs - toleranceMs) {
        return { valid: false, mismatch: true };
      }
      const respRaw = receiptRecord?.respondedAt || emailObj.readReceiptRespondedAt;
      const respTs = respRaw ? Date.parse(respRaw) : NaN;
      if (!Number.isNaN(respTs) && respTs < emailTs - toleranceMs) {
        return { valid: false, mismatch: true };
      }
    }

    return { valid: true, mismatch: false };
  }, [isNonReceiptFolder, accountAddressSet]);

  const receiptCheck = useMemo(() => {
    if (isLiveReceiptMismatch) return { valid: false, mismatch: true };
    return validateReceiptAgainstEmail(email, liveReceiptData, isSentMail);
  }, [email, liveReceiptData, isLiveReceiptMismatch, isSentMail, validateReceiptAgainstEmail]);

  // Fetch latest live Read Receipt record from backend when sender opens a Sent email with explicit receipt request
  useEffect(() => {
    if (!isBusinessUser || !isSentMail || isNonReceiptFolder || email?.readReceiptRequested !== true || email?.isPendingPreview) {
      return;
    }
    const baseCheck = validateReceiptAgainstEmail(email, null, true);
    if (!baseCheck.valid) {
      return;
    }
    const rId = email?.readReceiptId;
    const msgId = email?.messageId;
    if (!rId && !msgId) {
      return;
    }

    const requestEmailKey = currentEmailKey;
    const targetEmailSnapshot = email;
    let cancelled = false;
    readReceiptAPI.queryStatus({
      ...(rId ? { receiptId: rId } : {}),
      ...(msgId ? { messageId: msgId } : {}),
    })
      .then((res) => {
        if (cancelled) return;
        const record = res?.data?.data;
        if (record && typeof record === 'object') {
          const verified = validateReceiptAgainstEmail(targetEmailSnapshot, record, true);
          if (verified.valid) {
            setLiveReceiptState({ key: requestEmailKey, data: record, mismatch: false });
          } else {
            setLiveReceiptState({ key: requestEmailKey, data: null, mismatch: true });
          }
        } else if (res?.data?.success && !record) {
          setLiveReceiptState({ key: requestEmailKey, data: null, mismatch: true });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 404) {
          setLiveReceiptState({ key: requestEmailKey, data: null, mismatch: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isBusinessUser,
    isSentMail,
    isNonReceiptFolder,
    currentEmailKey,
    email?.readReceiptRequested,
    email?.readReceiptId,
    email?.messageId,
    user?.email,
    validateReceiptAgainstEmail,
  ]);

  const handleAcceptReadReceipt = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSentMail || isSender || isNonReceiptFolder || email?.readReceiptRequested !== true || !receiptCheck.valid) {
      return;
    }
    const receiptId = email?.readReceiptId || email?.uid || email?.id;
    if (!receiptId || isRespondingReceipt) return;
    const targetKey = currentEmailKey;
    setIsRespondingReceipt(true);
    try {
      await readReceiptAPI.respond(receiptId, 'ACCEPT');
      toast.success("Read receipt sent.");
      if (targetKey) {
        dismissedReceiptUidsRef.current.add(targetKey);
        localReceiptStatusMapRef.current.set(targetKey, 'READ');
      }
      setLocalReceiptStatusState({ key: targetKey, status: 'READ' });
      setReceiptDismissed(true);
    } catch (err) {
      console.error("Error sending read receipt:", err);
      toast.error("Failed to send read receipt.");
    } finally {
      setIsRespondingReceipt(false);
    }
  };

  const handleOpenDeclineReceiptModal = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSentMail || isSender || isNonReceiptFolder || email?.readReceiptRequested !== true || !receiptCheck.valid) {
      return;
    }
    setShowDeclineModal(true);
  };

  const handleConfirmDeclineReadReceipt = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isRespondingReceipt || isSentMail || isSender || isNonReceiptFolder || email?.readReceiptRequested !== true || !receiptCheck.valid) {
      return;
    }
    const targetKey = currentEmailKey;
    setIsRespondingReceipt(true);

    try {
      const receiptId = email?.readReceiptId || email?.uid || email?.id;
      if (receiptId) {
        try {
          await readReceiptAPI.respond(receiptId, 'DECLINE');
        } catch (apiErr) {
          console.warn("Read receipt API decline response:", apiErr);
        }
      }

      if (targetKey) {
        dismissedReceiptUidsRef.current.add(targetKey);
        localReceiptStatusMapRef.current.set(targetKey, 'DECLINED');
      }
      setLocalReceiptStatusState({ key: targetKey, status: 'DECLINED' });
      setReceiptDismissed(true);
      setShowDeclineModal(false);
      toast.success("Read receipt request dismissed.");
    } catch (err) {
      console.error("Error declining read receipt:", err);
      toast.error("Failed to dismiss read receipt.");
    } finally {
      setIsRespondingReceipt(false);
    }
  };

  useEffect(() => {
    const nextSessionKey = `${email?.uid ?? ""}::${email?.id ?? ""}::${user?.email ?? ""}`;
    emailSessionKeyRef.current = nextSessionKey;
    forwardPreloadedKeyRef.current = null;
    setShowRecipientDetails(false);
    setShowSenderMoreMenu(false);
    setShowReply(false);
    setReplyMode("reply");
    setShowReplyModeMenu(false);
    setReplyBody("");
    setReplyCc("");
    setForwardTo("");
    setForwardToInputValue("");
    setForwardSuggestions([]);
    setShowForwardSuggestions(false);
    setForwardHighlightedIndex(0);
    setIsLoadingForwardSuggestions(false);
    if (forwardDebounceTimerRef.current) {
      clearTimeout(forwardDebounceTimerRef.current);
      forwardDebounceTimerRef.current = null;
    }
    setDraftId(null);
    draftIdRef.current = null;
    draftInitPromiseRef.current = null;
    activeUploadsCountRef.current = 0;
    cancelledAttachmentIdsRef.current.clear();
    uploadControllersRef.current.forEach((ctrl) => {
      try { ctrl.abort(); } catch {}
    });
    uploadControllersRef.current.clear();
    setUploading(false);
    setAttachments((prev) => {
      prev.forEach((item) => {
        if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      attachmentsRef.current = [];
      return [];
    });
  }, [email?.uid, email?.id, user?.email]);

  const { senderDisplayName, senderEmailAddress } = useMemo(() => {
    const rawFrom = email?.from || "";
    let name = "";
    let emailAddr = cleanSenderEmail || "";
    if (rawFrom.includes("<")) {
      name = rawFrom.split("<")[0].replace(/^["'\s]+|["'\s]+$/g, "").trim();
      const match = rawFrom.match(/<([^>]+)>/);
      if (match) emailAddr = match[1].trim();
    } else if (rawFrom.includes("@")) {
      name = rawFrom.split("@")[0].trim();
      emailAddr = rawFrom.trim();
    } else {
      name = rawFrom || "Unknown";
    }
    if (!name && emailAddr) {
      name = emailAddr.split("@")[0];
    }
    return {
      senderDisplayName: name || "Unknown",
      senderEmailAddress: emailAddr,
    };
  }, [email?.from, cleanSenderEmail]);

  const avatarColor = useMemo(() => {
    const name = (senderDisplayName || "").toLowerCase();
    if (name.includes("spotify")) return "#1db954";
    if (name.includes("google") || name.includes("gmail")) return "#ea4335";
    if (name.includes("microsoft") || name.includes("outlook")) return "#0078d4";
    if (name.includes("apple") || name.includes("icloud")) return "#555555";
    if (name.includes("github")) return "#24292f";
    if (name.includes("netflix")) return "#e50914";
    if (name.includes("amazon")) return "#ff9900";
    if (name.includes("cyberletics")) return "#0ea5e9";
    if (name.includes("mxtoolbox")) return "#f97316";
    if (name.includes("beta")) return "#2563eb";

    const colors = [
      "#10b981", "#3b82f6", "#8b5cf6", "#ec4899",
      "#f59e0b", "#06b6d4", "#6366f1", "#ef4444", "#14b8a6"
    ];
    let hash = 0;
    for (let i = 0; i < senderDisplayName.length; i++) {
      hash = senderDisplayName.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }, [senderDisplayName]);

  const isCurrentSenderUser = useMemo(
    () => doesUserMatchEmail(user, cleanSenderEmail),
    [user, cleanSenderEmail]
  );

  const [fetchedSenderAvatar, setFetchedSenderAvatar] = useState(undefined);

  useEffect(() => {
    let active = true;
    setFetchedSenderAvatar(undefined);

    if (!cleanSenderEmail) {
      return () => { active = false; };
    }

    if (isCurrentSenderUser) {
      return () => { active = false; };
    }

    if (typeof email?.avatarUrl === "string" && email.avatarUrl.trim()) {
      seedAvatarCache(cleanSenderEmail, email.avatarUrl.trim());
      return () => { active = false; };
    }

    if (email?.avatarUrl === null) {
      seedAvatarCache(cleanSenderEmail, null);
      return () => { active = false; };
    }

    const cached = getCachedAvatar(cleanSenderEmail);
    if (cached.found) {
      setFetchedSenderAvatar(cached.avatarUrl);
      return () => { active = false; };
    }

    fetchDeduplicatedUserAvatar(cleanSenderEmail, mailAPI).then((resolved) => {
      if (active) {
        setFetchedSenderAvatar(resolved ?? null);
      }
    });

    return () => {
      active = false;
    };
  }, [email?.uid, email?.id, email?.avatarUrl, cleanSenderEmail, isCurrentSenderUser]);

  const resolvedSenderAvatarValue = isCurrentSenderUser
    ? (user?.profilePictureUrl ?? null)
    : (typeof email?.avatarUrl === "string" && email.avatarUrl.trim()
        ? email.avatarUrl.trim()
        : (email?.avatarUrl === null ? null : fetchedSenderAvatar));

  const isSenderAvatarExplicit = Boolean(
    isCurrentSenderUser || email?.avatarUrl === null || fetchedSenderAvatar !== undefined
  );

  const emailDateFormatted = useMemo(() => {
    if (!email) return "";
    const rawDate = email.sentDate || email.receivedDate || email.date || email.createdAt || email.timestamp;
    return formatDate(rawDate);
  }, [email?.sentDate, email?.receivedDate, email?.date, email?.createdAt, email?.timestamp]);

  const gmailFormattedDate = useMemo(() => {
    if (!email) return "";
    const rawDate = email.sentDate || email.receivedDate || email.date || email.createdAt || email.timestamp;
    if (!rawDate) return "";
    const date = new Date(rawDate);
    if (isNaN(date.getTime())) return "";

    const dayName = date.toLocaleDateString("en-US", { weekday: "short" });
    const dayNum = date.toLocaleDateString("en-US", { day: "numeric" });
    const monthName = date.toLocaleDateString("en-US", { month: "short" });
    const timeStr = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.round(diffMs / (1000 * 60));
    const diffHours = Math.round(diffMs / (1000 * 60 * 60));
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    let relativeStr = "";
    if (diffMs > 0) {
      if (diffMins < 1) {
        relativeStr = "just now";
      } else if (diffMins < 60) {
        relativeStr = `${diffMins} min${diffMins === 1 ? "" : "s"} ago`;
      } else if (diffHours < 24) {
        relativeStr = `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
      } else if (diffDays < 30) {
        relativeStr = `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
      }
    }

    return `${dayName} ${dayNum} ${monthName}, ${timeStr}${relativeStr ? ` (${relativeStr})` : ""}`;
  }, [email?.sentDate, email?.receivedDate, email?.date, email?.createdAt, email?.timestamp]);

  const mailboxFolderLabel = useMemo(() => {
    const raw = email?.folderName || email?.folder || currentFolder || "Inbox";
    if (!raw) return "Inbox";
    const lower = String(raw).toLowerCase();
    if (lower === "inbox") return "Inbox";
    if (lower === "sent" || lower === "send") return "Sent";
    if (lower === "starred") return "Starred";
    if (lower === "archive" || lower === "archived") return "Archive";
    if (lower === "spam") return "Spam";
    if (lower === "trash") return "Trash";
    if (lower === "draft" || lower === "drafts") return "Draft";
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [email?.folderName, email?.folder, currentFolder]);

  const [blockedContacts, setBlockedContacts] = useState([]);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchStatus = async () => {
      try {
        const extractEmails = (res) => {
          const raw = res?.data?.data || res?.data || [];
          if (Array.isArray(raw)) {
            return raw.map(c => typeof c === 'string' ? c : (c?.email || c?.blockedEmail || '')).filter(Boolean);
          }
          return [];
        };

        const [contactsRes, subsRes] = await Promise.allSettled([
          blockedContactsAPI.getBlockedContacts(),
          mailAPI.getSubscriptions()
        ]);

        if (!isMounted) return;
        const set = new Set();
        if (contactsRes.status === "fulfilled") {
          extractEmails(contactsRes.value).forEach(e => set.add(e.toLowerCase().trim()));
        }
        if (subsRes.status === "fulfilled") {
          extractEmails(subsRes.value).forEach(e => set.add(e.toLowerCase().trim()));
        }
        setBlockedContacts(Array.from(set));
      } catch (err) {
        console.error("Failed to load subscription status", err);
      }
    };
    fetchStatus();
    return () => { isMounted = false; };
  }, [normalizedSender]);

  const isUnsubscribed = normalizedSender ? blockedContacts.some(c => c.toLowerCase().trim() === normalizedSender.toLowerCase().trim()) : false;

  const handleToggleSubscription = async (targetSender = null) => {
    const rawSender = (typeof targetSender === "string" && targetSender.trim()) ? targetSender : (normalizedSender || cleanSenderEmail);
    const emailToToggle = (typeof rawSender === "string") ? rawSender.trim() : "";
    if (!emailToToggle || subscriptionLoading) return;
    const lowerSender = emailToToggle.toLowerCase().trim();

    setSubscriptionLoading(true);
    const toastId = "subscription-toggle";

    try {
      if (isUnsubscribed) {
        // Currently unsubscribed -> Resubscribe
        toast.loading(t("subscriptions.subscribing", "Resubscribing..."), { id: toastId });
        const promises = [];
        if (mailAPI.subscribe) promises.push(mailAPI.subscribe(emailToToggle));
        if (blockedContactsAPI?.unblockSender) promises.push(blockedContactsAPI.unblockSender(emailToToggle));

        const results = await Promise.allSettled(promises);
        const hasSuccess = results.some(r => (
          r.status === "fulfilled" && (
            (typeof r.value?.status === "number" && r.value.status >= 200 && r.value.status < 300 && r.value?.data?.success !== false) ||
            (r.value?.success !== false && !r.value?.error && r.value?.data?.success !== false)
          )
        ));

        if (!hasSuccess) {
          const rejectedReason = results.find(r => r.status === "rejected")?.reason;
          throw rejectedReason || new Error("Failed to resubscribe");
        }

        setBlockedContacts(prev => prev.filter(c => c.toLowerCase().trim() !== lowerSender));
        toast.success(t("subscriptions.resubscribed", `Resubscribed to ${emailToToggle}`), { id: toastId });
      } else {
        // Currently subscribed -> Unsubscribe
        toast.loading(t("subscriptions.unsubscribing", "Unsubscribing..."), { id: toastId });
        const promises = [];
        if (mailAPI.unsubscribe) promises.push(mailAPI.unsubscribe(emailToToggle));
        if (blockedContactsAPI?.blockSender) promises.push(blockedContactsAPI.blockSender(emailToToggle));

        const results = await Promise.allSettled(promises);
        const hasSuccess = results.some(r => (
          r.status === "fulfilled" && (
            (typeof r.value?.status === "number" && r.value.status >= 200 && r.value.status < 300 && r.value?.data?.success !== false) ||
            (r.value?.success !== false && !r.value?.error && r.value?.data?.success !== false)
          )
        ));

        if (!hasSuccess) {
          const rejectedReason = results.find(r => r.status === "rejected")?.reason;
          throw rejectedReason || new Error("Failed to unsubscribe");
        }

        setBlockedContacts(prev => {
          const exists = prev.some(c => c.toLowerCase().trim() === lowerSender);
          return exists ? prev : [...prev, lowerSender];
        });
        toast.success(t("subscriptions.unsubscribed", `Unsubscribed from ${emailToToggle}`), { id: toastId });
      }

      if (typeof fetchEmails === "function") {
        fetchEmails(currentFolder || "inbox");
      }
    } catch (error) {
      console.error("Subscription toggle failed:", error);
      toast.error(error?.message || "Failed to update subscription status", { id: toastId });
    } finally {
      setSubscriptionLoading(false);
    }
  };

  const handleUnsubscribeClick = handleToggleSubscription;
  const isActuallyArchived = isArchiveFolder || email.folderName?.toLowerCase() === "archive";
  const [showReply, setShowReply] = useState(false);
  const [replyMode, setReplyMode] = useState("reply"); // 'reply', 'replyAll', or 'forward'
  const [showReplyModeMenu, setShowReplyModeMenu] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const [replyCc, setReplyCc] = useState("");
  const [forwardTo, setForwardTo] = useState("");
  const [forwardToInputValue, setForwardToInputValue] = useState("");
  const [forwardContacts, setForwardContacts] = useState(() => getStoredContacts(user?.email));
  const [forwardSuggestions, setForwardSuggestions] = useState([]);
  const [showForwardSuggestions, setShowForwardSuggestions] = useState(false);
  const [forwardHighlightedIndex, setForwardHighlightedIndex] = useState(0);
  const [isLoadingForwardSuggestions, setIsLoadingForwardSuggestions] = useState(false);
  const forwardInputRef = useRef(null);
  const forwardFieldAnchorRef = useRef(null);
  const forwardDropdownRef = useRef(null);
  const forwardDebounceTimerRef = useRef(null);
  const forwardSearchReqIdRef = useRef(0);
  const forwardRecipientChips = useMemo(() => parseRecipientChips(forwardTo || ""), [forwardTo]);
  const [sendingReply, setSendingReply] = useState(false);
  const sendingReplyRef = React.useRef(false);
  const replyModeMenuRef = useRef(null);
  const [showFormatting, setShowFormatting] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [showSenderMoreMenu, setShowSenderMoreMenu] = useState(false);
  const [senderMoreMenuCoords, setSenderMoreMenuCoords] = useState({
    placement: "bottom",
    left: 0,
    top: 0,
    bottom: null,
    width: 192,
    maxHeight: 320,
  });
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [emailReactions, setEmailReactions] = useState(() =>
    Array.isArray(email?.reactions) ? email.reactions : []
  );

  useEffect(() => {
    setEmailReactions(Array.isArray(email?.reactions) ? email.reactions : []);
    setShowReactionPicker(false);
  }, [email?.uid, email?.id, email?.reactions]);
  const senderMoreMenuRef = useRef(null);
  const senderMoreButtonRef = useRef(null);
  const senderMoreDropdownRef = useRef(null);
  const reactionMenuRef = useRef(null);

  const updateSenderMoreMenuPosition = useCallback(() => {
    if (!senderMoreButtonRef.current || typeof window === "undefined") return;
    const triggerRect = senderMoreButtonRef.current.getBoundingClientRect();
    const measuredWidth = senderMoreDropdownRef.current
      ? senderMoreDropdownRef.current.offsetWidth
      : null;
    const measuredHeight = senderMoreDropdownRef.current
      ? senderMoreDropdownRef.current.scrollHeight
      : null;
    const nextCoords = computeMoreOptionsPosition({
      triggerRect,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      preferredWidth: 192,
      measuredWidth,
      measuredHeight,
      estimatedHeight: 240,
      maxMenuHeight: 420,
      margin: 8,
      gap: 4,
    });
    setSenderMoreMenuCoords((prev) => {
      if (
        prev.placement === nextCoords.placement &&
        prev.left === nextCoords.left &&
        prev.top === nextCoords.top &&
        prev.bottom === nextCoords.bottom &&
        prev.width === nextCoords.width &&
        prev.maxHeight === nextCoords.maxHeight
      ) {
        return prev;
      }
      return nextCoords;
    });
  }, []);

  const handleToggleSenderMoreMenu = useCallback(() => {
    setShowSenderMoreMenu((prev) => {
      const next = !prev;
      if (next) {
        updateSenderMoreMenuPosition();
      }
      return next;
    });
  }, [updateSenderMoreMenuPosition]);
  const recipientDetailsRef = useRef(null);
  const recipientDetailsButtonRef = useRef(null);
  const recipientDetailsArrowRef = useRef(null);
  const recipientDetailsDropdownRef = useRef(null);

  const updateRecipientDetailsPosition = useCallback(() => {
    if (!recipientDetailsButtonRef.current || typeof window === "undefined") return;
    const triggerRect = recipientDetailsButtonRef.current.getBoundingClientRect();
    const arrowRect = recipientDetailsArrowRef.current
      ? recipientDetailsArrowRef.current.getBoundingClientRect()
      : null;
    const measuredHeight = recipientDetailsDropdownRef.current
      ? recipientDetailsDropdownRef.current.scrollHeight
      : 260;
    const nextCoords = computeRecipientDetailsPosition({
      triggerRect,
      arrowRect,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      preferredWidth: 420,
      estimatedHeight: Math.min(Math.max(measuredHeight, 180), 480),
      margin: 12,
      gap: 6,
    });
    setRecipientDetailsCoords(nextCoords);
  }, []);

  const handleToggleRecipientDetails = () => {
    if (!showRecipientDetails) {
      updateRecipientDetailsPosition();
      setShowRecipientDetails(true);
    } else {
      setShowRecipientDetails(false);
    }
  };

  const handleToggleReaction = (emoji) => {
    setEmailReactions((prev) => {
      const exists = prev.includes(emoji);
      if (exists) {
        toast.success(`Removed ${emoji} reaction`);
        return prev.filter((e) => e !== emoji);
      } else {
        toast.success(`Added ${emoji} reaction`);
        return [...prev, emoji];
      }
    });
    setShowReactionPicker(false);
  };

  useEffect(() => {
    const handleOutsideSenderMenuClick = (e) => {
      if (
        senderMoreMenuRef.current &&
        !senderMoreMenuRef.current.contains(e.target) &&
        (!senderMoreDropdownRef.current || !senderMoreDropdownRef.current.contains(e.target))
      ) {
        setShowSenderMoreMenu(false);
      }
      if (reactionMenuRef.current && !reactionMenuRef.current.contains(e.target)) {
        setShowReactionPicker(false);
      }
      if (replyModeMenuRef.current && !replyModeMenuRef.current.contains(e.target)) {
        setShowReplyModeMenu(false);
      }
      if (
        recipientDetailsRef.current &&
        !recipientDetailsRef.current.contains(e.target) &&
        (!recipientDetailsDropdownRef.current || !recipientDetailsDropdownRef.current.contains(e.target))
      ) {
        setShowRecipientDetails(false);
      }
      if (
        forwardDropdownRef.current &&
        !forwardDropdownRef.current.contains(e.target) &&
        (!forwardInputRef.current || !forwardInputRef.current.contains(e.target))
      ) {
        setShowForwardSuggestions(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowSenderMoreMenu(false);
        setShowReactionPicker(false);
        setShowReplyModeMenu(false);
        setShowRecipientDetails(false);
        setShowForwardSuggestions(false);
      }
    };
    if (showSenderMoreMenu || showReactionPicker || showReplyModeMenu || showRecipientDetails || showForwardSuggestions) {
      document.addEventListener("mousedown", handleOutsideSenderMenuClick);
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideSenderMenuClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showSenderMoreMenu, showReactionPicker, showReplyModeMenu, showRecipientDetails, showForwardSuggestions]);

  useEffect(() => {
    setForwardContacts(getStoredContacts(user?.email));
    if (user?.email) {
      fetchAndSyncContacts(user.email, mailAPI, connectionAPI).then((synced) => {
        if (synced && synced.length > 0) {
          setForwardContacts(synced);
        }
      });
    }
  }, [user?.email]);

  useEffect(() => {
    return () => {
      if (forwardDebounceTimerRef.current) {
        clearTimeout(forwardDebounceTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (!showRecipientDetails) return;
    updateRecipientDetailsPosition();
    window.addEventListener("scroll", updateRecipientDetailsPosition, true);
    window.addEventListener("resize", updateRecipientDetailsPosition);
    return () => {
      window.removeEventListener("scroll", updateRecipientDetailsPosition, true);
      window.removeEventListener("resize", updateRecipientDetailsPosition);
    };
  }, [showRecipientDetails, updateRecipientDetailsPosition]);

  useLayoutEffect(() => {
    if (!showSenderMoreMenu) return;
    updateSenderMoreMenuPosition();
    const handleScrollOrResize = (event) => {
      if (
        event?.type === "scroll" &&
        event?.target &&
        senderMoreDropdownRef.current &&
        (event.target === senderMoreDropdownRef.current ||
          senderMoreDropdownRef.current.contains(event.target))
      ) {
        return;
      }
      updateSenderMoreMenuPosition();
    };
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [showSenderMoreMenu, updateSenderMoreMenuPosition]);

  // File Upload states and ref
  const fileInputRef = React.useRef(null);
  const replyQuillRef = React.useRef(null);
  const handleInlineQuillLink = useCallback(function (value) {
    if (value) {
      const range = this.quill.getSelection(true);
      if (!range) return;
      let preview = '';
      if (range.length > 0) {
        const format = this.quill.getFormat(range);
        if (format.link) {
          preview = typeof format.link === 'string' ? format.link : '';
        } else {
          const text = this.quill.getText(range);
          if (/^\S+@\S+\.\S+$/.test(text) && !text.startsWith('mailto:')) {
            preview = 'mailto:' + text;
          } else {
            const valRes = validateAndNormalizeUrl(text);
            if (valRes.isValid) {
              preview = valRes.normalizedUrl;
            }
          }
        }
      }
      const { tooltip } = this.quill.theme;
      if (tooltip) {
        attachLinkValidation(tooltip);
        tooltip.edit('link', preview);
      }
      requestAnimationFrame(() => {
        if (tooltip && tooltip.root) {
          const container = tooltip.quill.root.parentElement;
          const containerRect = container ? container.getBoundingClientRect() : null;
          const bounds = tooltip.quill.getBounds(range);

          let top = (bounds ? bounds.bottom : 0) + 8;
          let left = 12;
          if (bounds) {
            left = Math.max(12, bounds.left);
            if (containerRect && left + tooltip.root.offsetWidth > containerRect.width - 12) {
              left = Math.max(12, containerRect.width - tooltip.root.offsetWidth - 12);
            }
            if (containerRect && top + tooltip.root.offsetHeight > containerRect.height - 8) {
              top = Math.max(8, (bounds ? bounds.top : 0) - tooltip.root.offsetHeight - 8);
            }
          }
          tooltip.root.style.left = `${left}px`;
          tooltip.root.style.top = `${top}px`;
        }
      });
    } else {
      this.quill.format('link', false);
    }
  }, []);
  const replyQuillModules = useMemo(() => ({
    toolbar: {
      container: "#inline-reply-toolbar",
      handlers: {
        underline: function() {
          this.quill.focus();
          const range = this.quill.getSelection(true);
          if (!range) return;
          const format = this.quill.getFormat(range);
          this.quill.format('underline', !format.underline, 'user');
        },
        blockquote: function() {
          this.quill.focus();
          const range = this.quill.getSelection(true);
          if (!range) return;
          const format = this.quill.getFormat(range);
          this.quill.format('blockquote', !format.blockquote, 'user');
        },
        link: handleInlineQuillLink
      }
    }
  }), [handleInlineQuillLink]);
  const [draftId, setDraftId] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const attachmentsRef = React.useRef([]);
  attachmentsRef.current = attachments;
  const updateAttachmentsState = useCallback((updater) => {
    setAttachments((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      attachmentsRef.current = Array.isArray(next) ? next : [];
      return next;
    });
  }, []);
  const [undoSendDelay, setUndoSendDelay] = useState(() => getStoredUndoSendDelay(user?.email));
  const [spellingCheck, setSpellingCheck] = useState(() => {
    const saved = localStorage.getItem("bnx_setting_spellingCheck");
    return saved !== null ? saved === "true" : true;
  });
  const [grammarCheck, setGrammarCheck] = useState(() => {
    const saved = localStorage.getItem("bnx_setting_grammarCheck");
    return saved !== null ? saved === "true" : true;
  });
  const [autoCorrect, setAutoCorrect] = useState(() => {
    const saved = localStorage.getItem("bnx_setting_autoCorrect");
    return saved !== null ? saved === "true" : true;
  });
  const autoCorrectRef = React.useRef(autoCorrect);
  autoCorrectRef.current = autoCorrect;

  useEffect(() => {
    const accountEmail = resolveAccountScopeEmail(user?.email);
    setUndoSendDelay(getStoredUndoSendDelay(accountEmail));

    const handleUndoSendChanged = (e) => {
      const targetEmail = e?.detail?.email;
      if (!targetEmail || targetEmail === accountEmail) {
        if (e?.detail?.undoSendDelay !== undefined) {
          setUndoSendDelay(Number(e.detail.undoSendDelay) || 0);
        }
      }
    };
    const handleWritingSettingsChange = (e) => {
      if (e?.detail) {
        if (e.detail.spellingCheck !== undefined) setSpellingCheck(Boolean(e.detail.spellingCheck));
        if (e.detail.grammarCheck !== undefined) setGrammarCheck(Boolean(e.detail.grammarCheck));
        if (e.detail.autoCorrect !== undefined) setAutoCorrect(Boolean(e.detail.autoCorrect));
      }
    };
    const handleStorageChange = (e) => {
      if (!e || e.key === null) return;
      if (e.key === getUndoSendStorageKey(accountEmail)) setUndoSendDelay(getStoredUndoSendDelay(accountEmail));
      if (e.key === "bnx_setting_spellingCheck") setSpellingCheck(e.newValue !== "false");
      if (e.key === "bnx_setting_grammarCheck") setGrammarCheck(e.newValue !== "false");
      if (e.key === "bnx_setting_autoCorrect") setAutoCorrect(e.newValue !== "false");
    };
    window.addEventListener(UNDO_SEND_SETTINGS_EVENT, handleUndoSendChanged);
    window.addEventListener("bnx_writing_settings_changed", handleWritingSettingsChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener(UNDO_SEND_SETTINGS_EVENT, handleUndoSendChanged);
      window.removeEventListener("bnx_writing_settings_changed", handleWritingSettingsChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [user?.email]);

  useEffect(() => {
    let active = true;
    const accountEmail = resolveAccountScopeEmail(user?.email);
    userAPI.getSettings()
      .then((res) => {
        if (!active || !res?.data) return;
        const s = res.data?.data?.settings || res.data?.data || res.data;
        if (!s || typeof s !== "object") return;
        if (res.data?.success || res.status === 200) {
          const serverDelay = extractUndoSendDelayFromResponse(res);
          const authoritativeDelay = serverDelay !== null ? serverDelay : 0;
          setUndoSendDelay(authoritativeDelay);
          saveStoredUndoSendDelay(accountEmail, authoritativeDelay, { broadcast: false });
        }
        const sp = s.spellingCheckEnabled ?? s.spellingCheck;
        if (sp !== undefined) {
          setSpellingCheck(Boolean(sp));
          localStorage.setItem("bnx_setting_spellingCheck", String(Boolean(sp)));
        }
        const gm = s.grammarCheckEnabled ?? s.grammarCheck;
        if (gm !== undefined) {
          setGrammarCheck(Boolean(gm));
          localStorage.setItem("bnx_setting_grammarCheck", String(Boolean(gm)));
        }
        const ac = s.autoCorrectEnabled ?? s.autoCorrect;
        if (ac !== undefined) {
          setAutoCorrect(Boolean(ac));
          localStorage.setItem("bnx_setting_autoCorrect", String(Boolean(ac)));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [user?.email]);

  useEffect(() => {
    if (!showReply) return;
    let isDisposed = false;
    let cleanupAutoCorrect = null;

    const applyInlineEditorSettings = () => {
      if (isDisposed) return;
      try {
        const editorInstance =
          replyQuillRef.current && typeof replyQuillRef.current.getEditor === "function"
            ? replyQuillRef.current.getEditor()
            : null;
        const editorRoot =
          editorInstance?.root || document.querySelector(".inline-reply-quill .ql-editor");
        if (editorRoot) {
          editorRoot.setAttribute("spellcheck", spellingCheck ? "true" : "false");
          editorRoot.setAttribute("autocorrect", autoCorrect ? "on" : "off");
          editorRoot.setAttribute("autocapitalize", autoCorrect ? "sentences" : "off");
          editorRoot.setAttribute("data-gramm", grammarCheck ? "true" : "false");
          editorRoot.setAttribute("data-enable-grammarly", grammarCheck ? "true" : "false");
        }
        if (editorInstance) {
          const detach = attachQuillAutoCorrect(editorInstance, () => autoCorrectRef.current);
          if (typeof detach === "function") {
            cleanupAutoCorrect = detach;
          }
        }
      } catch (err) {
        console.warn("Could not apply inline reply editor auto-correct:", err);
      }
    };

    applyInlineEditorSettings();
    const timer = setTimeout(applyInlineEditorSettings, 150);
    return () => {
      isDisposed = true;
      clearTimeout(timer);
      if (typeof cleanupAutoCorrect === "function") cleanupAutoCorrect();
    };
  }, [showReply, replyMode, spellingCheck, autoCorrect, grammarCheck, email?.uid, email?.id]);
  const [uploading, setUploading] = useState(false);
  const draftIdRef = React.useRef(null);
  const draftInitPromiseRef = React.useRef(null);
  const activeUploadsCountRef = React.useRef(0);
  const cancelledAttachmentIdsRef = React.useRef(new Set());
  const uploadControllersRef = React.useRef(new Map());
  const emailSessionKeyRef = React.useRef(`${email?.uid ?? ""}::${email?.id ?? ""}::${user?.email ?? ""}`);
  const forwardPreloadedKeyRef = React.useRef(null);
  const resetForwardRecipientState = useCallback(() => {
    if (forwardDebounceTimerRef.current) {
      clearTimeout(forwardDebounceTimerRef.current);
      forwardDebounceTimerRef.current = null;
    }
    setForwardTo("");
    setForwardToInputValue("");
    setForwardSuggestions([]);
    setShowForwardSuggestions(false);
    setForwardHighlightedIndex(0);
    setIsLoadingForwardSuggestions(false);
  }, []);

  // Restore inline Reply / Reply All / Forward editor when user clicks Undo Send
  useEffect(() => {
    const handleRestoreInlineReply = (event) => {
      const detail = event?.detail;
      if (!detail || detail.handled || !email) return;

      const targetUid = detail.sourceEmailUid !== undefined && detail.sourceEmailUid !== null
        ? String(detail.sourceEmailUid)
        : null;
      const currentUid = (email.uid ?? email.id) !== undefined && (email.uid ?? email.id) !== null
        ? String(email.uid ?? email.id)
        : null;
      const targetMsgId = (detail.inReplyTo || "").trim();
      const currentMsgId = (email.messageId || "").trim();

      const uidMatches = targetUid && currentUid && targetUid === currentUid;
      const msgMatches = !targetUid && targetMsgId && currentMsgId && targetMsgId === currentMsgId;
      if (!uidMatches && !msgMatches) return;

      detail.handled = true;
      const restoredMode = detail.replyMode || "reply";
      setReplyMode(restoredMode);
      setShowReplyModeMenu(false);
      setReplyBody(detail.body || "");
      setReplyCc(detail.cc || "");

      if (restoredMode === "forward") {
        setForwardTo(detail.forwardTo || detail.to || "");
        setForwardToInputValue("");
      } else {
        resetForwardRecipientState();
      }

      if (detail.draftId) {
        draftIdRef.current = detail.draftId;
        setDraftId(detail.draftId);
      }

      if (Array.isArray(detail.attachments) && detail.attachments.length > 0) {
        const normalizedRestoredAtts = detail.attachments.map((att) =>
          typeof att === "string" ? { fileName: att, name: att, size: 0 } : att
        );
        updateAttachmentsState(normalizedRestoredAtts);
        saveDraftAttachments({
          draftId: detail.draftId || null,
          uid: detail.draftUid || (detail.draftId ? String(detail.draftId) : null),
          to: detail.to || "",
          subject: detail.subject || "",
          attachments: normalizedRestoredAtts,
        });
      }

      setShowReply(true);
    };

    window.addEventListener("bnx-restore-inline-reply", handleRestoreInlineReply);
    return () => window.removeEventListener("bnx-restore-inline-reply", handleRestoreInlineReply);
  }, [email, resetForwardRecipientState, updateAttachmentsState]);

  const triggerForwardSuggestionsSearch = useCallback((val) => {
    if (forwardDebounceTimerRef.current) {
      clearTimeout(forwardDebounceTimerRef.current);
    }
    const clean = (val || "").trim();
    if (!clean) {
      setForwardSuggestions([]);
      setShowForwardSuggestions(false);
      setIsLoadingForwardSuggestions(false);
      return;
    }

    const currentReqId = forwardSearchReqIdRef.current + 1;
    forwardSearchReqIdRef.current = currentReqId;

    const existingSet = new Set(forwardRecipientChips.map((c) => c.toLowerCase()));
    const { suggestions: localMatches, isCompleteValidEmail, needsDatabaseLookup } =
      filterRecipientSuggestions(forwardContacts, clean, 10, existingSet);

    setForwardSuggestions(localMatches);
    setShowForwardSuggestions(localMatches.length > 0);
    setForwardHighlightedIndex(0);

    setIsLoadingForwardSuggestions(true);
    forwardDebounceTimerRef.current = setTimeout(async () => {
      try {
        if (needsDatabaseLookup) {
          const res = await mailAPI.lookupUser(clean);
          if (forwardSearchReqIdRef.current !== currentReqId) return;
          const dbUser = res?.data?.data || (res?.data && res.data.email ? res.data : null);
          if (dbUser && dbUser.email) {
            const merged = filterOutExistingRecipients(
              mergeRecipientSuggestions(localMatches, [dbUser], clean, 10),
              existingSet
            );
            setForwardSuggestions(merged);
            setShowForwardSuggestions(merged.length > 0);
          }
        } else {
          const res = await mailAPI.autocompleteRecipients(clean, 10, "contacts");
          if (forwardSearchReqIdRef.current !== currentReqId) return;
          const serverData = res?.data?.data || res?.data || [];
          if (Array.isArray(serverData)) {
            const merged = filterOutExistingRecipients(
              mergeRecipientSuggestions(localMatches, serverData, clean, 10),
              existingSet
            );
            setForwardSuggestions(merged);
            setShowForwardSuggestions(merged.length > 0);
          }
        }
      } catch {
        // Keep local matches if server query fails
      } finally {
        if (forwardSearchReqIdRef.current === currentReqId) {
          setIsLoadingForwardSuggestions(false);
        }
      }
    }, 250);
  }, [forwardRecipientChips, forwardContacts]);

  const handleAddForwardRecipientChip = useCallback((emailToAdd) => {
    if (!emailToAdd) return;
    const clean = String(emailToAdd).trim();
    if (!clean) return;

    const isExisting = (forwardContacts || []).some((c) => c.email?.toLowerCase() === (extractCleanEmail(clean) || clean).toLowerCase());
    if (!isExisting && !isValidRecipientEntry(clean)) {
      toast.error("Please enter a complete, valid email address (e.g. name@example.com)");
      return;
    }

    const chipEmail = extractCleanEmail(clean) || clean;
    const exists = forwardRecipientChips.some((c) => c.toLowerCase() === chipEmail.toLowerCase());
    if (!exists) {
      const updated = [...forwardRecipientChips, chipEmail];
      setForwardTo(updated.join(", "));
    }

    setForwardToInputValue("");
    setShowForwardSuggestions(false);
    setForwardSuggestions([]);
    setForwardHighlightedIndex(0);
    if (forwardInputRef.current) {
      forwardInputRef.current.focus();
    }
  }, [forwardContacts, forwardRecipientChips]);

  const handleRemoveForwardRecipientChip = useCallback((idxToRemove) => {
    const updated = forwardRecipientChips.filter((_, idx) => idx !== idxToRemove);
    setForwardTo(updated.join(", "));
    if (forwardInputRef.current) {
      forwardInputRef.current.focus();
    }
  }, [forwardRecipientChips]);

  const handleForwardInputChange = useCallback((e) => {
    const val = e.target.value;
    if (val.includes(",") || val.includes(";")) {
      const parts = val.split(/[,;]/);
      const trailing = parts.pop() || "";
      const completeAddrs = parts.map((p) => p.trim()).filter(Boolean);
      if (completeAddrs.length > 0) {
        const newChips = [...forwardRecipientChips];
        completeAddrs.forEach((addr) => {
          const isExisting = (forwardContacts || []).some((c) => c.email?.toLowerCase() === addr.toLowerCase());
          if (isExisting || isValidEmailAddress(addr)) {
            if (!newChips.some((c) => c.toLowerCase() === addr.toLowerCase())) {
              newChips.push(addr);
            }
          }
        });
        setForwardTo(newChips.join(", "));
      }
      setForwardToInputValue(trailing);
      triggerForwardSuggestionsSearch(trailing);
      return;
    }

    setForwardToInputValue(val);
    triggerForwardSuggestionsSearch(val);
  }, [forwardRecipientChips, forwardContacts, triggerForwardSuggestionsSearch]);

  const handleForwardInputFocus = useCallback(() => {
    if (forwardContacts.length === 0) {
      setForwardContacts(getStoredContacts(user?.email));
    }
    if (forwardToInputValue.trim().length > 0) {
      triggerForwardSuggestionsSearch(forwardToInputValue);
    }
  }, [forwardContacts.length, forwardToInputValue, triggerForwardSuggestionsSearch, user?.email]);

  const handleForwardInputBlur = useCallback(() => {
    setTimeout(() => {
      setShowForwardSuggestions(false);
    }, 200);
  }, []);

  const handleForwardInputKeyDown = useCallback((e) => {
    e.stopPropagation();
    if (showForwardSuggestions && forwardSuggestions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setForwardHighlightedIndex((prev) => (prev + 1) % forwardSuggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setForwardHighlightedIndex((prev) => (prev - 1 + forwardSuggestions.length) % forwardSuggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (forwardSuggestions[forwardHighlightedIndex]?.email) {
          handleAddForwardRecipientChip(forwardSuggestions[forwardHighlightedIndex].email);
          return;
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setShowForwardSuggestions(false);
        return;
      }
    }

    if (e.key === "Enter" || e.key === "," || e.key === ";") {
      e.preventDefault();
      if (forwardToInputValue.trim().length > 0) {
        handleAddForwardRecipientChip(forwardToInputValue.trim());
      }
      return;
    }

    if (e.key === "Backspace" && (!forwardToInputValue || forwardToInputValue.length === 0)) {
      if (forwardRecipientChips.length > 0) {
        e.preventDefault();
        handleRemoveForwardRecipientChip(forwardRecipientChips.length - 1);
      }
    }
  }, [
    showForwardSuggestions,
    forwardSuggestions,
    forwardHighlightedIndex,
    forwardToInputValue,
    forwardRecipientChips,
    handleAddForwardRecipientChip,
    handleRemoveForwardRecipientChip,
  ]);

  const replyStateRef = React.useRef({ replyMode, forwardTo, forwardToInputValue, replyCc, replyBody });
  replyStateRef.current = {
    replyMode,
    forwardTo: resolveEffectiveRecipientList(forwardTo, forwardToInputValue, forwardContacts).recipientString || forwardTo,
    forwardToInputValue,
    replyCc,
    replyBody,
  };

  const computeReplyAllCc = useCallback(() => {
    const selfEmail = normalizeEmail(user?.email || user?.username);
    const senderNorm = normalizeEmail(cleanSenderEmail);
    const seen = new Set([selfEmail, senderNorm].filter(Boolean));
    const collected = [];
    const addRaw = (rawList) => {
      if (!rawList) return;
      splitAddresses(rawList)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((entry) => {
          const norm = extractCleanEmail(entry).toLowerCase();
          if (norm && isValidEmailAddress(norm) && !seen.has(norm)) {
            seen.add(norm);
            collected.push(norm);
          }
        });
    };
    addRaw(email?.to);
    addRaw(email?.cc);
    return collected.join(", ");
  }, [email?.to, email?.cc, cleanSenderEmail, user?.email, user?.username]);

  const buildReplySubject = useCallback(() => {
    const subj = email?.subject || "";
    if (replyMode === "forward") {
      return subj.startsWith("Fwd:") ? subj : `Fwd: ${subj}`;
    }
    return subj.startsWith("Re:") ? subj : `Re: ${subj}`;
  }, [email?.subject, replyMode]);

  const buildReplyHeaders = useCallback((emailObj) => {
    const rawMsgId = (emailObj?.messageId || "").trim();
    const existingRefs = (emailObj?.references || "").trim();
    if (!rawMsgId) {
      return {
        inReplyTo: undefined,
        references: existingRefs || undefined,
      };
    }
    let mergedRefs = rawMsgId;
    if (existingRefs) {
      const tokens = existingRefs.split(/\s+/).filter(Boolean);
      mergedRefs = tokens.includes(rawMsgId) ? existingRefs : `${existingRefs} ${rawMsgId}`;
    }
    return {
      inReplyTo: rawMsgId,
      references: mergedRefs,
    };
  }, []);

  const hasVisibleContentOrInlineImage = useCallback((html) => {
    const str = html || "";
    const strippedText = str.replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").trim();
    if (strippedText.length > 0) return true;
    return /<img\b[^>]*\bsrc\s*=\s*["'][^"']+["']/i.test(str);
  }, []);

  const invalidateReplyDraftId = useCallback((failedId = null) => {
    if (failedId === null || String(draftIdRef.current) === String(failedId)) {
      draftIdRef.current = null;
      setDraftId(null);
    }
  }, []);

  const ensureReplyDraftId = useCallback(async (arg = null) => {
    const opts = (arg && typeof arg === "object") ? arg : { overrideMode: arg };
    const { overrideMode = null, forceNew = false } = opts;

    if (!forceNew) {
      if (draftIdRef.current) return draftIdRef.current;
      if (draftId) {
        draftIdRef.current = draftId;
        return draftId;
      }
      if (draftInitPromiseRef.current) return draftInitPromiseRef.current;
    }

    const latestState = replyStateRef.current;
    const effectiveMode = overrideMode || latestState.replyMode;
    const startedSessionKey = emailSessionKeyRef.current;
    const initPromise = (async () => {
      const bodyToSave = hasVisibleContentOrInlineImage(latestState.replyBody) ? latestState.replyBody : "<p>&nbsp;</p>";
      const subj = email?.subject || "";
      const effectiveSubject = effectiveMode === "forward"
        ? (subj.startsWith("Fwd:") ? subj : `Fwd: ${subj}`)
        : (subj.startsWith("Re:") ? subj : `Re: ${subj}`);
      const payload = {
        to: effectiveMode === "forward" ? (latestState.forwardTo || "") : cleanSenderEmail,
        cc: effectiveMode === "replyAll" ? (latestState.replyCc || "") : "",
        bcc: "",
        subject: clampDraftSubject(effectiveSubject, "(No Subject)"),
        body: bodyToSave,
        isHtml: true,
      };
      const draftRes = await mailAPI.createDbDraft(payload);
      if (draftRes.data?.success && draftRes.data?.data?.id) {
        const createdId = draftRes.data.data.id;
        if (emailSessionKeyRef.current === startedSessionKey) {
          draftIdRef.current = createdId;
          setDraftId(createdId);
        }
        return createdId;
      }
      throw new Error(draftRes.data?.message || "Failed to initialize draft session");
    })();

    draftInitPromiseRef.current = initPromise;
    try {
      return await initPromise;
    } finally {
      if (draftInitPromiseRef.current === initPromise) {
        draftInitPromiseRef.current = null;
      }
    }
  }, [draftId, cleanSenderEmail, email?.subject, hasVisibleContentOrInlineImage]);

  const uploadSingleReplyFile = useCallback(async (file, existingTempId = null, extraMeta = {}) => {
    const preparedFile = prepareUploadFile(file);
    if (!existingTempId) {
      const sizeCheck = validateSingleAttachmentFile(preparedFile, attachmentsRef.current);
      if (!sizeCheck.valid) {
        toast.error(sizeCheck.error);
        return null;
      }
    }
    const tempId = existingTempId || `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const isImage = isImageFileName(preparedFile.name) || preparedFile.type?.startsWith("image/");
    const localPreviewUrl = isImage && preparedFile instanceof Blob ? URL.createObjectURL(preparedFile) : null;
    const startedSessionKey = emailSessionKeyRef.current;

    if (preparedFile instanceof Blob) {
      storeInMemoryFile(preparedFile.name, preparedFile);
    }

    updateAttachmentsState((prev) => {
      const existing = prev.find((a) => a.tempId === tempId);
      if (existing?.previewUrl && localPreviewUrl && existing.previewUrl !== localPreviewUrl) {
        URL.revokeObjectURL(existing.previewUrl);
      }
      const optimisticEntry = {
        ...(existing || {}),
        ...extraMeta,
        tempId,
        fileName: preparedFile.name,
        size: preparedFile.size || 0,
        filePath: "",
        thumbnailPath: "",
        rawFile: preparedFile,
        previewUrl: localPreviewUrl,
        uploading: true,
        progress: 0,
        uploadError: null,
      };
      if (existing) {
        return prev.map((a) => (a.tempId === tempId ? optimisticEntry : a));
      }
      return [...prev, optimisticEntry];
    });

    activeUploadsCountRef.current += 1;
    setUploading(true);

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (controller) {
      uploadControllersRef.current.set(tempId, controller);
    }

    const isAbortedForSession = () =>
      cancelledAttachmentIdsRef.current.has(tempId) || emailSessionKeyRef.current !== startedSessionKey;

    let activeDraftId = null;
    try {
      toast.loading(`Uploading ${preparedFile.name}...`, { id: `upload-${tempId}` });
      const uploadOutcome = await uploadDraftAttachmentWithRecovery({
        file: preparedFile,
        ensureDraftId: (opts) => ensureReplyDraftId({ ...(opts || {}), overrideMode: extraMeta?.modeOverride || null }),
        invalidateDraftId: invalidateReplyDraftId,
        signal: controller?.signal,
        isAborted: isAbortedForSession,
        onProgress: (pct) => {
          updateAttachmentsState((prev) =>
            prev.map((item) => (item.tempId === tempId && item.uploading ? { ...item, progress: pct } : item))
          );
        },
      });
      activeDraftId = uploadOutcome.activeDraftId;

      if (uploadOutcome.aborted || isAbortedForSession()) {
        cancelledAttachmentIdsRef.current.delete(tempId);
        if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
        if (activeDraftId && uploadOutcome.storedName) {
          mailAPI.removeDraftAttachment(activeDraftId, uploadOutcome.storedName).catch(() => {});
        }
        toast.dismiss(`upload-${tempId}`);
        return null;
      }

      const { info, storedName, size } = uploadOutcome;
      const latestState = replyStateRef.current;
      const recipient = (extraMeta?.modeOverride || latestState.replyMode) === "forward" ? latestState.forwardTo : cleanSenderEmail;
      const subjectVal = buildReplySubject();

      const uploadedAtt = {
        ...extraMeta,
        tempId,
        ...info,
        fileName: storedName,
        size,
        filePath: info.filePath || "",
        thumbnailPath: info.thumbnailPath || "",
        rawFile: preparedFile,
        previewUrl: localPreviewUrl,
        uploading: false,
        progress: 100,
        uploadError: null,
      };

      updateAttachmentsState((prev) => {
        const next = prev.map((item) => (item.tempId === tempId ? uploadedAtt : item));
        saveDraftAttachments({
          draftId: activeDraftId,
          to: recipient,
          subject: subjectVal,
          attachments: next.filter((a) => !a.uploading && !a.uploadError && a.filePath),
        });
        return next;
      });
      toast.success(`${storedName} uploaded`, { id: `upload-${tempId}` });
      return uploadedAtt;
    } catch (err) {
      const isCanceled = err?.name === "CanceledError" || err?.code === "ERR_CANCELED" || err?.message === "canceled";
      if (isCanceled || isAbortedForSession()) {
        cancelledAttachmentIdsRef.current.delete(tempId);
        if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
        toast.dismiss(`upload-${tempId}`);
        return null;
      }
      const attemptedDraftId = activeDraftId || err?._draftIdAttempted || draftIdRef.current;
      console.error("Attachment upload error:", {
        endpoint: attemptedDraftId ? `/api/mail/drafts/${attemptedDraftId}/attachments` : "/api/mail/drafts",
        fileName: preparedFile.name,
        fileType: preparedFile.type,
        fileSize: preparedFile.size,
        status: err?.response?.status,
        responseData: err?.response?.data,
        message: err?.message,
      });
      const errMsg = formatUploadErrorMessage(err, preparedFile.name, preparedFile.size);
      updateAttachmentsState((prev) =>
        prev.map((item) =>
          item.tempId === tempId ? { ...item, uploading: false, progress: 0, uploadError: errMsg } : item
        )
      );
      toast.error(errMsg, { id: `upload-${tempId}` });
      return null;
    } finally {
      uploadControllersRef.current.delete(tempId);
      activeUploadsCountRef.current = Math.max(0, activeUploadsCountRef.current - 1);
      setUploading(activeUploadsCountRef.current > 0);
    }
  }, [ensureReplyDraftId, invalidateReplyDraftId, cleanSenderEmail, buildReplySubject, updateAttachmentsState]);

  const preloadInlineForwardAttachments = useCallback(async (targetEmail) => {
    const names = getForwardableAttachmentNames(targetEmail);
    if (names.length === 0) return;

    const uidKey = String(targetEmail?.uid ?? targetEmail?.id ?? "");
    const forwardKey = `${uidKey}::${names.join("|")}`;
    if (forwardPreloadedKeyRef.current === forwardKey) return;
    forwardPreloadedKeyRef.current = forwardKey;

    const resolveFallbackFolder = () => {
      if (isArchiveFolder) return "Archive";
      if (isSentMail) return "Sent";
      return currentFolder || "INBOX";
    };

    const startedSessionKey = emailSessionKeyRef.current;
    const tasks = names.map(async (fileName, idx) => {
      const tempId = `fwd-att-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
      updateAttachmentsState((prev) => {
        if (prev.some((a) => (a.fileName || a.name) === fileName && (a.uploading || a.filePath))) {
          return prev;
        }
        return [
          ...prev,
          {
            tempId,
            fileName,
            size: 0,
            filePath: "",
            thumbnailPath: "",
            previewUrl: null,
            uploading: true,
            uploadError: null,
            isOriginalForward: true,
            sourceEmail: targetEmail,
          },
        ];
      });

      activeUploadsCountRef.current += 1;
      setUploading(true);
      try {
        const fetchedFile = await fetchOriginalAttachmentFile(targetEmail, fileName, resolveFallbackFolder());
        if (cancelledAttachmentIdsRef.current.has(tempId) || emailSessionKeyRef.current !== startedSessionKey) {
          cancelledAttachmentIdsRef.current.delete(tempId);
          updateAttachmentsState((prev) => prev.filter((a) => a.tempId !== tempId));
          return;
        }
        await uploadSingleReplyFile(fetchedFile, tempId, {
          isOriginalForward: true,
          sourceEmail: targetEmail,
          modeOverride: "forward",
        });
      } catch (err) {
        const errMsg = err?.response?.data?.message || err?.message || `Failed to load ${fileName}`;
        if (!cancelledAttachmentIdsRef.current.has(tempId) && emailSessionKeyRef.current === startedSessionKey) {
          updateAttachmentsState((prev) =>
            prev.map((a) =>
              a.tempId === tempId ? { ...a, uploading: false, uploadError: errMsg } : a
            )
          );
          toast.error(errMsg);
        } else {
          cancelledAttachmentIdsRef.current.delete(tempId);
        }
      } finally {
        activeUploadsCountRef.current = Math.max(0, activeUploadsCountRef.current - 1);
        setUploading(activeUploadsCountRef.current > 0);
      }
    });

    await Promise.all(tasks);
  }, [currentFolder, isArchiveFolder, isSentMail, uploadSingleReplyFile, updateAttachmentsState]);

  const clearPreloadedForwardAttachments = useCallback(() => {
    forwardPreloadedKeyRef.current = null;
    const activeDraftId = draftIdRef.current || draftId;
    updateAttachmentsState((prev) => {
      let changed = false;
      const kept = [];
      for (const item of prev) {
        if (item?.isOriginalForward) {
          changed = true;
          if (item.tempId && item.uploading) {
            cancelledAttachmentIdsRef.current.add(item.tempId);
          }
          const ctrl = item.tempId ? uploadControllersRef.current.get(item.tempId) : null;
          if (ctrl) {
            try { ctrl.abort(); } catch {}
            uploadControllersRef.current.delete(item.tempId);
          }
          if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
          if (activeDraftId && item?.filePath && !item?.uploadError && !item?.uploading) {
            const fname = item.fileName || item.name;
            if (fname) {
              mailAPI.removeDraftAttachment(activeDraftId, fname).catch(() => {});
            }
          }
        } else {
          kept.push(item);
        }
      }
      return changed ? kept : prev;
    });
  }, [draftId, updateAttachmentsState]);

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (e.target) e.target.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (files.length === 0) return;

    const batchSeen = [];
    const uniqueFiles = [];
    for (const file of files) {
      if (isDuplicateAttachment(attachmentsRef.current, file) || isDuplicateAttachment(batchSeen, file)) {
        toast(`"${file.name}" is already attached.`, { icon: "ℹ️" });
        continue;
      }
      batchSeen.push(file);
      uniqueFiles.push(file);
    }
    if (uniqueFiles.length === 0) return;

    const { validFiles, errors } = validateAttachmentFiles(uniqueFiles, attachmentsRef.current);
    errors.forEach(({ message }) => toast.error(message));
    if (validFiles.length === 0) return;

    await Promise.all(validFiles.map((file) => uploadSingleReplyFile(file)));
  };

  const handleRemoveAttachment = async (target) => {
    const targetTempId = typeof target === "object" ? target?.tempId : null;
    const fileName = typeof target === "string" ? target : (target?.fileName || target?.name || "");
    const targetItem = (attachmentsRef.current || []).find((a) =>
      targetTempId ? a.tempId === targetTempId : (a.fileName || a.name) === fileName
    );

    if (targetItem?.tempId) {
      if (targetItem.uploading) {
        cancelledAttachmentIdsRef.current.add(targetItem.tempId);
      }
      const ctrl = uploadControllersRef.current.get(targetItem.tempId);
      if (ctrl) {
        try { ctrl.abort(); } catch {}
        uploadControllersRef.current.delete(targetItem.tempId);
      }
    }

    updateAttachmentsState((prev) => {
      const removed = prev.filter((a) =>
        targetTempId ? a.tempId === targetTempId : a.fileName === fileName
      );
      removed.forEach((a) => {
        if (a?.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
      const next = prev.filter((a) =>
        targetTempId ? a.tempId !== targetTempId : a.fileName !== fileName
      );
      const activeDraftId = draftIdRef.current || draftId;
      if (activeDraftId) {
        saveDraftAttachments({
          draftId: activeDraftId,
          to: replyMode === "forward" ? forwardTo : cleanSenderEmail,
          subject: buildReplySubject(),
          attachments: next.filter((a) => !a.uploading && !a.uploadError),
        });
      }
      return next;
    });

    if (fileInputRef.current) fileInputRef.current.value = "";

    const activeDraftId = draftIdRef.current || draftId;
    if (fileName && activeDraftId) {
      removeDraftAttachmentFromStorage({
        draftId: activeDraftId,
        to: replyMode === "forward" ? forwardTo : cleanSenderEmail,
        subject: buildReplySubject(),
        fileName,
      });
    }

    if (!activeDraftId || !fileName || targetItem?.uploadError || targetItem?.uploading) {
      return;
    }

    try {
      toast.loading(`Removing ${fileName}...`, { id: "remove-attachment" });
      const res = await mailAPI.removeDraftAttachment(activeDraftId, fileName);
      if (res.data?.success) {
        toast.success("Attachment removed", { id: "remove-attachment" });
      } else {
        toast.dismiss("remove-attachment");
      }
    } catch (err) {
      console.warn("Failed to remove attachment on server:", err);
      toast.dismiss("remove-attachment");
    }
  };

  const [isCreatingInlineLabel, setIsCreatingInlineLabel] = useState(false);
  const [inlineLabelName, setInlineLabelName] = useState("");
  const [showMove, setShowMove] = useState(false);
  const [showSnooze, setShowSnooze] = useState(false);
  const [customSnooze, setCustomSnooze] = useState(false);
  const [customDateTime, setCustomDateTime] = useState("");

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        snoozeButtonRef.current &&
        snoozeButtonRef.current.contains(e.target)
      ) {
        return;
      }
      if (
        snoozeDropdownRef.current &&
        !snoozeDropdownRef.current.contains(e.target)
      ) {
        setShowSnooze(false);
        setCustomSnooze(false);
      }
      if (
        labelsButtonRef.current &&
        labelsButtonRef.current.contains(e.target)
      ) {
        return;
      }
      if (
        labelsDropdownRef.current &&
        !labelsDropdownRef.current.contains(e.target)
      ) {
        setShowLabels(false);
      }
      if (labelsRef.current && !labelsRef.current.contains(e.target) && !labelsDropdownRef.current) {
        setShowLabels(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowSnooze(false);
        setCustomSnooze(false);
        setShowLabels(false);
      }
    };
    if (showSnooze || showLabels) {
      document.addEventListener("mousedown", handleClickOutside);
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showSnooze, showLabels]);

  useEffect(() => {
    if (!showLabels) return;
    const updatePosition = () => {
      if (labelsButtonRef.current) {
        const rect = labelsButtonRef.current.getBoundingClientRect();
        const menuHeight = 320;
        const spaceBelow = window.innerHeight - rect.bottom;
        let topPosition;
        if (spaceBelow < menuHeight && rect.top > menuHeight) {
          topPosition = rect.top - menuHeight - 4;
        } else {
          topPosition = rect.bottom + 6;
        }
        const maxRight = Math.max(8, window.innerWidth - 264);
        const rightPosition = Math.max(8, Math.min(maxRight, window.innerWidth - rect.right));
        setLabelsCoords({ top: topPosition, right: rightPosition });
      }
    };
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [showLabels]);

  useEffect(() => {
    if (!showSnooze) return;
    const updatePosition = () => {
      if (snoozeButtonRef.current) {
        const rect = snoozeButtonRef.current.getBoundingClientRect();
        const menuHeight = 320;
        const spaceBelow = window.innerHeight - rect.bottom;
        let topPosition;
        if (spaceBelow < menuHeight && rect.top > menuHeight) {
          topPosition = rect.top - menuHeight - 4;
        } else {
          topPosition = rect.bottom + 6;
        }
        const maxRight = Math.max(8, window.innerWidth - 264);
        const rightPosition = Math.max(8, Math.min(maxRight, window.innerWidth - rect.right));
        setSnoozeCoords({ top: topPosition, right: rightPosition });
      }
    };
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [showSnooze]);

  const handleToggleSnooze = (e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (showSnooze) {
      setShowSnooze(false);
      setCustomSnooze(false);
      return;
    }
    if (snoozeButtonRef.current) {
      const rect = snoozeButtonRef.current.getBoundingClientRect();
      const menuHeight = 320;
      const spaceBelow = window.innerHeight - rect.bottom;
      let topPosition;
      if (spaceBelow < menuHeight && rect.top > menuHeight) {
        topPosition = rect.top - menuHeight - 4;
      } else {
        topPosition = rect.bottom + 6;
      }
      const maxRight = Math.max(8, window.innerWidth - 264);
      const rightPosition = Math.max(8, Math.min(maxRight, window.innerWidth - rect.right));
      setSnoozeCoords({ top: topPosition, right: rightPosition });
    }
    setShowSnooze(true);
    setCustomSnooze(false);
  };

  const handleSnoozeOption = async (targetUid, isoDate) => {
    if (isSnoozing) return;
    const prevSnoozed = isLocallySnoozed;
    const prevUntil = localSnoozeUntil;
    setIsSnoozing(true);
    try {
      setIsLocallySnoozed(true);
      setLocalSnoozeUntil(isoDate);
      setShowSnooze(false);
      setCustomSnooze(false);
      let ok = true;
      if (snoozeAction) {
        const targetFolder = email?.folderName || currentFolder || 'INBOX';
        ok = await snoozeAction(targetUid || email?.uid || email?.id, isoDate, targetFolder, email);
      }
      if (ok === false) {
        setIsLocallySnoozed(prevSnoozed);
        setLocalSnoozeUntil(prevUntil);
        return;
      }
      if (handleClose) {
        handleClose();
      }
    } catch (err) {
      console.error("Snooze error:", err);
      setIsLocallySnoozed(prevSnoozed);
      setLocalSnoozeUntil(prevUntil);
    } finally {
      setIsSnoozing(false);
    }
  };

  const handleUnsnoozeOption = async () => {
    const prevSnoozed = isLocallySnoozed;
    const prevUntil = localSnoozeUntil;
    try {
      setIsLocallySnoozed(false);
      setLocalSnoozeUntil(null);
      setShowSnooze(false);
      setCustomSnooze(false);
      let ok = true;
      if (unsnoozeAction) {
        ok = await unsnoozeAction(email?.uid ?? email?.id, email);
      }
      if (ok === false) {
        setIsLocallySnoozed(prevSnoozed);
        setLocalSnoozeUntil(prevUntil);
        return;
      }
      if (handleClose) {
        handleClose();
      }
    } catch (err) {
      console.error("Unsnooze error:", err);
      setIsLocallySnoozed(prevSnoozed);
      setLocalSnoozeUntil(prevUntil);
    }
  };

  const handleToggleLabels = (e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (showLabels) {
      setShowLabels(false);
      return;
    }
    // Pre-check currently applied labels
    const currentAppliedIds = new Set();
    (availableLabelOptions || []).forEach((opt) => {
      const isApplied = (localLabels || []).some((l) => matchesLabelIdentity(l, opt));
      if (isApplied) {
        currentAppliedIds.add(String(opt.id));
      }
    });
    setSelectedLabelIds(currentAppliedIds);

    if (labelsButtonRef.current) {
      const rect = labelsButtonRef.current.getBoundingClientRect();
      const menuHeight = 320;
      const spaceBelow = window.innerHeight - rect.bottom;
      let topPosition;
      if (spaceBelow < menuHeight && rect.top > menuHeight) {
        topPosition = rect.top - menuHeight - 4;
      } else {
        topPosition = rect.bottom + 6;
      }
      const rightPosition = Math.max(12, window.innerWidth - rect.right);
      setLabelsCoords({ top: topPosition, right: rightPosition });
    }
    setShowLabels(true);
    setShowSnooze(false);
  };

  const handleToggleLabelCheck = (labelId) => {
    const strId = String(labelId);
    setSelectedLabelIds((prev) => {
      const next = new Set(prev);
      if (next.has(strId)) {
        next.delete(strId);
      } else {
        next.add(strId);
      }
      return next;
    });
  };

  const handleSaveLabels = async () => {
    if (isSavingLabels) return;
    const emailUid = email?.uid ?? email?.id;
    if (!emailUid) {
      setShowLabels(false);
      return;
    }

    const targetFolder = isSentMail
      ? "Sent"
      : (email?.folderName || getFolder());
    const previouslyAssignedMap = new Map();
    (availableLabelOptions || []).forEach((opt) => {
      const isApplied = (localLabels || []).some((l) => matchesLabelIdentity(l, opt));
      if (isApplied) {
        previouslyAssignedMap.set(String(opt.id), opt);
      }
    });

    const toAdd = availableLabelOptions.filter(
      (lbl) => selectedLabelIds.has(String(lbl.id)) && (!previouslyAssignedMap.has(String(lbl.id)) || isSentMail)
    );
    const toRemove = availableLabelOptions.filter(
      (lbl) => !selectedLabelIds.has(String(lbl.id)) && previouslyAssignedMap.has(String(lbl.id))
    );

    if (toAdd.length === 0 && toRemove.length === 0) {
      setShowLabels(false);
      return;
    }

    // Calculate optimistic new local labels
    let updatedLocalLabels = [...(localLabels || [])];
    toRemove.forEach((remLbl) => {
      updatedLocalLabels = updatedLocalLabels.filter((l) => !matchesLabelIdentity(l, remLbl));
    });
    toAdd.forEach((addLbl) => {
      if (!updatedLocalLabels.some((l) => matchesLabelIdentity(l, addLbl))) {
        updatedLocalLabels.push(addLbl);
      }
    });

    const prevLabels = localLabels;
    setLocalLabels(updatedLocalLabels);
    if (email) {
      email.labels = updatedLocalLabels;
    }
    setShowLabels(false);
    setIsSavingLabels(true);

    try {
      // Execute removals
      for (const remLbl of toRemove) {
        if (removeLabelAction) {
          await removeLabelAction(emailUid, remLbl.id, targetFolder, true);
        }
      }
      // Execute additions
      for (const addLbl of toAdd) {
        if (applyLabelAction) {
          await applyLabelAction(emailUid, addLbl.id, targetFolder, true);
        }
      }

      // Dispatch global sync event
      window.dispatchEvent(
        new CustomEvent("bnx-email-labels-updated", {
          detail: { uid: emailUid, labels: updatedLocalLabels },
        })
      );
      toast.success(t("bulk_actions.labels_applied", "Labels updated successfully"));
    } catch (err) {
      console.error("Save labels error:", err);
      toast.error(t("bulk_actions.labels_error", "Failed to update labels"));
      setLocalLabels(prevLabels);
      if (email) {
        email.labels = prevLabels;
      }
    } finally {
      setIsSavingLabels(false);
    }
  };

  const handleRemoveLabelOption = async (labelId, labelName = null, prefKey = null) => {
    const strLabelId = String(labelId);
    const sysDef = findSystemLabelDefinition(labelName || strLabelId);
    const targetMatch = sysDef || { id: labelId, name: labelName || strLabelId, prefKey };
    const prevLabels = localLabels;
    const updated = (localLabels || []).filter((l) => !matchesLabelIdentity(l, targetMatch));
    setLocalLabels(updated);
    if (email) {
      email.labels = updated;
    }
    try {
      const targetFolder = isSentMail ? "Sent" : (email?.folderName || getFolder());
      if (removeLabelAction) {
        await removeLabelAction(email.uid ?? email.id, labelId, targetFolder);
      }
      window.dispatchEvent(
        new CustomEvent("bnx-email-labels-updated", {
          detail: { uid: email.uid ?? email.id, labels: updated },
        })
      );
    } catch (err) {
      console.error("Remove label error:", err);
      setLocalLabels(prevLabels);
      if (email) {
        email.labels = prevLabels;
      }
    }
  };

  const getOriginalEmailContentHTML = (emailObj) => {
    if (!emailObj) return "<div class=\"original-unavailable\">Original message unavailable</div>";

    const fromVal = emailObj.from || "";
    const toVal = emailObj.to || "";
    const dateVal = emailObj.sentDate
      ? formatDate(emailObj.sentDate)
      : emailObj.receivedDate
      ? formatDate(emailObj.receivedDate)
      : emailObj.date
      ? formatDate(emailObj.date)
      : emailObj.createdAt
      ? formatDate(emailObj.createdAt)
      : "";
    const subjectVal = emailObj.subject || "";

    let bodyContent = "";
    // Detect if content is HTML
    const isHtml = Boolean(
      emailObj.htmlBody ||
      (emailObj.isHtml && emailObj.body) ||
      (emailObj.body && isHtmlContentString(emailObj.body))
    );

    if (isHtml) {
      bodyContent = emailObj.htmlBody || emailObj.body;
    } else {
      const rawText = emailObj.body || emailObj.textPlain || "";
      if (rawText) {
        bodyContent = `<div style="white-space: pre-wrap;">${rawText}</div>`;
      } else {
        bodyContent = "<div class=\"original-unavailable\">Original message unavailable</div>";
      }
    }

    const escapedFrom = fromVal.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const escapedTo = toVal.replace(/</g, "&lt;").replace(/>/g, "&gt;");

    return `
      <br/><br/>
      <div class="gmail_quote" contenteditable="false" style="margin-top: 15px; border-top: 1px solid #e0e0e0; padding-top: 15px;">
        <div style="font-family: Arial, sans-serif; font-size: 12px; color: #5f6368; margin-bottom: 15px;">
          ---------- Forwarded message ----------<br/>
          <b>From:</b> ${escapedFrom}<br/>
          <b>To:</b> ${escapedTo}<br/>
          <b>Date:</b> ${dateVal}<br/>
          <b>Subject:</b> ${subjectVal}<br/>
        </div>
        <div style="font-family: inherit; font-size: inherit; color: inherit;">
          ${bodyContent}
        </div>
      </div>
    `;
  };

  const handleSendReply = async () => {
    let recipient = cleanSenderEmail;
    if (replyMode === 'forward') {
      const { recipientString, invalidTrailing } = resolveEffectiveRecipientList(
        forwardTo,
        forwardToInputValue,
        forwardContacts
      );
      if (invalidTrailing) {
        toast.error("Please enter a complete, valid email address (e.g. name@example.com)");
        return;
      }
      recipient = recipientString.trim();
    }
    if (!recipient) {
      toast.error("Recipient email is required");
      return;
    }
    const recipientCheck = normalizeRecipientList(recipient, "", forwardContacts);
    if (recipientCheck.invalidEntries.length > 0 || !recipientCheck.recipientString) {
      toast.error(`Invalid recipient email address: "${recipientCheck.invalidEntries[0] || recipient}"`);
      return;
    }
    recipient = recipientCheck.recipientString;

    let normalizedReplyCc = "";
    if (replyMode === 'replyAll' && replyCc && replyCc.trim()) {
      const ccCheck = normalizeRecipientList(replyCc, "", forwardContacts);
      if (ccCheck.invalidEntries.length > 0) {
        toast.error(`Invalid recipient email address: "${ccCheck.invalidEntries[0]}"`);
        return;
      }
      normalizedReplyCc = ccCheck.recipientString;
    }
    if (uploading || activeUploadsCountRef.current > 0 || (attachmentsRef.current || []).some((a) => a.uploading)) {
      toast.error("Please wait for files to finish uploading");
      return;
    }
    const failedAttachments = (attachmentsRef.current || []).filter((a) => a.uploadError);
    if (failedAttachments.length > 0) {
      toast.error("Some attachments failed to upload. Please retry or remove them before sending.");
      return;
    }

    for (const att of [...(attachmentsRef.current || [])]) {
      if (hasIncompleteOrMissingServerPath(att)) {
        const fName = att.fileName || att.name;
        let fileToUpload = att.rawFile instanceof Blob ? att.rawFile : null;
        if (!fileToUpload && att.sourceEmail && fName) {
          try {
            fileToUpload = await fetchOriginalAttachmentFile(att.sourceEmail, fName, currentFolder || "INBOX");
          } catch (dlErr) {
            toast.error(dlErr?.message || `Failed to load attachment ${fName}`);
            return;
          }
        }
        if (fileToUpload) {
          const uploaded = await uploadSingleReplyFile(fileToUpload, att.tempId, {
            isOriginalForward: att.isOriginalForward,
            sourceEmail: att.sourceEmail,
            modeOverride: replyMode,
          });
          if (!uploaded || !uploaded.filePath) {
            return;
          }
        }
      }
    }

    const latestAttachments = attachmentsRef.current || [];
    if (latestAttachments.some((a) => a.uploadError || !String(a.filePath || "").trim())) {
      toast.error("Some attachments are not ready yet. Please retry or remove them before sending.");
      return;
    }

    const readyAttachments = latestAttachments.filter((a) => !a.uploading && !a.uploadError && String(a.filePath || "").trim());
    const hasBodyContent = hasVisibleContentOrInlineImage(replyBody);
    if (!hasBodyContent && readyAttachments.length === 0) {
      toast.error("Message body cannot be empty");
      return;
    }

    if (sendingReplyRef.current) return;
    sendingReplyRef.current = true;
    setSendingReply(true);
    const toastId = toast.loading("Sending message...");
    try {
      const finalBody = hasBodyContent ? replyBody : "<p>&nbsp;</p>";
      const activeDraftId = draftIdRef.current || draftId;
      const cleanAttachments = buildCleanAttachmentsPayload(readyAttachments);

      const { inReplyTo, references } = buildReplyHeaders(email);
      const ccHeader = replyMode === 'replyAll' ? normalizedReplyCc : '';

      const payload = {
        to: recipient,
        subject: buildReplySubject(),
        body: finalBody,
        isHtml: true,
      };
      if (ccHeader) payload.cc = ccHeader;
      if (inReplyTo) payload.inReplyTo = inReplyTo;
      if (references) payload.references = references;
      if (cleanAttachments.length > 0) {
        payload.attachments = cleanAttachments;
      }
      if (activeDraftId) {
        payload.draftId = activeDraftId;
        payload.draftUid = String(activeDraftId);
        payload.uid = String(activeDraftId);
      }

      const { undoDelay: effectiveUndoDelay } = buildUndoSendRequestMeta(DEFAULT_UNDO_SEND_DELAY_SECONDS);

      payload.undoDelay = effectiveUndoDelay;
      payload.replyMode = replyMode;
      if (email?.uid !== undefined && email?.uid !== null) {
        payload.sourceEmailUid = String(email.uid);
        payload.sourceFolder = email?.folderName || currentFolder || 'INBOX';
      }

      const rawComposeSnapshot = {
        editorType: 'inline',
        replyMode,
        to: recipient,
        cc: ccHeader,
        forwardTo: replyMode === 'forward' ? recipient : '',
        subject: payload.subject,
        body: finalBody,
        attachments: [...readyAttachments],
        draftId: activeDraftId,
        draftUid: activeDraftId ? String(activeDraftId) : null,
        inReplyTo,
        references,
        sourceEmailUid: email?.uid !== undefined && email?.uid !== null ? String(email.uid) : null,
        sourceFolder: email?.folderName || currentFolder || 'INBOX',
        originalEmail: email,
        mode: 'mail',
      };

      let res;
      if (activeDraftId) {
        try {
          await mailAPI.createDbDraft({
            id: activeDraftId,
            ...payload,
            subject: clampDraftSubject(payload.subject, "(No Subject)"),
            bcc: "",
            isHtml: true,
          });
        } catch (draftSyncErr) {
          console.warn("Draft sync before reply send failed, continuing with send:", draftSyncErr);
        }
        res = await mailAPI.send(payload);
      } else {
        res = await mailAPI.send(payload);
      }

      if (res.data?.success) {
        if (toastId) toast.dismiss(toastId);

        const {
          respData,
          isQueuedPending,
          resolvedSendId,
          resolvedDelay,
          resolvedExpiresAt,
        } = resolveUndoSendMetadata(res, effectiveUndoDelay);

        readyAttachments.forEach((att) => {
          if (att?.fileName && att?.rawFile instanceof Blob) {
            storeInMemoryFile(att.fileName, att.rawFile);
          }
        });

        const sentEmailData = {
          from: user?.email,
          senderEmail: user?.email,
          senderName: user?.name,
          to: recipient,
          recipientEmail: recipient,
          cc: ccHeader,
          subject: payload.subject,
          body: finalBody,
          htmlBody: finalBody,
          isHtml: true,
          inReplyTo,
          references,
          attachments: cleanAttachments,
          isImportant: false,
          important: false,
          readReceiptRequested: false,
          readReceiptId: null,
          readReceiptStatus: null,
          readReceiptRespondedAt: null,
        };

        if (resolvedSendId && isQueuedPending && typeof startUndoSend === 'function') {
          startUndoSend({
            sendId: resolvedSendId,
            expiresAt: resolvedExpiresAt,
            delaySeconds: resolvedDelay,
            emailData: sentEmailData,
            rawComposeSnapshot,
          });
        } else {
          toast.success("Email sent", { id: "send-email-toast" });
        }

        if (replyMode === 'forward') {
          recordSentRecipient(user?.email, recipient);
        }

        if (!(resolvedSendId && isQueuedPending)) {
          clearDraftAttachments({
            draftId: activeDraftId,
            to: recipient,
            subject: payload.subject,
          });
        }

        setShowReply(false);
        setShowReplyModeMenu(false);
        setReplyBody("");
        setReplyCc("");
        resetForwardRecipientState();
        draftIdRef.current = null;
        draftInitPromiseRef.current = null;
        forwardPreloadedKeyRef.current = null;
        setDraftId(null);
        updateAttachmentsState((prev) => {
          if (!(resolvedSendId && isQueuedPending)) {
            prev.forEach((item) => {
              if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
            });
          }
          return [];
        });

        if (handleEmailSent) {
          handleEmailSent({
            draftId: activeDraftId,
            draftUid: null,
            sentEmail: {
              ...respData,
              sendId: resolvedSendId,
              expiresAt: resolvedExpiresAt,
              delaySeconds: resolvedDelay,
              isPendingUndo: isQueuedPending && Boolean(resolvedSendId),
            },
            wasStarred: false,
            rawComposeSnapshot,
            emailData: sentEmailData,
          });
        } else if (fetchEmails) {
          fetchEmails(currentFolder || "inbox", true);
        }
      } else {
        throw new Error(res.data?.message || "Failed to send email");
      }
    } catch (err) {
      console.error("[SendEmail][EmailDetails] Error details:", {
        message: err?.message,
        status: err?.response?.status,
        responseData: err?.response?.data,
        requestUrl: err?.config?.url,
        requestPayload: err?.config?.data,
        error: err,
      });
      toast.error(err.response?.data?.message || err.message || "Failed to send email", { id: toastId });
    } finally {
      sendingReplyRef.current = false;
      setSendingReply(false);
    }
  };

  // Report Modal State
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportLoading, setReportLoading] = useState(false);

  const handleReportSubmit = async () => {
    if (!reportReason) {
      toast.error("Please select a reason for reporting");
      return;
    }
    
    setReportLoading(true);
    try {
      await reportAPI.submitReport({
        reportedEmail: cleanSenderEmail,
        subject: email.subject || "(No Subject)",
        reason: reportReason
      });
      const targetUid = email?.uid ?? email?.id;
      if (targetUid !== undefined && targetUid !== null && typeof handleMarkSpam === "function" && !isSpamMode) {
        await handleMarkSpam(targetUid, email?.folderName || currentFolder || "INBOX", true);
      }
      toast.success("Reported as spam and moved to Spam folder.");
      setShowReportModal(false);
      setReportReason("");
      if (!isSpamMode) {
        if (onBack) onBack();
        else if (onClose) onClose();
      }
    } catch (err) {
      console.error("Failed to submit report:", err);
      toast.error("Failed to submit report. Please try again.");
    } finally {
      setReportLoading(false);
    }
  };

  const handlePrint = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'absolute';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write('<html><head><title>Print Email</title>');
    doc.write(`<base href="${window.location.origin}/" />`);
    doc.write(`
      <style>
        body { font-family: sans-serif; padding: 20px; color: #000; background: #fff; }
        .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #ccc; padding-bottom: 15px; margin-bottom: 20px; }
        .logo-container { display: flex; align-items: center; gap: 8px; font-size: 24px; font-weight: bold; color: #135bec; }
        .logo-container img { height: 32px; }
        .logo-text-dark { color: #333; }
        .user-email { font-size: 14px; color: #555; font-weight: 500; }
        h2 { margin-bottom: 5px; font-size: 22px; }
        .meta { color: #555; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 1px solid #eee; font-size: 14px; line-height: 1.5; }
        .plaintext { white-space: pre-wrap; font-family: inherit; font-size: 14px; line-height: 1.5; }
      </style>
    `);
    doc.write('</head><body>');
    
    doc.write(`
      <div class="header">
        <div class="logo-container">
          <img src="${logo}" alt="BNX Mail Logo" />
          <span>BNX<span class="logo-text-dark">mail</span></span>
        </div>
        <div class="user-email">${user?.email || ''}</div>
      </div>
    `);

    doc.write(`<h2>${email.subject || "(No Subject)"}</h2>`);
    const escapedFrom = email.from ? email.from.replace(/</g, "&lt;").replace(/>/g, "&gt;") : "";
    const emailDate = email.sentDate || email.receivedDate || email.date || email.createdAt || email.timestamp || "";
    doc.write(`<div class="meta"><strong>From:</strong> ${escapedFrom}<br/><strong>Date:</strong> ${formatDate(emailDate)}</div>`);
    
    if (email.htmlBody) {
      doc.write(`<div>${email.htmlBody}</div>`);
    } else {
      const textContent = email.body || email.textPlain || "";
      doc.write(`<div class="plaintext">${textContent}</div>`);
    }
    
    doc.write('</body></html>');
    doc.close();

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 1000);
    }, 500);

    setShowMoreOptions(false);
  };

  const handleDownloadMessage = () => {
    toast.loading("Generating PDF...", { id: "pdf-download" });

    const escapedFrom = email.from ? email.from.replace(/</g, "&lt;").replace(/>/g, "&gt;") : "";
    
    let bodyHtml = "";
    if (email.htmlBody) {
      bodyHtml = `<div>${email.htmlBody}</div>`;
    } else {
      const textContent = email.body || email.textPlain || "";
      bodyHtml = `<div style="white-space:pre-wrap;font-family:inherit;font-size:14px;line-height:1.5;">${textContent}</div>`;
    }

    const fullHtml = `
      <div style="padding:20px;font-family:sans-serif;color:#000;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ccc;padding-bottom:15px;margin-bottom:20px;">
          <div style="display:flex;align-items:center;gap:8px;font-size:24px;font-weight:bold;color:#135bec;">
            <img src="${window.location.origin}${logo}" style="height:32px;" alt="BNX Mail Logo" />
            <span>BNX<span style="color:#333;">mail</span></span>
          </div>
          <div style="font-size:14px;color:#555;font-weight:500;">${user?.email || ''}</div>
        </div>
        <h2 style="margin-bottom:5px;font-size:22px;">${email.subject || "(No Subject)"}</h2>
        <div style="color:#555;margin-bottom:20px;padding-bottom:10px;border-bottom:1px solid #eee;font-size:14px;line-height:1.5;">
          <strong>From:</strong> ${escapedFrom}<br/>
          <strong>Date:</strong> ${formatDate(email.sentDate || email.receivedDate || email.date || email.createdAt || email.timestamp || "")}
        </div>
        ${bodyHtml}
      </div>
    `;

    const opt = {
      margin:       10,
      filename:     `${(email.subject || 'message').replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf`,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2, useCORS: true, allowTaint: true, logging: false },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(fullHtml).save().then(() => {
      toast.success("PDF Downloaded!", { id: "pdf-download" });
    }).catch(err => {
      console.error(err);
      toast.error("Failed to generate PDF", { id: "pdf-download" });
    });

    setShowMoreOptions(false);
  };

  const getRenderSnoozeOptions = () => {
    const iconMap = {
      later_today: <MdToday size={18} className="text-amber-500 shrink-0" />,
      tomorrow: <MdWbSunny size={18} className="text-yellow-500 shrink-0" />,
      this_weekend: <MdNightsStay size={18} className="text-purple-500 shrink-0" />,
      next_week: <MdUpdate size={18} className="text-emerald-500 shrink-0" />
    };
    return getStorageSnoozeOptions().map((opt) => ({
      ...opt,
      icon: iconMap[opt.key || opt.id] || <MdAccessTime size={18} className="text-blue-500 shrink-0" />
    }));
  };

  const getFolder = () => {
    const fallback = isArchiveFolder ? "Archive" : (isSentMail ? "Sent" : (currentFolder || "INBOX"));
    return resolveEmailFolderForAttachment(email, fallback);
  };

  const attachmentsKey = Array.isArray(email?.attachments)
    ? email.attachments
        .map((f) => (typeof f === "string" ? f : f?.fileName || f?.name || ""))
        .filter(Boolean)
        .join("|")
    : "";

  React.useEffect(() => {
    if (!email || !Array.isArray(email.attachments) || email.attachments.length === 0) {
      return () => {
        setImagePreviews((prev) => {
          Object.values(prev).forEach((url) => URL.revokeObjectURL(url));
          return {};
        });
      };
    }

    let isCancelled = false;
    setImagePreviews((prev) => {
      Object.values(prev).forEach((url) => URL.revokeObjectURL(url));
      return {};
    });

    email.attachments.forEach(async (fileItem) => {
      const fileName = typeof fileItem === "string" ? fileItem : (fileItem?.fileName || fileItem?.name || "");
      if (!fileName) return;
      const ext = fileName.split(".").pop().toLowerCase();
      const isImage = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"].includes(ext);
      if (!isImage) return;

      const isOptimisticPending = Boolean(email?.isPendingPreview || email?.isPendingUndo || email?.status === "PENDING_UNDO");
      if (isOptimisticPending) {
        const cachedBlob = getInMemoryFile(fileName);
        if (cachedBlob instanceof Blob && !isCancelled) {
          const blobUrl = URL.createObjectURL(cachedBlob);
          setImagePreviews((prev) => ({
            ...prev,
            [fileName]: blobUrl,
          }));
          return;
        }
        if (typeof fileItem === "object" && fileItem?.filePath) {
          try {
            const fetchPath = fileItem.filePath.startsWith("/") ? fileItem.filePath : `/${fileItem.filePath}`;
            const res = await api.get(fetchPath, { responseType: "blob" });
            if (isCancelled) return;
            const blobUrl = URL.createObjectURL(new Blob([res.data]));
            setImagePreviews((prev) => ({
              ...prev,
              [fileName]: blobUrl,
            }));
            return;
          } catch {}
        }
        if (!email?.uid || String(email.uid).startsWith("pending:")) {
          return;
        }
      }

      try {
        const res = await mailAPI.downloadAttachment(email.uid, fileName, getFolder());
        if (isCancelled) return;
        const blobUrl = URL.createObjectURL(new Blob([res.data]));
        setImagePreviews((prev) => ({
          ...prev,
          [fileName]: blobUrl,
        }));
      } catch (err) {
        if (email?.isPendingUndo || email?.status === "PENDING_UNDO") {
          const cachedBlob = getInMemoryFile(fileName);
          if (cachedBlob instanceof Blob && !isCancelled) {
            const blobUrl = URL.createObjectURL(cachedBlob);
            setImagePreviews((prev) => ({
              ...prev,
              [fileName]: blobUrl,
            }));
            return;
          }
        }
        console.error("Failed to load image preview for", fileName, err);
      }
    });

    return () => {
      isCancelled = true;
      setImagePreviews((prev) => {
        Object.values(prev).forEach((url) => URL.revokeObjectURL(url));
        return {};
      });
    };
  }, [email?.uid, email?.folderName, attachmentsKey]);

  const [previewFile, setPreviewFile] = useState(null);
  const [bounceDetails, setBounceDetails] = useState("");

  const currentEmailUidRef = useRef(email?.uid);
  React.useEffect(() => {
    // Only close/reset preview if user navigated to a different email (different uid)
    if (email?.uid && currentEmailUidRef.current && String(currentEmailUidRef.current) !== String(email.uid)) {
      setPreviewFile((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return null;
      });
    }
    currentEmailUidRef.current = email?.uid;
  }, [email?.uid]);

  // Clean up object URL when EmailDetails unmounts
  React.useEffect(() => {
    return () => {
      setPreviewFile((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return null;
      });
    };
  }, []);

  React.useEffect(() => {
    if (!email || !email.attachments) {
      setBounceDetails("");
      return;
    }
    const isBounce = email.from?.toLowerCase().includes('mailer-daemon') || email.from?.toLowerCase().includes('postmaster');
    if (!isBounce) {
      setBounceDetails("");
      return;
    }

    setBounceDetails("");
    email.attachments.forEach(async (fileItem) => {
      const file = typeof fileItem === "string" ? fileItem : (fileItem?.fileName || fileItem?.name || "");
      if (!file) return;
      const ext = file.split('.').pop().toLowerCase();
      // Skip known image/binary formats, try to read everything else as text for bounce messages
      if (!['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'zip'].includes(ext)) {
        try {
          const res = await mailAPI.downloadAttachment(email.uid, file, getFolder());
          const reader = new FileReader();
          reader.onload = () => {
            setBounceDetails(prev => prev + `\n\n--- Attachment: ${file} ---\n${reader.result}`);
          };
          reader.readAsText(new Blob([res.data]));
        } catch (e) {
          console.error("Failed to fetch bounce details", e);
        }
      }
    });
  }, [email?.uid, attachmentsKey]);

  const closePreview = () => {
    setPreviewFile((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  const handleDownloadAttachment = async (fileItemOrName) => {
    const fileName = typeof fileItemOrName === "string"
      ? fileItemOrName
      : (fileItemOrName?.fileName || fileItemOrName?.name || "attachment");
    try {
      if (previewFile?.rawFile instanceof Blob && previewFile.fileName === fileName) {
        const link = document.createElement("a");
        link.href = previewFile.blobUrl;
        link.setAttribute("download", fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
      const directRaw = (typeof fileItemOrName === "object" && fileItemOrName?.rawFile instanceof Blob)
        ? fileItemOrName.rawFile
        : (attachmentsRef.current.find((a) => (a.fileName || a.name) === fileName)?.rawFile || getInMemoryFile(fileName));
      const matchedItem = typeof fileItemOrName === "object"
        ? fileItemOrName
        : attachmentsRef.current.find((a) => (a.fileName || a.name) === fileName);

      toast.loading(`Downloading ${fileName}...`, { id: "download-attachment" });
      let blob = null;
      if (directRaw instanceof Blob && (matchedItem || email?.isPendingUndo || email?.status === "PENDING_UNDO")) {
        blob = directRaw;
      }
      if (!blob && matchedItem?.filePath) {
        try {
          const fetchPath = matchedItem.filePath.startsWith("/") ? matchedItem.filePath : `/${matchedItem.filePath}`;
          const res = await api.get(fetchPath, { responseType: "blob" });
          blob = new Blob([res.data], { type: getMimeType(fileName) });
        } catch {}
      }
      if (!blob) {
        try {
          const res = await mailAPI.downloadAttachment(email.uid, fileName, getFolder());
          blob = new Blob([res.data], { type: getMimeType(fileName) });
        } catch (dlErr) {
          if (directRaw instanceof Blob) {
            blob = directRaw;
          } else {
            throw dlErr;
          }
        }
      }
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 10000);
      toast.success(`${fileName} downloaded successfully`, { id: "download-attachment" });
    } catch (err) {
      console.error("Failed to download attachment:", err);
      toast.error("Failed to download attachment", { id: "download-attachment" });
    }
  };

  const handlePreviewAttachment = async (fileItem) => {
    try {
      const fileName = typeof fileItem === 'string' ? fileItem : (fileItem.fileName || fileItem.name);
      toast.loading(`Loading preview...`, { id: "preview-attachment" });
      const mime = getMimeType(fileName);
      
      let url = "";
      let textContent = "";
      const directRaw = fileItem?.rawFile instanceof Blob
        ? fileItem.rawFile
        : (typeof fileItem === "object" ? getInMemoryFile(fileName) : null);

      if (directRaw instanceof Blob) {
        url = window.URL.createObjectURL(directRaw);
        if (mime === "text/plain") {
          textContent = await directRaw.text();
        }
      } else {
        let blob = null;
        if (fileItem?.filePath) {
          try {
            const fetchPath = fileItem.filePath.startsWith("/") ? fileItem.filePath : `/${fileItem.filePath}`;
            const res = await api.get(fetchPath, { responseType: "blob" });
            blob = new Blob([res.data], { type: mime });
          } catch {}
        }
        if (!blob) {
          try {
            const res = await mailAPI.downloadAttachment(email.uid, fileName, getFolder());
            blob = new Blob([res.data], { type: mime });
          } catch (dlErr) {
            const cachedBlob = getInMemoryFile(fileName);
            if (cachedBlob instanceof Blob) {
              blob = cachedBlob;
            } else {
              throw dlErr;
            }
          }
        }
        url = window.URL.createObjectURL(blob);
        if (mime === "text/plain") {
          const reader = new FileReader();
          textContent = await new Promise((resolve) => {
            reader.onload = () => resolve(reader.result);
            reader.readAsText(blob);
          });
        }
      }

      setPreviewFile({
        fileName,
        blobUrl: url,
        mimeType: mime,
        textContent,
        rawFile: directRaw
      });
      toast.success("Loaded preview", { id: "preview-attachment" });
    } catch (err) {
      console.error("Failed to preview attachment:", err);
      toast.error("Failed to preview attachment", { id: "preview-attachment" });
    }
  };

  const handleClose = onBack || onClose;

  const handleStarClick = () => {
    const targetUid = email?.uid ?? email?.id;
    const targetFolder = email?.folderName || currentFolder;
    if (onStar) {
      onStar(targetUid, targetFolder);
    } else if (handleToggleStar) {
      handleToggleStar(targetUid, targetFolder);
    }
  };

  const handleMarkUnreadAction = () => {
    const emailUid = email?.uid ?? email?.id;
    if (emailUid !== undefined && emailUid !== null) {
      handleMarkUnread?.(emailUid, false, email);
      handleClose?.();
    }
  };

  if (!email) {
    return null;
  }



  return (
    <div
      className={
        isFullscreen
          ? "absolute inset-0 z-[100] flex flex-col overflow-hidden animate-fade-in"
          : "flex-1 flex flex-col overflow-hidden w-full h-full animate-fade-in"
      }
      style={{ backgroundColor: theme.cardBg }}
    >
      {/* HEADER ACTION TOOLBAR */}
      <div
        className="flex items-center justify-between px-2 sm:px-6 py-2 border-b shrink-0 flex-wrap gap-1 sm:gap-2 overflow-x-auto hidden-scrollbar"
        style={{ borderColor: theme.border }}
      >
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleClose()}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
            title="Back"
          >
            {((readingPaneMode !== 'no_split' && !isFullscreen) || isFullscreen) && !isTrash ? (
              <MdClose size={20} className="hidden md:block" />
            ) : null}
            <svg className={`w-5 h-5 ${(((readingPaneMode !== 'no_split' && !isFullscreen) || isFullscreen) && !isTrash) ? 'md:hidden' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>

          {isTrash ? (
            <>
              <button
                onClick={() => onRestore ? onRestore(email.uid) : null}
                className="px-4 py-1.5 text-xs font-semibold rounded-full bg-green-600 text-white hover:bg-green-700 transition-all cursor-pointer shadow-sm hover:shadow"
              >
                Restore
              </button>

              <button
                onClick={() => {
                  onDelete?.(email.uid);
                  handleClose();
                }}
                className="px-4 py-1.5 text-xs font-semibold rounded-full bg-red-600 text-white hover:bg-red-700 transition-all cursor-pointer shadow-sm hover:shadow"
              >
                Delete Permanently
              </button>
            </>
          ) : (
            <>
              {readingPaneMode !== 'no_split' && (
                <button
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="hidden md:flex p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
                  title={isFullscreen ? "Exit Fullscreen" : "Expand to Fullscreen"}
                >
                  {isFullscreen ? <MdCloseFullscreen size={18} /> : <MdOpenInFull size={18} />}
                </button>
              )}
              
              <div className="h-5 w-[1px] bg-gray-200 dark:bg-gray-700 mx-1" />

              {!isScheduledMode && !isTrashMode && !isSpamMode && (
                <>
                  <button
                    onClick={() => {
                      if (isActuallyArchived) {
                        if (onUnarchive) onUnarchive(email.uid);
                        else onArchive?.(email.uid);
                      } else {
                        onArchive?.(email.uid);
                      }
                    }}
                    className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-100 cursor-pointer"
                    title={isActuallyArchived ? "Unarchive" : "Archive"}
                  >
                    {isActuallyArchived ? <MdUnarchive size={20} /> : <MdArchive size={20} />}
                  </button>
                  <button
                    onClick={() => {
                      const emailUid = email?.uid ?? email?.id;
                      if (emailUid !== undefined && emailUid !== null) {
                        handleMarkUnread?.(emailUid, false, email);
                        handleClose();
                      }
                    }}
                    className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-100 cursor-pointer"
                    title={t("common.mark_unread", "Mark as unread")}
                  >
                    <MdMarkEmailUnread size={20} />
                  </button>
                </>
              )}

              {isSpamMode && (
                <button
                  type="button"
                  onClick={async () => {
                    const targetUid = email?.uid ?? email?.id;
                    if (targetUid === undefined || targetUid === null || !handleRestoreSpam) return;
                    try {
                      await handleRestoreSpam(targetUid);
                      handleClose();
                    } catch {
                      // Error toast handled by handleRestoreSpam; keep email open
                    }
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-full bg-green-600 text-white hover:bg-green-700 transition-all cursor-pointer shadow-xs flex items-center gap-1.5"
                  title={t("bulk_actions.restore", "Restore / Move to Inbox")}
                >
                  <MdUnarchive size={16} />
                  <span>{t("common.restore_to_inbox", "Not spam")}</span>
                </button>
              )}

              <button
                onClick={() => {
                  onDelete?.(email.uid);
                  handleClose();
                }}
                className="p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors text-gray-500 dark:text-gray-400 hover:text-red-500 cursor-pointer"
                title={t("common.delete", "Delete")}
              >
                <MdDelete size={20} />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handlePrint}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
            title={t("common.print", "Print")}
          >
            <MdPrint size={20} />
          </button>

          {!isTrashMode && (
            <button
              onClick={handleStarClick}
              className="p-2 rounded-full cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              title={isStarred ? t("common.unstar", "Unstar") : t("common.star", "Star")}
              aria-label={isStarred ? "Unstar email" : "Star email"}
            >
              <MdStar
                size={20}
                className={
                  isStarred
                    ? "text-yellow-500 fill-current drop-shadow-sm"
                    : "text-gray-400 dark:text-gray-500"
                }
              />
            </button>
          )}

          {!isTrashMode && !isSpamMode && (
            <>
              {canUseImportantOption && (
                <button
                  type="button"
                  onClick={handleImportantClick}
                  className="p-2 rounded-full cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  title={isImportant ? t("common.mark_not_important", "Important (click to mark not important)") : t("common.mark_important", "Not important (click to mark important)")}
                  aria-label={isImportant ? "Mark as not important" : "Mark as important"}
                >
                  {isImportant ? (
                    <MdLabelImportant size={20} className="text-yellow-500 fill-current drop-shadow-sm" />
                  ) : (
                    <MdLabelImportantOutline size={20} className="text-gray-400 dark:text-gray-500 hover:text-yellow-500" />
                  )}
                </button>
              )}

              <div className="relative" ref={snoozeRef}>
                <button
                  ref={snoozeButtonRef}
                  type="button"
                  onClick={handleToggleSnooze}
                  className={`p-2 rounded-full cursor-pointer transition-colors relative flex items-center justify-center ${
                    isSnoozed
                      ? "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                      : "text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10"
                  }`}
                  title={isSnoozed ? (snoozedUntilText ? `Snoozed until ${snoozedUntilText}` : "Snoozed") : t("common.snooze", "Snooze")}
                  aria-label={isSnoozed ? "Email is snoozed" : "Snooze email"}
                >
                  <MdAccessTime size={20} className={isSnoozed ? "text-blue-600 dark:text-blue-400" : ""} />
                  {isSnoozed && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 ring-2 ring-white dark:ring-neutral-900" />
                  )}
                </button>

                {showSnooze && typeof document !== "undefined" && createPortal(
                  <>
                    <div
                      className="fixed inset-0 z-[99998]"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowSnooze(false);
                        setCustomSnooze(false);
                      }}
                    />
                    <div
                      ref={snoozeDropdownRef}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        position: "fixed",
                        top: `${snoozeCoords.top}px`,
                        right: `${snoozeCoords.right}px`,
                      }}
                      className="w-64 sm:w-72 rounded-xl shadow-2xl z-[99999] border bg-white dark:bg-neutral-900 border-gray-200 dark:border-neutral-800 overflow-hidden text-sm flex flex-col py-1.5 animate-fadeIn select-none"
                    >
                      <div className="px-4 py-2 font-semibold text-gray-700 dark:text-gray-200 border-b border-gray-100 dark:border-neutral-800 flex items-center justify-between">
                        <span>Snooze until...</span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSnooze(false);
                            setCustomSnooze(false);
                          }}
                          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer p-0.5 ml-2"
                        >
                          ✕
                        </button>
                      </div>

                      {customSnooze ? (
                        <div className="p-4 flex flex-col gap-3">
                          <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                            Select date & time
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
                              type="button"
                              onClick={() => setCustomSnooze(false)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                            >
                              Back
                            </button>
                            <button
                              type="button"
                              disabled={isSnoozing}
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
                                handleSnoozeOption(email?.uid ?? email?.id, dateObj.toISOString());
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-500/20 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              {isSnoozing ? "Saving..." : "Save"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {isSnoozed && (
                            <>
                              <button
                                type="button"
                                onClick={handleUnsnoozeOption}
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
                              type="button"
                              disabled={isSnoozing}
                              onClick={() => {
                                const snoozeDate = opt.date || opt.time;
                                if (snoozeDate) {
                                  handleSnoozeOption(email?.uid ?? email?.id, snoozeDate.toISOString());
                                }
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] flex items-center justify-between gap-3 cursor-pointer transition-colors disabled:opacity-50"
                            >
                              <div className="flex items-center gap-3 truncate">
                                {opt.icon}
                                <span className="text-gray-800 dark:text-gray-200 font-medium truncate">
                                  {opt.label}
                                </span>
                              </div>
                              <span className="text-xs text-gray-400 dark:text-gray-500 shrink-0">
                                {opt.display}
                              </span>
                            </button>
                          ))}

                          <div className="border-t border-gray-100 dark:border-neutral-800 my-1" />

                          <button
                            type="button"
                            onClick={() => {
                              setCustomSnooze(true);
                              const defaultCustom = new Date(Date.now() + 3600000);
                              setCustomDateTime(getLocalDatetimeInputString(defaultCustom));
                            }}
                            className="w-full text-left px-4 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] flex items-center gap-3 cursor-pointer transition-colors text-blue-500 dark:text-blue-400 font-medium text-xs sm:text-sm"
                          >
                            <MdDateRange size={18} className="shrink-0" />
                            <span>Select date & time</span>
                          </button>
                        </>
                      )}
                    </div>
                  </>,
                  document.body
                )}
              </div>

              {/* Labels dropdown */}
              {isLabelAsMenuVisible && (
                <div className="relative" ref={labelsRef}>
                  <button
                    ref={labelsButtonRef}
                    type="button"
                    onClick={handleToggleLabels}
                    className={`p-2 rounded-full cursor-pointer transition-colors relative flex items-center justify-center ${
                      showLabels
                        ? "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30"
                        : "text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10"
                    }`}
                    title={t("bulk_actions.label_as", "Label as...")}
                    aria-label="Label email"
                  >
                    <MdLabel size={20} />
                  </button>

                  {showLabels && typeof document !== "undefined" && createPortal(
                    <>
                      <div
                        className="fixed inset-0 z-[99998]"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowLabels(false);
                        }}
                      />
                      <div
                        ref={labelsDropdownRef}
                        style={{
                          top: `${labelsCoords.top}px`,
                          right: `${labelsCoords.right}px`,
                        }}
                        className="fixed w-64 max-h-[340px] flex flex-col rounded-xl shadow-2xl z-[99999] border bg-white dark:bg-neutral-900 text-xs select-none animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
                      >
                        <div className="flex items-center justify-between px-3.5 py-2.5 font-semibold text-gray-700 dark:text-gray-300 border-b border-gray-100 dark:border-neutral-800 text-[12px] tracking-wide bg-gray-50/50 dark:bg-neutral-800/50">
                          <span>{t("bulk_actions.label_as", "Label as")}</span>
                          <button
                            type="button"
                            onClick={() => setShowLabels(false)}
                            className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                          >
                            <MdClose size={14} />
                          </button>
                        </div>

                        <div className="flex-1 overflow-y-auto py-1">
                          {availableLabelOptions.length === 0 ? (
                            <div className="px-3 py-4 text-gray-400 dark:text-gray-500 text-center text-xs">
                              {t("bulk_actions.no_labels", "No labels found")}
                            </div>
                          ) : (
                            availableLabelOptions.map((lbl) => {
                              const isChecked = selectedLabelIds.has(String(lbl.id));
                              return (
                                <label
                                  key={lbl.id}
                                  className="w-full text-left px-3.5 py-2 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                                >
                                  <div className="flex items-center gap-2.5 truncate flex-1 min-w-0">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: lbl.colorHex || "#135bec" }}
                                    />
                                    <span
                                      className="truncate text-gray-800 dark:text-gray-200 font-medium"
                                      title={getFullLabelPath(lbl, labels) || lbl.name}
                                    >
                                      {getFullLabelPath(lbl, labels) || lbl.name}
                                    </span>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => handleToggleLabelCheck(lbl.id)}
                                    className="w-4 h-4 rounded border-gray-300 dark:border-neutral-700 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer shrink-0 accent-blue-600"
                                  />
                                </label>
                              );
                            })
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-gray-100 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-800/50 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowLabels(false)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                          >
                            {t("common.cancel", "Cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={isSavingLabels}
                            onClick={handleSaveLabels}
                            className="px-3 py-1 rounded-md text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-sm shadow-blue-500/20 disabled:opacity-50 transition-colors cursor-pointer flex items-center gap-1"
                          >
                            {isSavingLabels ? "Applying..." : t("common.apply", "Apply")}
                          </button>
                        </div>
                      </div>
                    </>,
                    document.body
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* CONTENT AREA (WHITE BACKGROUND CANVAS) */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 sm:px-6 md:px-8 py-5 sm:py-8 bg-[#FFFFFF] dark:bg-[#0c1017] transition-colors">
        {/* CENTERED EMAIL CONTAINER */}
        <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 min-w-0">

          {/* MAIN WHITE EMAIL CARD */}
          <div className="bg-white dark:bg-[#161b24] rounded-2xl border border-gray-200/90 dark:border-neutral-800/90 shadow-[0_4px_24px_rgba(0,0,0,0.04),0_1px_2px_rgba(0,0,0,0.02)] overflow-hidden transition-all min-w-0">

            {/* EMAIL HEADER (SUBJECT, LABELS & QUICK ACTIONS) */}
            <div
              className="email-detail-subject-container px-4 sm:px-8 lg:px-9 py-3 sm:py-3.5 border-b border-gray-100 dark:border-neutral-800/80 bg-[#FFFFFF] min-w-0"
              style={{ backgroundColor: '#FFFFFF' }}
            >
              <div className="email-detail-subject-grid">
              {/* Header Left: Email Subject & Labels */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
                <h1
                  className="text-lg sm:text-xl lg:text-[22px] font-bold leading-snug tracking-tight text-gray-900 dark:text-gray-100 break-words line-clamp-2 min-w-0 max-w-full"
                  style={{ color: theme.text }}
                  title={email.subject || "(No Subject)"}
                >
                  {email.subject || "(No Subject)"}
                </h1>

                {email?.isPendingPreview && (
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium shrink-0 select-none ${
                      email?.pendingStatus === 'SENT'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                        : 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                    }`}
                  >
                    {email?.pendingStatus === 'SENT' ? 'Sent' : 'Sending...'}
                  </span>
                )}

                {/* Mailbox Badge (conditionally hidden for Inbox, Sent, Spam, and Snoozed) */}
                {!email?.isPendingPreview && mailboxFolderLabel && !isSpamMode && !isSnoozed && String(currentFolder || '').toLowerCase() !== 'snoozed' && !['inbox', 'sent', 'send', 'spam', 'junk', 'snoozed'].some(f => mailboxFolderLabel.toLowerCase().includes(f)) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-gray-200/90 dark:bg-neutral-700 text-gray-700 dark:text-gray-300 shrink-0 select-none">
                    <span>{mailboxFolderLabel}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onArchive) {
                          onArchive(email?.uid ?? email?.id, email?.folderName || currentFolder);
                        } else if (handleClose) {
                          handleClose();
                        }
                      }}
                      className="hover:bg-gray-300 dark:hover:bg-neutral-600 rounded p-0.5 text-gray-500 hover:text-gray-800 dark:hover:text-gray-100 transition-colors cursor-pointer"
                      title={`Remove ${mailboxFolderLabel} label`}
                      aria-label={`Remove ${mailboxFolderLabel} label`}
                    >
                      <MdClose size={12} />
                    </button>
                  </span>
                )}

                {isSnoozed && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shadow-xs shrink-0">
                    <MdAccessTime size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>{snoozedUntilText ? `Snoozed until ${snoozedUntilText}` : "Snoozed"}</span>
                    <button
                      type="button"
                      onClick={handleUnsnoozeOption}
                      className="ml-1 px-1.5 py-0.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                      title="Unsnooze and return to Inbox"
                    >
                      <MdAlarmOff size={12} />
                      <span>Unsnooze</span>
                    </button>
                  </div>
                )}

                {localLabels
                  ?.filter((label) => {
                    const labelName = typeof label === 'string' ? label : (label?.name || label?.id || '');
                    const lower = labelName.toLowerCase();
                    return lower !== 'inbox' && lower !== 'sent' && lower !== 'send' && !lower.includes('spam') && !lower.includes('junk');
                  })
                  .map((label) => {
                    const labelId = typeof label === 'string' ? label : (label.id || label.name);
                    const labelName = typeof label === 'string' ? label : (label.name || label.id);
                    const matchedSys = findSystemLabelDefinition(label);
                    const labelColor = typeof label === 'string'
                      ? (labels.find(l => l.name === label || l.id === label)?.colorHex || matchedSys?.colorHex || '#135bec')
                      : (label.colorHex || matchedSys?.colorHex || '#135bec');
                    const prefKey = typeof label === 'object' ? label.prefKey : matchedSys?.prefKey;
                    return (
                      <span
                        key={labelId}
                        className="px-2 py-0.5 rounded text-[11px] font-medium text-white shadow-xs flex items-center gap-1 shrink-0"
                        style={{ backgroundColor: labelColor }}
                      >
                        {labelName}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveLabelOption(labelId, labelName, prefKey);
                          }}
                          className="hover:bg-black/20 rounded-full p-0.5 transition-colors flex items-center justify-center cursor-pointer"
                          title="Remove label"
                        >
                          <MdClose size={12} />
                        </button>
                      </span>
                    );
                  })}
              </div>

              {/* Header Right: Mailbox Category & Quick Actions */}
              <div className="flex items-center gap-3 shrink-0 justify-self-end">
                <span className="text-[10.5px] sm:text-[11.5px] font-bold tracking-widest uppercase text-gray-400 dark:text-gray-500 select-none">
                  {currentFolder ? String(currentFolder).toUpperCase() : t("sidebar.inbox", "INBOX")}
                </span>
                <div className="h-4 w-px bg-gray-200 dark:bg-neutral-800 hidden sm:block" />
                <div className="flex items-center gap-1 text-gray-500 dark:text-gray-400">
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 hover:text-gray-900 dark:hover:text-gray-100 transition-colors cursor-pointer"
                    title="Print email"
                    aria-label="Print email"
                  >
                    <MdPrint size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      window.open(window.location.href, '_blank', 'width=900,height=750,toolbar=no,menubar=no,location=no');
                    }}
                    className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 hover:text-gray-900 dark:hover:text-gray-100 transition-colors cursor-pointer"
                    title="Open in new window"
                    aria-label="Open in new window"
                  >
                    <MdOpenInNew size={18} />
                  </button>
                </div>
              </div>
              </div>
            </div>

            {/* INNER CARD CONTENT */}
            <div className="px-4 sm:px-8 lg:px-9 pt-5 sm:pt-6 pb-6 sm:pb-8 lg:pb-9 min-w-0">

              {/* Read Receipt Request Banner for Recipient (shown only for valid incoming receipt requests) */}
              {!isSentMail && !isSender && !isNonReceiptFolder && email?.readReceiptRequested === true && receiptCheck.valid && !isReceiptDismissed && !currentLocalReceiptStatus && (!email?.readReceiptStatus || String(email.readReceiptStatus).toUpperCase() === 'PENDING') && (
                <div className="mb-4 p-3.5 rounded-xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs animate-in fade-in duration-200">
                  <div className="flex items-center gap-2.5 text-blue-900 dark:text-blue-200 text-xs sm:text-sm">
                    <MdRemoveRedEye className="text-blue-600 dark:text-blue-400 shrink-0 text-lg" />
                    <span>
                      The sender has requested a read receipt. Would you like to send one?
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={handleAcceptReadReceipt}
                      disabled={isRespondingReceipt}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
                    >
                      Send Receipt
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenDeclineReceiptModal}
                      disabled={isRespondingReceipt}
                      className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 disabled:opacity-50 text-gray-700 dark:text-gray-300 text-xs font-medium rounded-lg transition-colors cursor-pointer border border-gray-200/80 dark:border-neutral-700"
                    >
                      Don't Send
                    </button>
                  </div>
                </div>
              )}

              {/* Read Receipt Status Indicator for Business Senders (hidden unless explicitly requested & verified for this message) */}
              {isBusinessUser && isSentMail && !isNonReceiptFolder && email?.readReceiptRequested === true && receiptCheck.valid && (() => {
                const status = (currentLocalReceiptStatus || liveReceiptData?.status || email?.readReceiptStatus || 'PENDING').toUpperCase();
                const acceptedList =
                  (Array.isArray(liveReceiptData?.acceptedRecipients) && liveReceiptData.acceptedRecipients.length > 0)
                    ? liveReceiptData.acceptedRecipients
                    : (Array.isArray(email?.readReceiptAcceptedRecipients) ? email.readReceiptAcceptedRecipients : []);

                const formatRecipientLabel = (r) => {
                  const rEmail = r?.email ? String(r.email).trim() : '';
                  const rName = r?.name ? String(r.name).trim() : '';
                  if (rName && rEmail && rName.toLowerCase() !== rEmail.toLowerCase()) {
                    return `${rName} (${rEmail})`;
                  }
                  return rName || rEmail;
                };

                const readByLabel = status === 'READ'
                  ? (acceptedList.length > 0
                      ? acceptedList.map(formatRecipientLabel).filter(Boolean).join(', ')
                      : (liveReceiptData?.recipientEmail || email?.readReceiptRecipient || ''))
                  : '';

                const acceptedTooltip = acceptedList.length > 1
                  ? acceptedList.map((r) => `${formatRecipientLabel(r)}${r?.respondedAt ? ` — ${formatDate(r.respondedAt)}` : ''}`).join('\n')
                  : undefined;

                const respondedAtVal = status !== 'PENDING'
                  ? (liveReceiptData?.respondedAt || email?.readReceiptRespondedAt)
                  : null;

                return (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-gray-50/90 dark:bg-neutral-800/50 border border-gray-200/90 dark:border-neutral-700/60 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-semibold text-gray-600 dark:text-gray-400">Read Receipt:</span>
                    {(() => {
                      if (status === 'READ') {
                        return (
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800 max-w-full"
                            title={acceptedTooltip}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse shrink-0" />
                            <span className="break-words">Read{readByLabel ? ` by ${readByLabel}` : ''}</span>
                          </span>
                        );
                      } else if (status === 'DECLINED') {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-neutral-700">
                            <span>Declined</span>
                          </span>
                        );
                      } else if (status === 'UNSUPPORTED') {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                            <span>Unsupported</span>
                          </span>
                        );
                      } else if (status === 'FAILED') {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800">
                            <span>Failed</span>
                          </span>
                        );
                      } else {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            <span>Receipt Pending</span>
                          </span>
                        );
                      }
                    })()}
                  </div>
                  {respondedAtVal && (
                    <span className="text-gray-400 dark:text-gray-500 text-[11px] font-medium shrink-0">
                      {formatDate(respondedAtVal)}
                    </span>
                  )}
                </div>
                );
              })()}

              {/* SENDER INFO (EMAIL HEADER - GMAIL/PEPSICO STYLE) */}
              <div className="email-detail-sender-container pb-3 mb-5 border-b border-gray-100 dark:border-neutral-800">
                <div className="email-detail-sender-grid">
                  {/* Independent Section 1: Avatar + Sender Identity & Recipients */}
                  <div className="email-detail-sender-section">
                    {/* Sender Avatar */}
                    <UserAvatar
                      email={cleanSenderEmail}
                      name={senderDisplayName}
                      avatarUrl={resolvedSenderAvatarValue}
                      explicitlyResolved={isSenderAvatarExplicit}
                      currentUser={user}
                      className="email-detail-avatar rounded-full flex items-center justify-center text-white font-bold text-sm sm:text-base shadow-xs shrink-0 select-none overflow-hidden"
                      style={{ backgroundColor: avatarColor }}
                      imgContainerClassName="email-detail-avatar rounded-full flex items-center justify-center shadow-xs shrink-0 select-none overflow-hidden"
                      imgClassName="w-full h-full object-cover"
                      fallbackClassName="email-detail-avatar rounded-full flex items-center justify-center text-white font-bold text-sm sm:text-base shadow-xs shrink-0 select-none overflow-hidden"
                      fallbackStyle={{ backgroundColor: avatarColor }}
                      fallbackContent={
                        senderDisplayName.toLowerCase().includes("linkedin") ? (
                          <svg className="w-5 h-5 fill-current text-[#0077b5] bg-white rounded-xs p-0.5" viewBox="0 0 24 24">
                            <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45a1.6 1.6 0 0 0-1.6 1.6 1.6 1.6 0 0 0 1.6 1.6 1.6 1.6 0 0 0 1.6-1.6 1.6 1.6 0 0 0-1.6-1.6Z"/>
                          </svg>
                        ) : senderDisplayName.toLowerCase().includes("spotify") ? (
                          <svg className="w-5 h-5 fill-current text-white" viewBox="0 0 24 24">
                            <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.503 17.309c-.218.356-.68.47-1.036.252-2.842-1.737-6.42-2.13-10.635-1.168-.407.093-.812-.162-.905-.568-.093-.406.162-.812.568-.905 4.623-1.057 8.577-.615 11.756 1.353.356.218.47.68.252 1.036zm1.47-3.267c-.274.444-.858.587-1.302.313-3.254-2.001-8.214-2.583-12.062-1.413-.497.151-1.025-.136-1.176-.633-.151-.497.136-1.025.633-1.176 4.398-1.336 9.878-.693 13.595 1.595.443.274.586.858.312 1.302zm.126-3.41c-3.903-2.317-10.334-2.53-14.073-1.394-.598.182-1.233-.162-1.415-.76-.182-.598.162-1.233.76-1.415 4.293-1.303 11.393-1.054 15.867 1.602.537.319.715 1.018.396 1.555-.319.537-1.018.715-1.555.396z"/>
                          </svg>
                        ) : (
                          senderDisplayName[0]?.toUpperCase() || "U"
                        )
                      }
                    />

                    {/* Sender Name & Recipient Info */}
                    <div className="email-detail-sender-text">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-snug min-w-0 max-w-full">
                        <span className="email-detail-sender-name font-semibold text-sm sm:text-base text-gray-900 dark:text-gray-100 tracking-tight">
                          {senderDisplayName}
                        </span>
                        {senderDisplayName.toLowerCase().includes("linkedin") && (
                          <span className="inline-flex items-center text-blue-600 dark:text-blue-400 shrink-0" title="Verified sender">
                            <MdCheck size={14} className="bg-blue-600 text-white rounded-full p-0.5 inline-block" />
                          </span>
                        )}
                        {senderEmailAddress && (
                          <span className="email-detail-sender-email text-xs text-gray-500 dark:text-gray-400 font-normal">
                            &lt;{senderEmailAddress}&gt;
                          </span>
                        )}
                        {cleanSenderEmail && !isSystemEmail && (
                          <button
                            type="button"
                            onClick={() => handleToggleSubscription()}
                            disabled={subscriptionLoading}
                            className="text-xs font-normal text-blue-600 dark:text-blue-400 hover:underline cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                            title={isUnsubscribed ? t("bulk_actions.resubscribe", "Resubscribe to this sender") : t("bulk_actions.unsubscribe", "Unsubscribe from this sender")}
                          >
                            {subscriptionLoading
                              ? (isUnsubscribed ? "Resubscribing..." : "Unsubscribing...")
                              : (isUnsubscribed ? t("bulk_actions.resubscribe", "Resubscribe") : t("bulk_actions.unsubscribe", "Unsubscribe"))}
                          </button>
                        )}
                      </div>

                    {/* Recipient Dropdown Line */}
                    <div className="relative mt-0.5 min-w-0 max-w-full" ref={recipientDetailsRef}>
                      {(() => {
                        const toDisplay = formatRecipientsDisplay(email) || email.to || email.recipientEmail || email.recipient || "me";
                        const tooltip = getRecipientFullTooltip(email) || toDisplay;
                        const toRecipients = formatRecipientGroupDisplay(email, 'to') || email.to || email.recipientEmail || email.recipient || "me";
                        const ccRecipients = formatRecipientGroupDisplay(email, 'cc') || email.cc;
                        const bccRecipients = formatRecipientGroupDisplay(email, 'bcc') || email.bcc;

                        return (
                          <>
                            <button
                              ref={recipientDetailsButtonRef}
                              type="button"
                              onClick={handleToggleRecipientDetails}
                              aria-expanded={showRecipientDetails}
                              aria-haspopup="true"
                              className="inline-flex items-center gap-0.5 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 cursor-pointer rounded transition-colors group max-w-full min-w-0 text-left"
                              title={tooltip}
                            >
                              <span className="inline-flex items-center gap-1 min-w-0 max-w-full overflow-hidden">
                                <span className="shrink-0">to</span>{" "}
                                <span className="text-gray-600 dark:text-gray-300 font-normal min-w-0 max-w-full sm:max-w-md md:max-w-lg lg:max-w-xl truncate">
                                  {toDisplay}
                                </span>
                              </span>
                              <span ref={recipientDetailsArrowRef} className="inline-flex shrink-0">
                                <MdArrowDropDown
                                  size={16}
                                  className={`text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-200 transition-transform duration-200 shrink-0 ${
                                    showRecipientDetails ? "rotate-180" : ""
                                  }`}
                                />
                              </span>
                            </button>

                            {showRecipientDetails && typeof document !== "undefined" && createPortal(
                              <div
                                ref={recipientDetailsDropdownRef}
                                role="region"
                                aria-label="Recipient details"
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  position: "fixed",
                                  left: `${recipientDetailsCoords.left}px`,
                                  width: `${recipientDetailsCoords.width}px`,
                                  maxHeight: `${recipientDetailsCoords.maxHeight}px`,
                                  ...(recipientDetailsCoords.placement === "top"
                                    ? { bottom: `${recipientDetailsCoords.bottom}px` }
                                    : { top: `${recipientDetailsCoords.top}px` }),
                                }}
                                className="z-[99999] overflow-y-auto overflow-x-hidden p-3.5 bg-white dark:bg-neutral-800 rounded-xl shadow-2xl border border-gray-200/80 dark:border-neutral-700 text-xs text-gray-600 dark:text-gray-300 space-y-1.5"
                              >
                                <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2.5 items-start py-1 border-b border-gray-100 dark:border-neutral-700/60">
                                  <span className="text-gray-400 dark:text-gray-500 font-medium text-right select-none">from:</span>
                                  <span className="min-w-0 font-semibold text-gray-800 dark:text-gray-100 break-words [overflow-wrap:anywhere] select-text" title={email.from}>
                                    {email.from}
                                  </span>
                                </div>
                                <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2.5 items-start py-1 border-b border-gray-100 dark:border-neutral-700/60">
                                  <span className="text-gray-400 dark:text-gray-500 font-medium text-right select-none">to:</span>
                                  <span className="min-w-0 font-medium text-gray-800 dark:text-gray-100 break-words [overflow-wrap:anywhere] select-text" title={toRecipients}>
                                    {toRecipients}
                                  </span>
                                </div>
                                {ccRecipients && (
                                  <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2.5 items-start py-1 border-b border-gray-100 dark:border-neutral-700/60">
                                    <span className="text-gray-400 dark:text-gray-500 font-medium text-right select-none">cc:</span>
                                    <span className="min-w-0 font-medium text-gray-800 dark:text-gray-100 break-words [overflow-wrap:anywhere] select-text" title={ccRecipients}>
                                      {ccRecipients}
                                    </span>
                                  </div>
                                )}
                                {bccRecipients && (
                                  <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2.5 items-start py-1 border-b border-gray-100 dark:border-neutral-700/60">
                                    <span className="text-gray-400 dark:text-gray-500 font-medium text-right select-none">bcc:</span>
                                    <span className="min-w-0 font-medium text-gray-800 dark:text-gray-100 break-words [overflow-wrap:anywhere] select-text" title={bccRecipients}>
                                      {bccRecipients}
                                    </span>
                                  </div>
                                )}
                                <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2.5 items-start py-1 border-b border-gray-100 dark:border-neutral-700/60">
                                  <span className="text-gray-400 dark:text-gray-500 font-medium text-right select-none">date:</span>
                                  <span className="min-w-0 text-gray-600 dark:text-gray-300 break-words select-text">
                                    {emailDateFormatted}
                                  </span>
                                </div>
                                <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2.5 items-start py-1">
                                  <span className="text-gray-400 dark:text-gray-500 font-medium text-right select-none">subject:</span>
                                  <span
                                    className="min-w-0 font-medium text-gray-800 dark:text-gray-100 break-words [overflow-wrap:anywhere] select-text"
                                    title={email.subject || "(No Subject)"}
                                  >
                                    {email.subject || "(No Subject)"}
                                  </span>
                                </div>
                              </div>,
                              document.body
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* Independent Section 2: Date & Time */}
                <div className="email-detail-timestamp-section">
                  <span
                    className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap cursor-default"
                    title={emailDateFormatted}
                  >
                    {gmailFormattedDate}
                  </span>
                </div>

                {/* Independent Section 3: Action Icons (Star, Important, Emoji, Reply, More) */}
                <div className="email-detail-actions-section">
                  {/* Star Button */}
                  <button
                    type="button"
                    onClick={handleStarClick}
                    className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors cursor-pointer"
                    title={isStarred ? t("common.unstar", "Unstar") : t("common.star", "Star")}
                    aria-label={isStarred ? "Unstar email" : "Star email"}
                  >
                    {isStarred ? (
                      <MdStar size={18} className="text-yellow-500 fill-current drop-shadow-xs" />
                    ) : (
                      <MdStarBorder size={18} className="text-gray-400 dark:text-gray-500" />
                    )}
                  </button>

                  {/* Important Button (only shown for eligible received Inbox messages) */}
                  {canUseImportantOption && (
                    <button
                      type="button"
                      onClick={handleImportantClick}
                      className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors cursor-pointer"
                      title={isImportant ? t("common.mark_not_important", "Important (click to mark not important)") : t("common.mark_important", "Not important (click to mark important)")}
                      aria-label={isImportant ? "Mark as not important" : "Mark as important"}
                    >
                      {isImportant ? (
                        <MdLabelImportant size={18} className="text-yellow-500 fill-current drop-shadow-xs" />
                      ) : (
                        <MdLabelImportantOutline size={18} className="text-gray-400 dark:text-gray-500 hover:text-yellow-500" />
                      )}
                    </button>
                  )}

                  {/* Add Reaction Button */}
                  <div className="relative" ref={reactionMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowReactionPicker((prev) => !prev)}
                      className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors cursor-pointer"
                      title="Add reaction"
                      aria-label="Add reaction"
                    >
                      <MdOutlineAddReaction size={18} />
                    </button>
                    {showReactionPicker && (
                      <div className="absolute right-0 top-full mt-1 p-1 bg-white dark:bg-neutral-800 rounded-full shadow-lg border border-gray-200 dark:border-neutral-700 z-50 flex items-center gap-0.5 animate-in fade-in zoom-in-95 duration-150">
                        {["👍", "❤️", "😀", "🎉", "👏", "🚀"].map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(emoji)}
                            className="w-7 h-7 rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 flex items-center justify-center text-sm transition-transform hover:scale-125 cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Reply Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowReply(true);
                      setReplyMode("reply");
                      clearPreloadedForwardAttachments();
                      setReplyBody("");
                      setForwardTo("");
                    }}
                    className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors cursor-pointer"
                    title="Reply"
                    aria-label="Reply"
                  >
                    <MdReply size={18} />
                  </button>

                  {/* More Options (3 Dots) Menu */}
                  <div className="relative" ref={senderMoreMenuRef}>
                    <button
                      ref={senderMoreButtonRef}
                      type="button"
                      onClick={handleToggleSenderMoreMenu}
                      aria-expanded={showSenderMoreMenu}
                      aria-haspopup="menu"
                      className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors cursor-pointer"
                      title="More options"
                      aria-label="More options"
                    >
                      <MdMoreVert size={18} />
                    </button>
                    {showSenderMoreMenu && typeof document !== "undefined" && createPortal(
                      <div
                        ref={senderMoreDropdownRef}
                        role="menu"
                        aria-label="More options"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          position: "fixed",
                          left: `${senderMoreMenuCoords.left}px`,
                          width: `${senderMoreMenuCoords.width}px`,
                          maxHeight: `${senderMoreMenuCoords.maxHeight}px`,
                          ...(senderMoreMenuCoords.placement === "top"
                            ? { bottom: `${senderMoreMenuCoords.bottom}px` }
                            : { top: `${senderMoreMenuCoords.top}px` }),
                        }}
                        className="w-48 bg-white dark:bg-neutral-800 rounded-xl shadow-xl border border-gray-100 dark:border-neutral-700 py-1.5 z-[99999] text-xs overflow-y-auto overflow-x-hidden overscroll-contain"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setShowSenderMoreMenu(false);
                            setShowReply(true);
                            setReplyMode("reply");
                            clearPreloadedForwardAttachments();
                            setReplyBody("");
                            resetForwardRecipientState();
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 text-gray-700 dark:text-gray-200 flex items-center gap-2.5 cursor-pointer"
                        >
                          <MdReply size={16} />
                          <span>Reply</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSenderMoreMenu(false);
                            setShowReply(true);
                            setReplyMode("forward");
                            setReplyBody(getOriginalEmailContentHTML(email));
                            resetForwardRecipientState();
                            preloadInlineForwardAttachments(email);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 text-gray-700 dark:text-gray-200 flex items-center gap-2.5 cursor-pointer"
                        >
                          <MdForward size={16} />
                          <span>Forward</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSenderMoreMenu(false);
                            handlePrint();
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 text-gray-700 dark:text-gray-200 flex items-center gap-2.5 cursor-pointer"
                        >
                          <MdPrint size={16} />
                          <span>Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSenderMoreMenu(false);
                            handleMarkUnreadAction();
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 text-gray-700 dark:text-gray-200 flex items-center gap-2.5 cursor-pointer"
                        >
                          <MdMarkEmailUnread size={16} />
                          <span>Mark as unread</span>
                        </button>
                        <div className="h-px bg-gray-100 dark:bg-neutral-700 my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setShowSenderMoreMenu(false);
                            if (onDelete) onDelete(email?.uid ?? email?.id, email?.folderName || currentFolder);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-600 dark:text-red-400 flex items-center gap-2.5 cursor-pointer"
                        >
                          <MdDelete size={16} />
                          <span>Delete message</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSenderMoreMenu(false);
                            setShowReportModal(true);
                            setReportReason("");
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 text-gray-700 dark:text-gray-200 flex items-center gap-2.5 cursor-pointer"
                        >
                          <MdReport size={16} />
                          <span>Report spam</span>
                        </button>
                      </div>,
                      document.body
                    )}
                  </div>
                </div>
                </div>
              </div>

              {/* Reaction badges (if user selected any) */}
              {emailReactions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 -mt-2 mb-4">
                  {emailReactions.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleToggleReaction(emoji)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-gray-100 dark:bg-neutral-800 hover:bg-gray-200 dark:hover:bg-neutral-700 border border-gray-200 dark:border-neutral-700 transition-colors cursor-pointer"
                      title={`Remove ${emoji}`}
                    >
                      <span>{emoji}</span>
                      <span className="text-[11px] text-gray-500 font-medium">1</span>
                    </button>
                  ))}
                </div>
              )}

              {/* EMAIL BODY CONTENT */}
              <div
                className="max-w-none email-body-content text-[14px] sm:text-[15px] leading-relaxed break-words overflow-x-auto text-gray-800 dark:text-gray-200"
                onClick={handleEmailBodyClick}
              >
                {isHtmlContent ? (
                  <div dangerouslySetInnerHTML={{ __html: processedHtmlBody }} style={{ color: theme.text }} />
                ) : (
                  <div
                    className="whitespace-pre-wrap text-gray-800 dark:text-gray-200 font-sans"
                    style={{ color: theme.text }}
                    dangerouslySetInnerHTML={{ __html: processedPlainBody }}
                  />
                )}
                {bounceDetails && (
                  <div className="mt-8 p-4 bg-gray-50 dark:bg-black/20 rounded-xl border border-gray-100 dark:border-gray-800 font-mono text-xs whitespace-pre-wrap text-gray-600 dark:text-gray-400 overflow-x-auto">
                    <h4 className="font-bold mb-2 text-gray-700 dark:text-gray-300 font-sans">Diagnostic Information & Original Message</h4>
                    {bounceDetails.trim()}
                  </div>
                )}
              </div>

              {/* ATTACHMENTS */}
              {(() => {
                const isBounce = email.from?.toLowerCase().includes('mailer-daemon') || email.from?.toLowerCase().includes('postmaster');
                const visibleAttachments = email.attachments?.filter((fileItem) => {
                  const fname = typeof fileItem === "string" ? fileItem : (fileItem?.fileName || fileItem?.name || "");
                  if (!fname) return false;
                  if (!isBounce) return true;
                  return fname !== 'delivery_status.txt' && fname !== 'original_message.eml';
                }) || [];
                
                if (visibleAttachments.length === 0) return null;
                
                return (
                  <div className="mt-8 pt-6 border-t border-gray-100 dark:border-neutral-800/80" style={{ borderColor: theme.border }}>
                    <p className="text-xs font-bold mb-4 text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      {t("email_details.attachments", "Attachments")} ({visibleAttachments.length})
                    </p>
                    <div className="flex flex-wrap gap-4">
                      {visibleAttachments.map((fileItem, i) => {
                        const file = typeof fileItem === "string" ? fileItem : (fileItem?.fileName || fileItem?.name || `attachment_${i + 1}`);
                        const fileInfo = getFileIcon(file);
                      return (
                        <div
                          key={i}
                          className="w-[180px] h-[130px] rounded-xl border border-gray-200 dark:border-neutral-800 overflow-hidden flex flex-col hover:shadow-md transition-all relative shadow-sm bg-black/[0.01] dark:bg-white/[0.01] hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                          style={{ borderColor: theme.border }}
                        >
                          {/* Upper preview / icon block */}
                          <div 
                            className="h-[85px] w-full flex flex-col items-center justify-center bg-black/[0.03] dark:bg-white/[0.03] border-b border-gray-100 dark:border-neutral-800 relative overflow-hidden"
                            style={{ borderColor: theme.border }}
                          >
                            {imagePreviews[file] ? (
                              <img 
                                src={imagePreviews[file]} 
                                alt={file} 
                                className="w-full h-full object-cover select-none" 
                              />
                            ) : (
                              <>
                                <span className="text-3xl filter drop-shadow-sm select-none">{fileInfo.icon}</span>
                                <span 
                                  className="text-[9px] font-extrabold uppercase tracking-wider mt-1.5 px-2 py-0.5 rounded-full select-none"
                                  style={{ backgroundColor: `${fileInfo.color}15`, color: fileInfo.color }}
                                >
                                  {fileInfo.name}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Lower details block */}
                          <div className="p-2 flex items-center justify-between gap-1 flex-1 min-w-0">
                            <div className="flex flex-col min-w-0 flex-1">
                              <span 
                                className="text-[11px] font-semibold truncate select-all text-left" 
                                style={{ color: theme.text }}
                                title={file}
                              >
                                {file}
                              </span>
                              <span className="text-[9px] opacity-50 font-medium select-none truncate text-left">
                                {fileInfo.name} File
                              </span>
                            </div>
                            
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                onClick={() => handlePreviewAttachment(file)}
                                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 cursor-pointer"
                                title="Preview file"
                              >
                                <MdRemoveRedEye size={15} />
                              </button>
                              <button
                                onClick={() => handleDownloadAttachment(file)}
                                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 cursor-pointer"
                                title="Download file"
                              >
                                <MdFileDownload size={15} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            </div>
          </div>

          {/* INLINE REPLY COMPOSER */}
      {showReply && (
        <div 
          className="border rounded-2xl p-4 bg-white dark:bg-neutral-900 shadow-sm flex flex-col gap-3 mt-6 text-left"
          style={{ borderColor: theme.border }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-medium">
            <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
              <div className="relative flex items-center" ref={replyModeMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowReplyModeMenu((prev) => !prev)}
                  className="inline-flex items-center gap-0.5 p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 cursor-pointer shrink-0"
                  title="Reply options"
                  aria-label="Reply options"
                >
                  {replyMode === "replyAll" ? (
                    <MdReplyAll size={20} />
                  ) : replyMode === "forward" ? (
                    <MdForward size={20} />
                  ) : (
                    <MdReply size={20} />
                  )}
                  <MdArrowDropDown size={16} className="text-gray-400" />
                </button>
                {showReplyModeMenu && (
                  <div
                    className="absolute left-0 top-full mt-1 w-40 bg-white dark:bg-neutral-800 rounded-xl shadow-xl border py-1 z-50 text-xs"
                    style={{ borderColor: theme.border }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setReplyMode("reply");
                        clearPreloadedForwardAttachments();
                        setReplyCc("");
                        resetForwardRecipientState();
                        setShowReplyModeMenu(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 flex items-center gap-2 cursor-pointer text-gray-700 dark:text-gray-200"
                    >
                      <MdReply size={16} />
                      <span>Reply</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyMode("replyAll");
                        clearPreloadedForwardAttachments();
                        setReplyCc(computeReplyAllCc());
                        resetForwardRecipientState();
                        setShowReplyModeMenu(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 flex items-center gap-2 cursor-pointer text-gray-700 dark:text-gray-200"
                    >
                      <MdReplyAll size={16} />
                      <span>Reply all</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyMode("forward");
                        setReplyCc("");
                        setShowForwardSuggestions(false);
                        if (!hasVisibleContentOrInlineImage(replyBody)) {
                          setReplyBody(getOriginalEmailContentHTML(email));
                        }
                        setShowReplyModeMenu(false);
                        preloadInlineForwardAttachments(email);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-neutral-700/60 flex items-center gap-2 cursor-pointer text-gray-700 dark:text-gray-200"
                    >
                      <MdForward size={16} />
                      <span>Forward</span>
                    </button>
                  </div>
                )}
              </div>

              {replyMode === 'forward' ? (
                <div
                  ref={forwardFieldAnchorRef}
                  className="flex-1 flex items-center min-w-0 flex-wrap gap-1.5 relative"
                >
                  {forwardRecipientChips.map((recipient, idx) => (
                    <span
                      key={`forward_chip_${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/60 border border-blue-200/90 dark:border-blue-800/80 rounded-full text-xs font-medium text-blue-700 dark:text-blue-300 max-w-full select-none"
                    >
                      <MdPersonOutline size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate max-w-[160px] sm:max-w-[220px]" title={recipient}>
                        {recipient}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveForwardRecipientChip(idx);
                        }}
                        className="text-blue-400 hover:text-blue-700 dark:hover:text-blue-200 ml-0.5 cursor-pointer text-xs leading-none p-0.5"
                        title="Remove recipient"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                  <div className="flex-1 flex items-center min-w-[120px] max-w-full">
                    <input
                      ref={forwardInputRef}
                      type="text"
                      placeholder={forwardRecipientChips.length === 0 && !forwardToInputValue ? t("compose.to", "Forward to recipient...") : ""}
                      value={forwardToInputValue}
                      onChange={handleForwardInputChange}
                      onFocus={handleForwardInputFocus}
                      onBlur={handleForwardInputBlur}
                      onKeyDown={handleForwardInputKeyDown}
                      className="w-full min-w-0 bg-transparent border-none text-sm outline-none text-gray-800 dark:text-gray-200 placeholder-gray-400"
                      autoFocus
                    />
                  </div>
                  {showForwardSuggestions && (
                    <RecipientAutocomplete
                      suggestions={forwardSuggestions}
                      highlightedIndex={forwardHighlightedIndex}
                      onSelectSuggestion={(suggestion) => {
                        if (suggestion?.email) {
                          handleAddForwardRecipientChip(suggestion.email);
                        }
                      }}
                      onHoverIndex={setForwardHighlightedIndex}
                      dropdownRef={forwardDropdownRef}
                      anchorRef={forwardFieldAnchorRef}
                      isLoading={isLoadingForwardSuggestions}
                      query={forwardToInputValue}
                    />
                  )}
                </div>
              ) : (
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {cleanSenderEmail}
                </span>
              )}
            </div>
            
            <button 
              type="button"
              onClick={() => setShowReply(false)}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-gray-400 hover:text-red-500 transition-colors cursor-pointer"
              title="Close reply"
            >
              <MdClose size={16} />
            </button>
          </div>
          {replyMode === "replyAll" && replyCc && (
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 px-1">
              <span className="font-semibold shrink-0">Cc:</span>
              <input
                type="text"
                value={replyCc}
                onChange={(e) => setReplyCc(e.target.value)}
                className="flex-1 bg-transparent border-none outline-none text-gray-700 dark:text-gray-300"
              />
            </div>
          )}

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            multiple
          />

          {/* Body */}
          <div className="flex-1 mt-1 overflow-y-auto w-full inline-reply-quill relative" style={{ minHeight: "120px" }}>
            <style>{`
              .inline-reply-quill .ql-tooltip {
                z-index: 60 !important;
              }
              .inline-reply-quill .ql-toolbar {
                display: none !important;
              }
              .inline-reply-quill .ql-container {
                border: none !important;
              }
              .inline-reply-quill .ql-editor {
                padding: 8px 0 !important;
                font-size: 14px !important;
                line-height: 1.6 !important;
                min-height: 120px !important;
              }
              #inline-reply-toolbar {
                display: flex !important;
                align-items: center !important;
                flex-wrap: nowrap !important;
                gap: 8px !important;
              }
              #inline-reply-toolbar button {
                cursor: pointer !important;
                float: none !important;
                margin: 0 !important;
                padding: 0 !important;
                width: 32px !important;
                height: 32px !important;
                min-width: 32px !important;
                min-height: 32px !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                flex-shrink: 0 !important;
                border-radius: 6px !important;
                border: none !important;
                box-sizing: border-box !important;
                transition: background-color 0.15s ease, color 0.15s ease !important;
              }
              #inline-reply-toolbar .font-size-btn {
                width: auto !important;
                min-width: 88px !important;
                max-width: none !important;
                height: 32px !important;
                min-height: 32px !important;
                padding: 0 10px !important;
              }
              #inline-reply-toolbar button:hover {
                background-color: rgba(0, 0, 0, 0.06) !important;
              }
              .dark #inline-reply-toolbar button:hover {
                background-color: rgba(255, 255, 255, 0.12) !important;
              }
              #inline-reply-toolbar button.ql-active {
                background-color: rgba(59, 130, 246, 0.15) !important;
                color: #2563eb !important;
              }
              #inline-reply-toolbar button svg {
                width: 18px !important;
                height: 18px !important;
                flex-shrink: 0 !important;
              }
              #inline-reply-toolbar button.ql-bold {
                font-size: 16px !important;
                font-weight: 700 !important;
              }
              #inline-reply-toolbar button.ql-italic {
                font-size: 16px !important;
                font-style: italic !important;
                font-family: serif !important;
              }
              #inline-reply-toolbar button.ql-underline {
                font-size: 16px !important;
                text-decoration: underline !important;
                font-weight: 600 !important;
              }
              #inline-reply-toolbar button.ql-strike {
                font-size: 16px !important;
                text-decoration: line-through !important;
              }
              #inline-reply-toolbar button.ql-blockquote {
                font-size: 19px !important;
                font-weight: 700 !important;
              }
              #inline-reply-toolbar .ql-stroke {
                stroke: #4b5563 !important;
              }
              .dark #inline-reply-toolbar .ql-stroke {
                stroke: #d1d5db !important;
              }
              #inline-reply-toolbar .ql-fill {
                fill: #4b5563 !important;
              }
              .dark #inline-reply-toolbar .ql-fill {
                fill: #d1d5db !important;
              }
            `}</style>
            
            <ReactQuill
              ref={replyQuillRef}
              theme="snow"
              modules={replyQuillModules}
              bounds="self"
              value={replyBody}
              onChange={setReplyBody}
              placeholder={replyMode === 'forward' ? t("compose.body_placeholder", "Type your forwarded message here...") : t("compose.body_placeholder", "Type your reply here...")}
              className="h-full bg-white text-black"
            />
          </div>

          {/* ATTACHMENT CHIPS RENDERING */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 py-2 mt-2 border-t" style={{ borderColor: theme.border }}>
              {attachments.map((file, i) => {
                const fileName = file.fileName || file.name || `attachment_${i + 1}`;
                const isUploadingItem = Boolean(file.uploading);
                const hasError = Boolean(file.uploadError);
                return (
                <div 
                  key={file.tempId || `${fileName}_${i}`}
                  className={`flex items-center gap-2 border px-2.5 py-1 rounded-xl text-xs ${
                    hasError
                      ? "bg-red-50/80 dark:bg-red-900/20 border-red-300 dark:border-red-700"
                      : "bg-black/[0.03] dark:bg-white/[0.04]"
                  }`}
                  style={hasError ? { color: theme.text } : { borderColor: theme.border, color: theme.text }}
                >
                  {file.previewUrl ? (
                    <img
                      src={file.previewUrl}
                      alt={fileName}
                      onClick={() => handlePreviewAttachment(file)}
                      className="w-6 h-6 rounded object-cover shrink-0 cursor-pointer border border-black/10 dark:border-white/10"
                    />
                  ) : isImageFileName(fileName) ? (
                    <MdImage size={15} className="text-blue-500 dark:text-blue-400 shrink-0" />
                  ) : isVideoFileName(fileName) ? (
                    <span className="text-sm leading-none shrink-0 select-none">🎥</span>
                  ) : null}
                  <span 
                    onClick={() => {
                      if (!hasError || file.rawFile instanceof Blob) {
                        handlePreviewAttachment(file);
                      } else {
                        toast.error(file.uploadError);
                      }
                    }}
                    className={`truncate max-w-[150px] cursor-pointer hover:underline ${
                      hasError ? "text-red-600 dark:text-red-400" : "text-blue-600 dark:text-blue-400"
                    }`}
                    title={hasError ? file.uploadError : "Click to preview"}
                  >
                    {fileName}
                  </span>
                  <span className="opacity-55 font-medium">
                    {isUploadingItem
                      ? (file.progress > 0 ? `Uploading ${file.progress}%` : "Uploading...")
                      : hasError
                      ? "Failed"
                      : file.size > 0
                      ? `(${formatFileSize(file.size) || `${Math.max(1, Math.round(file.size / 1024))} KB`})`
                      : ""}
                  </span>
                  {hasError && (file.rawFile instanceof Blob || (file.isOriginalForward && file.sourceEmail)) && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (file.rawFile instanceof Blob) {
                          await uploadSingleReplyFile(file.rawFile, file.tempId, {
                            isOriginalForward: file.isOriginalForward,
                            sourceEmail: file.sourceEmail,
                            modeOverride: replyMode,
                          });
                        } else if (file.isOriginalForward && file.sourceEmail) {
                          try {
                            const fetched = await fetchOriginalAttachmentFile(file.sourceEmail, fileName, currentFolder || "INBOX");
                            await uploadSingleReplyFile(fetched, file.tempId, {
                              isOriginalForward: true,
                              sourceEmail: file.sourceEmail,
                              modeOverride: "forward",
                            });
                          } catch (err) {
                            toast.error(formatUploadErrorMessage(err, fileName));
                          }
                        }
                      }}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                      title="Retry upload"
                    >
                      Retry
                    </button>
                  )}
                  <button 
                    type="button" 
                    onClick={() => handlePreviewAttachment(file)}
                    className="text-gray-500 hover:text-blue-600 transition-colors p-0.5 rounded cursor-pointer"
                    title="Preview attachment"
                  >
                    <MdRemoveRedEye size={14} />
                  </button>
                  <button 
                    type="button" 
                    onClick={() => handleRemoveAttachment(file)}
                    className="text-red-500 hover:text-red-700 font-bold text-sm leading-none cursor-pointer"
                    title="Remove attachment"
                  >
                    ×
                  </button>
                </div>
                );
              })}
            </div>
          )}

          {/* Horizontal divider line above toolbar */}
          <hr className="border-gray-150 dark:border-neutral-800" style={{ borderColor: theme.border }} />

          {/* Bottom Toolbar Row */}
          <div className="flex items-center justify-between mt-1 flex-wrap gap-4">
            <div className="flex items-center gap-4 sm:gap-5 flex-wrap">
              {/* Send Button */}
              <button
                type="button"
                onClick={handleSendReply}
                disabled={sendingReply || uploading || attachments.some((a) => Boolean(a?.uploadError))}
                title={
                  uploading
                    ? "Waiting for attachments to upload..."
                    : attachments.some((a) => Boolean(a?.uploadError))
                    ? "Remove or retry failed attachments before sending"
                    : ""
                }
                className="px-6 py-2.5 text-white text-xs font-bold rounded-full shadow-sm hover:shadow transition-all bg-[#0b57d0] hover:bg-[#0b57d0]/90 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                {sendingReply
                  ? t("common.sending", "Sending…")
                  : uploading
                  ? "Uploading…"
                  : t("common.send", "Send")}
              </button>

              {/* Formatting bar container - always visible now next to Send button */}
              <div 
                id="inline-reply-toolbar" 
                onMouseDown={(e) => e.preventDefault()}
                className="flex items-center flex-nowrap gap-2 p-1 bg-white dark:bg-neutral-800 rounded-xl border text-gray-700 dark:text-gray-300 shrink-0 select-none max-w-full overflow-x-auto scrollbar-none relative z-30" 
                style={{ borderColor: theme.border }}
              >
                <FontSizeDropdown quillRef={replyQuillRef} direction="up" />
                
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-bold font-bold hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" title="Bold">B</button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-italic italic hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" title="Italic">I</button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-underline underline hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" title="Underline">U</button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-strike line-through hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" title="Strikethrough">S</button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-blockquote hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" title="Quote">”</button>
                
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-list hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" value="bullet" title="Bulleted List"></button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-list hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" value="ordered" title="Numbered List"></button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-indent hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" value="-1" title="Decrease Indent"></button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-indent hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" value="+1" title="Increase Indent"></button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="ql-link hover:bg-black/5 dark:hover:bg-white/10 rounded flex items-center justify-center" title="Insert Link"></button>
              </div>
            </div>

            {/* Right side utility icons: Attach file, Insert signature, Discard/Trash */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer text-gray-555 hover:text-gray-700 dark:hover:text-gray-300"
                title={t("compose.attach_files", "Attach files")}
              >
                <MdAttachFile size={18} className="transform rotate-45" />
              </button>

              <button
                type="button"
                onClick={() => toast.success("Insert signature")}
                className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer text-gray-555 hover:text-gray-700 dark:hover:text-gray-300"
                title="Insert signature"
              >
                <MdEditDocument size={18} />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (confirm("Discard draft?")) {
                    const activeDraftId = draftIdRef.current || draftId;
                    if (activeDraftId) {
                      mailAPI.deleteDbDraft(activeDraftId).catch(() => {});
                    }
                    clearDraftAttachments({
                      draftId: activeDraftId,
                      to: replyMode === "forward" ? forwardTo : cleanSenderEmail,
                      subject: buildReplySubject(),
                    });
                    draftIdRef.current = null;
                    draftInitPromiseRef.current = null;
                    forwardPreloadedKeyRef.current = null;
                    activeUploadsCountRef.current = 0;
                    cancelledAttachmentIdsRef.current.clear();
                    uploadControllersRef.current.forEach((ctrl) => {
                      try { ctrl.abort(); } catch {}
                    });
                    uploadControllersRef.current.clear();
                    setDraftId(null);
                    setUploading(false);
                    updateAttachmentsState((prev) => {
                      prev.forEach((item) => {
                        if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
                      });
                      return [];
                    });
                    setReplyBody("");
                    setReplyCc("");
                    resetForwardRecipientState();
                    setShowReplyModeMenu(false);
                    setShowReply(false);
                  }
                }}
                className="p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 hover:text-red-700 transition-colors cursor-pointer"
                title={t("compose.discard", "Discard draft")}
              >
                <MdDelete size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* FOOTER ACTIONS */}
      <div
        className="flex items-center justify-between p-4 bg-black/[0.02] dark:bg-white/[0.02] border-t shrink-0"
        style={{ borderColor: theme.border }}
      >
        {/* FOOTER ACTIONS & EMAIL PAGER */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-1 pt-1 pb-4">
          {!showReply && currentFolder !== "draft" && (
            <div className="flex flex-wrap items-center gap-3">
              <button 
                onClick={() => {
                  setShowReply(true);
                  setReplyMode('reply');
                  clearPreloadedForwardAttachments();
                  setReplyBody("");
                  resetForwardRecipientState();
                }}
                className={`px-6 py-2.5 rounded-full font-medium text-sm transition-all duration-200 flex items-center gap-2
                  ${theme.name === 'dark' 
                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-[0_2px_8px_-2px_rgba(37,99,235,0.5)]' 
                    : 'bg-white border hover:bg-gray-50 hover:shadow-sm text-gray-700'}`}
              >
                <MdReply size={18} /> {t("common.reply", "Reply")}
              </button>
              <button 
                onClick={() => {
                  setShowReply(true);
                  setReplyMode('forward');
                  setReplyBody(getOriginalEmailContentHTML(email));
                  resetForwardRecipientState();
                  preloadInlineForwardAttachments(email);
                }}
                className={`px-6 py-2.5 rounded-full font-medium text-sm transition-all duration-200 flex items-center gap-2
                  ${theme.name === 'dark' 
                    ? 'bg-gray-800 hover:bg-gray-700 text-white shadow-sm' 
                    : 'bg-white border hover:bg-gray-50 hover:shadow-sm text-gray-700'}`}
              >
                <MdForward size={18} /> {t("common.forward", "Forward")}
              </button>
            </div>
          )}

          {(() => {
            const paginationState = computeEmailDetailsPagination({
              email,
              emailList,
              currentFolder,
              visibilityFolder,
              pathname: typeof window !== "undefined" ? window.location.pathname : "",
              isScheduled,
              dateFilter,
              currentPage,
              emailsPerPage,
              totalEmails,
              canChangePage: typeof handlePageChange === 'function',
            });
            if (!paginationState) return null;
            const {
              isClientPaginatedView,
              safePage,
              localIdx,
              globalPos,
              globalTotal,
              canGoPrev,
              canGoNext,
            } = paginationState;

            return (
              <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400 ml-auto">
                <span className="font-medium">
                  {globalPos} of {globalTotal}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      if (localIdx > 0) {
                        const prevEmail = emailList[localIdx - 1];
                        if (!prevEmail.isRead && !prevEmail.read) {
                          handleMarkRead?.(prevEmail.uid ?? prevEmail.id, true, prevEmail);
                        }
                        onNavigate?.(prevEmail);
                      } else if (!isClientPaginatedView && localIdx === 0 && safePage > 1 && typeof handlePageChange === 'function') {
                        pendingPageNavRef.current = { direction: 'prev', targetPage: safePage - 1 };
                        handlePageChange(safePage - 1);
                      }
                    }}
                    disabled={!canGoPrev}
                    className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title={t("common.previous", "Previous email")}
                    aria-label="Previous email"
                  >
                    <MdChevronLeft size={20} />
                  </button>
                  <button
                    onClick={() => {
                      if (localIdx < emailList.length - 1 && localIdx !== -1) {
                        const nextEmail = emailList[localIdx + 1];
                        if (!nextEmail.isRead && !nextEmail.read) {
                          handleMarkRead?.(nextEmail.uid ?? nextEmail.id, true, nextEmail);
                        }
                        onNavigate?.(nextEmail);
                      } else if (!isClientPaginatedView && localIdx !== -1 && globalPos < globalTotal && typeof handlePageChange === 'function') {
                        pendingPageNavRef.current = { direction: 'next', targetPage: safePage + 1 };
                        handlePageChange(safePage + 1);
                      }
                    }}
                    disabled={!canGoNext}
                    className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title={t("common.next", "Next email")}
                    aria-label="Next email"
                  >
                    <MdChevronRight size={20} />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>

      {/* INLINE PREVIEW OVERLAY */}
      {previewFile && createPortal(
        <div className="fixed inset-0 bg-black/90 z-[1000] flex flex-col animate-fade-in">
          {/* HEADER */}
          <div className="flex items-center justify-between px-6 py-4 bg-black/30 border-b border-white/5 text-white select-none">
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold truncate max-w-[60vw]">
                {previewFile.fileName}
              </span>
              <span className="text-[10px] opacity-60">
                {previewFile.mimeType}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => handleDownloadAttachment(previewFile.fileName)}
                className="p-2 rounded-full hover:bg-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer"
                title="Download file"
              >
                <MdFileDownload size={20} />
              </button>
              <button
                onClick={closePreview}
                className="p-2 rounded-full hover:bg-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer"
                title="Close preview"
              >
                <MdClose size={20} />
              </button>
            </div>
          </div>

          {/* CONTENT AREA */}
          <div className="flex-1 flex items-center justify-center p-6 overflow-hidden">
            {previewFile.mimeType.startsWith("image/") ? (
              <img
                src={previewFile.blobUrl}
                alt={previewFile.fileName}
                className="max-w-full max-h-[82vh] object-contain rounded shadow-2xl select-none"
              />
            ) : previewFile.mimeType.startsWith("video/") ? (
              <video
                src={previewFile.blobUrl}
                controls
                playsInline
                className="max-w-full max-h-[82vh] rounded shadow-2xl bg-black"
              />
            ) : previewFile.mimeType === "application/pdf" ? (
              <object
                data={previewFile.blobUrl}
                type="application/pdf"
                className="w-[90vw] h-[80vh] rounded-lg shadow-2xl bg-white border-none"
              >
                <embed
                  src={previewFile.blobUrl}
                  type="application/pdf"
                  className="w-full h-full border-none rounded-lg"
                />
              </object>
            ) : previewFile.mimeType === "text/plain" ? (
              <pre className="bg-zinc-950 text-zinc-100 p-6 rounded-xl shadow-2xl overflow-auto max-w-[90vw] max-h-[80vh] text-left font-mono text-xs sm:text-sm leading-relaxed border border-zinc-800 hidden-scrollbar">
                {previewFile.textContent}
              </pre>
            ) : (
              <div className="flex flex-col items-center justify-center bg-zinc-900/60 text-white p-8 rounded-2xl border border-zinc-800 max-w-sm text-center shadow-xl">
                <span className="text-5xl mb-4 select-none">📎</span>
                <p className="font-semibold text-sm mb-1 truncate max-w-[280px]">{previewFile.fileName}</p>
                <p className="text-[11px] text-gray-400 mb-6">No inline preview available for this file type</p>
                <button
                  onClick={() => handleDownloadAttachment(previewFile.fileName)}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-full text-xs font-semibold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <MdFileDownload size={15} /> Download Attachment
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Report Modal */}
      {showReportModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col transform transition-all">
            <div className="px-6 py-4 border-b border-gray-100 dark:border-neutral-800 flex justify-between items-center bg-orange-50 dark:bg-orange-900/20">
              <h2 className="text-lg font-bold text-orange-700 dark:text-orange-500 flex items-center">
                <MdReport className="mr-2" size={24} /> Report Spam / Abuse
              </h2>
              <button 
                onClick={() => { setShowReportModal(false); setReportReason(""); }}
                className="p-2 text-gray-500 hover:bg-black/5 dark:hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              >
                <MdClose size={20} />
              </button>
            </div>
            
            <div className="p-6">
              <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                You are reporting the email from <strong className="text-gray-900 dark:text-gray-100">{cleanSenderEmail}</strong>. Please select the primary reason for this report:
              </p>
              
              <div className="space-y-3 mb-6">
                {["Spam", "Phishing / Scam", "Harassment", "Illegal Content", "Other"].map((reason) => (
                  <label key={reason} className="flex items-center p-3 border border-gray-200 dark:border-neutral-700 rounded-lg cursor-pointer hover:bg-orange-50/50 dark:hover:bg-orange-900/10 transition-colors">
                    <input 
                      type="radio" 
                      name="reportReason"
                      value={reason} 
                      checked={reportReason === reason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-4 h-4 text-orange-600 border-gray-300 focus:ring-orange-500 dark:bg-neutral-800 dark:border-neutral-600"
                    />
                    <span className="ml-3 text-sm font-medium text-gray-700 dark:text-gray-200">{reason}</span>
                  </label>
                ))}
              </div>
              
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-neutral-800">
                <button
                  onClick={() => { setShowReportModal(false); setReportReason(""); }}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReportSubmit}
                  disabled={reportLoading || !reportReason}
                  className="px-5 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 disabled:cursor-not-allowed rounded-lg transition-colors shadow-sm flex items-center cursor-pointer"
                >
                  {reportLoading ? "Submitting..." : "Submit Report"}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Read Receipt Decline Confirmation Modal */}
      {showDeclineModal && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            e.stopPropagation();
            if (!isRespondingReceipt) setShowDeclineModal(false);
          }}
        >
          <div
            className="bg-white dark:bg-neutral-900 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col border border-gray-100 dark:border-neutral-800 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-100 dark:border-neutral-800 flex justify-between items-center bg-gray-50/80 dark:bg-neutral-800/60">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                <MdRemoveRedEye className="text-blue-600 dark:text-blue-400" size={20} />
                <span>Read Receipt</span>
              </h3>
              <button
                type="button"
                disabled={isRespondingReceipt}
                onClick={() => setShowDeclineModal(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10 rounded-full transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Close"
              >
                <MdClose size={18} />
              </button>
            </div>

            <div className="p-6">
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                Are you sure you don't want to send a read receipt to the sender?
              </p>
            </div>

            <div className="px-6 py-4 bg-gray-50/50 dark:bg-neutral-800/30 border-t border-gray-100 dark:border-neutral-800 flex justify-end items-center gap-3">
              <button
                type="button"
                disabled={isRespondingReceipt}
                onClick={() => setShowDeclineModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRespondingReceipt}
                onClick={handleConfirmDeclineReadReceipt}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
              >
                {isRespondingReceipt && (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                )}
                <span>Yes, Don't Send</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default EmailDetails;