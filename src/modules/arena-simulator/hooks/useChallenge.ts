import { useParams } from 'react-router-dom';
import { challenges } from '../data/challenges';
import type { Challenge } from '../types/arena';

export function useChallenge(): Challenge | undefined {
  const { challengeId } = useParams();
  return challenges.find((c) => c.id === challengeId);
}