import React, { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
} from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import {
  authErrorStatus,
  establish,
  resolvePostAuthRedirect,
  safeRedirect,
} from "../../../utils/centralSession";

import {
  getStoredUser,
  primaryUserRole,
  resolveUserRoles,
} from "../../../utils/auth";

interface LoginLocationState {
  verifiedMessage?: string;
  resetMessage?: string;
  email?: string;
}

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;
  const [searchParams] = useSearchParams();
  const destination = safeRedirect(searchParams.get("redirect"));
  const redirectQuery = "?redirect=" + encodeURIComponent(destination);
  const [email, setEmail] = useState(state?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<string | undefined>(undefined);
  const statusMessage = state?.verifiedMessage || state?.resetMessage || "";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setErrorStatus(undefined);
    try {
      await establish("login", { email, password });
      const roles = resolveUserRoles(getStoredUser());
      const role = primaryUserRole(roles);
      navigate(resolvePostAuthRedirect(destination, role, roles), { replace: true });
    } catch (err) {
      setErrorStatus(authErrorStatus(err));
      setError(err instanceof Error ? err.message : "Request failed.");
    }
  }
  return (
    <AuthLayout
      mode="login"
      title="Log in"
      subtitle="Pick up where you left off."
    >
      {statusMessage && !error && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700"
        >
          {statusMessage}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600"
        >
          {error}{" "}
          {errorStatus === "unverified" && (
            <Link className="underline" to="/verify-email" state={{ email }}>
              Verify your email
            </Link>
          )}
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
