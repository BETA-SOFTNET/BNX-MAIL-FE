import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Mail,
  ShieldCheck,
  Inbox,
  Search,
  Paperclip,
  ShieldAlert,
  Clock,
  HardDrive,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Lock,
  Layers,
  Menu,
  X,
  Star,
  Send,
  FileText,
  Trash2,
  FolderKanban,
  RefreshCw,
  Users,
  Building2,
  UserCheck,
  Globe,
  EyeOff,
  KeyRound,
  LayoutGrid,
  ChevronDown,
  SpellCheck,
  Wand2,
  Undo2,
  CheckSquare,
  PenSquare,
  ExternalLink,
  FileSignature,
  Activity,
  CalendarClock,
} from "lucide-react";
import logo from "../assets/bnx-remove.png";
import betaLogo from "../assets/beta-logo.png";

const FEATURES = [
  {
    icon: Inbox,
    title: "Smart Inbox Management",
    description:
      "Organize incoming messages with unread counters, quick actions, and clean thread views.",
  },
  {
    icon: RefreshCw,
    title: "Real-Time Email Synchronization",
    description:
      "Keep your folders, read states, and incoming emails updated automatically across views.",
  },
  {
    icon: ShieldAlert,
    title: "Spam Management",
    description:
      "Isolate unwanted messages in Spam, report suspicious senders, or clear clutter anytime.",
  },
  {
    icon: FolderKanban,
    title: "Email Organization",
    description:
      "Manage Inbox, Sent, Drafts, Archive, Important, Custom Labels, and Trash in one place.",
  },
  {
    icon: Star,
    title: "Starred Emails",
    description:
      "Flag priority conversations from any folder so important emails are always easy to find.",
  },
  {
    icon: Clock,
    title: "Snooze Emails",
    description:
      "Temporarily pause emails and bring them back to your Inbox when you are ready to act.",
  },
  {
    icon: Paperclip,
    title: "Email Attachments",
    description:
      "Attach, preview, and download documents and images across Compose, Reply, and Forward.",
  },
  {
    icon: FileSignature,
    title: "Email Signatures",
    description:
      "Design formatted signatures in Settings and insert your default signature automatically.",
  },
  {
    icon: Sparkles,
    title: "Smart Compose",
    description:
      "Write faster with contextual phrase completion suggestions directly inside the editor.",
  },
  {
    icon: SpellCheck,
    title: "Grammar & Spelling Assistance",
    description:
      "Catch grammar and spelling mistakes as you type with built-in composing preferences.",
  },
  {
    icon: HardDrive,
    title: "Storage Management",
    description:
      "Track mailbox storage usage in real time and manage space from Storage Management.",
  },
  {
    icon: CheckSquare,
    title: "Bulk Email Actions",
    description:
      "Select multiple messages to mark read, archive, star, label, or move to Trash together.",
  },
];

const PERSONAL_POINTS = [
  "Personal communication with a clean, distraction-free inbox",
  "Simple inbox management across Inbox, Sent, Drafts, and Starred",
  "Organized emails with custom labels, snooze, and instant search",
  "Easy access to attachments, signatures, and storage tracking",
];

const BUSINESS_POINTS = [
  "Business account management with dedicated organization onboarding",
  "Child account management for supervised or linked accounts",
  "Multiple mailbox support with fast in-app account switching",
  "Centralized email administration and custom domain verification",
  "Professional communication paired with Cashbox collaboration",
];

const SECURITY_CARDS = [
  {
    icon: KeyRound,
    title: "Secure Authentication",
    description:
      "Authenticated sign-in with strong password rules and guided password setup.",
  },
  {
    icon: Activity,
    title: "Active Session & IP Logs",
    description:
      "Review active browser sessions and recent login activity from Security & Recovery.",
  },
  {
    icon: ShieldAlert,
    title: "Spam Isolation & Reporting",
    description:
      "Keep unwanted mail separated in Spam with one-click reporting and unsubscribe tools.",
  },
  {
    icon: Globe,
    title: "Domain Verification",
    description:
      "Verify organization domains so business mailboxes operate under authorized domains.",
  },
  {
    icon: Lock,
    title: "Password & Recovery Controls",
    description:
      "Update passwords with strength validation and recover access via Forgot Password.",
  },
  {
    icon: EyeOff,
    title: "Privacy-Focused Workspace",
    description:
      "A clean webmail environment designed for focused personal and business communication.",
  },
];

const PRODUCTIVITY_TOOLS = [
  {
    icon: Sparkles,
    title: "Smart Compose",
    description:
      "Accept natural inline writing suggestions with Tab while drafting emails.",
  },
  {
    icon: SpellCheck,
    title: "Grammar Assistance",
    description:
      "Spot grammatical issues in your draft and apply corrections in one click.",
  },
  {
    icon: CheckCircle2,
    title: "Spelling Check",
    description:
      "Keep outgoing messages accurate with toggleable spelling checks in Settings.",
  },
  {
    icon: Wand2,
    title: "Auto Correction",
    description:
      "Automatically clean up common typos as you compose in the rich-text editor.",
  },
  {
    icon: FileSignature,
    title: "Email Signatures",
    description:
      "Automatically include your formatted default signature in Compose, Reply, and Forward.",
  },
  {
    icon: Undo2,
    title: "Undo Send",
    description:
      "Cancel a sent email within your configured Undo Send delay window.",
  },
  {
    icon: Search,
    title: "Email Search",
    description:
      "Filter across senders, subjects, and date ranges instantly from the top search bar.",
  },
  {
    icon: Paperclip,
    title: "Attachment Management",
    description:
      "Upload, preview, and forward files seamlessly without leaving your compose window.",
  },
];

const WHY_CHOOSE_ITEMS = [
  {
    icon: LayoutGrid,
    title: "User-Friendly Interface",
    description:
      "An intuitive layout that makes reading, composing, and organizing email effortless from day one.",
  },
  {
    icon: Inbox,
    title: "Efficient Email Management",
    description:
      "Fast folder navigation, pagination, and bulk actions keep high-volume inboxes under control.",
  },
  {
    icon: Users,
    title: "Personal and Business Support",
    description:
      "Dedicated signup and mailbox flows for Personal, Child, and Business accounts.",
  },
  {
    icon: Sparkles,
    title: "Productivity Tools",
    description:
      "Smart Compose, Grammar Assistance, Signatures, Scheduling, and Undo Send built right in.",
  },
  {
    icon: Layers,
    title: "Organized Communication",
    description:
      "Labels, Starred, Snoozed, Archive, and Cashbox messaging keep every conversation structured.",
  },
  {
    icon: HardDrive,
    title: "Storage Monitoring",
    description:
      "Clear sidebar storage indicators and Storage Management tools help you track mailbox capacity.",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "Step 1",
    icon: UserCheck,
    title: "Access Your Account",
    description:
      "Sign in with your BNX Mail credentials or register a Personal, Child, or Business account.",
  },
  {
    step: "Step 2",
    icon: Mail,
    title: "Manage Your Emails",
    description:
      "Send, receive, star, snooze, search, and organize messages with attachments and signatures.",
  },
  {
    step: "Step 3",
    icon: Layers,
    title: "Stay Connected",
    description:
      "Switch between Mail and Cashbox, monitor active sessions, and manage your mailbox from any device.",
  },
];

const FAQ_ITEMS = [
  {
    question: "What is BNX Mail?",
    answer:
      "BNX Mail is a modern webmail and communication platform providing organized email folders, writing assistance, attachment management, storage monitoring, and integrated Cashbox messaging for individuals and businesses.",
  },
  {
    question: "How do I create an account?",
    answer:
      "Click 'Get Started' to open the account selection page, choose Personal, Child, or Business, complete mobile verification, pick your @bnxmail.com address, and set your password.",
  },
  {
    question: "What is the difference between Personal and Business Accounts?",
    answer:
      "Personal accounts are tailored for individual everyday email, while Business accounts support organization details, custom domain verification, multi-mailbox switching, and team collaboration.",
  },
  {
    question: "How do I manage my emails?",
    answer:
      "Use the sidebar folders (Inbox, Sent, Drafts, Starred, Snoozed, Important, Archive, Spam, Trash), custom labels, bulk selection actions, and the top search bar with date filtering.",
  },
  {
    question: "How can I manage email storage?",
    answer:
      "Your used storage is always visible in the sidebar. Open Storage Management to inspect usage and free up space by deleting unwanted emails or large attachments.",
  },
  {
    question: "Does BNX Mail support attachments?",
    answer:
      "Yes. You can attach images and documents in Compose, Reply, and Forward, preview attachments inline, and download files directly from any email.",
  },
  {
    question: "How can I configure an email signature?",
    answer:
      "Open Settings → General & Composing → Email Signatures, create and format your signature, and mark it as Default so it automatically appears in your Compose window.",
  },
  {
    question: "How can I recover my account?",
    answer:
      "Click 'Forgot Password' on the Sign In page to verify your account and set a new password securely.",
  },
];

const SHOWCASE_FOLDERS = [
  { id: "inbox", label: "Inbox", icon: Inbox, badge: "12" },
  { id: "starred", label: "Starred", icon: Star, badge: "4" },
  { id: "snoozed", label: "Snoozed", icon: Clock, badge: "2" },
  { id: "sent", label: "Sent", icon: Send, badge: "" },
  { id: "drafts", label: "Drafts", icon: FileText, badge: "1" },
  { id: "spam", label: "Spam", icon: ShieldAlert, badge: "" },
  { id: "trash", label: "Trash", icon: Trash2, badge: "" },
];

const Landing = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showcaseView, setShowcaseView] = useState("inbox"); // 'inbox' | 'reading' | 'compose'
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  useEffect(() => {
    const rootEl = document.documentElement;
    rootEl.classList.add("bnx-landing-scroll");
    return () => {
      rootEl.classList.remove("bnx-landing-scroll");
    };
  }, []);

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 selection:bg-blue-100 selection:text-blue-900">
      {/* 1. NAVIGATION BAR */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-blue-100/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <a
              href="https://beta-softnet.com/"
              target="_blank"
              rel="noopener noreferrer"
              title="Visit BETA Website"
              aria-label="BETA Website"
              className="flex items-center shrink-0 group"
            >
              <img
                src={betaLogo}
                alt="BETA"
                className="h-7 sm:h-8 w-auto object-contain transition-transform duration-200 group-hover:scale-105"
              />
            </a>

            <span className="h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />

            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("home");
              }}
              className="flex items-center gap-2.5 group shrink-0"
            >
              <img
                src={logo}
                alt="BNX Mail"
                className="h-9 w-auto object-contain transition-transform duration-200 group-hover:scale-105"
              />
              <span className="text-xl font-extrabold tracking-tight text-slate-900">
                BNX<span className="text-[#135bec]">mail</span>
              </span>
            </a>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden xl:flex items-center gap-6 text-sm font-medium text-slate-600">
            {[
              { id: "home", label: "Home" },
              { id: "features", label: "Features" },
              { id: "personal-email", label: "Personal Email" },
              { id: "business-email", label: "Business Email" },
              { id: "security", label: "Security" },
              { id: "about", label: "About Us" },
              { id: "contact", label: "Contact Us" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="hover:text-[#135bec] transition-colors cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:text-[#135bec] hover:bg-blue-50/70 transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <Link
              to="/signup/selection"
              className="px-5 py-2.5 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 hover:shadow-md transition-all"
            >
              Get Started
            </Link>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="xl:hidden p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-[#135bec] transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-blue-100 bg-white px-4 py-4 space-y-1.5 shadow-lg">
            {[
              { id: "home", label: "Home" },
              { id: "features", label: "Features" },
              { id: "personal-email", label: "Personal Email" },
              { id: "business-email", label: "Business Email" },
              { id: "security", label: "Security" },
              { id: "about", label: "About Us" },
              { id: "contact", label: "Contact Us" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-[#135bec]"
              >
                {item.label}
              </button>
            ))}
            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="w-full py-2.5 rounded-xl border border-blue-200 text-[#135bec] text-sm font-semibold"
              >
                Sign In
              </button>
              <Link
                to="/signup/selection"
                className="w-full py-2.5 text-center rounded-xl bg-[#135bec] text-white text-sm font-semibold"
              >
                Get Started
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 2. HERO SECTION (Zoho Mail-inspired centered editorial header + large product showcase) */}
        <section
          id="home"
          className="scroll-mt-20 bg-gradient-to-b from-[#f4f8ff] via-[#fafcff] to-white pt-14 pb-16 sm:pt-20 sm:pb-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mx-auto text-center space-y-6 animate-fade-in">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-blue-200/80 text-[#135bec] text-xs font-semibold shadow-xs">
                <ShieldCheck size={14} />
                <span>Personal & Business Email Platform</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-slate-900 leading-[1.12]">
                Smarter Communication.{" "}
                <span className="text-[#135bec]">Simpler Collaboration.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
                Experience a smarter way to manage your emails with BNX Mail. Simplify
                communication, organize your inbox, and improve productivity with an intuitive
                email platform designed for personal and business use.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => navigate("/signup/selection")}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white font-semibold text-sm shadow-lg shadow-blue-600/20 hover:shadow-xl hover:-translate-y-0.5 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection("features")}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-white hover:bg-blue-50/70 text-slate-700 hover:text-[#135bec] font-semibold text-sm border border-blue-200 transition-all cursor-pointer"
                >
                  Explore Features
                </button>
              </div>
            </div>

            {/* 3. EMAIL DASHBOARD SHOWCASE */}
            <div id="showcase" className="mt-12 sm:mt-16 max-w-6xl mx-auto">
              <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
                {[
                  { id: "inbox", label: "Inbox & Folders" },
                  { id: "reading", label: "Email Reading Interface" },
                  { id: "compose", label: "Compose Email" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setShowcaseView(tab.id)}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      showcaseView === tab.id
                        ? "bg-[#135bec] text-white shadow-sm"
                        : "bg-white text-slate-600 border border-blue-100 hover:border-blue-300 hover:text-[#135bec]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-blue-200/80 bg-white shadow-2xl shadow-blue-900/10 overflow-hidden transition-transform duration-300 hover:-translate-y-0.5">
                {/* Real BNX Mail Navbar Bar */}
                <div className="bg-[#195bac] text-white px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img src={logo} alt="BNX Mail" className="h-6 w-auto object-contain" />
                    <span className="font-bold text-sm sm:text-base tracking-tight">BNXmail</span>
                    <span className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white text-[#195bac] text-xs font-semibold">
                      <PenSquare size={12} />
                      Compose
                    </span>
                  </div>
                  <div className="hidden md:flex items-center bg-white/15 rounded-full p-0.5 text-xs">
                    <span className="px-4 py-1 rounded-full bg-white text-[#195bac] font-semibold">
                      Mail
                    </span>
                    <span className="px-4 py-1 text-white/90 font-medium">Cashbox</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs">
                    <Search size={15} className="text-white/90" />
                    <span className="px-3 py-1 rounded-full bg-white/15 font-medium">
                      user@bnxmail.com
                    </span>
                  </div>
                </div>

                {/* App Shell Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[390px] bg-[#f8faff]">
                  {/* Sidebar */}
                  <aside className="lg:col-span-3 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-1">
                      {SHOWCASE_FOLDERS.map((folder) => {
                        const Icon = folder.icon;
                        const active = folder.id === "inbox";
                        return (
                          <div
                            key={folder.id}
                            className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium ${
                              active
                                ? "bg-blue-50 text-[#135bec] font-semibold"
                                : "text-slate-600"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Icon size={15} />
                              <span>{folder.label}</span>
                            </div>
                            {folder.badge && (
                              <span
                                className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                                  active ? "bg-[#135bec] text-white" : "text-slate-400"
                                }`}
                              >
                                {folder.badge}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Storage Management Widget */}
                    <div className="p-3.5 rounded-xl bg-[#f4f8ff] border border-blue-100 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span className="flex items-center gap-1.5">
                          <HardDrive size={14} className="text-[#135bec]" />
                          Storage
                        </span>
                        <span className="text-[#135bec]">24%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-blue-100 overflow-hidden">
                        <div className="h-full w-1/4 rounded-full bg-[#135bec]" />
                      </div>
                      <p className="text-[11px] text-slate-500">240 MB of 1 GB used</p>
                    </div>
                  </aside>

                  {/* Main View */}
                  <div className="lg:col-span-9 p-4 sm:p-6">
                    {showcaseView === "inbox" && (
                      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-800">Inbox</span>
                          <span className="text-xs text-slate-400">Showing 1 to 4 of 12 emails</span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {[
                            {
                              sender: "BNX Mail Team",
                              subject: "Welcome to BNX Mail!",
                              snippet: "Your mailbox is ready to use. Stay connected and organized.",
                              time: "11:45 AM",
                              unread: true,
                              starred: true,
                            },
                            {
                              sender: "alex.morgan@bnxmail.com",
                              subject: "Q4 Project Proposal & Timeline",
                              snippet: "Attached the updated specification for Monday's review.",
                              time: "10:15 AM",
                              unread: true,
                              hasAttachment: true,
                            },
                            {
                              sender: "notifications@bnxmail.com",
                              subject: "New Login Activity Summary",
                              snippet: "Review your active browser sessions in Security & Recovery.",
                              time: "Yesterday",
                              unread: false,
                            },
                            {
                              sender: "team@bnxmail.com",
                              subject: "Weekly Collaboration Notes",
                              snippet: "Shared notes and Cashbox updates for the product team.",
                              time: "Dec 26",
                              unread: false,
                              starred: true,
                            },
                          ].map((row) => (
                            <div
                              key={row.subject}
                              className={`px-4 py-3 flex items-center justify-between gap-4 ${
                                row.unread ? "bg-blue-50/35" : "bg-white"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <Star
                                  size={15}
                                  className={
                                    row.starred
                                      ? "text-amber-400 fill-amber-400 shrink-0"
                                      : "text-slate-300 shrink-0"
                                  }
                                />
                                <span
                                  className={`text-xs sm:text-sm truncate w-32 sm:w-44 shrink-0 ${
                                    row.unread ? "font-bold text-slate-900" : "font-medium text-slate-700"
                                  }`}
                                >
                                  {row.sender}
                                </span>
                                <span className="text-xs sm:text-sm text-slate-600 truncate">
                                  <strong className="font-semibold text-slate-800">{row.subject}</strong>{" "}
                                  — {row.snippet}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {row.hasAttachment && <Paperclip size={13} className="text-slate-400" />}
                                <span className="text-[11px] text-slate-400">{row.time}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {showcaseView === "reading" && (
                      <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                          <div>
                            <h3 className="text-base font-bold text-slate-900">
                              Q4 Project Proposal & Timeline
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              From: alex.morgan@bnxmail.com • To: me
                            </p>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="px-3 py-1 rounded-lg bg-blue-50 text-[#135bec] font-semibold">
                              Reply
                            </span>
                            <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                              Forward
                            </span>
                            <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                              Snooze
                            </span>
                          </div>
                        </div>
                        <div className="text-sm text-slate-700 space-y-2 leading-relaxed">
                          <p>Hi Team,</p>
                          <p>
                            Please find the updated Q4 project proposal attached. You can preview
                            or download the document directly from this email.
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f4f8ff] border border-blue-100 text-xs text-slate-700">
                          <Paperclip size={14} className="text-[#135bec]" />
                          <span className="font-medium">Q4_Proposal.pdf</span>
                          <span className="text-slate-400">(1.2 MB)</span>
                        </div>
                      </div>
                    )}

                    {showcaseView === "compose" && (
                      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                        <div className="bg-[#195bac] text-white px-4 py-2.5 flex items-center justify-between text-xs font-semibold">
                          <span>New Message</span>
                          <span className="text-blue-100">Smart Compose & Signature Ready</span>
                        </div>
                        <div className="p-4 space-y-3 text-xs sm:text-sm">
                          <div className="pb-2 border-b border-slate-100 text-slate-600">
                            <span className="font-semibold text-slate-400 mr-2">To:</span>
                            team@bnxmail.com
                          </div>
                          <div className="pb-2 border-b border-slate-100 text-slate-800 font-medium">
                            <span className="font-semibold text-slate-400 mr-2">Subject:</span>
                            Weekly Sync & Updates
                          </div>
                          <div className="space-y-2 text-slate-700 leading-relaxed min-h-[100px]">
                            <p>
                              Thank you for your{" "}
                              <span className="text-slate-400 italic">
                                prompt response. (Tab to accept)
                              </span>
                            </p>
                            <div className="pt-3 text-xs text-slate-500 border-t border-dashed border-slate-200">
                              <p className="font-semibold text-slate-700">Alex Morgan</p>
                              <p>alex.morgan@bnxmail.com • BNX Mail</p>
                            </div>
                          </div>
                          <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                            <div className="flex items-center gap-2">
                              <span className="px-4 py-1.5 rounded-lg bg-[#135bec] text-white text-xs font-semibold inline-flex items-center gap-1.5">
                                <Send size={12} />
                                Send Email
                              </span>
                              <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1">
                                <CalendarClock size={12} />
                                Schedule
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              <Paperclip size={13} />
                              Attach files
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. FEATURES SECTION */}
        <section id="features" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Features
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Everything You Need in One Email Platform
              </h2>
              <p className="text-slate-600 text-base">
                Practical capabilities built to keep your inbox organized, responsive, and easy to manage.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="group p-6 rounded-2xl bg-white border border-blue-100/80 hover:border-blue-300 shadow-xs hover:shadow-lg hover:shadow-blue-900/5 hover:-translate-y-1 transition-all duration-200"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#f4f8ff] group-hover:bg-[#135bec] text-[#135bec] group-hover:text-white flex items-center justify-center mb-4 transition-colors duration-200">
                      <Icon size={20} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">{feature.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{feature.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. PERSONAL AND BUSINESS EMAIL */}
        <section className="py-20 bg-[#f8faff] border-t border-blue-100/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Personal & Business
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Built for Individuals and Growing Teams
              </h2>
              <p className="text-slate-600 text-base">
                Choose the BNX Mail experience tailored to your personal inbox or organization workflow.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Personal Email */}
              <div
                id="personal-email"
                className="scroll-mt-24 p-8 rounded-3xl bg-white border border-blue-100 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between gap-6"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#135bec] flex items-center justify-center">
                      <Mail size={22} />
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-[#135bec]">
                      For Individuals
                    </span>
                  </div>
                  <div>
                    <h3 className="text-2xl font-extrabold text-slate-900">Personal Email</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      Clean everyday email designed to keep personal messages simple and accessible.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#f4f8ff] border border-blue-100 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Personal Mailbox</span>
                      <span className="text-[#135bec]">@bnxmail.com</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-600">
                      <div className="bg-white rounded-lg p-2 border border-blue-100 text-center">Inbox</div>
                      <div className="bg-white rounded-lg p-2 border border-blue-100 text-center">Starred</div>
                      <div className="bg-white rounded-lg p-2 border border-blue-100 text-center">Snoozed</div>
                    </div>
                  </div>
                  <ul className="space-y-2.5">
                    {PERSONAL_POINTS.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 size={17} className="text-[#135bec] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => navigate("/signup/selection")}
                    className="px-6 py-3 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Create Personal Account</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>

              {/* Business Email */}
              <div
                id="business-email"
                className="scroll-mt-24 p-8 rounded-3xl bg-white border border-blue-100 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between gap-6"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#135bec] flex items-center justify-center">
                      <Building2 size={22} />
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-[#135bec]">
                      For Organizations
                    </span>
                  </div>
                  <div>
                    <h3 className="text-2xl font-extrabold text-slate-900">Business Email</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      Structured mailbox management, domain verification, and team collaboration tools.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#f4f8ff] border border-blue-100 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Business & Child Accounts</span>
                      <span className="text-[#135bec]">Multi-Mailbox</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-600">
                      <div className="bg-white rounded-lg p-2 border border-blue-100 text-center">Admin</div>
                      <div className="bg-white rounded-lg p-2 border border-blue-100 text-center">Domains</div>
                      <div className="bg-white rounded-lg p-2 border border-blue-100 text-center">Cashbox</div>
                    </div>
                  </div>
                  <ul className="space-y-2.5">
                    {BUSINESS_POINTS.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 size={17} className="text-[#135bec] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => navigate("/signup/selection")}
                    className="px-6 py-3 rounded-xl bg-white hover:bg-blue-50 text-[#135bec] border border-blue-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Create Business Account</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. SECURITY AND PRIVACY */}
        <section id="security" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Security & Privacy
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Your Communication. Your Security. Your Control.
              </h2>
              <p className="text-slate-600 text-base">
                Built-in authentication, session visibility, spam isolation, and domain controls.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {SECURITY_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="p-6 rounded-2xl bg-[#f8faff] border border-blue-100 hover:border-blue-300 hover:bg-white hover:shadow-md transition-all"
                  >
                    <div className="w-11 h-11 rounded-xl bg-white border border-blue-100 text-[#135bec] flex items-center justify-center mb-4">
                      <Icon size={20} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">{card.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{card.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. PRODUCTIVITY SECTION */}
        <section
          id="productivity"
          className="scroll-mt-20 py-20 bg-[#f8faff] border-t border-blue-100/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center mb-12">
              <div className="lg:col-span-6 space-y-4">
                <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                  Productivity Tools
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                  Write Better Emails in Less Time
                </h2>
                <p className="text-slate-600 text-base leading-relaxed">
                  From Smart Compose and Grammar Assistance to Email Signatures and Undo Send,
                  BNX Mail helps you send polished messages effortlessly.
                </p>
              </div>
              <div className="lg:col-span-6">
                <div className="rounded-2xl bg-white border border-blue-100 shadow-md p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-100 pb-2.5">
                    <span className="font-semibold text-slate-800">Composing Assistant</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#135bec] font-semibold">
                      Active
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">
                    &ldquo;Thank you for your{" "}
                    <span className="text-[#135bec] bg-blue-50 px-1.5 py-0.5 rounded">
                      update. I will review it shortly.
                    </span>
                    &rdquo;
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-medium">
                    <span className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] text-slate-700 border border-blue-100">
                      Smart Compose
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] text-slate-700 border border-blue-100">
                      Grammar & Spelling
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] text-slate-700 border border-blue-100">
                      Undo Send
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {PRODUCTIVITY_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <div
                    key={tool.title}
                    className="p-6 rounded-2xl bg-white border border-blue-100/80 hover:border-blue-300 shadow-xs hover:shadow-md transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#f4f8ff] text-[#135bec] flex items-center justify-center mb-4">
                      <Icon size={18} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-1.5">{tool.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{tool.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 8. WHY CHOOSE BNX MAIL? */}
        <section id="about" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Why Choose BNX Mail?
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Built for Clarity, Speed, and Reliability
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {WHY_CHOOSE_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-7 rounded-2xl bg-white border border-blue-100 shadow-xs hover:shadow-md transition-all"
                  >
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#135bec] flex items-center justify-center mb-4">
                      <Icon size={20} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">{item.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 9. HOW IT WORKS */}
        <section className="py-20 bg-[#f8faff] border-t border-blue-100/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                How It Works
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Start Communicating in Three Steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {HOW_IT_WORKS_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="p-7 rounded-2xl bg-white border border-blue-100 shadow-xs"
                  >
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#135bec] flex items-center justify-center">
                        <Icon size={20} />
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-blue-50 text-[#135bec]">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">{item.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 10. FAQ SECTION */}
        <section id="faqs" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                FAQs
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Frequently Asked Questions
              </h2>
              <p className="text-slate-600 text-base">
                Answers to common questions about getting started and managing your BNX Mail account.
              </p>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={faq.question}
                    className="rounded-2xl bg-[#f8faff] border border-blue-100 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-blue-50/50 transition-colors cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-bold text-slate-900">
                        {faq.question}
                      </span>
                      <ChevronDown
                        size={18}
                        className={`text-[#135bec] shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 pt-2 bg-white text-sm text-slate-600 leading-relaxed border-t border-blue-100/70">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 11. FINAL CALL TO ACTION */}
        <section className="py-16 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#f4f8ff] border border-blue-200/80 p-8 sm:p-12 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-center md:text-left max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  Make Every Email More Meaningful.
                </h2>
                <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                  Experience a smarter, simpler, and more organized way to communicate with BNX Mail.
                </p>
              </div>
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="px-8 py-4 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-600/20 transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Launch BNX Mail</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 12. FOOTER */}
      <footer id="contact" className="scroll-mt-20 bg-[#f8faff] text-slate-600 border-t border-blue-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-8 pb-10 border-b border-blue-100">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5">
                <img src={logo} alt="BNX Mail" className="h-8 w-auto object-contain" />
                <span className="text-lg font-extrabold text-slate-900">
                  BNX<span className="text-[#135bec]">mail</span>
                </span>
              </div>
              <p className="text-sm text-slate-500 max-w-sm leading-relaxed">
                Smarter, simpler, and organized email communication for personal and business use.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">
                Product
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("features")}
                    className="hover:text-[#135bec] transition-colors cursor-pointer"
                  >
                    Features
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("personal-email")}
                    className="hover:text-[#135bec] transition-colors cursor-pointer"
                  >
                    Personal Email
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("business-email")}
                    className="hover:text-[#135bec] transition-colors cursor-pointer"
                  >
                    Business Email
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">
                Resources
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("faqs")}
                    className="hover:text-[#135bec] transition-colors cursor-pointer"
                  >
                    FAQs
                  </button>
                </li>
                <li>
                  <Link to="/support" className="hover:text-[#135bec] transition-colors">
                    Help and Support
                  </Link>
                </li>
                <li>
                  <Link to="/forgot-password" className="hover:text-[#135bec] transition-colors">
                    Account Recovery
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">
                Company
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("about")}
                    className="hover:text-[#135bec] transition-colors cursor-pointer"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <a
                    href="https://beta-softnet.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-[#135bec] transition-colors"
                  >
                    <span>BETA Website</span>
                    <ExternalLink size={12} />
                  </a>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-[#135bec] transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-[#135bec] transition-colors">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} BNX Mail. All rights reserved.</p>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-[#135bec]" />
              <span>BNX Mail Communication Platform</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
