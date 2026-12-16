import { useContext } from 'react';
import { ArenaContext } from '../contexts/ArenaContext';

export function useArena() {
  const context = useContext(ArenaContext);
  if (!context) throw new Error('ArenaProvider is required');
  return context;
}
