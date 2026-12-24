import { useEffect, useState } from 'react';
import { getStoredUser } from '../../../../utils/auth';
import {
  getOrCreateMyMentorProfile,
  type Mentor,
} from '../../services/mentorshipApi';

export function useMentorProfile() {
  const currentUser = getStoredUser();
  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const email = (currentUser.email || 'mentor@devcraft.io').trim();
    const name = (currentUser.fullName || 'DevCraft Mentor').trim();
    let active = true;

    setLoading(true);
    setError('');
    getOrCreateMyMentorProfile({
      email,
      name,
      role: currentUser.title || 'Software Engineer',
      skills:
        currentUser.skills && currentUser.skills.length > 0
          ? currentUser.skills
          : ['React', 'MERN', 'System Design', 'Code Review'],
    })
      .then((res) => {
        if (active) setMentor(res.mentor);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Failed to load mentor profile.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser.email, currentUser.fullName, currentUser.title, currentUser.skills]);

  return { currentUser, mentor, setMentor, loading, error };
}
