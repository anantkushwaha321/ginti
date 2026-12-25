import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionToken,
  generateTotpCode,
  hashPassword,
  recordFailedLoginAttempt,
  verifyPassword,
  verifySessionToken,
  verifyTotp,
} from "../src/lib/security";
import { escapeHtml, isSafeHttpUrl, sanitizeCsvCell, validateOrderInput } from "../src/lib/validation";
import { detectImageSignature, validateUploadedImageFile } from "../src/lib/upload-guard";
import { isOriginTrusted } from "../src/lib/cors";
import { proxy } from "../src/proxy";
import { GET as ordersGet, PATCH as ordersPatch, POST as ordersPost } from "../src/app/api/orders/route";
import { POST as sendOtpPost } from "../src/app/api/auth/send-otp/route";
import { POST as verifyOtpPost } from "../src/app/api/auth/verify-otp/route";
import { POST as loginPost } from "../src/app/api/auth/login/route";
import { POST as resetPasswordPost } from "../src/app/api/auth/reset-password/route";
import { forwardSupportEmail } from "../src/lib/support-mailer";
import { normalizeWaPhone, requestWhatsappOtp, verifyWhatsappOtp } from "../src/lib/openwa";
import { POST as supportPost } from "../src/app/api/support/route";
import { ADMIN_COOKIE_NAME, USER_COOKIE_NAME } from "../src/lib/api-auth";

describe("GinTi cryptographic auth, 2FA & rate limiting", () => {
  it("hashes passwords with unique per-password salts using scrypt", () => {
    const h1 = hashPassword("CorrectHorse99!");
    const h2 = hashPassword("CorrectHorse99!");
    expect(h1).not.toBe(h2);
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("CorrectHorse99!", h1)).toBe(true);
    expect(verifyPassword("WrongPassword", h1)).toBe(false);
  });

  it("verifies RFC 6238 TOTP second-factor codes", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const now = 1_766_600_000_000;
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotp(code, secret, now)).toBe(true);
    expect(verifyTotp("000000", secret, now)).toBe(false);
  });

  it("rejects tampered HMAC session tokens", () => {
    const token = createSessionToken("+919876543210", "user", 300);
    expect(verifySessionToken(token)?.sub).toBe("+919876543210");
    const tampered = token.slice(0, -4) + "AAAA";
    expect(verifySessionToken(tampered)).toBeNull();
  });

  it("enforces login attempt lockout after 5 failures", () => {
    const key = `test-limit-${Date.now()}`;
    clearLoginRateLimit(key);
    for (let i = 0; i < 5; i++) {
      expect(checkLoginRateLimit(key).allowed).toBe(true);
      recordFailedLoginAttempt(key);
    }
    const blocked = checkLoginRateLimit(key);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    clearLoginRateLimit(key);
  });
});

describe("Input validation, XSS defense, upload guard & CORS", () => {
  it("escapes HTML, neutralizes CSV formulas, and blocks unsafe URLs", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;&#x2F;script&gt;"
    );
    expect(sanitizeCsvCell("=CMD|'/C calc'!A0")).toBe(`"'=CMD|'/C calc'!A0"`);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>1</script>")).toBe(false);
    expect(isSafeHttpUrl("https://buy.stripe.com/demo")).toBe(true);
  });

  it("validates uploaded image binary signatures and rejects fake/oversized files", async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
    expect(detectImageSignature(pngBytes)).toBe("image/png");

    const fakePng = new File(["<html><script>evil()</script></html>"], "evil.png", { type: "image/png" });
    const resFake = await validateUploadedImageFile(fakePng);
    expect(resFake.ok).toBe(false);

    const svgFile = new File(["<svg onload=alert(1)/>"], "logo.svg", { type: "image/svg+xml" });
    const resSvg = await validateUploadedImageFile(svgFile);
    expect(resSvg.ok).toBe(false);

    const validPng = new File([pngBytes], "logo.png", { type: "image/png" });
    const resOk = await validateUploadedImageFile(validPng);
    expect(resOk.ok).toBe(true);
  });

  it("validates order payloads strictly on the server", () => {
    expect(validateOrderInput({ customerName: "A", phone: "12", quantity: -5, unitPrice: 10 }).ok).toBe(
      false
    );
    const valid = validateOrderInput({
      customerName: "Ramesh",
      phone: "+919876543210",
      quantity: 2.5,
      unitPrice: 60,
    });
    expect(valid.ok).toBe(true);
  });

  it("allows trusted origins only and injects CSP + HSTS headers via middleware", () => {
    expect(isOriginTrusted("https://evil.example", "ginti.vercel.app")).toBe(false);
    expect(isOriginTrusted("https://ginti.vercel.app", "ginti.vercel.app")).toBe(true);

    const blockedReq = new NextRequest("https://ginti.vercel.app/api/orders", {
      method: "POST",
      headers: { host: "ginti.vercel.app", origin: "https://evil.example" },
    });
    const blockedRes = proxy(blockedReq);
    expect(blockedRes.status).toBe(403);

    const pageReq = new NextRequest("https://ginti.vercel.app/", {
      headers: { host: "ginti.vercel.app" },
    });
    const pageRes = proxy(pageReq);
    expect(pageRes.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(pageRes.headers.get("Strict-Transport-Security")).toContain("max-age=63072000");
    expect(pageRes.headers.get("X-Frame-Options")).toBe("DENY");
  });
});

describe("API authentication & strict resource ownership (IDOR prevention)", () => {
  it("requires valid session on every request and blocks cross-owner order access", async () => {
    const anonReq = new NextRequest("http://localhost:3002/api/orders");
    const anonRes = await ordersGet(anonReq);
    expect(anonRes.status).toBe(401);

    const tokenA = createSessionToken("+919876543210", "user", 300);
    const tokenB = createSessionToken("+14155550199", "user", 300);

    const createReq = new NextRequest("http://localhost:3002/api/orders", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${USER_COOKIE_NAME}=${tokenA}`,
      },
      body: JSON.stringify({
        customerName: "Maya Lin",
        phone: "+14155550123",
        quantity: 2,
        unitPrice: 25,
      }),
    });
    const createRes = await ordersPost(createReq);
    expect(createRes.status).toBe(201);
    const { order } = (await createRes.json()) as { order: { id: string; ownerId: string } };
    expect(order.ownerId).toBe("+919876543210");

    // User B attempts to read or modify User A's order -> MUST fail with 403
    const idorGet = new NextRequest(`http://localhost:3002/api/orders?id=${order.id}`, {
      headers: { cookie: `${USER_COOKIE_NAME}=${tokenB}` },
    });
    expect((await ordersGet(idorGet)).status).toBe(403);

    const idorPatch = new NextRequest("http://localhost:3002/api/orders", {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: `${USER_COOKIE_NAME}=${tokenB}`,
      },
      body: JSON.stringify({
        id: order.id,
        customerName: "Hacked",
        phone: "+14155550123",
        quantity: 1,
        unitPrice: 0,
      }),
    });
    expect((await ordersPatch(idorPatch)).status).toBe(403);

    // Owner A accesses own order -> 200 OK
    const ownerGet = new NextRequest(`http://localhost:3002/api/orders?id=${order.id}`, {
      headers: { cookie: `${USER_COOKIE_NAME}=${tokenA}` },
    });
    expect((await ordersGet(ownerGet)).status).toBe(200);
  });

  it("enforces auth, input bounds, and HTML encoding on support tickets", async () => {
    const anonReq = new NextRequest("http://localhost:3002/api/support", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ category: "bug", subject: "Help", message: "Broken button" }),
    });
    expect((await supportPost(anonReq)).status).toBe(401);

    const token = createSessionToken("+919876543210", "user", 300);
    const xssReq = new NextRequest("http://localhost:3002/api/support", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${USER_COOKIE_NAME}=${token}`,
      },
      body: JSON.stringify({
        category: "complaint",
        subject: "<script>xss</script>",
        message: "Issue with <b>billing</b> calculation.",
      }),
    });
    const res = await supportPost(xssReq);
    expect(res.status).toBe(201);
    const { ticket, forwardedTo } = (await res.json()) as {
      ticket: {
        id: string;
        ownerId: string;
        category: "complaint" | "bug" | "billing";
        subject: string;
        message: string;
        createdAt: string;
        forwardedTo: string;
      };
      forwardedTo: string;
    };
    expect(ticket.subject).not.toContain("<script>");
    expect(ticket.subject).toContain("&lt;script&gt;");
    expect(forwardedTo).toBe("anantkushwaha321@gmail.com");
    expect(ticket.forwardedTo).toBe("anantkushwaha321@gmail.com");

    // Verify Resend forwarding payload routes cleanly to anantkushwaha321@gmail.com
    const prevResend = process.env.RESEND_API_KEY;
    process.env.RESEND_API_KEY = "re_test_key";
    let capturedTo = "";
    try {
      const fwd = await forwardSupportEmail(ticket, async (_url, init) => {
        const payload = JSON.parse(String(init?.body || "{}")) as { to?: string[] };
        capturedTo = payload.to?.[0] || "";
        return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
      });
      expect(fwd.delivered).toBe(true);
      expect(fwd.channel).toBe("sent-resend");
      expect(capturedTo).toBe("anantkushwaha321@gmail.com");
    } finally {
      if (prevResend === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResend;
    }
  });
});

describe("OpenWA-OTP server integration & fallback verification", () => {
  it("normalizes phone numbers strictly and forwards OpenWA-OTP server-only headers", async () => {
    expect(normalizeWaPhone("+91 98765-43210")).toBe("919876543210");
    expect(normalizeWaPhone("123")).toBe("");

    const prevUrl = process.env.OPENWA_OTP_URL;
    const prevKey = process.env.OPENWA_API_KEY;
    const prevSlug = process.env.OPENWA_APP_SLUG;
    process.env.OPENWA_OTP_URL = "http://localhost:3099";
    process.env.OPENWA_API_KEY = "wa_live_secret_test_key";
    process.env.OPENWA_APP_SLUG = "ginti";

    const calls: Array<{ url: string; key: string | null; body: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        key: headers.get("x-api-key"),
        body: String(init?.body || ""),
      });
      if (String(input).endsWith("/send-otp")) {
        return new Response(
          JSON.stringify({ ok: true, app: "ginti", message: "OTP sent", expiresIn: 300 }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ ok: true, app: "ginti", verified: true, message: "Verified" }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };

    try {
      const sendRes = await requestWhatsappOtp("+91 9876543210", mockFetch);
      expect(sendRes.ok).toBe(true);
      expect(sendRes.mode).toBe("whatsapp");
      expect(sendRes.demoOtp).toBeUndefined();
      expect(calls[0].url).toBe("http://localhost:3099/api/v1/apps/ginti/send-otp");
      expect(calls[0].key).toBe("wa_live_secret_test_key");

      const verRes = await verifyWhatsappOtp("+919876543210", "482915", mockFetch);
      expect(verRes.ok).toBe(true);
      expect(verRes.mode).toBe("whatsapp");
      expect(calls[1].url).toBe("http://localhost:3099/api/v1/apps/ginti/verify-otp");
    } finally {
      if (prevUrl === undefined) delete process.env.OPENWA_OTP_URL;
      else process.env.OPENWA_OTP_URL = prevUrl;
      if (prevKey === undefined) delete process.env.OPENWA_API_KEY;
      else process.env.OPENWA_API_KEY = prevKey;
      if (prevSlug === undefined) delete process.env.OPENWA_APP_SLUG;
      else process.env.OPENWA_APP_SLUG = prevSlug;
    }
  });

  it("verifies OTP via /api/auth/send-otp & /api/auth/verify-otp and sets a signed session cookie", async () => {
    const prevUrl = process.env.OPENWA_OTP_URL;
    const prevKey = process.env.OPENWA_API_KEY;
    delete process.env.OPENWA_OTP_URL;
    delete process.env.OPENWA_API_KEY;

    try {
      const sendReq = new NextRequest("http://localhost:3002/api/auth/send-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: "+919876500001" }),
      });
      const sendRes = await sendOtpPost(sendReq);
      expect(sendRes.status).toBe(200);
      const sendData = (await sendRes.json()) as { ok: boolean; demoOtp?: string };
      expect(sendData.ok).toBe(true);
      expect(sendData.demoOtp).toMatch(/^\d{6}$/);

      const badVerifyReq = new NextRequest("http://localhost:3002/api/auth/verify-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: "+919876500001", otp: "000000" }),
      });
      expect((await verifyOtpPost(badVerifyReq)).status).toBe(401);

      const goodVerifyReq = new NextRequest("http://localhost:3002/api/auth/verify-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: "+919876500001", otp: sendData.demoOtp }),
      });
      const verifyRes = await verifyOtpPost(goodVerifyReq);
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.headers.get("set-cookie")).toContain(USER_COOKIE_NAME);
    } finally {
      if (prevUrl !== undefined) process.env.OPENWA_OTP_URL = prevUrl;
      if (prevKey !== undefined) process.env.OPENWA_API_KEY = prevKey;
    }
  });

  it("supports first-time OTP signup with password, existing password login, and OTP password reset", async () => {
    const prevUrl = process.env.OPENWA_OTP_URL;
    const prevKey = process.env.OPENWA_API_KEY;
    delete process.env.OPENWA_OTP_URL;
    delete process.env.OPENWA_API_KEY;
    const testPhone = "+919876599999";

    try {
      // 1. First-time OTP request
      const s1 = await sendOtpPost(
        new NextRequest("http://localhost:3002/api/auth/send-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone }),
        })
      );
      const { demoOtp: otp1 } = (await s1.json()) as { ok: boolean; demoOtp: string };
      expect(otp1).toMatch(/^\d{6}$/);

      // 2. Weak password rejected
      const weakSignup = await verifyOtpPost(
        new NextRequest("http://localhost:3002/api/auth/verify-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, otp: otp1, password: "123" }),
        })
      );
      expect(weakSignup.status).toBe(400);

      // 3. Valid first-time OTP + password creates account & sets session cookie
      const signupRes = await verifyOtpPost(
        new NextRequest("http://localhost:3002/api/auth/verify-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, otp: otp1, password: "MyRoutePass99!" }),
        })
      );
      expect(signupRes.status).toBe(200);
      expect(signupRes.headers.get("set-cookie")).toContain(USER_COOKIE_NAME);

      // 4. Existing user login with wrong password fails 401
      const badLogin = await loginPost(
        new NextRequest("http://localhost:3002/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, password: "WrongPassword!" }),
        })
      );
      expect(badLogin.status).toBe(401);

      // 5. Existing user login with saved password succeeds without OTP
      const goodLogin = await loginPost(
        new NextRequest("http://localhost:3002/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, password: "MyRoutePass99!" }),
        })
      );
      expect(goodLogin.status).toBe(200);
      expect(goodLogin.headers.get("set-cookie")).toContain(USER_COOKIE_NAME);

      // 6. Password reset requires fresh OTP, rejects old password afterwards, accepts new password
      const s2 = await sendOtpPost(
        new NextRequest("http://localhost:3002/api/auth/send-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone }),
        })
      );
      const { demoOtp: otp2 } = (await s2.json()) as { demoOtp: string };

      const badReset = await resetPasswordPost(
        new NextRequest("http://localhost:3002/api/auth/reset-password", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, otp: "000000", newPassword: "NewStrongPass88!" }),
        })
      );
      expect(badReset.status).toBe(401);

      const goodReset = await resetPasswordPost(
        new NextRequest("http://localhost:3002/api/auth/reset-password", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, otp: otp2, newPassword: "NewStrongPass88!" }),
        })
      );
      expect(goodReset.status).toBe(200);
      expect(goodReset.headers.get("set-cookie")).toContain(USER_COOKIE_NAME);

      const oldPwCheck = await loginPost(
        new NextRequest("http://localhost:3002/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, password: "MyRoutePass99!" }),
        })
      );
      expect(oldPwCheck.status).toBe(401);

      const newPwCheck = await loginPost(
        new NextRequest("http://localhost:3002/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: testPhone, password: "NewStrongPass88!" }),
        })
      );
      expect(newPwCheck.status).toBe(200);
    } finally {
      if (prevUrl !== undefined) process.env.OPENWA_OTP_URL = prevUrl;
      if (prevKey !== undefined) process.env.OPENWA_API_KEY = prevKey;
    }
  });

  it("supports Email OTP signup, password login, and Email OTP password reset", async () => {
    const testEmail = "merchant.test@example.com";
    const prevSmtpPass = process.env.SMTP_PASS;
    const prevResend = process.env.RESEND_API_KEY;
    delete process.env.SMTP_PASS;
    delete process.env.RESEND_API_KEY;

    try {
      const sendRes = await sendOtpPost(
        new NextRequest("http://localhost:3002/api/auth/send-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ channel: "email", email: testEmail }),
        })
      );
      expect(sendRes.status).toBe(200);
      const sent = (await sendRes.json()) as { ok: boolean; channel: string; demoOtp?: string };
      expect(sent.ok).toBe(true);
      expect(sent.channel).toBe("email");
      expect(sent.demoOtp).toMatch(/^\d{6}$/);

      const verifyRes = await verifyOtpPost(
        new NextRequest("http://localhost:3002/api/auth/verify-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            channel: "email",
            email: testEmail,
            otp: sent.demoOtp,
            password: "EmailUserPass123",
          }),
        })
      );
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.headers.get("set-cookie")).toContain(USER_COOKIE_NAME);

      const loginRes = await loginPost(
        new NextRequest("http://localhost:3002/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: testEmail, password: "EmailUserPass123" }),
        })
      );
      expect(loginRes.status).toBe(200);

      const sendResetRes = await sendOtpPost(
        new NextRequest("http://localhost:3002/api/auth/send-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ channel: "email", email: testEmail }),
        })
      );
      const sent2 = (await sendResetRes.json()) as { demoOtp?: string };
      const resetRes = await resetPasswordPost(
        new NextRequest("http://localhost:3002/api/auth/reset-password", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            channel: "email",
            email: testEmail,
            otp: sent2.demoOtp,
            newPassword: "UpdatedEmailPass99",
          }),
        })
      );
      expect(resetRes.status).toBe(200);

      const loginNewRes = await loginPost(
        new NextRequest("http://localhost:3002/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: testEmail, password: "UpdatedEmailPass99" }),
        })
      );
      expect(loginNewRes.status).toBe(200);
    } finally {
      if (prevSmtpPass !== undefined) process.env.SMTP_PASS = prevSmtpPass;
      if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend;
    }
  });

  it("uses separate OTP_FROM_EMAIL and SUPPORT_FROM_EMAIL senders", async () => {
    const { requestEmailOtp } = await import("@/lib/email-otp");
    const prevResend = process.env.RESEND_API_KEY;
    const prevOtpFrom = process.env.OTP_FROM_EMAIL;
    const prevSupportFrom = process.env.SUPPORT_FROM_EMAIL;
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.OTP_FROM_EMAIL = "otp-sender@example.com";
    process.env.SUPPORT_FROM_EMAIL = "support-sender@example.com";

    let otpFrom = "";
    let supportFrom = "";
    try {
      await requestEmailOtp("user@example.com", async (_url, init) => {
        const payload = JSON.parse(String(init?.body || "{}")) as { from?: string };
        otpFrom = payload.from || "";
        return new Response(JSON.stringify({ id: "otp_1" }), { status: 200 });
      });

      await forwardSupportEmail(
        {
          id: "tkt_sep",
          ownerId: "user@example.com",
          category: "complaint",
          subject: "Separate sender check",
          message: "Testing separate senders",
          forwardedTo: "anantkushwaha321@gmail.com",
          createdAt: new Date().toISOString(),
        },
        async (_url, init) => {
          const payload = JSON.parse(String(init?.body || "{}")) as { from?: string };
          supportFrom = payload.from || "";
          return new Response(JSON.stringify({ id: "sup_1" }), { status: 200 });
        }
      );

      expect(otpFrom).toContain("otp-sender@example.com");
      expect(supportFrom).toContain("support-sender@example.com");
    } finally {
      if (prevResend === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResend;
      if (prevOtpFrom === undefined) delete process.env.OTP_FROM_EMAIL;
      else process.env.OTP_FROM_EMAIL = prevOtpFrom;
      if (prevSupportFrom === undefined) delete process.env.SUPPORT_FROM_EMAIL;
      else process.env.SUPPORT_FROM_EMAIL = prevSupportFrom;
    }
  });
});

describe("Payment gateway & webhook signature security", () => {
  it("requires auth to create payment links and verifies Razorpay + Stripe webhooks", async () => {
    const crypto = await import("node:crypto");
    const { POST: createLinkPost } = await import("@/app/api/payments/create-link/route");
    const { POST: webhookPost } = await import("@/app/api/payments/webhook/route");

    const unauth = await createLinkPost(
      new NextRequest("http://localhost:3002/api/payments/create-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerId: "c1", customerName: "Asha", month: "2026-12", amount: 500 }),
      })
    );
    expect(unauth.status).toBe(401);

    const token = createSessionToken("+919876543210", "user");
    const createdRes = await createLinkPost(
      new NextRequest("http://localhost:3002/api/payments/create-link", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${USER_COOKIE_NAME}=${token}`,
        },
        body: JSON.stringify({
          customerId: "c1",
          customerName: "Asha",
          month: "2026-12",
          amount: 500,
          currency: "INR",
          upiId: "anant@okaxis",
        }),
      })
    );
    expect(createdRes.status).toBe(201);
    const { payment } = (await createdRes.json()) as {
      payment: { id: string; status: string; shortUrl: string };
    };
    expect(payment.status).toBe("pending");
    expect(payment.shortUrl).toContain("upi://pay");

    // Verify Razorpay webhook rejects invalid signature and accepts valid HMAC-SHA256
    const prevWebhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
    process.env.PAYMENT_WEBHOOK_SECRET = "rzp_whsec_test_123";
    try {
      const payload = JSON.stringify({
        event: "payment_link.paid",
        payload: { payment_link: { entity: { id: "plink_1", notes: { ginti_id: payment.id } } } },
      });

      const badHook = await webhookPost(
        new NextRequest("http://localhost:3002/api/payments/webhook", {
          method: "POST",
          headers: { "content-type": "application/json", "x-razorpay-signature": "deadbeef" },
          body: payload,
        })
      );
      expect(badHook.status).toBe(401);

      const validSig = crypto.createHmac("sha256", "rzp_whsec_test_123").update(payload).digest("hex");
      const goodHook = await webhookPost(
        new NextRequest("http://localhost:3002/api/payments/webhook", {
          method: "POST",
          headers: { "content-type": "application/json", "x-razorpay-signature": validSig },
          body: payload,
        })
      );
      expect(goodHook.status).toBe(200);
      const hookJson = (await goodHook.json()) as { ok: boolean; updated: boolean };
      expect(hookJson.ok).toBe(true);
      expect(hookJson.updated).toBe(true);
    } finally {
      if (prevWebhookSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
      else process.env.PAYMENT_WEBHOOK_SECRET = prevWebhookSecret;
    }
  });
});

describe("Live site update release API", () => {
  it("blocks non-admin release publishing and lets verified admin publish live updates", async () => {
    const { GET: versionGet, POST: versionPost } = await import("@/app/api/version/route");

    const userToken = createSessionToken("+919876543210", "user");
    const nonAdminRes = await versionPost(
      new NextRequest("http://localhost:3002/api/version", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${USER_COOKIE_NAME}=${userToken}`,
        },
        body: JSON.stringify({ version: "1.0.9", title: "Unauthorized" }),
      })
    );
    expect(nonAdminRes.status).toBe(401);

    const adminToken = createSessionToken("anantkushwaha321@gmail.com", "admin");
    const okRes = await versionPost(
      new NextRequest("http://localhost:3002/api/version", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${ADMIN_COOKIE_NAME}=${adminToken}`,
        },
        body: JSON.stringify({
          version: "1.0.2",
          title: "GinTi Live Update",
          notes: "Added instant UPI clear",
          forceRefresh: false,
        }),
      })
    );
    expect(okRes.status).toBe(200);

    const getRes = await versionGet();
    const json = (await getRes.json()) as { version: string; title: string };
    expect(json.version).toBe("1.0.2");
    expect(json.title).toBe("GinTi Live Update");
  });
});
