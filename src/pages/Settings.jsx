import React, { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Mail,
  Star,
  Clock,
  Send,
  FileText,
  Trash2,
  Layers,
  Calendar,
  AlertOctagon,
  Inbox as LucideInbox,
  Archive,
  BarChart2,
  Bookmark,
  Database,
  Tag,
  PanelLeft,
} from "lucide-react";
import {
  MdSettings,
  MdColorLens,
  MdSecurity,
  MdEmail,
  MdDevices,
  MdHistory,
  MdNotifications,
  MdAccessTime,
  MdLock,
  MdPalette,
  MdFormatPaint,
  MdVolumeUp,
  MdSettingsBackupRestore,
  MdRefresh,
  MdFileUpload,
  MdSignalCellularAlt,
  MdPhoneAndroid,
  MdTabletMac,
  MdComputer,
  MdDelete,
  MdCheckCircle,
  MdError,
  MdAdd,
  MdClose,
  MdPersonAdd,
  MdContentCopy,
  MdCheck,
  MdShare,
  MdLink,
  MdInfoOutline,
  MdGroup,
  MdFlashOn,
  MdCardGiftcard,
  MdKeyboard,
  MdInbox,
  MdSend,
  MdDrafts,
  MdStar,
  MdSearch,
  MdReply,
  MdForward,
  MdArchive,
  MdTune,
  MdHelpOutline,
  MdLightbulb,
  MdLabel,
  MdVisibility,
  MdVisibilityOff
} from "react-icons/md";
import { motion } from "framer-motion";
import inviteFriendsIllustration from "../assets/invite-friends-illustration.jpg";
import { emailAPI, authAPI, userAPI, signatureAPI, settingsAPI } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useMail } from "../context/MailContext";
import { useTheme, PRESET_BACKGROUNDS, themes, DEFAULT_SIDEBAR_PREFS } from "../context/ThemeContext";
import { useTranslation, normalizeLang } from "../context/LanguageContext";
import { useNotificationPreferences } from "../context/NotificationPreferenceContext";
import toast from "react-hot-toast";
import { formatActivityTimestamp, sortActivityLogs } from "../utils/activityDateUtils";
import { canAccessAllInbox } from "../utils/accountUtils";
import {
  parseSessionUserAgent,
  getSessionUniqueId,
  normalizeActiveSessions,
  normalizeActivityLogs,
} from "../utils/sessionUtils";
import {
  PASSWORD_REQUIREMENTS,
  evaluatePasswordStrength,
  validateChangePassword,
} from "../utils/passwordValidation";
import {
  isNotificationSupported,
  getNotificationPermission,
  requestDesktopNotificationPermission,
} from "../utils/desktopNotification";
import { validateBnxMailAddress } from "../utils/emailDomainValidation";
import {
  resolveAccountScopeEmail,
  normalizeUndoSendDelay,
  getStoredUndoSendDelay,
  saveStoredUndoSendDelay,
  extractUndoSendDelayFromResponse,
} from "../utils/undoSendSettings";
import {
  NOTIFICATION_SETTINGS_EVENT,
  getStoredNotificationPreferences,
  saveStoredNotificationPreferences,
  extractNotificationPreferencesFromResponse,
} from "../utils/notificationSettings";
import {
  DEFAULT_APPEARANCE_PREFS,
  getAppearanceAccountKey,
  normalizeWallpaperPreference,
  isProtectedServerWallpaperUrl,
} from "../utils/appearanceSettings";
import LabelManagement from "./LabelManagement";
import ReactQuill, { Quill } from "react-quill";
import "react-quill/dist/quill.snow.css";
import "../utils/quillPatch";
import ImageResize from 'quill-image-resize-module-react';

// Make Quill globally available for ImageResize
window.Quill = Quill;
if (!Quill.imports['modules/imageResize']) {
  Quill.register('modules/imageResize', ImageResize, true);
}

const quillModules = {
  toolbar: [
    [{ 'header': [1, 2, false] }],
    ['bold', 'italic', 'underline', 'strike', 'blockquote'],
    [{ 'list': 'ordered' }, { 'list': 'bullet' }, { 'indent': '-1' }, { 'indent': '+1' }],
    ['link'],
    ['clean']
  ],
  imageResize: {
    parchment: Quill.import('parchment'),
    modules: ['Resize', 'DisplaySize', 'Toolbar']
  }
};

const KNOWN_CLIENT_APPS = {
  "bit-tool": {
    clientId: "bit-tool",
    appName: "Bit Tool",
    clientSecret: "secure-bit-tool-secret-2026",
    storageKey: "bit_tool_oauth_session",
    redirectUri: "http://localhost:5173/auth"
  },
  "beta_website": {
    clientId: "beta_website",
    appName: "Beta Website",
    clientSecret: "secure-beta-secret-2026",
    storageKey: "beta_website_oauth_session",
    redirectUri: "http://localhost:5173/"
  },
  "beta-storage": {
    clientId: "beta-storage",
    appName: "Beta Storage",
    clientSecret: "secure-storage-secret-2026",
    storageKey: "beta_storage_oauth_session",
    redirectUri: "http://localhost:5173/"
  },
  "cliks-business": {
    clientId: "cliks-business",
    appName: "Cliks Business",
    clientSecret: "secure-cliks-biz-secret-2026",
    storageKey: "cliks_business_oauth_session",
    redirectUri: "https://cliksbusiness.com/"
  }
};

const SIDEBAR_SYSTEM_ITEMS = [
  { name: "Inbox", labelKey: "sidebar.inbox" },
  { name: "Starred", labelKey: "sidebar.starred" },
  { name: "Sent", labelKey: "sidebar.sent" },
  { name: "Draft", labelKey: "sidebar.draft" },
  { name: "Trash", labelKey: "sidebar.trash" },
  { name: "Snoozed", labelKey: "sidebar.snoozed" },
  { name: "All Inbox", labelKey: "sidebar.all_inbox", requiresAllInbox: true },
  { name: "Scheduled", labelKey: "sidebar.scheduled" },
  { name: "Important", labelKey: "sidebar.important" },
  { name: "Spam", labelKey: "sidebar.spam" },
  { name: "All Mail", labelKey: "sidebar.all_mail" },
  { name: "Archive", labelKey: "sidebar.archive" },
  { name: "Unread", labelKey: "sidebar.unread" },
  { name: "Templates", labelKey: "sidebar.templates" },
  { name: "Subscriptions", labelKey: "sidebar.subscriptions" },
  { name: "Manage Labels", labelKey: "sidebar.manage_labels" },
  { name: "Analytics", labelKey: "sidebar.analytics" },
  { name: "Mail Backup", labelKey: "sidebar.mail_backup" },
];

const SIDEBAR_CARD_ICONS = {
  Inbox: <Mail size={16} strokeWidth={1.8} />,
  Starred: <Star size={16} strokeWidth={1.8} />,
  Sent: <Send size={16} strokeWidth={1.8} />,
  Draft: <FileText size={16} strokeWidth={1.8} />,
  Trash: <Trash2 size={16} strokeWidth={1.8} />,
  Snoozed: <Clock size={16} strokeWidth={1.8} />,
  "All Inbox": <Layers size={16} strokeWidth={1.8} />,
  Scheduled: <Calendar size={16} strokeWidth={1.8} />,
  Important: <Bookmark size={16} strokeWidth={1.8} />,
  Spam: <AlertOctagon size={16} strokeWidth={1.8} />,
  "All Mail": <LucideInbox size={16} strokeWidth={1.8} />,
  Archive: <Archive size={16} strokeWidth={1.8} />,
  Unread: <Mail size={16} strokeWidth={1.8} />,
  Templates: <FileText size={16} strokeWidth={1.8} />,
  Subscriptions: <Bookmark size={16} strokeWidth={1.8} />,
  "Manage Labels": <Tag size={16} strokeWidth={1.8} />,
  Analytics: <BarChart2 size={16} strokeWidth={1.8} />,
  "Mail Backup": <Database size={16} strokeWidth={1.8} />,
};

const Settings = () => {
  const { t, applyLanguage, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { user, getSessions, switchAccount } = useAuth();
  const { labels: customSidebarLabels = [] } = useMail();
  const {
    theme, changeTheme, currentThemeName,
    backgroundImage, wallpaperPreference, setBackgroundImage, clearBackgroundImage,
    applyAppearanceState,
    readingPaneMode: globalReadingPaneMode,
    setReadingPaneModeState,
    emailsPerPage, setEmailsPerPageState,
    sidebarPreferences, setSidebarPreferences,
    sidebarVisibilityPreferences,
    toggleSidebarVisibilityItem,
    customAccentColor, updateCustomAccentColor,
    customFontSize, updateCustomFontSize
  } = useTheme();

  const sidebarSectionCards = React.useMemo(() => {
    const systemCards = SIDEBAR_SYSTEM_ITEMS.filter(
      (item) => !item.requiresAllInbox || canAccessAllInbox(user)
    ).map((item) => ({
      id: `folder:${item.name}`,
      displayLabel: t(item.labelKey, item.name),
      icon: SIDEBAR_CARD_ICONS[item.name] || <Mail size={16} strokeWidth={1.8} />,
    }));

    const seenLabelIds = new Set();
    const labelCards = [];
    for (const lbl of Array.isArray(customSidebarLabels) ? customSidebarLabels : []) {
      if (!lbl || lbl.id == null || !lbl.name) continue;
      const key = String(lbl.id);
      if (seenLabelIds.has(key)) continue;
      seenLabelIds.add(key);
      labelCards.push({
        id: `label:${key}`,
        displayLabel: lbl.name,
        icon: <MdLabel size={16} style={{ color: lbl.colorHex || "#135bec" }} />,
      });
    }

    return [...systemCards, ...labelCards];
  }, [user, customSidebarLabels, t]);

  const bgFileRef = useRef(null);
  const savingRef = useRef(false);
  const mainContentRef = useRef(null);
  const [activeTab, setActiveTab] = useState(() => {
    return routerLocation.state?.tab || "accounts";
  });

  useEffect(() => {
    if (routerLocation.state?.tab) {
      setActiveTab(routerLocation.state.tab);
    }
  }, [routerLocation.state?.tab]);

  useEffect(() => {
    const handleOpenShortcuts = () => setActiveTab("shortcuts");
    window.addEventListener("bnx-open-shortcuts-tab", handleOpenShortcuts);
    return () => window.removeEventListener("bnx-open-shortcuts-tab", handleOpenShortcuts);
  }, []);
  const [shortcutFilter, setShortcutFilter] = useState("");
  const [customBgUrl, setCustomBgUrl] = useState("");
  const [selectedWallpaper, setSelectedWallpaper] = useState(
    () => (wallpaperPreference !== undefined ? wallpaperPreference : normalizeWallpaperPreference(backgroundImage))
  );
  const [uploadedWallpaperPreview, setUploadedWallpaperPreview] = useState(null);
  const uploadedPreviewUrlRef = useRef(null);
  const [uploadingWallpaper, setUploadingWallpaper] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState(() => currentThemeName || "Classic");

  const revokeUploadedWallpaperPreview = useCallback(() => {
    if (uploadedPreviewUrlRef.current) {
      try { URL.revokeObjectURL(uploadedPreviewUrlRef.current); } catch { }
      uploadedPreviewUrlRef.current = null;
    }
    setUploadedWallpaperPreview(null);
  }, []);

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrlRef.current) {
        try { URL.revokeObjectURL(uploadedPreviewUrlRef.current); } catch { }
        uploadedPreviewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setSelectedWallpaper(
      wallpaperPreference !== undefined
        ? wallpaperPreference
        : normalizeWallpaperPreference(backgroundImage)
    );
  }, [wallpaperPreference, activeTab]);

  const resolvedWallpaperPreviewSrc = React.useMemo(() => {
    if (!selectedWallpaper) return null;
    if (uploadedWallpaperPreview && uploadedWallpaperPreview.source === selectedWallpaper) {
      return uploadedWallpaperPreview.objectUrl;
    }
    if (selectedWallpaper === wallpaperPreference && backgroundImage) {
      return backgroundImage;
    }
    if (isProtectedServerWallpaperUrl(selectedWallpaper)) {
      return backgroundImage || null;
    }
    return selectedWallpaper;
  }, [selectedWallpaper, uploadedWallpaperPreview, wallpaperPreference, backgroundImage]);

  useEffect(() => {
    setSelectedTheme(currentThemeName || "Classic");
  }, [currentThemeName, activeTab]);

  const scrollToTop = useCallback(() => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTop = 0;
      if (typeof mainContentRef.current.scrollTo === "function") {
        mainContentRef.current.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  useEffect(() => {
    scrollToTop();
  }, [activeTab, scrollToTop]);
  const [emails, setEmails] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState("");
  const [revokingDeviceSessionId, setRevokingDeviceSessionId] = useState(null);
  const [externalSessions, setExternalSessions] = useState([]);
  const [confirmRevokeModal, setConfirmRevokeModal] = useState(null);
  const [revokingSessionId, setRevokingSessionId] = useState(null);
  const [authorizingClientId, setAuthorizingClientId] = useState(null);
  const [revokedExternalSessions, setRevokedExternalSessions] = useState(() => {
    try {
      const stored = localStorage.getItem('bnx_revoked_external_sessions');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });
  const [activityLogs, setActivityLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState("");
  const sessionsInFlightRef = useRef(null);
  const logsInFlightRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [localEmailsPerPage, setLocalEmailsPerPage] = useState(emailsPerPage);

  // Form states
  const [showCreateEmail, setShowCreateEmail] = useState(false);
  const [newEmail, setNewEmail] = useState({ emailName: "", password: "" });
  const [passwords, setPasswords] = useState({ oldPassword: "", newPassword: "" });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [recoveryInfo, setRecoveryInfo] = useState({ recoveryEmail: "", phoneNumber: "" });

  // Backend user settings states
  const [phoneNumber, setPhoneNumber] = useState("");
  const [location, setLocation] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const initialNotifPrefs = getStoredNotificationPreferences(user?.email);
  const [inboxNotifications, setInboxNotifications] = useState(initialNotifPrefs.inboxNotifications);
  const [sentNotifications, setSentNotifications] = useState(initialNotifPrefs.sentNotifications);
  const [starredNotifications, setStarredNotifications] = useState(initialNotifPrefs.starredNotifications);
  const [snoozedNotifications, setSnoozedNotifications] = useState(initialNotifPrefs.snoozedNotifications);
  const [updatingNotificationKey, setUpdatingNotificationKey] = useState(null);
  const notifPreferencesContext = useNotificationPreferences();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(false);
  const [quietHoursStart, setQuietHoursStart] = useState("22:00");
  const [quietHoursEnd, setQuietHoursEnd] = useState("07:00");
  const [themeMode, setThemeMode] = useState("System Default");
  const [accentColor, setAccentColor] = useState("#135bec");
  const [fontSize, setFontSize] = useState(1.0);
  const [density, setDensity] = useState("Default");
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [biometricsEnabled, setBiometricsEnabled] = useState(true);

  // 2FA Setup & Disable Modal States
  const [show2faSetupModal, setShow2faSetupModal] = useState(false);
  const [setupStep, setSetupStep] = useState('scan'); // 'scan' | 'recovery'
  const [twoFaSetupData, setTwoFaSetupData] = useState({ secret: '', qrCodeUrl: '', otpauthUri: '' });
  const [setupOtp, setSetupOtp] = useState('');
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupError, setSetupError] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const [showDisable2faModal, setShowDisable2faModal] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableLoading, setDisableLoading] = useState(false);
  const [disableError, setDisableError] = useState('');
  const [language, setLanguage] = useState(() => normalizeLang(currentLanguage || "en"));

  useEffect(() => {
    if (currentLanguage) {
      setLanguage(currentLanguage);
    }
  }, [currentLanguage]);
  const [spellingCheck, setSpellingCheck] = useState(true);
  const [grammarCheck, setGrammarCheck] = useState(true);
  const [autoCorrect, setAutoCorrect] = useState(true);
  const [writingSuggestions, setWritingSuggestions] = useState(true);
  const [savedComposingState, setSavedComposingState] = useState(null);
  const [desktopNotifications, setDesktopNotifications] = useState(() => Boolean(notifPreferencesContext?.desktopNotifications));
  const [desktopPermissionState, setDesktopPermissionState] = useState(() => getNotificationPermission());
  const [updatingDesktopNotif, setUpdatingDesktopNotif] = useState(false);

  useEffect(() => {
    if (!notifPreferencesContext?.loading && notifPreferencesContext?.desktopNotifications !== undefined) {
      setDesktopNotifications(Boolean(notifPreferencesContext.desktopNotifications));
    }
  }, [notifPreferencesContext?.desktopNotifications, notifPreferencesContext?.loading]);
  const [defaultFontFamily, setDefaultFontFamily] = useState(() => localStorage.getItem("bnx_setting_fontFamily") || "Arial");
  const [defaultFontSize, setDefaultFontSize] = useState(() => localStorage.getItem("bnx_setting_fontSizeText") || "Normal");
  const [defaultTextColor, setDefaultTextColor] = useState(() => localStorage.getItem("bnx_setting_textColor") || "#000000");

  // Client-only preference states
  const [signatures, setSignatures] = useState(() => {
    try {
      const cached = sessionStorage.getItem("bnx_cached_signatures");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [editingSignatureId, setEditingSignatureId] = useState(null);
  const [undoSendDelay, setUndoSendDelay] = useState(() => getStoredUndoSendDelay(user?.email));
  const [readingPaneMode, setReadingPaneMode] = useState(() => globalReadingPaneMode || "no_split");

  useEffect(() => {
    if (globalReadingPaneMode) {
      setReadingPaneMode(globalReadingPaneMode);
    }
  }, [globalReadingPaneMode, activeTab]);
  const [bulkMailEnabled, setBulkMailEnabled] = useState(() => localStorage.getItem("bnx_bulk_mail_filter") !== "false");
  const [notificationEnabled, setNotificationEnabled] = useState(() => localStorage.getItem("bnx_notification_filter") !== "false");

  // Accounts tab interactive states
  const [accountPassForm, setAccountPassForm] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" });
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [newAccountInput, setNewAccountInput] = useState({ email: "", accountName: "", provider: "IMAP" });
  const [addAccountError, setAddAccountError] = useState("");
  const [securityToggles, setSecurityToggles] = useState({
    loginAlerts: true,
    sslEnforced: true,
    idleTimeout: "never",
    reAuthSensitive: true,
    locationHistory: false,
    recoveryMethodsEnabled: true
  });
  const [securitySettingsLoaded, setSecuritySettingsLoaded] = useState(false);
  const [updatingLocationHistory, setUpdatingLocationHistory] = useState(false);
  const [connectedServices, setConnectedServices] = useState([
    { id: "google", name: "Google Workspace / Gmail", icon: "ðŸŒ", connected: false },
    { id: "outlook", name: "Microsoft Outlook / Office 365", icon: "📬", connected: false },
    { id: "custom_imap", name: "Custom IMAP / POP3 Mailbox", icon: "âœ‰ï¸", connected: false }
  ]);

  // OTP Verification states for Recovery Email & Phone
  const [isRecoveryEmailVerified, setIsRecoveryEmailVerified] = useState(false);
  const [isRecoveryPhoneVerified, setIsRecoveryPhoneVerified] = useState(false);
  const [savedRecoveryInfo, setSavedRecoveryInfo] = useState({
    recoveryEmail: "",
    phoneNumber: "",
    isRecoveryEmailVerified: false,
    isRecoveryPhoneVerified: false
  });
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpTarget, setOtpTarget] = useState("email");
  const [activeContact, setActiveContact] = useState("");
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const otpInputRefs = useRef([]);

  // Invite Friends interactive states
  const [copySuccess, setCopySuccess] = useState(false);

  const getInvitationUrl = () => {
    const origin = typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.bnxmail.com";
    const refUser = user?.username || (user?.email ? user.email.split("@")[0] : "");
    return refUser ? `${origin}/register?ref=${refUser}` : `${origin}/register`;
  };

  const handleCopyLink = async () => {
    const url = getInvitationUrl();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = url;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const successful = document.execCommand("copy");
        document.body.removeChild(textArea);
        if (!successful) throw new Error("Clipboard copy failed");
      }
      setCopySuccess(true);
      toast.success(t("settings.invitation_copied", "Invitation link copied successfully!"), {
        id: "invite-copy-toast",
        duration: 3000
      });
    } catch (err) {
      console.error("Failed to copy link:", err);
      toast.error(t("settings.invitation_copy_failed", "Failed to copy link to clipboard"), {
        id: "invite-copy-toast",
        duration: 3000
      });
    }
  };

  const handleNativeShare = async () => {
    const url = getInvitationUrl();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Join me on B2Auth & BNXmail",
          text: "Invite your friends to join B2Auth and explore BNXmail.",
          url: url
        });
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Web Share failed:", err);
          handleCopyLink();
        }
      }
    } else {
      handleCopyLink();
    }
  };

  const getMaskedContact = (val, type) => {
    if (!val) return "";
    const str = String(val).trim();
    if (type === "email" || str.includes("@")) {
      const parts = str.split("@");
      if (parts.length < 2) return str;
      const user = parts[0];
      const domain = parts[1];
      const maskedUser = user.length <= 2
        ? user.charAt(0) + "*"
        : user.charAt(0) + "*".repeat(user.length - 2) + user.charAt(user.length - 1);
      return `${maskedUser}@${domain}`;
    } else {
      const digits = str.replace(/\D/g, "");
      if (digits.length < 4) return str;
      if (digits.length === 10) {
        return `${digits.slice(0, 2)}******${digits.slice(8)}`;
      }
      return `${digits.slice(0, 2)}${"*".repeat(digits.length - 4)}${digits.slice(-2)}`;
    }
  };

  // Countdown timer effect for OTP resend
  useEffect(() => {
    let timer;
    if (resendTimer > 0) {
      timer = setInterval(() => setResendTimer(prev => prev - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [resendTimer]);

  // Auto-focus first digit input when OTP modal appears
  useEffect(() => {
    if (showOtpModal) {
      const timer = setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [showOtpModal]);

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const newDigits = [...otpDigits];
    for (let i = 0; i < pasted.length; i++) {
      newDigits[i] = pasted[i];
    }
    setOtpDigits(newDigits);
    const nextIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[nextIdx]?.focus();
  };

  const sendOtp = async (target, contact) => {
    const normTarget = target === "phone" || target === "mobile" ? "phone" : "email";
    const contactToUse = contact || activeContact || (normTarget === "email" ? recoveryInfo.recoveryEmail?.trim() : recoveryInfo.phoneNumber?.trim());
    if (!contactToUse) {
      toast.error(normTarget === "email" ? "Recovery email address is required" : "Recovery phone number is required", { id: "settings-save-toast" });
      return;
    }

    if (resendTimer > 0) {
      toast.error(`Please wait ${resendTimer}s before requesting a new code.`, { id: "settings-save-toast" });
      return;
    }

    try {
      setSendingOtp(true);
      const payload = {
        target: normTarget,
        type: normTarget,
        verificationType: normTarget,
        method: normTarget,
        contact: contactToUse,
        ...(normTarget === "email"
          ? { email: contactToUse, recoveryEmail: contactToUse }
          : { phone: contactToUse, phoneNumber: contactToUse, mobile: contactToUse, mobileNumber: contactToUse })
      };

      const res = await userAPI.sendRecoveryOtp(payload);
      if (res.data?.success) {
        setOtpDigits(["", "", "", "", "", ""]);
        setResendTimer(60);
        setShowOtpModal(true);
        setActiveContact(contactToUse);
        setOtpTarget(normTarget);
        const maskedContact = getMaskedContact(contactToUse, normTarget);
        toast.success(`Verification code sent to ${maskedContact}`, { id: "settings-save-toast", duration: 5000 });
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.response?.data?.error || err.message || "Failed to send verification code. Please try again.";
      toast.error(errMsg, { id: "settings-save-toast" });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleInitiateVerification = async (target) => {
    const email = recoveryInfo.recoveryEmail?.trim();
    const phone = recoveryInfo.phoneNumber?.trim();

    if (target === "email") {
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        toast.error(t("settings.valid_email_required", "Please enter a valid recovery email address"), { id: "settings-save-toast" });
        return;
      }
      setOtpTarget("email");
      setActiveContact(email);
      await sendOtp("email", email);
    } else {
      if (!phone || !/^\d{10}$/.test(phone)) {
        toast.error(t("settings.valid_phone_required", "Recovery phone number must be exactly 10 digits"), { id: "settings-save-toast" });
        return;
      }
      setOtpTarget("phone");
      setActiveContact(phone);
      await sendOtp("phone", phone);
    }
  };

  const handleStartOtpVerification = async (e) => {
    e.preventDefault();
    const email = recoveryInfo.recoveryEmail?.trim();
    const phone = recoveryInfo.phoneNumber?.trim();

    if (!email && !phone) {
      toast.error("Please enter a Recovery Email or Recovery Phone Number", { id: "settings-save-toast" });
      return;
    }

    if (phone && !/^\d{10}$/.test(phone)) {
      toast.error("Recovery Phone Number must be exactly 10 digits", { id: "settings-save-toast" });
      return;
    }

    if (email && !isRecoveryEmailVerified) {
      handleInitiateVerification("email");
      return;
    }

    if (phone && !isRecoveryPhoneVerified) {
      handleInitiateVerification("phone");
      return;
    }

    toast.success("Recovery details are up to date and verified ✓", { id: "settings-save-toast" });
  };

  const handleVerifyOtpSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const entered = otpDigits.join("");
    if (entered.length < 6) {
      toast.error(t("settings.enter_complete_otp", "Please enter complete 6-digit OTP code"), { id: "settings-save-toast" });
      return;
    }

    const normTarget = otpTarget === "phone" || otpTarget === "mobile" ? "phone" : "email";
    const contactToUse = activeContact || (normTarget === "email" ? recoveryInfo.recoveryEmail?.trim() : recoveryInfo.phoneNumber?.trim());

    try {
      setIsVerifyingOtp(true);
      const payload = {
        target: normTarget,
        type: normTarget,
        verificationType: normTarget,
        method: normTarget,
        contact: contactToUse,
        otp: entered,
        code: entered,
        ...(normTarget === "email"
          ? { email: contactToUse, recoveryEmail: contactToUse }
          : { phone: contactToUse, phoneNumber: contactToUse, mobile: contactToUse, mobileNumber: contactToUse })
      };

      const res = await userAPI.verifyRecoveryOtp(payload);

      if (res.data?.success) {
        const maskedContact = getMaskedContact(contactToUse, normTarget);
        if (normTarget === "email") {
          setIsRecoveryEmailVerified(true);
          setSavedRecoveryInfo(prev => ({
            ...prev,
            recoveryEmail: contactToUse,
            isRecoveryEmailVerified: true
          }));
          setRecoveryInfo(prev => ({
            ...prev,
            recoveryEmail: contactToUse
          }));
          toast.success(`Recovery Email (${maskedContact}) Verified Successfully! ✓`, { id: "settings-save-toast", duration: 4000 });
        } else {
          setIsRecoveryPhoneVerified(true);
          setSavedRecoveryInfo(prev => ({
            ...prev,
            phoneNumber: contactToUse,
            isRecoveryPhoneVerified: true
          }));
          setRecoveryInfo(prev => ({
            ...prev,
            phoneNumber: contactToUse
          }));
          toast.success(`Recovery Phone (${maskedContact}) Verified Successfully! ✓`, { id: "settings-save-toast", duration: 4000 });
        }
        setShowOtpModal(false);
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.response?.data?.error || err.message || "Invalid OTP code. Please try again.";
      toast.error(errMsg, { id: "settings-save-toast" });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleDigitChange = (index, val) => {
    if (!/^\d*$/.test(val)) return;
    const newDigits = [...otpDigits];
    newDigits[index] = val.slice(-1);
    setOtpDigits(newDigits);

    if (val && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const settingsLoadedRef = useRef(false);
  const signaturesLoadedRef = useRef(false);
  const emailsLoadedRef = useRef(false);
  const recoveryLoadedRef = useRef(false);
  const settingsFetchGenRef = useRef(0);
  const activeAccountEmail = resolveAccountScopeEmail(user?.email);
  const prevAccountEmailRef = useRef(activeAccountEmail);

  // Reset loaded refs only when switching accounts; must run before tab fetch effect
  useEffect(() => {
    if (prevAccountEmailRef.current !== activeAccountEmail) {
      prevAccountEmailRef.current = activeAccountEmail;
      settingsFetchGenRef.current += 1;
      settingsLoadedRef.current = false;
      signaturesLoadedRef.current = false;
      emailsLoadedRef.current = false;
      recoveryLoadedRef.current = false;
      setSecuritySettingsLoaded(false);
      revokeUploadedWallpaperPreview();
      setSelectedWallpaper(wallpaperPreference ?? null);
      setUndoSendDelay(getStoredUndoSendDelay(activeAccountEmail));
      const scopedNotifs = getStoredNotificationPreferences(activeAccountEmail);
      setInboxNotifications(scopedNotifs.inboxNotifications);
      setSentNotifications(scopedNotifs.sentNotifications);
      setStarredNotifications(scopedNotifs.starredNotifications);
      setSnoozedNotifications(scopedNotifs.snoozedNotifications);
      setDesktopNotifications(scopedNotifs.desktopNotifications);
    }
  }, [activeAccountEmail]);

  // Fetch initial data based on active tab without redundant duplicate fetches
  useEffect(() => {
    if (activeTab === "accounts") {
      if (!emailsLoadedRef.current) fetchEmails();
      if (!recoveryLoadedRef.current) fetchRecoveryInfo();
      if (!settingsLoadedRef.current) fetchBackendSettings();
    } else if (activeTab === "composing") {
      if (!settingsLoadedRef.current) fetchBackendSettings();
      if (!signaturesLoadedRef.current) fetchSignatures();
    } else if (activeTab === "notifications" || activeTab === "appearance") {
      if (!settingsLoadedRef.current) fetchBackendSettings();
    } else if (activeTab === "security") {
      if (!recoveryLoadedRef.current) fetchRecoveryInfo();
      if (!settingsLoadedRef.current) fetchBackendSettings();
    } else if (activeTab === "sessions") {
      fetchSessions();
      fetchExternalSessions();
      fetchActivityLogs();
    }
  }, [activeTab, activeAccountEmail]);

  // Refresh sessions and activity logs when revisiting the tab or regaining window focus
  useEffect(() => {
    if (activeTab !== "sessions") return;

    const handleFocusRefresh = () => {
      if (document.visibilityState === "visible") {
        fetchSessions();
        fetchExternalSessions();
        fetchActivityLogs();
      }
    };

    window.addEventListener("focus", handleFocusRefresh);
    document.addEventListener("visibilitychange", handleFocusRefresh);

    return () => {
      window.removeEventListener("focus", handleFocusRefresh);
      document.removeEventListener("visibilitychange", handleFocusRefresh);
    };
  }, [activeTab]);

  const fetchBackendSettings = async () => {
    const reqGen = ++settingsFetchGenRef.current;
    const reqEmail = activeAccountEmail;
    try {
      setLoading(true);

      // Fetch user settings, composing preferences, and text-style in parallel
      // using allSettled so one slow or failing request does NOT block the others
      const [userSettingsSettled, composingSettled, textStyleSettled] = await Promise.allSettled([
        userAPI.getSettings(),
        settingsAPI.getComposing(),
        settingsAPI.getTextStyle()
      ]);

      if (reqGen !== settingsFetchGenRef.current || resolveAccountScopeEmail(user?.email) !== reqEmail) {
        return;
      }

      let nextSpelling = spellingCheck;
      let nextGrammar = grammarCheck;
      let nextAutoCorrect = autoCorrect;
      let nextWritingSuggestions = writingSuggestions;
      let nextLang = language;
      let nextDelay = undoSendDelay;
      let nextFontFamily = defaultFontFamily;
      let nextFontSizeText = defaultFontSize;
      let nextTextColor = defaultTextColor;
      let nextBulkMail = bulkMailEnabled;
      let nextNotifFilter = notificationEnabled;

      // 1. Process Composing Preferences
      if (composingSettled.status === 'fulfilled' && composingSettled.value?.data) {
        const cd = composingSettled.value.data?.data || composingSettled.value.data;
        if (cd.spellingCheckEnabled !== undefined) {
          nextSpelling = Boolean(cd.spellingCheckEnabled);
          setSpellingCheck(nextSpelling);
        }
        if (cd.grammarCheckEnabled !== undefined) {
          nextGrammar = Boolean(cd.grammarCheckEnabled);
          setGrammarCheck(nextGrammar);
        }
        if (cd.autoCorrectEnabled !== undefined) {
          nextAutoCorrect = Boolean(cd.autoCorrectEnabled);
          setAutoCorrect(nextAutoCorrect);
        }
        if (cd.smartComposeEnabled !== undefined) {
          nextWritingSuggestions = Boolean(cd.smartComposeEnabled);
          setWritingSuggestions(nextWritingSuggestions);
        }
      } else if (composingSettled.status === 'rejected') {
        console.warn("Composing preferences load notice:", composingSettled.reason?.message);
      }

      // 2. Process Text Style Preferences
      if (textStyleSettled.status === 'fulfilled' && textStyleSettled.value?.data) {
        const ts = textStyleSettled.value.data;
        if (ts.fontFamily) {
          nextFontFamily = ts.fontFamily;
          setDefaultFontFamily(ts.fontFamily);
          localStorage.setItem("bnx_setting_fontFamily", ts.fontFamily);
        }
        if (ts.fontSize) {
          nextFontSizeText = ts.fontSize;
          setDefaultFontSize(ts.fontSize);
          localStorage.setItem("bnx_setting_fontSizeText", ts.fontSize);
        }
        if (ts.textColor) {
          nextTextColor = ts.textColor;
          setDefaultTextColor(ts.textColor);
          localStorage.setItem("bnx_setting_textColor", ts.textColor);
        }
      } else if (textStyleSettled.status === 'rejected') {
        console.warn("Text style preferences load notice:", textStyleSettled.reason?.message);
      }

      // 3. Process Main User Settings
      if (userSettingsSettled.status === 'fulfilled') {
        const res = userSettingsSettled.value;
        const settingsData = res.data?.data?.settings || res.data?.data || res.data?.settings || res.data || {};

        if (settingsData.spellingCheckEnabled !== undefined) {
          nextSpelling = Boolean(settingsData.spellingCheckEnabled);
          setSpellingCheck(nextSpelling);
        } else if (settingsData.spellingCheck !== undefined) {
          nextSpelling = Boolean(settingsData.spellingCheck);
          setSpellingCheck(nextSpelling);
        }

        if (settingsData.grammarCheckEnabled !== undefined) {
          nextGrammar = Boolean(settingsData.grammarCheckEnabled);
          setGrammarCheck(nextGrammar);
        } else if (settingsData.grammarCheck !== undefined) {
          nextGrammar = Boolean(settingsData.grammarCheck);
          setGrammarCheck(nextGrammar);
        }

        if (settingsData.autoCorrectEnabled !== undefined) {
          nextAutoCorrect = Boolean(settingsData.autoCorrectEnabled);
          setAutoCorrect(nextAutoCorrect);
        } else if (settingsData.autoCorrect !== undefined) {
          nextAutoCorrect = Boolean(settingsData.autoCorrect);
          setAutoCorrect(nextAutoCorrect);
        }

        if (settingsData.smartComposeEnabled !== undefined) {
          nextWritingSuggestions = Boolean(settingsData.smartComposeEnabled);
          setWritingSuggestions(nextWritingSuggestions);
        } else if (settingsData.writingSuggestions !== undefined) {
          nextWritingSuggestions = Boolean(settingsData.writingSuggestions);
          setWritingSuggestions(nextWritingSuggestions);
        }

        if (res.data?.success || res.status === 200) {
          const d = settingsData;
          setPhoneNumber(d.phoneNumber || "");
          setLocation(d.location || "");
          setJobTitle(d.jobTitle || "");
          const extractedNotifs = extractNotificationPreferencesFromResponse(res);
          const nextInboxNotif = extractedNotifs?.inboxNotifications ?? d.inboxNotifications ?? true;
          const nextSentNotif = extractedNotifs?.sentNotifications ?? d.sentNotifications ?? false;
          const nextStarredNotif = extractedNotifs?.starredNotifications ?? d.starredNotifications ?? true;
          const nextSnoozedNotif = extractedNotifs?.snoozedNotifications ?? d.snoozedNotifications ?? true;
          const hasServerDesktopNotif = extractedNotifs?.desktopNotifications !== undefined;
          const nextDesktopNotif = hasServerDesktopNotif
            ? Boolean(extractedNotifs.desktopNotifications)
            : Boolean(notifPreferencesContext?.desktopNotifications);
          setInboxNotifications(Boolean(nextInboxNotif));
          setSentNotifications(Boolean(nextSentNotif));
          setStarredNotifications(Boolean(nextStarredNotif));
          setSnoozedNotifications(Boolean(nextSnoozedNotif));
          saveStoredNotificationPreferences(reqEmail, {
            inboxNotifications: Boolean(nextInboxNotif),
            sentNotifications: Boolean(nextSentNotif),
            starredNotifications: Boolean(nextStarredNotif),
            snoozedNotifications: Boolean(nextSnoozedNotif),
            ...(hasServerDesktopNotif ? { desktopNotifications: Boolean(nextDesktopNotif) } : {}),
          });
          if (notifPreferencesContext?.updatePreference) {
            notifPreferencesContext.updatePreference("inboxNotifications", Boolean(nextInboxNotif), reqEmail);
            notifPreferencesContext.updatePreference("sentNotifications", Boolean(nextSentNotif), reqEmail);
            notifPreferencesContext.updatePreference("starredNotifications", Boolean(nextStarredNotif), reqEmail);
            notifPreferencesContext.updatePreference("snoozedNotifications", Boolean(nextSnoozedNotif), reqEmail);
            if (hasServerDesktopNotif) {
              notifPreferencesContext.updatePreference("desktopNotifications", Boolean(nextDesktopNotif), reqEmail);
            }
          }
          setSoundEnabled(d.soundEnabled ?? true);
          setVibrationEnabled(d.vibrationEnabled ?? true);
          setQuietHoursEnabled(d.quietHoursEnabled ?? false);
          setQuietHoursStart(d.quietHoursStart || "22:00");
          setQuietHoursEnd(d.quietHoursEnd || "07:00");
          const nextTheme = d.themeMode && themes[d.themeMode] ? d.themeMode : "Classic";
          setThemeMode(nextTheme);
          setSelectedTheme(nextTheme);
          const nextAccent = d.accentColor || "#135bec";
          setAccentColor(nextAccent);
          const nextFontSize = d.fontSize || 1.0;
          setFontSize(nextFontSize);
          const nextDensity = d.density || "Default";
          setDensity(nextDensity);
          setLocalEmailsPerPage(emailsPerPage);

          let nextWallpaper = normalizeWallpaperPreference(d.wallpaper);
          if (d.wallpaper === undefined) {
            try {
              const wpRes = await settingsAPI.getWallpaper();
              if (reqGen === settingsFetchGenRef.current && resolveAccountScopeEmail(user?.email) === reqEmail) {
                nextWallpaper = normalizeWallpaperPreference(wpRes?.data?.wallpaper);
              }
            } catch { }
          }
          setSelectedWallpaper(nextWallpaper);

          const accountKeyForSync = getAppearanceAccountKey({
            userProfile: user,
            activeEmail: reqEmail,
          });
          if (applyAppearanceState) {
            applyAppearanceState(
              {
                themeMode: nextTheme,
                accentColor: d.accentColor || null,
                fontSize: nextFontSize,
                density: nextDensity,
                readingPaneMode: d.readingPaneMode || globalReadingPaneMode || "no_split",
                wallpaper: nextWallpaper,
              },
              { accountKey: accountKeyForSync, persistCache: true }
            );
          }
          setTwoFactorEnabled(d.twoFactorEnabled ?? false);
          setBiometricsEnabled(d.biometricsEnabled ?? true);
          nextLang = normalizeLang(d.language || currentLanguage || "en");
          setLanguage(nextLang);
          if (hasServerDesktopNotif) {
            setDesktopNotifications(Boolean(nextDesktopNotif));
          }
          setDesktopPermissionState(getNotificationPermission());
          localStorage.setItem("bnx_setting_conversationView", "false");
          if (d.defaultFontFamily || localStorage.getItem("bnx_setting_fontFamily")) {
            nextFontFamily = d.defaultFontFamily || localStorage.getItem("bnx_setting_fontFamily");
            setDefaultFontFamily(nextFontFamily);
          }
          if (d.defaultFontSize || localStorage.getItem("bnx_setting_fontSizeText")) {
            nextFontSizeText = d.defaultFontSize || localStorage.getItem("bnx_setting_fontSizeText");
            setDefaultFontSize(nextFontSizeText);
          }
          if (d.defaultTextColor || localStorage.getItem("bnx_setting_textColor")) {
            nextTextColor = d.defaultTextColor || localStorage.getItem("bnx_setting_textColor");
            setDefaultTextColor(nextTextColor);
          }

          const serverDelay = extractUndoSendDelayFromResponse(res);
          const authoritativeDelay = serverDelay !== null ? serverDelay : 0;
          nextDelay = authoritativeDelay;
          setUndoSendDelay(authoritativeDelay);
          saveStoredUndoSendDelay(reqEmail, authoritativeDelay, { broadcast: false });
          if (d.bulkMailEnabled !== undefined && d.bulkMailEnabled !== null) {
            nextBulkMail = Boolean(d.bulkMailEnabled);
            setBulkMailEnabled(nextBulkMail);
            localStorage.setItem("bnx_bulk_mail_filter", nextBulkMail ? "true" : "false");
          }
          if (d.notificationEnabled !== undefined && d.notificationEnabled !== null) {
            nextNotifFilter = Boolean(d.notificationEnabled);
            setNotificationEnabled(nextNotifFilter);
            localStorage.setItem("bnx_notification_filter", nextNotifFilter ? "true" : "false");
          }
          const activeReadingPane = (d.readingPaneMode !== undefined && d.readingPaneMode !== null && d.readingPaneMode !== "")
            ? d.readingPaneMode
            : (globalReadingPaneMode || "no_split");
          setReadingPaneMode(activeReadingPane);

          if (activeReadingPane) {
            setReadingPaneModeState?.(activeReadingPane);
          }

          const resolvedLocationHistory =
            d.locationHistory ??
            d.logLoginIpLocationHistory ??
            d.loginLocationHistory ??
            d.logLoginIp;

          setSavedComposingState({
            spellingCheck: Boolean(nextSpelling),
            grammarCheck: Boolean(nextGrammar),
            autoCorrect: Boolean(nextAutoCorrect),
            writingSuggestions: Boolean(nextWritingSuggestions),
            language: nextLang,
            undoSendDelay: nextDelay,
            defaultFontFamily: nextFontFamily,
            defaultFontSize: nextFontSizeText,
            defaultTextColor: nextTextColor,
            bulkMailEnabled: Boolean(nextBulkMail),
            notificationEnabled: Boolean(nextNotifFilter),
          });

          setSecurityToggles(prev => ({
            ...prev,
            ...(d.loginAlerts !== undefined ? { loginAlerts: Boolean(d.loginAlerts) } : {}),
            ...(d.reAuthSensitive !== undefined ? { reAuthSensitive: Boolean(d.reAuthSensitive) } : {}),
            ...(d.idleTimeout !== undefined ? { idleTimeout: d.idleTimeout } : {}),
            ...(d.recoveryMethodsEnabled !== undefined ? { recoveryMethodsEnabled: Boolean(d.recoveryMethodsEnabled) } : {}),
            ...(resolvedLocationHistory !== undefined ? { locationHistory: Boolean(resolvedLocationHistory) } : {}),
          }));
        }
        settingsLoadedRef.current = true;
        setSecuritySettingsLoaded(true);
      } else {
        console.warn("User settings load notice:", userSettingsSettled.reason?.message);
        setSecuritySettingsLoaded(true);
        // Preserve existing settings state instead of wiping or resetting to defaults
      }
    } catch (err) {
      console.warn("Settings fetch notice:", err?.message);
      setSecuritySettingsLoaded(true);
    } finally {
      setLoading(false);
    }
  };

  const saveBackendSettings = async (updateData) => {
    if (savingRef.current) return false;
    try {
      savingRef.current = true;
      setLoading(true);
      const res = await userAPI.updateSettings(updateData);
      if (res.status === 200 || res.status === 204 || res.data?.success || res.data?.status === 'success') {
        toast.success("Settings saved to cloud", { id: "settings-save-toast", duration: 3000 });
        settingsLoadedRef.current = false;
        return true;
      }
    } catch (err) {
      console.error("Save backend settings error:", err);
      toast.error("Failed to sync settings with server", { id: "settings-save-toast", duration: 3000 });
    } finally {
      setLoading(false);
      savingRef.current = false;
    }
    return false;
  };

  const fetchSignatures = async () => {
    const emailKey = (user?.email || '').trim().toLowerCase();
    const cacheKey = emailKey ? `bnx_cached_signatures_${emailKey}` : "bnx_cached_signatures";
    try {
      setLoading(true);
      const res = await signatureAPI.getSignatures();
      if (res.data?.success) {
        const sigs = res.data.data;
        if (Array.isArray(sigs)) {
          setSignatures(sigs);
          sessionStorage.setItem(cacheKey, JSON.stringify(sigs));
          signaturesLoadedRef.current = true;
          if (sigs.length > 0 && !editingSignatureId) {
            setEditingSignatureId(sigs[0].id);
          }
        } else {
          setSignatures([]);
        }
      }
    } catch (err) {
      console.error("Failed to load signatures", err);
      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setSignatures(parsed);
          }
        }
      } catch {}
    } finally {
      setLoading(false);
    }
  };

  const fetchEmails = async () => {
    try {
      setLoading(true);
      const res = await emailAPI.listEmails();
      if (res.data?.success) {
        const data = res.data.data;
        setEmails(Array.isArray(data) ? data : (data.mailboxes || data.emails || []));
        emailsLoadedRef.current = true;
      }
    } catch {
      toast.error("Failed to load email accounts");
    } finally {
      setLoading(false);
    }
  };

  const fetchSessions = useCallback(async (force = false) => {
    if (sessionsInFlightRef.current && !force) {
      return sessionsInFlightRef.current;
    }

    const requestPromise = (async () => {
      try {
        setSessionsLoading(true);
        setSessionsError("");
        const res = await authAPI.sessions();
        if (res.data?.success !== false) {
          const data = res.data?.data ?? res.data;
          const rawList = Array.isArray(data) ? data : (data?.sessions || []);
          setSessions(normalizeActiveSessions(rawList));
        } else {
          const msg = res.data?.message || "Failed to load sessions";
          setSessionsError(msg);
          toast.error(msg);
        }
      } catch (err) {
        const msg = err.response?.data?.message || "Failed to load sessions";
        setSessionsError(msg);
        toast.error(msg);
      } finally {
        setSessionsLoading(false);
        sessionsInFlightRef.current = null;
      }
    })();

    sessionsInFlightRef.current = requestPromise;
    return requestPromise;
  }, []);

  const fetchExternalSessions = async () => {
    try {
      setLoading(true);
      const res = await authAPI.getExternalSessions();
      if (res.data?.success) {
        const activeList = res.data.data || [];
        let savedRevoked = {};
        try {
          savedRevoked = JSON.parse(localStorage.getItem('bnx_revoked_external_sessions') || '{}');
        } catch {}

        const combined = activeList.map(s => {
          if (savedRevoked[s.id]) {
            return { ...s, status: 'Revoked' };
          }
          return { ...s, status: s.status || 'Authorized' };
        });

        Object.values(savedRevoked).forEach(revokedApp => {
          if (!combined.some(s => Number(s.id) === Number(revokedApp.id))) {
            combined.push({ ...revokedApp, status: 'Revoked' });
          }
        });

        setExternalSessions(combined);
      }
    } catch {
      toast.error("Failed to load third-party app sessions");
    } finally {
      setLoading(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    if (!sessionId || revokingDeviceSessionId === sessionId) {
      return;
    }
    if (!window.confirm("Are you sure you want to sign out of this session remotely?")) {
      return;
    }
    try {
      setRevokingDeviceSessionId(sessionId);
      const res = await authAPI.revokeSession(sessionId);
      if (res.status >= 200 && res.status < 300 && res.data?.success !== false) {
        // Remove only the revoked session after API confirms success, keeping other browser sessions active
        setSessions(prev => prev.filter(s => getSessionUniqueId(s) !== sessionId));
        toast.success(res.data?.message || "Signed out of session successfully");
        await Promise.all([fetchSessions(true), fetchActivityLogs(true)]);
      } else {
        toast.error(res.data?.message || "Failed to sign out of session");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to sign out of session");
    } finally {
      setRevokingDeviceSessionId(null);
    }
  };

  const promptRevokeExternalSession = (session) => {
    setConfirmRevokeModal(session);
  };

  const handleConfirmRevokeExternalSession = async () => {
    if (!confirmRevokeModal || revokingSessionId) return;
    const sessionToRevoke = confirmRevokeModal;
    try {
      setRevokingSessionId(sessionToRevoke.id);
      const res = await authAPI.revokeExternalSession(sessionToRevoke.id);
      if (res.data?.success) {
        // Record revoked session in local storage and state
        const revokedRecord = {
          ...sessionToRevoke,
          status: 'Revoked',
          revokedAt: new Date().toISOString()
        };

        setRevokedExternalSessions(prev => {
          const updated = { ...prev, [sessionToRevoke.id]: revokedRecord };
          try {
            localStorage.setItem('bnx_revoked_external_sessions', JSON.stringify(updated));
          } catch {}
          return updated;
        });

        // Update application status to "Revoked" in the externalSessions list
        setExternalSessions(prev =>
          prev.map(s => (s.id === sessionToRevoke.id ? { ...s, status: 'Revoked' } : s))
        );

        toast.success(res.data?.message || `Access for ${sessionToRevoke.appName} revoked successfully`);

        // Notify other tabs and apps via BroadcastChannel and localStorage
        try {
          const bc = new BroadcastChannel('bnx_session_events');
          bc.postMessage({
            type: 'SESSION_REVOKED',
            sessionId: sessionToRevoke.id,
            clientId: sessionToRevoke.clientId,
            appName: sessionToRevoke.appName,
            timestamp: Date.now()
          });
          bc.close();
        } catch { }

        try {
          localStorage.setItem('bnx_revoked_session', JSON.stringify({
            sessionId: sessionToRevoke.id,
            clientId: sessionToRevoke.clientId,
            appName: sessionToRevoke.appName,
            timestamp: Date.now()
          }));
        } catch { }

        // Remove stored OAuth session credentials for this client app from localStorage
        try {
          const cId = sessionToRevoke.clientId || (sessionToRevoke.appName?.toLowerCase().includes("bit") ? "bit-tool" : null);
          const appCfg = KNOWN_CLIENT_APPS[cId] || Object.values(KNOWN_CLIENT_APPS).find(
            c => c.appName.toLowerCase() === sessionToRevoke.appName?.toLowerCase()
          );
          if (appCfg?.storageKey) {
            localStorage.removeItem(appCfg.storageKey);
          }
        } catch { }

        setConfirmRevokeModal(null);
        await fetchExternalSessions();
        fetchActivityLogs();
      } else {
        toast.error(res.data?.message || "Failed to revoke application access");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to revoke application access");
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleGrantAccess = async (session) => {
    const clientId = session.clientId || (session.appName?.toLowerCase().includes("bit") ? "bit-tool" : null);
    const appConfig = KNOWN_CLIENT_APPS[clientId] || Object.values(KNOWN_CLIENT_APPS).find(
      c => c.appName.toLowerCase() === session.appName?.toLowerCase()
    );

    if (!appConfig) {
      toast.error("Application configuration not found for authorization");
      return;
    }

    try {
      setAuthorizingClientId(appConfig.clientId);

      // 1. Generate authorization code using BNX backend
      const authRes = await authAPI.authorizeOAuth({
        clientId: appConfig.clientId,
        redirectUri: appConfig.redirectUri,
        state: "reauth_" + Date.now()
      });

      if (!authRes.data?.success || !authRes.data?.data?.code) {
        throw new Error(authRes.data?.message || "Failed to generate authorization code");
      }

      const code = authRes.data.data.code;

      // 2. Exchange code for access token
      const tokenRes = await authAPI.exchangeOAuthToken({
        grantType: "authorization_code",
        code: code,
        clientId: appConfig.clientId,
        clientSecret: appConfig.clientSecret
      });

      if (!tokenRes.data?.success || !tokenRes.data?.data?.access_token) {
        throw new Error(tokenRes.data?.message || "Failed to exchange authorization token");
      }

      const accessToken = tokenRes.data.data.access_token;

      // 3. Inspect session
      const inspectRes = await authAPI.checkOAuthSession(accessToken);
      const sessionData = inspectRes.data?.data || {};

      const newSession = {
        token: accessToken,
        sessionId: sessionData.sessionId || Date.now(),
        email: sessionData.email || "user@bnxmail.com",
        appName: appConfig.appName,
        clientId: appConfig.clientId,
        authorizedAt: new Date().toISOString()
      };

      // Store in localStorage for the client app so refresh restores it
      try {
        localStorage.setItem(appConfig.storageKey, JSON.stringify(newSession));
      } catch {}

      // Clear revoked state in Settings localStorage
      setRevokedExternalSessions(prev => {
        const updated = { ...prev };
        delete updated[session.id];
        Object.keys(updated).forEach(k => {
          if (updated[k]?.clientId === appConfig.clientId) {
            delete updated[k];
          }
        });
        try {
          localStorage.setItem('bnx_revoked_external_sessions', JSON.stringify(updated));
        } catch {}
        return updated;
      });

      try {
        localStorage.removeItem('bnx_revoked_session');
      } catch {}

      // Update status in externalSessions UI
      setExternalSessions(prev =>
        prev.map(s => (s.id === session.id || s.clientId === appConfig.clientId ? { ...s, status: 'Authorized', revoked: false } : s))
      );

      // Broadcast SESSION_AUTHORIZED event
      try {
        const bc = new BroadcastChannel('bnx_session_events');
        bc.postMessage({
          type: 'SESSION_AUTHORIZED',
          clientId: appConfig.clientId,
          appName: appConfig.appName,
          sessionId: newSession.sessionId,
          session: newSession,
          timestamp: Date.now()
        });
        bc.close();
      } catch {}

      toast.success(`Access to ${appConfig.appName} granted successfully!`);
      await fetchExternalSessions();
      fetchActivityLogs();
    } catch (err) {
      console.error("Grant access failed", err);
      toast.error(err.response?.data?.message || err.message || "Failed to grant application access");
    } finally {
      setAuthorizingClientId(null);
    }
  };

  const parseUserAgent = (ua, fallbackDeviceName = "", fallbackBrowser = "") => {
    return parseSessionUserAgent(ua, fallbackDeviceName, fallbackBrowser);
  };

  const fetchActivityLogs = useCallback(async (force = false) => {
    if (logsInFlightRef.current && !force) {
      return logsInFlightRef.current;
    }

    const requestPromise = (async () => {
      try {
        setLogsLoading(true);
        setLogsError("");
        const res = await userAPI.activityLogs();
        const rawData = res.data?.data ?? res.data;
        const logs = Array.isArray(rawData)
          ? rawData
          : (rawData?.logs || rawData?.activity || rawData?.activities || []);
        setActivityLogs(normalizeActivityLogs(logs));
      } catch (err) {
        const msg = err.response?.data?.message || "Failed to load activity logs";
        setLogsError(msg);
        toast.error(msg);
      } finally {
        setLogsLoading(false);
        logsInFlightRef.current = null;
      }
    })();

    logsInFlightRef.current = requestPromise;
    return requestPromise;
  }, []);

  const fetchRecoveryInfo = async () => {
    try {
      setLoading(true);
      const res = await userAPI.getRecovery();
      if (res.data?.success) {
        const data = res.data.data || {};
        setRecoveryInfo({
          recoveryEmail: data.recoveryEmail || "",
          phoneNumber: data.phoneNumber || ""
        });
        setSavedRecoveryInfo({
          recoveryEmail: data.recoveryEmail || "",
          phoneNumber: data.phoneNumber || "",
          isRecoveryEmailVerified: !!data.isRecoveryEmailVerified,
          isRecoveryPhoneVerified: !!data.isRecoveryPhoneVerified
        });
        setIsRecoveryEmailVerified(!!data.isRecoveryEmailVerified);
        setIsRecoveryPhoneVerified(!!data.isRecoveryPhoneVerified);
      }
    } catch {
      toast.error("Failed to load recovery information");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRecovery = async (e) => {
    e.preventDefault();
    const email = recoveryInfo.recoveryEmail?.trim();
    const phone = recoveryInfo.phoneNumber?.trim();

    if (!email) {
      toast.error("Recovery Email Address is required");
      return;
    }
    if (!phone) {
      toast.error("Backup Phone Number is required");
      return;
    }

    try {
      setLoading(true);
      const res = await userAPI.updateRecovery({
        recoveryEmail: email,
        phoneNumber: phone
      });
      if (res.data?.success) {
        toast.success("Recovery info updated successfully");
        setRecoveryInfo({ recoveryEmail: email, phoneNumber: phone });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update recovery info");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateEmail = async (e) => {
    e.preventDefault();
    if (!newEmail.emailName || newEmail.password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    try {
      setLoading(true);
      const res = await emailAPI.createEmail(newEmail);
      if (res.data?.success) {
        toast.success("Email account created");
        setShowCreateEmail(false);
        setNewEmail({ emailName: "", password: "" });
        fetchEmails();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create email");
    } finally {
      setLoading(false);
    }
  };

  const newPasswordStrength = evaluatePasswordStrength(passwords.newPassword);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (isUpdatingPassword) return;

    const validation = validateChangePassword(passwords);
    if (!validation.isValid) {
      setPasswordErrors(validation.errors);
      const firstError = validation.errors.oldPassword || validation.errors.newPassword;
      if (firstError) {
        toast.error(firstError, { id: "change-password-toast" });
      }
      return;
    }

    setPasswordErrors({});
    try {
      setIsUpdatingPassword(true);
      const res = await authAPI.changePassword(passwords);
      if (res.data?.success) {
        toast.success(res.data?.message || "Password changed successfully", { id: "change-password-toast" });
        setPasswords({ oldPassword: "", newPassword: "" });
        setPasswordErrors({});
        setShowCurrentPassword(false);
        setShowNewPassword(false);
      } else {
        const msg = res.data?.message || "Failed to change password";
        setPasswordErrors({ form: msg });
        toast.error(msg, { id: "change-password-toast" });
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Failed to change password. Please verify your current password and try again.";
      setPasswordErrors({ form: errMsg });
      toast.error(errMsg, { id: "change-password-toast" });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const addSignature = async () => {
    try {
      setLoading(true);
      const res = await signatureAPI.createSignature({ name: "New Signature", content: "", isDefault: false });
      if (res.data?.success) {
        const newSig = res.data.data;
        setSignatures(prev => [...prev, newSig]);
        setEditingSignatureId(newSig.id);
      }
    } catch {
      toast.error("Failed to create signature");
    } finally {
      setLoading(false);
    }
  };

  const updateSignature = (id, field, value) => {
    setSignatures(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const deleteSignature = async (id) => {
    if (!window.confirm("Are you sure you want to delete this signature?")) return;
    try {
      setLoading(true);
      await signatureAPI.deleteSignature(id);
      setSignatures(prev => prev.filter(s => s.id !== id));
      fetchSignatures(); // Refresh defaults if needed
    } catch {
      toast.error("Failed to delete signature");
    } finally {
      setLoading(false);
    }
  };

  const setDefaultSignature = async (id) => {
    try {
      setLoading(true);
      const target = signatures.find((s) => s.id === id);
      if (target) {
        await signatureAPI.updateSignature(id, {
          name: target.name,
          content: target.content,
        });
      }
      await signatureAPI.setDefaultSignature(id);
      setSignatures(prev => prev.map(s => ({ ...s, isDefault: s.id === id })));
    } catch {
      toast.error("Failed to set default signature");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSpellingCheck = (newValue) => {
    setSpellingCheck(Boolean(newValue));
  };

  const handleToggleGrammarCheck = (newValue) => {
    setGrammarCheck(Boolean(newValue));
  };

  const handleToggleAutoCorrect = (newValue) => {
    setAutoCorrect(Boolean(newValue));
  };

  const handleToggleWritingSuggestions = (newValue) => {
    setWritingSuggestions(Boolean(newValue));
  };

  const handleToggleLocationHistory = async (newValue) => {
    if (updatingLocationHistory || !securitySettingsLoaded) return;

    const prev = securityToggles.locationHistory;
    setSecurityToggles(prevState => ({ ...prevState, locationHistory: newValue }));
    setUpdatingLocationHistory(true);

    try {
      const res = await userAPI.updateSettings({ locationHistory: newValue });
      if (res.status === 200 || res.status === 204 || res.data?.success || res.data?.status === "success") {
        const updatedData = res.data?.data || res.data || {};
        const serverVal =
          updatedData.locationHistory ??
          updatedData.logLoginIpLocationHistory ??
          updatedData.loginLocationHistory ??
          updatedData.logLoginIp;
        if (serverVal !== undefined) {
          setSecurityToggles(prevState => ({ ...prevState, locationHistory: Boolean(serverVal) }));
        }
        toast.success(
          newValue
            ? t("settings.location_history_enabled", "Login IP & location history enabled")
            : t("settings.location_history_disabled", "Login IP & location history disabled"),
          { id: "location-history-toast" }
        );
      } else {
        throw new Error(res.data?.message || "Failed to save preference");
      }
    } catch (err) {
      console.error("Failed to update location history setting:", err);
      setSecurityToggles(prevState => ({ ...prevState, locationHistory: prev }));
      toast.error(
        err.response?.data?.message || t("settings.update_location_history_failed", "Failed to update login IP & location history setting"),
        { id: "location-history-toast" }
      );
    } finally {
      setUpdatingLocationHistory(false);
    }
  };

  const handleToggleDesktopNotifications = async (newValue) => {
    if (updatingDesktopNotif) return;

    if (newValue) {
      if (!isNotificationSupported()) {
        toast.error(t("settings.desktop_notifications_unsupported", "Desktop notifications are not supported in this browser."), { id: "desktop-notif-toast" });
        setDesktopNotifications(false);
        return;
      }

      let permission = getNotificationPermission();
      setDesktopPermissionState(permission);

      if (permission === "default") {
        permission = await requestDesktopNotificationPermission();
        setDesktopPermissionState(permission);
      }

      if (permission === "denied") {
        toast.error(
          t(
            "settings.desktop_notifications_denied",
            "Browser notifications are blocked. Click the site info icon in your browser address bar, set Notifications to Allow, and try again."
          ),
          { id: "desktop-notif-toast", duration: 5000 }
        );
        return;
      }

      if (permission !== "granted") {
        toast(
          t("settings.desktop_notifications_prompt_dismissed", "Please allow notification permission to receive desktop alerts."),
          { id: "desktop-notif-toast" }
        );
        return;
      }
    }

    const prev = desktopNotifications;
    const accountEmail = resolveAccountScopeEmail(user?.email);
    setDesktopNotifications(newValue);
    setUpdatingDesktopNotif(true);
    try {
      const res = await userAPI.updateSettings({ desktopNotifications: newValue });
      if (res.status === 200 || res.status === 204 || res.data?.success || res.data?.status === "success") {
        const extracted = extractNotificationPreferencesFromResponse(res);
        const confirmedDesktopNotif =
          extracted?.desktopNotifications !== undefined
            ? Boolean(extracted.desktopNotifications)
            : Boolean(newValue);
        setDesktopNotifications(confirmedDesktopNotif);
        window.dispatchEvent(new CustomEvent("bnx_notification_settings_changed", {
          detail: { key: "desktopNotifications", value: confirmedDesktopNotif, email: accountEmail }
        }));
        if (notifPreferencesContext?.updatePreference) {
          notifPreferencesContext.updatePreference("desktopNotifications", confirmedDesktopNotif, accountEmail);
        }
        toast.success(
          confirmedDesktopNotif
            ? t("settings.desktop_notifications_enabled", "Desktop notifications enabled")
            : t("settings.desktop_notifications_disabled", "Desktop notifications disabled"),
          { id: "desktop-notif-toast" }
        );
      }
    } catch (err) {
      console.error("Failed to update desktop notification setting:", err);
      setDesktopNotifications(prev);
      toast.error(t("settings.update_desktop_notifications_failed", "Failed to update desktop notifications setting"), { id: "desktop-notif-toast" });
    } finally {
      setUpdatingDesktopNotif(false);
    }
  };

  const handleSaveComposingSettings = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setLoading(true);
    settingsFetchGenRef.current += 1;

    const targetLang = normalizeLang(language);
    const prevLang = currentLanguage;
    const targetUndoDelay = normalizeUndoSendDelay(undoSendDelay, 0);
    const accountEmail = resolveAccountScopeEmail(user?.email);

    try {
      // 1. Run legacy /api/settings/* endpoints BEFORE PATCH /api/users/settings.
      // SettingsController builds UserSettings with Lombok @Builder.Default (undoSendDelay = 0),
      // so calling /api/settings/language, /composing, or /text-style AFTER /api/users/settings
      // resets undoSendDelay back to 0 in the database.
      await settingsAPI.updateLanguage(targetLang);

      try {
        await settingsAPI.updateComposing({
          spellingCheckEnabled: spellingCheck,
          grammarCheckEnabled: grammarCheck,
          autoCorrectEnabled: autoCorrect,
          smartComposeEnabled: writingSuggestions
        });
      } catch (err) {
        console.warn("Failed to save composing preferences to endpoint:", err);
      }

      try {
        await settingsAPI.updateTextStyle({
          fontFamily: defaultFontFamily,
          fontSize: defaultFontSize,
          textColor: defaultTextColor
        });
      } catch (tsErr) {
        console.warn("Failed to sync default text style to backend:", tsErr);
      }

      // 2. Persist authoritative Undo Send Delay & composing fields via PATCH /api/users/settings LAST
      // Include active notification & appearance fields so earlier PUT /api/settings/* calls do not revert them to @Builder.Default
      const effectiveInboxNotif = settingsLoadedRef.current ? inboxNotifications : (notifPreferencesContext?.inboxNotifications ?? inboxNotifications);
      const effectiveSentNotif = settingsLoadedRef.current ? sentNotifications : (notifPreferencesContext?.sentNotifications ?? sentNotifications);
      const effectiveStarredNotif = settingsLoadedRef.current ? starredNotifications : (notifPreferencesContext?.starredNotifications ?? starredNotifications);
      const effectiveSnoozedNotif = settingsLoadedRef.current ? snoozedNotifications : (notifPreferencesContext?.snoozedNotifications ?? snoozedNotifications);
      const effectiveDesktopNotif = settingsLoadedRef.current ? desktopNotifications : (notifPreferencesContext?.desktopNotifications ?? desktopNotifications);

      const preservedWallpaper = normalizeWallpaperPreference(wallpaperPreference ?? selectedWallpaper);
      const preservedThemeMode = currentThemeName || (themeMode && themeMode !== "System Default" ? themeMode : "Classic");
      const preservedAccentColor = customAccentColor ?? accentColor ?? null;
      const preservedFontSize = Number(customFontSize || fontSize || 1.0);
      const preservedDensity = density || "Default";
      const preservedReadingPane = globalReadingPaneMode || readingPaneMode || "no_split";

      const userSettingsRes = await userAPI.updateSettings({
        undoSendDelay: targetUndoDelay,
        language: targetLang,
        spellingCheckEnabled: spellingCheck,
        grammarCheckEnabled: grammarCheck,
        autoCorrectEnabled: autoCorrect,
        smartComposeEnabled: writingSuggestions,
        fontFamily: defaultFontFamily,
        textStyleFontSize: defaultFontSize,
        textColor: defaultTextColor,
        inboxNotifications: Boolean(effectiveInboxNotif),
        sentNotifications: Boolean(effectiveSentNotif),
        starredNotifications: Boolean(effectiveStarredNotif),
        snoozedNotifications: Boolean(effectiveSnoozedNotif),
        desktopNotifications: Boolean(effectiveDesktopNotif),
        themeMode: preservedThemeMode,
        accentColor: preservedAccentColor,
        fontSize: preservedFontSize,
        density: preservedDensity,
        readingPaneMode: preservedReadingPane,
        wallpaper: preservedWallpaper || "default",
      });

      const userSaveSucceeded = Boolean(
        userSettingsRes &&
        (userSettingsRes.status === 200 ||
          userSettingsRes.status === 204 ||
          userSettingsRes.data?.success ||
          userSettingsRes.data?.status === 'success')
      );

      if (!userSaveSucceeded) {
        throw new Error(userSettingsRes?.data?.message || "Failed to save settings to server");
      }

      const confirmedDelay = extractUndoSendDelayFromResponse(userSettingsRes);
      if (confirmedDelay === null) {
        throw new Error("Server response did not include saved Undo Send Delay");
      }
      if (confirmedDelay !== targetUndoDelay) {
        throw new Error(`Server returned Undo Send Delay ${confirmedDelay}s instead of ${targetUndoDelay}s`);
      }

      // Re-verify persisted delay from GET /api/users/settings so client never masks a server overwrite
      const verifyRes = await userAPI.getSettings();
      const verifiedDelay = extractUndoSendDelayFromResponse(verifyRes);
      if (verifiedDelay !== null && verifiedDelay !== targetUndoDelay) {
        throw new Error(`Settings reload returned Undo Send Delay ${verifiedDelay}s instead of ${targetUndoDelay}s`);
      }
      const finalDelay = verifiedDelay !== null ? verifiedDelay : confirmedDelay;

      settingsLoadedRef.current = true;
      setUndoSendDelay(finalDelay);
      saveStoredUndoSendDelay(accountEmail, finalDelay, { broadcast: true });

      const verifiedNotifs = extractNotificationPreferencesFromResponse(verifyRes);
      const confirmedDesktopNotif =
        verifiedNotifs?.desktopNotifications !== undefined
          ? Boolean(verifiedNotifs.desktopNotifications)
          : Boolean(effectiveDesktopNotif);
      setDesktopNotifications(confirmedDesktopNotif);
      window.dispatchEvent(new CustomEvent("bnx_notification_settings_changed", {
        detail: { key: "desktopNotifications", value: confirmedDesktopNotif, email: accountEmail }
      }));
      if (notifPreferencesContext?.updatePreference) {
        notifPreferencesContext.updatePreference("desktopNotifications", confirmedDesktopNotif, accountEmail);
      }

      setSavedComposingState({
        spellingCheck: Boolean(spellingCheck),
        grammarCheck: Boolean(grammarCheck),
        autoCorrect: Boolean(autoCorrect),
        writingSuggestions: Boolean(writingSuggestions),
        language: targetLang,
        undoSendDelay: finalDelay,
        defaultFontFamily,
        defaultFontSize,
        defaultTextColor,
        bulkMailEnabled: Boolean(bulkMailEnabled),
        notificationEnabled: Boolean(notificationEnabled),
      });

      window.dispatchEvent(new CustomEvent("bnx_writing_settings_changed", {
        detail: {
          spellingCheck: Boolean(spellingCheck),
          grammarCheck: Boolean(grammarCheck),
          autoCorrect: Boolean(autoCorrect),
          writingSuggestions: Boolean(writingSuggestions),
        }
      }));

      // 3. Apply language & cache secondary client settings ONLY after server save is verified
      applyLanguage(targetLang);

      localStorage.setItem("bnx_setting_conversationView", "false");
      localStorage.setItem("bnx_setting_fontFamily", defaultFontFamily);
      localStorage.setItem("bnx_setting_fontSizeText", defaultFontSize);
      localStorage.setItem("bnx_setting_textColor", defaultTextColor);
      window.dispatchEvent(new CustomEvent('bnx_text_style_changed', {
        detail: {
          fontFamily: defaultFontFamily,
          fontSize: defaultFontSize,
          textColor: defaultTextColor
        }
      }));
      localStorage.setItem("bnx_bulk_mail_filter", bulkMailEnabled ? "true" : "false");
      localStorage.setItem("bnx_notification_filter", notificationEnabled ? "true" : "false");

      // Save all signatures to ensure any name or content changes are persisted
      for (const sig of signatures) {
        try {
          await signatureAPI.updateSignature(sig.id, { name: sig.name, content: sig.content });
        } catch (sigErr) {
          console.warn("Failed to update signature:", sigErr);
        }
      }

      toast.success(t("settings.save_composing_prefs_success", "Settings and language saved successfully!"), { id: "settings-save-toast", duration: 3000 });
    } catch (err) {
      console.error("Save composing settings error:", err);
      setLanguage(prevLang);
      toast.error(err.response?.data?.message || err.message || t("settings.save_failed", "Failed to save settings. Please try again."), { id: "settings-save-toast", duration: 3000 });
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleToggleNotificationPreference = async (key, newValue) => {
    if (updatingNotificationKey) return;
    const prevValues = {
      inboxNotifications,
      sentNotifications,
      starredNotifications,
      snoozedNotifications,
    };
    const prevValue = prevValues[key];
    const accountEmail = resolveAccountScopeEmail(user?.email);
    settingsFetchGenRef.current += 1;

    if (key === 'inboxNotifications') setInboxNotifications(newValue);
    if (key === 'sentNotifications') setSentNotifications(newValue);
    if (key === 'starredNotifications') setStarredNotifications(newValue);
    if (key === 'snoozedNotifications') setSnoozedNotifications(newValue);
    setUpdatingNotificationKey(key);
    try {
      const res = await userAPI.updateSettings({ [key]: newValue });
      const ok = Boolean(
        res && (res.status === 200 || res.status === 204 || res.data?.success || res.data?.status === 'success')
      );
      if (!ok) {
        throw new Error(res?.data?.message || 'Failed to update notification preference');
      }

      const serverPrefs = extractNotificationPreferencesFromResponse(res);
      if (serverPrefs && serverPrefs[key] !== undefined && serverPrefs[key] !== Boolean(newValue)) {
        throw new Error(`Server did not retain ${key} preference`);
      }

      const persistedValue = serverPrefs && serverPrefs[key] !== undefined ? serverPrefs[key] : Boolean(newValue);
      saveStoredNotificationPreferences(accountEmail, { [key]: persistedValue });
      if (notifPreferencesContext?.updatePreference) {
        notifPreferencesContext.updatePreference(key, persistedValue, accountEmail);
      }
      window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_EVENT, {
        detail: { email: accountEmail, key, value: persistedValue }
      }));

      const labelMap = {
        inboxNotifications: 'Inbox mail alerts',
        sentNotifications: 'Sent confirmation alerts',
        starredNotifications: 'Starred email alerts',
        snoozedNotifications: 'Snoozed email alerts'
      };
      toast.success(`${labelMap[key] || 'Notification preference'} ${persistedValue ? 'enabled' : 'disabled'}`);
    } catch (err) {
      if (key === 'inboxNotifications') setInboxNotifications(prevValue);
      if (key === 'sentNotifications') setSentNotifications(prevValue);
      if (key === 'starredNotifications') setStarredNotifications(prevValue);
      if (key === 'snoozedNotifications') setSnoozedNotifications(prevValue);
      toast.error(err.response?.data?.message || err.message || 'Failed to update setting');
    } finally {
      setUpdatingNotificationKey(null);
    }
  };

  const handleSaveNotificationSettings = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setLoading(true);
    settingsFetchGenRef.current += 1;

    const accountEmail = resolveAccountScopeEmail(user?.email);
    const payload = {
      inboxNotifications: Boolean(inboxNotifications),
      sentNotifications: Boolean(sentNotifications),
      starredNotifications: Boolean(starredNotifications),
      snoozedNotifications: Boolean(snoozedNotifications),
      soundEnabled: Boolean(soundEnabled),
      vibrationEnabled: Boolean(vibrationEnabled),
      quietHoursEnabled: Boolean(quietHoursEnabled),
      quietHoursStart,
      quietHoursEnd
    };

    try {
      const res = await userAPI.updateSettings(payload);
      const ok = Boolean(
        res && (res.status === 200 || res.status === 204 || res.data?.success || res.data?.status === 'success')
      );
      if (!ok) {
        throw new Error(res?.data?.message || 'Failed to save notification settings');
      }

      const serverPrefs = extractNotificationPreferencesFromResponse(res);
      if (serverPrefs && serverPrefs.inboxNotifications !== undefined && serverPrefs.inboxNotifications !== payload.inboxNotifications) {
        throw new Error('Server did not persist Inbox Alert preference');
      }

      const persistedPrefs = {
        inboxNotifications: serverPrefs?.inboxNotifications ?? payload.inboxNotifications,
        sentNotifications: serverPrefs?.sentNotifications ?? payload.sentNotifications,
        starredNotifications: serverPrefs?.starredNotifications ?? payload.starredNotifications,
        snoozedNotifications: serverPrefs?.snoozedNotifications ?? payload.snoozedNotifications,
        desktopNotifications: serverPrefs?.desktopNotifications ?? Boolean(desktopNotifications),
      };

      setInboxNotifications(persistedPrefs.inboxNotifications);
      setSentNotifications(persistedPrefs.sentNotifications);
      setStarredNotifications(persistedPrefs.starredNotifications);
      setSnoozedNotifications(persistedPrefs.snoozedNotifications);
      saveStoredNotificationPreferences(accountEmail, persistedPrefs);
      if (notifPreferencesContext?.updatePreference) {
        notifPreferencesContext.updatePreference('inboxNotifications', persistedPrefs.inboxNotifications, accountEmail);
        notifPreferencesContext.updatePreference('sentNotifications', persistedPrefs.sentNotifications, accountEmail);
        notifPreferencesContext.updatePreference('starredNotifications', persistedPrefs.starredNotifications, accountEmail);
        notifPreferencesContext.updatePreference('snoozedNotifications', persistedPrefs.snoozedNotifications, accountEmail);
      }
      window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_EVENT, {
        detail: { email: accountEmail, preferences: persistedPrefs }
      }));
      settingsLoadedRef.current = true;
      toast.success("Settings saved to cloud", { id: "settings-save-toast", duration: 3000 });
    } catch (err) {
      console.error("Save notification settings error:", err);
      toast.error(err.response?.data?.message || err.message || "Failed to sync settings with server", { id: "settings-save-toast", duration: 3000 });
    } finally {
      setLoading(false);
      savingRef.current = false;
    }
  };

  const handleSaveAppearanceSettings = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;

    const canonicalWallpaper = normalizeWallpaperPreference(selectedWallpaper);
    const nextThemeMode = selectedTheme && themes[selectedTheme] ? selectedTheme : (themeMode && themes[themeMode] ? themeMode : "Classic");

    const savedOk = await saveBackendSettings({
      themeMode: nextThemeMode,
      accentColor,
      fontSize,
      density,
      readingPaneMode,
      wallpaper: canonicalWallpaper || "default"
    });

    if (!savedOk) {
      return;
    }

    setEmailsPerPageState(localEmailsPerPage);

    const accountKeyForSync = getAppearanceAccountKey({
      userProfile: user,
      activeEmail: activeAccountEmail,
    });
    if (applyAppearanceState) {
      applyAppearanceState(
        {
          themeMode: nextThemeMode,
          accentColor,
          fontSize,
          density,
          readingPaneMode,
          wallpaper: canonicalWallpaper,
        },
        { accountKey: accountKeyForSync, persistCache: true }
      );
    } else {
      changeTheme(nextThemeMode);
      updateCustomAccentColor(accentColor);
      updateCustomFontSize(fontSize);
      if (setReadingPaneModeState) {
        setReadingPaneModeState(readingPaneMode);
      }
      if (canonicalWallpaper === null) {
        clearBackgroundImage();
      } else {
        setBackgroundImage(canonicalWallpaper);
      }
    }
    revokeUploadedWallpaperPreview();
  };

  const handleResetToDefault = async () => {
    if (savingRef.current) return;

    try {
      await settingsAPI.resetWallpaper();
    } catch (err) {
      console.error("Reset wallpaper error:", err);
      toast.error(err?.response?.data?.error || "Failed to reset wallpaper on server", { id: "wallpaper-toast", duration: 3000 });
      return;
    }

    const savedOk = await saveBackendSettings({
      themeMode: "Classic",
      accentColor: "#135bec",
      fontSize: 1.0,
      density: "Default",
      readingPaneMode: "no_split",
      wallpaper: "default"
    });

    if (!savedOk) {
      return;
    }

    revokeUploadedWallpaperPreview();
    setSelectedWallpaper(null);
    setCustomBgUrl("");
    if (bgFileRef.current) bgFileRef.current.value = "";
    setSelectedTheme("Classic");
    setThemeMode("Classic");
    setAccentColor("#135bec");
    setFontSize(1.0);
    setDensity("Default");
    setLocalEmailsPerPage(20);
    setEmailsPerPageState(20);
    setReadingPaneMode("no_split");

    const accountKeyForSync = getAppearanceAccountKey({
      userProfile: user,
      activeEmail: activeAccountEmail,
    });
    if (applyAppearanceState) {
      applyAppearanceState(
        {
          ...DEFAULT_APPEARANCE_PREFS,
          accentColor: "#135bec",
          wallpaper: null,
        },
        { accountKey: accountKeyForSync, persistCache: true }
      );
    } else {
      clearBackgroundImage();
      changeTheme("Classic");
      updateCustomAccentColor("#135bec");
      updateCustomFontSize(1.0);
      if (setReadingPaneModeState) {
        setReadingPaneModeState("no_split");
      }
    }
    toast.success("Appearance and background reset to default", { id: "wallpaper-toast", duration: 3000 });
  };

  const handleStart2faSetup = async () => {
    setSetupLoading(true);
    setSetupError('');
    setSetupOtp('');
    setSetupStep('scan');
    setShow2faSetupModal(true);
    setCopiedSecret(false);
    setCopiedCodes(false);

    try {
      const res = await authAPI.setup2fa();
      if (res.data?.success && res.data?.data) {
        setTwoFaSetupData(res.data.data);
      } else {
        setSetupError(res.data?.message || "Failed to initialize 2FA setup");
      }
    } catch (err) {
      setSetupError(err.response?.data?.message || "Failed to connect to 2FA setup service");
    } finally {
      setSetupLoading(false);
    }
  };

  const handleVerifySetupOtp = async (e) => {
    if (e) e.preventDefault();
    if (!setupOtp || setupOtp.trim().length !== 6) {
      setSetupError("Please enter the 6-digit verification code");
      return;
    }

    setSetupLoading(true);
    setSetupError('');

    try {
      const res = await authAPI.verify2fa({
        code: setupOtp.trim(),
        secret: twoFaSetupData.secret
      });
      if (res.data?.success) {
        setTwoFactorEnabled(true);
        const codes = res.data.data?.recoveryCodes || [];
        setRecoveryCodes(codes);
        setSetupStep('recovery');
        toast.success("Two-Factor Authentication verified & enabled!", { id: "2fa-toast" });
      } else {
        setSetupError(res.data?.message || "Invalid verification code");
      }
    } catch (err) {
      setSetupError(err.response?.data?.message || "Invalid code. Please try again.");
    } finally {
      setSetupLoading(false);
    }
  };

  const handleCopyRecoveryCodes = () => {
    if (!recoveryCodes.length) return;
    const text = `BNXmail 2FA Single-Use Recovery Codes:\n\n${recoveryCodes.join("\n")}\n\nKeep these in a safe place. Each code can be used only once.`;
    navigator.clipboard.writeText(text);
    setCopiedCodes(true);
    toast.success("Recovery codes copied to clipboard", { id: "2fa-toast" });
    setTimeout(() => setCopiedCodes(false), 2500);
  };

  const handleDownloadRecoveryCodes = () => {
    if (!recoveryCodes.length) return;
    const text = `BNXmail 2FA Single-Use Recovery Codes\nGenerated: ${new Date().toISOString()}\n\n` +
      recoveryCodes.map((code, idx) => `${idx + 1}. ${code}`).join("\n") +
      `\n\nImportant: Keep these codes secret and safe. Each code can only be used once if you lose access to your authenticator app.`;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "bnxmail-recovery-codes.txt";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Recovery codes downloaded", { id: "2fa-toast" });
  };

  const handleConfirmDisable2fa = async (e) => {
    if (e) e.preventDefault();
    if (!disablePassword || !disablePassword.trim()) {
      setDisableError("Account password is required to disable 2FA");
      return;
    }

    setDisableLoading(true);
    setDisableError('');

    try {
      const res = await authAPI.disable2fa({ password: disablePassword.trim() });
      if (res.data?.success) {
        setTwoFactorEnabled(false);
        setShowDisable2faModal(false);
        setDisablePassword('');
        toast.success("Two-Factor Authentication disabled successfully", { id: "2fa-toast" });
      } else {
        setDisableError(res.data?.message || "Failed to disable 2FA");
      }
    } catch (err) {
      setDisableError(err.response?.data?.message || "Invalid password. Could not disable 2FA.");
    } finally {
      setDisableLoading(false);
    }
  };

  const handleSaveSecuritySettings = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!jobTitle || !jobTitle.trim()) {
      toast.error("Job Title is required", { id: "settings-save-toast", duration: 3000 });
      return;
    }
    if (!location || !location.trim()) {
      toast.error("Location is required", { id: "settings-save-toast", duration: 3000 });
      return;
    }
    if (!phoneNumber || !phoneNumber.trim()) {
      toast.error("Phone Contact is required", { id: "settings-save-toast", duration: 3000 });
      return;
    }
    await saveBackendSettings({
      twoFactorEnabled,
      biometricsEnabled,
      phoneNumber: phoneNumber.trim(),
      location: location.trim(),
      jobTitle: jobTitle.trim()
    });
  };

  const getSidebarItemLabel = (name) => {
    if (!name) return "";
    const lower = name.toLowerCase().trim();
    const map = {
      "inbox": t("sidebar.inbox", "Inbox"),
      "all inbox": t("sidebar.all_inbox", "All Inbox"),
      "analytics": t("sidebar.analytics", "Analytics"),
      "starred": t("sidebar.starred", "Starred"),
      "sent": t("sidebar.sent", "Sent"),
      "draft": t("sidebar.draft", "Draft"),
      "drafts": t("sidebar.drafts", "Drafts"),
      "snoozed": t("sidebar.snoozed", "Snoozed"),
      "scheduled": t("sidebar.scheduled", "Scheduled"),
      "archive": t("sidebar.archive", "Archive"),
      "spam": t("sidebar.spam", "Spam"),
      "trash": t("sidebar.trash", "Trash"),
      "unread": t("sidebar.unread", "Unread"),
      "all mail": t("sidebar.all_mail", "All Mail"),
      "templates": t("sidebar.templates", "Templates"),
      "colab": t("sidebar.colab", "Colab"),
      "chat": t("sidebar.chat", "Chat"),
      "mail backup": t("sidebar.mail_backup", "Mail Backup"),
      "groups": t("sidebar.groups", "Groups"),
      "chat room": t("sidebar.chat_room", "Chat Room"),
      "casbox": t("sidebar.casbox", "Casbox"),
      "my vault": t("sidebar.my_vault", "My Vault"),
      "vault": t("sidebar.vault", "Vault"),
      "storage management": t("sidebar.storage_management", "Storage Management"),
      "subscriptions": t("sidebar.subscriptions", "Subscriptions"),
      "notification": t("sidebar.notification", "Notifications"),
      "notifyhub": t("sidebar.notify_hub", "NotifyHub"),
      "settings": t("sidebar.settings", "Settings"),
      "help & support": t("sidebar.support", "Help & Support"),
      "support": t("sidebar.support", "Support")
    };
    return map[lower] || name;
  };

  const tabs = [
    { id: "accounts", label: t("settings.accounts_mailboxes", "Accounts & Mailboxes"), icon: <MdEmail size={20} /> },
    { id: "composing", label: t("settings.general_composing", "General & Composing"), icon: <MdSettings size={20} /> },
    { id: "notifications", label: t("settings.notifications", "Notifications & Quiet"), icon: <MdNotifications size={20} /> },
    { id: "appearance", label: t("settings.appearance", "Appearance & Layout"), icon: <MdColorLens size={20} /> },
    { id: "security", label: t("settings.security_recovery", "Security & Recovery"), icon: <MdSecurity size={20} /> },
    { id: "labels", label: t("settings.labels_sidebar", "Labels & Sidebar"), icon: <MdFormatPaint size={20} /> },
    { id: "sessions", label: t("settings.active_sessions", "Active Sessions & Logs"), icon: <MdDevices size={20} /> },
    { id: "invite", label: t("settings.invite_friends", "Invite Friends"), icon: <MdPersonAdd size={20} /> },
    { id: "shortcuts", label: t("settings.keyboard_shortcuts", "Keyboard Shortcuts"), icon: <MdKeyboard size={20} /> },
  ];

  const activeTabItem = tabs.find(tab => tab.id === activeTab) || tabs[0];

  return (
    <div className="settings-page flex flex-1 h-full min-h-0 w-full min-w-0 overflow-hidden" style={{ background: theme.cardBg }}>
      {/* Side Tabs Bar */}
      <aside
        aria-label={t("settings.title", "Settings")}
        className="settings-sidebar w-64 lg:w-72 border-r p-4 md:p-5 flex flex-col gap-1.5 shrink-0 overflow-y-auto overflow-x-hidden hidden-scrollbar"
        style={{ background: theme.cardBg, borderColor: theme.border }}
      >
        <button
          type="button"
          onClick={() => {
            if (window.history.length > 1) {
              navigate(-1);
            } else {
              navigate("/inbox");
            }
          }}
          title={t("common.back", "Back")}
          aria-label={t("common.back", "Back")}
          className="settings-back-btn text-sm font-semibold mb-3 hover:underline text-left cursor-pointer flex items-center gap-1.5 transition-colors hover:text-primary"
          style={{ color: theme.accent }}
        >
          <ArrowLeft size={16} className="shrink-0" />
          <span className="settings-sidebar-label">{t("common.back", "Back")}</span>
        </button>
        <h2 className="settings-sidebar-heading text-2xl font-bold mb-4 px-2" style={{ color: theme.text }}>{t("settings.title", "Settings")}</h2>

        {tabs.map(tab => (
          <SideTab
            key={tab.id}
            icon={tab.icon}
            label={tab.label}
            active={activeTab === tab.id}
            onClick={() => {
              if (tab.id === "sessions" && activeTab === "sessions") {
                fetchSessions();
                fetchExternalSessions();
                fetchActivityLogs();
              } else {
                setActiveTab(tab.id);
              }
              scrollToTop();
            }}
            theme={theme}
          />
        ))}
      </aside>

      {/* Settings Options Pane */}
      <main ref={mainContentRef} className="settings-main flex-1 min-w-0 p-4 md:p-6 lg:p-8 overflow-y-auto overflow-x-hidden hidden-scrollbar flex justify-start" style={{ background: theme.cardBg }}>
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="settings-content-inner w-full min-w-0"
        >
          {/* Mobile-only Active Setting Header (displays selected setting name when left sidebar shows icons only) */}
          <div className="settings-mobile-header" style={{ borderColor: theme.border }}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {t("settings.title", "Settings")}
            </span>
            <h1 className="text-lg font-bold leading-tight truncate" style={{ color: theme.text }}>
              {activeTabItem?.label}
            </h1>
          </div>

          {/* accounts Tab */}
          {activeTab === "accounts" && (
            <div className="flex flex-col gap-5 md:gap-6">
              {/* Accounts & Mailboxes switching + Add/Manage Other Accounts */}
              <Section title={t("settings.email_accounts_switching", "Email Accounts & Switching")} theme={theme}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <p className="text-sm text-gray-500">{t("settings.manage_linked_accounts", "Manage and switch between linked email accounts in your current session.")}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setAddAccountError("");
                      setShowAddAccountModal(true);
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-xl text-white cursor-pointer hover:opacity-90 transition-opacity shrink-0"
                    style={{ background: theme.accent }}
                  >
                    {t("settings.add_other_account", "+ Add Other Account")}
                  </button>
                </div>

                <div className="flex flex-col gap-3 w-full">
                  {(getSessions() || []).filter(s => s && typeof s === 'object' && s.email).length > 0 ? (
                    (getSessions() || []).filter(s => s && typeof s === 'object' && s.email).map(session => (
                      <div
                        key={session.email}
                        onClick={() => switchAccount(session.email)}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 p-4 sm:p-5 rounded-2xl border hover:shadow-sm transition-shadow cursor-pointer w-full min-w-0"
                        style={{ borderColor: theme.border, background: user?.email === session.email ? theme.accent + '11' : theme.cardBg }}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center font-bold text-sm shrink-0">
                            {(session.email || "M").charAt(0).toUpperCase()}
                          </div>
                          <div className="flex flex-col min-w-0 flex-1">
                            <span className="text-sm font-semibold break-all sm:break-normal sm:truncate" style={{ color: theme.text }}>{session.email}</span>
                            <span className="text-[11px] text-gray-400">{t("settings.bnx_account", "BNX Mail Account")}</span>
                          </div>
                        </div>
                        {user?.email === session.email ? (
                          <span className="px-3 py-1 text-xs font-bold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300 shrink-0">{t("settings.active", "Active")}</span>
                        ) : (
                          <span className="text-xs text-gray-400 font-medium hover:text-gray-600 transition-colors shrink-0">{t("settings.switch_account", "Switch Account")}</span>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-gray-400 italic">{t("settings.no_linked_sessions", "No linked sessions found.")}</p>
                  )}
                </div>
              </Section>

              {/* 1. Account Information */}
              <Section title={t("settings.account_info", "Account Information")} theme={theme}>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
                  <div className="flex flex-col gap-1 p-4 rounded-xl border min-w-0" style={{ borderColor: theme.border }}>
                    <span className="text-xs font-semibold text-gray-400 uppercase">{t("settings.full_name_username", "Full Name / Username")}</span>
                    <span className="text-sm font-semibold break-words sm:truncate" style={{ color: theme.text }}>{user?.name || user?.username || (user?.email ? user.email.split('@')[0] : t("settings.not_specified", "Not specified"))}</span>
                  </div>
                  <div className="flex flex-col gap-1 p-4 rounded-xl border min-w-0" style={{ borderColor: theme.border }}>
                    <span className="text-xs font-semibold text-gray-400 uppercase">{t("settings.primary_email", "Primary Email")}</span>
                    <span className="text-sm font-semibold break-all sm:break-normal sm:truncate" style={{ color: theme.text }}>{user?.email || t("settings.not_available", "Not available")}</span>
                  </div>
                  <div className="flex flex-col gap-1 p-4 rounded-xl border min-w-0" style={{ borderColor: theme.border }}>
                    <span className="text-xs font-semibold text-gray-400 uppercase">{t("settings.account_role", "Account Role")}</span>
                    <span className="text-sm font-semibold" style={{ color: theme.text }}>{user?.role || t("settings.standard_user", "Standard User")}</span>
                  </div>
                  <div className="flex flex-col gap-1 p-4 rounded-xl border min-w-0" style={{ borderColor: theme.border }}>
                    <span className="text-xs font-semibold text-gray-400 uppercase">{t("settings.account_status", "Account Status")}</span>
                    <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{t("settings.active_verified", "Active & Verified ✓")}</span>
                  </div>
                </div>
              </Section>


              {/* 3, 4, 5. Password Recovery, Recovery Email & Phone */}
              <Section title={t("settings.password_recovery_contacts", "Password Recovery & Backup Contacts")} theme={theme}>
                <form
                  onSubmit={handleStartOtpVerification}
                  className="flex flex-col gap-5 w-full"
                >
                  <ToggleRow
                    label={t("settings.enable_recovery_methods", "Enable Password Recovery via Backup Email & Phone")}
                    checked={securityToggles.recoveryMethodsEnabled}
                    onChange={(val) => setSecurityToggles({ ...securityToggles, recoveryMethodsEnabled: val })}
                    theme={theme}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t pt-4" style={{ borderColor: theme.border }}>
                    {/* 4. Recovery Email */}
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">{t("settings.recovery_email_address", "Recovery Email Address")}</label>
                        <div className="flex items-center gap-1.5">
                          {isRecoveryEmailVerified ? (
                            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                              {t("settings.recovery_email_verified", "Recovery Email Verified ✓")}
                            </span>
                          ) : (
                            <>
                              <span className="px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                {t("settings.unverified", "Unverified")}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleInitiateVerification("email")}
                                disabled={sendingOtp || isVerifyingOtp || !recoveryInfo.recoveryEmail?.trim()}
                                className="px-2.5 py-0.5 text-[11px] font-bold rounded-lg text-white hover:opacity-90 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed transition-all"
                                style={{ background: theme.accent }}
                              >
                                {sendingOtp && otpTarget === "email" ? t("settings.sending", "Sending...") : t("settings.verify", "Verify")}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <input
                        type="email"
                        placeholder="backup@example.com"
                        value={recoveryInfo.recoveryEmail || ""}
                        onChange={e => {
                          const val = e.target.value;
                          setRecoveryInfo(prev => ({ ...prev, recoveryEmail: val }));
                          if (val.trim() && val.trim().toLowerCase() === savedRecoveryInfo.recoveryEmail?.toLowerCase() && savedRecoveryInfo.isRecoveryEmailVerified) {
                            setIsRecoveryEmailVerified(true);
                          } else {
                            setIsRecoveryEmailVerified(false);
                          }
                        }}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      />
                    </div>

                    {/* 5. Recovery Phone Number */}
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">{t("settings.recovery_phone_number", "Recovery Phone Number")}</label>
                        <div className="flex items-center gap-1.5">
                          {isRecoveryPhoneVerified ? (
                            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                              {t("settings.recovery_phone_verified", "Recovery Phone Verified ✓")}
                            </span>
                          ) : (
                            <>
                              <span className="px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                {t("settings.unverified", "Unverified")}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleInitiateVerification("phone")}
                                disabled={sendingOtp || isVerifyingOtp || !recoveryInfo.phoneNumber?.trim()}
                                className="px-2.5 py-0.5 text-[11px] font-bold rounded-lg text-white hover:opacity-90 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed transition-all"
                                style={{ background: theme.accent }}
                              >
                                {sendingOtp && otpTarget === "phone" ? t("settings.sending", "Sending...") : t("settings.verify", "Verify")}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        placeholder={t("settings.enter_phone", "10-digit mobile number")}
                        value={recoveryInfo.phoneNumber || ""}
                        onChange={e => {
                          const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 10);
                          setRecoveryInfo(prev => ({ ...prev, phoneNumber: digitsOnly }));
                          if (digitsOnly && digitsOnly === savedRecoveryInfo.phoneNumber && savedRecoveryInfo.isRecoveryPhoneVerified) {
                            setIsRecoveryPhoneVerified(true);
                          } else {
                            setIsRecoveryPhoneVerified(false);
                          }
                        }}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-fit px-5 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer hover:opacity-90 transition-opacity"
                    style={{ background: theme.accent }}
                  >
                    {t("settings.save_security_preferences", "Save Recovery Details")}
                  </button>
                </form>
              </Section>

              {/* 6. Account Security & 7. Login & Security */}
              <Section title={t("settings.manage_security_credentials", "Account & Login Security")} theme={theme}>
                <div className="flex flex-col gap-4 w-full">
                  <ToggleRow
                    label={t("settings.login_alerts", "Send Security Alerts on New Logins")}
                    checked={securityToggles.loginAlerts}
                    onChange={(val) => setSecurityToggles({ ...securityToggles, loginAlerts: val })}
                    theme={theme}
                  />
                  <ToggleRow
                    label={t("settings.reauth_sensitive", "Require Password Re-authentication for Sensitive Actions")}
                    checked={securityToggles.reAuthSensitive}
                    onChange={(val) => setSecurityToggles({ ...securityToggles, reAuthSensitive: val })}
                    theme={theme}
                  />
                  {!securitySettingsLoaded ? (
                    <div className="flex items-center justify-between gap-3 py-3 min-w-0">
                      <span className="text-sm font-medium min-w-0 flex-1 leading-snug" style={{ color: theme.text }}>
                        {t("settings.location_history", "Log Login IP & Location History")}
                      </span>
                      <span className="w-12 h-6 rounded-full bg-gray-200 dark:bg-gray-700 animate-pulse shrink-0" />
                    </div>
                  ) : (
                    <ToggleRow
                      label={t("settings.location_history", "Log Login IP & Location History")}
                      checked={securityToggles.locationHistory}
                      disabled={updatingLocationHistory}
                      onChange={handleToggleLocationHistory}
                      theme={theme}
                    />
                  )}

                  <div className="flex flex-col gap-1.5 border-t pt-4" style={{ borderColor: theme.border }}>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">{t("settings.idle_timeout", "Auto Sign-Out Idle Session Timeout")}</label>
                    <select
                      value={securityToggles.idleTimeout}
                      onChange={e => setSecurityToggles({ ...securityToggles, idleTimeout: e.target.value })}
                      className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none cursor-pointer focus:ring-2 focus:border-transparent transition-all"
                      style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                    >
                      <option value="never">{t("settings.timeout_never", "Never")}</option>
                      <option value="15_mins">{t("settings.timeout_15m", "15 minutes")}</option>
                      <option value="30_mins">{t("settings.timeout_30m", "30 minutes")}</option>
                      <option value="1_hour">{t("settings.timeout_1h", "1 hour")}</option>
                      <option value="4_hours">{t("settings.timeout_4h", "4 hours")}</option>
                    </select>
                  </div>
                </div>
              </Section>


              {/* 9. Add/Manage Other Accounts Modal */}
              {showAddAccountModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                  <div
                    className="w-full max-w-md rounded-2xl p-6 shadow-2xl flex flex-col gap-5 border animate-in zoom-in-95 duration-150"
                    style={{ background: theme.cardBg, borderColor: theme.border, color: theme.text }}
                  >
                    <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: theme.border }}>
                      <h3 className="text-base font-bold">{t("settings.add_other_email_account", "Add Other Email Account")}</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setAddAccountError("");
                          setShowAddAccountModal(false);
                        }}
                        className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        title={t("common.close", "Close")}
                      >
                        <MdClose size={20} />
                      </button>
                    </div>

                    <form
                      noValidate
                      onSubmit={(e) => {
                        e.preventDefault();
                        const validation = validateBnxMailAddress(newAccountInput.email);
                        if (!validation.isValid) {
                          setAddAccountError(validation.error);
                          toast.error(validation.error, { id: "settings-save-toast" });
                          return;
                        }
                        setAddAccountError("");
                        toast.success(`Account ${validation.normalizedEmail} configured`, { id: "settings-save-toast" });
                        setShowAddAccountModal(false);
                        setNewAccountInput({ email: "", accountName: "", provider: "IMAP" });
                      }}
                      className="flex flex-col gap-4"
                    >
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-gray-500">{t("settings.email_address", "Email Address")}</label>
                        <input
                          type="email"
                          placeholder="user@bnxmail.com"
                          value={newAccountInput.email}
                          onChange={e => {
                            const val = e.target.value;
                            setNewAccountInput({ ...newAccountInput, email: val });
                            if (addAccountError) {
                              const check = validateBnxMailAddress(val);
                              if (check.isValid) {
                                setAddAccountError("");
                              }
                            }
                          }}
                          className="p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                          style={{
                            background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)',
                            borderColor: addAccountError ? '#ef4444' : theme.border,
                            color: theme.text
                          }}
                        />
                        {addAccountError && (
                          <p className="text-xs text-red-500 font-medium flex items-center gap-1 mt-0.5">
                            <MdError size={14} className="shrink-0" />
                            <span>{addAccountError}</span>
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-gray-500">{t("settings.account_display_name", "Account Display Name")}</label>
                        <input
                          type="text"
                          placeholder="Work / Personal Email"
                          value={newAccountInput.accountName}
                          onChange={e => setNewAccountInput({ ...newAccountInput, accountName: e.target.value })}
                          className="p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                          style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-gray-500">{t("settings.account_protocol", "Account Protocol")}</label>
                        <select
                          value={newAccountInput.provider}
                          onChange={e => setNewAccountInput({ ...newAccountInput, provider: e.target.value })}
                          className="p-3 text-sm rounded-xl border outline-none cursor-pointer focus:ring-2 focus:border-transparent transition-all"
                          style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                        >
                          <option value="IMAP">IMAP / SMTP</option>
                          <option value="POP3">POP3 / SMTP</option>
                          <option value="EXCHANGE">Microsoft Exchange</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-end gap-3 mt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAddAccountError("");
                            setShowAddAccountModal(false);
                          }}
                          className="px-4 py-2 text-xs font-semibold rounded-xl border hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                          style={{ borderColor: theme.border }}
                        >
                          {t("common.cancel", "Cancel")}
                        </button>
                        <button
                          type="submit"
                          className="px-5 py-2 text-xs font-bold rounded-xl text-white cursor-pointer hover:opacity-90 transition-opacity"
                          style={{ background: theme.accent }}
                        >
                          {t("settings.add_account_btn", "Add Account")}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* OTP Verification Modal */}
              {showOtpModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                  <div
                    className="w-full max-w-md rounded-2xl p-6 shadow-2xl flex flex-col gap-5 border animate-in zoom-in-95 duration-150"
                    style={{ background: theme.cardBg, borderColor: theme.border, color: theme.text }}
                  >
                    <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: theme.border }}>
                      <div className="flex items-center gap-2">
                        <MdLock size={20} className="text-blue-500" />
                        <h3 className="text-base font-bold">{t("settings.otp_verification", "OTP Verification")}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowOtpModal(false)}
                        className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        title={t("common.close", "Close")}
                      >
                        <MdClose size={20} />
                      </button>
                    </div>

                    <div className="flex flex-col gap-2">
                      <p className="text-xs text-gray-500">
                        {t("settings.otp_sent_to", "Enter the 6-digit verification code sent to")}{" "}
                        <span className="font-bold" style={{ color: theme.text }}>
                          {getMaskedContact(
                            activeContact || (otpTarget === "email" ? recoveryInfo.recoveryEmail : recoveryInfo.phoneNumber),
                            otpTarget
                          )}
                        </span>
                      </p>
                    </div>

                    <form onSubmit={handleVerifyOtpSubmit} className="flex flex-col gap-5">
                      <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                        {otpDigits.map((digit, idx) => (
                          <input
                            key={idx}
                            ref={el => otpInputRefs.current[idx] = el}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            value={digit}
                            onChange={e => handleDigitChange(idx, e.target.value)}
                            onKeyDown={e => handleDigitKeyDown(idx, e)}
                            onPaste={handleOtpPaste}
                            className="w-9 h-11 sm:w-11 sm:h-12 text-center text-lg font-bold rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                            style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)', borderColor: theme.border, color: theme.text }}
                          />
                        ))}
                      </div>

                      <div className="flex flex-col gap-3 pt-2">
                        <button
                          type="submit"
                          disabled={isVerifyingOtp}
                          className="w-full py-3 rounded-xl text-xs font-bold text-white cursor-pointer hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ background: theme.accent }}
                        >
                          {isVerifyingOtp ? t("settings.verifying", "Verifying...") : t("settings.verify_code", "Verify OTP")}
                        </button>

                        <div className="flex items-center justify-between text-xs pt-1">
                          <button
                            type="button"
                            disabled={resendTimer > 0 || sendingOtp}
                            onClick={() => sendOtp(otpTarget)}
                            className={`font-semibold cursor-pointer transition-colors ${resendTimer > 0 || sendingOtp
                              ? "text-gray-400 cursor-not-allowed"
                              : "text-blue-600 hover:text-blue-700 dark:text-blue-400"
                              }`}
                          >
                            {resendTimer > 0 
                              ? `${t("settings.resend_code_in", "Resend code in")} ${resendTimer}s` 
                              : (sendingOtp ? t("settings.sending", "Sending...") : t("settings.resend_code", "Resend OTP"))}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setShowOtpModal(false);
                              setOtpDigits(["", "", "", "", "", ""]);
                            }}
                            className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 font-medium cursor-pointer"
                          >
                            {t("settings.change_contact", "Change Contact Details")}
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              )}
              <div className="mt-6 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-950/20 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
                    Delete Account &amp; Data
                  </h3>
                  <p className="mt-1 text-xs text-red-600/80 dark:text-red-300/80">
                    Permanently deactivate and delete your BNXMail account and associated personal data.
                  </p>
                </div>
                <a
                  href="/delete-account"
                  className="inline-flex items-center justify-center shrink-0 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
                >
                  Delete Account
                </a>
              </div>
            </div>
          )}

          {/* composing Tab */}
          {activeTab === "composing" && (
            <Section title={t("settings.general_composing", "General & Composing")} theme={theme}>
              <form onSubmit={handleSaveComposingSettings} className="flex flex-col gap-6 w-full">

                {/* Display Language Selection (Very Top of Card) */}
                <div className="flex flex-col gap-2 pb-3">
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.display_language", "Display Language")}</label>
                  <select
                    value={language}
                    onChange={e => {
                      setLanguage(e.target.value);
                    }}
                    className="w-full p-3 text-sm rounded-xl border outline-none cursor-pointer focus:ring-2 focus:border-transparent transition-all"
                    style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                  >
                    <option value="en" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>English</option>
                    <option value="ta" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Tamil</option>
                    <option value="hi" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Hindi</option>
                    <option value="te" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Telugu</option>
                    <option value="ml" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Malayalam</option>
                    <option value="kn" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Kannada</option>
                  </select>
                  <span className="text-xs text-gray-500">{t("settings.display_language_help", "BNXmail display language preference.")}</span>
                </div>

                {/* Input Toggles */}
                <div className="flex flex-col space-y-1 border-t pt-5" style={{ borderColor: theme.border }}>
                  <ToggleRow label={t("settings.spelling_check", "Enable Spelling Check")} checked={spellingCheck} onChange={handleToggleSpellingCheck} theme={theme} />
                  <ToggleRow label={t("settings.grammar_check", "Enable Grammar Check")} checked={grammarCheck} onChange={handleToggleGrammarCheck} theme={theme} />
                  <ToggleRow label={t("settings.auto_correct", "Enable Auto-correct")} checked={autoCorrect} onChange={handleToggleAutoCorrect} theme={theme} />
                  <ToggleRow label={t("settings.writing_suggestions", "Enable Writing Suggestions (Smart Compose)")} checked={writingSuggestions} onChange={handleToggleWritingSuggestions} theme={theme} />
                </div>

                {/* 2. Mail View & Notifications */}
                <div className="flex flex-col gap-4 border-t pt-6 mt-2" style={{ borderColor: theme.border }}>
                  <h4 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{t("settings.mail_view_notifications", "MAIL VIEW & NOTIFICATIONS")}</h4>
                  <div className="flex flex-col space-y-1">
                    <ToggleRow
                      label={t("settings.desktop_notifications", "Desktop Notifications for New Emails")}
                      checked={Boolean(desktopNotifications)}
                      disabled={updatingDesktopNotif}
                      onChange={handleToggleDesktopNotifications}
                      theme={theme}
                    />
                    {desktopPermissionState === "denied" && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 pl-1">
                        {t(
                          "settings.desktop_notifications_blocked_hint",
                          "Notifications are currently blocked in your browser settings. Click the lock/site-info icon in the address bar and allow Notifications."
                        )}
                      </p>
                    )}
                  </div>

                  {/* Undo Send */}
                  <div className="flex flex-col gap-2 mt-3">
                    <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.undo_send_delay", "Undo Send Delay")}</label>
                    <select
                      value={undoSendDelay}
                      onChange={e => setUndoSendDelay(Number(e.target.value))}
                      className="w-full p-3 text-sm rounded-xl border outline-none cursor-pointer focus:ring-2 focus:border-transparent transition-all"
                      style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                    >
                      <option value={0} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.undo_send_disabled", "Disabled (Send instantly)")}</option>
                      <option value={5} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.undo_send_5s", "5 seconds")}</option>
                      <option value={10} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.undo_send_10s", "10 seconds")}</option>
                      <option value={20} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.undo_send_20s", "20 seconds")}</option>
                      <option value={30} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.undo_send_30s", "30 seconds")}</option>
                    </select>
                    <span className="text-xs text-gray-500">{t("settings.undo_send_help", "Grace period to cancel or undo sent emails.")}</span>
                  </div>
                </div>

                {/* 3. Default Text Style */}
                <div className="flex flex-col gap-4 border-t pt-6 mt-2" style={{ borderColor: theme.border }}>
                  <h4 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{t("settings.default_text_style", "DEFAULT TEXT STYLE")}</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                    <div className="flex flex-col gap-2 min-w-0">
                      <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.font_family", "Font Family")}</span>
                      <select
                        value={defaultFontFamily}
                        onChange={e => setDefaultFontFamily(e.target.value)}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none cursor-pointer focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      >
                        <option value="Arial" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Arial</option>
                        <option value="Georgia" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Georgia</option>
                        <option value="Tahoma" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Tahoma</option>
                        <option value="Times New Roman" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Times New Roman</option>
                        <option value="Trebuchet MS" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Trebuchet MS</option>
                        <option value="Verdana" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Verdana</option>
                        <option value="Roboto" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Roboto</option>
                        <option value="Courier New" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>Courier New</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-2 min-w-0">
                      <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.font_size", "Font Size")}</span>
                      <select
                        value={defaultFontSize}
                        onChange={e => setDefaultFontSize(e.target.value)}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none cursor-pointer focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      >
                        <option value="Small" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.font_size_small", "Small")}</option>
                        <option value="Normal" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.font_size_normal", "Normal")}</option>
                        <option value="Large" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.font_size_large", "Large")}</option>
                        <option value="Huge" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.font_size_huge", "Huge")}</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 mt-2">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{t("settings.text_color", "Text Color:")}</span>
                    <input
                      type="color"
                      value={defaultTextColor}
                      onChange={e => setDefaultTextColor(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent shrink-0 outline-none"
                    />
                    <span
                      className="px-3 py-1.5 text-xs rounded-lg border font-medium bg-white dark:bg-gray-800 max-w-full break-words"
                      style={{ fontFamily: defaultFontFamily, color: defaultTextColor, borderColor: theme.border }}
                    >
                      {t("settings.text_style_preview", "Sample Default Text Style Preview")}
                    </span>
                  </div>
                </div>

                {/* 4. Email Signatures Section */}
                <div className="flex flex-col gap-4 border-t pt-6 mt-2" style={{ borderColor: theme.border }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{t("settings.email_signatures", "EMAIL SIGNATURES")}</h4>
                    <button
                      type="button"
                      onClick={addSignature}
                      className="text-xs px-3 py-1.5 rounded-lg font-medium bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400 transition cursor-pointer shrink-0"
                    >
                      {t("settings.add_signature", "+ Add Signature")}
                    </button>
                  </div>

                  {signatures.length === 0 ? (
                    <p className="text-sm text-gray-500 italic">{t("settings.no_signatures_created", "No signatures created. Click '+ Add Signature' to create one.")}</p>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {/* Select Signature Tabs */}
                      <div className="flex flex-wrap gap-2">
                        {signatures.map((sig) => (
                          <button
                            key={sig.id}
                            type="button"
                            onClick={() => setEditingSignatureId(sig.id)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer border max-w-full ${editingSignatureId === sig.id ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:bg-transparent dark:text-gray-300 dark:hover:bg-white/5'}`}
                          >
                            {sig.name || t("settings.unnamed", "Unnamed")}
                            {sig.isDefault && <span className="ml-2 text-[10px] bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 px-1 rounded-sm">{t("settings.default", "Default")}</span>}
                          </button>
                        ))}
                      </div>

                      {/* Active Signature Editor */}
                      {signatures.filter(s => s.id === editingSignatureId).map((sig) => (
                        <div key={sig.id} className="border rounded-xl p-3 sm:p-4 flex flex-col gap-3 shadow-sm bg-white dark:bg-transparent min-w-0" style={{ borderColor: theme.border }}>
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3">
                            <input
                              type="text"
                              value={sig.name}
                              onChange={(e) => updateSignature(sig.id, "name", e.target.value)}
                              className="flex-1 min-w-0 bg-transparent border-b outline-none text-sm font-semibold focus:border-blue-500 pb-1"
                              style={{ color: theme.text, borderColor: theme.border }}
                              placeholder={t("settings.signature_name", "Signature Name")}
                            />
                            <button
                              type="button"
                              onClick={() => setDefaultSignature(sig.id)}
                              className={`text-xs px-2.5 py-1 rounded-md font-medium transition cursor-pointer shrink-0 ${sig.isDefault ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-400 dark:hover:bg-white/10"}`}
                            >
                              {sig.isDefault ? t("settings.is_default", "Default ✓") : t("settings.set_default", "Set Default")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteSignature(sig.id);
                                if (editingSignatureId === sig.id) {
                                  setEditingSignatureId(signatures.find(s => s.id !== sig.id)?.id || null);
                                }
                              }}
                              className="text-red-500 hover:text-red-700 px-2 py-1 cursor-pointer font-bold shrink-0"
                              title={t("settings.delete_signature", "Delete Signature")}
                            >
                              ✕
                            </button>
                          </div>
                          <div className="settings-quill-wrapper bg-white text-black rounded-md border relative min-w-0">
                            <ReactQuill
                              theme="snow"
                              modules={quillModules}
                              bounds="self"
                              value={sig.content}
                              onChange={(content) => updateSignature(sig.id, "content", content)}
                              className="h-32 mb-10"
                              placeholder={t("settings.design_signature", "Design your signature...")}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <span className="text-xs text-gray-500">{t("settings.default_signature_help", "The default signature will be automatically inserted into new compose frames.")}</span>
                </div>

                <button
                  type="submit"
                  disabled={
                    loading ||
                    (savedComposingState !== null &&
                      savedComposingState.spellingCheck === Boolean(spellingCheck) &&
                      savedComposingState.grammarCheck === Boolean(grammarCheck) &&
                      savedComposingState.autoCorrect === Boolean(autoCorrect) &&
                      savedComposingState.writingSuggestions === Boolean(writingSuggestions) &&
                      savedComposingState.language === normalizeLang(language) &&
                      savedComposingState.undoSendDelay === normalizeUndoSendDelay(undoSendDelay, 0) &&
                      savedComposingState.defaultFontFamily === defaultFontFamily &&
                      savedComposingState.defaultFontSize === defaultFontSize &&
                      savedComposingState.defaultTextColor === defaultTextColor &&
                      savedComposingState.bulkMailEnabled === Boolean(bulkMailEnabled) &&
                      savedComposingState.notificationEnabled === Boolean(notificationEnabled))
                  }
                  className="w-fit mt-4 px-6 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer hover:opacity-90 active:scale-95 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                  style={{ background: theme.accent }}
                >
                  {t("common.save_changes", "Save Changes")}
                </button>
              </form>
            </Section>
          )}

          {/* Labels Tab */}
          {activeTab === "labels" && (
            <div className="settings-labels-container w-full min-w-0">
              <LabelManagement embedded={true} />
              <section className="px-0 md:px-8 pb-6 -mt-2 sm:-mt-4 w-full max-w-6xl">
                <div className="bg-white dark:bg-gray-800/90 rounded-2xl border border-blue-100/70 dark:border-gray-700/80 shadow-xs overflow-hidden">
                  <div className="px-3.5 sm:px-5 pt-4 pb-3 border-b border-gray-100 dark:border-gray-700/60 flex items-start sm:items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-50/90 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800/60 flex items-center justify-center shrink-0">
                      <PanelLeft size={18} className="text-[#135bec] dark:text-blue-400" strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100 leading-tight">
                        {t("settings.sidebar", "Sidebar")}
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {t(
                          "settings.folder_label_desc",
                          "Toggle which standard system folders and custom labels appear in the primary sidebar."
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="p-3.5 sm:p-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full">
                      {sidebarSectionCards.map((card) => {
                        const isEnabled = sidebarVisibilityPreferences?.[card.id] !== false;
                        return (
                          <div
                            key={card.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-gray-50/60 dark:bg-gray-900/40 hover:border-blue-200 dark:hover:border-blue-800/70 transition-colors min-w-0"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="shrink-0 flex items-center justify-center text-gray-600 dark:text-gray-300">
                                {card.icon}
                              </span>
                              <span
                                className="text-xs sm:text-sm font-medium text-gray-800 dark:text-gray-200 truncate"
                                title={card.displayLabel}
                              >
                                {card.displayLabel}
                              </span>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isEnabled}
                              aria-label={card.displayLabel}
                              onClick={() => toggleSidebarVisibilityItem(card.id)}
                              className={`relative inline-flex shrink-0 w-10 h-[22px] rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#135bec]/40 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:w-[18px] after:h-[18px] after:rounded-full after:bg-white after:shadow-xs after:transition-transform ${
                                isEnabled
                                  ? "bg-[#135bec] after:translate-x-[18px]"
                                  : "bg-gray-300 dark:bg-gray-600 after:translate-x-0"
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* notifications Tab */}
          {activeTab === "notifications" && (
            <Section title={t("settings.notification_prefs", "Notification Preferences & Quiet Hours")} theme={theme}>
              <form onSubmit={handleSaveNotificationSettings} className="flex flex-col gap-8 w-full">
                {/* Notifications triggers */}
                <div className="flex flex-col gap-4">
                  <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">{t("settings.folders_subscriptions", "Folders & Subscriptions")}</h4>
                  <ToggleRow label={t("settings.inbox_alerts", "Inbox Mail Alerts")} checked={inboxNotifications} disabled={updatingNotificationKey === "inboxNotifications"} onChange={(val) => handleToggleNotificationPreference("inboxNotifications", val)} theme={theme} />
                  <ToggleRow label={t("settings.sent_alerts", "Sent Confirmation Alerts")} checked={sentNotifications} disabled={updatingNotificationKey === "sentNotifications"} onChange={(val) => handleToggleNotificationPreference("sentNotifications", val)} theme={theme} />
                  <ToggleRow label={t("settings.starred_alerts", "Starred Email Alerts")} checked={starredNotifications} disabled={updatingNotificationKey === "starredNotifications"} onChange={(val) => handleToggleNotificationPreference("starredNotifications", val)} theme={theme} />
                  <ToggleRow label={t("settings.snoozed_alerts", "Snoozed Email Alerts")} checked={snoozedNotifications} disabled={updatingNotificationKey === "snoozedNotifications"} onChange={(val) => handleToggleNotificationPreference("snoozedNotifications", val)} theme={theme} />
                </div>

                <button
                  type="submit"
                  className="w-fit mt-4 px-6 py-3 rounded-xl text-sm font-medium text-white cursor-pointer hover:opacity-90 active:scale-95 transition-all shadow-sm"
                  style={{ background: theme.accent }}
                >
                  {t("settings.save_notification_settings", "Save Notification Settings")}
                </button>
              </form>
            </Section>
          )}

          {/* appearance Tab */}
          {activeTab === "appearance" && (
            <Section title={t("settings.appearance_title", "Appearance & Interface Customization")} theme={theme}>
              <form onSubmit={handleSaveAppearanceSettings} className="flex flex-col gap-8 w-full">
                {/* Density */}
                <div className="flex flex-col gap-3">
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.density", "Mail Density View")}</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                    {[
                      { key: "Default", label: t("settings.default", "Default") },
                      { key: "Comfortable", label: t("settings.spacious", "Comfortable") },
                      { key: "Compact", label: t("settings.compact", "Compact") }
                    ].map(({ key: d, label }) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDensity(d)}
                        className={`p-4 text-sm font-semibold rounded-2xl border transition-all cursor-pointer shadow-sm ${density === d ? 'border-primary ring-2 ring-primary bg-primary/5' : 'hover:bg-black/5 dark:hover:bg-white/5'}`}
                        style={density === d ? { borderColor: theme.accent, color: theme.accent } : { borderColor: theme.border, color: theme.text }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Emails Per Page */}
                <div className="flex flex-col gap-3">
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.emails_per_page", "Emails Per Page")}</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full">
                    {[10, 20, 50, 100].map(count => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setLocalEmailsPerPage(count)}
                        className={`p-3 text-sm font-semibold rounded-2xl border transition-all cursor-pointer shadow-sm ${localEmailsPerPage === count ? 'border-primary ring-2 ring-primary bg-primary/5' : 'hover:bg-black/5 dark:hover:bg-white/5'}`}
                        style={localEmailsPerPage === count ? { borderColor: theme.accent, color: theme.accent } : { borderColor: theme.border, color: theme.text }}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accent Color picker */}
                <div className="flex flex-col gap-3">
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.accent_color", "Custom Accent Color")}</label>
                  <div className="flex flex-wrap items-center gap-4">
                    <input
                      type="color"
                      value={accentColor}
                      onChange={e => setAccentColor(e.target.value)}
                      className="w-12 h-12 rounded-xl cursor-pointer border-0 bg-transparent shrink-0 outline-none"
                    />
                    <div className="flex flex-wrap gap-3">
                      {["#135bec", "#ef4444", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"].map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setAccentColor(c)}
                          className="w-8 h-8 rounded-full border border-white dark:border-gray-800 shadow-md cursor-pointer hover:scale-110 transition-transform"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Font scaling size */}
                <div className="flex flex-col gap-3">
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex justify-between">
                    <span>{t("settings.font_size_scale", "Font Size Scale")}</span>
                    <span className="font-mono text-xs opacity-75">{fontSize}x</span>
                  </label>
                  <input
                    type="range"
                    min="0.8"
                    max="1.5"
                    step="0.05"
                    value={fontSize}
                    onChange={e => setFontSize(Number(e.target.value))}
                    className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* Theme palettes picker */}
                <div className="flex flex-col gap-3 border-t pt-6" style={{ borderColor: theme.border }}>
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.visual_theme_palette", "Visual Theme Palette")}</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 w-full">
                    {[
                      { key: "Classic", label: t("settings.classic", "Classic") },
                      { key: "Dark", label: t("settings.dark", "Dark") },
                      { key: "Nature", label: t("settings.nature", "Nature") },
                      { key: "Ocean", label: t("settings.ocean", "Ocean") },
                      { key: "Sunset", label: t("settings.sunset", "Sunset") },
                      { key: "Minimal", label: t("settings.minimal", "Minimal") }
                    ].map(({ key: tKey, label }) => (
                      <button
                        key={tKey}
                        type="button"
                        onClick={() => {
                          setSelectedTheme(tKey);
                          setThemeMode(tKey);
                        }}
                        className={`w-full min-w-0 overflow-hidden h-[46px] px-2 sm:px-2.5 text-[13px] font-medium rounded-xl border cursor-pointer transition-all shadow-sm flex items-center justify-center gap-1.5 ${selectedTheme === tKey ? "border-primary ring-2 ring-primary" : "hover:bg-black/5 dark:hover:bg-white/5"}`}
                        style={selectedTheme === tKey ? { borderColor: theme.accent, color: theme.accent } : { borderColor: theme.border, color: theme.text }}
                      >
                        <span className="truncate">{label}</span>
                        {tKey === "Classic" && (
                          <span
                            className="px-1.5 py-0.5 text-[9px] leading-none font-bold uppercase tracking-wider rounded shrink-0 inline-flex items-center justify-center select-none"
                            style={
                              selectedTheme === "Classic"
                                ? { backgroundColor: `${theme.accent}15`, color: theme.accent }
                                : { backgroundColor: "rgba(100, 116, 139, 0.15)", color: "rgba(100, 116, 139, 0.75)" }
                            }
                          >
                            {t("settings.default", "Default")}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Background Image section */}
                <div className="flex flex-col gap-4 border-t pt-6" style={{ borderColor: theme.border }}>
                  <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("settings.background_wallpaper", "Background Wallpaper")}</label>

                  {/* Current background preview */}
                  {selectedWallpaper && resolvedWallpaperPreviewSrc && (
                    <div className="relative rounded-2xl overflow-hidden border h-40 shadow-sm" style={{ borderColor: theme.border }}>
                      <img
                        src={resolvedWallpaperPreviewSrc}
                        alt="Current background"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => {
                            revokeUploadedWallpaperPreview();
                            setSelectedWallpaper(null);
                          }}
                          className="px-4 py-2 text-sm font-bold rounded-xl bg-white/90 text-gray-800 hover:bg-white cursor-pointer shadow-lg transition-transform active:scale-95"
                        >
                          {t("settings.remove_background", "Remove Background")}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Preset wallpapers grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 w-full">
                    {PRESET_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.label}
                        type="button"
                        onClick={() => setSelectedWallpaper(bg.url)}
                        className={`relative rounded-xl overflow-hidden h-20 border-2 cursor-pointer transition-all hover:scale-[1.03] hover:shadow-md ${selectedWallpaper === bg.url ? "ring-2 ring-offset-2" : ""
                          }`}
                        style={{
                          borderColor: selectedWallpaper === bg.url ? theme.accent : theme.border,
                          ringColor: theme.accent
                        }}
                        title={bg.label}
                      >
                        <img
                          src={bg.url.replace('w=1920', 'w=300')}
                          alt={bg.label}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-2 py-1">
                          <span className="text-[10px] text-white font-bold">{bg.label}</span>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Custom URL input */}
                  <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
                    <input
                      type="url"
                      placeholder={t("settings.paste_custom_url", "Paste custom image URL...")}
                      value={customBgUrl}
                      onChange={(e) => setCustomBgUrl(e.target.value)}
                      className="flex-1 w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                      style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customBgUrl.trim()) {
                          setSelectedWallpaper(customBgUrl.trim());
                          setCustomBgUrl("");
                          toast.success("Custom background selected (click Save Layout Settings to apply)", { id: "wallpaper-toast", duration: 3000 });
                        }
                      }}
                      className="px-5 py-3 rounded-xl text-sm font-medium text-white cursor-pointer hover:opacity-90 active:scale-95 transition-all shrink-0 shadow-sm w-full sm:w-auto"
                      style={{ background: theme.accent }}
                    >
                      {t("settings.apply", "Apply")}
                    </button>
                  </div>

                  {/* File upload option */}
                  <input
                    type="file"
                    ref={bgFileRef}
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (bgFileRef.current) bgFileRef.current.value = "";
                      if (file.size > 5 * 1024 * 1024) {
                        toast.error("Image must be under 5MB", { id: "wallpaper-toast", duration: 3000 });
                        return;
                      }
                      if (!file.type || !file.type.startsWith("image/")) {
                        toast.error("Please select a valid image file", { id: "wallpaper-toast", duration: 3000 });
                        return;
                      }
                      const reqEmail = activeAccountEmail;
                      try {
                        setUploadingWallpaper(true);
                        const fd = new FormData();
                        fd.append("file", file);
                        const uploadRes = await settingsAPI.uploadWallpaper(fd);
                        if (resolveAccountScopeEmail(user?.email) !== reqEmail) {
                          return;
                        }
                        const serverWallpaperUrl = uploadRes?.data?.wallpaperUrl || uploadRes?.data?.wallpaper;
                        if (!serverWallpaperUrl) {
                          throw new Error("Server did not return wallpaper URL");
                        }
                        revokeUploadedWallpaperPreview();
                        const localObjUrl = URL.createObjectURL(file);
                        uploadedPreviewUrlRef.current = localObjUrl;
                        setUploadedWallpaperPreview({ source: serverWallpaperUrl, objectUrl: localObjUrl });
                        setSelectedWallpaper(serverWallpaperUrl);
                        toast.success("Background image uploaded and selected (click Save Layout Settings to apply)", { id: "wallpaper-toast", duration: 3000 });
                      } catch (err) {
                        console.error("Wallpaper upload error:", err);
                        toast.error(err?.response?.data?.error || "Failed to upload wallpaper image", { id: "wallpaper-toast", duration: 3000 });
                      } finally {
                        setUploadingWallpaper(false);
                      }
                    }}
                  />
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      disabled={uploadingWallpaper}
                      onClick={() => bgFileRef.current?.click()}
                      className="w-fit px-5 py-2.5 rounded-xl text-sm font-medium border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-all shadow-sm flex items-center gap-2 disabled:opacity-50"
                      style={{ borderColor: theme.border, color: theme.text }}
                    >
                      <MdFileUpload size={18} /> {uploadingWallpaper ? "Uploading..." : t("settings.upload_from_device", "Upload from device")}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetToDefault}
                      className="w-fit px-5 py-2.5 rounded-xl text-sm font-medium border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-all shadow-sm flex items-center gap-2"
                      style={{ borderColor: theme.border, color: theme.text }}
                    >
                      <MdRefresh size={18} /> {t("settings.reset_to_default", "Reset to Default")}
                    </button>
                  </div>
                </div>

                {/* Reading Pane */}
                <div className="flex flex-col gap-2 mt-4 pt-4 border-t" style={{ borderColor: theme.border }}>
                  <label className="text-sm font-semibold" style={{ color: theme.text }}>{t("settings.reading_pane", "Reading Pane")}</label>
                  <select
                    value={readingPaneMode}
                    onChange={e => setReadingPaneMode(e.target.value)}
                    className="w-full p-3 text-sm rounded-xl border outline-none cursor-pointer focus:ring-2 focus:border-transparent transition-all"
                    style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                  >
                    <option value="no_split" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.no_split", "No split (Full screen)")}</option>
                    <option value="right" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.right_split", "Right of inbox")}</option>
                    <option value="below" className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" style={{ backgroundColor: theme.mode === 'dark' ? '#1f2937' : '#ffffff', color: theme.mode === 'dark' ? '#f3f4f6' : '#111827' }}>{t("settings.bottom_split", "Below inbox")}</option>
                  </select>
                  <span className="text-xs text-gray-500">{t("settings.reading_pane_help", "Choose how emails open in your mailbox.")}</span>
                </div>

                <button
                  type="submit"
                  className="w-fit px-5 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer hover:opacity-95 transition-opacity"
                  style={{ background: theme.accent }}
                >
                  {t("settings.save_layout_settings", "Save Layout Settings")}
                </button>
              </form>
            </Section>
          )}

          {/* security Tab */}
          {activeTab === "security" && (
            <Section title={t("settings.security_recovery", "Security & Account Recovery")} theme={theme}>
              <div className="flex flex-col gap-8 w-full">
                {/* Details and 2FA */}
                <form onSubmit={handleSaveSecuritySettings} className="flex flex-col gap-5">
                  <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{t("settings.profile_info", "Profile Information")}</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                    <div className="flex flex-col gap-2 min-w-0">
                      <label className="text-xs font-semibold text-gray-500">{t("settings.job_title", "Job Title")}</label>
                      <input
                        placeholder={t("settings.enter_job", "e.g. Lead Software Architect")}
                        value={jobTitle}
                        onChange={e => setJobTitle(e.target.value)}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      />
                    </div>
                    <div className="flex flex-col gap-2 min-w-0">
                      <label className="text-xs font-semibold text-gray-500">{t("settings.location", "Location")}</label>
                      <input
                        placeholder={t("settings.enter_location", "e.g. San Francisco, CA")}
                        value={location}
                        onChange={e => setLocation(e.target.value)}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      />
                    </div>
                    <div className="flex flex-col gap-2 min-w-0">
                      <label className="text-xs font-semibold text-gray-500">{t("settings.phone_contact", "Phone Contact")}</label>
                      <input
                        placeholder={t("settings.enter_phone", "+1 (555) 019-2834")}
                        value={phoneNumber}
                        onChange={e => setPhoneNumber(e.target.value)}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-fit mt-1 px-5 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer hover:opacity-95 transition-opacity"
                    style={{ background: theme.accent }}
                  >
                    {t("settings.save_profile_info", "Save Profile Information")}
                  </button>
                </form>

                {/* Two-Factor Authentication Section */}
                <div className="flex flex-col gap-4 border-t pt-8" style={{ borderColor: theme.border }}>
                  <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{t("settings.two_factor_auth", "Multi-Factor Authenticator")}</h4>
                  
                  <div
                    className="p-4 sm:p-5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    style={{
                      background: twoFactorEnabled
                        ? (theme.mode === 'dark' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.05)')
                        : (theme.mode === 'dark' ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.02)'),
                      borderColor: twoFactorEnabled ? 'rgba(16, 185, 129, 0.3)' : theme.border
                    }}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          background: twoFactorEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(156, 163, 175, 0.15)',
                          color: twoFactorEnabled ? '#10b981' : 'gray'
                        }}
                      >
                        <MdSecurity size={22} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm" style={{ color: theme.text }}>
                            {t("settings.two_factor_auth", "Two-Factor Authentication (2FA)")}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              twoFactorEnabled
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                                : "bg-gray-150 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                            }`}
                          >
                            {twoFactorEnabled ? "ACTIVE" : "OFF"}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                          {twoFactorEnabled
                            ? "Your account is secured with authenticator app codes and single-use recovery codes."
                            : "Require a 6-digit code from your authenticator app (Google Authenticator, Microsoft, etc.) on every login."}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center self-end sm:self-center">
                      {twoFactorEnabled ? (
                        <button
                          type="button"
                          onClick={() => {
                            setShowDisable2faModal(true);
                            setDisablePassword('');
                            setDisableError('');
                          }}
                          className="px-4 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all cursor-pointer shadow-xs active:scale-95"
                        >
                          Disable 2FA
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStart2faSetup}
                          className="px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-all cursor-pointer shadow-sm hover:opacity-95 active:scale-95 flex items-center gap-1.5"
                          style={{ background: theme.accent }}
                        >
                          <MdSecurity size={15} />
                          Enable 2FA
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Password update form */}
                <form onSubmit={handleChangePassword} noValidate className="flex flex-col gap-4 border-t pt-8" style={{ borderColor: theme.border }}>
                  <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">{t("settings.change_password", "Update Account Password")}</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full items-start">
                    {/* Current Password Field */}
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="relative">
                        <input
                          type={showCurrentPassword ? "text" : "password"}
                          autoComplete="current-password"
                          placeholder={t("settings.current_password", "Current Password")}
                          value={passwords.oldPassword}
                          onChange={e => {
                            const val = e.target.value;
                            setPasswords(prev => ({ ...prev, oldPassword: val }));
                            if (passwordErrors.oldPassword || passwordErrors.form) {
                              setPasswordErrors(prev => ({ ...prev, oldPassword: undefined, form: undefined }));
                            }
                          }}
                          disabled={isUpdatingPassword}
                          className="w-full min-w-0 p-3 pr-10 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all disabled:opacity-60"
                          style={{
                            background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)',
                            borderColor: passwordErrors.oldPassword ? '#ef4444' : theme.border,
                            color: theme.text
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPassword(prev => !prev)}
                          aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors cursor-pointer"
                          tabIndex={-1}
                        >
                          {showCurrentPassword ? <MdVisibilityOff size={18} /> : <MdVisibility size={18} />}
                        </button>
                      </div>
                      {passwordErrors.oldPassword && (
                        <p className="text-xs text-red-500 font-medium flex items-center gap-1">
                          <MdError size={14} className="shrink-0" />
                          <span>{passwordErrors.oldPassword}</span>
                        </p>
                      )}
                    </div>

                    {/* New Password Field + Strength Indicator */}
                    <div className="flex flex-col gap-2 min-w-0">
                      <div className="relative">
                        <input
                          type={showNewPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder={t("settings.new_password", "New Password")}
                          value={passwords.newPassword}
                          onChange={e => {
                            const val = e.target.value;
                            setPasswords(prev => ({ ...prev, newPassword: val }));
                            if (passwordErrors.newPassword || passwordErrors.form) {
                              setPasswordErrors(prev => ({ ...prev, newPassword: undefined, form: undefined }));
                            }
                          }}
                          disabled={isUpdatingPassword}
                          className="w-full min-w-0 p-3 pr-10 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all disabled:opacity-60"
                          style={{
                            background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)',
                            borderColor: passwordErrors.newPassword ? '#ef4444' : theme.border,
                            color: theme.text
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(prev => !prev)}
                          aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors cursor-pointer"
                          tabIndex={-1}
                        >
                          {showNewPassword ? <MdVisibilityOff size={18} /> : <MdVisibility size={18} />}
                        </button>
                      </div>

                      {passwordErrors.newPassword && (
                        <p className="text-xs text-red-500 font-medium flex items-center gap-1">
                          <MdError size={14} className="shrink-0" />
                          <span>{passwordErrors.newPassword}</span>
                        </p>
                      )}

                      {/* Real-time Password Strength Indicator */}
                      {passwords.newPassword.length > 0 && (
                        <div className="flex flex-col gap-1.5 pt-0.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-500 dark:text-gray-400 font-medium">Password strength</span>
                            <span
                              className={`font-bold ${
                                newPasswordStrength.strength === "Strong"
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : newPasswordStrength.strength === "Medium"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-red-500 dark:text-red-400"
                              }`}
                            >
                              {newPasswordStrength.strength}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                newPasswordStrength.strength === "Strong"
                                  ? "bg-emerald-500"
                                  : newPasswordStrength.strength === "Medium"
                                  ? "bg-amber-500"
                                  : "bg-red-500"
                              }`}
                              style={{ width: `${newPasswordStrength.scorePercent}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Password Requirements Checklist */}
                      <ul className="flex flex-col gap-1 pt-1">
                        {PASSWORD_REQUIREMENTS.map((req) => {
                          const met = newPasswordStrength.checks[req.id];
                          return (
                            <li
                              key={req.id}
                              className={`text-xs flex items-center gap-1.5 transition-colors ${
                                met
                                  ? "text-emerald-600 dark:text-emerald-400 font-medium"
                                  : "text-gray-500 dark:text-gray-400"
                              }`}
                            >
                              {met ? (
                                <MdCheckCircle size={14} className="shrink-0 text-emerald-500" />
                              ) : (
                                <span className="w-3.5 h-3.5 rounded-full border border-gray-300 dark:border-gray-600 inline-block shrink-0" />
                              )}
                              <span>{req.label}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  {passwordErrors.form && (
                    <p className="text-xs text-red-500 font-medium flex items-center gap-1.5">
                      <MdError size={15} className="shrink-0" />
                      <span>{passwordErrors.form}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isUpdatingPassword}
                    className="w-fit mt-2 px-6 py-3 rounded-xl text-sm font-medium text-white bg-red-500 hover:bg-red-600 active:scale-95 transition-all cursor-pointer shadow-sm disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {isUpdatingPassword && (
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    {isUpdatingPassword
                      ? t("settings.updating_password", "Updating Password...")
                      : t("settings.update_password", "Update Password")}
                  </button>
                </form>

                {/* Recovery Setup */}
                <form onSubmit={handleUpdateRecovery} className="flex flex-col gap-4 border-t pt-8" style={{ borderColor: theme.border }}>
                  <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">{t("settings.password_recovery_contacts", "Backup Account Recovery")}</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                    <div className="flex flex-col gap-2 min-w-0">
                      <label className="text-xs font-semibold text-gray-500">{t("settings.recovery_email_address", "Recovery Email Address")}</label>
                      <input
                        type="email"
                        placeholder="backup@example.com"
                        value={recoveryInfo.recoveryEmail || ""}
                        onChange={e => setRecoveryInfo({ ...recoveryInfo, recoveryEmail: e.target.value })}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      />
                    </div>
                    <div className="flex flex-col gap-2 min-w-0">
                      <label className="text-xs font-semibold text-gray-500">{t("settings.recovery_phone_number", "Backup Phone Number")}</label>
                      <input
                        type="text"
                        placeholder="+1234567890"
                        value={recoveryInfo.phoneNumber || ""}
                        onChange={e => setRecoveryInfo({ ...recoveryInfo, phoneNumber: e.target.value })}
                        className="w-full min-w-0 p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:border-transparent transition-all"
                        style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-fit mt-2 px-6 py-3 rounded-xl text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all cursor-pointer shadow-sm"
                    style={{ background: theme.accent }}
                  >
                    {t("settings.save_security_preferences", "Save Recovery Details")}
                  </button>
                </form>
              </div>
            </Section>
          )}

          {/* sessions Tab */}
          {activeTab === "sessions" && (
            <div className="flex flex-col gap-4 md:gap-5">
              <Section title={t("settings.active_login_sessions", "Active Device Sessions")} theme={theme}>
                <p className="text-sm text-gray-500 mb-6">{t("settings.review_manage_sessions", "Below are the devices currently logged into your account.")}</p>
                <div className="flex flex-col gap-4">
                  {sessionsLoading && sessions.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-6">{t("settings.loading_sessions", "Loading active sessions...")}</p>
                  ) : sessionsError && sessions.length === 0 ? (
                    <p className="text-sm text-red-500 text-center py-6">{sessionsError}</p>
                  ) : sessions.length > 0 ? sessions.map((s, idx) => {
                    const sessionId = getSessionUniqueId(s);
                    const isCurrent = Boolean(s.isCurrentSession || s.current);
                    const device = parseUserAgent(s.userAgent, s.deviceName, s.browser);
                    const lastActiveRaw = s.lastActiveAt || s.lastAccessedAt || s.lastActivityAt || s.updatedAt;
                    const createdFormatted = formatActivityTimestamp(s.createdAt);
                    const lastActiveFormatted = lastActiveRaw ? formatActivityTimestamp(lastActiveRaw) : "";
                    const isRevoking = revokingDeviceSessionId === sessionId && sessionId !== null;

                    return (
                      <div key={sessionId ?? `session-${idx}`} className="p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 shadow-sm hover:shadow transition-shadow min-w-0" style={{ borderColor: theme.border, background: theme.cardBg }}>
                        <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 flex-1">
                          <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 shrink-0" style={{ color: theme.accent }}>
                            {device.type === 'phone' ? <MdPhoneAndroid size={20} /> :
                              device.type === 'tablet' ? <MdTabletMac size={20} /> : <MdComputer size={20} />}
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="text-base font-semibold break-words" style={{ color: theme.text }}>{device.name}</span>
                              {isCurrent && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold text-white bg-green-500 uppercase tracking-wider shrink-0">{t("settings.this_device", "This device")}</span>
                              )}
                            </div>
                            <p className="text-sm text-gray-500 break-words">{s.ipAddress ? `${s.ipAddress} — ` : ""}{device.browser}</p>
                            {createdFormatted && (
                              <p className="text-xs text-gray-400 mt-1">{t("settings.logged_in", "Logged in:")} {createdFormatted}</p>
                            )}
                            {lastActiveFormatted && lastActiveFormatted !== createdFormatted && (
                              <p className="text-xs text-gray-400">{t("settings.last_active", "Last active:")} {lastActiveFormatted}</p>
                            )}
                          </div>
                        </div>
                        {!isCurrent && sessionId !== null && (
                          <button
                            onClick={() => handleRevokeSession(sessionId)}
                            disabled={isRevoking}
                            className="px-4 py-2 text-xs font-bold rounded-xl text-red-500 border border-red-500 hover:bg-red-500 hover:text-white transition-all cursor-pointer self-start sm:self-center shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isRevoking ? t("settings.signing_out", "Signing out...") : t("settings.sign_out", "Sign Out")}
                          </button>
                        )}
                      </div>
                    );
                  }) : (
                    <p className="text-sm text-gray-400 text-center py-6">{t("settings.no_active_sessions", "No active sessions found.")}</p>
                  )}
                </div>
              </Section>

              <Section title={t("settings.recent_activity_logs", "Security Activity Log")} theme={theme}>
                <p className="text-sm text-gray-500 mb-6">{t("settings.activity_logs_desc", "Audit history of recent security-critical adjustments on your account.")}</p>
                <div className="flex flex-col gap-3 max-h-96 overflow-y-auto hidden-scrollbar pr-0 sm:pr-2">
                  {logsLoading && activityLogs.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-6">{t("settings.loading_activity_logs", "Loading activity logs...")}</p>
                  ) : logsError && activityLogs.length === 0 ? (
                    <p className="text-sm text-red-500 text-center py-6">{logsError}</p>
                  ) : activityLogs.length > 0 ? activityLogs.filter(Boolean).map((log, idx) => {
                    const actionText = log.action || log.activity || log.event || log.description || log.type;
                    const ip = log.ipAddress || log.ip || log.clientIp;
                    const rawTime = log.timestamp || log.createdAt || log.created_at || log.time || log.date || log.loginTime;
                    const timeStr = formatActivityTimestamp(rawTime);
                    const hasDeviceMeta = Boolean(log.userAgent || log.browser || log.deviceName);
                    const logDevice = hasDeviceMeta ? parseUserAgent(log.userAgent, log.deviceName, log.browser) : null;
                    const metaText = [ip, logDevice ? `${logDevice.name} (${logDevice.browser})` : ""].filter(Boolean).join(" — ");

                    return (
                      <div key={log.id ? `${log.id}-${idx}` : idx} className="p-3.5 sm:p-4 border rounded-xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5 sm:gap-4 bg-black/5 dark:bg-white/5 min-w-0" style={{ borderColor: theme.border }}>
                        <div className="flex flex-col gap-1 min-w-0 flex-1">
                          {actionText && <p className="font-semibold text-sm break-words" style={{ color: theme.text }}>{actionText}</p>}
                          <p className="text-xs text-gray-500 break-all">{metaText}</p>
                        </div>
                        <span className="text-xs text-gray-400 font-medium text-left sm:text-right shrink-0">{timeStr}</span>
                      </div>
                    );
                  }) : (
                    <p className="text-sm text-gray-400 text-center py-6">{t("settings.no_activity_logs", "No activity logs recorded.")}</p>
                  )}
                </div>
              </Section>
            </div>
          )}

          {/* Invite Friends Tab */}
          {activeTab === "invite" && (
            <motion.div
              key="invite"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-5 sm:gap-6 w-full max-w-5xl min-w-0"
            >
              {/* 1. Top Hero Banner Card */}
              <div
                className="w-full p-4 sm:p-7 md:p-8 rounded-2xl md:rounded-3xl border shadow-sm flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-6 overflow-hidden relative min-w-0"
                style={{
                  background: theme.cardBg,
                  borderColor: theme.border,
                }}
              >
                <div className="flex-1 w-full min-w-0 z-10">
                  <div className="flex items-start gap-3 sm:gap-4 mb-2">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#2563eb] text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
                      <MdPersonAdd size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight" style={{ color: theme.text }}>
                        Invite Friends
                      </h2>
                      <p className="text-sm font-medium text-gray-600 dark:text-gray-300 mt-0.5">
                        Invite your friends to join B2Auth and explore BNXmail.
                      </p>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-3 max-w-xl leading-relaxed">
                    Share the invitation link with your friends and let them experience a secure, modern and simple email platform.
                  </p>
                </div>

                <div className="shrink-0 flex items-center justify-center w-full md:w-auto">
                  <img
                    src={inviteFriendsIllustration}
                    alt="Invite Friends Illustration"
                    className="w-full max-w-[220px] sm:max-w-none sm:w-72 md:w-80 h-auto max-h-48 object-contain mix-blend-multiply dark:mix-blend-normal"
                  />
                </div>
              </div>

              {/* 2. Your Invitation Link Card */}
              <div
                className="w-full p-4 sm:p-7 md:p-8 rounded-2xl md:rounded-3xl border shadow-sm min-w-0"
                style={{
                  background: theme.cardBg,
                  borderColor: theme.border,
                }}
              >
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                    <MdLink size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-bold" style={{ color: theme.text }}>
                      Your Invitation Link
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Copy this link and share it with your friends.
                    </p>
                  </div>
                </div>

                {/* Input and Action Buttons Row */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  {/* Read-only URL Field with embedded copy icon */}
                  <div
                    className="flex-1 min-w-0 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-3 rounded-xl border transition-colors bg-gray-50/80 dark:bg-slate-900/40"
                    style={{ borderColor: theme.border }}
                  >
                    <input
                      type="text"
                      readOnly
                      value={getInvitationUrl()}
                      onClick={(e) => e.target.select()}
                      className="w-full min-w-0 bg-transparent border-none outline-none font-mono text-xs sm:text-sm text-gray-700 dark:text-gray-200 truncate select-all"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      title="Copy link"
                      className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors p-1 cursor-pointer shrink-0"
                    >
                      <MdContentCopy size={18} />
                    </button>
                  </div>

                  {/* Prominent Blue Copy Link Button */}
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-6 py-3 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#135bec] hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm shrink-0"
                  >
                    <MdContentCopy size={18} />
                    <span>Copy Link</span>
                  </button>

                  {/* Purple Share Button */}
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="px-6 py-3 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#7c3aed] hover:bg-[#6d28d9] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm shrink-0"
                  >
                    <MdShare size={18} />
                    <span>Share</span>
                  </button>
                </div>

                {/* Dismissible Green Copied Success Banner */}
                {copySuccess && (
                  <div className="mt-4 p-3.5 px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-medium transition-all animate-fadeIn min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                        ✓
                      </span>
                      <span className="break-words">Invitation link copied successfully!</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCopySuccess(false)}
                      className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-300 cursor-pointer p-0.5 ml-2 shrink-0"
                      title="Dismiss"
                    >
                      <MdClose size={18} />
                    </button>
                  </div>
                )}
              </div>

              {/* 3. Why Invite Friends? Section */}
              <div className="mt-1">
                <h3 className="text-lg sm:text-xl font-bold mb-4" style={{ color: theme.text }}>
                  Why Invite Friends?
                </h3>
                <div
                  className="w-full p-4 sm:p-7 md:p-8 rounded-2xl md:rounded-3xl border shadow-sm min-w-0"
                  style={{
                    background: theme.cardBg,
                    borderColor: theme.border,
                  }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 lg:gap-8">
                    {/* Item 1: Secure & Private */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <MdSecurity size={22} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-sm" style={{ color: theme.text }}>
                          Secure & Private
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                          A safer and more private email experience.
                        </p>
                      </div>
                    </div>

                    {/* Item 2: Connect Easily */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <MdGroup size={22} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-sm" style={{ color: theme.text }}>
                          Connect Easily
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                          Help your friends join BNXmail.
                        </p>
                      </div>
                    </div>

                    {/* Item 3: Simple & Modern */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <MdFlashOn size={22} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-sm" style={{ color: theme.text }}>
                          Simple & Modern
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                          A clean and powerful mail platform.
                        </p>
                      </div>
                    </div>

                    {/* Item 4: Be a Part */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                        <MdCardGiftcard size={22} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-sm" style={{ color: theme.text }}>
                          Be a Part
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-snug">
                          Grow a trusted and secure community.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Keyboard Shortcuts Tab */}
          {activeTab === "shortcuts" && (
            <motion.div
              key="shortcuts"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-5 w-full max-w-6xl min-w-0"
            >
              {/* Shortcuts Search / Filter Bar */}
              <div
                className="w-full px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl border flex items-center gap-3 shadow-sm min-w-0"
                style={{ background: theme.cardBg, borderColor: theme.border }}
              >
                <MdSearch size={20} className="text-gray-400 shrink-0" />
                <input
                  type="text"
                  value={shortcutFilter}
                  onChange={(e) => setShortcutFilter(e.target.value)}
                  placeholder="Search shortcuts (e.g. compose, reply, inbox, delete)..."
                  className="w-full min-w-0 bg-transparent border-none outline-none text-sm placeholder:text-gray-400"
                  style={{ color: theme.text }}
                />
                {shortcutFilter && (
                  <button
                    type="button"
                    onClick={() => setShortcutFilter("")}
                    className="text-xs font-semibold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Sections Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                {/* Section 1: Mail Navigation */}
                {(!shortcutFilter || [
                  "go to inbox", "go to sent", "go to drafts", "go to starred", "go to trash", "navigation", "inbox", "sent", "drafts", "starred", "trash"
                ].some(k => k.includes(shortcutFilter.toLowerCase()))) && (
                    <div
                      className="p-4 sm:p-6 rounded-2xl border shadow-sm flex flex-col h-full min-w-0"
                      style={{ background: theme.cardBg, borderColor: theme.border }}
                    >
                      <div className="flex items-center gap-3 pb-4 mb-3 border-b" style={{ borderColor: theme.border }}>
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <MdInbox size={22} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-base" style={{ color: theme.text }}>
                            Mail Navigation
                          </h3>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            Jump between folders
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2.5 flex-1">
                        {[
                          { action: "Go to Inbox", desc: "Open your Inbox folder", keys: ["Ctrl + G", "then", "I"] },
                          { action: "Go to Sent", desc: "Open sent messages", keys: ["Ctrl + G", "then", "S"] },
                          { action: "Go to Drafts", desc: "Open saved drafts", keys: ["Ctrl + G", "then", "D"] },
                          { action: "Go to Starred", desc: "Open starred messages", keys: ["Ctrl + G", "then", "T"] },
                          { action: "Go to Trash", desc: "Open deleted messages", keys: ["Ctrl + G", "then", "T", "then", "R"] },
                        ]
                          .filter(item => !shortcutFilter || item.action.toLowerCase().includes(shortcutFilter.toLowerCase()) || item.desc.toLowerCase().includes(shortcutFilter.toLowerCase()) || item.keys.join(" ").toLowerCase().includes(shortcutFilter.toLowerCase()))
                          .map((item, idx) => (
                            <div
                              key={idx}
                              className="flex flex-col gap-2 p-3 rounded-xl hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition border border-gray-100 dark:border-gray-800"
                              style={{ background: theme.mode === "dark" ? "rgba(255, 255, 255, 0.02)" : "#fcfcfd" }}
                            >
                              <div>
                                <div className="text-sm font-semibold" style={{ color: theme.text }}>
                                  {item.action}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                  {item.desc}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                {item.keys.map((k, kIdx) =>
                                  k === "then" ? (
                                    <span key={kIdx} className="text-xs text-gray-400 dark:text-gray-500 font-medium px-0.5 select-none">
                                      then
                                    </span>
                                  ) : (
                                    <kbd
                                      key={kIdx}
                                      className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-mono font-semibold rounded-md border shadow-sm select-none bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border-gray-300 dark:border-gray-700 whitespace-nowrap"
                                    >
                                      {k}
                                    </kbd>
                                  )
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                {/* Section 2: Email Actions */}
                {(!shortcutFilter || [
                  "compose a new email", "reply to an email", "forward an email", "search emails", "archive selected email", "delete selected email", "actions", "compose", "reply", "forward", "search", "archive", "delete"
                ].some(k => k.includes(shortcutFilter.toLowerCase()))) && (
                    <div
                      className="p-4 sm:p-6 rounded-2xl border shadow-sm flex flex-col h-full min-w-0"
                      style={{ background: theme.cardBg, borderColor: theme.border }}
                    >
                      <div className="flex items-center gap-3 pb-4 mb-3 border-b" style={{ borderColor: theme.border }}>
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <MdFlashOn size={22} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-base" style={{ color: theme.text }}>
                            Email Actions
                          </h3>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            Create, reply & manage mail
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2.5 flex-1">
                        {[
                          { action: "Compose a new email", desc: "Open message composer", keys: ["Alt + Shift + C"] },
                          { action: "Reply to an email", desc: "Reply to active message", keys: ["Alt + Shift + R"] },
                          { action: "Forward an email", desc: "Forward active message", keys: ["Alt + Shift + F"] },
                          { action: "Search emails", desc: "Focus search input field", keys: ["Ctrl + /"] },
                          { action: "Archive selected email", desc: "Move active message to archive", keys: ["Ctrl + E"] },
                          { action: "Delete selected email", desc: "Move message to trash", keys: ["Ctrl + Delete"] },
                        ]
                          .filter(item => !shortcutFilter || item.action.toLowerCase().includes(shortcutFilter.toLowerCase()) || item.desc.toLowerCase().includes(shortcutFilter.toLowerCase()) || item.keys.join(" ").toLowerCase().includes(shortcutFilter.toLowerCase()))
                          .map((item, idx) => (
                            <div
                              key={idx}
                              className="flex flex-col gap-2 p-3 rounded-xl hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition border border-gray-100 dark:border-gray-800"
                              style={{ background: theme.mode === "dark" ? "rgba(255, 255, 255, 0.02)" : "#fcfcfd" }}
                            >
                              <div>
                                <div className="text-sm font-semibold" style={{ color: theme.text }}>
                                  {item.action}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                  {item.desc}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                {item.keys.map((k, kIdx) => (
                                  <kbd
                                    key={kIdx}
                                    className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-mono font-semibold rounded-md border shadow-sm select-none bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border-gray-300 dark:border-gray-700 whitespace-nowrap"
                                  >
                                    {k}
                                  </kbd>
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                {/* Section 3: General */}
                {(!shortcutFilter || [
                  "close the current popup", "return to the previous view", "open keyboard shortcuts help", "general", "close", "escape", "esc", "help", "back"
                ].some(k => k.includes(shortcutFilter.toLowerCase()))) && (
                    <div
                      className="p-4 sm:p-6 rounded-2xl border shadow-sm flex flex-col h-full min-w-0"
                      style={{ background: theme.cardBg, borderColor: theme.border }}
                    >
                      <div className="flex items-center gap-3 pb-4 mb-3 border-b" style={{ borderColor: theme.border }}>
                        <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                          <MdTune size={22} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-base" style={{ color: theme.text }}>
                            General
                          </h3>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            Global controls & dialogs
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2.5 flex-1">
                        {[
                          { action: "Close the current popup", desc: "Dismiss compose, modal, or active email", keys: ["Esc"] },
                          { action: "Open Keyboard Shortcuts help", desc: "Show this help panel", keys: ["?"] },
                        ]
                          .filter(item => !shortcutFilter || item.action.toLowerCase().includes(shortcutFilter.toLowerCase()) || item.desc.toLowerCase().includes(shortcutFilter.toLowerCase()) || item.keys.join(" ").toLowerCase().includes(shortcutFilter.toLowerCase()))
                          .map((item, idx) => (
                            <div
                              key={idx}
                              className="flex flex-col gap-2 p-3 rounded-xl hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition border border-gray-100 dark:border-gray-800"
                              style={{ background: theme.mode === "dark" ? "rgba(255, 255, 255, 0.02)" : "#fcfcfd" }}
                            >
                              <div>
                                <div className="text-sm font-semibold" style={{ color: theme.text }}>
                                  {item.action}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                  {item.desc}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                {item.keys.map((k, kIdx) => (
                                  <kbd
                                    key={kIdx}
                                    className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-mono font-semibold rounded-md border shadow-sm select-none bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border-gray-300 dark:border-gray-700 whitespace-nowrap"
                                  >
                                    {k}
                                  </kbd>
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
              </div>

              {/* Tips Card */}
              <div
                className="w-full p-4 sm:p-5 rounded-2xl border shadow-sm flex items-start md:items-center gap-3 sm:gap-3.5 min-w-0"
                style={{
                  background: theme.mode === "dark" ? "rgba(59, 130, 246, 0.08)" : "#eff6ff",
                  borderColor: theme.mode === "dark" ? "rgba(59, 130, 246, 0.2)" : "#dbeafe",
                }}
              >
                <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <MdLightbulb size={18} />
                </div>
                <div className="flex-1 flex flex-col md:flex-row items-start md:items-center gap-3 md:gap-6 min-w-0">
                  <span className="font-bold text-sm text-blue-900 dark:text-blue-200 shrink-0">
                    Tips
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs text-gray-600 dark:text-gray-300 flex-1 w-full min-w-0">
                    <div className="flex items-start sm:items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0 mt-1.5 sm:mt-0" />
                      <span>Use <strong className="font-semibold text-gray-900 dark:text-gray-100">Ctrl</strong> (Windows/Linux) or <strong className="font-semibold text-gray-900 dark:text-gray-100">Cmd</strong> (Mac) for shortcuts.</span>
                    </div>
                    <div className="flex items-start sm:items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0 mt-1.5 sm:mt-0" />
                      <span>Shortcuts are disabled while typing in input fields.</span>
                    </div>
                    <div className="flex items-start sm:items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0 mt-1.5 sm:mt-0" />
                      <span>Some actions work only when a message is selected or open.</span>
                    </div>
                    <div className="flex items-start sm:items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0 mt-1.5 sm:mt-0" />
                      <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 font-mono text-[10px] font-bold">?</kbd> anytime to view this help.</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </motion.div>
      </main>

      {/* 2FA SETUP MODAL */}
      {show2faSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div
            className="relative w-full max-w-lg rounded-3xl border p-6 md:p-8 shadow-2xl overflow-y-auto max-h-[92vh]"
            style={{ background: theme.cardBg, borderColor: theme.border, color: theme.text }}
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                setShow2faSetupModal(false);
                setSetupOtp('');
                setSetupError('');
              }}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
            >
              <MdClose size={22} />
            </button>

            {setupStep === 'scan' ? (
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1' }}
                  >
                    <MdSecurity size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold" style={{ color: theme.text }}>
                      Set Up Two-Factor Authentication
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Step 1 of 2: Connect your authenticator app
                    </p>
                  </div>
                </div>

                {setupLoading && !twoFaSetupData.secret ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-3 text-sm text-gray-500">
                    <div className="w-8 h-8 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
                    <span>Generating your secure 2FA keys...</span>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col items-center gap-3 p-4 rounded-2xl border bg-gray-50/70 dark:bg-black/20 text-center" style={{ borderColor: theme.border }}>
                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                        1. Scan this QR code with your Authenticator App
                      </span>

                      {twoFaSetupData.qrCodeUrl ? (
                        <div className="p-2.5 rounded-2xl bg-white border shadow-sm">
                          <img
                            src={twoFaSetupData.qrCodeUrl}
                            alt="2FA QR Code"
                            className="w-48 h-48 sm:w-52 sm:h-52 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-48 h-48 rounded-xl border flex items-center justify-center bg-gray-100 text-xs text-gray-400">
                          QR Code Unavailable
                        </div>
                      )}

                      {twoFaSetupData.otpauthUri && (
                        <a
                          href={twoFaSetupData.otpauthUri}
                          className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                        >
                          Open in Authenticator App
                        </a>
                      )}
                    </div>

                    {/* Manual Secret Key */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                        Can't scan? Enter key manually:
                      </label>
                      <div
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border bg-black/5 dark:bg-white/5 font-mono text-xs font-bold tracking-wider"
                        style={{ borderColor: theme.border }}
                      >
                        <span className="truncate select-all px-1">{twoFaSetupData.secret || "—"}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (twoFaSetupData.secret) {
                              navigator.clipboard.writeText(twoFaSetupData.secret);
                              setCopiedSecret(true);
                              toast.success("Secret key copied to clipboard");
                              setTimeout(() => setCopiedSecret(false), 2000);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-1 shrink-0"
                        >
                          {copiedSecret ? <MdCheck size={14} /> : <MdContentCopy size={14} />}
                          <span>{copiedSecret ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    </div>

                    {/* OTP verification */}
                    <form onSubmit={handleVerifySetupOtp} className="flex flex-col gap-3 pt-2">
                      <label className="text-xs font-semibold text-gray-700 dark:text-gray-200 text-center">
                        2. Enter the 6-digit code shown in your Authenticator:
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoFocus
                        value={setupOtp}
                        onChange={(e) => {
                          setSetupOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                          setSetupError('');
                        }}
                        placeholder="••••••"
                        className="w-48 mx-auto text-center text-2xl font-bold tracking-[0.5em] p-2.5 rounded-xl border bg-white dark:bg-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                        style={{ borderColor: theme.border, color: theme.text }}
                      />

                      {setupError && (
                        <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs font-medium text-center">
                          {setupError}
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-3 mt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShow2faSetupModal(false);
                            setSetupOtp('');
                            setSetupError('');
                          }}
                          className="px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition"
                          style={{ color: theme.text }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={setupLoading || setupOtp.length !== 6}
                          className="px-5 py-2.5 rounded-xl text-xs font-bold text-white transition disabled:opacity-50 flex items-center gap-2 cursor-pointer shadow-sm hover:opacity-95"
                          style={{ background: theme.accent }}
                        >
                          {setupLoading ? (
                            <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                          ) : (
                            <MdCheckCircle size={16} />
                          )}
                          <span>Verify & Enable</span>
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>
            ) : (
              /* Step 2: Recovery Codes */
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <MdCheckCircle size={26} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold" style={{ color: theme.text }}>
                      2FA Enabled Successfully!
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Step 2 of 2: Save your single-use recovery codes
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-300 text-xs leading-relaxed">
                  <strong>Important:</strong> Keep these 10 backup recovery codes in a safe place. If you ever lose access to your authenticator app, each code can be used once to log in to your BNXmail account.
                </div>

                <div className="grid grid-cols-2 gap-2 p-3.5 rounded-2xl bg-gray-50 dark:bg-black/30 border font-mono text-center text-xs font-bold tracking-wider" style={{ borderColor: theme.border }}>
                  {recoveryCodes.map((code, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-xl bg-white dark:bg-slate-800 border shadow-2xs select-all text-gray-800 dark:text-gray-100"
                      style={{ borderColor: theme.border }}
                    >
                      {code}
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleCopyRecoveryCodes}
                    className="flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition flex items-center justify-center gap-1.5"
                    style={{ borderColor: theme.border, color: theme.text }}
                  >
                    {copiedCodes ? <MdCheck size={15} /> : <MdContentCopy size={15} />}
                    <span>{copiedCodes ? "Codes Copied!" : "Copy All"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadRecoveryCodes}
                    className="flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition flex items-center justify-center gap-1.5"
                    style={{ borderColor: theme.border, color: theme.text }}
                  >
                    <MdFileUpload size={15} className="rotate-180" />
                    <span>Download (.txt)</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShow2faSetupModal(false);
                    setRecoveryCodes([]);
                  }}
                  className="w-full py-3 rounded-xl text-xs font-bold text-white transition shadow-sm hover:opacity-95"
                  style={{ background: theme.accent }}
                >
                  I Have Saved My Recovery Codes
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DISABLE 2FA MODAL */}
      {showDisable2faModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div
            className="relative w-full max-w-md rounded-3xl border p-6 md:p-8 shadow-2xl flex flex-col gap-5"
            style={{ background: theme.cardBg, borderColor: theme.border, color: theme.text }}
          >
            <button
              type="button"
              onClick={() => {
                setShowDisable2faModal(false);
                setDisablePassword('');
                setDisableError('');
              }}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
            >
              <MdClose size={22} />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <MdLock size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold" style={{ color: theme.text }}>
                  Disable Two-Factor Authentication
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Confirm account password to proceed
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-300 text-xs leading-relaxed">
              <strong>Warning:</strong> Disabling 2FA will remove the extra security check from your login and invalidate all active single-use recovery codes.
            </div>

            <form onSubmit={handleConfirmDisable2fa} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Account Password
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={disablePassword}
                  onChange={(e) => {
                    setDisablePassword(e.target.value);
                    setDisableError('');
                  }}
                  placeholder="Enter your current password"
                  className="w-full p-3 text-sm rounded-xl border outline-none focus:ring-2 focus:ring-red-500 transition-all"
                  style={{ background: theme.mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)', borderColor: theme.border, color: theme.text }}
                />
              </div>

              {disableError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs font-medium text-center">
                  {disableError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDisable2faModal(false);
                    setDisablePassword('');
                    setDisableError('');
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition"
                  style={{ color: theme.text }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={disableLoading || !disablePassword.trim()}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition disabled:opacity-50 flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  {disableLoading && (
                    <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  )}
                  <span>Disable 2FA</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const SideTab = ({ icon, label, active, onClick, theme }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    aria-current={active ? "page" : undefined}
    className={`settings-sidebar-tab ${active ? "settings-sidebar-tab-active" : ""} flex items-center gap-3 px-4 py-3 rounded-xl transition text-sm font-medium text-left cursor-pointer w-full hover:bg-black/5 dark:hover:bg-white/5`}
    style={{
      background: active ? (theme.mode === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)') : "transparent",
      color: active ? theme.accent : theme.text
    }}
  >
    <span className="settings-sidebar-icon shrink-0 flex items-center justify-center">
      {icon}
    </span>
    <span className="settings-sidebar-label truncate">{label}</span>
  </button>
);

const Section = ({ title, children, theme }) => (
  <div
    className="settings-section w-full min-w-0 p-5 md:p-6 rounded-2xl md:rounded-3xl border shadow-sm"
    style={{ background: theme.cardBg, borderColor: theme.border, color: theme.text }}
  >
    {title && (
      <h3 className="settings-section-title text-xl font-bold border-b pb-3 mb-4 flex items-center gap-2" style={{ borderColor: theme.border }}>
        {title}
      </h3>
    )}
    {children}
  </div>
);

const ToggleRow = ({ label, checked, onChange, theme, disabled = false }) => (
  <div className="flex items-center justify-between gap-3 py-3 min-w-0">
    <span className="text-sm font-medium min-w-0 flex-1 leading-snug" style={{ color: theme.text }}>{label}</span>
    <button
      type="button"
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`w-12 h-6 rounded-full p-1 transition-colors duration-300 outline-none flex items-center shrink-0 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${checked ? 'justify-end' : 'justify-start'}`}
      style={{ backgroundColor: checked ? theme.accent : 'rgba(156,163,175,0.4)' }}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-300 shrink-0" />
    </button>
  </div>
);

export default Settings;

