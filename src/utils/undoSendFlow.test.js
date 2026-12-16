import assert from "node:assert/strict";

globalThis.window = globalThis.window || {
  location: { hostname: "localhost", pathname: "/inbox" },
  localStorage: {
    _data: new Map(),
    getItem(k) { return this._data.has(k) ? this._data.get(k) : null; },
    setItem(k, v) { this._data.set(k, String(v)); },
    removeItem(k) { this._data.delete(k); },
  },
  sessionStorage: {
    _data: new Map(),
    getItem(k) { return this._data.has(k) ? this._data.get(k) : null; },
    setItem(k, v) { this._data.set(k, String(v)); },
    removeItem(k) { this._data.delete(k); },
  },
  dispatchEvent() {},
};

import {
  DEFAULT_UNDO_SEND_DELAY_SECONDS,
  buildUndoSendRequestMeta,
  resolveUndoSendMetadata,
  formatPendingEmailForDetails,
  normalizeUndoSendDelay,
} from "./undoSendSettings.js";

// Test 1: buildUndoSendRequestMeta enforces 5-second default without generating a random client pendingId
{
  assert.equal(DEFAULT_UNDO_SEND_DELAY_SECONDS, 5);
  const m1 = buildUndoSendRequestMeta();
  const m2 = buildUndoSendRequestMeta(0);
  const m3 = buildUndoSendRequestMeta(5);
  assert.equal(m1.undoDelay, 5);
  assert.equal(m2.undoDelay, 5);
  assert.equal(m3.undoDelay, 5);
  assert.equal("sendId" in m1, false);
  assert.equal("pendingId" in m1, false);
}

// Test 2: resolveUndoSendMetadata uses ONLY backend pendingId/sendId and rejects client fallback on immediate send
{
  const futureIso = new Date(Date.now() + 5000).toISOString();
  const pendingRes = {
    data: {
      success: true,
      data: {
        pendingId: "srv-pending-1",
        sendId: "srv-pending-1",
        status: "PENDING_UNDO",
        queued: true,
        undoDelay: 5,
        expiresAt: futureIso,
      },
    },
  };
  const meta = resolveUndoSendMetadata(pendingRes, 5);
  assert.equal(meta.isQueuedPending, true);
  assert.equal(meta.resolvedSendId, "srv-pending-1");
  assert.equal(meta.resolvedDelay, 5);
  assert.ok(Math.abs(meta.resolvedExpiresAt - Date.parse(futureIso)) < 50);

  // Even when a backend sends immediately without explicit status/queued flags or without a pendingId,
  // frontend must NEVER fabricate or reuse a client-generated ID.
  const immediateWithoutFlagsRes = {
    data: {
      success: true,
      data: {
        uid: "uid-100",
        from: "sender@bnxmail.com",
        to: "receiver@bnxmail.com",
        folderName: "Sent",
      },
    },
  };
  const immediateMeta = resolveUndoSendMetadata(immediateWithoutFlagsRes, 5);
  assert.equal(immediateMeta.isQueuedPending, false);
  assert.equal(immediateMeta.resolvedSendId, null);
  assert.equal(immediateMeta.resolvedDelay, 0);

  const sentRes = {
    data: {
      success: true,
      data: {
        uid: "uid-100",
        status: "SENT",
        queued: false,
      },
    },
  };
  const sentMeta = resolveUndoSendMetadata(sentRes, "client-fallback", 5);
  assert.equal(sentMeta.isQueuedPending, false);
  assert.equal(sentMeta.resolvedSendId, null);
  assert.equal(sentMeta.resolvedDelay, 0);
}

// Test 3: formatPendingEmailForDetails builds EmailDetails view for pending Undo Send item
{
  const item = {
    sendId: "send-preview-1",
    status: "PENDING_UNDO",
    expiresAt: Date.now() + 5000,
    emailData: {
      to: "receiver@bnxmail.com",
      cc: "cc@bnxmail.com",
      subject: "Project Proposal",
      body: "<p>Hello <b>Team</b></p>",
      attachments: [{ fileName: "proposal.pdf", filePath: "/tmp/proposal.pdf", size: 2048 }],
      inReplyTo: "<orig-123@bnxmail.com>",
      references: "<orig-123@bnxmail.com>",
    },
  };

  const formatted = formatPendingEmailForDetails(item, {
    email: "sender@bnxmail.com",
    name: "Sender User",
  });

  assert.equal(formatted.isPendingPreview, true);
  assert.equal(formatted.pendingStatus, "PENDING_UNDO");
  assert.equal(formatted.folderName, "Outbox");
  assert.equal(formatted.uid, "pending:send-preview-1");
  assert.equal(formatted.sendId, "send-preview-1");
  assert.equal(formatted.senderEmail, "sender@bnxmail.com");
  assert.equal(formatted.senderName, "Sender User");
  assert.equal(formatted.to, "receiver@bnxmail.com");
  assert.equal(formatted.cc, "cc@bnxmail.com");
  assert.equal(formatted.subject, "Project Proposal");
  assert.equal(formatted.htmlBody, "<p>Hello <b>Team</b></p>");
  assert.equal(formatted.attachments.length, 1);
  assert.equal(formatted.hasAttachments, true);
  assert.equal(formatted.inReplyTo, "<orig-123@bnxmail.com>");
}

// Test 4: formatPendingEmailForDetails transitions smoothly once delivered (SENT)
{
  const deliveredItem = {
    sendId: "send-preview-2",
    status: "SENT",
    sentUid: "imap-uid-555",
    emailData: {
      to: "alice@bnxmail.com",
      subject: "Fwd: Invoice",
      body: "<p>Forwarded</p>",
      attachments: [],
    },
  };
  const formatted = formatPendingEmailForDetails(deliveredItem, { email: "bob@bnxmail.com" });
  assert.equal(formatted.isPendingPreview, true);
  assert.equal(formatted.pendingStatus, "SENT");
  assert.equal(formatted.folderName, "Sent");
  assert.equal(formatted.uid, "imap-uid-555");
}

// Test 5: normalizeUndoSendDelay converts legacy ms cleanly
{
  assert.equal(normalizeUndoSendDelay(5000, 5), 5);
  assert.equal(normalizeUndoSendDelay(10, 5), 10);
  assert.equal(normalizeUndoSendDelay("invalid", 5), 5);
}

console.log("All Undo Send flow tests passed!");
