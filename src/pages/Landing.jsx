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
} from "lucide-react";
import logo from "../assets/bnx-remove.png";

const FEATURES = [
  {
    icon: Sparkles,
    title: "Smart Email Management",
    description:
      "Keep your conversations organized with smart composing tools, clean thread views, and intuitive folder controls.",
  },
  {
    icon: ShieldCheck,
    title: "Secure Email Communication",
    description:
      "Protected sign-in, session monitoring, and privacy-focused delivery keep your personal and business mail safe.",
  },
  {
    icon: Inbox,
    title: "Inbox and Sent Management",
    description:
      "Effortlessly switch between Inbox, Sent, Drafts, and Archive with fast pagination and real-time status updates.",
  },
  {
    icon: Search,
    title: "Advanced Search",
    description:
      "Find any message, sender, or date range in seconds with instant filtering across your entire mailbox.",
  },
  {
    icon: Paperclip,
    title: "Email Attachments",
    description:
      "Send, preview, and download documents and images seamlessly across Compose, Reply, and Forward workflows.",
  },
  {
    icon: ShieldAlert,
    title: "Spam Protection",
    description:
      "Automatic spam isolation keeps unwanted clutter out of your primary Inbox while giving you full control.",
  },
  {
    icon: Clock,
    title: "Snooze and Starred Emails",
    description:
      "Star priority messages or snooze emails to return to your Inbox right when you are ready to act on them.",
  },
  {
    icon: HardDrive,
    title: "Integrated Storage Management",
    description:
      "Monitor mailbox storage usage at a glance and manage large attachments without leaving your workspace.",
  },
];

const WHY_CHOOSE_ITEMS = [
  {
    icon: Zap,
    title: "Fast & Distraction-Free",
    description:
      "A clean, responsive interface engineered to help you read, reply, and clear your inbox without visual clutter.",
  },
  {
    icon: Lock,
    title: "Built Around Security",
    description:
      "From verified account access to active session logs and spam filtering, security is integrated at every step.",
  },
  {
    icon: Layers,
    title: "Everything in One Place",
    description:
      "Manage mail, attachments, labels, contacts, notes, and storage inside one cohesive BNX Mail experience.",
  },
];

const Landing = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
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
              onClick={() => scrollToSection("about")}
              className="hover:text-[#135bec] transition-colors cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("contact")}
              className="hover:text-[#135bec] transition-colors cursor-pointer"
            >
              Contact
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
            <button
              type="button"
              onClick={() => scrollToSection("home")}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-[#135bec]"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-[#135bec]"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("about")}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-[#135bec]"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("contact")}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-[#135bec]"
            >
              Contact
            </button>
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
        {/* Hero Section */}
        <section
          id="home"
          className="relative overflow-hidden scroll-mt-20 bg-gradient-to-b from-blue-50/80 via-white to-white pt-14 pb-20 sm:pt-20 sm:pb-28"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-[#135bec] text-xs font-semibold">
                  <ShieldCheck size={14} />
                  <span>Fast, Private & Reliable Email Workspace</span>
                </div>

                <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
                  Your Email. Your Communication.{" "}
                  <span className="text-[#135bec]">Simplified.</span>
                </h1>

                <p className="text-base sm:text-lg text-slate-600 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                  Experience smarter, faster, and more secure email communication with BNX Mail.
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate("/login")}
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#135bec] hover:bg-blue-700 text-white font-semibold text-sm shadow-lg shadow-blue-600/20 hover:shadow-xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Sign In</span>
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

              {/* BNX Mail Visual Preview Illustration */}
              <div className="lg:col-span-6">
                <div className="relative mx-auto max-w-xl">
                  <div className="absolute -inset-4 bg-gradient-to-tr from-blue-200/40 via-sky-100/40 to-indigo-100/30 rounded-3xl blur-2xl pointer-events-none" />
                  <div className="relative bg-white rounded-2xl border border-blue-100 shadow-2xl shadow-blue-900/10 overflow-hidden">
                    {/* Mock Window Top Bar */}
                    <div className="bg-[#135bec] px-5 py-3.5 flex items-center justify-between text-white">
                      <div className="flex items-center gap-2">
                        <Mail size={18} />
                        <span className="font-bold text-sm tracking-tight">BNXmail Inbox</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] bg-white/15 px-2.5 py-1 rounded-full">
                        <ShieldCheck size={12} />
                        <span>Protected</span>
                      </div>
                    </div>

                    {/* Mock App Body */}
                    <div className="p-4 sm:p-5 bg-slate-50/70 space-y-3">
                      <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-blue-100/80 shadow-xs">
                        <div className="flex items-center gap-2.5 text-xs text-slate-500">
                          <Search size={14} className="text-[#135bec]" />
                          <span>Search mail, contacts, or attachments...</span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#135bec] bg-blue-50 px-2 py-0.5 rounded-md">
                          Instant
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
                                  Verified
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
                                  Snooze ready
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

        {/* Features Section */}
        <section id="features" className="scroll-mt-20 py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Features
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Everything You Need for Modern Email
              </h2>
              <p className="text-slate-600 text-base">
                Designed to keep your inbox organized, your data protected, and your workflow effortless.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {FEATURES.map((feature) => {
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

        {/* Why Choose BNX Mail Section */}
        <section id="about" className="scroll-mt-20 py-20 bg-gradient-to-b from-blue-50/60 to-white border-t border-blue-100/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#135bec]">
                Why Choose BNX Mail?
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Built for Clarity, Speed, and Trust
              </h2>
              <p className="text-slate-600 text-base">
                Whether for personal communication or growing teams, BNX Mail keeps every message organized and accessible.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-14">
              {WHY_CHOOSE_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-7 rounded-2xl bg-white border border-blue-100 shadow-sm hover:shadow-md transition-all"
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

            {/* Bottom Callout */}
            <div className="rounded-3xl bg-[#135bec] text-white p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl shadow-blue-900/15">
              <div className="space-y-2 text-center md:text-left">
                <h3 className="text-2xl font-bold">Ready to access your BNX Mail inbox?</h3>
                <p className="text-blue-100 text-sm sm:text-base">
                  Sign in with your existing account or create a free BNX Mail address in minutes.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="px-6 py-3 rounded-xl bg-white text-[#135bec] hover:bg-blue-50 font-semibold text-sm transition-colors cursor-pointer"
                >
                  Sign In
                </button>
                <Link
                  to="/signup/selection"
                  className="px-6 py-3 rounded-xl bg-blue-700/70 hover:bg-blue-700 text-white border border-white/25 font-semibold text-sm transition-colors"
                >
                  Create one for free
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer id="contact" className="scroll-mt-20 bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-slate-800">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5">
                <img src={logo} alt="BNX Mail" className="h-8 w-auto object-contain" />
                <span className="text-lg font-extrabold text-white">
                  BNX<span className="text-blue-400">mail</span>
                </span>
              </div>
              <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
                Smarter, faster, and more secure email communication for individuals and businesses.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Navigation
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection("home")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Home
                  </button>
                </li>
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
                    onClick={() => scrollToSection("about")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    About
                  </button>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    Sign In
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Account & Support
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link to="/signup/selection" className="hover:text-white transition-colors">
                    Create one for free
                  </Link>
                </li>
                <li>
                  <Link to="/forgot-password" className="hover:text-white transition-colors">
                    Forgot Password
                  </Link>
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
              <span>Secure Email Communication</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
