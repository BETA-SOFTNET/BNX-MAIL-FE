import React, { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import toast, { Toaster, ToastBar } from "react-hot-toast";

import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { SignupProvider } from "./context/SignupContext";
import { LanguageProvider } from "./context/LanguageContext";

/* Layout */
import ErrorBoundary from "./components/ErrorBoundary";
import { lazyRetry } from "./utils/lazyRetry";
import Login from "./pages/Login";

/* Lazy-loaded authenticated workspace shell & public/secondary pages */
const Landing = lazyRetry(() => import("./pages/Landing"), "Landing");
const AuthenticatedShell = lazyRetry(() => import("./components/AuthenticatedShell"), "AuthenticatedShell");
const ForgotPassword = lazyRetry(() => import("./pages/ForgotPassword"), "ForgotPassword");
const CreateMailbox = lazyRetry(() => import("./pages/CreateMailbox"), "CreateMailbox");
const Terms = lazyRetry(() => import("./pages/Terms"), "Terms");
const Privacy = lazyRetry(() => import("./pages/Privacy"), "Privacy");
const DeleteAccount = lazyRetry(() => import("./pages/DeleteAccount"), "DeleteAccount");
const VerifyDomain = lazyRetry(() => import("./pages/VerifyDomain"), "VerifyDomain");
const Maintenance = lazyRetry(() => import("./pages/Maintenance"), "Maintenance");
const StorageManagement = lazyRetry(() => import("./pages/StorageManagement"), "StorageManagement");
const RemoteConnectedApp = lazyRetry(() => import("./pages/RemoteConnectedApp"), "RemoteConnectedApp");

/* Signup Pages */
const SignupLayout = lazyRetry(() => import("./pages/signup/SignupLayout"), "SignupLayout");
const SignupSelection = lazyRetry(() => import("./pages/signup/SignupSelection"), "SignupSelection");
const SignupProfile = lazyRetry(() => import("./pages/signup/SignupProfile"), "SignupProfile");
const SignupChild = lazyRetry(() => import("./pages/signup/SignupChild"), "SignupChild");
const SignupMobileVerify = lazyRetry(() => import("./pages/signup/SignupMobileVerify"), "SignupMobileVerify");
const SignupParentVerify = lazyRetry(() => import("./pages/signup/SignupParentVerify"), "SignupParentVerify");
const SignupBusiness = lazyRetry(() => import("./pages/signup/SignupBusiness"), "SignupBusiness");
const SignupMail = lazyRetry(() => import("./pages/signup/SignupMail"), "SignupMail");
const SignupPasswordSetup = lazyRetry(() => import("./pages/signup/SignupPasswordSetup"), "SignupPasswordSetup");
const SignupBusinessOnboarding = lazyRetry(() => import("./pages/signup/SignupBusinessOnboarding"), "SignupBusinessOnboarding");

const PageLoader = () => (
  <div className="flex items-center justify-center h-full min-h-[300px] w-full">
    <div className="animate-spin rounded-full h-8 w-8 border-2 border-gray-200 border-t-primary" style={{ borderTopColor: '#135bec' }} />
  </div>
);

/* ---------------- PROTECTED ROUTE ---------------- */
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, user, loading, authStatus, authError, retryAuthInitialization } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading || authStatus === 'initializing') {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-3 bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
        <p className="text-sm text-slate-500 dark:text-slate-400">Verifying your session...</p>
      </div>
    );
  }

  if (authStatus === 'error') {
    return (
      <div className="flex items-center justify-center h-screen px-4 bg-slate-50 dark:bg-slate-900">
        <div className="max-w-md w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Unable to verify session</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {authError || "Connection timed out while checking your session. Your account session was preserved."}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={retryAuthInitialization}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => navigate("/login", { state: { from: location }, replace: true })}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Go to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
};

const getFriendlyMessage = (msg) => {
  if (!msg || typeof msg !== "string") return msg;
  const msgLower = msg.toLowerCase();

  if (msgLower.includes("unauthorized") || msgLower.includes("session expired") || msgLower.includes("token expired")) {
    return "Session expired. Please login again.";
  }
  if (msgLower.includes("network error") || msgLower.includes("failed to fetch") || msgLower.includes("networkerror")) {
    return "Connection issue. Please check your internet connection.";
  }
  if (msgLower.includes("internal server error") || msgLower.includes("500") || msgLower.includes("server error")) {
    return "Something went wrong on our end. Please try again later.";
  }
  if (msgLower.includes("bad credentials") || msgLower.includes("invalid credentials") || msgLower.includes("incorrect password")) {
    return "Incorrect email address or password.";
  }
  if (msgLower.includes("required request header") || msgLower.includes("missing auth")) {
    return "Authentication failed. Try logging out and back in.";
  }
  if (msgLower.includes("exceeds 5mb limit") || msgLower.includes("large file")) {
    return "File is too large. Size limit is 5MB.";
  }
  if (msgLower.includes("failed to add members") || msgLower.includes("members could not be added")) {
    return "Could not add members. Please check the email addresses.";
  }
  if (msgLower.includes("failed to load message history")) {
    return "Could not load messages. Please refresh.";
  }
  if (msgLower.includes("subject and body are required")) {
    return "Please enter a subject and body before sending.";
  }

  return msg;
};

/* ---------------- NOTIFICATION NAVIGATION LISTENER ---------------- */
const NotificationNavigationListener = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const handleNavigateToEmail = (e) => {
      const uid = e.detail?.uid;
      const email = e.detail?.email;
      if (uid === undefined || uid === null) return;
      navigate("/inbox", {
        state: { openEmailUid: uid, openEmail: email },
      });
    };

    window.addEventListener("bnx-navigate-to-email", handleNavigateToEmail);
    return () => window.removeEventListener("bnx-navigate-to-email", handleNavigateToEmail);
  }, [navigate]);

  return null;
};

/* ---------------- ROOT APP ---------------- */
const App = () => (
  <ThemeProvider>
    <AuthProvider>
      <LanguageProvider>
        <SignupProvider>
          <Router>
            <NotificationNavigationListener />
            <ErrorBoundary>
              <React.Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Navigate to="/signup/selection" replace />} />

                  {/* Signup Flow */}
                  <Route path="/signup" element={<SignupLayout />}>
                    <Route path="selection" element={<SignupSelection />} />
                    <Route path="profile" element={<SignupProfile />} />
                    <Route path="child" element={<SignupChild />} />
                    <Route path="parent-verify" element={<SignupParentVerify />} />
                    <Route path="business" element={<SignupBusiness />} />
                    <Route path="mobile-verify" element={<SignupMobileVerify />} />
                    <Route path="mail" element={<SignupMail />} />
                    <Route path="password-setup" element={<SignupPasswordSetup />} />
                  </Route>

                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/create-mailbox" element={<CreateMailbox />} />
                  <Route path="/terms" element={<Terms />} />
                  <Route path="/privacy" element={<Privacy />} />
                  <Route path="/delete-account" element={<DeleteAccount />} />
                  <Route path="/verify-domain" element={<VerifyDomain />} />
                  <Route path="/maintenance" element={<Maintenance />} />

                  {/* Protected Business Onboarding */}
                  <Route
                    path="/signup/business-onboarding"
                    element={
                      <ProtectedRoute>
                        <SignupBusinessOnboarding />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/storage-management"
                    element={
                      <ProtectedRoute>
                        <StorageManagement />
                      </ProtectedRoute>
                    }
                  />

                  {/* Remote Connected Application Demonstrations */}
                  <Route path="/apps/bit-tool" element={<RemoteConnectedApp appType="bit-tool" />} />
                  <Route path="/apps/bittool" element={<RemoteConnectedApp appType="bit-tool" />} />
                  <Route path="/bit-tool" element={<RemoteConnectedApp appType="bit-tool" />} />
                  <Route path="/apps/beta-website" element={<RemoteConnectedApp appType="beta-website" />} />
                  <Route path="/apps/beta-storage" element={<RemoteConnectedApp appType="beta-storage" />} />

                  <Route
                    path="/*"
                    element={
                      <ProtectedRoute>
                        <AuthenticatedShell />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </React.Suspense>
            </ErrorBoundary>
            <Toaster
              position="bottom-center"
              toastOptions={{
                className: "custom-toast",
              }}
            >
              {(t) => {
                let displayMessage = t.message;
                if (typeof displayMessage === 'string') {
                  displayMessage = getFriendlyMessage(displayMessage);
                }
                return (
                  <ToastBar toast={{ ...t, message: displayMessage }}>
                    {({ icon, message }) => (
                      <>
                        {icon}
                        {message}
                        {t.type !== 'loading' && (
                          <button
                            onClick={() => toast.dismiss(t.id)}
                            className="ml-2 text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 text-xs font-semibold leading-none cursor-pointer p-0.5 hover:bg-black/5 dark:hover:bg-white/10 rounded"
                          >
                            ✕
                          </button>
                        )}
                      </>
                    )}
                  </ToastBar>
                );
              }}
            </Toaster>
          </Router>
        </SignupProvider>
      </LanguageProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
