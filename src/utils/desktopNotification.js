import { getEmailPreviewSnippet } from "./htmlUtils.js";

/**
 * Checks whether the browser supports the native Notification API.
 */
export const isNotificationSupported = () => {
  return typeof window !== "undefined" && "Notification" in window;
};

/**
 * Returns the current Notification permission state:
 * 'granted' | 'denied' | 'default' | 'unsupported'
 */
export const getNotificationPermission = () => {
  if (!isNotificationSupported()) return "unsupported";
  return window.Notification.permission || "default";
};

/**
 * Requests browser notification permission via the native Notification API.
 */
export const requestDesktopNotificationPermission = async () => {
  if (!isNotificationSupported()) return "unsupported";
  try {
    const result = await window.Notification.requestPermission();
    return result || getNotificationPermission();
  } catch (err) {
    console.warn("Notification permission request failed:", err);
    return getNotificationPermission();
  }
};

/**
 * Determines whether an email was sent by the currently logged-in user.
 */
export const isEmailFromCurrentUser = (email, currentUserEmail) => {
  if (!email || !currentUserEmail) return false;
  const userLower = String(currentUserEmail).trim().toLowerCase();
  if (!userLower) return false;

  if (email.isSelfSent) return true;
  if (String(email.folderName || "").toUpperCase() === "SENT") return true;

  const senderRaw = String(email.senderEmail || email.from || "").trim().toLowerCase();
  if (!senderRaw) return false;

  // Match exact email or `<email>` inside "Name <email>"
  const bracketMatch = senderRaw.match(/<([^>]+)>/);
  const extractedSender = (bracketMatch ? bracketMatch[1] : senderRaw).trim();
  return extractedSender === userLower;
};

/**
 * Extracts sender display name/email, subject, and short preview for a desktop notification.
 */
export const formatDesktopNotificationContent = (email) => {
  const senderName = (email?.senderName || email?.fromName || "").trim();
  const rawFrom = String(email?.from || email?.senderEmail || "").trim();

  let displaySender = senderName;
  if (!displaySender && rawFrom) {
    const nameMatch = rawFrom.match(/^([^<]+)<[^>]+>$/);
    displaySender = nameMatch ? nameMatch[1].replace(/["']/g, "").trim() : rawFrom;
  }
  if (!displaySender) {
    displaySender = "New Email";
  }

  const subject = (email?.subject || "").trim() || "(No Subject)";
  const rawSnippet = getEmailPreviewSnippet(email);
  const shortPreview =
    rawSnippet.length > 110 ? `${rawSnippet.slice(0, 107).trimEnd()}...` : rawSnippet;

  const body = shortPreview ? `${subject}\n${shortPreview}` : subject;
  const uid = email?.uid ?? email?.id ?? null;
  const tag = uid !== null && uid !== undefined ? `bnx-mail-${uid}` : `bnx-mail-${Date.now()}`;

  return {
    title: displaySender,
    body,
    uid,
    tag,
  };
};

/**
 * Displays a native browser desktop notification for a newly received email.
 * Returns the Notification instance if shown, or null if skipped.
 */
export const showNewEmailDesktopNotification = (email, currentUserEmail) => {
  if (!email || !isNotificationSupported()) return null;
  if (window.Notification.permission !== "granted") return null;
  if (email.isRead === true || email.read === true) return null;
  if (isEmailFromCurrentUser(email, currentUserEmail)) return null;

  const { title, body, uid, tag } = formatDesktopNotificationContent(email);

  try {
    const notification = new window.Notification(title, {
      body,
      icon: "/bnx-remove-2.png",
      tag,
    });

    notification.onclick = () => {
      try {
        window.focus();
        if (uid !== null && uid !== undefined) {
          if (window.location.pathname === "/inbox") {
            window.dispatchEvent(
              new CustomEvent("bnx-open-email", {
                detail: { uid, email },
              })
            );
          } else {
            window.dispatchEvent(
              new CustomEvent("bnx-navigate-to-email", {
                detail: { uid, email },
              })
            );
          }
        }
      } finally {
        notification.close();
      }
    };

    return notification;
  } catch (err) {
    console.warn("Failed to display desktop notification:", err);
    return null;
  }
};
