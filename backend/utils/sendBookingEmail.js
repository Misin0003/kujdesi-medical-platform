export const sendBookingEmail = async (
  to,
  subject,
  html,
  {
    apiKey = process.env.RESEND_API_KEY,
    from = process.env.EMAIL_FROM || "Kujdesi <onboarding@resend.dev>",
    fetchImpl = globalThis.fetch,
    timeoutMs = 5000,
  } = {}
) => {
  if (!apiKey || !to) return { sent: false, reason: "not-configured" };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html }),
      signal: controller.signal,
    });
    return response.ok ? { sent: true } : { sent: false, reason: "provider-error" };
  } catch {
    return { sent: false, reason: "request-error" };
  } finally {
    clearTimeout(timeout);
  }
};
