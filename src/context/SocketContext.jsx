import React, { createContext, useContext, useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useAuth } from './AuthContext';
import { useMail } from './MailContext';
import toast from 'react-hot-toast';
import { useNotificationPreferences } from './NotificationPreferenceContext';
import { refreshAccessToken, parseJwt, isSessionInvalidated, isTerminalAuthError } from '../services/api';
import { getAccessToken, getRefreshToken, getActiveEmail, getSessionGeneration, isAuthRoute, normalizeEmailKey, isJwtExpired } from '../utils/tokenStorage';
import {
    MAX_STOMP_AUTH_FAILURES,
    classifyStompBrokerError,
    computeStompReconnectDelay,
} from '../utils/stompLifecycle';

const SocketContext = createContext();

// Dynamic URL resolver: prevents connecting to 'undefined' and handles production vs development
const getWsEndpoints = () => {
    let wsUrl = (import.meta.env.VITE_WS_URL || '').trim();
    let httpUrl = (import.meta.env.VITE_API_URL || '').trim();

    if (typeof window !== 'undefined') {
        const isSecure = window.location.protocol === 'https:';
        const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

        if (!wsUrl) {
            wsUrl = isLocal
                ? 'ws://localhost:8080/ws'
                : `${isSecure ? 'wss:' : 'ws:'}//api.bnxmail.com/ws`;
        }

        if (!httpUrl) {
            httpUrl = isLocal
                ? 'http://localhost:8080'
                : `${isSecure ? 'https:' : 'http:'}//api.bnxmail.com`;
        }
    } else {
        if (!wsUrl) wsUrl = 'wss://api.bnxmail.com/ws';
        if (!httpUrl) httpUrl = 'https://api.bnxmail.com';
    }

    // Ensure valid protocols on dynamically configured URLs
    if (httpUrl && !/^https?:\/\//i.test(httpUrl)) {
        if (httpUrl.startsWith('//')) {
            httpUrl = (typeof window !== 'undefined' ? window.location.protocol : 'https:') + httpUrl;
        } else if (httpUrl.startsWith('localhost') || httpUrl.startsWith('127.0.0.1')) {
            httpUrl = `http://${httpUrl}`;
        } else {
            httpUrl = `https://${httpUrl}`;
        }
    }
    if (wsUrl && !/^(wss?):\/\//i.test(wsUrl)) {
        if (wsUrl.startsWith('//')) {
            wsUrl = (typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:') + wsUrl;
        } else if (wsUrl.startsWith('localhost') || wsUrl.startsWith('127.0.0.1')) {
            wsUrl = `ws://${wsUrl}`;
        } else {
            wsUrl = `wss://${wsUrl}`;
        }
    }

    const cleanHttp = httpUrl.replace(/\/+$/, '');
    const sockJsUrl = cleanHttp.endsWith('/ws') ? cleanHttp : `${cleanHttp}/ws`;
    return { wsUrl, sockJsUrl };
};

export const SocketProvider = ({ children }) => {
    const { isAuthenticated, user } = useAuth();
    const mailContext = useMail();
    const mailRef = useRef(mailContext);
    mailRef.current = mailContext;

    const [stompClient, setStompClient] = useState(null);
    const [isConnected, setIsConnected] = useState(false);

    // Lifecycle, single-timer, and generation tracking refs
    const clientRef = useRef(null);
    const notificationSubRef = useRef(null);
    const isConnectingRef = useRef(false);
    const isConnectedRef = useRef(false);
    isConnectedRef.current = isConnected;
    const generationRef = useRef(0);
    const reconnectTimerRef = useRef(null);
    const reconnectAttemptsRef = useRef(0);
    const stompAuthFailuresRef = useRef(0);
    const lastStompRefreshAttemptRef = useRef(0);
    const useSockJsFallbackRef = useRef(false);
    const messageQueueRef = useRef([]);
    const isAuthenticatedRef = useRef(isAuthenticated);
    isAuthenticatedRef.current = isAuthenticated;
    const notifPrefs = useNotificationPreferences();
    const notifPrefsRef = useRef(notifPrefs);
    useEffect(() => {
        notifPrefsRef.current = notifPrefs;
    }, [notifPrefs]);

    // Safely deactivate a STOMP client without triggering "WebSocket is closed before connection is established"
    const safeDeactivate = useCallback((clientInstance) => {
        if (!clientInstance) return;
        try {
            const ws = clientInstance.webSocket;
            if (ws && ws.readyState === 0) { // WebSocket.CONNECTING
                // Defer deactivation until handshake completes so browser does not throw error
                ws.onopen = () => {
                    try { clientInstance.deactivate(); } catch (e) { }
                };
                ws.onerror = () => {
                    try { clientInstance.deactivate(); } catch (e) { }
                };
                return;
            }
            clientInstance.deactivate();
        } catch (e) { }
    }, []);

    const handlePersonalNotification = (data) => {
        const { fetchEmails, fetchEmailsSilently, invalidateCache, currentFolder } = mailRef.current || {};
        const { inboxNotifications = true, sentNotifications = false, starredNotifications = true, snoozedNotifications = true } = notifPrefsRef.current || {};
        switch (data?.type) {
            case 'new_email':
                if (inboxNotifications) {
                    toast('New email received!', { icon: '📧' });
                }
                if (invalidateCache) {
                    invalidateCache('inbox');
                    invalidateCache('unread');
                    invalidateCache('all-inbox');
                    invalidateCache('allinbox');
                    invalidateCache('allmail');
                    invalidateCache('all-mail');
                }
                const activeFolder = (currentFolder || 'inbox').toLowerCase();
                if (fetchEmails) {
                    fetchEmails(activeFolder, true);
                }
                break;
            case 'send_progress':
                if (data.status === 'completed') {
                    // "Message sent" toast is shown immediately after send action; suppress duplicate toast here
                    const sendActiveFolder = (currentFolder || 'inbox').toLowerCase();
                    if (invalidateCache) {
                        invalidateCache('sent');
                        invalidateCache('draft');
                        invalidateCache('drafts');
                        invalidateCache('allmail');
                        invalidateCache('all-mail');
                    }
                    if (fetchEmails && ['sent', 'draft', 'drafts', 'all-mail', 'allmail'].includes(sendActiveFolder)) {
                        fetchEmails(sendActiveFolder, true);
                    }
                } else if (data.status === 'failed') {
                    console.error('[SocketContext][send_progress] Failed to send email:', data);
                    toast.error(data?.message || data?.error || 'Failed to send email');
                }
                break;
            case 'snooze_wake':
            case 'snooze_active':
            case 'snoozed_email':
                if (snoozedNotifications) {
                    toast(data?.message || 'Snoozed email is now active in Inbox', { icon: '⏰' });
                }
                if (fetchEmails) fetchEmails('inbox', true);
                break;
            case 'starred_email':
                if (starredNotifications) {
                    toast(data?.message || 'Email added to Starred', { icon: '⭐' });
                }
                break;
            default:
                if (data?.message) {
                    const msg = String(data.message).toLowerCase();
                    if (msg.includes('sent') && !sentNotifications) {
                        // Suppressed by sent confirmation preference
                    } else if ((msg.includes('new email') || msg.includes('new message') || msg.includes('inbox')) && !inboxNotifications) {
                        // Suppressed by inbox alert preference
                    } else if (msg.includes('star') && !starredNotifications) {
                        // Suppressed by starred alert preference
                    } else if (msg.includes('snooze') && !snoozedNotifications) {
                        // Suppressed by snoozed alert preference
                    } else {
                        toast(data.message);
                    }
                }
        }
    };

    const clearReconnectTimer = useCallback(() => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }
    }, []);

    const scheduleReconnect = useCallback(() => {
        if (!isAuthenticatedRef.current || isAuthRoute() || isSessionInvalidated()) return;
        if (!getAccessToken() && !getRefreshToken()) return;
        if (stompAuthFailuresRef.current >= MAX_STOMP_AUTH_FAILURES) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (reconnectTimerRef.current) return; // Only ONE reconnect timer at a time!

        const attempts = reconnectAttemptsRef.current;
        const delay = computeStompReconnectDelay(attempts);
        reconnectAttemptsRef.current += 1;

        // If native WebSocket fails repeatedly (e.g. proxy resets connection), switch to SockJS fallback
        if (attempts >= 1 && !useSockJsFallbackRef.current) {
            useSockJsFallbackRef.current = true;
        }

        reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            if (isAuthenticatedRef.current && !isAuthRoute() && !isSessionInvalidated()) {
                connectSocket();
            }
        }, delay);
    }, []);

    const connectSocket = useCallback(async () => {
        if (!isAuthenticatedRef.current || isAuthRoute() || isSessionInvalidated()) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (isConnectingRef.current) return;

        // Prevent duplicate connections: do not spawn if already active or connected
        const existingClient = clientRef.current;
        if (existingClient && (existingClient.connected || existingClient.active)) {
            return;
        }

        // Clean up previous notification subscription and client safely before creating a new one
        if (notificationSubRef.current) {
            try { notificationSubRef.current.unsubscribe(); } catch (e) { }
            notificationSubRef.current = null;
        }
        if (existingClient) {
            safeDeactivate(existingClient);
            clientRef.current = null;
        }

        isConnectingRef.current = true;
        const startedSessionGen = getSessionGeneration();
        const startedEmail = normalizeEmailKey(getActiveEmail());

        let token = getAccessToken();
        if (!token) {
            isConnectingRef.current = false;
            return;
        }

        // Ensure token is fresh before establishing STOMP session
        const payload = parseJwt(token);
        const isExpiredOrNearExpiry = !payload || !payload.exp || Date.now() >= payload.exp * 1000 - 30000;
        if (isExpiredOrNearExpiry) {
            try {
                token = await refreshAccessToken(token);
            } catch (e) {
                if (isSessionInvalidated() || isTerminalAuthError(e)) {
                    isConnectingRef.current = false;
                    clearReconnectTimer();
                    return;
                }
                console.warn('Could not refresh token prior to STOMP connect:', e?.message);
                token = null;
            }
        }

        if (
            !token ||
            !isAuthenticatedRef.current ||
            isSessionInvalidated() ||
            getSessionGeneration() !== startedSessionGen ||
            normalizeEmailKey(getActiveEmail()) !== startedEmail
        ) {
            isConnectingRef.current = false;
            if (!isSessionInvalidated() && isAuthenticatedRef.current && getSessionGeneration() === startedSessionGen) {
                scheduleReconnect();
            }
            return;
        }

        const currentGen = ++generationRef.current;
        const { wsUrl, sockJsUrl } = getWsEndpoints();

        const client = new Client({
            connectHeaders: {
                Authorization: `Bearer ${token}`
            },
            beforeConnect: async () => {
                if (!isAuthenticatedRef.current || isSessionInvalidated() || currentGen !== generationRef.current) {
                    isConnectingRef.current = false;
                    if (clientRef.current === client) {
                        clientRef.current = null;
                    }
                    safeDeactivate(client);
                    return;
                }
                let currentToken = getAccessToken();
                if (currentToken && isJwtExpired(currentToken, 30000)) {
                    try {
                        currentToken = await refreshAccessToken(currentToken);
                    } catch (e) {
                        if (isSessionInvalidated() || isTerminalAuthError(e)) {
                            isConnectingRef.current = false;
                            clearReconnectTimer();
                            if (clientRef.current === client) {
                                clientRef.current = null;
                            }
                            safeDeactivate(client);
                            return;
                        }
                    }
                }
                if (!currentToken) {
                    isConnectingRef.current = false;
                    if (clientRef.current === client) {
                        clientRef.current = null;
                    }
                    safeDeactivate(client);
                    return;
                }
                client.connectHeaders = {
                    Authorization: `Bearer ${currentToken}`
                };
            },
            connectionTimeout: 10000,
            reconnectDelay: 0, // Disabled built-in loop; controlled by exponential backoff scheduleReconnect
            heartbeatIncoming: 20000,
            heartbeatOutgoing: 20000,
            webSocketFactory: () => {
                try {
                    if (useSockJsFallbackRef.current) {
                        return new SockJS(sockJsUrl);
                    }
                    return new WebSocket(wsUrl);
                } catch (err) {
                    useSockJsFallbackRef.current = true;
                    return new SockJS(sockJsUrl);
                }
            }
        });

        client.onConnect = (frame) => {
            if (currentGen !== generationRef.current || clientRef.current !== client) return;
            isConnectingRef.current = false;
            reconnectAttemptsRef.current = 0;
            stompAuthFailuresRef.current = 0;
            clearReconnectTimer();
            setIsConnected(true);

            // Replace any prior personal notification subscription cleanly to prevent duplicate listeners
            if (notificationSubRef.current) {
                try { notificationSubRef.current.unsubscribe(); } catch (e) { }
                notificationSubRef.current = null;
            }
            try {
                notificationSubRef.current = client.subscribe('/user/topic/notifications', (message) => {
                    try {
                        const data = JSON.parse(message.body);
                        handlePersonalNotification(data);
                    } catch (e) { }
                });
            } catch (err) { }

            // Flush message queue once open
            while (messageQueueRef.current.length > 0) {
                const queued = messageQueueRef.current.shift();
                try {
                    const ws = client.webSocket;
                    if (client.connected && ws && (ws.readyState === 1 || ws.readyState === WebSocket?.OPEN)) {
                        client.publish(queued);
                    } else {
                        messageQueueRef.current.unshift(queued);
                        break;
                    }
                } catch (e) { }
            }
        };

        client.onStompError = async (frame) => {
            if (currentGen !== generationRef.current || clientRef.current !== client) return;
            isConnectingRef.current = false;
            setIsConnected(false);

            const {
                errorMsg,
                isExplicitAuthError,
                isSessionClosed,
                countsTowardAuthFailureLimit,
                shouldAttemptTokenRefresh,
            } = classifyStompBrokerError(frame?.headers?.message || '');

            if (isSessionInvalidated() || !isAuthenticatedRef.current) {
                clearReconnectTimer();
                clientRef.current = null;
                safeDeactivate(client);
                return;
            }

            if (countsTowardAuthFailureLimit) {
                stompAuthFailuresRef.current += 1;
                if (stompAuthFailuresRef.current <= 2) {
                    console.warn('STOMP broker reported auth error:', errorMsg);
                }
            } else if (isSessionClosed) {
                if (reconnectAttemptsRef.current <= 1) {
                    console.debug('STOMP session closed by broker/proxy; scheduling clean reconnect.');
                }
            } else {
                console.warn('STOMP broker reported error:', errorMsg);
            }

            // Coordinate STOMP auth failures with centralized single-flight refresh without creating refresh storms.
            const currentToken = getAccessToken();
            const tokenNeedsRefresh = !currentToken || isJwtExpired(currentToken, 30000);
            const now = Date.now();
            const canAttemptRefresh =
                !isSessionInvalidated() &&
                isAuthenticatedRef.current &&
                Boolean(getRefreshToken()) &&
                (shouldAttemptTokenRefresh || tokenNeedsRefresh) &&
                (now - lastStompRefreshAttemptRef.current > 10000);

            if (canAttemptRefresh) {
                lastStompRefreshAttemptRef.current = now;
                try {
                    const freshToken = await refreshAccessToken(currentToken);
                    if (freshToken && currentGen === generationRef.current) {
                        stompAuthFailuresRef.current = 0;
                        client.connectHeaders = {
                            Authorization: `Bearer ${freshToken}`
                        };
                    }
                } catch (e) {
                    if (isSessionInvalidated() || isTerminalAuthError(e)) {
                        clearReconnectTimer();
                        clientRef.current = null;
                        safeDeactivate(client);
                        return;
                    }
                }
            }

            if (currentGen !== generationRef.current || clientRef.current !== client) {
                safeDeactivate(client);
                return;
            }

            // Always tear down the dead client before scheduling reconnect so `client.active` does not block connectSocket()
            clientRef.current = null;
            safeDeactivate(client);

            if (stompAuthFailuresRef.current >= MAX_STOMP_AUTH_FAILURES) {
                clearReconnectTimer();
                return;
            }

            if (isAuthenticatedRef.current && !isSessionInvalidated()) {
                scheduleReconnect();
            }
        };

        client.onWebSocketError = () => {
            if (currentGen !== generationRef.current || clientRef.current !== client) return;
            isConnectingRef.current = false;
            setIsConnected(false);
            clientRef.current = null;
            safeDeactivate(client);
            if (!useSockJsFallbackRef.current) {
                useSockJsFallbackRef.current = true;
            }
            scheduleReconnect();
        };

        client.onWebSocketClose = () => {
            if (currentGen !== generationRef.current || clientRef.current !== client) return;
            isConnectingRef.current = false;
            setIsConnected(false);
            clientRef.current = null;
            safeDeactivate(client);
            if (!useSockJsFallbackRef.current) {
                useSockJsFallbackRef.current = true;
            }
            scheduleReconnect();
        };

        client.onDisconnect = () => {
            if (currentGen !== generationRef.current || clientRef.current !== client) return;
            isConnectingRef.current = false;
            setIsConnected(false);
        };

        // Wrap publish method to enforce readyState === 1 / WebSocket.OPEN
        const originalPublish = client.publish.bind(client);
        client.publish = function (params) {
            const ws = client.webSocket;
            if (client.connected && ws && (ws.readyState === 1 || ws.readyState === WebSocket?.OPEN)) {
                return originalPublish(params);
            }
            if (params) {
                messageQueueRef.current.push(params);
            }
        };

        // Wrap subscribe method so unsubscribe is always safe
        const originalSubscribe = client.subscribe.bind(client);
        client.subscribe = function (destination, callback, headers) {
            const ws = client.webSocket;
            if (!client.connected || !ws || (ws.readyState !== 1 && ws.readyState !== WebSocket?.OPEN)) {
                return {
                    id: null,
                    unsubscribe: () => { }
                };
            }
            const sub = originalSubscribe(destination, callback, headers);
            const originalUnsub = sub.unsubscribe.bind(sub);
            sub.unsubscribe = function (unsubHeaders) {
                const currentWs = client.webSocket;
                if (client.connected && currentWs && (currentWs.readyState === 1 || currentWs.readyState === WebSocket?.OPEN)) {
                    try {
                        return originalUnsub(unsubHeaders);
                    } catch (err) { }
                }
            };
            return sub;
        };

        clientRef.current = client;
        setStompClient(client);

        try {
            client.activate();
        } catch (e) {
            isConnectingRef.current = false;
            scheduleReconnect();
        }
    }, [clearReconnectTimer, scheduleReconnect, safeDeactivate]);

    // Listen to network online status to immediately restore WebSocket connection
    useEffect(() => {
        const handleOnline = () => {
            reconnectAttemptsRef.current = 0;
            stompAuthFailuresRef.current = 0;
            clearReconnectTimer();
            if (isAuthenticatedRef.current && !isSessionInvalidated() && (!clientRef.current || !clientRef.current.connected)) {
                connectSocket();
            }
        };

        window.addEventListener('online', handleOnline);
        return () => window.removeEventListener('online', handleOnline);
    }, [connectSocket, clearReconnectTimer]);

    // Listen to token refresh & session termination events from api.js
    useEffect(() => {
        const handleTokenRefreshed = (e) => {
            const refreshedEmail = normalizeEmailKey(e.detail?.email || '');
            const activeEmail = normalizeEmailKey(getActiveEmail());
            if (refreshedEmail && activeEmail && refreshedEmail !== activeEmail) {
                return;
            }
            const freshToken = e.detail?.accessToken;
            if (freshToken && isAuthenticatedRef.current && !isAuthRoute() && !isSessionInvalidated()) {
                stompAuthFailuresRef.current = 0;
                reconnectAttemptsRef.current = 0;
                if (clientRef.current) {
                    clientRef.current.connectHeaders = {
                        Authorization: `Bearer ${freshToken}`
                    };
                }
                // If the socket was disconnected, cleanly reconnect once with the renewed token
                if (!isConnectedRef.current && !isConnectingRef.current && (!clientRef.current || (!clientRef.current.connected && !clientRef.current.active))) {
                    clearReconnectTimer();
                    connectSocket();
                }
            }
        };

        const handleSessionEnded = () => {
            generationRef.current += 1;
            clearReconnectTimer();
            isConnectingRef.current = false;
            stompAuthFailuresRef.current = 0;
            if (notificationSubRef.current) {
                try { notificationSubRef.current.unsubscribe(); } catch (e) { }
                notificationSubRef.current = null;
            }
            if (clientRef.current) {
                safeDeactivate(clientRef.current);
                clientRef.current = null;
            }
            setStompClient(null);
            setIsConnected(false);
            messageQueueRef.current = [];
        };

        window.addEventListener('bnx-token-refreshed', handleTokenRefreshed);
        window.addEventListener('bnx-session-expired', handleSessionEnded);
        window.addEventListener('bnx-external-logout', handleSessionEnded);
        return () => {
            window.removeEventListener('bnx-token-refreshed', handleTokenRefreshed);
            window.removeEventListener('bnx-session-expired', handleSessionEnded);
            window.removeEventListener('bnx-external-logout', handleSessionEnded);
        };
    }, [connectSocket, clearReconnectTimer, safeDeactivate]);

    useEffect(() => {
        if (!isAuthenticated || isAuthRoute() || isSessionInvalidated()) {
            generationRef.current += 1;
            clearReconnectTimer();
            isConnectingRef.current = false;
            stompAuthFailuresRef.current = 0;
            if (clientRef.current) {
                safeDeactivate(clientRef.current);
                clientRef.current = null;
            }
            setStompClient(null);
            setIsConnected(false);
            messageQueueRef.current = [];
            return;
        }

        // Clear any pending outbound messages from previous account before establishing new socket
        messageQueueRef.current = [];
        stompAuthFailuresRef.current = 0;
        reconnectAttemptsRef.current = 0;

        // Only establish connection if not already connected or actively connecting
        if (!clientRef.current || (!clientRef.current.connected && !clientRef.current.active)) {
            connectSocket();
        }

        return () => {
            generationRef.current += 1;
            clearReconnectTimer();
            isConnectingRef.current = false;
            messageQueueRef.current = [];
            if (notificationSubRef.current) {
                try { notificationSubRef.current.unsubscribe(); } catch (e) { }
                notificationSubRef.current = null;
            }
            if (clientRef.current) {
                safeDeactivate(clientRef.current);
                clientRef.current = null;
            }
        };
    }, [isAuthenticated, user?.email]);

    const subscribeToChat = useCallback((chatId, callback) => {
        const client = clientRef.current;
        const ws = client?.webSocket;
        if (!client || !isConnected || !client.connected || !ws || (ws.readyState !== 1 && ws.readyState !== WebSocket?.OPEN)) {
            return null;
        }
        try {
            const rawSub = client.subscribe(`/topic/chat/${chatId}`, (message) => {
                try {
                    const data = JSON.parse(message.body);
                    callback(data);
                } catch (err) {
                    console.error("Failed to parse socket message JSON:", err);
                }
            });

            return {
                id: rawSub?.id,
                unsubscribe: () => {
                    try {
                        const currentWs = clientRef.current?.webSocket;
                        if (
                            clientRef.current &&
                            clientRef.current.connected &&
                            currentWs &&
                            (currentWs.readyState === 1 || currentWs.readyState === WebSocket?.OPEN)
                        ) {
                            rawSub.unsubscribe();
                        }
                    } catch (e) { }
                }
            };
        } catch (e) {
            console.error("Failed to subscribe to chat:", e);
            return null;
        }
    }, [isConnected]);

    const userEmailOrUsername = user?.email || user?.username;
    const sendMessage = useCallback((chatId, messageContent, attachmentsJson = null) => {
        if (!userEmailOrUsername) return false;

        const payload = {
            chatId: parseInt(chatId),
            sender: userEmailOrUsername,
            message: messageContent,
            attachmentsJson: attachmentsJson
        };

        const payloadStr = JSON.stringify(payload);
        if (payloadStr.length > 64 * 1024) {
            return false;
        }

        const client = clientRef.current;
        const ws = client?.webSocket;
        const isSocketOpen = Boolean(client && client.connected && ws && (ws.readyState === 1 || ws.readyState === WebSocket?.OPEN));

        const messageData = {
            destination: '/app/chat.send',
            body: payloadStr
        };

        if (!isSocketOpen) {
            return false;
        }

        try {
            client.publish(messageData);
            return true;
        } catch (e) {
            return false;
        }
    }, [userEmailOrUsername]);

    const value = useMemo(() => ({
        stompClient,
        isConnected,
        subscribeToChat,
        sendMessage
    }), [stompClient, isConnected, subscribeToChat, sendMessage]);

    return (
        <SocketContext.Provider value={value}>
            {children}
        </SocketContext.Provider>
    );
};

export const useSocket = () => {
    const context = useContext(SocketContext);
    if (!context) {
        return {
            stompClient: null,
            isConnected: false,
            subscribeToChat: () => null,
            sendMessage: () => false
        };
    }
    return context;
};

