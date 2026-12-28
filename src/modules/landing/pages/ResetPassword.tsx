import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
} from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { confirmPasswordReset } from "../../../utils/centralSession";

function extractResetToken(search: string, hash: string): string {
  const fromQuery = new URLSearchParams(search).get("token")?.trim();
  if (fromQuery) return fromQuery;
  const cleanHash = hash.startsWith("#") ? hash.slice(1) : hash;
  return new URLSearchParams(cleanHash).get("token")?.trim() ?? "";
}

export function ResetPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const [token] = useState(() =>
    extractResetToken(location.search, location.hash),
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submittingRef = useRef(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      (window.location.search || window.location.hash)
    ) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    }
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    const trimmedEmail = email.trim();
    if (!token) {
      setError("Reset token is missing or invalid. Request a new reset link.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 12 || password.length > 256) {
      setError("Password must be between 12 and 256 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await confirmPasswordReset({
        email: trimmedEmail,
        token,
        password,
      });
      navigate("/login", {
        replace: true,
        state: {
          resetMessage: "Password updated. You can now log in with your new password.",
          email: trimmedEmail,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      mode="login"
      title="Reset password"
      subtitle="Choose a new password for your DevCraft account."
    >
      {!token && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
        >
          Reset token is missing.{" "}
          <Link className="underline" to="/forgot-password">
            Request a new reset link
          </Link>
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

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="reset-email"
            className="block text-xs font-semibold text-ink"
          >
            Email address
          </label>
          <div className="relative mt-1.5">
            <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="reset-email"
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="reset-password"
            className="block text-xs font-semibold text-ink"
          >
            New password
          </label>
          <div className="relative mt-1.5">
            <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="reset-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={12}
              maxLength={256}
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError("");
              }}
              placeholder="Create a password (min 12 chars)"
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-10 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              {showPassword ? (
                <EyeOffIcon className="h-4 w-4" />
              ) : (
                <EyeIcon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="block text-xs font-semibold text-ink"
          >
            Confirm new password
          </label>
          <div className="relative mt-1.5">
            <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="reset-confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              required
              minLength={12}
              maxLength={256}
              autoComplete="new-password"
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
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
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

        <button
          type="submit"
          disabled={busy || !token}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Resetting password…" : "Reset password"}
          <ArrowRightIcon className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-muted">
        <Link to="/login" className="font-semibold text-brand hover:underline">
          Back to Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
