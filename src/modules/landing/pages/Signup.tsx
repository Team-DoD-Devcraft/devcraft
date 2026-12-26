import React, { useEffect, useRef, useState } from "react";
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
import {
  isValidContactNumber,
  MentorApplicationFields,
} from "../components/MentorApplicationFields";
import { registerStudent, safeRedirect } from "../../../utils/centralSession";

function RequiredMark() {
  return (
    <span className="ml-1 text-red-500" aria-hidden="true">
      *
    </span>
  );
}

export function Signup() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const destination = safeRedirect(searchParams.get("redirect"));
  const redirectQuery = "?redirect=" + encodeURIComponent(destination);
  const initialType = searchParams.get("type") === "mentor" ? "mentor" : "student";
  const [accountType, setAccountType] = useState<"student" | "mentor">(initialType);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [terms, setTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mentorBusy, setMentorBusy] = useState(false);
  const submittingRef = useRef(false);
  const isSubmitting = busy || mentorBusy;

  useEffect(() => {
    const paramType = searchParams.get("type");
    if (paramType === "mentor" || paramType === "student") {
      setAccountType(paramType);
    }
  }, [searchParams]);

  async function handleStudentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedUsername = username.trim();
    const trimmedPhone = contactNumber.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedFirst || !trimmedLast) {
      setError("First name and last name are required.");
      return;
    }
    if (
      trimmedUsername &&
      (!/^[A-Za-z0-9](?:[A-Za-z0-9_-]{1,30}[A-Za-z0-9])$/.test(trimmedUsername) ||
        /[-_]{2,}/.test(trimmedUsername))
    ) {
      setError(
        "Username must be 3 to 32 characters and use only letters, numbers, hyphens, or underscores.",
      );
      return;
    }
    if (!isValidContactNumber(trimmedPhone)) {
      setError("Enter a valid contact number (at least 7 digits).");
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
    if (!terms) {
      setError("Accept the terms and privacy notice to continue.");
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await registerStudent({
        email: trimmedEmail,
        password,
        confirmPassword,
        terms: true,
        fullName: `${trimmedFirst} ${trimmedLast}`,
        contactNumber: trimmedPhone,
        ...(trimmedUsername ? { username: trimmedUsername } : {}),
      });
      navigate(`/verify-email${searchParams.get("redirect") ? redirectQuery : ""}`, {
        replace: true,
        state: {
          email: result.email,
          delivery: result.delivery,
          redirect: destination,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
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
            disabled={isSubmitting}
            aria-label="Student account"
            aria-pressed={accountType === "student"}
            onClick={() => {
              if (isSubmitting) return;
              setAccountType("student");
              setError("");
            }}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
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
            disabled={isSubmitting}
            aria-label="Mentor account"
            aria-pressed={accountType === "mentor"}
            onClick={() => {
              if (isSubmitting) return;
              setAccountType("mentor");
              setError("");
            }}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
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
        <MentorApplicationFields
          initialFirstName={firstName}
          initialLastName={lastName}
          initialContactNumber={contactNumber}
          initialEmail={email}
          onBusyChange={setMentorBusy}
        />
      ) : (
      <>
        <form onSubmit={handleStudentSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="signup-first-name"
                className="block text-xs font-semibold text-ink"
              >
                First name
                <RequiredMark />
              </label>
              <div className="relative mt-1.5">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="signup-first-name"
                  type="text"
                  required
                  aria-required="true"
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
                <RequiredMark />
              </label>
              <div className="relative mt-1.5">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="signup-last-name"
                  type="text"
                  required
                  aria-required="true"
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
              htmlFor="signup-username"
              className="block text-xs font-semibold text-ink"
            >
              Username
            </label>
            <div className="relative mt-1.5">
              <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-username"
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError("");
                }}
                placeholder="anushka-madhushan"
                aria-describedby="signup-username-helper"
                className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <p id="signup-username-helper" className="mt-1 text-xs text-muted">
              Leave blank to automatically generate a username from your name.
            </p>
          </div>

          <div>
            <label
              htmlFor="signup-contact"
              className="block text-xs font-semibold text-ink"
            >
              Contact number
              <RequiredMark />
            </label>
            <div className="relative mt-1.5">
              <PhoneIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-contact"
                type="tel"
                required
                aria-required="true"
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
              <RequiredMark />
            </label>
            <div className="relative mt-1.5">
              <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-email"
                type="email"
                required
                aria-required="true"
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
              <RequiredMark />
            </label>
            <div className="relative mt-1.5">
              <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                required
                aria-required="true"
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
              <RequiredMark />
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

          <label className="flex items-start gap-2 text-xs text-ink">
            <input
              id="signup-terms"
              name="terms"
              type="checkbox"
              required
              aria-required="true"
              checked={terms}
              onChange={(e) => {
                setTerms(e.target.checked);
                if (error) setError("");
              }}
              className="mt-0.5"
            />
            <span>
              I accept the DevCraft terms of service and privacy notice.
              <RequiredMark />
            </span>
          </label>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Creating account…" : "Create student account"}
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
