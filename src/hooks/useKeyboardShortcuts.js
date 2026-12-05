import { useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useMail } from "../context/MailContext";

/**
 * Global Keyboard Shortcuts for BNXmail.
 *
 * 1. Mail Navigation (Sequential):
 *   Ctrl + G, then I -> Navigate to Inbox (/inbox)
 *   Ctrl + G, then S -> Navigate to Sent (/sent)
 *   Ctrl + G, then D -> Navigate to Drafts (/draft)
 *   Ctrl + G, then T -> Navigate to Starred (/starred)
 *   Ctrl + G, then T, then R -> Navigate to Trash (/trash)
 *
 * 2. Email Actions:
 *   Alt + Shift + C -> Open Compose window (single window protected)
 *   Alt + Shift + R -> Reply to currently selected/open email
 *   Alt + Shift + F -> Forward currently selected/open email
 *   Ctrl + / -> Focus main search input
 *   Ctrl + E -> Archive selected/open email
 *   Ctrl + Delete -> Move selected email to Trash
 *
 * 3. General:
 *   Esc -> Close active popup / modal / compose window (never navigates away from page)
 *   ? -> Open Keyboard Shortcuts help panel in Settings
 */
export function useKeyboardShortcuts() {
  const navigate = useNavigate();
  const location = useLocation();
  const { openCompose, closeCompose, isComposeOpen } = useMail();

  const chordRef = useRef(null);
  const chordTimerRef = useRef(null);

  // Refs prevent re-registering global window listeners on route or state changes
  const navigateRef = useRef(navigate);
  const locationRef = useRef(location);
  const openComposeRef = useRef(openCompose);
  const closeComposeRef = useRef(closeCompose);
  const isComposeOpenRef = useRef(isComposeOpen);

  useEffect(() => {
    navigateRef.current = navigate;
    locationRef.current = location;
    openComposeRef.current = openCompose;
    closeComposeRef.current = closeCompose;
    isComposeOpenRef.current = isComposeOpen;
  }, [navigate, location, openCompose, closeCompose, isComposeOpen]);

  useEffect(() => {
    const isEditingText = (event) => {
      const target = event.target;
      if (!target) return false;
      const tagName = target.tagName;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tagName)) return true;
      if (
        target.isContentEditable ||
        target.closest?.('[contenteditable="true"], .ql-editor, .public-DraftEditor-content, input, textarea, select')
      ) {
        return true;
      }
      return false;
    };

    const dispatchShortcutAction = (action) => {
      const detail = { action, handled: false };
      window.dispatchEvent(
        new CustomEvent("bnx-shortcut-action", {
          detail,
          cancelable: true
        })
      );
      return detail.handled;
    };

    const handleKeyDown = (event) => {
      const isCtrlOrMeta = event.ctrlKey || event.metaKey;
      const isEditing = isEditingText(event);
      const rawKey = event.key;
      const lowerKey = rawKey?.toLowerCase();
      const code = event.code;

      // Never intercept browser DevTools (Ctrl + Shift + I) or hard refresh (Ctrl + Shift + R)
      if (isCtrlOrMeta && event.shiftKey) {
        if (chordRef.current) {
          chordRef.current = null;
          clearTimeout(chordTimerRef.current);
        }
        return;
      }

      // 1. GENERAL SHORTCUT: ESCAPE
      // Closes only active chord, Compose window, or active popup/email view — never triggers browser/page navigation
      if (rawKey === "Escape") {
        if (event.defaultPrevented) return;

        if (chordRef.current) {
          chordRef.current = null;
          clearTimeout(chordTimerRef.current);
          return;
        }

        if (isComposeOpenRef.current) {
          event.preventDefault();
          closeComposeRef.current?.();
          return;
        }

        if (isEditing) {
          event.target?.blur();
          return;
        }

        // Only close an open email detail or bulk selection within the current view; never navigate away
        dispatchShortcutAction("back");
        return;
      }

      // 2. SEARCH FOCUS: Ctrl + / (works even when outside search, or when not in Compose/input)
      if (isCtrlOrMeta && !event.shiftKey && !event.altKey && (rawKey === "/" || code === "Slash")) {
        if (event.repeat) return;
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("bnx-focus-search"));
        const searchInput =
          document.getElementById("mail-search-input") ||
          document.getElementById("mobile-mail-search-input") ||
          document.querySelector('input[type="search"]');
        if (searchInput) {
          searchInput.focus();
          searchInput.select?.();
        }
        return;
      }

      // 3. ALT + SHIFT + C / R / F (non-browser-reserved shortcuts)
      if (event.altKey && event.shiftKey && !isCtrlOrMeta) {
        // COMPOSE NEW EMAIL: Alt + Shift + C
        if (lowerKey === "c" || code === "KeyC") {
          event.preventDefault();
          if (event.repeat) return;
          // Prevent opening duplicate Compose windows or resetting existing draft
          if (isComposeOpenRef.current) {
            return;
          }
          openComposeRef.current?.({ mode: "mail" });
          return;
        }

        // REPLY TO EMAIL: Alt + Shift + R
        if (lowerKey === "r" || code === "KeyR") {
          if (event.repeat) return;
          const handled = dispatchShortcutAction("reply");
          if (handled) {
            event.preventDefault();
          }
          return;
        }

        // FORWARD EMAIL: Alt + Shift + F
        if (lowerKey === "f" || code === "KeyF") {
          if (event.repeat) return;
          const handled = dispatchShortcutAction("forward");
          if (handled) {
            event.preventDefault();
          }
          return;
        }
      }

      // If user is editing text in any input, textarea, search box, or message composer, do not intercept remaining shortcuts
      if (isEditing) {
        if (chordRef.current) {
          chordRef.current = null;
          clearTimeout(chordTimerRef.current);
        }
        return;
      }

      // Plain / when not editing focuses search
      if (!isCtrlOrMeta && !event.shiftKey && !event.altKey && rawKey === "/") {
        if (event.repeat) return;
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("bnx-focus-search"));
        const searchInput =
          document.getElementById("mail-search-input") ||
          document.getElementById("mobile-mail-search-input") ||
          document.querySelector('input[type="search"]');
        if (searchInput) {
          searchInput.focus();
          searchInput.select?.();
        }
        return;
      }

      // 4. HELP: ? (or Shift + /) when not typing in an input
      if (!isCtrlOrMeta && !event.altKey && (rawKey === "?" || (event.shiftKey && rawKey === "/"))) {
        event.preventDefault();
        if (locationRef.current?.pathname === "/settings") {
          window.dispatchEvent(new CustomEvent("bnx-open-shortcuts-tab"));
        } else {
          navigateRef.current?.("/settings", { state: { tab: "shortcuts" } });
        }
        return;
      }

      // 5. SEQUENTIAL MAIL NAVIGATION: Ctrl + G, then ...
      if (chordRef.current === "ctrl_g") {
        clearTimeout(chordTimerRef.current);

        if (!event.shiftKey && !event.altKey && lowerKey === "i") {
          event.preventDefault();
          chordRef.current = null;
          navigateRef.current?.("/inbox");
          return;
        } else if (!event.shiftKey && !event.altKey && lowerKey === "s") {
          event.preventDefault();
          chordRef.current = null;
          navigateRef.current?.("/sent");
          return;
        } else if (!event.shiftKey && !event.altKey && lowerKey === "d") {
          event.preventDefault();
          chordRef.current = null;
          navigateRef.current?.("/draft");
          return;
        } else if (!event.shiftKey && !event.altKey && lowerKey === "t") {
          event.preventDefault();
          chordRef.current = "ctrl_g_t";
          chordTimerRef.current = setTimeout(() => {
            chordRef.current = null;
            navigateRef.current?.("/starred");
          }, 700);
          return;
        } else if (!event.shiftKey && !event.altKey && (lowerKey === "r" || lowerKey === "x")) {
          event.preventDefault();
          chordRef.current = null;
          navigateRef.current?.("/trash");
          return;
        }

        chordRef.current = null;
      } else if (chordRef.current === "ctrl_g_t") {
        clearTimeout(chordTimerRef.current);
        chordRef.current = null;

        if (!event.shiftKey && !event.altKey && lowerKey === "r") {
          event.preventDefault();
          navigateRef.current?.("/trash");
          return;
        } else {
          navigateRef.current?.("/starred");
        }
      }

      // Initiating sequential navigation: Ctrl + G (or G when not editing text)
      if (
        (isCtrlOrMeta && !event.shiftKey && !event.altKey && lowerKey === "g") ||
        (!isCtrlOrMeta && !event.shiftKey && !event.altKey && lowerKey === "g")
      ) {
        event.preventDefault();
        clearTimeout(chordTimerRef.current);
        chordRef.current = "ctrl_g";
        chordTimerRef.current = setTimeout(() => {
          chordRef.current = null;
        }, 1500);
        return;
      }

      // 6. ADDITIONAL EMAIL ACTIONS
      // ARCHIVE: Ctrl + E (or plain E when not editing)
      if (
        (isCtrlOrMeta && !event.shiftKey && !event.altKey && lowerKey === "e") ||
        (!isCtrlOrMeta && !event.shiftKey && !event.altKey && lowerKey === "e")
      ) {
        if (event.repeat) return;
        const handled = dispatchShortcutAction("archive");
        if (handled) {
          event.preventDefault();
        }
        return;
      }

      // DELETE: Ctrl + Delete (or plain Delete / # when not editing)
      if (
        (isCtrlOrMeta && !event.shiftKey && !event.altKey && (rawKey === "Delete" || code === "Delete")) ||
        (!isCtrlOrMeta && !event.altKey && (rawKey === "Delete" || rawKey === "#" || (event.shiftKey && rawKey === "3")))
      ) {
        if (event.repeat) return;
        const handled = dispatchShortcutAction("delete");
        if (handled) {
          event.preventDefault();
        }
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(chordTimerRef.current);
    };
  }, []);
}

export default useKeyboardShortcuts;
