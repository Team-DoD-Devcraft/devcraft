import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  CheckCircle2Icon,
  Code2Icon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  GithubIcon,
  GraduationCapIcon,
  LockIcon,
  MailIcon,
  PhoneIcon,
  UploadCloudIcon,
  UserIcon,
} from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import {
  findMentorApplicationByToken,
  parseUserFromInput,
  registerAccount,
  submitMentorApplication,
  type UserRole,
} from "../../../utils/auth";

export function Signup() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const inviteToken = searchParams.get("invite") || "";
  const approvedApplication = inviteToken
    ? findMentorApplicationByToken(inviteToken)
    : null;

  const hasExplicitRedirect = Boolean(rawRedirect && rawRedirect.startsWith("/"));
  const redirectQuery = hasExplicitRedirect ? `?redirect=${encodeURIComponent(rawRedirect!)}` : "";

  const [role, setRole] = useState<UserRole>("student");
  const [mentorSubmitted, setMentorSubmitted] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [mentorTitle, setMentorTitle] = useState("");
  const [mentorSkills, setMentorSkills] = useState("");
  const [cvFile, setCvFile] = useState<{ name: string; size: number } | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");

  function getDestination(selectedRole: UserRole) {
    if (hasExplicitRedirect) return rawRedirect!;
    return selectedRole === "mentor" ? "/mentorship" : "/dashboard";
  }

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    setError("");
    setMentorSubmitted(false);
  }

  function handleCvChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setCvFile({ name: file.name, size: file.size });
    if (error) setError("");
  }

  function handleStudentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match. Please re-enter your password.");
      return;
    }

    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    const baseUser = parseUserFromInput(email, fullName, "student");

    registerAccount({
      ...baseUser,
      lastName: lastName.trim(),
      contactNumber: contactNumber.trim(),
    });
    navigate(getDestination("student"));
  }

  function handleMentorCvSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!cvFile) {
      setError("Please upload your CV (PDF, DOC, or DOCX) before submitting.");
      return;
    }

    const parsedSkills = mentorSkills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    submitMentorApplication({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      contactNumber: contactNumber.trim(),
      title: mentorTitle.trim() || "Mentor",
      skills: parsedSkills,
      cvFileName: cvFile.name,
      cvFileSize: cvFile.size,
    });

    setMentorSubmitted(true);
  }

  function handleInvitedMentorSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!approvedApplication) {
      setError("This mentor invite link is invalid or has not been approved.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match. Please re-enter your password.");
      return;
    }

    const fullName = `${approvedApplication.firstName} ${approvedApplication.lastName}`.trim();
    const baseUser = parseUserFromInput(approvedApplication.email, fullName, "mentor");

    registerAccount({
      ...baseUser,
      lastName: approvedApplication.lastName,
      contactNumber: approvedApplication.contactNumber,
      title: approvedApplication.title,
      skills: approvedApplication.skills,
    });
    navigate(getDestination("mentor"));
  }

  function handleGithubSignup() {
    registerAccount(parseUserFromInput("github-user@devcraft.io", undefined, "student"));
    navigate(getDestination("student"));
  }

  function handleGoogleSignup() {
    registerAccount(parseUserFromInput("google-user@gmail.com", undefined, "student"));
    navigate(getDestination("student"));
  }

  // Dedicated Mentor Account Creation view when opened via the emailed Admin Panel link
  if (inviteToken) {
    return (
      <AuthLayout
        mode="signup"
        title="Create mentor account"
        subtitle="Your CV was approved by the Admin Panel. Set your password to finish creating your mentor account."
      >
        {!approvedApplication ? (
          <div className="space-y-4 rounded-2xl border border-red-200 bg-red-50 p-5 text-xs text-red-700">
            <p className="font-semibold">Invalid or expired mentor invite link.</p>
            <p>
              Please submit your CV on the Create Account page and wait for the Admin Panel to
              email your account creation link.
            </p>
            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              Go to Create Account
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleInvitedMentorSubmit} className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs">
              <p className="font-semibold text-emerald-800">
                Approved Mentor: {approvedApplication.firstName} {approvedApplication.lastName}
              </p>
              <p className="mt-1 text-emerald-700">
                {approvedApplication.email} · {approvedApplication.title}
              </p>
            </div>

            <div>
              <label htmlFor="invite-password" className="block text-xs font-semibold text-ink">
                Password
              </label>
              <div className="relative mt-1.5">
                <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="invite-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="Create a password (min 6 chars)"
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
              <label htmlFor="invite-confirm-password" className="block text-xs font-semibold text-ink">
                Re-enter password
              </label>
              <div className="relative mt-1.5">
                <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="invite-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  minLength={6}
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
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showConfirmPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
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
              Create mentor account
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </form>
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      mode="signup"
      title="Create account"
      subtitle={
        role === "mentor"
          ? "Submit your CV for admin review. Once qualified, your Create Account link will be emailed to you."
          : "Join developers learning the MERN stack by building real projects."
      }
    >
      {/* Account type selector */}
      <div className="mb-5">
        <span className="block text-xs font-semibold text-ink">Account type</span>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleRoleChange("student")}
            aria-pressed={role === "student"}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
              role === "student"
                ? "border-brand bg-brand/5 ring-2 ring-brand/20"
                : "border-line bg-white hover:bg-subtle"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <GraduationCapIcon
                className={`h-4 w-4 ${role === "student" ? "text-brand" : "text-muted"}`}
              />
              <span
                className={`h-2 w-2 rounded-full ${
                  role === "student" ? "bg-brand" : "bg-line"
                }`}
              />
            </div>
            <span className="mt-2 text-sm font-semibold text-ink">Student</span>
            <span className="mt-0.5 text-[11px] leading-snug text-muted">
              Learn, debug, and book mentors
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleRoleChange("mentor")}
            aria-pressed={role === "mentor"}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
              role === "mentor"
                ? "border-brand bg-brand/5 ring-2 ring-brand/20"
                : "border-line bg-white hover:bg-subtle"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <BriefcaseIcon
                className={`h-4 w-4 ${role === "mentor" ? "text-brand" : "text-muted"}`}
              />
              <span
                className={`h-2 w-2 rounded-full ${
                  role === "mentor" ? "bg-brand" : "bg-line"
                }`}
              />
            </div>
            <span className="mt-2 text-sm font-semibold text-ink">Mentor</span>
            <span className="mt-0.5 text-[11px] leading-snug text-muted">
              Submit CV for admin approval
            </span>
          </button>
        </div>
      </div>

      {/* STUDENT SIGNUP FLOW */}
      {role === "student" && (
        <>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleSignup}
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
              Continue with Google as Student
            </button>

            <button
              type="button"
              onClick={handleGithubSignup}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-subtle"
            >
              <GithubIcon className="h-4 w-4" />
              Continue with GitHub as Student
            </button>
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="text-xs font-medium text-muted">or with email</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={handleStudentSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="signup-first-name" className="block text-xs font-semibold text-ink">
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
                <label htmlFor="signup-last-name" className="block text-xs font-semibold text-ink">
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
              <label htmlFor="signup-contact" className="block text-xs font-semibold text-ink">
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
              <label htmlFor="signup-email" className="block text-xs font-semibold text-ink">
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
              <label htmlFor="signup-password" className="block text-xs font-semibold text-ink">
                Password
              </label>
              <div className="relative mt-1.5">
                <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="Create a password (min 6 chars)"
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
              <label htmlFor="signup-confirm-password" className="block text-xs font-semibold text-ink">
                Re-enter password
              </label>
              <div className="relative mt-1.5">
                <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="signup-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  minLength={6}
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
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showConfirmPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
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

      {/* MENTOR SIGNUP FLOW: SUBMIT CV -> ADMIN PANEL EMAILS CREATE ACCOUNT LINK */}
      {role === "mentor" && (
        <>
          {!mentorSubmitted ? (
            <form onSubmit={handleMentorCvSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="mentor-first-name" className="block text-xs font-semibold text-ink">
                    First name
                  </label>
                  <div className="relative mt-1.5">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="mentor-first-name"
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
                  <label htmlFor="mentor-last-name" className="block text-xs font-semibold text-ink">
                    Last name
                  </label>
                  <div className="relative mt-1.5">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="mentor-last-name"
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
                <label htmlFor="mentor-contact" className="block text-xs font-semibold text-ink">
                  Contact number
                </label>
                <div className="relative mt-1.5">
                  <PhoneIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    id="mentor-contact"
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
                <label htmlFor="mentor-email" className="block text-xs font-semibold text-ink">
                  Email address
                </label>
                <div className="relative mt-1.5">
                  <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    id="mentor-email"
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
                <label htmlFor="mentor-title" className="block text-xs font-semibold text-ink">
                  Role / Title <span className="font-normal text-muted">(optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <BriefcaseIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    id="mentor-title"
                    type="text"
                    value={mentorTitle}
                    onChange={(e) => setMentorTitle(e.target.value)}
                    placeholder="e.g. Senior Full-Stack Engineer"
                    className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mentor-skills" className="block text-xs font-semibold text-ink">
                  Primary skills
                </label>
                <div className="relative mt-1.5">
                  <Code2Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    id="mentor-skills"
                    type="text"
                    required
                    value={mentorSkills}
                    onChange={(e) => setMentorSkills(e.target.value)}
                    placeholder="e.g. React, Node.js, MongoDB"
                    className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mentor-cv" className="block text-xs font-semibold text-ink">
                  Upload CV (PDF, DOC, DOCX)
                </label>
                <label
                  htmlFor="mentor-cv"
                  className="mt-1.5 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-line bg-subtle/60 px-4 py-3.5 text-sm transition-colors hover:border-brand hover:bg-brand/5"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand shadow-sm">
                      {cvFile ? <FileTextIcon className="h-4 w-4" /> : <UploadCloudIcon className="h-4 w-4" />}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-ink">
                        {cvFile ? cvFile.name : "Click to upload your CV"}
                      </p>
                      <p className="text-[11px] text-muted">
                        {cvFile
                          ? `${Math.max(1, Math.round(cvFile.size / 1024))} KB • Ready for admin review`
                          : "Admin will review your CV and email your Create Account link"}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink">
                    {cvFile ? "Change" : "Browse"}
                  </span>
                  <input
                    id="mentor-cv"
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={handleCvChange}
                    className="sr-only"
                  />
                </label>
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
                Submit CV to Admin Panel
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2Icon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-bold text-ink">CV Submitted for Admin Review</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    We sent <span className="font-semibold text-ink">{cvFile?.name}</span> to the
                    DevCraft Admin Panel. Once your qualifications are approved, your{" "}
                    <span className="font-semibold text-ink">Create Account link</span> will be
                    sent to <span className="font-semibold text-ink">{email}</span>.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMentorSubmitted(false)}
                  className="flex w-full items-center justify-center rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-semibold text-ink hover:bg-subtle"
                >
                  Submit another application
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <p className="mt-6 text-center text-xs text-muted">
        Already have an account?{" "}
        <Link to={`/login${redirectQuery}`} className="font-semibold text-brand hover:underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
