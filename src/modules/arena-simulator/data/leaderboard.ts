import type { LeaderboardPeriod } from '../types/arena';

export const leaderboardPeriods: LeaderboardPeriod[] = [
{
  id: 'global',
  label: 'Global',
  you: null,
  learners: [
  { rank: 1, name: 'Amaya Fernando', level: 8, xp: 3850 },
  { rank: 2, name: 'Kavindu Silva', level: 7, xp: 3420 },
  { rank: 3, name: 'Nethmi Perera', level: 7, xp: 3180 },
  { rank: 4, name: 'Inusha Gunasekara', level: 6, xp: 2600 },
  { rank: 5, name: 'Lahiru Perera', level: 5, xp: 2190 }]

},
{
  id: 'weekly',
  label: 'Weekly',
  you: { rank: 9, xp: 320 },
  learners: [
  { rank: 1, name: 'Nethmi Perera', level: 7, xp: 940 },
  { rank: 2, name: 'Lahiru Perera', level: 5, xp: 810 },
  { rank: 3, name: 'Amaya Fernando', level: 8, xp: 760 },
  { rank: 4, name: 'Sahan Jayawardena', level: 4, xp: 620 },
  { rank: 5, name: 'Kavindu Silva', level: 7, xp: 540 }]

},
{
  id: 'monthly',
  label: 'Monthly',
  you: { rank: 12, xp: 760 },
  learners: [
  { rank: 1, name: 'Kavindu Silva', level: 7, xp: 2150 },
  { rank: 2, name: 'Amaya Fernando', level: 8, xp: 2040 },
  { rank: 3, name: 'Inusha Gunasekara', level: 6, xp: 1720 },
  { rank: 4, name: 'Nethmi Perera', level: 7, xp: 1610 },
  { rank: 5, name: 'Dilini Rajapaksha', level: 5, xp: 1380 }]

}];