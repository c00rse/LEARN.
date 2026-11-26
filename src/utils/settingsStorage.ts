import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  ACCENT_COLORS,
  DEFAULT_ACCENT_COLOR,
  ThemePreference,
} from '@/constants/theme';

// Trwałe przechowywanie ustawień personalizacji (motyw i kolor akcentu) w AsyncStorage.
export interface AppSettings {
  theme: ThemePreference;
  accentColor: string;
}

const APP_SETTINGS_KEY = '@repeatit_app_settings';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'system',
  accentColor: DEFAULT_ACCENT_COLOR,
};

function isValidTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function isValidAccentColor(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    ACCENT_COLORS.some((option) => option.hex === value)
  );
}

export async function getAppSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(APP_SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;

    const parsed = JSON.parse(raw);
    return {
      theme: isValidTheme(parsed?.theme) ? parsed.theme : DEFAULT_APP_SETTINGS.theme,
      accentColor: isValidAccentColor(parsed?.accentColor)
        ? parsed.accentColor
        : DEFAULT_APP_SETTINGS.accentColor,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(settings));
}
