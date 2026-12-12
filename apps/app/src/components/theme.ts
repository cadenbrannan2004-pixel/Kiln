import type { Slot } from '@kiln/core';

export const colors = {
  canvas: '#F7F6F3',
  surface: '#FFFFFF',
  surfaceMuted: '#FAFAFA',
  border: '#E5E3DC',
  borderStrong: '#D4D4D8',
  ink: '#18181B',
  inkMuted: '#52525B',
  inkSubtle: '#71717A',
  accent: '#C2410C',
  accentSoft: '#FFF7ED',
  accentBorder: '#FDBA74',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  protein: '#0F766E',
  carbs: '#D97706',
  fat: '#7C3AED',
} as const;

export const SLOT_META: { key: Slot; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snack', label: 'Snack' },
];
