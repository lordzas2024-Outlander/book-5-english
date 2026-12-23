// Colour identity per unit so each card, chip and progress bar feels distinct.
export type UnitTheme = {
  primary: string
  dark: string
  light: string
  text: string
  border: string
  emoji: string
}

const themes: Record<string, UnitTheme> = {
  '1A': { primary: '#10B981', dark: '#047857', light: '#ECFDF5', text: '#064E3B', border: '#A7F3D0', emoji: '🌱' },
  '1B': { primary: '#0EA5E9', dark: '#0369A1', light: '#F0F9FF', text: '#0C4A6E', border: '#BAE6FD', emoji: '🌊' },
  '2A': { primary: '#8B5CF6', dark: '#6D28D9', light: '#F5F3FF', text: '#4C1D95', border: '#DDD6FE', emoji: '🔮' },
  '2B': { primary: '#F59E0B', dark: '#B45309', light: '#FFFBEB', text: '#78350F', border: '#FDE68A', emoji: '☀️' },
  'R1-2': { primary: '#6366F1', dark: '#4338CA', light: '#EEF2FF', text: '#312E81', border: '#C7D2FE', emoji: '🏆' },
  '3A': { primary: '#EC4899', dark: '#BE185D', light: '#FDF2F8', text: '#831843', border: '#FBCFE8', emoji: '🎈' },
  '3B': { primary: '#14B8A6', dark: '#0F766E', light: '#F0FDFA', text: '#134E4A', border: '#99F6E4', emoji: '🚀' },
  'FOTOCOPIAS': { primary: '#F43F5E', dark: '#BE123C', light: '#FFF1F2', text: '#881337', border: '#FECDD3', emoji: '📄' },
}

const fallback = Object.values(themes)

export function unitTheme(code: string, index = 0): UnitTheme {
  return themes[code] ?? fallback[index % fallback.length]!
}
