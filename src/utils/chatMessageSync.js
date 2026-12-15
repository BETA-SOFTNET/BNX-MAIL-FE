/**
 * Pure helpers for Colab Group Comments synchronization, sender identity,
 * chronological ordering, and duplicate-free message merging.
 */

export const parseChatMessageDate = (timestamp) => {
  if (!timestamp) return null;

  if (timestamp instanceof Date) {
    return isNaN(timestamp.getTime()) ? null : timestamp;
  }

  if (typeof timestamp === 'number') {
    const d = new Date(timestamp);
    return isNaN(d.getTime()) ? null : d;
  }

  if (Array.isArray(timestamp)) {
    const [year, month, day, hour = 0, minute = 0, second = 0] = timestamp;
    const d = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    return isNaN(d.getTime()) ? null : d;
  }

  if (typeof timestamp === 'string') {
    let str = timestamp.trim();
    if (!str) return null;

    if (str.includes(' ') && !str.includes('T')) {
      str = str.replace(' ', 'T');
    }

    const hasTimezone = /Z$|[+-]\d{2}(:?\d{2})?$/i.test(str);
    if (!hasTimezone) {
      str = `${str}Z`;
    }

    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(timestamp);
  return isNaN(d.getTime()) ? null : d;
};

export const isGroupMessageFromUser = (msg, currentUser) => {
  if (!msg || !currentUser) return false;

  const userId = currentUser.id ?? currentUser.userId;
  const msgSenderId =
    msg.senderId ??
    msg.userId ??
    msg.senderInfo?.id ??
    msg.user?.id;
  if (
    userId !== undefined &&
    userId !== null &&
    msgSenderId !== undefined &&
    msgSenderId !== null &&
    String(userId).trim() !== '' &&
    String(msgSenderId).trim() !== ''
  ) {
    return String(userId).trim() === String(msgSenderId).trim();
  }

  const userEmail = (currentUser.email || '').toLowerCase().trim();
  const userUsername = (currentUser.username || '').toLowerCase().trim();
  const senderEmail = (msg.senderEmail || msg.sender_email || '').toLowerCase().trim();
  const rawSender = (msg.sender || msg.from || '').toLowerCase().trim();
  const senderUsername = (
    msg.senderUsername ||
    msg.sender_username ||
    msg.username ||
    msg.userName ||
    ''
  ).toLowerCase().trim();

  if (userEmail) {
    if (senderEmail && senderEmail === userEmail) return true;
    if (rawSender && rawSender === userEmail) return true;
  }

  if (userUsername) {
    if (senderUsername && senderUsername === userUsername) return true;
    if (rawSender && !rawSender.includes('@') && rawSender === userUsername) return true;
    if (senderEmail && !senderEmail.includes('@') && senderEmail === userUsername) return true;
    if (!userEmail) {
      if (rawSender && rawSender.includes('@') && rawSender.split('@')[0] === userUsername) return true;
      if (senderEmail && senderEmail.includes('@') && senderEmail.split('@')[0] === userUsername) return true;
    }
  }

  return false;
};

export const normalizeGroupComment = (msg, attachmentParser = null) => {
  if (!msg) return null;
  const content =
    msg.content !== undefined && msg.content !== null
      ? msg.content
      : msg.message !== undefined && msg.message !== null
        ? msg.message
        : msg.text || msg.body || '';
  const sender = msg.sender || msg.senderEmail || msg.sender_email || msg.from || '';
  const timestamp = msg.timestamp || msg.createdAt || msg.created_at || msg.time || msg.sentDate || '';
  const id = msg.id !== undefined && msg.id !== null ? msg.id : msg._id;

  return {
    ...msg,
    id,
    sender,
    content,
    message: content,
    attachmentsJson:
      msg.attachmentsJson !== undefined && msg.attachmentsJson !== null ? msg.attachmentsJson : null,
    parsedAttachments:
      msg.parsedAttachments || (typeof attachmentParser === 'function' ? attachmentParser(msg) : undefined),
    timestamp,
    isOptimistic: Boolean(msg.isOptimistic),
    sendFailed: Boolean(msg.sendFailed),
  };
};

export const sortGroupMessagesChronologically = (list = []) => {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const timeA = parseChatMessageDate(a?.timestamp)?.getTime() ?? 0;
    const timeB = parseChatMessageDate(b?.timestamp)?.getTime() ?? 0;
    if (timeA !== timeB) return timeA - timeB;

    const aPending = Boolean(a?.isOptimistic || a?.sendFailed);
    const bPending = Boolean(b?.isOptimistic || b?.sendFailed);
    if (aPending !== bPending) return aPending ? 1 : -1;

    const numA = Number(a?.id);
    const numB = Number(b?.id);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
      return numA - numB;
    }
    return String(a?.id ?? '').localeCompare(String(b?.id ?? ''));
  });
};

const isSameOptimisticContent = (localMsg, serverMsg) => {
  if (!localMsg || !serverMsg) return false;
  const localContent = String(localMsg.content ?? localMsg.message ?? '').trim();
  const serverContent = String(serverMsg.content ?? serverMsg.message ?? '').trim();
  if (localContent !== serverContent) return false;

  const localSender = String(localMsg.senderEmail || localMsg.sender || '').toLowerCase().trim();
  const serverSender = String(serverMsg.senderEmail || serverMsg.sender || '').toLowerCase().trim();
  if (localSender && serverSender && localSender !== serverSender) return false;

  const localTime = parseChatMessageDate(localMsg.timestamp)?.getTime() ?? 0;
  const serverTime = parseChatMessageDate(serverMsg.timestamp)?.getTime() ?? 0;
  if (localTime && serverTime && serverTime < localTime - 10000) return false;
  return true;
};

/**
 * Merges authoritative server message history with in-memory optimistic/failed messages
 * and any WebSocket messages that arrived after fetchStartedAt, without duplicating
 * or letting stale API responses drop freshly received comments.
 */
export const mergeGroupMessages = (
  currentMessages = [],
  serverMessages = [],
  { fetchStartedAt = Date.now(), pendingDeleteIds = new Set(), currentUser = null } = {}
) => {
  const byId = new Map();
  const serverList = [];

  (serverMessages || []).forEach((raw) => {
    if (!raw || raw.id === undefined || raw.id === null) return;
    const strId = String(raw.id);
    if (pendingDeleteIds && pendingDeleteIds.has(strId)) return;
    const cleaned = {
      ...raw,
      isOptimistic: false,
      sendFailed: false,
    };
    if (!byId.has(strId)) {
      byId.set(strId, cleaned);
      serverList.push(cleaned);
    }
  });

  (currentMessages || []).forEach((localMsg) => {
    if (!localMsg) return;
    const localId = localMsg.id !== undefined && localMsg.id !== null ? String(localMsg.id) : '';
    if (localId && pendingDeleteIds && pendingDeleteIds.has(localId)) return;

    if (localMsg.isOptimistic || localMsg.sendFailed) {
      // Drop optimistic/failed copy if server history already includes the confirmed message
      const alreadyConfirmedOnServer = serverList.some((srv) => {
        if (localId && String(srv.id) === localId) return true;
        if (currentUser && !isGroupMessageFromUser(srv, currentUser)) return false;
        return isSameOptimisticContent(localMsg, srv);
      });
      if (!alreadyConfirmedOnServer && localId && !byId.has(localId)) {
        byId.set(localId, localMsg);
      }
      return;
    }

    // Preserve confirmed real-time WebSocket messages that arrived while this fetch was in flight
    if (
      localId &&
      !byId.has(localId) &&
      localMsg._receivedViaWsAt &&
      localMsg._receivedViaWsAt >= fetchStartedAt - 2000
    ) {
      byId.set(localId, localMsg);
    }
  });

  return sortGroupMessagesChronologically(Array.from(byId.values()));
};

export const isBroadcastSocketEvent = (payload) => {
  if (!payload || typeof payload !== 'object') return false;
  const t = String(payload.type || payload.eventType || '').toUpperCase();
  if (t === 'BROADCAST' || t === 'GROUP_BROADCAST' || t === 'NEW_BROADCAST') return true;
  return (
    payload.subject !== undefined &&
    payload.body !== undefined &&
    payload.content === undefined &&
    payload.message === undefined
  );
};

export const parseBroadcastAttachments = (broadcast) => {
  if (!broadcast) return [];
  if (Array.isArray(broadcast.parsedAttachments)) return broadcast.parsedAttachments;
  if (Array.isArray(broadcast.attachments)) return broadcast.attachments.filter(Boolean);
  if (Array.isArray(broadcast.attachmentsJson)) return broadcast.attachmentsJson.filter(Boolean);
  if (typeof broadcast.attachmentsJson === 'string' && broadcast.attachmentsJson.trim()) {
    try {
      const parsed = JSON.parse(broadcast.attachmentsJson);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
      if (parsed && typeof parsed === 'object') return [parsed];
    } catch {
      return [];
    }
  }
  return [];
};

export const normalizeGroupBroadcast = (b) => {
  if (!b || typeof b !== 'object') return null;
  const sentDate = b.sentDate || b.date || b.createdAt || b.timestamp || '';
  const from = b.from || b.senderEmail || b.sender || '';
  return {
    ...b,
    id: b.id !== undefined && b.id !== null ? b.id : b._id,
    subject: b.subject ?? '',
    body: b.body ?? b.textPlain ?? '',
    from,
    sentDate,
  };
};

export const mergeGroupBroadcasts = (existingList = [], incomingList = []) => {
  const byKey = new Map();
  const addItem = (raw) => {
    const item = normalizeGroupBroadcast(raw);
    if (!item) return;
    const key =
      item.id !== undefined && item.id !== null && String(item.id).trim() !== ''
        ? `id:${String(item.id)}`
        : `fp:${String(item.from).toLowerCase()}|${String(item.subject)}|${String(item.sentDate)}`;
    byKey.set(key, item);
  };

  (existingList || []).forEach(addItem);
  (incomingList || []).forEach(addItem);

  return Array.from(byKey.values()).sort((a, b) => {
    const timeA = parseChatMessageDate(a.sentDate)?.getTime() ?? 0;
    const timeB = parseChatMessageDate(b.sentDate)?.getTime() ?? 0;
    if (timeA !== timeB) return timeB - timeA;
    const numA = Number(a.id);
    const numB = Number(b.id);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numB - numA;
    return String(b.id ?? '').localeCompare(String(a.id ?? ''));
  });
};

