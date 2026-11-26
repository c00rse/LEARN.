import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Appearance, useColorScheme } from 'react-native';

import {
  DEFAULT_ACCENT_COLOR,
  ThemePreference,
} from '@/constants/theme';
import {
  getAppSettings,
  saveAppSettings,
} from '@/utils/settingsStorage';

interface AppThemeContextValue {
  themePreference: ThemePreference;
  resolvedScheme: 'light' | 'dark';
  preferredSwiftUIScheme: 'light' | 'dark' | null;
  isDark: boolean;
  accentColor: string;
  setThemePreference: (theme: ThemePreference) => void;
  setAccentColor: (hex: string) => void;
}

const AppThemeContext = createContext<AppThemeContextValue>({
  themePreference: 'system',
  resolvedScheme: 'light',
  preferredSwiftUIScheme: null,
  isDark: false,
  accentColor: DEFAULT_ACCENT_COLOR,
  setThemePreference: () => {},
  setAccentColor: () => {},
});

// Globalny kontekst motywu i koloru akcentu synchronizowany z AsyncStorage oraz natywnym Appearance iOS.
export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themePreference, setThemePreferenceState] =
    useState<ThemePreference>('system');
  const [accentColor, setAccentColorState] = useState<string>(DEFAULT_ACCENT_COLOR);

  useEffect(() => {
    let mounted = true;
    getAppSettings().then((saved) => {
      if (!mounted) return;
      setThemePreferenceState(saved.theme);
      setAccentColorState(saved.accentColor);
      Appearance.setColorScheme(saved.theme === 'system' ? 'auto' : saved.theme);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setThemePreference = useCallback(
    (nextTheme: ThemePreference) => {
      setThemePreferenceState(nextTheme);
      Appearance.setColorScheme(nextTheme === 'system' ? 'auto' : nextTheme);
      saveAppSettings({ theme: nextTheme, accentColor }).catch(() => {});
    },
    [accentColor]
  );

  const setAccentColor = useCallback(
    (nextColor: string) => {
      setAccentColorState(nextColor);
      saveAppSettings({ theme: themePreference, accentColor: nextColor }).catch(
        () => {}
      );
    },
    [themePreference]
  );

  const resolvedScheme: 'light' | 'dark' =
    themePreference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themePreference;

  const preferredSwiftUIScheme: 'light' | 'dark' | null =
    themePreference === 'system' ? null : themePreference;

  const value = useMemo<AppThemeContextValue>(
    () => ({
      themePreference,
      resolvedScheme,
      preferredSwiftUIScheme,
      isDark: resolvedScheme === 'dark',
      accentColor,
      setThemePreference,
      setAccentColor,
    }),
    [
      themePreference,
      resolvedScheme,
      preferredSwiftUIScheme,
      accentColor,
      setThemePreference,
      setAccentColor,
    ]
  );

  return (
    <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeContextValue {
  return useContext(AppThemeContext);
}
