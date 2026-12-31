import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  updateMentorProfile,
  type MentorServiceItem,
} from '../../services/mentorshipApi';
import { useMentorProfile } from './useMentorProfile';

const DEFAULT_SERVICES = (durationMin: number, fee: number): MentorServiceItem[] => [
  {
    id: 'primary-1on1',
    name: '1:1 Mentoring',
    description: 'Personal guidance and problem solving',
    durationMin: durationMin || 60,
    priceLkr: fee ?? 2500,
    isPrimary: true,
  },
];

export function MentorPricing() {
  const { mentor, setMentor, loading, error } = useMentorProfile();
  const [services, setServices] = useState<MentorServiceItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<MentorServiceItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [durationMin, setDurationMin] = useState(60);
  const [priceLkr, setPriceLkr] = useState(2500);

  useEffect(() => {
    if (!mentor) return;
    if (Array.isArray(mentor.services) && mentor.services.length > 0) {
      setServices(mentor.services);
    } else {
      setServices(DEFAULT_SERVICES(mentor.durationMin, mentor.fee));
    }
  }, [mentor]);

  const persistServices = async (
    nextServices: MentorServiceItem[],
    successMessage: string,
  ) => {
    if (!mentor) return;
    setSaving(true);
    setFeedback(null);
    try {
      const primary = nextServices[0];
      const res = await updateMentorProfile(mentor.id, {
        services: nextServices,
        fee: primary ? primary.priceLkr : mentor.fee,
        durationMin: primary ? primary.durationMin : mentor.durationMin,
      });
      setMentor(res.mentor);
      setServices(res.mentor.services ?? nextServices);
      setFeedback(successMessage);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save pricing.');
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = () => {
    setEditingService(null);
    setName('');
    setDescription('');
    setDurationMin(60);
    setPriceLkr(2500);
    setModalOpen(true);
  };

  const openEditModal = (item: MentorServiceItem) => {
    setEditingService(item);
    setName(item.name);
    setDescription(item.description);
    setDurationMin(item.durationMin);
    setPriceLkr(item.priceLkr);
    setModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentor || !name.trim()) return;

    const cleanDuration = Number(durationMin) || 30;
    const cleanPrice = Number(priceLkr) || 0;

    const nextServices: MentorServiceItem[] = editingService
      ? services.map((item) =>
          item.id === editingService.id
            ? {
                ...item,
                name: name.trim(),
                description: description.trim(),
                durationMin: cleanDuration,
                priceLkr: cleanPrice,
              }
            : item,
        )
      : [
          ...services,
          {
            id: `svc-${Date.now()}`,
            name: name.trim(),
            description: description.trim() || 'Mentoring session',
            durationMin: cleanDuration,
            priceLkr: cleanPrice,
            isPrimary: services.length === 0,
          },
        ];

    setModalOpen(false);
    await persistServices(
      nextServices,
      editingService ? 'Service pricing updated in MongoDB.' : 'New service saved to MongoDB.',
    );
  };

  const handleDeleteService = async (id: string) => {
    const nextServices = services.filter((item) => item.id !== id);
    await persistServices(nextServices, 'Service removed.');
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-line bg-white p-8 text-sm text-slate-500 shadow-card">
        Loading pricing & services...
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Pricing & Services</h1>
          <p className="mt-1 text-sm text-slate-500">
            Set and update your session prices. Students can choose from these services when booking.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          Add Service
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-700">
          {feedback}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Service / Session Type</th>
                <th className="px-6 py-3.5">Duration</th>
                <th className="px-6 py-3.5">Price (LKR)</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-sm text-slate-400">
                    No services configured yet. Click "+ Add Service" to add one.
                  </td>
                </tr>
              ) : (
                services.map((item) => (
                  <tr key={item.id} className="transition hover:bg-slate-50/60">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-700">
                      {item.durationMin} min
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      {item.priceLkr.toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          disabled={saving}
                          title="Edit service"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteService(item.id)}
                          disabled={saving}
                          title="Delete service"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Service Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingService ? 'Edit Service' : 'Add Service'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Service / Session Type *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 1:1 Mentoring"
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description for students"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Duration (min) *
                  </label>
                  <input
                    type="number"
                    min={15}
                    step={15}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Price (LKR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={priceLkr}
                    onChange={(e) => setPriceLkr(Number(e.target.value))}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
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
                  {saving ? 'Saving...' : editingService ? 'Save Changes' : 'Add Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
