import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRightIcon } from "lucide-react";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";

export function isValidContactNumber(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.length >= 7 &&
    trimmed.length <= 32 &&
    /^\+?[0-9\s()-]{7,32}$/.test(trimmed) &&
    (trimmed.match(/\d/g)?.length ?? 0) >= 7
  );
}

function RequiredMark() {
  return (
    <span className="ml-1 text-red-500" aria-hidden="true">
      *
    </span>
  );
}

interface MentorApplicationFieldsProps {
  initialFirstName?: string;
  initialLastName?: string;
  initialContactNumber?: string;
  initialEmail?: string;
  onBusyChange?: (busy: boolean) => void;
}

export function MentorApplicationFields({
  initialFirstName = "",
  initialLastName = "",
  initialContactNumber = "",
  initialEmail = "",
  onBusyChange,
}: MentorApplicationFieldsProps) {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [contactNumber, setContactNumber] = useState(initialContactNumber);
  const [email, setEmail] = useState(initialEmail);
  const [professionalTitle, setProfessionalTitle] = useState("");
  const [experience, setExperience] = useState("");
  const [expertise, setExpertise] = useState("");
  const [organization, setOrganization] = useState("");
  const [qualifications, setQualifications] = useState("");
  const [biography, setBiography] = useState("");
  const [motivation, setMotivation] = useState("");
  const [portfolio, setPortfolio] = useState("");
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const cvInputRef = useRef<HTMLInputElement | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedPhone = contactNumber.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedTitle = professionalTitle.trim();
    const parsedExp = Number(experience);
    const expertiseList = expertise
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    const trimmedPortfolio = portfolio.trim();
    const file = cvInputRef.current?.files?.[0];

    if (!trimmedFirst || !trimmedLast) {
      setError("First name and last name are required.");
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
    if (!trimmedTitle) {
      setError("Professional title is required.");
      return;
    }
    if (
      experience.trim() === "" ||
      !Number.isInteger(parsedExp) ||
      parsedExp < 0 ||
      parsedExp > 80
    ) {
      setError("Enter years of experience as a whole number (0–80).");
      return;
    }
    if (expertiseList.length < 1 || expertiseList.length > 20) {
      setError("Enter at least one area of expertise (up to 20).");
      return;
    }
    if (
      !file ||
      file.size > 5 * 1024 * 1024 ||
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Choose a PDF CV, 5 MB or smaller.");
      return;
    }
    if (trimmedPortfolio) {
      try {
        const parsed = new URL(trimmedPortfolio);
        if (!["https:", "http:"].includes(parsed.protocol)) {
          throw new Error("Invalid protocol");
        }
      } catch {
        setError("Enter a valid LinkedIn or portfolio URL.");
        return;
      }
    }
    if (!terms) {
      setError("Accept the mentor application terms and conditions.");
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      const cv = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const response = await fetch("/api/auth/mentor/apply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-DevCraft-Request": "1",
        },
        body: JSON.stringify({
          firstName: trimmedFirst,
          lastName: trimmedLast,
          contactNumber: trimmedPhone,
          email: trimmedEmail,
          professionalTitle: trimmedTitle,
          experience: parsedExp,
          expertise: expertiseList,
          organization: organization.trim(),
          qualifications: qualifications.trim(),
          biography: biography.trim(),
          motivation: motivation.trim(),
          portfolio: trimmedPortfolio,
          cvFileName: file.name,
          terms: true,
          cv,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        applicationRef?: string;
      };
      if (!response.ok) {
        throw new Error(
          data.error ||
            (response.status === 409
              ? "An active mentor application for this email is already pending review."
              : "Could not submit mentor application."),
        );
      }
      navigate("/mentor/confirmation", {
        replace: true,
        state: { applicationRef: data.applicationRef },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit application.",
      );
    } finally {
      submittingRef.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="mentor-first-name"
            className="block text-xs font-semibold text-ink"
          >
            First name
            <RequiredMark />
          </label>
          <input
            id="mentor-first-name"
            name="firstName"
            type="text"
            required
            aria-required="true"
            maxLength={60}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="First name"
            className={inputClass}
          />
        </div>
        <div>
          <label
            htmlFor="mentor-last-name"
            className="block text-xs font-semibold text-ink"
          >
            Last name
            <RequiredMark />
          </label>
          <input
            id="mentor-last-name"
            name="lastName"
            type="text"
            required
            aria-required="true"
            maxLength={60}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Last name"
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="mentor-contact"
          className="block text-xs font-semibold text-ink"
        >
          Contact number
          <RequiredMark />
        </label>
        <input
          id="mentor-contact"
          name="contactNumber"
          type="tel"
          required
          aria-required="true"
          maxLength={32}
          value={contactNumber}
          onChange={(e) => setContactNumber(e.target.value)}
          placeholder="+94 77 123 4567"
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="mentor-email"
          className="block text-xs font-semibold text-ink"
        >
          Email address
          <RequiredMark />
        </label>
        <input
          id="mentor-email"
          name="email"
          type="email"
          required
          aria-required="true"
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="mentor-title"
          className="block text-xs font-semibold text-ink"
        >
          Professional title
          <RequiredMark />
        </label>
        <input
          id="mentor-title"
          name="professionalTitle"
          type="text"
          required
          aria-required="true"
          maxLength={120}
          value={professionalTitle}
          onChange={(e) => setProfessionalTitle(e.target.value)}
          placeholder="Senior Software Engineer"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="mentor-experience"
            className="block text-xs font-semibold text-ink"
          >
            Years of experience
            <RequiredMark />
          </label>
          <input
            id="mentor-experience"
            name="experience"
            type="number"
            required
            aria-required="true"
            min={0}
            max={80}
            step={1}
            value={experience}
            onChange={(e) => setExperience(e.target.value)}
            placeholder="5"
            className={inputClass}
          />
        </div>
        <div>
          <label
            htmlFor="mentor-organization"
            className="block text-xs font-semibold text-ink"
          >
            Organization
          </label>
          <input
            id="mentor-organization"
            name="organization"
            type="text"
            maxLength={160}
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="Company or university"
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="mentor-expertise"
          className="block text-xs font-semibold text-ink"
        >
          Areas of expertise
          <RequiredMark />
        </label>
        <input
          id="mentor-expertise"
          name="expertise"
          type="text"
          required
          aria-required="true"
          maxLength={1600}
          value={expertise}
          onChange={(e) => setExpertise(e.target.value)}
          placeholder="TypeScript, React, Node.js"
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="mentor-qualifications"
          className="block text-xs font-semibold text-ink"
        >
          Qualifications
        </label>
        <textarea
          id="mentor-qualifications"
          name="qualifications"
          maxLength={2000}
          rows={2}
          value={qualifications}
          onChange={(e) => setQualifications(e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="mentor-biography"
          className="block text-xs font-semibold text-ink"
        >
          Professional biography
        </label>
        <textarea
          id="mentor-biography"
          name="biography"
          maxLength={4000}
          rows={3}
          value={biography}
          onChange={(e) => setBiography(e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="mentor-portfolio"
          className="block text-xs font-semibold text-ink"
        >
          Portfolio URL
        </label>
        <input
          id="mentor-portfolio"
          name="portfolio"
          type="url"
          maxLength={500}
          value={portfolio}
          onChange={(e) => setPortfolio(e.target.value)}
          placeholder="https://example.com"
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="mentor-motivation"
          className="block text-xs font-semibold text-ink"
        >
          Motivation
        </label>
        <textarea
          id="mentor-motivation"
          name="motivation"
          maxLength={2000}
          rows={3}
          value={motivation}
          onChange={(e) => setMotivation(e.target.value)}
          placeholder="Why would you like to mentor DevCraft students?"
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="mentor-cv"
          className="block text-xs font-semibold text-ink"
        >
          Upload CV
          <RequiredMark />
        </label>
        <input
          ref={cvInputRef}
          id="mentor-cv"
          name="cv"
          type="file"
          accept=".pdf,application/pdf"
          required
          aria-required="true"
          className={inputClass}
        />
      </div>

      <details className="rounded-xl border border-line p-3 text-xs text-muted">
        <summary className="cursor-pointer font-semibold text-ink">
          Mentor application terms
        </summary>
        <p className="mt-2 leading-relaxed">
          Submit accurate professional information and a CV you have permission
          to share. DevCraft administrators will privately review these details
          to assess your application. Approval and invitation-based registration
          are required before mentor access. Do not include unnecessary
          sensitive personal information in your CV.
        </p>
      </details>

      <label className="flex items-start gap-2 text-xs text-ink">
        <input
          name="terms"
          type="checkbox"
          required
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          className="mt-0.5"
        />
        <span>I accept the mentor application terms and conditions.</span>
      </label>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Submitting application…" : "Submit mentor application"}
        <ArrowRightIcon className="h-4 w-4" />
      </button>
    </form>
  );
}
