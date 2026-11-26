// Paleta motywów (jasny/ciemny) oraz zestaw 6 kolorów akcentu dostępnych w ustawieniach aplikacji.

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AccentColorOption {
  id: string;
  name: string;
  hex: string;
}

export const ACCENT_COLORS: readonly AccentColorOption[] = [
  { id: 'powder-blush', name: 'Powder blush', hex: '#E8A39C' },
  { id: 'tangerine-dream', name: 'Tangerine dream', hex: '#F1A37C' },
  { id: 'goldenrod', name: 'Goldenrod', hex: '#E0AD3B' },
  { id: 'muted-olive', name: 'Muted olive', hex: '#9ABE75' },
  { id: 'glaucous', name: 'Glaucous', hex: '#6984A5' },
  { id: 'jungle-teal', name: 'Jungle teal', hex: '#428366' },
  { id: 'vintage-berry', name: 'Vintage berry', hex: '#8D4B66' },
  { id: 'dusk-blue', name: 'Dusk blue', hex: '#344F70' },
  { id: 'pitch-black', name: 'Pitch black', hex: '#0F0A06' },
] as const;

export const DEFAULT_ACCENT_COLOR = ACCENT_COLORS[0].hex;

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
  },
} as const;
