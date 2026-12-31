import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { getStoredUser } from '../../../utils/auth';
import {
  bookMentor,
  getMentorAvailability,
  getMentorById,
  getRewards,
  initiatePayment,
  submitPayHereForm,
  type Mentor,
} from '../services/mentorshipApi';

export function BookSession() {
  const { mentorId } = useParams();
  const navigate = useNavigate();

  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [loading, setLoading] = useState(true);
  const [discountPct, setDiscountPct] = useState(0);
  const [rewardUsesLeft, setRewardUsesLeft] = useState<{
    remaining: number;
    max: number;
  } | null>(null);

  const [date, setDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [time, setTime] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [topic, setTopic] = useState('');
  const [applyDiscount, setApplyDiscount] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [allSlots, setAllSlots] = useState<string[]>([
    '09:00',
    '11:00',
    '14:00',
    '16:00',
    '19:00',
  ]);
  const [bookedTimes, setBookedTimes] = useState<string[]>([]);

  useEffect(() => {
    if (!mentorId || !date) {
      setBookedTimes([]);
      return;
    }

    let active = true;
    getMentorAvailability(mentorId, date)
      .then((data) => {
        if (!active) return;
        setAllSlots(data.allSlots);
        setBookedTimes(data.bookedTimes);
        setTime((prev) =>
          data.bookedTimes.includes(prev) || !data.allSlots.includes(prev)
            ? ''
            : prev,
        );
      })
      .catch(() => {
        if (active) setBookedTimes([]);
      });

    return () => {
      active = false;
    };
  }, [mentorId, date]);

  useEffect(() => {
    if (!mentorId) {
      setMentor(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    const currentUser = getStoredUser();
    Promise.all([
      getMentorById(mentorId),
      getRewards({ userId: currentUser.email || 'default-user' }),
    ])
      .then(([mentorData, rewardData]) => {
        if (!active) return;
        const found = mentorData.mentor ?? null;
        setMentor(found);
        if (found?.availabilitySlots) {
          setAllSlots(found.availabilitySlots);
        }
        if (found?.services && found.services.length > 0) {
          setSelectedServiceId(found.services[0].id);
        }
        const topReward = rewardData.availableRewards[0];
        const remaining = topReward
          ? (topReward.remainingUses ?? topReward.maxUses ?? 3)
          : 0;
        if (topReward && remaining > 0) {
          setDiscountPct(topReward.discountPct);
          setRewardUsesLeft({
            remaining,
            max: topReward.maxUses ?? 3,
          });
        } else {
          setDiscountPct(0);
          setRewardUsesLeft(null);
        }
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mentorId]);

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function parseSlotDayAndTime(slot: string): {
  dateStr: string | null;
  day: string | null;
  timeLabel: string;
} {
  const match = slot.match(/[,·|]/);
  if (match && match.index !== undefined) {
    const prefix = slot.slice(0, match.index).trim();
    const rest = slot.slice(match.index + 1).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(prefix)) {
      return {
        dateStr: prefix,
        day: null,
        timeLabel: rest,
      };
    }
    const matchedDay = WEEKDAYS.find((d) => d.toLowerCase() === prefix.toLowerCase()) ?? null;
    if (matchedDay) {
      return {
        dateStr: null,
        day: matchedDay,
        timeLabel: rest,
      };
    }
  }
  return { dateStr: null, day: null, timeLabel: slot.trim() };
}

function toDateStr(d: Date): string {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

  const today = new Date();
  const minimumDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');

  const inputClass =
    'mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-white p-6 text-sm text-muted">
        Loading mentor details...
      </div>
    );
  }

  if (!mentor) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-white p-6">
        <h1 className="text-2xl font-bold text-ink">
          Mentor not found
        </h1>

        <p className="mt-2 text-muted">
          Please choose a mentor from the mentor list.
        </p>

        <Link
          to="/mentorship/mentors"
          className="mt-4 inline-block font-medium text-primary hover:underline"
        >
          Back to Find Mentors
        </Link>
      </div>
    );
  }

  const parsedSlots = allSlots.map((slot) => ({
    raw: slot,
    ...parseSlotDayAndTime(slot),
  }));
  const availableDateStrs = Array.from(
    new Set(parsedSlots.map((s) => s.dateStr).filter((d): d is string => Boolean(d))),
  );
  const availableDays = Array.from(
    new Set(parsedSlots.map((s) => s.day).filter((d): d is string => Boolean(d))),
  );
  const hasExactDateSlots = availableDateStrs.length > 0;
  const hasDaySpecificSlots = hasExactDateSlots || availableDays.length > 0;
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const calendarYear = calendarMonth.getFullYear();
  const calendarMonthIndex = calendarMonth.getMonth();
  const firstDayOfMonth = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const daysInMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const calendarCells: Array<Date | null> = [
    ...Array.from({ length: firstDayOfMonth }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(calendarYear, calendarMonthIndex, i + 1)),
  ];

  const isDateAvailable = (d: Date) => {
    if (d < todayStart) return false;
    if (!hasDaySpecificSlots) return true;
    const dateValue = toDateStr(d);
    if (availableDateStrs.includes(dateValue)) return true;
    const dayName = WEEKDAYS[d.getDay()];
    return availableDays.some((item) => item.toLowerCase() === dayName.toLowerCase());
  };

  const selectedDateDay = date
    ? WEEKDAYS[new Date(`${date}T00:00:00`).getDay()]
    : null;

  const filteredSlots = hasDaySpecificSlots
    ? date
      ? parsedSlots.filter((s) => {
          if (s.dateStr) return s.dateStr === date;
          if (s.day && selectedDateDay) return s.day === selectedDateDay;
          return !s.dateStr && !s.day;
        })
      : []
    : parsedSlots;

  const availableServices =
    mentor.services && mentor.services.length > 0
      ? mentor.services
      : [
          {
            id: 'primary-1on1',
            name: '1:1 Mentoring',
            description: 'Personal guidance and problem solving',
            durationMin: mentor.durationMin,
            priceLkr: mentor.fee,
          },
        ];

  const selectedService =
    availableServices.find((s) => s.id === selectedServiceId) ?? availableServices[0];
  const activeFee = selectedService.priceLkr;
  const activeDuration = selectedService.durationMin;

  const discountAmount =
    applyDiscount && discountPct > 0
      ? Math.round((activeFee * discountPct) / 100)
      : 0;
  const finalFee = activeFee - discountAmount;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mentor || !date || !time || !topic.trim() || submitting) return;

    setSubmitting(true);
    setError('');

    try {
      const currentUser = getStoredUser();
      const booked = await bookMentor({
        mentorId: mentor.id,
        date,
        time,
        topic: topic.trim(),
        serviceId: selectedService.id,
        studentName: currentUser.fullName || 'DevCraft Student',
        studentEmail: currentUser.email || 'student@devcraft.io',
        applyDiscount: applyDiscount && discountPct > 0,
      });

      const payment = await initiatePayment({
        type: 'mentor_booking',
        sessionId: booked.session.id,
        amount: booked.session.fee,
        itemTitle: `${selectedService.name} with ${mentor.name}`,
      });

      if (payment.mode === 'payhere') {
        submitPayHereForm(payment.checkoutUrl, payment.payload);
        return;
      }

      navigate('/mentorship/sessions');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        to="/mentorship/mentors"
        className="inline-block text-sm font-medium text-primary hover:underline"
      >
        ← Back to Find Mentors
      </Link>

      <div>
        <h1 className="text-3xl font-bold text-ink">
          Book a Session
        </h1>

        <p className="mt-2 text-muted">
          Choose when you would like to meet and what you need help with.
        </p>
      </div>

      <section className="rounded-2xl border border-line bg-white p-6 shadow-card">
        <p className="text-sm font-medium text-muted">
          Your selected mentor
        </p>

        <h2 className="mt-2 text-xl font-bold text-ink">
          {mentor.name}
        </h2>

        <p className="mt-1 text-sm text-primary">
          {mentor.role} · {activeDuration} min · LKR {activeFee.toLocaleString('en-LK')}
        </p>

        <p className="mt-3 text-sm text-muted">
          {mentor.description}
        </p>

        <ul className="mt-4 flex flex-wrap gap-2">
          {mentor.skills.map((skill) => (
            <li
              key={skill}
              className="rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary"
            >
              {skill}
            </li>
          ))}
        </ul>
      </section>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-line bg-white p-6 shadow-card"
      >
        <div>
          <label className="text-sm font-medium text-ink">
            Select service / session type
          </label>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
            {availableServices.map((svc) => {
              const isSelected = svc.id === selectedService.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setSelectedServiceId(svc.id)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-primary bg-primary-soft/50 ring-2 ring-primary/20'
                      : 'border-line bg-white hover:bg-canvas'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{svc.name}</span>
                    <span className="text-xs font-bold text-primary">
                      LKR {svc.priceLkr.toLocaleString('en-LK')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {svc.durationMin} min{svc.description ? ` · ${svc.description}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="session-date"
            className="text-sm font-medium text-ink"
          >
            Preferred date
          </label>

          <button
            id="session-date"
            type="button"
            onClick={() => setCalendarOpen((prev) => !prev)}
            className={`${inputClass} flex items-center justify-between text-left`}
          >
            <span className={date ? 'text-ink' : 'text-muted'}>
              {date
                ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : hasExactDateSlots
                  ? 'Choose an available date from calendar'
                  : hasDaySpecificSlots
                    ? `Choose from calendar (${availableDays.join(', ')})`
                    : 'Choose a date from calendar'}
            </span>
            <CalendarIcon className="h-4 w-4 text-muted" />
          </button>

          {calendarOpen && (
            <div className="mt-2 rounded-2xl border border-line bg-white p-4 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(new Date(calendarYear, calendarMonthIndex - 1, 1))
                  }
                  className="rounded-lg border border-line p-1.5 text-muted hover:bg-canvas hover:text-ink"
                  aria-label="Previous month"
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold text-ink">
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
                  className="rounded-lg border border-line p-1.5 text-muted hover:bg-canvas hover:text-ink"
                  aria-label="Next month"
                >
                  <ChevronRightIcon className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1">
                {calendarCells.map((cellDate, idx) => {
                  if (!cellDate) {
                    return <div key={`empty-${idx}`} />;
                  }
                  const value = toDateStr(cellDate);
                  const available = isDateAvailable(cellDate);
                  const isSelected = date === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={!available}
                      onClick={() => {
                        setDate(value);
                        setTime('');
                        setCalendarOpen(false);
                      }}
                      className={`flex h-9 items-center justify-center rounded-lg text-xs font-medium transition ${
                        isSelected
                          ? 'bg-primary font-semibold text-white'
                          : available
                            ? 'bg-emerald-50 font-semibold text-emerald-700 hover:bg-emerald-100'
                            : 'cursor-not-allowed text-slate-300'
                      }`}
                    >
                      {cellDate.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {hasDaySpecificSlots && (
            <p className="mt-2 text-xs text-muted">
              Only mentor&apos;s highlighted available dates can be selected.
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="session-time"
            className="text-sm font-medium text-ink"
          >
            Preferred time
          </label>

          <select
            id="session-time"
            required
            disabled={hasDaySpecificSlots && !date}
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className={inputClass}
          >
            <option value="">
              {hasDaySpecificSlots && !date
                ? 'Select a date first'
                : 'Select a time'}
            </option>
            {filteredSlots.map(({ raw, timeLabel }) => {
              const isBooked = bookedTimes.includes(raw);
              let label = timeLabel;
              if (/^\d{1,2}:\d{2}$/.test(timeLabel)) {
                const [hourStr, minuteStr] = timeLabel.split(':');
                const hourNum = Number(hourStr);
                const period = hourNum >= 12 ? 'PM' : 'AM';
                const displayHour = hourNum % 12 || 12;
                label = `${displayHour}:${minuteStr} ${period}`;
              }
              return (
                <option key={raw} value={raw} disabled={isBooked}>
                  {label}{isBooked ? ' (Booked)' : ''}
                </option>
              );
            })}
          </select>

          <p className="mt-2 text-xs text-muted">
            Sri Lanka time (Asia/Colombo).
          </p>
        </div>

        <div>
          <label
            htmlFor="session-topic"
            className="text-sm font-medium text-ink"
          >
            What would you like help with?
          </label>

          <textarea
            id="session-topic"
            required
            rows={4}
            maxLength={500}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="For example: I need help connecting my React app to an Express API."
            className={inputClass}
          />

          <p className="mt-1 text-right text-xs text-muted">
            {topic.length}/500 characters
          </p>
        </div>

        {discountPct > 0 && (
          <label className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm">
            <input
              type="checkbox"
              checked={applyDiscount}
              onChange={(event) => setApplyDiscount(event.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <span>
              <span className="font-semibold text-ink">
                Apply {discountPct}% Leaderboard Reward Discount
                {rewardUsesLeft
                  ? ` (${rewardUsesLeft.remaining} of ${rewardUsesLeft.max} sessions left)`
                  : ''}
              </span>
              <span className="block text-xs text-muted">
                Save LKR {Math.round((activeFee * discountPct) / 100).toLocaleString('en-LK')} on this session
              </span>
            </span>
          </label>
        )}

        <div className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3 text-sm">
          <span className="font-medium text-muted">Total session fee</span>
          <span className="text-lg font-bold text-ink">
            LKR {finalFee.toLocaleString('en-LK')}
          </span>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!date || !time || !topic.trim() || submitting}
          className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Booking session...' : 'Confirm & Book Session'}
        </button>
      </form>
    </div>
  );
}
