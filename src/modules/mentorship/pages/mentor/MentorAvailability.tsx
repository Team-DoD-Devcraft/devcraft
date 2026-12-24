import { useState } from 'react';
import { CalendarClock, Check, Clock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { updateMentorSlots } from '../../services/mentorshipApi';
import { useMentorProfile } from './useMentorProfile';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function getDayFromSlot(slot: string): string | null {
  const prefix = slot.split(',')[0]?.trim();
  return DAYS.find((d) => d.toLowerCase() === prefix?.toLowerCase()) ?? null;
}

export function MentorAvailability() {
  const { mentor, setMentor, loading, error } = useMentorProfile();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [selectedDay, setSelectedDay] = useState<(typeof DAYS)[number]>('Mon');
  const [timeRange, setTimeRange] = useState('6:00 PM - 7:00 PM');

  const slots = mentor?.availabilitySlots ?? [];

  const openAddModal = (day: (typeof DAYS)[number] = 'Mon') => {
    setEditingIndex(null);
    setSelectedDay(day);
    setTimeRange('6:00 PM - 7:00 PM');
    setModalOpen(true);
  };

  const openEditModal = (index: number, currentSlot: string) => {
    const matchedDay = getDayFromSlot(currentSlot);
    const timePart = matchedDay
      ? currentSlot.slice(currentSlot.indexOf(',') + 1).trim()
      : currentSlot;
    setEditingIndex(index);
    setSelectedDay((matchedDay as (typeof DAYS)[number]) ?? 'Mon');
    setTimeRange(timePart || '6:00 PM - 7:00 PM');
    setModalOpen(true);
  };

  const persistSlots = async (nextSlots: string[], successMessage: string) => {
    if (!mentor) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await updateMentorSlots(mentor.id, nextSlots);
      setMentor(res.mentor);
      setFeedback(successMessage);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update availability.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTime = timeRange.trim();
    if (!cleanedTime) return;

    const formatted = `${selectedDay}, ${cleanedTime}`;
    const nextSlots =
      editingIndex !== null
        ? slots.map((s, idx) => (idx === editingIndex ? formatted : s))
        : slots.includes(formatted)
          ? slots
          : [...slots, formatted];

    setModalOpen(false);
    await persistSlots(
      nextSlots,
      editingIndex !== null ? 'Time slot updated.' : 'Time slot added.',
    );
  };

  const handleDeleteSlot = async (index: number) => {
    const nextSlots = slots.filter((_, idx) => idx !== index);
    await persistSlots(nextSlots, 'Time slot removed.');
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-line bg-white p-8 text-sm text-slate-500 shadow-card">
        Loading your availability...
      </div>
    );
  }

  if (error || !mentor) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error ?? 'Unable to load mentor profile.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Availability</h1>
          <p className="mt-1 text-sm text-slate-500">
            Set and manage your weekly time slots for mentoring.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddModal('Mon')}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          Add Time Slot
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-700">
          {feedback}
        </div>
      )}

      {/* 7-Day Weekly Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {DAYS.map((day) => {
          const count = slots.filter((slot) => getDayFromSlot(slot) === day).length;
          const hasSlots = count > 0;
          return (
            <button
              key={day}
              type="button"
              onClick={() => openAddModal(day)}
              className={`flex flex-col items-center justify-center rounded-2xl border px-3 py-4 text-center transition ${
                hasSlots
                  ? 'border-emerald-200 bg-emerald-50/70 hover:border-emerald-300'
                  : 'border-line bg-white hover:border-slate-300'
              }`}
            >
              <span className="text-sm font-semibold text-slate-800">{day}</span>
              <span className="mt-1 text-xs text-slate-500">
                {hasSlots ? `${count} ${count === 1 ? 'slot' : 'slots'}` : '—'}
              </span>
              {hasSlots ? (
                <span className="mt-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
              ) : (
                <span className="mt-2 h-5 w-5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Your Time Slots */}
      <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Your Time Slots</h2>
          <span className="text-xs font-medium text-slate-500">{slots.length} total</span>
        </div>

        {slots.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center">
            <CalendarClock className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-600">No time slots added yet</p>
            <p className="mt-1 text-xs text-slate-400">
              Click "+ Add Time Slot" or select any day above to publish your availability.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {slots.map((slot, index) => (
              <div
                key={`${slot}-${index}`}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Clock className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-medium text-slate-800">{slot}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(index, slot)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSlot(index)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Time Slot Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingIndex !== null ? 'Edit Time Slot' : 'Add Time Slot'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Day *</label>
                <select
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value as (typeof DAYS)[number])}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                >
                  {DAYS.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Time Range *</label>
                <input
                  type="text"
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value)}
                  placeholder="e.g. 6:00 PM - 7:00 PM"
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingIndex !== null ? 'Save Changes' : 'Add Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
