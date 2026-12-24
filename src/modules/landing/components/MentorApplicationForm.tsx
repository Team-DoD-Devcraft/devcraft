import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  CheckCircle2Icon,
  FileTextIcon,
  LinkIcon,
  MailIcon,
  PhoneIcon,
  UploadCloudIcon,
  UserIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  submitMentorApplication,
  type MentorCvMeta,
} from "../../../services/mentorOnboardingApi";

const MAX_CV_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = /\.(pdf|doc|docx)$/i;

export function MentorApplicationForm() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [expertise, setExpertise] = useState("");
  const [bio, setBio] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [cv, setCv] = useState<MentorCvMeta | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const handleCvChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_EXT.test(file.name)) {
      setError("Please upload a PDF, DOC, or DOCX file.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_CV_BYTES) {
      setError("CV file size must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    setError("");
    setCv({
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || "application/pdf",
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cv) {
      setError("Please upload your CV before submitting your application.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await submitMentorApplication({
        firstName,
        lastName,
        email,
        contactNumber,
        expertise,
        bio,
        portfolioUrl,
        cv,
      });
      setSubmittedEmail(email.trim());
      toast.success("Mentor application submitted for admin review!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit application.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedEmail) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2Icon className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-lg font-bold text-ink">Application Submitted!</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          We sent your details and CV to the DevCraft admin team for verification.
          Once approved, we&apos;ll email a registration link to{" "}
          <span className="font-semibold text-ink">{submittedEmail}</span> so you
          can finish registering and set up your mentor profile.
        </p>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            to="/admin/mentors"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-hover"
          >
            Review in Admin Portal (Demo)
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setSubmittedEmail(null)}
            className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Submit another application
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-blue-900">
        Submit your details and CV below. Once an admin approves your application,
        you&apos;ll receive an email with a private link to register and create your
        mentor profile.
      </div>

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
      </div>

      <div>
        <label htmlFor="mentor-expertise" className="block text-xs font-semibold text-ink">
          Primary expertise / role
        </label>
        <div className="relative mt-1.5">
          <BriefcaseIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="mentor-expertise"
            type="text"
            required
            value={expertise}
            onChange={(e) => setExpertise(e.target.value)}
            placeholder="e.g. Senior MERN Stack Developer, Tech Lead"
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>
      </div>

      <div>
        <label htmlFor="mentor-bio" className="block text-xs font-semibold text-ink">
          Short bio &amp; mentoring experience
        </label>
        <textarea
          id="mentor-bio"
          required
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Briefly describe your experience with MongoDB, Express, React, Node.js, and mentoring..."
          className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
      </div>

      <div>
        <label htmlFor="mentor-portfolio" className="block text-xs font-semibold text-ink">
          LinkedIn / GitHub URL <span className="font-normal text-muted">(optional)</span>
        </label>
        <div className="relative mt-1.5">
          <LinkIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="mentor-portfolio"
            type="url"
            value={portfolioUrl}
            onChange={(e) => setPortfolioUrl(e.target.value)}
            placeholder="https://github.com/username"
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>
      </div>

      <div>
        <label htmlFor="mentor-cv" className="block text-xs font-semibold text-ink">
          Upload CV (PDF, DOC, DOCX — max 5 MB)
        </label>
        {cv ? (
          <div className="mt-1.5 flex items-center justify-between rounded-xl border border-brand/30 bg-brand/5 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <FileTextIcon className="h-4 w-4 shrink-0 text-brand" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">{cv.fileName}</p>
                <p className="text-[11px] text-muted">
                  {(cv.fileSize / 1024).toFixed(0)} KB
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCv(null)}
              aria-label="Remove CV file"
              className="rounded-lg p-1 text-muted hover:bg-white hover:text-ink"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <label
            htmlFor="mentor-cv"
            className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line bg-white px-4 py-5 text-center transition-colors hover:border-brand hover:bg-brand/5"
          >
            <UploadCloudIcon className="h-6 w-6 text-brand" />
            <span className="mt-1.5 text-xs font-semibold text-ink">
              Click to upload your CV
            </span>
            <span className="mt-0.5 text-[11px] text-muted">PDF, DOC, or DOCX up to 5 MB</span>
            <input
              id="mentor-cv"
              type="file"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleCvChange}
              className="sr-only"
            />
          </label>
        )}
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
        {submitting ? "Submitting application..." : "Submit mentor application"}
        <ArrowRightIcon className="h-4 w-4" />
      </button>
    </form>
  );
}
