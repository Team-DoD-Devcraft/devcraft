import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useArena } from './useArena';
import type { Challenge } from '../types/arena';

export function useChallenge(): Challenge | undefined {
  const { challengeId } = useParams();
  const { challenges, loadChallengeDetail } = useArena();

  const current = challengeId ? challenges.find(c => c.id === challengeId) : undefined;
  const needsDetail = Boolean(challengeId && (!current || current.starterFiles.length === 0));

  useEffect(() => {
    if (challengeId && needsDetail) {
      void loadChallengeDetail(challengeId);
    }
  }, [challengeId, needsDetail, loadChallengeDetail]);

  return current;
}
