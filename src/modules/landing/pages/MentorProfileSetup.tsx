import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  CalendarClockIcon,
  CoinsIcon,
} from "lucide-react";
import { toast } from "sonner";
import { getStoredUser } from "../../../utils/auth";
import {
  getSavedMentorProfile,
  saveMentorProfile,
} from "../../../services/mentorOnboardingApi";

const SKILL_OPTIONS = [
  "MongoDB",
  "Express.js",
  "React",
  "Node.js",
  "TypeScript",
  "JWT Auth",
  "REST APIs",
  "Socket.io",
  "Tailwind CSS",
  "Debugging",
];

const SLOT_OPTIONS = ["09:00", "11:00", "14:00", "16:00", "19:00"];

export function MentorProfileSetup() {
  const navigate = useNavigate();
  const user = getStoredUser();

  const [role, setRole] = useState("MERN Stack Mentor");
  const [bio, setBio] = useState("");
  const [skills, setSkills] = useState<string[]>(["MongoDB", "Express.js", "React", "Node.js"]);
  const [fee, setFee] = useState<number>(2500);
  const [durationMin, setDurationMin] = useState<number>(45);
  const [availableSlots, setAvailableSlots] = useState<string[]>(["09:00", "14:00", "19:00"]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getSavedMentorProfile(user.email)
      .then((existing) => {
        if (!active || !existing) return;
        setRole(existing.role);
        setBio(existing.bio);
        if (existing.skills?.length) setSkills(existing.skills);
        setFee(existing.fee);
        setDurationMin(existing.durationMin);
        if (existing.availableSlots?.length) setAvailableSlots(existing.availableSlots);
      })
      .catch(() => {
        // leave defaults for new mentor profile
      });
    return () => {
      active = false;
    };
  }, [user.email]);

  const toggleSkill = (skill: string) => {
    setSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const toggleSlot = (slot: string) => {
    setAvailableSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (skills.length === 0) {
      toast.error("Please select at least one skill area.");
      return;
    }
    if (availableSlots.length === 0) {
      toast.error("Please select at least one availability slot.");
      return;
    }

    setSaving(true);
    try {
      await saveMentorProfile({
        email: user.email,
        fullName: user.fullName,
        role: role.trim(),
        bio: bio.trim(),
        skills,
        fee,
        durationMin,
        availableSlots,
      });
      toast.success("Your mentor profile is live!");
      navigate("/mentorship", { replace: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-white p-6 shadow-card sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <BadgeCheckIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              Create your mentor profile
            </h1>
            <p className="mt-1 text-sm text-muted">
              Welcome, <strong>{user.fullName}</strong>! Complete your public profile so students can discover and book 1:1 sessions with you.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-5">
          <div>
            <label htmlFor="profile-role" className="block text-xs font-semibold text-ink">
              Headline / Role
            </label>
            <input
              id="profile-role"
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Senior Full-Stack MERN Engineer"
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label htmlFor="profile-bio" className="block text-xs font-semibold text-ink">
              Mentor bio
            </label>
            <textarea
              id="profile-bio"
              required
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell students what you can help them build, debug, or learn..."
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-ink">Expertise &amp; skills</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {SKILL_OPTIONS.map((skill) => {
                const active = skills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSkill(skill)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-brand bg-brand text-white"
                        : "border-line bg-white text-ink hover:border-brand/40 hover:text-brand"
                    }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-fee" className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <CoinsIcon className="h-3.5 w-3.5 text-amber-500" />
                Session fee (LKR)
              </label>
              <input
                id="profile-fee"
                type="number"
                min={0}
                step={100}
                required
                value={fee}
                onChange={(e) => setFee(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div>
              <label htmlFor="profile-duration" className="block text-xs font-semibold text-ink">
                Session duration
              </label>
              <select
                id="profile-duration"
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </div>
          </div>

          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <CalendarClockIcon className="h-3.5 w-3.5 text-brand" />
              Available daily time slots
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {SLOT_OPTIONS.map((slot) => {
                const active = availableSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSlot(slot)}
                    className={`rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold transition-colors ${
                      active
                        ? "border-brand bg-brand/10 text-brand"
                        : "border-line bg-white text-muted hover:border-brand/40 hover:text-ink"
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? "Saving profile..." : "Publish mentor profile"}
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
