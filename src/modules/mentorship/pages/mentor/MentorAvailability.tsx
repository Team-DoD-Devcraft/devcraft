import { useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { updateMentorSlots } from '../../services/mentorshipApi';
import { useMentorProfile } from './useMentorProfile';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

// 30-minute intervals from 6:00 AM to 11:30 PM
const TIME_OPTIONS: string[] = Array.from({ length: 36 }, (_, idx) => {
  const totalMinutes = 6 * 60 + idx * 30;
  const hour24 = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
});

function toDateStr(d: Date): string {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

function parseSlot(slot: string): {
  dateStr: string | null;
  timeLabel: string;
} {
  const match = slot.match(/[,·|]/);
  if (match && match.index !== undefined) {
    const prefix = slot.slice(0, match.index).trim();
    const rest = slot.slice(match.index + 1).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(prefix)) {
      return { dateStr: prefix, timeLabel: rest };
    }
    return { dateStr: null, timeLabel: slot.trim() };
  }
  return { dateStr: null, timeLabel: slot.trim() };
}

function parseTimeRange(timeLabel: string): { start: string; end: string } {
  const parts = timeLabel.split('-').map((p) => p.trim());
  const start = TIME_OPTIONS.includes(parts[0]) ? parts[0] : '6:00 PM';
  const startIdx = TIME_OPTIONS.indexOf(start);
  const end =
    parts[1] && TIME_OPTIONS.indexOf(parts[1]) > startIdx
      ? parts[1]
      : TIME_OPTIONS[Math.min(startIdx + 2, TIME_OPTIONS.length - 1)];
  return { start, end };
}

function formatReadableDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function MentorAvailability() {
  const { mentor, setMentor, loading, error } = useMentorProfile();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const today = new Date();
  const todayStr = toDateStr(today);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [modalDate, setModalDate] = useState<string>(todayStr);
  const [startTime, setStartTime] = useState<string>('6:00 PM');
  const [endTime, setEndTime] = useState<string>('7:00 PM');

  const slots = mentor?.availabilitySlots ?? [];

  const parsedSlots = useMemo(
    () =>
      slots.map((raw, index) => ({
        index,
        raw,
        ...parseSlot(raw),
      })),
    [slots],
  );

  const slotsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of parsedSlots) {
      if (item.dateStr) {
        map.set(item.dateStr, (map.get(item.dateStr) ?? 0) + 1);
      }
    }
    return map;
  }, [parsedSlots]);

  const sortedSlots = useMemo(() => {
    return [...parsedSlots].sort((a, b) => {
      if (a.dateStr && b.dateStr) return a.dateStr.localeCompare(b.dateStr);
      if (a.dateStr) return -1;
      if (b.dateStr) return 1;
      return a.raw.localeCompare(b.raw);
    });
  }, [parsedSlots]);

  const openAddModal = (dateValue = selectedDate || todayStr) => {
    setEditingIndex(null);
    setModalDate(dateValue >= todayStr ? dateValue : todayStr);
    setStartTime('6:00 PM');
    setEndTime('7:00 PM');
    setModalOpen(true);
  };

  const openEditModal = (index: number, currentSlot: string) => {
    const parsed = parseSlot(currentSlot);
    const { start, end } = parseTimeRange(parsed.timeLabel);
    setEditingIndex(index);
    setModalDate(parsed.dateStr ?? (selectedDate >= todayStr ? selectedDate : todayStr));
    setStartTime(start);
    setEndTime(end);
    setModalOpen(true);
  };

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    const nextStartIdx = TIME_OPTIONS.indexOf(nextStart);
    const currentEndIdx = TIME_OPTIONS.indexOf(endTime);
    if (currentEndIdx <= nextStartIdx) {
      setEndTime(TIME_OPTIONS[Math.min(nextStartIdx + 2, TIME_OPTIONS.length - 1)]);
    }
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
    if (!modalDate) return;

    const formatted = `${modalDate} · ${startTime} - ${endTime}`;
    const nextSlots =
      editingIndex !== null
        ? slots.map((s, idx) => (idx === editingIndex ? formatted : s))
        : slots.includes(formatted)
          ? slots
          : [...slots, formatted];

    setSelectedDate(modalDate);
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

  const calendarYear = calendarMonth.getFullYear();
  const calendarMonthIndex = calendarMonth.getMonth();
  const firstDayOfMonth = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const daysInMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const calendarCells: Array<Date | null> = [
    ...Array.from({ length: firstDayOfMonth }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => new Date(calendarYear, calendarMonthIndex, i + 1),
    ),
  ];

  const startIdx = TIME_OPTIONS.indexOf(startTime);
  const validEndOptions = TIME_OPTIONS.slice(startIdx + 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Availability</h1>
          <p className="mt-1 text-sm text-slate-500">
            Select specific dates on the calendar and set your available mentoring hours.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddModal(selectedDate)}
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

      {/* Interactive Monthly Calendar */}
      <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Availability Calendar</h2>
            <p className="text-xs text-slate-500">
              Click any upcoming date to add or review time slots for that day.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setCalendarMonth(new Date(calendarYear, calendarMonthIndex - 1, 1))
              }
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[140px] text-center text-sm font-semibold text-slate-900">
              {calendarMonth.toLocaleDateString(undefined, {
                month: 'long',
                year: 'numeric',
              })}
            </span>
            <button
              type="button"
              onClick={() =>
                setCalendarMonth(new Date(calendarYear, calendarMonthIndex + 1, 1))
              }
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-400">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-1.5">
              {day}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-2">
          {calendarCells.map((cellDate, idx) => {
            if (!cellDate) {
              return <div key={`empty-${idx}`} className="h-14" />;
            }
            const value = toDateStr(cellDate);
            const isPast = cellDate < todayStart;
            const slotCount = slotsByDate.get(value) ?? 0;
            const isSelected = selectedDate === value;

            return (
              <button
                key={value}
                type="button"
                disabled={isPast}
                onClick={() => {
                  setSelectedDate(value);
                  openAddModal(value);
                }}
                className={`flex h-14 flex-col items-center justify-center rounded-xl border text-xs transition ${
                  isPast
                    ? 'cursor-not-allowed border-transparent bg-slate-50/50 text-slate-300'
                    : isSelected
                      ? 'border-blue-600 bg-blue-50 font-semibold text-blue-700 ring-2 ring-blue-600/20'
                      : slotCount > 0
                        ? 'border-emerald-200 bg-emerald-50/80 font-semibold text-emerald-700 hover:border-emerald-300'
                        : 'border-slate-200 bg-white font-medium text-slate-700 hover:border-blue-300 hover:bg-slate-50'
                }`}
              >
                <span className="text-sm">{cellDate.getDate()}</span>
                {slotCount > 0 && (
                  <span className="mt-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {slotCount} {slotCount === 1 ? 'slot' : 'slots'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Your Time Slots */}
      <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Your Time Slots</h2>
          <span className="text-xs font-medium text-slate-500">{slots.length} total</span>
        </div>

        {sortedSlots.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center">
            <CalendarClock className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-600">No time slots added yet</p>
            <p className="mt-1 text-xs text-slate-400">
              Click any date on the calendar above or "+ Add Time Slot" to publish your availability.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sortedSlots.map(({ index, raw, dateStr, timeLabel }) => (
              <div
                key={`${raw}-${index}`}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      {dateStr ? formatReadableDate(dateStr) : raw}
                    </div>
                    {dateStr && <div className="text-xs text-slate-500">{timeLabel}</div>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(index, raw)}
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
                <label className="block text-xs font-semibold text-slate-700">Date *</label>
                <input
                  type="date"
                  min={todayStr}
                  value={modalDate}
                  onChange={(e) => setModalDate(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Start Time *</label>
                  <select
                    value={startTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                  >
                    {TIME_OPTIONS.slice(0, -1).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">End Time *</label>
                  <select
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                  >
                    {validEndOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Selected slot:{' '}
                <span className="font-semibold text-slate-800">
                  {formatReadableDate(modalDate)} · {startTime} - {endTime}
                </span>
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
