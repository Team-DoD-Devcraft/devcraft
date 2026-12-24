import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "../components/AuthLayout";
import {
  registerApprovedMentor,
  validateMentorInvite,
  type MentorApplication,
} from "../../../services/mentorOnboardingApi";

export function MentorRegister() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [checking, setChecking] = useState(true);
  const [application, setApplication] = useState<MentorApplication | null>(null);
  const [invalidReason, setInvalidReason] = useState<string | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setChecking(true);
    validateMentorInvite(token)
      .then((res) => {
        if (!active) return;
        if (res.valid && res.application) {
          setApplication(res.application);
          setInvalidReason(null);
        } else {
          setInvalidReason(res.reason || "Invalid or expired registration link.");
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 12) {
      setError("Password must be at least 12 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await registerApprovedMentor(token, password);
      toast.success("Mentor account created! Now let's set up your public profile.");
      navigate("/mentor/profile/setup", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      mode="signup"
      title="Complete mentor registration"
      subtitle="Your application has been approved. Set a password to activate your mentor account."
    >
      {checking ? (
        <div className="rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted">
          Verifying your approval invite link...
        </div>
      ) : invalidReason || !application ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <AlertCircleIcon className="mx-auto h-10 w-10 text-rose-500" />
          <h3 className="mt-3 text-base font-bold text-ink">Link unavailable</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-rose-800">{invalidReason}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              to="/signup?type=mentor"
              className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              Apply as a Mentor
            </Link>
            <Link
              to="/login"
              className="rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
            >
              Go to Login
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
            <CheckCircle2Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Invite verified for <strong>{application.fullName}</strong> ({application.expertise}).
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">Approved full name</label>
            <div className="relative mt-1.5">
              <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={application.fullName}
                readOnly
                className="w-full rounded-xl border border-line bg-subtle py-3 pl-10 pr-4 text-sm text-ink/80"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">Approved email address</label>
            <div className="relative mt-1.5">
              <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="email"
                value={application.email}
                readOnly
                className="w-full rounded-xl border border-line bg-subtle py-3 pl-10 pr-4 text-sm text-ink/80"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mentor-reg-password" className="block text-xs font-semibold text-ink">
              Create password
            </label>
            <div className="relative mt-1.5">
              <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="mentor-reg-password"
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
                {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="mentor-reg-confirm" className="block text-xs font-semibold text-ink">
              Confirm password
            </label>
            <div className="relative mt-1.5">
              <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="mentor-reg-confirm"
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Re-enter your password"
                className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {submitting ? "Activating account..." : "Activate account & create profile"}
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
