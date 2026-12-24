import { useEffect, useState } from 'react';
import {
  CalendarIcon,
  CheckCircle2Icon,
  CoinsIcon,
  GraduationCapIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
  XIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getSessions,
  updateMentorProfile,
  type Session,
} from '../../services/mentorshipApi';
import { useMentorProfile } from './useMentorProfile';

export function MentorOverview() {
  const { currentUser, mentor, setMentor, loading } = useMentorProfile();
  const [sessions, setSessions] = useState<Session[]>([]);

  const [editingProfile, setEditingProfile] = useState(false);
  const [roleInput, setRoleInput] = useState('');
  const [bioInput, setBioInput] = useState('');
  const [newSkill, setNewSkill] = useState('');
  const [showSkillInput, setShowSkillInput] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSessions('All')
      .then((res) => setSessions(res.sessions))
      .catch(() => setSessions([]));
  }, []);

  useEffect(() => {
    if (mentor) {
      setRoleInput(mentor.role || '');
      setBioInput(mentor.description || '');
    }
  }, [mentor]);

  const mentorSessions = mentor
    ? sessions.filter((s) => s.mentorId === mentor.id)
    : [];
  const upcomingCount = mentorSessions.filter((s) => s.status === 'Upcoming').length;
  const completedCount = mentorSessions.filter((s) => s.status === 'Completed').length;
  const monthlyEarnings = mentorSessions
    .filter((s) => s.status !== 'Cancelled')
    .reduce((sum, s) => sum + s.fee, 0);

  const initials =
    currentUser.initials ||
    (mentor?.name
      ? mentor.name
          .split(/\s+/)
          .map((p) => p[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
      : 'ME');

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!mentor) return;
    setSaving(true);
    try {
      const res = await updateMentorProfile(mentor.id, {
        role: roleInput,
        description: bioInput,
      });
      setMentor(res.mentor);
      setEditingProfile(false);
      toast.success('Mentor profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSkill() {
    const trimmed = newSkill.trim();
    if (!trimmed || !mentor) return;
    const currentSkills = mentor.skills || [];
    if (currentSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewSkill('');
      setShowSkillInput(false);
      return;
    }
    const updatedSkills = [...currentSkills, trimmed];
    try {
      const res = await updateMentorProfile(mentor.id, { skills: updatedSkills });
      setMentor(res.mentor);
      setNewSkill('');
      setShowSkillInput(false);
      toast.success(`Added skill "${trimmed}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add skill.');
    }
  }

  async function handleRemoveSkill(skillToRemove: string) {
    if (!mentor) return;
    const updatedSkills = (mentor.skills || []).filter((s) => s !== skillToRemove);
    try {
      const res = await updateMentorProfile(mentor.id, { skills: updatedSkills });
      setMentor(res.mentor);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove skill.');
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-line bg-white p-8 text-sm text-muted shadow-card">
        Loading Mentor Hub...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Screen 1: Mentor Hub */}
      <section className="space-y-5">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-ink">Mentor Hub</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
              <GraduationCapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Mentor Mode
            </span>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Manage your sessions, availability, and mentoring settings.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-primary-soft p-3 text-primary">
              <CalendarIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Upcoming Sessions</p>
              <p className="mt-1 text-2xl font-bold text-ink">{upcomingCount}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <CheckCircle2Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Completed Sessions</p>
              <p className="mt-1 text-2xl font-bold text-ink">{completedCount}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <CoinsIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Earnings (This Month)</p>
              <p className="mt-1 text-2xl font-bold text-ink">
                LKR {monthlyEarnings.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-500">
              <StarIcon className="h-5 w-5 fill-amber-400" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Average Rating</p>
              <p className="mt-1 text-2xl font-bold text-ink">
                4.9 <span className="text-xs font-normal text-muted">★</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Screen 6: Mentor Profile */}
      {mentor && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-ink">Mentor Profile</h2>
              <p className="mt-0.5 text-sm text-muted">
                Update your public mentor profile, skills, and bio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingProfile((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-ink shadow-card hover:bg-canvas"
            >
              <PencilIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {editingProfile ? 'Cancel Edit' : 'Edit Profile'}
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-white">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-lg font-bold text-ink">{mentor.name}</h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                        <CheckCircle2Icon className="h-3 w-3" aria-hidden="true" />
                        Verified Mentor
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted">{mentor.role}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(mentor.skills || []).map((skill) => (
                        <span
                          key={skill}
                          className="rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bio card */}
              <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
                <h4 className="text-sm font-bold text-ink">Bio</h4>
                {editingProfile ? (
                  <form onSubmit={handleSaveProfile} className="mt-3 space-y-3">
                    <div>
                      <label htmlFor="mentor-role" className="block text-xs font-semibold text-ink">
                        Role / Title
                      </label>
                      <input
                        id="mentor-role"
                        type="text"
                        required
                        value={roleInput}
                        onChange={(e) => setRoleInput(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="mentor-bio" className="block text-xs font-semibold text-ink">
                        Bio
                      </label>
                      <textarea
                        id="mentor-bio"
                        rows={3}
                        required
                        value={bioInput}
                        onChange={(e) => setBioInput(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save Profile'}
                    </button>
                  </form>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {mentor.description}
                  </p>
                )}
              </div>
            </div>

            {/* Skills (Tags) */}
            <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
              <h4 className="text-sm font-bold text-ink">Skills (Tags)</h4>
              <div className="mt-4 flex flex-wrap gap-2">
                {(mentor.skills || []).map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => void handleRemoveSkill(skill)}
                      aria-label={`Remove ${skill}`}
                      className="rounded-full p-0.5 hover:bg-white/60"
                    >
                      <XIcon className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>

              {showSkillInput ? (
                <div className="mt-4 flex items-center gap-2">
                  <input
                    type="text"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    placeholder="e.g. TypeScript"
                    className="min-w-0 flex-1 rounded-xl border border-line px-3 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddSkill()}
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSkillInput(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:bg-primary-soft hover:text-primary"
                >
                  <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Skill
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
