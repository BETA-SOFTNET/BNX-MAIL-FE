import assert from "node:assert/strict";
import {
  MAX_STOMP_AUTH_FAILURES,
  classifyStompBrokerError,
  computeStompReconnectDelay,
} from "./stompLifecycle.js";

// Test 1: Transient "Session closed." does NOT poison auth failure counter
{
  const result = classifyStompBrokerError("Session closed.");
  assert.equal(result.isSessionClosed, true);
  assert.equal(result.isExplicitAuthError, false);
  assert.equal(result.countsTowardAuthFailureLimit, false);
  assert.equal(result.shouldAttemptTokenRefresh, false);
}

// Test 2: Explicit JWT/auth rejections DO count toward auth limit and trigger refresh
{
  const authErr = classifyStompBrokerError("Unauthorized: JWT token expired");
  assert.equal(authErr.isExplicitAuthError, true);
  assert.equal(authErr.countsTowardAuthFailureLimit, true);
  assert.equal(authErr.shouldAttemptTokenRefresh, true);
  assert.equal(MAX_STOMP_AUTH_FAILURES, 3);
}

// Test 3: Exponential backoff is bounded between 3s and 30s
{
  assert.equal(computeStompReconnectDelay(0), 3000);
  assert.equal(computeStompReconnectDelay(1), 6000);
  assert.equal(computeStompReconnectDelay(2), 12000);
  assert.equal(computeStompReconnectDelay(3), 24000);
  assert.equal(computeStompReconnectDelay(4), 30000);
  assert.equal(computeStompReconnectDelay(10), 30000);
}

console.log("stompLifecycle tests passed!");
