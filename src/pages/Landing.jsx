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
  Zap,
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
  CalendarClock,
  Undo2,
  CheckSquare,
  PenSquare,
  ExternalLink,
} from "lucide-react";
import logo from "../assets/bnx-remove.png";

const KEY_FEATURES = [
  {
    icon: Inbox,
    title: "Smart Inbox",
    description:
      "Organize and manage incoming emails efficiently with clean views, unread counters, and priority filtering.",
  },
  {
    icon: RefreshCw,
    title: "Real-Time Synchronization",
    description:
      "Keep your mailbox folders, read states, and messages automatically updated as new mail arrives.",
  },
  {
    icon: ShieldCheck,
    title: "Email Security",
    description:
      "Protect email communication with authenticated access, active session monitoring, and account controls.",
  },
  {
    icon: ShieldAlert,
    title: "Spam Protection",
    description:
      "Identify and isolate unwanted emails in Spam while keeping your primary Inbox clean and focused.",
  },
  {
    icon: Sparkles,
    title: "Smart Compose",
    description:
      "Improve email writing speed with contextual completion suggestions directly inside the compose editor.",
  },
  {
    icon: Star,
    title: "Starred Emails",
    description:
      "Quickly star and access important messages across folders so critical conversations stay within reach.",
  },
  {
    icon: Clock,
    title: "Snooze Emails",
    description:
      "Temporarily snooze emails and have them return to your Inbox right when you are ready to respond.",
  },
  {
    icon: FolderKanban,
    title: "Email Organization",
    description:
      "Manage Inbox, Sent, Drafts, Archive, Important, Labels, and Trash seamlessly from one sidebar.",
  },
  {
    icon: HardDrive,
    title: "Storage Management",
    description:
      "Monitor mailbox storage usage at a glance and free up space by managing large emails and attachments.",
  },
  {
    icon: Paperclip,
    title: "Attachment Management",
    description:
      "Attach, preview, and download documents and images reliably across Compose, Reply, and Forward.",
  },
];

const PERSONAL_HIGHLIGHTS = [
  "Simple email management with clean Inbox, Sent, and Drafts folders",
  "Easy communication with quick Reply, Forward, and Contact tools",
  "Organized inbox with Labels, Starred, and Snoozed message controls",
  "Personal mailbox management with real-time storage tracking",
  "Convenient email access from desktop, tablet, and mobile browsers",
];

const BUSINESS_HIGHLIGHTS = [
  "Business account management with dedicated organization onboarding",
  "Child account management for supervised or team-linked mailboxes",
  "Multiple mailbox collaboration with account switching and Cashbox",
  "Centralized email administration and domain verification support",
  "Professional email communication built for teams and growing brands",
];

const SECURITY_FEATURES = [
  {
    icon: KeyRound,
    title: "Secure Authentication",
    description:
      "Token-based sign-in with strong password validation rules and multi-step account verification.",
  },
  {
    icon: ShieldCheck,
    title: "Account Protection",
    description:
      "Monitor active browser sessions, review login activity logs, and sign out of remote sessions anytime.",
  },
  {
    icon: ShieldAlert,
    title: "Spam Detection",
    description:
      "Dedicated Spam folder isolation and quick spam reporting keep suspicious messages out of your Inbox.",
  },
  {
    icon: Globe,
    title: "Domain Protection",
    description:
      "Domain verification tools help ensure business mailboxes operate under authorized organization domains.",
  },
  {
    icon: EyeOff,
    title: "Privacy-Focused Communication",
    description:
      "Clean, distraction-free webmail focused on your conversations without ad-driven clutter.",
  },
  {
    icon: Lock,
    title: "Secure Account Management",
    description:
      "Manage password updates, recovery options, and linked accounts from a unified Security & Recovery panel.",
  },
];

const WHY_CHOOSE_ITEMS = [
  {
    icon: LayoutGrid,
    title: "User-Friendly Interface",
    description:
      "A clean, familiar layout designed so anyone can start sending, reading, and organizing mail immediately.",
  },
  {
    icon: Inbox,
    title: "Efficient Email Management",
    description:
      "Switch effortlessly between folders, labels, and reading panes with fast pagination and instant updates.",
  },
  {
    icon: Zap,
    title: "Productivity Features",
    description:
      "Built-in writing assistance, scheduling, undo send, and bulk actions help you process your inbox faster.",
  },
  {
    icon: Users,
    title: "Personal and Business Account Support",
    description:
      "Flexible account flows for individuals, child accounts, and organizations managing multiple mailboxes.",
  },
  {
    icon: HardDrive,
    title: "Storage Management",
    description:
      "Clear storage indicators and management tools keep you informed about your mailbox capacity.",
  },
  {
    icon: Sparkles,
    title: "Modern Email Experience",
    description:
      "Responsive webmail paired with integrated Cashbox messaging, notes, and productivity utilities.",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    icon: UserCheck,
    title: "Access Your Account",
    description:
      "Sign in using your BNX Mail credentials or create a new Personal, Child, or Business account in minutes.",
  },
  {
    step: "02",
    icon: Mail,
    title: "Manage Your Emails",
    description:
      "Send, receive, organize, star, snooze, and search your messages with attachments and custom labels.",
  },
  {
    step: "03",
    icon: Layers,
    title: "Stay Connected",
    description:
      "Access your communication across devices and manage your mailbox, storage, and contacts efficiently.",
  },
];

const PRODUCTIVITY_FEATURES = [
  {
    icon: Sparkles,
    title: "Smart Compose",
    description:
      "Receive contextual writing completions while drafting emails and accept suggestions with a single keystroke.",
  },
  {
    icon: SpellCheck,
    title: "Grammar Assistance",
    description:
      "Detect grammatical issues in your draft and apply suggested corrections before hitting send.",
  },
  {
    icon: CheckCircle2,
    title: "Spelling Check",
    description:
      "Keep every message polished with configurable spelling checks inside Composing Preferences.",
  },
  {
    icon: Wand2,
    title: "Auto Correction",
    description:
      "Automatically fix common typing mistakes as you write so your emails stay clear and professional.",
  },
  {
    icon: CalendarClock,
    title: "Email Scheduling",
    description:
      "Compose emails now and schedule them for automatic delivery at the exact date and time you choose.",
  },
  {
    icon: Undo2,
    title: "Undo Send",
    description:
      "Cancel an outgoing email within your configured Undo Send window if you spot a missing detail.",
  },
  {
    icon: Search,
    title: "Email Search",
    description:
      "Filter messages by keyword, sender, or date range across folders using the top search bar.",
  },
  {
    icon: CheckSquare,
    title: "Bulk Email Actions",
    description:
      "Select multiple emails at once to mark read, archive, star, apply labels, or move to Trash in one click.",
  },
];

const FAQ_ITEMS = [
  {
    question: "What is BNX Mail?",
    answer:
      "BNX Mail is a modern webmail and communication platform offering organized email folders, writing assistance, attachment handling, storage tracking, and integrated Cashbox messaging for individuals and businesses.",
  },
  {
    question: "How can I create a BNX Mail account?",
    answer:
      "Click 'Create one for free' or 'Get Started' to choose between Personal, Child, or Business registration, verify your mobile number, pick your @bnxmail.com address, and set up your password.",
  },
  {
    question: "What is the difference between a Child Account and Business Account?",
    answer:
      "A Child Account is designed for users under 18 with parent verification during signup, whereas a Business Account supports organization details, domain verification, and multi-mailbox business collaboration.",
  },
  {
    question: "Can I manage multiple mailboxes?",
    answer:
      "Yes. Inside Settings → Accounts & Mailboxes, you can add and switch between multiple @bnxmail.com accounts seamlessly without signing out each time.",
  },
  {
    question: "How can I recover my account?",
    answer:
      "If you forget your password, use the 'Forgot Password' link on the Sign In page to verify your identity and reset your account password.",
  },
  {
    question: "Does BNX Mail support email attachments?",
    answer:
      "Yes. You can attach documents and images when composing, replying to, or forwarding emails, as well as preview and download received attachments.",
  },
  {
    question: "How can I manage my email storage?",
    answer:
      "Your current storage usage is displayed in the sidebar, and the Storage Management section lets you inspect usage details and free up space by removing unwanted emails or attachments.",
  },
  {
    question: "Can I access BNX Mail from different devices?",
    answer:
      "Yes. BNX Mail is a responsive web application accessible from desktop, tablet, and mobile browsers, with active session visibility in Settings.",
  },
  {
    question: "How can I manage unwanted emails?",
    answer:
      "You can report messages as spam, review isolated messages in the Spam folder, delete individual or all spam emails, or unsubscribe from unwanted senders.",
  },
  {
    question: "Is BNX Mail suitable for business communication?",
    answer:
      "Yes. BNX Mail supports Business onboarding, custom domain verification, multi-account switching, scheduled emails, and Cashbox collaboration tools suited for teams.",
  },
];

const DASHBOARD_FOLDERS = [
  { id: "inbox", label: "Inbox", icon: Inbox, count: "12" },
  { id: "starred", label: "Starred", icon: Star, count: "4" },
  { id: "snoozed", label: "Snoozed", icon: Clock, count: "2" },
  { id: "sent", label: "Sent", icon: Send, count: "" },
  { id: "drafts", label: "Drafts", icon: FileText, count: "1" },
  { id: "spam", label: "Spam", icon: ShieldAlert, count: "" },
  { id: "trash", label: "Trash", icon: Trash2, count: "" },
];

const Landing = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState("inbox"); // 'inbox' | 'reading' | 'compose'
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
      {/* Navbar */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-blue-100/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("home");
            }}
            className="flex items-center gap-2.5 group"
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

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection("home")}
              className="hover:text-[#135bec] transition-colors cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className="hover:text-[#135bec] transition-colors cursor-pointer"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("solutions")}
              className="hover:text-[#135bec] transition-colors cursor-pointer"
            >
              Solutions
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("security")}
              className="hover:text-[#135bec] transition-colors cursor-pointer"
            >
              Security
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("faqs")}
              className="hover:text-[#135bec] transition-colors cursor-pointer"
            >
              FAQs
            </button>
          </nav>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              to="/signup/selection"
              className="px-4 py-2 text-sm font-semibold text-slate-700 hover:text-[#135bec] transition-colors"
            >
              Create one for free
            </Link>
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="px-5 py-2.5 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 hover:shadow-md transition-all cursor-pointer"
            >
              Sign In
            </button>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-[#135bec] transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-blue-100 bg-white px-4 py-4 space-y-2 shadow-lg">
            {[
              { id: "home", label: "Home" },
              { id: "features", label: "Features" },
              { id: "solutions", label: "Solutions" },
              { id: "security", label: "Security" },
              { id: "faqs", label: "FAQs" },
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
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="w-full py-2.5 rounded-xl bg-[#135bec] text-white text-sm font-semibold"
              >
                Sign In
              </button>
              <Link
                to="/signup/selection"
                className="w-full py-2.5 text-center rounded-xl border border-blue-200 text-[#135bec] text-sm font-semibold"
              >
                Create one for free
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 1. HERO SECTION */}
        <section
          id="home"
          className="relative overflow-hidden scroll-mt-20 bg-gradient-to-b from-blue-50/80 via-white to-white pt-14 pb-20 sm:pt-20 sm:pb-28"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6 text-center lg:text-left animate-fade-in">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-[#135bec] text-xs font-semibold">
                  <ShieldCheck size={14} />
                  <span>Modern Email & Collaboration Platform</span>
                </div>

                <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
                  Smarter Communication.{" "}
                  <span className="text-[#135bec]">Simpler Collaboration.</span>
                </h1>

                <p className="text-base sm:text-lg text-slate-600 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                  Experience a smarter way to manage your emails with BNX Mail. Enjoy seamless
                  communication, efficient email management, and powerful productivity features
                  designed for individuals and businesses.
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate("/login")}
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white font-semibold text-sm shadow-lg shadow-blue-600/20 hover:shadow-xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Get Started</span>
                    <ArrowRight size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection("features")}
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-white hover:bg-blue-50/70 text-slate-700 hover:text-[#135bec] font-semibold text-sm border border-blue-200 transition-all cursor-pointer"
                  >
                    Explore Features
                  </button>
                </div>

                <p className="text-sm text-slate-500 pt-1">
                  New to BNX Mail?{" "}
                  <Link
                    to="/signup/selection"
                    className="font-semibold text-[#135bec] hover:underline"
                  >
                    Create one for free
                  </Link>
                </p>
              </div>

              {/* Hero Dashboard Preview Card */}
              <div className="lg:col-span-6">
                <div className="relative mx-auto max-w-xl">
                  <div className="absolute -inset-4 bg-gradient-to-tr from-blue-200/40 via-sky-100/40 to-indigo-100/30 rounded-3xl blur-2xl pointer-events-none" />
                  <div className="relative bg-white rounded-2xl border border-blue-100 shadow-2xl shadow-blue-900/10 overflow-hidden transition-transform duration-300 hover:-translate-y-1">
                    <div className="bg-[#135bec] px-5 py-3.5 flex items-center justify-between text-white">
                      <div className="flex items-center gap-2.5">
                        <img src={logo} alt="BNX Mail" className="h-5 w-auto object-contain" />
                        <span className="font-bold text-sm tracking-tight">BNXmail Inbox</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] bg-white/15 px-2.5 py-0.5 rounded-full font-medium">
                          Mail | Cashbox
                        </span>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 bg-slate-50/70 space-y-3">
                      <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-blue-100/80 shadow-xs">
                        <div className="flex items-center gap-2.5 text-xs text-slate-500">
                          <Search size={14} className="text-[#135bec]" />
                          <span>Search mail, contacts, or date range...</span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#135bec] bg-blue-50 px-2 py-0.5 rounded-md">
                          Ctrl + /
                        </span>
                      </div>

                      <div className="space-y-2">
                        <div className="bg-white p-3.5 rounded-xl border border-blue-100 shadow-xs flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-[#135bec] font-bold text-xs flex items-center justify-center shrink-0">
                              B
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900">BNX Mail Team</span>
                                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                  Inbox
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                                Welcome to BNX Mail! Your mailbox is ready
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                Stay connected, organized, and productive every day.
                              </p>
                            </div>
                          </div>
                          <Star size={14} className="text-amber-400 fill-amber-400 shrink-0 mt-1" />
                        </div>

                        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-700 font-bold text-xs flex items-center justify-center shrink-0">
                              P
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800 truncate">
                                Q4 Project Proposal & Assets
                              </p>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                                  <Paperclip size={10} />
                                  proposal.pdf
                                </span>
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                                  <Clock size={10} />
                                  Snoozed
                                </span>
                              </div>
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">10:30 AM</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. KEY FEATURES SECTION */}
        <section id="features" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Key Features
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Built for Modern Email Communication
              </h2>
              <p className="text-slate-600 text-base">
                Every core tool you need to organize messages, protect your account, and collaborate cleanly.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
              {KEY_FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="group p-6 rounded-2xl bg-white border border-blue-100/80 hover:border-blue-300 shadow-xs hover:shadow-lg hover:shadow-blue-900/5 hover:-translate-y-1 transition-all duration-200"
                  >
                    <div className="w-11 h-11 rounded-xl bg-blue-50 group-hover:bg-[#135bec] text-[#135bec] group-hover:text-white flex items-center justify-center mb-4 transition-colors duration-200">
                      <Icon size={20} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. BNX MAIL DASHBOARD PREVIEW */}
        <section
          id="preview"
          className="scroll-mt-20 py-20 bg-gradient-to-b from-blue-50/60 to-white border-t border-blue-100/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Workspace Preview
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Everything You Need, All in One Inbox.
              </h2>
              <p className="text-slate-600 text-base">
                Explore how BNX Mail brings folders, storage monitoring, email reading, and composing into one unified workspace.
              </p>
            </div>

            {/* Interactive View Switcher */}
            <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
              {[
                { id: "inbox", label: "Inbox & Folders" },
                { id: "reading", label: "Email Reading Interface" },
                { id: "compose", label: "Compose Email Interface" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewMode(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    previewMode === tab.id
                      ? "bg-[#135bec] text-white shadow-sm"
                      : "bg-white text-slate-600 border border-blue-100 hover:border-blue-300 hover:text-[#135bec]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Application Shell Mockup matching real BNX Mail UI */}
            <div className="rounded-2xl border border-blue-200/80 bg-white shadow-2xl shadow-blue-900/10 overflow-hidden">
              {/* Top BNX Mail Navbar */}
              <div className="bg-[#195bac] text-white px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <img src={logo} alt="BNX Mail" className="h-6 w-auto object-contain" />
                  <span className="font-bold text-sm sm:text-base tracking-tight">BNXmail</span>
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#195bac] text-xs font-semibold">
                    <PenSquare size={12} />
                    Compose
                  </span>
                </div>
                <div className="hidden md:flex items-center bg-white/15 rounded-full p-0.5 text-xs">
                  <span className="px-3.5 py-1 rounded-full bg-white text-[#195bac] font-semibold">
                    Mail
                  </span>
                  <span className="px-3.5 py-1 text-white/90 font-medium">Cashbox</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <Search size={15} className="text-white/90" />
                  <span className="px-2.5 py-1 rounded-full bg-white/15 font-medium">
                    user@bnxmail.com
                  </span>
                </div>
              </div>

              {/* Body: Left Sidebar + Main Area */}
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[380px] bg-slate-50/60">
                {/* Left Sidebar with all core folders + Storage Usage */}
                <aside className="lg:col-span-3 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    {DASHBOARD_FOLDERS.map((folder) => {
                      const Icon = folder.icon;
                      const isInbox = folder.id === "inbox";
                      return (
                        <div
                          key={folder.id}
                          className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium ${
                            isInbox
                              ? "bg-blue-50 text-[#135bec] font-semibold"
                              : "text-slate-600"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <Icon size={15} />
                            <span>{folder.label}</span>
                          </div>
                          {folder.count && (
                            <span
                              className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                                isInbox
                                  ? "bg-[#135bec] text-white"
                                  : "text-slate-400"
                              }`}
                            >
                              {folder.count}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Storage Usage Widget */}
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <HardDrive size={14} className="text-[#135bec]" />
                        Storage Usage
                      </span>
                      <span className="text-[#135bec]">24%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-blue-100 overflow-hidden">
                      <div className="h-full w-1/4 rounded-full bg-[#135bec]" />
                    </div>
                    <p className="text-[11px] text-slate-500">240 MB of 1 GB used</p>
                  </div>
                </aside>

                {/* Main Preview Canvas */}
                <div className="lg:col-span-9 p-4 sm:p-6">
                  {previewMode === "inbox" && (
                    <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-800">Inbox</span>
                        <span className="text-xs text-slate-400">Showing 1 to 3 of 12 emails</span>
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
                            subject: "Weekly Design Review Notes",
                            snippet: "Attached the updated specification and schedule for Monday.",
                            time: "10:15 AM",
                            unread: true,
                            hasAttachment: true,
                          },
                          {
                            sender: "finance@bnxmail.com",
                            subject: "Monthly Storage & Account Summary",
                            snippet: "Your business workspace storage and security status are up to date.",
                            time: "Yesterday",
                            unread: false,
                          },
                        ].map((row) => (
                          <div
                            key={row.subject}
                            className={`px-4 py-3 flex items-center justify-between gap-4 ${
                              row.unread ? "bg-blue-50/30" : "bg-white"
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
                                className={`text-xs sm:text-sm truncate w-36 sm:w-44 shrink-0 ${
                                  row.unread ? "font-bold text-slate-900" : "font-medium text-slate-700"
                                }`}
                              >
                                {row.sender}
                              </span>
                              <span className="text-xs sm:text-sm text-slate-600 truncate">
                                <strong className="font-semibold text-slate-800">{row.subject}</strong> —{" "}
                                {row.snippet}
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

                  {previewMode === "reading" && (
                    <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <h3 className="text-base font-bold text-slate-900">
                            Weekly Design Review Notes
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            From: alex.morgan@bnxmail.com • To: me
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#135bec] font-semibold">
                            Reply
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                            Forward
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                            Snooze
                          </span>
                        </div>
                      </div>
                      <div className="text-sm text-slate-700 space-y-2 leading-relaxed">
                        <p>Hi Team,</p>
                        <p>
                          Please find the updated project notes attached. Let me know if you would
                          like to review the timeline before tomorrow&apos;s sync.
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                        <Paperclip size={14} className="text-[#135bec]" />
                        <span className="font-medium">Design_Review_Q4.pdf</span>
                        <span className="text-slate-400">(1.2 MB)</span>
                      </div>
                    </div>
                  )}

                  {previewMode === "compose" && (
                    <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                      <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between text-xs font-semibold">
                        <span>New Message</span>
                        <span className="text-blue-300">Smart Compose & Undo Send Ready</span>
                      </div>
                      <div className="p-4 space-y-3 text-xs sm:text-sm">
                        <div className="pb-2 border-b border-slate-100 text-slate-600">
                          <span className="font-semibold text-slate-400 mr-2">To:</span>
                          team@bnxmail.com
                        </div>
                        <div className="pb-2 border-b border-slate-100 text-slate-800 font-medium">
                          <span className="font-semibold text-slate-400 mr-2">Subject:</span>
                          Project Kickoff Schedule
                        </div>
                        <div className="min-h-[90px] text-slate-600 leading-relaxed">
                          Thank you for your{" "}
                          <span className="text-slate-400 italic">
                            prompt response. Looking forward to collaborating... (Tab)
                          </span>
                        </div>
                        <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="px-4 py-1.5 rounded-lg bg-[#135bec] text-white text-xs font-semibold inline-flex items-center gap-1.5">
                              <Send size={12} />
                              Send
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
        </section>

        {/* 4. PERSONAL & BUSINESS EMAIL SOLUTIONS */}
        <section id="solutions" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Account Solutions
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Tailored for Individuals and Businesses
              </h2>
              <p className="text-slate-600 text-base">
                Choose the account experience that matches how you communicate every day.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Personal Email */}
              <div className="p-8 rounded-3xl bg-gradient-to-br from-blue-50/70 to-white border border-blue-100 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#135bec] text-white flex items-center justify-center">
                    <Mail size={22} />
                  </div>
                  <h3 className="text-2xl font-extrabold text-slate-900">Personal Email</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Designed for everyday personal communication with clean organization and effortless access.
                  </p>
                  <ul className="space-y-3 pt-2">
                    {PERSONAL_HIGHLIGHTS.map((item) => (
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
                    className="px-6 py-3 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                  >
                    <span>Get Personal Email</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>

              {/* Business Email */}
              <div className="p-8 rounded-3xl bg-gradient-to-br from-slate-50 to-white border border-slate-200 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
                    <Building2 size={22} />
                  </div>
                  <h3 className="text-2xl font-extrabold text-slate-900">Business Email</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Built for teams and organizations needing structured mailbox administration and collaboration.
                  </p>
                  <ul className="space-y-3 pt-2">
                    {BUSINESS_HIGHLIGHTS.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 size={17} className="text-slate-900 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => navigate("/signup/selection")}
                    className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                  >
                    <span>Create Business Account</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. SECURITY & PRIVACY SECTION */}
        <section
          id="security"
          className="scroll-mt-20 py-20 bg-gradient-to-b from-blue-50/60 to-white border-t border-blue-100/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Security & Privacy
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Your Emails. Your Privacy. Our Priority.
              </h2>
              <p className="text-slate-600 text-base">
                Practical account safeguards and session controls built directly into your BNX Mail settings.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {SECURITY_FEATURES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-6 rounded-2xl bg-white border border-blue-100/80 shadow-xs hover:shadow-md hover:border-blue-300 transition-all"
                  >
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#135bec] flex items-center justify-center mb-4">
                      <Icon size={20} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">{item.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. WHY CHOOSE BNX MAIL? */}
        <section id="about" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Why Choose BNX Mail?
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Designed for Clarity, Speed, and Reliability
              </h2>
              <p className="text-slate-600 text-base">
                A unified email experience that keeps personal and business communication running smoothly.
              </p>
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

        {/* 7. HOW BNX MAIL WORKS */}
        <section className="py-20 bg-gradient-to-b from-blue-50/50 to-white border-t border-blue-100/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                How BNX Mail Works
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Up and Running in Three Simple Steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {HOW_IT_WORKS_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="relative p-7 rounded-2xl bg-white border border-blue-100 shadow-xs"
                  >
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#135bec] flex items-center justify-center">
                        <Icon size={20} />
                      </div>
                      <span className="text-2xl font-extrabold text-blue-200">{item.step}</span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">{item.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 8. PRODUCTIVITY FEATURES SECTION */}
        <section id="productivity" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Productivity
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Write Faster. Organize Effortlessly.
              </h2>
              <p className="text-slate-600 text-base">
                Intelligent composing tools and time-saving mailbox actions built right into BNX Mail.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {PRODUCTIVITY_FEATURES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-6 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/80 hover:border-blue-200 hover:shadow-md transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-white border border-blue-100 text-[#135bec] flex items-center justify-center mb-4">
                      <Icon size={18} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-1.5">{item.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 9. FAQ SECTION */}
        <section
          id="faqs"
          className="scroll-mt-20 py-20 bg-gradient-to-b from-blue-50/60 to-white border-t border-blue-100/60"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                FAQs
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Frequently Asked Questions
              </h2>
              <p className="text-slate-600 text-base">
                Quick answers about BNX Mail accounts, features, security, and mailbox management.
              </p>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={faq.question}
                    className="rounded-2xl bg-white border border-blue-100 overflow-hidden shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-blue-50/40 transition-colors cursor-pointer"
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
                      <div className="px-6 pb-5 pt-1 text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 10. FINAL CALL-TO-ACTION SECTION */}
        <section className="py-16 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#135bec] text-white p-8 sm:p-12 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl shadow-blue-900/15">
              <div className="space-y-2 text-center md:text-left max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-extrabold">
                  Ready to Experience Smarter Email Communication?
                </h2>
                <p className="text-blue-100 text-sm sm:text-base leading-relaxed">
                  Bring your communication together with BNX Mail. Experience organized, efficient,
                  and convenient email management.
                </p>
              </div>
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="px-7 py-3.5 rounded-xl bg-white text-[#135bec] hover:bg-blue-50 font-bold text-sm shadow-lg transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Launch BNX Mail</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 11. FOOTER SECTION */}
      <footer id="contact" className="scroll-mt-20 bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-8 pb-10 border-b border-slate-800">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5">
                <img src={logo} alt="BNX Mail" className="h-8 w-auto object-contain" />
                <span className="text-lg font-extrabold text-white">
                  BNX<span className="text-blue-400">mail</span>
                </span>
              </div>
              <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
                Smarter, faster, and more reliable email communication for individuals and businesses.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Product
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("features")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Features
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("solutions")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Personal Email
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("solutions")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Business Email
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Support
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link to="/support" className="hover:text-white transition-colors">
                    Help Center
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("faqs")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    FAQs
                  </button>
                </li>
                <li>
                  <Link to="/forgot-password" className="hover:text-white transition-colors">
                    Account Recovery
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Company
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("about")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <a
                    href="https://beta-softnet.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white transition-colors"
                  >
                    <span>BETA Website</span>
                    <ExternalLink size={12} />
                  </a>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-white transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-white transition-colors">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <p>© {new Date().getFullYear()} BNX Mail. All rights reserved.</p>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-blue-400" />
              <span>BNX Mail Communication Platform</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
