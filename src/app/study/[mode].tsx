import {
  Button,
  Host,
  ProgressView,
  Spacer,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  font,
  foregroundStyle,
  padding,
  preferredColorScheme,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/context/app-theme';
import { StudyMode } from '@/modals/deck-view';
import FlashcardsMode from '@/study-modes/flashcards-mode';
import LearnMode from '@/study-modes/learn-mode';
import TestMode from '@/study-modes/test-mode';
import { Deck, getLocalDecks } from '@/utils/storage';

// Pełnoekranowy widok wybranego trybu nauki (Flashcards, Learn lub Test),
// odseparowany od BottomSheet, aby przypadkowe przeciągnięcie w dół nie zamykało sesji.
export default function StudyModeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, preferredSwiftUIScheme, accentColor } = useAppTheme();
  const { mode, deckId } = useLocalSearchParams<{
    mode?: string;
    deckId?: string;
  }>();

  const modalBgColor = isDark ? '#1C1C1E' : '#F2F2F7';

  const [deck, setDeck] = useState<Deck | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadDeck() {
      try {
        const decks = await getLocalDecks();
        const found = decks.find((d) => d.id === deckId) ?? null;
        if (mounted) {
          setDeck(found);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadDeck();

    return () => {
      mounted = false;
    };
  }, [deckId]);

  const handleBack = () => {
    router.back();
  };

  const handleStartLearn = () => {
    if (!deck) return;
    router.replace({
      pathname: '/study/[mode]',
      params: { mode: 'learn', deckId: deck.id },
    });
  };

  const handleStartTest = () => {
    if (!deck) return;
    router.replace({
      pathname: '/study/[mode]',
      params: { mode: 'test', deckId: deck.id },
    });
  };

  const validMode: StudyMode | null =
    mode === 'flashcards' || mode === 'learn' || mode === 'test' ? mode : null;

  if (loading) {
    return (
      <View
        style={[
          styles.screen,
          { backgroundColor: modalBgColor, paddingTop: insets.top },
        ]}>
        <Host style={styles.screen}>
          <VStack
            alignment="center"
            modifiers={[
              background(modalBgColor),
              preferredColorScheme(preferredSwiftUIScheme),
            ]}>
            <Spacer />
            <ProgressView />
            <Spacer />
          </VStack>
        </Host>
      </View>
    );
  }

  if (!deck || !validMode) {
    return (
      <View
        style={[
          styles.screen,
          { backgroundColor: modalBgColor, paddingTop: insets.top },
        ]}>
        <Host style={styles.screen}>
          <VStack
            spacing={16}
            alignment="center"
            modifiers={[
              padding({ horizontal: 24 }),
              background(modalBgColor),
              preferredColorScheme(preferredSwiftUIScheme),
            ]}>
            <Spacer />
            <Text modifiers={[font({ size: 20, weight: 'bold' })]}>
              Set not found
            </Text>
            <Text modifiers={[font({ size: 15 }), foregroundStyle('secondary')]}>
              This flashcard set could not be loaded.
            </Text>
            <Button
              modifiers={[buttonStyle('borderedProminent'), tint(accentColor)]}
              onPress={handleBack}>
              <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                Go Back
              </Text>
            </Button>
            <Spacer />
          </VStack>
        </Host>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: modalBgColor,
          paddingTop: insets.top,
        },
      ]}>
      {validMode === 'flashcards' ? (
        <FlashcardsMode
          deck={deck}
          onBack={handleBack}
          onDeckUpdated={setDeck}
          onStartLearn={handleStartLearn}
        />
      ) : (
        <Host
          colorScheme={preferredSwiftUIScheme ?? undefined}
          style={styles.screen}>
          {validMode === 'learn' ? (
            <LearnMode
              deck={deck}
              onBack={handleBack}
              onDeckUpdated={setDeck}
              onStartTest={handleStartTest}
            />
          ) : (
            <TestMode
              deck={deck}
              onBack={handleBack}
              onDeckUpdated={setDeck}
            />
          )}
        </Host>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
