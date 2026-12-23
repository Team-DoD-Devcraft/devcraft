import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  EyeIcon,
  EyeOffIcon,
  GraduationCapIcon,
  LockIcon,
  MailIcon,
  PhoneIcon,
  UserIcon,
} from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { MentorApplicationForm } from "../components/MentorApplicationForm";
import { OAuthButtons } from "../components/OAuthButtons";
import { establish, safeRedirect } from "../../../utils/centralSession";

export function Signup() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const destination = safeRedirect(searchParams.get("redirect"));
  const redirectQuery = "?redirect=" + encodeURIComponent(destination);
  const [accountType, setAccountType] = useState<"student" | "mentor">(
    searchParams.get("type") === "mentor" ? "mentor" : "student"
  );
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");

  async function handleStudentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    try {
      await establish("register", {
        email,
        password,
        fullName: (firstName.trim() + " " + lastName.trim()).trim(),
        contactNumber,
      });
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    }
  }
  return (
    <AuthLayout
      mode="signup"
      title="Create account"
      subtitle="Join developers learning the MERN stack by building real projects."
    >
      {/* Account type selector */}
      <div className="mb-5">
        <span className="block text-xs font-semibold text-ink">
          Account type
        </span>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <button
            type="button"
            aria-label="Student account"
            aria-pressed={accountType === "student"}
            onClick={() => {
              setAccountType("student");
              setError("");
            }}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
              accountType === "student"
                ? "border-brand bg-brand/5 ring-2 ring-brand/20"
                : "border-line bg-white hover:bg-subtle"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <GraduationCapIcon
                className={`h-4 w-4 ${accountType === "student" ? "text-brand" : "text-muted"}`}
              />
              <span
                className={`h-2 w-2 rounded-full ${accountType === "student" ? "bg-brand" : "bg-line"}`}
              />
            </div>
            <span className="mt-2 text-sm font-semibold text-ink">Student</span>
            <span className="mt-0.5 text-[11px] leading-snug text-muted">
              Learn, debug, and book mentors
            </span>
          </button>

          <button
            type="button"
            aria-label="Mentor account"
            aria-pressed={accountType === "mentor"}
            onClick={() => {
              setAccountType("mentor");
              setError("");
            }}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
              accountType === "mentor"
                ? "border-brand bg-brand/5 ring-2 ring-brand/20"
                : "border-line bg-white hover:bg-subtle"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <BriefcaseIcon
                className={`h-4 w-4 ${accountType === "mentor" ? "text-brand" : "text-muted"}`}
              />
              <span
                className={`h-2 w-2 rounded-full ${accountType === "mentor" ? "bg-brand" : "bg-line"}`}
              />
            </div>
            <span className="mt-2 text-sm font-semibold text-ink">Mentor</span>
            <span className="mt-0.5 text-[11px] leading-snug text-muted">
              Submit CV for admin approval
            </span>
          </button>
        </div>
      </div>

      {accountType === "mentor" ? (
        <MentorApplicationForm />
      ) : (
      <>
        <OAuthButtons mode="signup" redirectTo={destination} onError={setError} />

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-line" />
          <span className="text-xs font-medium text-muted">or with email</span>
          <div className="h-px flex-1 bg-line" />
        </div>

        <form onSubmit={handleStudentSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="signup-first-name"
                className="block text-xs font-semibold text-ink"
              >
                First name
              </label>
              <div className="relative mt-1.5">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="signup-first-name"
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="signup-last-name"
                className="block text-xs font-semibold text-ink"
              >
                Last name
              </label>
              <div className="relative mt-1.5">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="signup-last-name"
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                  className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-contact"
              className="block text-xs font-semibold text-ink"
            >
              Contact number
            </label>
            <div className="relative mt-1.5">
              <PhoneIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-contact"
                type="tel"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="+94 77 123 4567"
                className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-ink"
            >
              Email address
            </label>
            <div className="relative mt-1.5">
              <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-email"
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
            <label
              htmlFor="signup-password"
              className="block text-xs font-semibold text-ink"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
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
              htmlFor="signup-confirm-password"
              className="block text-xs font-semibold text-ink"
            >
              Re-enter password
            </label>
            <div className="relative mt-1.5">
              <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                required
                minLength={12}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Confirm your password"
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

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
          >
            Create student account
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </form>
      </>
      )}

      <p className="mt-6 text-center text-xs text-muted">
        Already have an account?{" "}
        <Link
          to={`/login${redirectQuery}`}
          className="font-semibold text-brand hover:underline"
        >
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
