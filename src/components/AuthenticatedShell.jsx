import React, { useState, useEffect } from "react";
import { Routes, Route } from "react-router-dom";

import { useTheme } from "../context/ThemeContext";
import EmailDetails from "./EmailDetails";
import { useMail, MailProvider } from "../context/MailContext";
import { SocketProvider } from "../context/SocketContext";
import { NotificationPreferenceProvider } from "../context/NotificationPreferenceContext";
import { CasboxSearchProvider } from "../context/CasboxSearchContext";

import NavBar from "./NavBar";
import SideBar from "./SideBar";
import FloatingCompose from "./FloatingCompose";
import BitToolSidebar from "./BitToolSidebar";
import { StickyNote, NotesManager } from "./StickyNotes";
import ErrorBoundary from "./ErrorBoundary";
import { lazyRetry } from "../utils/lazyRetry";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";

const Inbox = lazyRetry(() => import("../pages/Inbox"), "Inbox");
const Starred = lazyRetry(() => import("../pages/Starred"), "Starred");
const Important = lazyRetry(() => import("../pages/Important"), "Important");
const Unread = lazyRetry(() => import("../pages/Unread"), "Unread");
const Draft = lazyRetry(() => import("../pages/Draft"), "Draft");
const Send = lazyRetry(() => import("../pages/Send"), "Send");
const Outbox = lazyRetry(() => import("../pages/Outbox"), "Outbox");
const Scheduled = lazyRetry(() => import("../pages/Scheduled"), "Scheduled");
const Spam = lazyRetry(() => import("../pages/Spam"), "Spam");
const Trash = lazyRetry(() => import("../pages/Trash"), "Trash");
const AllMail = lazyRetry(() => import("../pages/AllMail"), "AllMail");
const Archive = lazyRetry(() => import("../pages/Archive"), "Archive");
const Settings = lazyRetry(() => import("../pages/Settings"), "Settings");
const Groups = lazyRetry(() => import("../pages/Groups"), "Groups");
const ChatRoom = lazyRetry(() => import("../pages/ChatRoom"), "ChatRoom");
const GroupDetails = lazyRetry(() => import("../pages/GroupDetails"), "GroupDetails");
const Templates = lazyRetry(() => import("../pages/Templates"), "Templates");
const Snoozed = lazyRetry(() => import("../pages/Snoozed"), "Snoozed");
const Subscriptions = lazyRetry(() => import("../pages/Subscriptions"), "Subscriptions");
const Vault = lazyRetry(() => import("../pages/Vault"), "Vault");
const Casbox = lazyRetry(() => import("../pages/Casbox"), "Casbox");
const Support = lazyRetry(() => import("../pages/Support"), "Support");
const BulkMail = lazyRetry(() => import("../pages/BulkMail"), "BulkMail");
const Notification = lazyRetry(() => import("../pages/Notification"), "Notification");
const MailBackup = lazyRetry(() => import("../pages/MailBackup"), "MailBackup");
const MailBackupViewer = lazyRetry(() => import("../pages/MailBackupViewer"), "MailBackupViewer");
const AnalyticsApp = lazyRetry(() => import("./AnalyticsApp"), "AnalyticsApp");
const LabelManagement = lazyRetry(() => import("../pages/LabelManagement"), "LabelManagement");

const PageLoader = () => (
  <div className="flex items-center justify-center h-full min-h-[300px] w-full">
    <div className="animate-spin rounded-full h-8 w-8 border-2 border-gray-200 border-t-primary" style={{ borderTopColor: "#135bec" }} />
  </div>
);

const AppContent = () => {
  useKeyboardShortcuts();
  const { viewedSentEmail, closeViewSentMessage, openCompose } = useMail();
  const [searchQuery, setSearchQuery] = useState("");
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isBitToolSidebarOpen, setIsBitToolSidebarOpen] = useState(false);
  const { theme, backgroundImage } = useTheme();

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && isMobileSidebarOpen) {
        setIsMobileSidebarOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isMobileSidebarOpen) {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileSidebarOpen]);

  const [notes, setNotes] = useState(() => {
    try {
      const stored = localStorage.getItem("bnx_sticky_notes");
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });

  const [openNoteIds, setOpenNoteIds] = useState(() => {
    try {
      const stored = localStorage.getItem("bnx_open_note_ids");
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });

  const [showNotesManager, setShowNotesManager] = useState(false);

  useEffect(() => {
    localStorage.setItem("bnx_sticky_notes", JSON.stringify(notes));
  }, [notes]);

  useEffect(() => {
    localStorage.setItem("bnx_open_note_ids", JSON.stringify(openNoteIds));
  }, [openNoteIds]);

  const handleCreateNote = () => {
    const newNote = {
      id: "note_" + Date.now(),
      title: "New Note",
      content: "",
      color: "yellow",
      category: "Personal",
      type: "text",
      isMinimized: false
    };
    setNotes(prev => [newNote, ...prev]);
    setOpenNoteIds(prev => [...prev, newNote.id]);
  };

  const handleUpdateNote = (id, updates) => {
    setNotes(prev => prev.map(note => note.id === id ? { ...note, ...updates } : note));
  };

  const handleDeleteNote = (id) => {
    setNotes(prev => prev.filter(note => note.id !== id));
    setOpenNoteIds(prev => prev.filter(noteId => noteId !== id));
  };

  const handleOpenNote = (id) => {
    if (!openNoteIds.includes(id)) {
      setOpenNoteIds(prev => [...prev, id]);
    }
  };

  const handleCloseNote = (id) => {
    setOpenNoteIds(prev => prev.filter(noteId => noteId !== id));
  };

  const rootStyle = { backgroundColor: theme.bg };

  return (
    <div className="flex flex-col h-screen h-[100dvh] max-h-screen overflow-hidden relative" style={rootStyle}>
      {backgroundImage && (
        <>
          <div
            className="absolute inset-0 pointer-events-none z-0"
            style={{
              backgroundImage: `url(${backgroundImage})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundRepeat: "no-repeat",
              width: "100%",
              height: "100%",
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none z-0"
            style={{
              backgroundColor: theme.mode === "dark" ? "rgba(0, 0, 0, 0.25)" : "rgba(255, 255, 255, 0.12)",
              width: "100%",
              height: "100%",
            }}
          />
        </>
      )}
      <div className="relative z-[1] flex flex-col flex-1 min-h-0 h-full max-h-full overflow-hidden">
        <NavBar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          isDesktopSidebarOpen={isDesktopSidebarOpen}
          onToggleDesktopSidebar={() =>
            setIsDesktopSidebarOpen((v) => !v)
          }
          onOpenMenu={() => setIsMobileSidebarOpen(prev => !prev)}
          onToggleBitToolSidebar={() => setIsBitToolSidebarOpen(v => !v)}
          isBitToolSidebarOpen={isBitToolSidebarOpen}
          onOpenNotes={() => setShowNotesManager(v => !v)}
        />

        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          {isMobileSidebarOpen && (
            <div
              className="fixed inset-0 bg-black/40 z-[4999] md:hidden transition-opacity backdrop-blur-[1px]"
              onClick={() => setIsMobileSidebarOpen(false)}
              aria-label="Close menu backdrop"
            />
          )}

          <SideBar
            isDesktopOpen={isDesktopSidebarOpen}
            isMobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            onOpenNotes={() => setShowNotesManager(v => !v)}
          />

          <main
            className="main-content relative flex-1 min-h-0 overflow-hidden ml-1.5 md:ml-2.5 mr-1.5 md:mr-2.5 mb-1.5 md:mb-2 mt-1 flex flex-col rounded-2xl shadow-md border-0"
            style={{
              backgroundColor: backgroundImage
                ? (theme.mode === "dark" ? "rgba(31, 41, 55, 0.45)" : "rgba(255, 255, 255, 0.45)")
                : theme.cardBg,
              backdropFilter: "none",
              WebkitBackdropFilter: "none",
            }}
          >
            <ErrorBoundary>
              <React.Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<Inbox />} />
                  <Route path="/analytics" element={<AnalyticsApp />} />
                  <Route path="/inbox" element={<Inbox />} />
                  <Route path="/all-inbox" element={<Inbox />} />
                  <Route path="/starred" element={<Starred />} />
                  <Route path="/important" element={<Important />} />
                  <Route path="/unread" element={<Unread />} />
                  <Route path="/snoozed" element={<Snoozed />} />
                  <Route path="/draft" element={<Draft />} />
                  <Route path="/sent" element={<Send />} />
                  <Route path="/outbox" element={<Outbox />} />
                  <Route path="/scheduled" element={<Scheduled />} />
                  <Route path="/spam" element={<Spam />} />
                  <Route path="/bulk-mail" element={<BulkMail />} />
                  <Route path="/notifyhub" element={<Notification />} />
                  <Route path="/trash" element={<Trash />} />
                  <Route path="/archive" element={<Archive />} />
                  <Route path="/all-mail" element={<AllMail />} />
                  <Route path="/allmail" element={<AllMail />} />
                  <Route path="/templates" element={<Templates />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/settings/labels" element={<LabelManagement />} />
                  <Route path="/labels" element={<LabelManagement />} />
                  <Route path="/colab" element={<Groups />} />
                  <Route path="/colab/archived" element={<Groups />} />
                  <Route path="/colab/starred" element={<Groups />} />
                  <Route path="/colab/:id" element={<GroupDetails />} />
                  <Route path="/chat/:chatId" element={<ChatRoom />} />
                  <Route path="/label/:labelId" element={<AllMail />} />
                  <Route path="/subscriptions" element={<Subscriptions />} />
                  <Route path="/vault" element={<Vault />} />
                  <Route path="/casbox" element={<Casbox />} />
                  <Route path="/support" element={<Support />} />
                  <Route path="/mail-backup" element={<MailBackup />} />
                  <Route path="/mail-backup/:id" element={<MailBackupViewer />} />
                </Routes>
              </React.Suspense>
            </ErrorBoundary>

            {viewedSentEmail && (
              <div
                className="absolute inset-0 z-40 flex flex-col overflow-hidden bg-white dark:bg-[#0c1017] rounded-2xl"
                data-testid="undo-send-view-message"
              >
                <EmailDetails
                  email={viewedSentEmail}
                  onClose={closeViewSentMessage}
                  onBack={closeViewSentMessage}
                  onReply={(em) => {
                    closeViewSentMessage();
                    if (typeof openCompose === "function") {
                      openCompose({
                        replyTo: em?.to || "",
                        subject: em?.subject?.toLowerCase().startsWith("re:") ? em.subject : `Re: ${em?.subject || ""}`,
                        originalEmail: em,
                        mode: "mail",
                      });
                    }
                  }}
                  onForward={(em) => {
                    closeViewSentMessage();
                    if (typeof openCompose === "function") {
                      openCompose({
                        forward: true,
                        subject: em?.subject?.toLowerCase().startsWith("fwd:") ? em.subject : `Fwd: ${em?.subject || ""}`,
                        originalEmail: em,
                        mode: "mail",
                      });
                    }
                  }}
                />
              </div>
            )}
          </main>

          <BitToolSidebar
            isOpen={isBitToolSidebarOpen}
            onClose={() => setIsBitToolSidebarOpen(false)}
            notes={notes}
            openNoteIds={openNoteIds}
            onOpenNote={handleOpenNote}
            onCreateNote={handleCreateNote}
            onDeleteNote={handleDeleteNote}
          />

          {showNotesManager && (
            <div className="fixed inset-y-0 right-0 w-80 z-50 animate-slide-in shadow-2xl">
              <NotesManager
                notes={notes}
                openNoteIds={openNoteIds}
                onOpenNote={handleOpenNote}
                onCreateNote={handleCreateNote}
                onDeleteNote={handleDeleteNote}
                onClose={() => setShowNotesManager(false)}
              />
            </div>
          )}
        </div>
      </div>

      <div className="fixed inset-0 pointer-events-none z-[1000]">
        {notes.filter(note => openNoteIds.includes(note.id)).map((note, idx) => (
          <div key={note.id} className="pointer-events-auto">
            <StickyNote
              note={note}
              index={idx}
              onUpdate={handleUpdateNote}
              onDelete={handleDeleteNote}
              onClose={handleCloseNote}
            />
          </div>
        ))}
      </div>

      <FloatingCompose />
    </div>
  );
};

const AuthenticatedShell = () => (
  <NotificationPreferenceProvider>
    <MailProvider>
      <SocketProvider>
        <CasboxSearchProvider>
          <AppContent />
        </CasboxSearchProvider>
      </SocketProvider>
    </MailProvider>
  </NotificationPreferenceProvider>
);

export default AuthenticatedShell;

