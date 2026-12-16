import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { authAPI, userAPI, refreshAccessToken, parseJwt, resetRefreshState, clearAllApiCaches, isSessionInvalidated, isTerminalAuthError } from '../services/api';
import {
    getAccessToken,
    getRefreshToken,
    getUserProfile,
    getActiveEmail,
    setAuthSession,
    setUserProfile,
    clearAuthSession,
    getStoredSessions,
    saveStoredSession,
    removeStoredSession,
    clearAllStoredSessions,
    getSessionGeneration,
    normalizeEmailKey,
    isAuthRoute,
    doesTokenMatchProfile,
    isJwtExpired
} from '../utils/tokenStorage';
import { clearAvatarCache, seedAvatarCacheFromUser } from '../utils/profileAvatarCache';

const AUTH_INIT_TIMEOUT_MS = 15000;

const withTimeout = (promise, timeoutMs, timeoutMessage) => {
    let timer = null;
    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const err = new Error(timeoutMessage);
            err.code = 'ECONNABORTED';
            err.isAuthInitTimeout = true;
            reject(err);
        }, timeoutMs);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
        if (timer) clearTimeout(timer);
    });
};

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [authStatus, setAuthStatus] = useState('initializing'); // 'initializing' | 'authenticated' | 'unauthenticated' | 'error'
    const [authError, setAuthError] = useState(null);
    const [initRevision, setInitRevision] = useState(0);

    const retryAuthInitialization = useCallback(() => {
        resetRefreshState();
        setAuthError(null);
        setAuthStatus('initializing');
        setLoading(true);
        setInitRevision((prev) => prev + 1);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;

        const verifyActiveSessionWithServer = async (token, expectedEmail, cachedProfile) => {
            const startedGen = getSessionGeneration();
            try {
                const res = await withTimeout(
                    userAPI.getMe({
                        timeout: AUTH_INIT_TIMEOUT_MS,
                        skipRetry: true,
                        signal: controller?.signal,
                        headers: token ? { Authorization: `Bearer ${token}` } : undefined
                    }),
                    AUTH_INIT_TIMEOUT_MS,
                    'Session verification timed out'
                );
                if (cancelled || getSessionGeneration() !== startedGen) return null;
                const me = res?.data?.data;
                if (!me || !me.email) return null;

                // Ensure /api/users/me matches the JWT subject / userId
                if (!doesTokenMatchProfile(token, me)) {
                    console.error('[AUTH] /api/users/me identity does not match JWT subject. Clearing mismatched tab session.');
                    clearAuthSession();
                    clearAllApiCaches();
                    setIsAuthenticated(false);
                    setUser(null);
                    setAuthStatus('unauthenticated');
                    return null;
                }

                const mergedProfile = {
                    ...(cachedProfile || {}),
                    ...me,
                    userId: me.userId ?? me.id ?? cachedProfile?.userId,
                    mailboxes: Array.isArray(me.mailboxes) && me.mailboxes.length > 0
                        ? me.mailboxes
                        : cachedProfile?.mailboxes
                };

                const canonicalEmail = normalizeEmailKey(mergedProfile.email || expectedEmail);
                seedAvatarCacheFromUser(mergedProfile);
                setUserProfile(mergedProfile);
                if (canonicalEmail) {
                    saveStoredSession(canonicalEmail, { userProfile: mergedProfile });
                }
                setUser(mergedProfile);
                return mergedProfile;
            } catch (err) {
                // Keep cached session unless 401/terminal handler already invalidated expired session
                console.debug('[AUTH] /api/users/me verification note:', err?.message);
                if (!cancelled && (isTerminalAuthError(err) || isSessionInvalidated())) {
                    clearAuthSession();
                    clearAllApiCaches();
                    setIsAuthenticated(false);
                    setUser(null);
                    setAuthStatus('unauthenticated');
                }
                return null;
            }
        };

        const finishUnauthenticated = () => {
            if (cancelled) return;
            setIsAuthenticated(false);
            setUser(null);
            setAuthError(null);
            setAuthStatus('unauthenticated');
            setLoading(false);
        };

        const finishAuthenticated = (resolvedProfile) => {
            if (cancelled) return;
            setIsAuthenticated(true);
            setUser(resolvedProfile);
            setAuthError(null);
            setAuthStatus('authenticated');
            setLoading(false);
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('bnx-account-changed', {
                    detail: {
                        email: resolvedProfile?.email || '',
                        userId: resolvedProfile?.userId ?? resolvedProfile?.id ?? null
                    }
                }));
            }
        };

        const finishError = (message) => {
            if (cancelled) return;
            setIsAuthenticated(false);
            setUser(null);
            setAuthError(message || 'Unable to verify your session right now. Please try again.');
            setAuthStatus('error');
            setLoading(false);
        };

        const initializeAuth = async () => {
            try {
                if (!cancelled) {
                    setAuthStatus('initializing');
                    setAuthError(null);
                    setLoading(true);
                }

                // 1. Check current tab's isolated session in sessionStorage
                const tabToken = getAccessToken();
                const tabRefreshToken = getRefreshToken();
                const tabProfile = getUserProfile();
                const tabActiveEmail = normalizeEmailKey(getActiveEmail());

                const isTabSessionDead =
                    (tabRefreshToken && isJwtExpired(tabRefreshToken)) ||
                    (tabToken && isJwtExpired(tabToken) && !tabRefreshToken);

                if (isTabSessionDead) {
                    if (tabActiveEmail) removeStoredSession(tabActiveEmail);
                    clearAuthSession();
                    clearAllApiCaches();
                    finishUnauthenticated();
                    return;
                }

                let candidate = null;
                if (tabToken || tabRefreshToken) {
                    candidate = {
                        accessToken: tabToken || '',
                        refreshToken: tabRefreshToken || '',
                        userProfile: tabProfile || null,
                        activeEmail: tabActiveEmail,
                        fromTab: true
                    };
                } else if (!isAuthRoute()) {
                    // 2. Cold-start fallback: only restore stored session automatically on non-auth routes
                    const sessions = getStoredSessions();
                    const emails = Object.keys(sessions || {});
                    if (emails.length > 0) {
                        const targetEmail = normalizeEmailKey((tabActiveEmail && sessions[tabActiveEmail]) ? tabActiveEmail : emails[0]);
                        const targetSession = sessions[targetEmail] || sessions[emails[0]];
                        const targetRefresh = targetSession?.refreshToken || '';
                        const targetAccess = targetSession?.accessToken || '';
                        const isTargetDead =
                            (targetRefresh && isJwtExpired(targetRefresh)) ||
                            (targetAccess && isJwtExpired(targetAccess) && !targetRefresh);

                        if (isTargetDead) {
                            if (targetEmail) removeStoredSession(targetEmail);
                        } else if (targetAccess || targetRefresh) {
                            candidate = {
                                accessToken: targetAccess,
                                refreshToken: targetRefresh,
                                userProfile: targetSession?.userProfile || null,
                                activeEmail: targetEmail,
                                fromTab: false
                            };
                        }
                    }
                }

                // No active session -> display login form immediately without calling protected APIs
                if (!candidate || (!candidate.accessToken && !candidate.refreshToken)) {
                    finishUnauthenticated();
                    return;
                }

                let activeAccessToken = candidate.accessToken;
                let activeRefreshToken = candidate.refreshToken;
                let activeProfile = candidate.userProfile;
                let resolvedEmail = normalizeEmailKey(candidate.activeEmail || activeProfile?.email || '');

                // 3. If access token is missing or expired, refresh securely once with bounded timeout
                const needsRefresh = !activeAccessToken || isJwtExpired(activeAccessToken);
                if (needsRefresh) {
                    if (!activeRefreshToken || isJwtExpired(activeRefreshToken)) {
                        if (resolvedEmail) removeStoredSession(resolvedEmail);
                        clearAuthSession();
                        clearAllApiCaches();
                        finishUnauthenticated();
                        return;
                    }

                    // Ensure tab storage holds the candidate session before calling refreshAccessToken
                    if (!candidate.fromTab) {
                        const payloadFromOld = activeAccessToken ? parseJwt(activeAccessToken) : null;
                        const fallbackEmail = resolvedEmail || normalizeEmailKey(payloadFromOld?.sub || '');
                        const fallbackProfile = activeProfile || (fallbackEmail ? { email: fallbackEmail, userId: payloadFromOld?.userId } : null);
                        setAuthSession({
                            accessToken: activeAccessToken || '',
                            refreshToken: activeRefreshToken,
                            userProfile: fallbackProfile,
                            activeEmail: fallbackEmail
                        });
                        resolvedEmail = fallbackEmail;
                        activeProfile = fallbackProfile;
                    }

                    try {
                        const freshToken = await withTimeout(
                            refreshAccessToken(activeAccessToken || null, {
                                timeoutMs: AUTH_INIT_TIMEOUT_MS,
                                signal: controller?.signal
                            }),
                            AUTH_INIT_TIMEOUT_MS + 1000,
                            'Session refresh timed out. Please check your connection and try again.'
                        );
                        if (cancelled) return;
                        activeAccessToken = freshToken;
                        activeRefreshToken = getRefreshToken() || activeRefreshToken;
                    } catch (refreshErr) {
                        if (cancelled) return;
                        if (isTerminalAuthError(refreshErr) || isSessionInvalidated()) {
                            if (resolvedEmail) removeStoredSession(resolvedEmail);
                            clearAuthSession();
                            clearAllApiCaches();
                            finishUnauthenticated();
                            return;
                        }
                        // Preserve valid session on temporary network/backend unavailability
                        finishError(refreshErr?.message || 'Unable to reach server to refresh your session.');
                        return;
                    }
                }

                // 4. Validate JWT & match or recover user profile
                const jwtPayload = parseJwt(activeAccessToken);
                const jwtEmail = normalizeEmailKey(jwtPayload?.sub || resolvedEmail);
                if (!activeAccessToken || !jwtPayload || !jwtEmail) {
                    if (resolvedEmail) removeStoredSession(resolvedEmail);
                    clearAuthSession();
                    clearAllApiCaches();
                    finishUnauthenticated();
                    return;
                }

                if (activeProfile && doesTokenMatchProfile(activeAccessToken, activeProfile)) {
                    if (!candidate.fromTab || needsRefresh) {
                        setAuthSession({
                            accessToken: activeAccessToken,
                            refreshToken: activeRefreshToken,
                            userProfile: activeProfile,
                            activeEmail: jwtEmail
                        });
                    }
                    finishAuthenticated(activeProfile);
                    if (!isAuthRoute()) {
                        verifyActiveSessionWithServer(activeAccessToken, jwtEmail, activeProfile);
                    }
                    return;
                }

                const minimalProfile = { email: jwtEmail, userId: jwtPayload?.userId };
                setAuthSession({
                    accessToken: activeAccessToken,
                    refreshToken: activeRefreshToken,
                    userProfile: minimalProfile,
                    activeEmail: jwtEmail
                });
                finishAuthenticated(minimalProfile);
                if (!isAuthRoute()) {
                    verifyActiveSessionWithServer(activeAccessToken, jwtEmail, minimalProfile);
                }
            } catch (err) {
                if (cancelled) return;
                console.error('[AUTH] Initialization failed:', err);
                if (isTerminalAuthError(err)) {
                    clearAuthSession();
                    clearAllApiCaches();
                    finishUnauthenticated();
                } else {
                    finishUnauthenticated();
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        initializeAuth();

        return () => {
            cancelled = true;
            try { controller?.abort(); } catch { }
        };
    }, [initRevision]);

    // Automatic Proactive Background Token Renewal:
    // Periodically checks JWT access token expiration and silently refreshes before expiry
    // so active users are never logged out and never experience session interruptions.
    useEffect(() => {
        if (!isAuthenticated) return;

        let lastFocusCheckAt = 0;

        const checkAndRefreshToken = async () => {
            if (isAuthRoute() || isSessionInvalidated()) return;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

            const token = getAccessToken();
            const refreshToken = getRefreshToken();
            if (!token || !refreshToken) return;

            const payload = parseJwt(token);
            if (!payload || !payload.exp) return;

            const expiryMs = payload.exp * 1000;
            const nowMs = Date.now();
            const timeUntilExpiryMs = expiryMs - nowMs;

            // If token expires within 5 minutes (or has already expired), silently refresh in the background
            if (timeUntilExpiryMs <= 5 * 60 * 1000) {
                try {
                    await refreshAccessToken(token);
                } catch (err) {
                    console.debug('[Silent Refresh] Proactive token renewal note:', err?.message);
                }
            }
        };

        // Check on mount or authentication change
        checkAndRefreshToken();

        // Check every 60 seconds
        const timer = setInterval(checkAndRefreshToken, 60 * 1000);

        // Immediate check when user wakes laptop or switches back to tab (throttled)
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                const now = Date.now();
                if (now - lastFocusCheckAt >= 15000) {
                    lastFocusCheckAt = now;
                    checkAndRefreshToken();
                }
            }
        };

        const handleFocusCheck = () => {
            const now = Date.now();
            if (now - lastFocusCheckAt >= 15000) {
                lastFocusCheckAt = now;
                checkAndRefreshToken();
            }
        };

        // Preserve React `user` object identity on routine token refreshes for the SAME user
        // so downstream contexts (MailContext) do not wipe caches or trigger re-fetch loops.
        const handleTokenRefreshed = (e) => {
            const refreshedEmail = normalizeEmailKey(e?.detail?.email || '');
            const activeEmail = normalizeEmailKey(getActiveEmail());
            if (refreshedEmail && activeEmail && refreshedEmail !== activeEmail) {
                return;
            }
            const profile = getUserProfile();
            if (profile) {
                setUser((prev) => {
                    if (!prev) return profile;
                    const prevEmail = normalizeEmailKey(prev.email);
                    const nextEmail = normalizeEmailKey(profile.email);
                    if (prevEmail && nextEmail && prevEmail === nextEmail) {
                        return prev;
                    }
                    return profile;
                });
            }
        };

        const handleSessionEnded = () => {
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('bnx-session-ended'));
            }
            setIsAuthenticated(false);
            setUser(null);
            setAuthError(null);
            setAuthStatus('unauthenticated');
            setLoading(false);
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleFocusCheck);
        window.addEventListener('bnx-token-refreshed', handleTokenRefreshed);
        window.addEventListener('bnx-session-expired', handleSessionEnded);
        window.addEventListener('bnx-external-logout', handleSessionEnded);

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleFocusCheck);
            window.removeEventListener('bnx-token-refreshed', handleTokenRefreshed);
            window.removeEventListener('bnx-session-expired', handleSessionEnded);
            window.removeEventListener('bnx-external-logout', handleSessionEnded);
        };
    }, [isAuthenticated]);

    const login = (data) => {
        if (!data || !data.accessToken) {
            throw new Error('Authentication failed: missing access token');
        }

        const { accessToken, refreshToken, mailboxes, ...profile } = data;
        const jwtPayload = parseJwt(accessToken);

        // Verify JWT userId matches profile userId when both are present
        const responseUserId = profile.userId ?? profile.id;
        if (jwtPayload?.userId != null && responseUserId != null && String(jwtPayload.userId) !== String(responseUserId)) {
            throw new Error('Authentication failed: token identity mismatch');
        }

        const primaryMailbox = mailboxes?.find(m => m.isPrimary) || mailboxes?.[0];
        const userEmail = normalizeEmailKey(primaryMailbox?.email || jwtPayload?.sub || profile.email || '');
        if (!userEmail) {
            throw new Error('Authentication failed: account email missing');
        }

        const fullProfile = {
            ...profile,
            email: userEmail,
            mailboxes
        };

        // 0. Cancel any in-flight refresh or cached responses belonging to the previous account
        resetRefreshState();
        clearAllApiCaches();
        clearAuthSession();

        // 1. Store tab-isolated session in sessionStorage
        setAuthSession({
            accessToken,
            refreshToken,
            userProfile: fullProfile,
            activeEmail: userEmail
        });

        // 2. Register account in multi-account directory in localStorage for the account switcher
        saveStoredSession(userEmail, {
            accessToken,
            refreshToken,
            userProfile: fullProfile
        });

        // Dispatch local event in current tab so contexts reload strictly for the new account
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('bnx-label-prefs-changed', { detail: { accountChanged: true, email: userEmail } }));
            window.dispatchEvent(new CustomEvent('bnx-account-changed', { detail: { email: userEmail } }));
        }

        setAuthError(null);
        setAuthStatus('authenticated');
        setLoading(false);
        setIsAuthenticated(true);
        setUser(fullProfile);
    };

    const switchAccount = (email) => {
        const cleanEmail = normalizeEmailKey(email);
        const sessions = getStoredSessions();
        const targetSession = sessions[cleanEmail] || sessions[email];
        if (!targetSession) return;

        // Clear any pending refreshes and caches from previous account before switching
        resetRefreshState();
        clearAllApiCaches();
        clearAuthSession();

        // Switch only THIS tab's active session
        setAuthSession({
            accessToken: targetSession.accessToken,
            refreshToken: targetSession.refreshToken || '',
            userProfile: targetSession.userProfile,
            activeEmail: cleanEmail || email
        });

        setAuthError(null);
        setAuthStatus('authenticated');
        setLoading(false);
        setIsAuthenticated(true);
        setUser(targetSession.userProfile);

        // Reload the app in this tab to re-initialize mailbox state and websockets cleanly
        window.location.href = "/inbox";
    };

    const logout = async () => {
        const activeEmail = normalizeEmailKey(getActiveEmail());
        const refreshToken = getRefreshToken();

        resetRefreshState();
        clearAllApiCaches();

        try {
            if (refreshToken) {
                await authAPI.logout(refreshToken);
            }
        } catch (error) {
            console.error('Backend logout failed:', error);
        } finally {
            // Remove active email from stored sessions
            if (activeEmail) {
                removeStoredSession(activeEmail);
            }

            // Clear THIS tab's session
            clearAuthSession();
            clearAvatarCache();

            // Find another active account if available
            const sessions = getStoredSessions();
            const remainingEmails = Object.keys(sessions);

            if (remainingEmails.length > 0) {
                const nextEmail = normalizeEmailKey(remainingEmails[0]);
                const nextSession = sessions[nextEmail] || sessions[remainingEmails[0]];

                setAuthSession({
                    accessToken: nextSession.accessToken,
                    refreshToken: nextSession.refreshToken || '',
                    userProfile: nextSession.userProfile,
                    activeEmail: nextEmail
                });

                setAuthError(null);
                setAuthStatus('authenticated');
                setLoading(false);
                setIsAuthenticated(true);
                setUser(nextSession.userProfile);
                window.location.href = "/inbox";
            } else {
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('bnx-label-prefs-changed', { detail: { accountChanged: true } }));
                }
                setAuthError(null);
                setAuthStatus('unauthenticated');
                setLoading(false);
                setIsAuthenticated(false);
                setUser(null);
                window.location.href = "/login";
            }
        }
    };

    const logoutAll = async () => {
        const sessions = getStoredSessions();

        resetRefreshState();
        clearAllApiCaches();

        // Call backend logout for all active refresh tokens in parallel
        await Promise.allSettled(
            Object.values(sessions).map(async (sess) => {
                if (sess.refreshToken) {
                    try {
                        await authAPI.logout(sess.refreshToken);
                    } catch (e) { }
                }
            })
        );

        clearAuthSession();
        clearAllStoredSessions();
        clearAvatarCache();

        setAuthError(null);
        setAuthStatus('unauthenticated');
        setLoading(false);
        setIsAuthenticated(false);
        setUser(null);
        window.location.href = "/login";
    };

    const getSessions = () => {
        const sessions = getStoredSessions();
        if (!sessions || typeof sessions !== 'object') return [];
        return Object.keys(sessions)
            .map(email => {
                const s = sessions[email];
                if (!s) return null;
                const profile = s.userProfile || { email };
                if (typeof profile === 'object' && profile !== null) {
                    if (!profile.email) profile.email = email;
                    return profile;
                }
                return { email };
            })
            .filter(profile => Boolean(profile && typeof profile === 'object' && profile.email));
    };

    return (
        <AuthContext.Provider value={{
            isAuthenticated,
            user,
            loading,
            authStatus,
            authError,
            retryAuthInitialization,
            login,
            logout,
            logoutAll,
            switchAccount,
            getSessions
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        return {
            isAuthenticated: false,
            user: null,
            loading: false,
            authStatus: 'unauthenticated',
            authError: null,
            retryAuthInitialization: () => { },
            login: async () => { },
            logout: () => { },
            logoutAll: () => { },
            switchAccount: () => { },
            getSessions: () => { }
        };
    }
    return context;
};
