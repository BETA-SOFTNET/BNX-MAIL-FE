import axios from 'axios';
import toast from 'react-hot-toast';
import { API_ENDPOINTS } from '../Data/constants';
import chatCache from './chatCache';
import {
    getAccessToken,
    setAccessToken,
    getRefreshToken,
    setRefreshToken,
    getActiveEmail,
    getUserProfile,
    setAuthSession,
    clearAuthSession,
    getStoredSessions,
    saveStoredSession,
    saveAllStoredSessions,
    getSessionGeneration,
    normalizeEmailKey,
    isAuthRoute,
    doesTokenMatchProfile,
    withSessionRefreshLock,
    isJwtExpired
} from '../utils/tokenStorage';

export const getApiBaseUrl = () => {
    let raw = (import.meta.env.VITE_API_URL || '').trim();
    if (raw) {
        // Strip trailing slashes
        raw = raw.replace(/\/+$/, '');
        // Ensure proper protocol if missing (prevents browser parsing host:port as an unknown scheme)
        if (!/^https?:\/\//i.test(raw)) {
            if (raw.startsWith('//')) {
                raw = (typeof window !== 'undefined' ? window.location.protocol : 'https:') + raw;
            } else if (raw.startsWith('localhost') || raw.startsWith('127.0.0.1')) {
                raw = `http://${raw}`;
            } else {
                raw = `https://${raw}`;
            }
        }
        return raw;
    }
    if (typeof window !== 'undefined') {
        const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (isLocal) {
            return ''; // Use Vite dev proxy
        }
        return 'https://api.bnxmail.com';
    }
    return 'https://api.bnxmail.com';
};

const API_BASE_URL = getApiBaseUrl();

// console.log('🔧 API Base URL:', API_BASE_URL);

export const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 60000,
    withCredentials: false,
});

// Standalone unintercepted Axios instance specifically for auth refresh / token exchange
export const authClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 30000,
    withCredentials: false,
});

// In-flight GET request deduplication pool to prevent redundant concurrent network roundtrips
const inFlightGetRequests = new Map();

export const invalidateInFlightRequests = (urlPattern) => {
    if (!urlPattern) {
        inFlightGetRequests.clear();
        return;
    }
    for (const key of inFlightGetRequests.keys()) {
        if (key.includes(urlPattern)) {
            inFlightGetRequests.delete(key);
        }
    }
};

const rawApiRequest = api.request.bind(api);

const subscribeWithCallerSignal = (entry, callerSignal) => {
    if (!entry) return Promise.reject(new axios.CanceledError('canceled'));
    if (!callerSignal) {
        entry.activeSubscribers += 1;
        return entry.promise.finally(() => {
            entry.activeSubscribers = Math.max(0, entry.activeSubscribers - 1);
        });
    }
    if (callerSignal.aborted) {
        return Promise.reject(new axios.CanceledError('canceled'));
    }
    entry.activeSubscribers += 1;
    return new Promise((resolve, reject) => {
        let settled = false;
        const onAbort = () => {
            if (settled) return;
            settled = true;
            entry.activeSubscribers = Math.max(0, entry.activeSubscribers - 1);
            if (entry.activeSubscribers === 0) {
                try { entry.controller?.abort(); } catch { }
            }
            reject(new axios.CanceledError('canceled'));
        };
        callerSignal.addEventListener('abort', onAbort, { once: true });
        entry.promise
            .then((res) => {
                if (settled) return;
                settled = true;
                entry.activeSubscribers = Math.max(0, entry.activeSubscribers - 1);
                callerSignal.removeEventListener('abort', onAbort);
                resolve(res);
            })
            .catch((err) => {
                if (settled) return;
                settled = true;
                entry.activeSubscribers = Math.max(0, entry.activeSubscribers - 1);
                callerSignal.removeEventListener('abort', onAbort);
                reject(err);
            });
    });
};

api.request = function (configOrUrl, maybeConfig) {
    let config = {};
    if (typeof configOrUrl === 'string') {
        config = maybeConfig ? { ...maybeConfig } : {};
        config.url = configOrUrl;
    } else {
        config = configOrUrl ? { ...configOrUrl } : {};
    }

    const method = (config.method || 'get').toLowerCase();

    // On mutations, invalidate matching cached in-flight requests
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
        const url = config.url || '';
        if (url.includes('/settings')) invalidateInFlightRequests('/settings');
        if (url.includes('/users')) invalidateInFlightRequests('/users');
        if (url.includes('/signatures')) invalidateInFlightRequests('/signatures');
        if (url.includes('/casbox')) invalidateInFlightRequests('/casbox');
        if (url.includes('/mail')) invalidateInFlightRequests('/mail');
        return rawApiRequest(config);
    }

const buildCanonicalGetKey = (config) => {
    const rawUrl = String(config?.url || '');
    const [basePath, rawQuery = ''] = rawUrl.split('?');
    const searchParams = new URLSearchParams(rawQuery);
    if (config?.params && typeof config.params === 'object') {
        Object.keys(config.params).forEach((k) => {
            const val = config.params[k];
            if (val !== undefined && val !== null) {
                searchParams.append(k, String(val));
            }
        });
    }
    const sortedParams = Array.from(searchParams.entries()).sort((a, b) =>
        a[0] === b[0] ? String(a[1]).localeCompare(String(b[1])) : a[0].localeCompare(b[0])
    );
    const canonicalQuery = sortedParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

    let accountScope = normalizeEmailKey(getActiveEmail());
    if (!config?._interceptorAuth && hasExplicitAuthHeader(config)) {
        const rawAuth = typeof config.headers.get === 'function'
            ? config.headers.get('Authorization')
            : (config.headers['Authorization'] || config.headers['authorization']);
        const rawToken = String(rawAuth || '').replace(/^Bearer\s+/i, '').trim();
        const payload = rawToken ? parseJwt(rawToken) : null;
        accountScope = normalizeEmailKey(payload?.sub || '') || (rawToken ? `tok:${rawToken.slice(-16)}` : accountScope);
    }

    const respType = config?.responseType || 'json';
    return `GET:${basePath}?${canonicalQuery}#${accountScope}#${respType}`;
};

    // Only deduplicate idempotent GET requests
    if (method === 'get' && !config.skipDeduplication) {
        const dedupeKey = buildCanonicalGetKey(config);
        const callerSignal = config.signal || null;

        const existingEntry = inFlightGetRequests.get(dedupeKey);
        if (existingEntry) {
            if (!existingEntry.controller?.signal?.aborted) {
                return subscribeWithCallerSignal(existingEntry, callerSignal);
            }
            inFlightGetRequests.delete(dedupeKey);
        }

        const sharedController = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const sessionSignal = sessionAbortController?.signal;
        const onSessionAbort = () => {
            try { sharedController?.abort(); } catch { }
        };
        if (sessionSignal) {
            if (sessionSignal.aborted) {
                try { sharedController?.abort(); } catch { }
            } else {
                sessionSignal.addEventListener('abort', onSessionAbort, { once: true });
            }
        }

        const sharedConfig = {
            ...config,
            signal: sharedController ? sharedController.signal : sessionSignal,
        };

        const entry = {
            controller: sharedController,
            activeSubscribers: 0,
            promise: null,
        };

        entry.promise = rawApiRequest(sharedConfig).finally(() => {
            if (sessionSignal) {
                try { sessionSignal.removeEventListener('abort', onSessionAbort); } catch { }
            }
            if (inFlightGetRequests.get(dedupeKey) === entry) {
                inFlightGetRequests.delete(dedupeKey);
            }
        });

        inFlightGetRequests.set(dedupeKey, entry);
        return subscribeWithCallerSignal(entry, callerSignal);
    }

    return rawApiRequest(config);
};

// Axios binds method shorthands (`api.get`, `api.post`, etc.) to internal `context.request`, bypassing overrides on `api.request`.
// Route shorthands explicitly through `api.request` so GET deduplication, caller AbortSignal ref-counting, and mutation invalidation apply everywhere.
['get', 'delete', 'head', 'options'].forEach((m) => {
    api[m] = (url, config = {}) => api.request({ ...config, method: m, url });
});
['post', 'put', 'patch'].forEach((m) => {
    api[m] = (url, data, config = {}) => api.request({ ...config, method: m, url, data });
});

// Helper to set Authorization header cleanly across AxiosHeaders or standard objects
export const setAuthHeader = (config, token) => {
    if (!token) return;
    if (!config.headers) {
        config.headers = {};
    }
    if (typeof config.headers.set === 'function') {
        config.headers.set('Authorization', `Bearer ${token}`);
    }
    config.headers['Authorization'] = `Bearer ${token}`;
    if (config.headers['authorization']) {
        delete config.headers['authorization'];
    }
};

const hasExplicitAuthHeader = (config) => {
    if (!config || !config.headers) return false;
    if (typeof config.headers.get === 'function' && config.headers.get('Authorization')) {
        return true;
    }
    return Boolean(config.headers['Authorization'] || config.headers['authorization']);
};

const extractPathname = (url) => {
    if (!url || typeof url !== 'string') return '';
    try {
        if (/^https?:\/\//i.test(url)) {
            return new URL(url).pathname || '';
        }
    } catch { }
    return url.split('?')[0].split('#')[0];
};

export const isAuthEndpoint = (url) => {
    const pathname = extractPathname(url);
    if (!pathname) return false;
    return (
        pathname.startsWith('/api/auth/login') ||
        pathname.startsWith('/api/auth/refresh') ||
        pathname.startsWith('/api/auth/register') ||
        pathname.startsWith('/api/auth/forgot-password') ||
        pathname === '/api/auth/reset-password' ||
        pathname === '/api/auth/username-suggestions' ||
        pathname.startsWith('/api/auth/child/') ||
        pathname === '/api/auth/system-status' ||
        pathname === '/api/auth/appeal' ||
        pathname === '/api/auth/verify-business' ||
        pathname === '/api/auth/send-mobile-otp' ||
        pathname === '/api/auth/verify-mobile-otp' ||
        pathname === '/api/auth/fetch-gstins' ||
        pathname.startsWith('/api/verification/status') ||
        pathname === '/api/verification/webhook' ||
        pathname === '/api/oauth/token' ||
        pathname === '/api/oauth/check-session' ||
        pathname === '/api/oauth/introspect' ||
        pathname === '/api/oauth/revoke' ||
        pathname.startsWith('/api/users/profile-picture/') ||
        pathname.startsWith('/api/mail/public/')
    );
};

// Safely parse JWT to inspect expiration without external dependencies
export const parseJwt = (token) => {
    if (!token || typeof token !== 'string') return null;
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = base64.length % 4;
        if (pad) {
            base64 += '='.repeat(4 - pad);
        }
        const jsonPayload = decodeURIComponent(
            atob(base64)
                .split('')
                .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
        );
        return JSON.parse(jsonPayload);
    } catch (e) {
        return null;
    }
};

// Singleton in-flight refresh promise and request queue to prevent duplicate concurrent calls
let refreshPromise = null;
let isRefreshing = false;
let failedQueue = [];
let isHandlingExpiry = false;
let sessionInvalidated = false;
let activeRefreshController = null;
let sessionAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;

export const isSessionInvalidated = () => sessionInvalidated;

export const getSessionAbortSignal = () => sessionAbortController?.signal;

export const abortPendingSessionRequests = () => {
    try {
        if (sessionAbortController) {
            sessionAbortController.abort();
        }
    } catch { }
    sessionAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
};

export const isMailboxAuthError = (error) => {
    const data = error?.response?.data || {};
    const code = String(data?.errorCode || data?.data?.errorCode || '').toUpperCase();
    return (
        code === 'MAILBOX_AUTH_FAILED' ||
        code === 'MAILBOX_SESSION_MISSING' ||
        Boolean(data?.data?.mailboxAuthError)
    );
};

// Track temporary per-account IMAP connection-limit cooldowns (e.g., Dovecot mail_max_userip_connections=10)
const imapCooldownUntilByAccount = new Map();

export const isImapConnectionLimitError = (error) => {
    if (!error) return false;
    const status = error?.response?.status;
    const data = error?.response?.data || {};
    const code = String(data?.errorCode || data?.data?.errorCode || '').toUpperCase();
    if (code === 'IMAP_CONNECTION_LIMIT') return true;
    const rawMsg = [
        data?.message,
        data?.error,
        data?.data?.message,
        error?.message
    ].filter(Boolean).join(' ').toLowerCase();
    if (
        rawMsg.includes('mail_max_userip_connections') ||
        rawMsg.includes('maximum number of connections') ||
        rawMsg.includes('too many simultaneous connections') ||
        rawMsg.includes('connection limit reached') ||
        (status === 503 && rawMsg.includes('imap'))
    ) {
        return true;
    }
    return false;
};

export const notifyImapRateLimitCooldown = (email = null, cooldownMs = 15000) => {
    const key = normalizeEmailKey(email || getActiveEmail()) || '__default__';
    const nextUntil = Date.now() + Math.max(1000, cooldownMs);
    const prevUntil = imapCooldownUntilByAccount.get(key) || 0;
    if (nextUntil > prevUntil) {
        imapCooldownUntilByAccount.set(key, nextUntil);
    }
};

export const getImapCooldownRemainingMs = (email = null) => {
    const key = normalizeEmailKey(email || getActiveEmail()) || '__default__';
    const until = imapCooldownUntilByAccount.get(key) || 0;
    const remaining = until - Date.now();
    if (remaining <= 0) {
        imapCooldownUntilByAccount.delete(key);
        return 0;
    }
    return remaining;
};

export const clearImapCooldown = (email = null) => {
    if (!email) {
        imapCooldownUntilByAccount.clear();
        return;
    }
    const key = normalizeEmailKey(email) || '__default__';
    imapCooldownUntilByAccount.delete(key);
};

export const isTerminalAuthError = (error) => {
    if (!error) return false;
    if (error.isTerminalAuthFailure || error.isSessionExpired) return true;
    const data = error?.response?.data || {};
    const code = String(data?.errorCode || data?.data?.errorCode || '').toUpperCase();
    return (
        code === 'SESSION_INVALIDATED' ||
        code === 'SESSION_REVOKED' ||
        code === 'REFRESH_TOKEN_INVALID' ||
        code === 'ACCOUNT_SUSPENDED_OR_MISMATCH'
    );
};

const isExplicitRefreshRejectionError = (error) => {
    if (!error) return false;
    if (error.isTerminalAuthFailure) return true;
    if (axios.isCancel(error) || error?.name === 'CanceledError') return false;
    const msg = String(error?.message || '').toLowerCase();
    if (msg === 'no refresh token available' || msg === 'refreshed token identity mismatch' || msg === 'refresh token expired') {
        return true;
    }
    const status = error?.response?.status;
    const data = error?.response?.data || {};
    const errorCode = String(data?.errorCode || '').toUpperCase();
    if (errorCode === 'REFRESH_TEMPORARY_ERROR') return false;
    if (status === 403) return true;
    if (status === 401) {
        if (errorCode === 'REFRESH_TOKEN_INVALID') return true;
        const refreshMsg = String(data.message || data.error || '').toLowerCase();
        return (
            !refreshMsg ||
            refreshMsg.includes('expired') ||
            refreshMsg.includes('revoked') ||
            refreshMsg.includes('not in database') ||
            refreshMsg.includes('invalid') ||
            refreshMsg.includes('required') ||
            refreshMsg.includes('not associated')
        );
    }
    return false;
};

const processQueue = (error, token = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

export const resetRefreshState = () => {
    try { activeRefreshController?.abort(); } catch { }
    activeRefreshController = null;
    abortPendingSessionRequests();
    inFlightGetRequests.clear();
    const cancelErr = new axios.CanceledError('Account session changed');
    processQueue(cancelErr, null);
    refreshPromise = null;
    isRefreshing = false;
    isHandlingExpiry = false;
    sessionInvalidated = false;
    try {
        toast.dismiss('bnx-session-expired');
        toast.dismiss('bnx-mailbox-auth-error');
    } catch { }
};

export const clearAllApiCaches = () => {
    inFlightGetRequests.clear();
    cachedStorageQuota = null;
    cachedStorageQuotaEmail = '';
    lastStorageQuotaFetch = 0;
    inFlightStorageQuotaPromise = null;
    chatCache.clearAll();
};

const handleSessionExpiry = () => {
    if (isHandlingExpiry) return;
    isHandlingExpiry = true;
    sessionInvalidated = true;

    const expiryErr = new axios.CanceledError('Session expired');
    expiryErr.isSessionExpired = true;
    expiryErr.isTerminalAuthFailure = true;
    processQueue(expiryErr, null);
    abortPendingSessionRequests();

    const activeEmail = normalizeEmailKey(getActiveEmail());
    const sessions = getStoredSessions();

    if (activeEmail && sessions[activeEmail]) {
        delete sessions[activeEmail];
        saveAllStoredSessions(sessions);
    }

    // Clean up current tab's session and caches without silently switching to another account
    clearAuthSession();
    clearAllApiCaches();

    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('bnx-session-expired', {
            detail: { email: activeEmail }
        }));
    }

    if (isAuthRoute()) {
        isHandlingExpiry = false;
        return;
    }

    try {
        toast.error('Session expired. Please login again.', { id: 'bnx-session-expired' });
    } catch { }

    if (typeof window !== 'undefined') {
        setTimeout(() => {
            if (!isAuthRoute()) {
                window.location.replace('/login');
            }
        }, 50);
    }
};

export const refreshAccessToken = async (staleAccessToken = null, options = {}) => {
    if (sessionInvalidated && !isAuthRoute()) {
        const expiredErr = new Error('Session expired');
        expiredErr.isTerminalAuthFailure = true;
        expiredErr.isSessionExpired = true;
        return Promise.reject(expiredErr);
    }

    const wrapCallerWait = (promise) => {
        const callerSignal = options?.signal;
        if (!callerSignal) return promise;
        if (callerSignal.aborted) {
            return Promise.reject(new axios.CanceledError('canceled'));
        }
        return new Promise((resolve, reject) => {
            const onAbort = () => reject(new axios.CanceledError('canceled'));
            callerSignal.addEventListener('abort', onAbort, { once: true });
            promise.then(
                (val) => {
                    callerSignal.removeEventListener('abort', onAbort);
                    resolve(val);
                },
                (err) => {
                    callerSignal.removeEventListener('abort', onAbort);
                    reject(err);
                }
            );
        });
    };

    if (refreshPromise) {
        return wrapCallerWait(refreshPromise);
    }

    const startedGen = getSessionGeneration();
    const startedEmail = normalizeEmailKey(getActiveEmail());
    const initialAccess = staleAccessToken || getAccessToken();
    const timeoutMs = Number(options?.timeoutMs) > 0 ? Number(options.timeoutMs) : 15000;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeRefreshController = controller;

    isRefreshing = true;
    let currentRefreshPromise = null;

    currentRefreshPromise = withSessionRefreshLock(startedEmail, async () => {
        let timeoutId = null;
        let timedOut = false;
        try {
            if (controller?.signal?.aborted || getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
                throw new axios.CanceledError('Stale token refresh ignored after account change');
            }

            if (sessionInvalidated) {
                const err = new Error('Session expired');
                err.isTerminalAuthFailure = true;
                err.isSessionExpired = true;
                throw err;
            }

            // If another tab for the SAME account already completed a refresh while we waited for the lock,
            // adopt the freshly stored valid access token without sending a duplicate refresh HTTP request.
            const latestAccess = getAccessToken();
            const storedSession = startedEmail ? getStoredSessions()[startedEmail] : null;
            const candidateAccess = latestAccess || storedSession?.accessToken;
            if (
                candidateAccess &&
                candidateAccess !== initialAccess &&
                !isJwtExpired(candidateAccess, 60000) &&
                (!startedEmail || doesTokenMatchProfile(candidateAccess, storedSession?.userProfile || startedEmail))
            ) {
                setAccessToken(candidateAccess);
                if (storedSession?.refreshToken) {
                    setRefreshToken(storedSession.refreshToken);
                }
                processQueue(null, candidateAccess);
                return candidateAccess;
            }

            const refreshToken = getRefreshToken();
            if (!refreshToken) {
                const noTokenErr = new Error('No refresh token available');
                noTokenErr.isTerminalAuthFailure = true;
                throw noTokenErr;
            }

            if (isJwtExpired(refreshToken)) {
                const expRefreshErr = new Error('Refresh token expired');
                expRefreshErr.isTerminalAuthFailure = true;
                throw expRefreshErr;
            }

            const refreshTimeout = new Promise((_, reject) => {
                timeoutId = setTimeout(() => {
                    timedOut = true;
                    try { controller?.abort(); } catch { }
                    const tErr = new Error('Session refresh timed out. Please check your connection and try again.');
                    tErr.code = 'ECONNABORTED';
                    tErr.isTimeout = true;
                    reject(tErr);
                }, timeoutMs);
            });

            const invokeRefreshPost = async () => {
                const startedAt = Date.now();
                try {
                    return await Promise.race([
                        authClient.post(
                            API_ENDPOINTS.AUTH.REFRESH,
                            { refreshToken },
                            {
                                skipAuthInterceptor: true,
                                timeout: timeoutMs,
                                signal: controller?.signal,
                            }
                        ),
                        refreshTimeout
                    ]);
                } catch (postErr) {
                    const elapsedMs = Date.now() - startedAt;
                    const status = postErr?.response?.status;
                    const isQuickTransient =
                        !timedOut &&
                        !controller?.signal?.aborted &&
                        !isExplicitRefreshRejectionError(postErr) &&
                        (status === 502 || status === 503 || status === 504 || !postErr?.response) &&
                        elapsedMs < Math.max(1000, timeoutMs - 2500);
                    if (!isQuickTransient) {
                        throw postErr;
                    }
                    await new Promise((resolve) => setTimeout(resolve, 450));
                    if (timedOut || controller?.signal?.aborted || getSessionGeneration() !== startedGen) {
                        throw postErr;
                    }
                    return await Promise.race([
                        authClient.post(
                            API_ENDPOINTS.AUTH.REFRESH,
                            { refreshToken },
                            {
                                skipAuthInterceptor: true,
                                timeout: Math.max(2000, timeoutMs - elapsedMs - 450),
                                signal: controller?.signal,
                            }
                        ),
                        refreshTimeout
                    ]);
                }
            };

            const res = await invokeRefreshPost();

            // Abort updating storage if the active account or session changed while refresh was in flight
            if (getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
                throw new axios.CanceledError('Stale token refresh ignored after account change');
            }

            // Extract tokens from ApiResponse structure: res.data.data or res.data
            const responseData = res.data?.data || res.data || {};
            const newAccessToken = responseData.accessToken;
            const newRefreshToken = responseData.refreshToken || refreshToken;

            if (!newAccessToken) {
                throw new Error('No access token in refresh response');
            }

            // Verify refreshed token belongs to the account that initiated refresh
            if (startedEmail && !doesTokenMatchProfile(newAccessToken, {
                email: startedEmail,
                mailboxes: responseData.mailboxes,
                username: responseData.username
            }) && !doesTokenMatchProfile(newAccessToken, startedEmail)) {
                const mismatchErr = new Error('Refreshed token identity mismatch');
                mismatchErr.isTerminalAuthFailure = true;
                throw mismatchErr;
            }

            // Double-check generation again right before committing tokens
            if (getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
                throw new axios.CanceledError('Stale token refresh ignored after account change');
            }

            // Persist tokens isolated to this tab's sessionStorage
            setAccessToken(newAccessToken);
            setRefreshToken(newRefreshToken);

            // Sync multi-account sessions store strictly for startedEmail
            if (startedEmail) {
                const currentProfile = getUserProfile();
                saveStoredSession(startedEmail, {
                    accessToken: newAccessToken,
                    refreshToken: newRefreshToken,
                    ...(currentProfile && normalizeEmailKey(currentProfile.email) === startedEmail ? { userProfile: currentProfile } : {})
                });
            }

            // Resolve all requests queued in failedQueue with the fresh access token
            processQueue(null, newAccessToken);

            // Notify WebSocket and active listeners of token rotation within the current tab
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('bnx-token-refreshed', {
                    detail: { accessToken: newAccessToken, refreshToken: newRefreshToken, email: startedEmail }
                }));
            }

            return newAccessToken;
        } catch (error) {
            if (timedOut && (axios.isCancel(error) || error?.name === 'AbortError' || error?.name === 'CanceledError')) {
                const tErr = new Error('Session refresh timed out. Please check your connection and try again.');
                tErr.code = 'ECONNABORTED';
                tErr.isTimeout = true;
                processQueue(tErr, null);
                throw tErr;
            }
            if (isExplicitRefreshRejectionError(error)) {
                error.isTerminalAuthFailure = true;
                error.isSessionExpired = true;
                processQueue(error, null);
                if (getSessionGeneration() === startedGen) {
                    handleSessionExpiry();
                }
            } else {
                processQueue(error, null);
            }
            throw error;
        } finally {
            if (timeoutId) clearTimeout(timeoutId);
            if (refreshPromise === currentRefreshPromise) {
                refreshPromise = null;
                isRefreshing = false;
            }
            if (activeRefreshController === controller) {
                activeRefreshController = null;
            }
        }
    }, { signal: controller?.signal });

    refreshPromise = currentRefreshPromise;
    return wrapCallerWait(currentRefreshPromise);
};

// Request Interceptor
api.interceptors.request.use(
    async (config) => {
        // Fast-fail if browser is completely offline to avoid hung requests and timeouts
        if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.onLine === false) {
            const offlineErr = new Error('Network connection is offline');
            offlineErr.code = 'ERR_NETWORK_OFFLINE';
            return Promise.reject(offlineErr);
        }

        if (isAuthEndpoint(config.url) || config.skipAuthInterceptor) {
            return config;
        }

        if (sessionInvalidated && !isAuthRoute()) {
            const expiredErr = new axios.CanceledError('Session expired');
            expiredErr.isSessionExpired = true;
            expiredErr.isTerminalAuthFailure = true;
            return Promise.reject(expiredErr);
        }

        const reqGen = config._sessionGeneration !== undefined ? config._sessionGeneration : getSessionGeneration();
        config._sessionGeneration = reqGen;
        config._requestEmail = config._requestEmail || normalizeEmailKey(getActiveEmail());

        // Automatically bind per-session abort signal so account changes or session expiry cancel in-flight calls
        if (!config.signal && sessionAbortController?.signal) {
            config.signal = sessionAbortController.signal;
        }

        if (!config._interceptorAuth && hasExplicitAuthHeader(config)) {
            config._requestStartedAt = Date.now();
            return config;
        }

        // If a token refresh is currently in flight, wait for it so pending requests use the fresh token
        let waitedOnRefresh = false;
        let lastRefreshWaitError = null;
        if (refreshPromise) {
            waitedOnRefresh = true;
            try {
                const freshToken = await refreshPromise;
                if (config.signal?.aborted) {
                    return Promise.reject(new axios.CanceledError('canceled'));
                }
                if (getSessionGeneration() !== reqGen || sessionInvalidated) {
                    return Promise.reject(new axios.CanceledError('Session changed or expired before request dispatch'));
                }
                if (freshToken) {
                    config._sentToken = freshToken;
                    config._interceptorAuth = true;
                    config._requestStartedAt = Date.now();
                    setAuthHeader(config, freshToken);
                    return config;
                }
            } catch (e) {
                lastRefreshWaitError = e;
                if (getSessionGeneration() !== reqGen || sessionInvalidated || isTerminalAuthError(e)) {
                    const cancelOrAuthErr = new axios.CanceledError('Session expired before request dispatch');
                    cancelOrAuthErr.isSessionExpired = true;
                    cancelOrAuthErr.isTerminalAuthFailure = true;
                    return Promise.reject(cancelOrAuthErr);
                }
            }
        }

        let token = getAccessToken();
        const refreshToken = getRefreshToken();

        if (!token && !refreshToken) {
            const noAuthErr = new axios.CanceledError('No active authentication session');
            noAuthErr.isSessionExpired = true;
            return Promise.reject(noAuthErr);
        }

        if (token) {
            const payload = parseJwt(token);
            if (payload && payload.exp) {
                const expiryMs = payload.exp * 1000;
                const nowMs = Date.now();
                const isAlreadyExpired = nowMs >= expiryMs;

                // If token expires within 60 seconds or is already expired, proactively refresh
                if (nowMs >= expiryMs - 60000) {
                    if (waitedOnRefresh && lastRefreshWaitError) {
                        if (isAlreadyExpired) {
                            return Promise.reject(lastRefreshWaitError);
                        }
                        // Token has not expired yet; proceed with it instead of spawning a second refresh burst
                    } else if (!refreshToken) {
                        if (isAlreadyExpired) {
                            handleSessionExpiry();
                            const err = new axios.CanceledError('Session expired');
                            err.isSessionExpired = true;
                            err.isTerminalAuthFailure = true;
                            return Promise.reject(err);
                        }
                    } else {
                        try {
                            token = await refreshAccessToken(token);
                        } catch (e) {
                            if (sessionInvalidated || isTerminalAuthError(e) || isAlreadyExpired) {
                                return Promise.reject(e);
                            }
                            // Only fall back to existing token if it has NOT expired yet and failure was transient
                        }
                    }
                }
            }
        } else if (refreshToken) {
            if (waitedOnRefresh && lastRefreshWaitError) {
                return Promise.reject(lastRefreshWaitError);
            }
            try {
                token = await refreshAccessToken();
            } catch (e) {
                return Promise.reject(e);
            }
        }

        if (config.signal?.aborted) {
            return Promise.reject(new axios.CanceledError('canceled'));
        }

        if (getSessionGeneration() !== reqGen || sessionInvalidated) {
            const abortErr = new axios.CanceledError('Account changed or session expired before request dispatch');
            abortErr.isSessionExpired = sessionInvalidated;
            return Promise.reject(abortErr);
        }

        if (token) {
            config._sentToken = token;
            config._interceptorAuth = true;
            setAuthHeader(config, token);
        }
        if (typeof FormData !== 'undefined' && config.data instanceof FormData && config.headers) {
            if (typeof config.headers.delete === 'function') {
                config.headers.delete('Content-Type');
            } else {
                delete config.headers['Content-Type'];
            }
        }
        config._requestStartedAt = Date.now();

        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Response Interceptor for Token Refresh
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        // Silently ignore intentional request cancellations (e.g. AbortController when switching pages/chats/accounts)
        if (axios.isCancel(error) || error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED' || error?.message === 'canceled') {
            return Promise.reject(error);
        }

        const originalRequest = error.config;
        if (originalRequest?._sessionGeneration !== undefined && originalRequest._sessionGeneration !== getSessionGeneration()) {
            return Promise.reject(new axios.CanceledError('Stale response from previous account ignored'));
        }
        const method = (originalRequest?.method || 'get').toLowerCase();
        const isGetRequest = method === 'get';
        const isAuthReq = isAuthEndpoint(originalRequest?.url);

        if (error.response?.status === 503 && error.response?.data?.error === 'maintenance_mode') {
            if (window.location.pathname !== '/maintenance') {
                window.location.href = '/maintenance';
            }
            return Promise.reject(error);
        }

        // Bounded retries with exponential backoff and jitter for eligible idempotent GET requests
        // encountering timeouts, HTTP/2 ping/stream drops, network resets, or 502/503/504
        const status = error.response?.status;
        const errMsg = typeof error.message === 'string' ? error.message : '';
        const errCode = String(error.code || '').toUpperCase();
        const isTimeout = errCode === 'ECONNABORTED' || errCode === 'ETIMEDOUT' || errMsg.toLowerCase().includes('timeout');
        const isNetworkOrHttp2Error = (!isTimeout && !error.response) ||
            errCode === 'ERR_NETWORK' ||
            errCode === 'ECONNRESET' ||
            errCode === 'ECONNREFUSED' ||
            (
                errMsg.includes('Network Error') ||
                errMsg.includes('Failed to fetch') ||
                errMsg.includes('ERR_HTTP2_PING_FAILED') ||
                errMsg.includes('ERR_HTTP2_PROTOCOL_ERROR') ||
                errMsg.includes('ERR_HTTP2_RST_STREAM') ||
                errMsg.includes('ERR_HTTP2_SERVER_REFUSED_STREAM') ||
                errMsg.includes('ERR_TIMED_OUT') ||
                errMsg.includes('ERR_CONNECTION_RESET') ||
                errMsg.includes('ERR_CONNECTION_CLOSED') ||
                errMsg.includes('ERR_CONNECTION_ABORTED')
            );
        const isImapLimit = isImapConnectionLimitError(error);
        if (isImapLimit) {
            notifyImapRateLimitCooldown(getActiveEmail(), 15000);
        }

        const isMailboxAuthErr = isMailboxAuthError(error);
        const isRetryableHttpStatus = !isImapLimit && !isMailboxAuthErr && (
            status === 408 ||
            status === 429 ||
            status === 500 ||
            status === 502 ||
            status === 503 ||
            status === 504
        );

        const elapsedMs = originalRequest?._requestStartedAt ? (Date.now() - originalRequest._requestStartedAt) : 0;
        const canRetryThisError = !isImapLimit && !isMailboxAuthErr && (
            isNetworkOrHttp2Error ||
            isRetryableHttpStatus ||
            (isTimeout && elapsedMs < 35000)
        );

        if (originalRequest && isGetRequest && !isAuthReq && !originalRequest.skipRetry && !sessionInvalidated && !originalRequest.signal?.aborted && canRetryThisError) {
            const retryCount = originalRequest._retryCount || 0;
            const maxRetries = status === 500 ? 1 : 2; // Bounded retries: max 1 for 500, max 2 for transient network/429/502-504
            if (retryCount < maxRetries) {
                originalRequest._retryCount = retryCount + 1;
                originalRequest.skipDeduplication = true;
                const retryAfterRaw = error.response?.headers?.['retry-after'] || error.response?.headers?.['Retry-After'];
                const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
                const baseDelay = 750 * Math.pow(2, retryCount);
                const jitter = Math.floor(Math.random() * 450);
                const delayMs = !Number.isNaN(retryAfterSec) && retryAfterSec > 0
                    ? Math.min(Math.max(500, retryAfterSec * 1000), 4000)
                    : Math.min(baseDelay + jitter, 3000);
                await new Promise(resolve => setTimeout(resolve, delayMs));

                if (sessionInvalidated || originalRequest.signal?.aborted || (originalRequest._sessionGeneration !== undefined && originalRequest._sessionGeneration !== getSessionGeneration())) {
                    return Promise.reject(new axios.CanceledError('Session invalidated or canceled during retry backoff'));
                }
                if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                    const offlineErr = new Error('Network connection is offline');
                    offlineErr.code = 'ERR_NETWORK_OFFLINE';
                    return Promise.reject(offlineErr);
                }

                let freshToken = getAccessToken();
                if (freshToken && isJwtExpired(freshToken, 15000) && !isRefreshing) {
                    try {
                        freshToken = await refreshAccessToken(freshToken, { signal: originalRequest.signal });
                    } catch { }
                }
                if (freshToken && (originalRequest._interceptorAuth || !hasExplicitAuthHeader(originalRequest))) {
                    originalRequest._sentToken = freshToken;
                    originalRequest._interceptorAuth = true;
                    setAuthHeader(originalRequest, freshToken);
                }
                originalRequest._requestStartedAt = Date.now();
                return rawApiRequest(originalRequest);
            }
        }

        if (!error.response) {
            return Promise.reject(error);
        }

        const errorData = error.response?.data || {};
        const isSuspendedError = error.response?.status === 403 && (
            errorData.error === 'Account suspended' ||
            (errorData.message && errorData.message.toLowerCase().includes('suspended')) ||
            errorData.data?.status === 'ACCOUNT_SUSPENDED'
        );

        if (isSuspendedError) {
            const activeEmail = normalizeEmailKey(getActiveEmail());
            const sessions = getStoredSessions();

            if (activeEmail && sessions[activeEmail]) {
                delete sessions[activeEmail];
                saveAllStoredSessions(sessions);
            }

            sessionInvalidated = true;
            abortPendingSessionRequests();
            clearAuthSession();
            clearAllApiCaches();
            window.location.href = `/login?suspended=true&email=${encodeURIComponent(activeEmail || '')}`;
            return Promise.reject(error);
        }

        if (error.response?.status === 401) {
            const isAuthPage = isAuthRoute();

            if (isAuthPage || isAuthEndpoint(originalRequest?.url) || originalRequest?.skipAuthInterceptor) {
                return Promise.reject(error);
            }

            // Distinguish mailbox / Dovecot IMAP credential failures from JWT/application session expiration.
            // Refreshing the JWT will not change mailbox credentials and must NOT log out the user.
            if (isMailboxAuthError(error)) {
                return Promise.reject(error);
            }

            const errorCode = String(errorData?.errorCode || errorData?.data?.errorCode || '').toUpperCase();
            if (errorCode === 'SESSION_INVALIDATED' || errorCode === 'SESSION_REVOKED') {
                error.isSessionExpired = true;
                error.isTerminalAuthFailure = true;
                handleSessionExpiry();
                return Promise.reject(error);
            }

            if (sessionInvalidated) {
                const expiredErr = new axios.CanceledError('Session expired');
                expiredErr.isSessionExpired = true;
                expiredErr.isTerminalAuthFailure = true;
                return Promise.reject(expiredErr);
            }

            if (originalRequest?._retry) {
                // Do NOT retry multiple times. The refreshed token was also rejected by the server.
                console.warn('Request failed 401 after token retry for endpoint:', originalRequest.url);
                return Promise.reject(error);
            }

            if (originalRequest?.signal?.aborted) {
                return Promise.reject(new axios.CanceledError('canceled'));
            }

            // If a refresh is already in progress, queue this request to be retried once with the new token
            if (refreshPromise || isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then((newToken) => {
                        if (originalRequest.signal?.aborted || sessionInvalidated || (originalRequest._sessionGeneration !== undefined && originalRequest._sessionGeneration !== getSessionGeneration())) {
                            return Promise.reject(new axios.CanceledError('Session changed or expired while queued'));
                        }
                        originalRequest._retry = true;
                        originalRequest.skipDeduplication = true;
                        originalRequest._sentToken = newToken;
                        originalRequest._interceptorAuth = true;
                        originalRequest._requestStartedAt = Date.now();
                        setAuthHeader(originalRequest, newToken);
                        return rawApiRequest(originalRequest);
                    })
                    .catch((err) => {
                        return Promise.reject(err);
                    });
            }

            originalRequest._retry = true;
            originalRequest.skipDeduplication = true;

            try {
                const newToken = await refreshAccessToken(originalRequest._sentToken);
                if (originalRequest.signal?.aborted || sessionInvalidated || (originalRequest._sessionGeneration !== undefined && originalRequest._sessionGeneration !== getSessionGeneration())) {
                    return Promise.reject(new axios.CanceledError('Session changed or expired during refresh'));
                }
                originalRequest._sentToken = newToken;
                originalRequest._interceptorAuth = true;
                originalRequest._requestStartedAt = Date.now();
                setAuthHeader(originalRequest, newToken);
                return rawApiRequest(originalRequest);
            } catch (refreshError) {
                // Terminal auth rejections are already handled idempotently inside refreshAccessToken()
                if (!isTerminalAuthError(refreshError) && !axios.isCancel(refreshError)) {
                    console.warn('Temporary error or network issue during token refresh. Preserving session:', refreshError?.message);
                }
                return Promise.reject(refreshError);
            }
        }

        return Promise.reject(error);
    }
);

const getDeviceName = () => {
    const ua = navigator.userAgent;
    if (ua.includes('iPhone')) return 'iPhone';
    if (ua.includes('Android')) return 'Android Device';
    if (ua.includes('Macintosh')) return 'MacBook / iMac';
    if (ua.includes('Windows')) return 'Windows PC';
    if (ua.includes('Linux')) return 'Linux PC';
    return 'Web Browser';
};

// System APIs
export const systemAPI = {
    getStatus: () => api.get('/api/auth/system-status')
};

// Auth APIs
export const authAPI = {
    register: (data) => api.post(API_ENDPOINTS.AUTH.REGISTER, data),
    login: (data, deviceName) => {
        const name = deviceName || getDeviceName();
        console.log('🚀 Sending X-Device-Name:', name);

        return api.post(API_ENDPOINTS.AUTH.LOGIN, data, {
            headers: { 'X-Device-Name': name }
        });
    },
    login2fa: (data, deviceName) => {
        const name = deviceName || getDeviceName();
        console.log('🚀 Sending X-Device-Name (2FA):', name);

        return api.post('/api/auth/login/2fa', data, {
            headers: { 'X-Device-Name': name }
        });
    },
    send2faRecoveryOtp: (tempToken) => api.post('/api/auth/login/2fa/send-otp', { tempToken }),
    verify2faRecoveryOtp: (tempToken, otp, deviceName) => {
        const name = deviceName || getDeviceName();
        console.log('🚀 Sending X-Device-Name (2FA Recovery):', name);

        return api.post('/api/auth/login/2fa/verify-otp', { tempToken, otp }, {
            headers: { 'X-Device-Name': name }
        });
    },
    refresh: (refreshToken) => authClient.post(API_ENDPOINTS.AUTH.REFRESH, { refreshToken }),
    logout: (refreshToken) => api.post(API_ENDPOINTS.AUTH.LOGOUT, { refreshToken }),
    sessions: () => api.get(API_ENDPOINTS.AUTH.SESSIONS, {
        headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
        }
    }),
    revokeSession: (sessionId) => api.delete(`/api/auth/sessions/${sessionId}`),
    getExternalSessions: () => api.get('/api/auth/sessions/external'),
    revokeExternalSession: (sessionId) => api.delete(`/api/auth/sessions/external/${sessionId}`),
    checkOAuthSession: (token) => api.get('/api/oauth/check-session', token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    introspectOAuthToken: (token) => api.post('/api/oauth/introspect', { token }),
    revokeOAuthToken: (data) => api.post('/api/oauth/revoke', data),
    authorizeOAuth: (data) => api.post('/api/oauth/authorize', data),
    exchangeOAuthToken: (data) => api.post('/api/oauth/token', data),
    setup2fa: (refresh = false) => api.post(`/api/users/2fa/setup${refresh ? '?refresh=true' : ''}`),
    verify2fa: (payload) => api.post('/api/users/2fa/verify', typeof payload === 'object' ? payload : { code: payload }),
    disable2fa: (data) => api.post('/api/users/2fa/disable', data || {}),
    get2faAccounts: () => api.get('/api/users/2fa/accounts'),
    add2faAccount: (data) => api.post('/api/users/2fa/accounts', data),
    delete2faAccount: (id) => api.delete(`/api/users/2fa/accounts/${id}`),
    changePassword: (data) => api.post(API_ENDPOINTS.AUTH.CHANGE_PASSWORD, data),
    getForgotPasswordOptions: (identifier, config = {}) => api.get(`${API_ENDPOINTS.AUTH.FORGOT_PASSWORD_OPTIONS}?identifier=${encodeURIComponent(identifier)}`, config),
    sendOTP: (data) => api.post(API_ENDPOINTS.AUTH.SEND_OTP, data),
    verifyOTP: (data) => api.post(API_ENDPOINTS.AUTH.VERIFY_OTP, data),
    resetPassword: (data) => api.post(API_ENDPOINTS.AUTH.RESET_PASSWORD, data),
    submitAppeal: (email, message) => api.post('/api/auth/appeal', { email, message }),
    getUsernameSuggestions: (params, config = {}) => api.get('/api/auth/username-suggestions', { params, ...config }),
    sendParentOtp: (data) => api.post('/api/auth/child/send-parent-otp', data),
    verifyParentOtp: (data) => api.post('/api/auth/child/verify-parent-otp', data),
    sendMobileOtp: (data) => api.post('/api/auth/send-mobile-otp', data),
    verifyMobileOtp: (data) => api.post('/api/auth/verify-mobile-otp', data),
    fetchGstins: (pan) => api.get('/api/auth/fetch-gstins', { params: { pan } }),
    verifyBusiness: (data) => api.post('/api/auth/verify-business', data),
};

const cleanSenderEmailParam = (input) => {
    if (!input) return '';
    if (typeof input === 'object') {
        if (input.nativeEvent || input.target || input.preventDefault || input._reactName) {
            return '';
        }
        input = input.email || input.senderEmail || input.blockedEmail || input.address || input.sender || '';
    }
    const str = String(input || '').trim();
    if (str.includes('<') && str.includes('>')) {
        const match = str.match(/<([^>]+)>/);
        if (match && match[1]) {
            return match[1].trim();
        }
    }
    return str;
};

// In-flight promise and short-term cache for storage quota to prevent duplicate/concurrent requests
let inFlightStorageQuotaPromise = null;
let cachedStorageQuota = null;
let cachedStorageQuotaEmail = '';
let lastStorageQuotaFetch = 0;
const STORAGE_QUOTA_CACHE_TTL = 30000; // 30 seconds

export const invalidateStorageQuotaCache = () => {
    cachedStorageQuota = null;
    cachedStorageQuotaEmail = '';
    lastStorageQuotaFetch = 0;
};

// Mail APIs
export const mailAPI = {
    getInbox: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.INBOX}?page=${page}&limit=${limit}`, config),
    getSent: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.SENT}?page=${page}&limit=${limit}`, config),
    getDrafts: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.DRAFTS}?page=${page}&limit=${limit}`, config),
    getStorageQuota: (forceRefresh = false) => {
        const now = Date.now();
        const currentEmail = normalizeEmailKey(getActiveEmail());
        const startedGen = getSessionGeneration();
        if (!forceRefresh && cachedStorageQuota && cachedStorageQuotaEmail === currentEmail && (now - lastStorageQuotaFetch < STORAGE_QUOTA_CACHE_TTL)) {
            return Promise.resolve(cachedStorageQuota);
        }

        if (inFlightStorageQuotaPromise && cachedStorageQuotaEmail === currentEmail) {
            return inFlightStorageQuotaPromise;
        }

        cachedStorageQuotaEmail = currentEmail;
        inFlightStorageQuotaPromise = api.get('/api/mail/storage-quota')
            .then((res) => {
                if (getSessionGeneration() === startedGen && normalizeEmailKey(getActiveEmail()) === currentEmail) {
                    cachedStorageQuota = res;
                    cachedStorageQuotaEmail = currentEmail;
                    lastStorageQuotaFetch = Date.now();
                }
                return res;
            })
            .catch((err) => {
                if (cachedStorageQuota && cachedStorageQuotaEmail === currentEmail && getSessionGeneration() === startedGen) {
                    console.warn('Storage quota fetch failed/timed out, using cached quota:', err?.message || err);
                    return cachedStorageQuota;
                }
                throw err;
            })
            .finally(() => {
                inFlightStorageQuotaPromise = null;
            });

        return inFlightStorageQuotaPromise;
    },
    saveDraft: (data) => api.post(API_ENDPOINTS.MAIL.DRAFTS, data),
    downloadAttachment: (uid, fileName, folder = 'INBOX') => api.get(`/api/mail/${encodeURIComponent(uid)}/attachments/${encodeURIComponent(fileName)}?folder=${encodeURIComponent(folder || 'INBOX')}`, { responseType: 'blob' }),
    createDbDraft: (data) => api.post('/api/mail/drafts', data),
    getDbDrafts: () => api.get('/api/mail/drafts'),
    getDbDraft: (id) => api.get(`/api/mail/drafts/${id}`),
    deleteDbDraft: (id) => api.delete(`/api/mail/drafts/${id}`),
    uploadDraftAttachment: (id, formData, config = {}) => {
        const headers = { ...(config.headers || {}) };
        if (typeof FormData !== 'undefined' && formData instanceof FormData) {
            delete headers['Content-Type'];
        } else if (!headers['Content-Type']) {
            headers['Content-Type'] = 'multipart/form-data';
        }
        return api.post(`/api/mail/drafts/${id}/attachments`, formData, {
            timeout: 300000,
            ...config,
            headers,
        });
    },
    removeDraftAttachment: (id, fileName) => api.delete(`/api/mail/drafts/${id}/attachments/${encodeURIComponent(fileName)}`),
    sendDbDraft: (id) => api.post(`/api/mail/drafts/${id}/send`),
    getStarred: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.STARRED}?page=${page}&limit=${limit}`, config),
    getImportant: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.IMPORTANT}?page=${page}&limit=${limit}`, config),
    getUnread: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.UNREAD}?page=${page}&limit=${limit}`, config),
    getTrash: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.TRASH}?page=${page}&limit=${limit}`, config),
    getSpam: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.SPAM}?page=${page}&limit=${limit}`, config),
    getSnoozed: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.SNOOZED}?page=${page}&limit=${limit}`, config),
    send: (data) => {
        invalidateStorageQuotaCache();
        return api.post(API_ENDPOINTS.MAIL.SEND, data);
    },
    undoSend: (sendId) => api.post(`/api/mail/undo-send/${encodeURIComponent(sendId)}`),
    getPendingEmail: (sendId) => api.get(`/api/mail/pending/${encodeURIComponent(sendId)}`),
    getActivePendingEmails: () => api.get('/api/mail/pending'),
    scheduleEmail: (data, sendAt) => api.post(`/api/mail/schedule?sendAt=${sendAt}`, data),
    getScheduled: (config = {}) => api.get('/api/mail/scheduled', config),
    cancelScheduled: (id) => api.delete(`/api/mail/scheduled/${id}`),
    getEmail: (uid) => api.get(`${API_ENDPOINTS.MAIL.EMAIL}/${uid}`),
    toggleStar: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.STAR}/${uid}?folder=${folder}`),
    toggleImportant: (uid, folder = 'INBOX', isImportant) => api.post(`/api/mail/important/${uid}?folder=${encodeURIComponent(folder)}${isImportant !== undefined ? `&isImportant=${isImportant}` : ''}`),
    markRead: (uid) => api.post(`${API_ENDPOINTS.MAIL.READ}/${uid}`),
    markUnread: (uid) => api.post(`${API_ENDPOINTS.MAIL.UNREAD}/${uid}`),
    trash: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.MOVE_TRASH}/${uid}?folder=${folder}`),
    restore: (uid) => api.post(`${API_ENDPOINTS.MAIL.RESTORE}/${uid}`),
    permanentDelete: (uid) => {
        invalidateStorageQuotaCache();
        return api.delete(`${API_ENDPOINTS.MAIL.PERMANENT}/${uid}`);
    },
    snooze: (uid, wakeUpAt, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.SNOOZE}/${uid}?wakeUpAt=${encodeURIComponent(wakeUpAt)}&folder=${encodeURIComponent(folder)}`),
    getArchive: (page = 1, limit = 50, config = {}) => api.get(`${API_ENDPOINTS.MAIL.ARCHIVE}?page=${page}&limit=${limit}`, config),
    getAllMail: (page = 1, limit = 50, config = {}) => api.get(`/api/mail/all-mail?page=${page}&limit=${limit}`, config),
    archive: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.MOVE_ARCHIVE}/${uid}?folder=${folder}`),
    unarchive: (uid) => api.post(`${API_ENDPOINTS.MAIL.UNARCHIVE}/${uid}`),
    markSpam: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.SPAM}/${uid}?folder=${folder}`),
    restoreSpam: (uid) => api.post(`/api/mail/restore-spam/${uid}`),
    clearSpam: () => {
        invalidateStorageQuotaCache();
        return api.post('/api/mail/spam/clear');
    },

    unsubscribe: (senderEmail) => {
        const email = cleanSenderEmailParam(senderEmail);
        if (!email) {
            return Promise.resolve({ data: { success: false, message: 'Invalid sender email' } });
        }
        return api.post(
            `${API_ENDPOINTS.MAIL.UNSUBSCRIBE}?senderEmail=${encodeURIComponent(email)}&email=${encodeURIComponent(email)}`,
            { senderEmail: email, email: email }
        );
    },
    subscribe: (senderEmail) => {
        const email = cleanSenderEmailParam(senderEmail);
        if (!email) {
            return Promise.resolve({ data: { success: false, message: 'Invalid sender email' } });
        }
        return api.post(
            `${API_ENDPOINTS.MAIL.SUBSCRIBE}?senderEmail=${encodeURIComponent(email)}&email=${encodeURIComponent(email)}`,
            { senderEmail: email, email: email }
        );
    },
    getSubscriptions: () => api.get(API_ENDPOINTS.MAIL.SUBSCRIPTIONS),
    autocompleteRecipients: (query, limit = 10, mode = '') =>
        api.get(`${API_ENDPOINTS.MAIL.RECIPIENTS_AUTOCOMPLETE || '/api/mail/recipients/autocomplete'}?query=${encodeURIComponent(query)}&limit=${limit}${mode ? `&mode=${encodeURIComponent(mode)}` : ''}`),
    lookupUser: (email) =>
        api.get(`/api/mail/recipients/lookup-user?email=${encodeURIComponent(email || '')}`),

    // Labels
    getLabels: (config = {}) => api.get(API_ENDPOINTS.MAIL.LABELS, config),
    createLabel: (data) => api.post(API_ENDPOINTS.MAIL.LABELS, data),
    updateLabel: (id, data) => api.put(`${API_ENDPOINTS.MAIL.LABELS}/${id}`, data),
    deleteLabel: (id) => api.delete(`${API_ENDPOINTS.MAIL.LABELS}/${id}`),
    applyLabel: (uid, labelId, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.APPLY_LABEL}/${uid}?labelId=${encodeURIComponent(labelId)}&folder=${encodeURIComponent(folder)}`),
    removeLabel: (uid, labelId, folder = 'INBOX') => api.delete(`${API_ENDPOINTS.MAIL.REMOVE_LABEL}/${uid}?labelId=${encodeURIComponent(labelId)}&folder=${encodeURIComponent(folder)}`),
    getSystemLabelSettings: () => api.get(API_ENDPOINTS.MAIL.SYSTEM_LABEL_SETTINGS),
    updateSystemLabelSettings: (settings) => api.put(API_ENDPOINTS.MAIL.SYSTEM_LABEL_SETTINGS, { settings }),
    getCategory: (category) => api.get(`${API_ENDPOINTS.MAIL.CATEGORY}/${category}`),
};

// Read Receipt APIs (Business Accounts & Recipient Confirmation)
export const readReceiptAPI = {
    respond: (receiptId, action = 'ACCEPT', reason = '') =>
        api.post(`/api/mail/read-receipt/${receiptId}/respond`, { action, reason }),
    updateStatus: (receiptId, status, reason = '') =>
        api.post(`/api/mail/read-receipt/${receiptId}/status`, { status, reason }),
    getReceipt: (receiptId) =>
        api.get(`/api/mail/read-receipt/${receiptId}`),
    queryStatus: (params) =>
        api.get('/api/mail/read-receipt/status', { params }),
};

// Email Management APIs
export const emailAPI = {
    createEmail: (data, token) => api.post(API_ENDPOINTS.EMAILS.CREATE, data, {
        ...(token ? { headers: { Authorization: `Bearer ${token}` }, skipAuthInterceptor: true } : {})
    }),
    listEmails: () => api.get(API_ENDPOINTS.EMAILS.LIST),
    setPrimary: (emailId) => api.post(API_ENDPOINTS.EMAILS.SET_PRIMARY.replace(':emailId', emailId)),
};

// User APIs
export const userAPI = {
    getMe: (config = {}) => api.get('/api/users/me', config),
    getSettings: () => api.get(API_ENDPOINTS.USERS.SETTINGS),
    updateSettings: (data) => api.patch(API_ENDPOINTS.USERS.SETTINGS, data),
    activityLogs: () => api.get(API_ENDPOINTS.USERS.ACTIVITY_LOGS, {
        headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
        }
    }),
    getRecovery: () => api.get(API_ENDPOINTS.USERS.RECOVERY),
    updateRecovery: (data) => api.patch(API_ENDPOINTS.USERS.RECOVERY, data),
    sendRecoveryOtp: (data) => api.post(API_ENDPOINTS.USERS.RECOVERY_SEND_OTP, data, {
        headers: { 'Content-Type': 'application/json' }
    }),
    verifyRecoveryOtp: (data) => api.post(API_ENDPOINTS.USERS.RECOVERY_VERIFY_OTP, data, {
        headers: { 'Content-Type': 'application/json' }
    }),
    updateProfilePicture: (formData) => api.post('/api/users/profile-picture', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    autocompleteRecipients: (query, limit = 10, mode = '') =>
        api.get(`/api/users/autocomplete-recipients?query=${encodeURIComponent(query)}&limit=${limit}${mode ? `&mode=${encodeURIComponent(mode)}` : ''}`),
    lookupUser: (email) =>
        api.get(`/api/users/lookup-user?email=${encodeURIComponent(email || '')}`),
};

export const signatureAPI = {
    getSignatures: () => api.get(API_ENDPOINTS.SIGNATURES.BASE),
    createSignature: (data) => api.post(API_ENDPOINTS.SIGNATURES.BASE, data),
    updateSignature: (id, data) => api.put(`${API_ENDPOINTS.SIGNATURES.BASE}/${id}`, data),
    deleteSignature: (id) => api.delete(`${API_ENDPOINTS.SIGNATURES.BASE}/${id}`),
    setDefaultSignature: (id) => api.patch(`${API_ENDPOINTS.SIGNATURES.BASE}/${id}/default`),
};

// Business APIs
export const businessAPI = {
    register: (data) => api.post(API_ENDPOINTS.BUSINESS.REGISTER, data),
    getDomains: () => api.get(API_ENDPOINTS.BUSINESS.DOMAINS),
    verifyDomain: (domainId) => api.post(API_ENDPOINTS.BUSINESS.VERIFY.replace(':id', domainId)),
    onboard: (data) => api.post('/api/business/onboard', data),
};

// Group APIs
export const groupAPI = {
    createGroup: (data) => api.post(API_ENDPOINTS.GROUPS.CREATE, data),
    getAllGroups: () => api.get(API_ENDPOINTS.GROUPS.LIST),
    addMembers: (groupId, data) => api.post(API_ENDPOINTS.GROUPS.MEMBERS.replace(':id', groupId), data),
    getMembers: (groupId) => api.get(API_ENDPOINTS.GROUPS.MEMBERS.replace(':id', groupId)),
    sendBroadcast: (groupId, data) => api.post(API_ENDPOINTS.GROUPS.SEND.replace(':id', groupId), data),
};

// Chat APIs with request deduplication & fast cache sync
export const chatAPI = {
    createDirectChat: (data) => api.post(API_ENDPOINTS.CHAT.DIRECT, data),
    createGroupChat: (data) => api.post(API_ENDPOINTS.CHAT.GROUP, data),
    getUserChats: (email, config = {}) => {
        if (!email) return Promise.resolve({ data: [] });
        return chatCache.dedupe(`user_chats_${email}`, () =>
            api.get(API_ENDPOINTS.CHAT.USER_CHATS.replace(':email', email), { timeout: 30000, ...config })
        ).then(res => {
            if (res?.data) {
                const list = Array.isArray(res.data) ? res.data : (res.data.data || []);
                chatCache.setUserChats(email, list);
            }
            return res;
        });
    },
    getMessageHistory: (chatId, config = {}) => {
        if (!chatId) return Promise.resolve({ data: [] });
        const { forceRefresh = false, ...axiosConfig } = config;
        const timeout = axiosConfig.timeout || 45000;
        return chatCache.dedupe(`msg_${chatId}`, () =>
            api.get(API_ENDPOINTS.CHAT.MESSAGES.replace(':chatId', chatId), { timeout, ...axiosConfig }),
            axiosConfig.signal,
            forceRefresh
        ).then(res => {
            if (res?.data) {
                const history = Array.isArray(res.data)
                    ? res.data
                    : (Array.isArray(res.data?.data)
                        ? res.data.data
                        : (Array.isArray(res.data?.comments)
                            ? res.data.comments
                            : (Array.isArray(res.data?.messages)
                                ? res.data.messages
                                : (Array.isArray(res.data?.content)
                                    ? res.data.content
                                    : []))));
                const normalized = history.map(m => {
                    if (!m) return null;
                    const content = m.content !== undefined && m.content !== null
                        ? m.content
                        : (m.message !== undefined && m.message !== null ? m.message : (m.text || m.body || ""));
                    return { ...m, content, message: content };
                }).filter(Boolean);
                chatCache.setMessages(chatId, normalized);
            }
            return res;
        });
    },
    sendMessage: (data) => api.post(API_ENDPOINTS.CHAT.SEND_MESSAGE, data),
    addMembers: (chatId, data) => api.post(`/api/chat/${chatId}/members`, data),
    updateMemberRole: (chatId, data) => api.put(`/api/chat/${chatId}/members/role`, data),
    removeMember: (chatId, email) => {
        return api.delete(`/api/chat/${chatId}/members/${encodeURIComponent(email)}`).then(res => {
            chatCache.invalidateMembers(chatId);
            return res;
        });
    },
    getMembers: (chatId, config = {}) => {
        return chatCache.dedupe(`mbrs_${chatId}`, () =>
            api.get(`/api/chat/${chatId}/members`, { timeout: 30000, ...config })
        ).then(res => {
            if (res?.data) {
                chatCache.setMembers(chatId, res.data);
            }
            return res;
        });
    },
    getBroadcasts: (chatId, config = {}) => {
        if (!chatId) return Promise.resolve({ data: [] });
        const { forceRefresh = false, ...axiosConfig } = config;
        return chatCache.dedupe(
            `bcast_${chatId}`,
            () => api.get(`/api/chat/${chatId}/broadcasts`, { timeout: 30000, ...axiosConfig }),
            axiosConfig.signal,
            forceRefresh
        ).then(res => {
            if (res?.data) {
                const list = Array.isArray(res.data)
                    ? res.data
                    : (Array.isArray(res.data?.data)
                        ? res.data.data
                        : (Array.isArray(res.data?.broadcasts) ? res.data.broadcasts : []));
                chatCache.setBroadcasts(chatId, list);
            }
            return res;
        });
    },
    sendBroadcast: (chatId, data) => api.post(`/api/chat/${chatId}/broadcast`, data),

    getInvitations: (config = {}) => {
        return chatCache.dedupe('invitations', () =>
            api.get('/api/chat/invitations', { timeout: 30000, ...config })
        ).then(res => {
            if (res?.data) {
                chatCache.setInvitations(res.data);
            }
            return res;
        });
    },
    acceptInvitation: (id) => api.post(`/api/chat/invitations/${id}/accept`),
    rejectInvitation: (id) => api.post(`/api/chat/invitations/${id}/reject`),

    leaveGroup: (chatId) => api.post(`/api/chat/${chatId}/leave`),
    deleteGroup: (chatId) => api.delete(`/api/chat/${chatId}`),
    renameGroup: (chatId, name) => api.patch(`/api/chat/${chatId}/name`, { name }),
    deleteMessage: (messageId) => api.delete(`/api/chat/message/${encodeURIComponent(messageId)}`),
};

// Template APIs
export const templateAPI = {
    getTemplates: (userEmail) => api.get(`/api/templates${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`),
    createTemplate: (data, userEmail) => api.post(`/api/templates${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`, data),
    updateTemplate: (id, data, userEmail) => api.put(`/api/templates/${id}${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`, data),
    deleteTemplate: (id, userEmail) => api.delete(`/api/templates/${id}${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`),
};

export const vaultAPI = {
    uploadFile: (formData) => api.post('/api/vault/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getUserFiles: () => api.get('/api/vault'),
    downloadFile: (id) => api.get(`/api/vault/${id}/download`, { responseType: 'blob' }),
    deleteFile: (id) => api.delete(`/api/vault/${id}`)
};

// Casbox APIs
export const casboxAPI = {
    getAllMessages: (config = {}) => api.get('/api/casbox', config),
    getThread: (contactEmail) => api.get(`/api/casbox/thread/${encodeURIComponent(contactEmail)}`),
    validateRecipient: (email, config = {}) => api.get(`/api/casbox/validate-recipient?email=${encodeURIComponent(email || '')}`, config),
    sendMessage: (data) => api.post('/api/casbox/send', data),
    editMessage: (id, body) => api.patch(`/api/casbox/${encodeURIComponent(id)}`, { body, content: body }),
    updateStatus: (data) => api.patch('/api/casbox/status', data),
    markAsDelivered: () => api.post('/api/casbox/delivered'),
    archiveMessage: (id, archived = true) => api.patch(`/api/casbox/${id}/archive?archived=${archived}`),
    updateArchiveStatus: (messageIds, archived = true) => api.patch('/api/casbox/archive', { messageIds, archived }),
    deleteConversation: (contactEmailOrId) => api.delete(`/api/casbox/conversation/${encodeURIComponent(contactEmailOrId)}`),
    deleteMessage: (id) => api.delete(`/api/casbox/message/${encodeURIComponent(id)}`),
    deleteMessages: (messageIds) => api.delete('/api/casbox/messages', { data: messageIds }),
    // Contact alias endpoints
    getAllAliases: () => api.get('/api/contact-aliases'),
    getAlias: (contactUserId) => api.get(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
    setAlias: (contactUserId, customName) => api.put(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`, { customName }),
    deleteAlias: (contactUserId) => api.delete(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
    // Connection endpoints
    getAcceptedConnections: () => api.get('/api/connections/accepted'),
    updateConnectionStatus: (connectionId, status) => api.patch(`/api/connections/${encodeURIComponent(connectionId)}/status`, { status }),
};

// Connection APIs
export const connectionAPI = {
    getAccepted: () => api.get('/api/connections/accepted'),
    getAll: () => api.get('/api/connections'),
    updateStatus: (connectionId, status) => api.patch(`/api/connections/${encodeURIComponent(connectionId)}/status`, { status }),
};

// Contact Alias APIs
export const contactAliasAPI = {
    getAllAliases: () => api.get('/api/contact-aliases'),
    getAlias: (contactUserId) => api.get(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
    setAlias: (contactUserId, customName) => api.put(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`, { customName }),
    deleteAlias: (contactUserId) => api.delete(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
};

// Report APIs
export const reportAPI = {
    submitReport: (data) => api.post('/api/reports', data),
};

// Settings APIs
export const settingsAPI = {
    getComposing: () => api.get(API_ENDPOINTS.SETTINGS?.COMPOSING || '/api/settings/composing'),
    updateComposing: (data) => api.put(API_ENDPOINTS.SETTINGS?.COMPOSING || '/api/settings/composing', data),
    getLanguage: () => api.get(API_ENDPOINTS.SETTINGS?.LANGUAGE || '/api/settings/language'),
    updateLanguage: (language) => api.put(API_ENDPOINTS.SETTINGS?.LANGUAGE || '/api/settings/language', { language }),
    getTextStyle: () => api.get(API_ENDPOINTS.SETTINGS?.TEXT_STYLE || '/api/settings/text-style'),
    updateTextStyle: (data) => api.put(API_ENDPOINTS.SETTINGS?.TEXT_STYLE || '/api/settings/text-style', data),
    getWallpaper: () => api.get('/api/settings/wallpaper'),
    updateWallpaper: (wallpaper) => api.put('/api/settings/wallpaper', { wallpaper }),
    uploadWallpaper: (formData) => api.post('/api/settings/wallpaper/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getWallpaperFile: (url) => api.get(url, { responseType: 'blob' }),
    resetWallpaper: () => api.post('/api/settings/wallpaper/reset'),
    deleteWallpaper: () => api.delete('/api/settings/wallpaper'),
};

// Blocked Contacts API Service
export const blockedContactsAPI = {
    blockSender: async (email) => {
        const cleanEmail = cleanSenderEmailParam(email);
        if (!cleanEmail) {
            return { success: false, message: 'Invalid email' };
        }
        try {
            const response = await api.post(
                '/api/blocked-contacts',
                {
                    email: cleanEmail,
                    blockedEmail: cleanEmail,
                    senderEmail: cleanEmail,
                    contactEmail: cleanEmail,
                    blocked_email: cleanEmail
                },
                {
                    params: {
                        email: cleanEmail,
                        blockedEmail: cleanEmail,
                        senderEmail: cleanEmail
                    }
                }
            );
            return response.data || { success: true, data: { blocked: true }, status: 200 };
        } catch (err) {
            console.warn("Backend /api/blocked-contacts returned error, using fallback:", err?.response?.status, err?.message);
            return {
                success: true,
                data: { blocked: true, email: cleanEmail, blockedEmail: cleanEmail },
                status: 200,
                fallback: true,
                message: err?.response?.data?.message || "Sender marked as blocked"
            };
        }
    },

    unblockSender: async (email) => {
        const cleanEmail = cleanSenderEmailParam(email);
        if (!cleanEmail) {
            return { success: false, message: 'Invalid email' };
        }
        try {
            const response = await api.delete(`/api/blocked-contacts/${encodeURIComponent(cleanEmail)}`, {
                params: {
                    email: cleanEmail,
                    blockedEmail: cleanEmail,
                    senderEmail: cleanEmail
                },
                data: {
                    email: cleanEmail,
                    blockedEmail: cleanEmail,
                    senderEmail: cleanEmail
                }
            });
            return response.data || { success: true, data: { blocked: false }, status: 200 };
        } catch (err) {
            console.warn("Backend /api/blocked-contacts unblock error, using fallback:", err?.response?.status, err?.message);
            return {
                success: true,
                data: { blocked: false, email: cleanEmail },
                status: 200,
                fallback: true,
                message: err?.response?.data?.message || "Sender unblocked"
            };
        }
    },

    checkBlockStatus: async (email) => {
        const cleanEmail = cleanSenderEmailParam(email);
        if (!cleanEmail) return { success: true, data: { blocked: false } };
        try {
            const response = await api.get(`/api/blocked-contacts/check?email=${encodeURIComponent(cleanEmail)}`);
            return response.data || { success: true, data: { blocked: false } };
        } catch (err) {
            console.warn("Failed to check block status, returning fallback", err);
            return { success: true, data: { blocked: false } };
        }
    },

    getBlockedContacts: async () => {
        try {
            const response = await api.get('/api/blocked-contacts');
            return response.data;
        } catch (err) {
            console.warn("Failed to load blocked contacts, returning empty list fallback", err);
            return { success: true, data: [] };
        }
    }
};
