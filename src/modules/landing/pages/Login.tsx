import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
} from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { OAuthButtons } from "../components/OAuthButtons";
import { establish, roleHome, safeRedirect } from "../../../utils/centralSession";

import { getStoredUser } from "../../../utils/auth";

export function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const destination = safeRedirect(searchParams.get("redirect"));
  const redirectQuery = "?redirect=" + encodeURIComponent(destination);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await establish("login", { email, password });
      const role = getStoredUser().role;
      navigate(destination === "/dashboard" ? roleHome(role) : destination, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    }
  }
  return (
    <AuthLayout
      mode="login"
      title="Log in"
      subtitle="Pick up where you left off."
    >
      <OAuthButtons mode="login" redirectTo={destination} onError={setError} />

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="text-xs font-medium text-muted">or with email</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600"
        >
          {error}{" "}
          <Link className="underline" to="/mentor/verify">Mentor email verification</Link>
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-semibold text-ink"
          >
            Email address
          </label>
          <div className="relative mt-1.5">
            <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-ink"
            >
              Password
            </label>
            <Link
              to={`/forgot-password${redirectQuery}`}
              className="text-xs font-medium text-brand hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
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

        <button
          type="submit"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
        >
          Log in
          <ArrowRightIcon className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-muted">
        New to DevCraft?{" "}
        <Link
          to={`/signup${redirectQuery}`}
          className="font-semibold text-brand hover:underline"
        >
          Create account
        </Link>
        {" · "}
        <Link to="/mentor/signup" className="font-semibold text-brand hover:underline">
          Apply as a mentor through Central Auth
        </Link>
      </p>
    </AuthLayout>
  );
}
