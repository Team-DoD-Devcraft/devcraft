import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  MailIcon,
  PhoneIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildInviteUrl,
  listMentorApplications,
  reviewMentorApplication,
  type MentorApplication,
  type MentorApplicationStatus,
} from "../../../services/mentorOnboardingApi";

export function AdminMentorApprovals() {
  const [applications, setApplications] = useState<MentorApplication[]>([]);
  const [filter, setFilter] = useState<MentorApplicationStatus | "all">("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [emailPreview, setEmailPreview] = useState<{
    application: MentorApplication;
    inviteUrl: string;
  } | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listMentorApplications();
      setApplications(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load applications from database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleApprove = async (app: MentorApplication) => {
    try {
      const res = await reviewMentorApplication(app.id, "approve");
      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? res.application : item))
      );
      const url = res.inviteUrl || (res.application.inviteToken ? buildInviteUrl(res.application.inviteToken) : "");
      if (url) {
        setEmailPreview({ application: res.application, inviteUrl: url });
      }
      toast.success(`Approved ${app.fullName} and generated registration invite email.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve application.");
    }
  };

  const handleReject = async (app: MentorApplication) => {
    try {
      const res = await reviewMentorApplication(app.id, "reject", rejectReason);
      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? res.application : item))
      );
      setRejectingId(null);
      setRejectReason("");
      toast.success(`Rejected ${app.fullName}'s mentor application.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reject application.");
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Registration invite link copied!");
    } catch {
      toast.error("Could not copy link automatically.");
    }
  };

  const visible =
    filter === "all" ? applications : applications.filter((a) => a.status === filter);

  const counts = {
    pending: applications.filter((a) => a.status === "pending").length,
    approved: applications.filter((a) => a.status === "approved").length,
    rejected: applications.filter((a) => a.status === "rejected").length,
  };

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/signup?type=mentor"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              Back to Mentor Signup
            </Link>
            <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              <ShieldCheckIcon className="h-7 w-7 text-brand" />
              Admin — Mentor Approvals
            </h1>
            <p className="mt-1 text-sm text-muted">
              Review mentor applications, inspect uploaded CVs, and approve applicants to email them a private registration link.
            </p>
          </div>
        </div>

        {/* Invite Email Preview Banner */}
        {emailPreview && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                  <MailIcon className="h-4 w-4" />
                  Approval Email Preview (Sent to {emailPreview.application.email})
                </p>
                <p className="text-sm text-emerald-950">
                  Hi <strong>{emailPreview.application.firstName}</strong>, your mentor application on DevCraft has been approved! Use your private link below to create your account and set up your mentor profile:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmailPreview(null)}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Dismiss
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-white p-2.5">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink">
                {emailPreview.inviteUrl}
              </code>
              <button
                type="button"
                onClick={() => copyLink(emailPreview.inviteUrl)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                <CopyIcon className="h-3.5 w-3.5" />
                Copy link
              </button>
              <Link
                to={`/mentor/register?token=${encodeURIComponent(emailPreview.application.inviteToken || "")}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                Open registration link
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "pending", label: `Pending (${counts.pending})` },
              { id: "approved", label: `Approved (${counts.approved})` },
              { id: "rejected", label: `Rejected (${counts.rejected})` },
              { id: "all", label: `All (${applications.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? "border-brand bg-brand text-white"
                  : "border-line bg-white text-ink hover:border-brand/40 hover:text-brand"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Applications List */}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            Could not load mentor applications from the database: {error}
          </div>
        )}
        {loading ? (
          <div className="rounded-2xl border border-line bg-white p-10 text-center text-sm text-muted">
            Loading mentor applications...
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-white p-12 text-center text-sm text-muted">
            No {filter === "all" ? "" : filter} mentor applications found.
          </div>
        ) : (
          <div className="space-y-4">
            {visible.map((app) => {
              const inviteUrl = app.inviteToken ? buildInviteUrl(app.inviteToken) : "";
              return (
                <article
                  key={app.id}
                  className="rounded-2xl border border-line bg-white p-6 shadow-card"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-lg font-bold text-ink">{app.fullName}</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                            app.status === "approved"
                              ? "bg-emerald-50 text-emerald-700"
                              : app.status === "rejected"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {app.status}
                        </span>
                        {app.inviteUsed && (
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            Registered
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-brand">{app.expertise}</p>

                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <MailIcon className="h-3.5 w-3.5" />
                          {app.email}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <PhoneIcon className="h-3.5 w-3.5" />
                          {app.contactNumber}
                        </span>
                        {app.portfolioUrl && (
                          <a
                            href={app.portfolioUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                          >
                            Portfolio / GitHub
                            <ExternalLinkIcon className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <p className="mt-3 text-sm leading-relaxed text-ink/80">{app.bio}</p>

                      {/* CV Box */}
                      <div className="mt-4 inline-flex items-center gap-3 rounded-xl border border-line bg-canvas px-3.5 py-2">
                        <FileTextIcon className="h-4 w-4 text-brand" />
                        <div className="text-xs">
                          <p className="font-semibold text-ink">{app.cv.fileName}</p>
                          <p className="text-[11px] text-muted">
                            {(app.cv.fileSize / 1024).toFixed(0)} KB
                          </p>
                        </div>
                        {app.cv.url && (
                          <a
                            href={app.cv.url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-brand hover:text-brand"
                          >
                            <DownloadIcon className="h-3 w-3" />
                            View CV
                          </a>
                        )}
                      </div>

                      {app.status === "rejected" && app.rejectionReason && (
                        <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <strong>Reason:</strong> {app.rejectionReason}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      {app.status === "pending" && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprove(app)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500"
                          >
                            <CheckCircle2Icon className="h-4 w-4" />
                            Approve &amp; Send Invite
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectingId(app.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <XCircleIcon className="h-4 w-4" />
                            Reject
                          </button>
                        </div>
                      )}

                      {app.status === "approved" && inviteUrl && !app.inviteUsed && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyLink(inviteUrl)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                          >
                            <CopyIcon className="h-3.5 w-3.5" />
                            Copy invite link
                          </button>
                          <Link
                            to={`/mentor/register?token=${encodeURIComponent(app.inviteToken || "")}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                          >
                            Open invite
                            <ExternalLinkIcon className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Inline rejection reason input */}
                  {rejectingId === app.id && (
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Optional rejection reason (sent to applicant)..."
                        className="flex-1 rounded-xl border border-line bg-white px-3.5 py-2 text-xs text-ink focus:border-brand focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleReject(app)}
                        className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectReason("");
                        }}
                        className="rounded-xl border border-line px-3 py-2 text-xs font-semibold text-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
