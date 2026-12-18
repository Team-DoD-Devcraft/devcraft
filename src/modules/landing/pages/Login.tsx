import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  EyeIcon,
  EyeOffIcon,
  GithubIcon,
  GraduationCapIcon,
  LockIcon,
  MailIcon,
} from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import {
  findRegisteredAccount,
  parseUserFromInput,
  saveStoredUser,
  type UserRole,
} from "../../../utils/auth";

export function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const hasExplicitRedirect = Boolean(rawRedirect && rawRedirect.startsWith("/"));
  const targetPath = hasExplicitRedirect ? rawRedirect! : "/dashboard";
  const redirectQuery = hasExplicitRedirect ? `?redirect=${encodeURIComponent(rawRedirect!)}` : "";

  const [role, setRole] = useState<UserRole>("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function getDestination(resolvedRole: UserRole) {
    if (hasExplicitRedirect) return rawRedirect!;
    return resolvedRole === "mentor" ? "/mentorship" : "/dashboard";
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const existing = findRegisteredAccount(email);
    const user = existing
      ? { ...existing, role }
      : parseUserFromInput(email, undefined, role);
    saveStoredUser(user);
    navigate(getDestination(user.role));
  }

  function handleGithubLogin() {
    saveStoredUser(parseUserFromInput("github-user@devcraft.io", undefined, role));
    navigate(getDestination(role));
  }

  function handleGoogleLogin() {
    saveStoredUser(parseUserFromInput("google-user@gmail.com", undefined, role));
    navigate(getDestination(role));
  }

  return (
    <AuthLayout
      mode="login"
      title="Log in"
      subtitle="Pick up where you left off."
    >
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-line bg-subtle p-1">
        <button
          type="button"
          onClick={() => setRole("student")}
          aria-pressed={role === "student"}
          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            role === "student"
              ? "bg-white text-ink shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          <GraduationCapIcon className="h-3.5 w-3.5" />
          Student
        </button>
        <button
          type="button"
          onClick={() => setRole("mentor")}
          aria-pressed={role === "mentor"}
          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            role === "mentor"
              ? "bg-white text-ink shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          <BriefcaseIcon className="h-3.5 w-3.5" />
          Mentor
        </button>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleGoogleLogin}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-subtle"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.03v3.14C3.04 21.14 7.21 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.03 14.01A7.2 7.2 0 0 1 4.65 12c0-.7.13-1.38.38-2.01V6.85H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.15l4-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.85l4 3.14c.98-2.95 3.73-5.14 6.97-5.14Z"
            />
          </svg>
          Continue with Google
        </button>

        <button
          type="button"
          onClick={handleGithubLogin}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-subtle"
        >
          <GithubIcon className="h-4 w-4" />
          Continue with GitHub
        </button>
      </div>

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="text-xs font-medium text-muted">or with email</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-ink">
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
            <label htmlFor="login-password" className="block text-xs font-semibold text-ink">
              Password
            </label>
            <Link
              to={targetPath}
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
              {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
        >
          Log in as {role === "mentor" ? "Mentor" : "Student"}
          <ArrowRightIcon className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-muted">
        New to DevCraft?{" "}
        <Link to={`/signup${redirectQuery}`} className="font-semibold text-brand hover:underline">
          Create account
        </Link>
      </p>
    </AuthLayout>
  );
}
