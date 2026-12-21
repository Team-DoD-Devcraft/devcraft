import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  LockIcon,
  MailIcon,
} from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";

type ResetStep = "request" | "verify" | "done";

export function ForgotPassword() {
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const redirectQuery =
    rawRedirect && rawRedirect.startsWith("/")
      ? `?redirect=${encodeURIComponent(rawRedirect)}`
      : "";

  const [step, setStep] = useState<ResetStep>("request");
  const [email, setEmail] = useState("");
  const [sentCode, setSentCode] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");

  function handleRequestSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const generated = `DC-${Math.floor(100000 + Math.random() * 900000)}`;
    setSentCode(generated);
    setStep("verify");
  }

  function handleResetSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (codeInput.trim().toUpperCase() !== sentCode) {
      setError("Invalid reset code. Please check the code sent to your email.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match. Please re-enter your new password.");
      return;
    }

    setStep("done");
  }

  return (
    <AuthLayout
      mode="login"
      title="Forgot password"
      subtitle={
        step === "request"
          ? "Enter your account email and we'll send you a reset code."
          : step === "verify"
            ? "Enter the reset code and choose a new password."
            : "Your password has been updated."
      }
    >
      {step === "request" && (
        <form onSubmit={handleRequestSubmit} className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-semibold text-ink">
              Email address
            </label>
            <div className="relative mt-1.5">
              <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <button
            type="submit"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
          >
            Send reset code
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </form>
      )}

      {step === "verify" && (
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
            <p className="font-semibold text-emerald-800">
              Reset code sent to {email}
            </p>
            <p className="mt-1 text-emerald-700">
              Demo reset code: <code className="font-mono font-bold">{sentCode}</code>
            </p>
          </div>

          <div>
            <label htmlFor="reset-code" className="block text-xs font-semibold text-ink">
              Reset code
            </label>
            <div className="relative mt-1.5">
              <KeyRoundIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="reset-code"
                type="text"
                required
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value);
                  if (error) setError("");
                }}
                placeholder="e.g. DC-123456"
                className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 font-mono text-sm uppercase text-ink placeholder:font-sans placeholder:normal-case placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="new-password" className="block text-xs font-semibold text-ink">
              New password
            </label>
            <div className="relative mt-1.5">
              <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Create a new password (min 6 chars)"
                className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-10 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
              >
                {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirm-new-password" className="block text-xs font-semibold text-ink">
              Re-enter new password
            </label>
            <div className="relative mt-1.5">
              <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="confirm-new-password"
                type={showConfirmPassword ? "text" : "password"}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Confirm your new password"
                className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-10 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
              >
                {showConfirmPassword ? (
                  <EyeOffIcon className="h-4 w-4" />
                ) : (
                  <EyeIcon className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
          >
            Reset password
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </form>
      )}

      {step === "done" && (
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2Icon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-ink">Password Reset Complete</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Your password for <span className="font-semibold text-ink">{email}</span> has been
                updated. You can now log in with your new password.
              </p>
            </div>
          </div>

          <Link
            to={`/login${redirectQuery}`}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            Back to Log in
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <p className="mt-6 text-center text-xs text-muted">
        <Link
          to={`/login${redirectQuery}`}
          className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          Back to Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
