import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRightIcon, CheckCircle2Icon, MailIcon } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import {
  resendStudentVerification,
  safeRedirect,
  verifyStudentEmail,
} from "../../../utils/centralSession";

interface VerifyEmailState {
  email?: string;
  delivery?: string;
  redirect?: string;
}

export function VerifyEmail() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const state = (location.state as VerifyEmailState | null) ?? null;
  const initialEmail = state?.email ?? searchParams.get("email")?.trim() ?? "";
  const rawRedirect = searchParams.get("redirect") ?? state?.redirect ?? null;
  const destination = rawRedirect ? safeRedirect(rawRedirect) : null;
  const loginPath = destination
    ? `/login?redirect=${encodeURIComponent(destination)}`
    : "/login";

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    state?.delivery === "failed"
      ? "Your account was created, but the verification email could not be delivered. Use Resend verification code below."
      : state?.delivery === "limited"
        ? "Your account was created, but verification email delivery was rate-limited. Wait 60 seconds and resend."
        : initialEmail
          ? `We sent a 6-digit verification code to ${initialEmail}. Codes expire in 10 minutes.`
          : "",
  );
  const [cooldown, setCooldown] = useState(0);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function handleCodeChange(value: string) {
    const digits = value.replace(/\D+/g, "").slice(0, 6);
    setCode(digits);
    if (error) setError("");
  }

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await verifyStudentEmail(trimmedEmail, code);
      navigate(loginPath, {
        replace: true,
        state: {
          verifiedMessage: "Email verified. You can now log in.",
          email: trimmedEmail,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function handleResend() {
    if (submittingRef.current || cooldown > 0) return;
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address first.");
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await resendStudentVerification(trimmedEmail);
      setCooldown(60);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend code.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      mode="signup"
      title="Verify your email"
      subtitle="Enter the six-digit code sent to your email address to activate your student account."
    >
      {notice && (
        <p
          role="status"
          className="mb-4 flex items-start gap-2 rounded-lg border border-brand/20 bg-brand/5 px-3 py-2 text-xs font-medium text-ink"
        >
          <CheckCircle2Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <span>{notice}</span>
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600"
        >
          {error}
        </p>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <label
            htmlFor="verify-email-address"
            className="block text-xs font-semibold text-ink"
          >
            Email address
          </label>
          <div className="relative mt-1.5">
            <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="verify-email-address"
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="verify-email-code"
            className="block text-xs font-semibold text-ink"
          >
            Verification code
          </label>
          <input
            id="verify-email-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => handleCodeChange(e.target.value)}
            placeholder="123456"
            className="mt-1.5 w-full rounded-xl border border-line bg-white px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Verifying…" : "Verify email"}
          <ArrowRightIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={
            busy ||
            cooldown > 0 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
          }
          onClick={() => void handleResend()}
          className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-semibold text-brand transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
        >
          {cooldown > 0
            ? `Resend verification code in ${cooldown}s`
            : "Resend verification code"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-muted">
        Already verified?{" "}
        <Link to={loginPath} className="font-semibold text-brand hover:underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
