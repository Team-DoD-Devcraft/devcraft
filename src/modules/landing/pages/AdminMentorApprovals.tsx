import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  CopyIcon,
  FileTextIcon,
  MailIcon,
  PhoneIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from "lucide-react";
import { Logo } from "../components/Logo";
import {
  approveMentorApplication,
  getMentorApplications,
  rejectMentorApplication,
  type MentorApplication,
  type MentorApplicationStatus,
} from "../../../utils/auth";

export function AdminMentorApprovals() {
  const [applications, setApplications] = useState<MentorApplication[]>(() =>
    getMentorApplications()
  );
  const [filter, setFilter] = useState<"all" | MentorApplicationStatus>("all");
  const [emailNotice, setEmailNotice] = useState<{
    to: string;
    subject: string;
    body: string;
    code?: string;
    type: "approved" | "rejected";
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function handleApprove(id: string) {
    const updated = approveMentorApplication(id);
    setApplications(getMentorApplications());
    if (updated) {
      setEmailNotice({
        to: updated.email,
        subject: "DevCraft Mentor Qualification Approved — Your Verification Code",
        body: `Hi ${updated.firstName}, your CV (${updated.cvFileName}) has been reviewed and approved. Use verification code ${updated.verificationCode} on the Create Account page to activate your mentor account.`,
        code: updated.verificationCode,
        type: "approved",
      });
    }
  }

  function handleReject(id: string) {
    const updated = rejectMentorApplication(
      id,
      "Your CV did not meet the current mentor qualification criteria."
    );
    setApplications(getMentorApplications());
    if (updated) {
      setEmailNotice({
        to: updated.email,
        subject: "DevCraft Mentor Application Update",
        body: `Hi ${updated.firstName}, thank you for submitting your CV (${updated.cvFileName}). After reviewing your qualifications, we are unable to approve your mentor account at this time.`,
        type: "rejected",
      });
    }
  }

  function handleCopyCode(id: string, code: string) {
    navigator.clipboard?.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const visibleApps =
    filter === "all"
      ? applications
      : applications.filter((app) => app.status === filter);

  const pendingCount = applications.filter((a) => a.status === "pending").length;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <Link to="/" className="inline-flex items-center">
              <Logo />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-semibold text-brand">
              <ShieldCheckIcon className="h-3.5 w-3.5" />
              Admin Panel · Mentor CV Review
            </span>
          </div>

          <Link
            to="/signup"
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            Back to Create Account
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              Mentor Qualification Review
            </h1>
            <p className="mt-1 text-sm text-muted">
              Review uploaded CVs, check qualifications, and send approval verification codes or
              rejection emails.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-1">
            {(["all", "pending", "approved", "rejected"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  filter === tab
                    ? "bg-brand text-white"
                    : "text-muted hover:text-ink"
                }`}
              >
                {tab}
                {tab === "pending" && pendingCount > 0 ? ` (${pendingCount})` : ""}
              </button>
            ))}
          </div>
        </div>

        {emailNotice && (
          <div
            className={`mt-6 rounded-2xl border p-4 ${
              emailNotice.type === "approved"
                ? "border-emerald-200 bg-emerald-50"
                : "border-amber-200 bg-amber-50"
            }`}
          >
            <div className="flex items-start gap-3">
              <MailIcon
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  emailNotice.type === "approved" ? "text-emerald-600" : "text-amber-600"
                }`}
              />
              <div className="flex-1 text-xs">
                <p className="font-bold text-ink">
                  Email sent to {emailNotice.to} — {emailNotice.subject}
                </p>
                <p className="mt-1 text-muted">{emailNotice.body}</p>
                {emailNotice.code && (
                  <p className="mt-2 font-mono text-xs font-bold text-emerald-700">
                    Verification Code: {emailNotice.code}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 space-y-4">
          {visibleApps.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white p-12 text-center">
              <FileTextIcon className="mx-auto h-8 w-8 text-muted/60" />
              <h2 className="mt-3 text-base font-semibold text-ink">
                No mentor CV applications yet
              </h2>
              <p className="mt-1 text-sm text-muted">
                Submit a mentor CV on the{" "}
                <Link to="/signup" className="font-semibold text-brand hover:underline">
                  Create Account
                </Link>{" "}
                page to review it here.
              </p>
            </div>
          ) : (
            visibleApps.map((app) => (
              <div
                key={app.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-bold text-ink">
                      {app.firstName} {app.lastName}
                    </h3>
                    <span className="text-xs font-medium text-muted">· {app.title}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        app.status === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : app.status === "rejected"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {app.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <MailIcon className="h-3.5 w-3.5" />
                      {app.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <PhoneIcon className="h-3.5 w-3.5" />
                      {app.contactNumber}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <FileTextIcon className="h-3.5 w-3.5 text-brand" />
                      {app.cvFileName} ({Math.max(1, Math.round(app.cvFileSize / 1024))} KB)
                    </span>
                  </div>

                  {app.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {app.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  {app.status === "approved" && app.verificationCode && (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs">
                      <span className="font-medium text-emerald-800">Verification Code:</span>
                      <code className="font-mono font-bold text-emerald-700">
                        {app.verificationCode}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(app.id, app.verificationCode!)}
                        className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-ink shadow-sm hover:bg-subtle"
                      >
                        <CopyIcon className="h-3 w-3" />
                        {copiedId === app.id ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {app.status !== "approved" && (
                    <button
                      type="button"
                      onClick={() => handleApprove(app.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2Icon className="h-3.5 w-3.5" />
                      Approve & Email Code
                    </button>
                  )}
                  {app.status !== "rejected" && (
                    <button
                      type="button"
                      onClick={() => handleReject(app.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <XCircleIcon className="h-3.5 w-3.5" />
                      Not Qualified
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
