import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AppThemeProvider, useAppTheme } from '@/context/app-theme';

// Ekran powitalny jest ukrywany ręcznie po zakończeniu animacji w AnimatedSplashOverlay.
SplashScreen.preventAutoHideAsync();

// Przekazuje aktywny motyw i kolor akcentu z AppThemeProvider do nawigacji Expo Routera.
function RootNavigator() {
  const { resolvedScheme, accentColor } = useAppTheme();
  const baseTheme = resolvedScheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: accentColor,
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}

export default function TabLayout() {
  return (
    <AppThemeProvider>
      <RootNavigator />
    </AppThemeProvider>
  );
}
