import test from "node:test";
import assert from "node:assert/strict";
import { sendBookingEmail } from "./sendBookingEmail.js";

test("missing Resend configuration skips delivery", async () => {
  let called = false;
  const result = await sendBookingEmail("patient@example.test", "Test", "<p>Test</p>", {
    apiKey: "", fetchImpl: async () => { called = true; return { ok: true }; },
  });
  assert.deepEqual(result, { sent: false, reason: "not-configured" });
  assert.equal(called, false);
});

test("Resend network and provider failures return safely without throwing", async () => {
  const network = await sendBookingEmail("patient@example.test", "Test", "<p>Test</p>", {
    apiKey: "test-key", fetchImpl: async () => { throw new Error("offline"); },
  });
  const provider = await sendBookingEmail("patient@example.test", "Test", "<p>Test</p>", {
    apiKey: "test-key", fetchImpl: async () => ({ ok: false }),
  });
  assert.deepEqual(network, { sent: false, reason: "request-error" });
  assert.deepEqual(provider, { sent: false, reason: "provider-error" });
});

test("Resend request aborts on timeout without sending a real email", async () => {
  const result = await sendBookingEmail("patient@example.test", "Test", "<p>Test</p>", {
    apiKey: "test-key",
    timeoutMs: 5,
    fetchImpl: (_url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }),
  });
  assert.deepEqual(result, { sent: false, reason: "request-error" });
});
