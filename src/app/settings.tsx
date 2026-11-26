import {
  Button,
  Host,
  HStack,
  Image,
  List,
  Picker,
  ScrollView,
  Section,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  disabled,
  font,
  foregroundStyle,
  listStyle,
  multilineTextAlignment,
  padding,
  pickerStyle,
  preferredColorScheme,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Alert } from 'react-native';

import { ACCENT_COLORS, ThemePreference } from '@/constants/theme';
import { useAppTheme } from '@/context/app-theme';
import { getGlobalProgressStats } from '@/services/deckService';
import {
  clearAllLocalDecks,
  Deck,
  getLocalDecks,
  resetAllLocalProgress,
  subscribeToDecksChanges,
} from '@/utils/storage';

// Ekran ustawień aplikacji: personalizacja (motyw i kolor akcentu), statystyki nauki oraz zarządzanie lokalnymi danymi.
export default function SettingsScreen() {
  const navigation = useNavigation();
  const {
    themePreference,
    preferredSwiftUIScheme,
    accentColor,
    setThemePreference,
    setAccentColor,
  } = useAppTheme();

  const [decks, setDecks] = useState<Deck[]>([]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: true,
      headerTitle: 'Settings',
      headerLargeTitle: true,
    });
  }, [navigation]);

  const loadDecks = useCallback(async () => {
    try {
      const savedDecks = await getLocalDecks();
      setDecks(savedDecks);
    } catch {
      // Ignorujemy pojedynczy błąd odczytu statystyk w tle
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDecks();
    }, [loadDecks])
  );

  useEffect(() => {
    return subscribeToDecksChanges(() => {
      loadDecks();
    });
  }, [loadDecks]);

  const { totalSets, totalCards, masteredCards, masteryPercent } =
    getGlobalProgressStats(decks);

  const selectedColorName =
    ACCENT_COLORS.find((c) => c.hex === accentColor)?.name ?? 'Blue';

  const handleResetProgress = () => {
    Alert.alert(
      'Reset Study Progress',
      'Czy na pewno chcesz wyzerować postęp nauki (statusy opanowania i pozycje fiszek) we wszystkich zestawach?',
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Resetuj',
          style: 'destructive',
          onPress: async () => {
            try {
              await resetAllLocalProgress();
              Alert.alert('Gotowe', 'Postęp nauki we wszystkich zestawach został wyzerowany.');
            } catch (error: any) {
              Alert.alert('Błąd', error.message || 'Nie udało się zresetować postępu.');
            }
          },
        },
      ]
    );
  };

  const handleClearAllDecks = () => {
    Alert.alert(
      'Delete All Local Sets',
      `Czy na pewno chcesz usunąć wszystkie lokalnie zapisane zestawy (${totalSets})? Tej operacji nie można cofnąć.`,
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń wszystko',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearAllLocalDecks();
              Alert.alert('Usunięto', 'Wszystkie lokalne zestawy zostały usunięte.');
            } catch (error: any) {
              Alert.alert('Błąd', error.message || 'Nie udało się usunąć zestawów.');
            }
          },
        },
      ]
    );
  };

  return (
    <Host style={{ flex: 1 }}>
      <VStack
        spacing={0}
        modifiers={[preferredColorScheme(preferredSwiftUIScheme)]}>
        <HStack modifiers={[padding({ horizontal: 20, top: 16, bottom: 16 })]}>
          <VStack alignment="leading" spacing={6}>
            <Text modifiers={[font({ size: 34, weight: 'bold' })]}>Settings</Text>
            <Text
              modifiers={[
                foregroundStyle('secondary'),
                font({ size: 15 }),
                multilineTextAlignment('leading'),
              ]}>
              Customize appearance and manage your local flashcard sets.
            </Text>
          </VStack>
          <Spacer />
        </HStack>

        <List modifiers={[listStyle('insetGrouped')]}>
          <Section title="Your Progress">
            <HStack spacing={12} alignment="center">
              <Image
                systemName="rectangle.stack.fill"
                color={accentColor}
                size={18}
              />
              <Text modifiers={[font({ size: 16 })]}>Local Sets</Text>
              <Spacer />
              <Text modifiers={[font({ size: 16, weight: 'semibold' }), foregroundStyle('secondary')]}>
                {String(totalSets)}
              </Text>
            </HStack>

            <HStack spacing={12} alignment="center">
              <Image
                systemName="square.on.square"
                color="#5E5CE6"
                size={18}
              />
              <Text modifiers={[font({ size: 16 })]}>Total Flashcards</Text>
              <Spacer />
              <Text modifiers={[font({ size: 16, weight: 'semibold' }), foregroundStyle('secondary')]}>
                {String(totalCards)}
              </Text>
            </HStack>

            <HStack spacing={12} alignment="center">
              <Image
                systemName="star.circle.fill"
                color="#30D158"
                size={18}
              />
              <Text modifiers={[font({ size: 16 })]}>Mastered</Text>
              <Spacer />
              <Text modifiers={[font({ size: 16, weight: 'semibold' }), foregroundStyle('#30D158')]}>
                {`${masteredCards} / ${totalCards} (${masteryPercent}%)`}
              </Text>
            </HStack>
          </Section>

          {/* Personalizacja wyglądu (motyw i kolor akcentu z haptic feedbackiem) */}
          <Section title="Customization">
            <VStack alignment="leading" spacing={10} modifiers={[padding({ vertical: 4 })]}>
              <HStack spacing={10} alignment="center">
                <Image
                  systemName="circle.lefthalf.filled"
                  color={accentColor}
                  size={18}
                />
                <Text modifiers={[font({ size: 16 })]}>Theme</Text>
                <Spacer />
              </HStack>

              <Picker
                selection={themePreference}
                onSelectionChange={(value) => {
                  const next = (value as ThemePreference) ?? 'system';
                  if (next !== themePreference) {
                    Haptics.selectionAsync().catch(() => {});
                    setThemePreference(next);
                  }
                }}
                modifiers={[pickerStyle('segmented')]}>
                <Text modifiers={[tag('system')]}>System</Text>
                <Text modifiers={[tag('light')]}>Light</Text>
                <Text modifiers={[tag('dark')]}>Dark</Text>
              </Picker>
            </VStack>

            <VStack alignment="leading" spacing={12} modifiers={[padding({ vertical: 6 })]}>
              <HStack spacing={10} alignment="center">
                <Image
                  systemName="paintpalette.fill"
                  color={accentColor}
                  size={18}
                />
                <Text modifiers={[font({ size: 16 })]}>Color</Text>
                <Spacer />
                <Text modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle(accentColor)]}>
                  {selectedColorName}
                </Text>
              </HStack>

              <ScrollView axes="horizontal" showsIndicators={false}>
                <HStack
                  spacing={14}
                  alignment="center"
                  modifiers={[padding({ vertical: 4, horizontal: 2 })]}>
                  {ACCENT_COLORS.map((option) => {
                    const isSelected = accentColor === option.hex;
                    return (
                      <Button
                        key={option.id}
                        modifiers={[buttonStyle('borderless')]}
                        onPress={() => {
                          if (option.hex !== accentColor) {
                            Haptics.impactAsync(
                              Haptics.ImpactFeedbackStyle.Light
                            ).catch(() => {});
                            setAccentColor(option.hex);
                          }
                        }}>
                        <ZStack alignment="center">
                          <Image
                            systemName="circle.fill"
                            color={option.hex}
                            size={34}
                          />
                          {isSelected ? (
                            <Image
                              systemName="circle"
                              color="#FFFFFF"
                              size={28}
                            />
                          ) : null}
                        </ZStack>
                      </Button>
                    );
                  })}
                </HStack>
              </ScrollView>
            </VStack>
          </Section>

          {/* Operacje resetu i czyszczenia lokalnych danych zabezpieczone potwierdzeniem Alert */}
          <Section title="Data Management">
            <Button
              modifiers={[buttonStyle('borderless'), disabled(totalSets === 0)]}
              onPress={handleResetProgress}>
              <HStack spacing={12} alignment="center">
                <Image
                  systemName="arrow.counterclockwise"
                  color={totalSets === 0 ? '#8E8E93' : '#FF9F0A'}
                  size={18}
                />
                <Text
                  modifiers={[
                    font({ size: 16 }),
                    foregroundStyle(totalSets === 0 ? 'secondary' : '#FF9F0A'),
                  ]}>
                  Reset All Study Progress
                </Text>
                <Spacer />
              </HStack>
            </Button>

            <Button
              modifiers={[buttonStyle('borderless'), disabled(totalSets === 0)]}
              onPress={handleClearAllDecks}>
              <HStack spacing={12} alignment="center">
                <Image
                  systemName="trash"
                  color={totalSets === 0 ? '#8E8E93' : '#FF3B30'}
                  size={18}
                />
                <Text
                  modifiers={[
                    font({ size: 16 }),
                    foregroundStyle(totalSets === 0 ? 'secondary' : '#FF3B30'),
                  ]}>
                  Delete All Local Sets
                </Text>
                <Spacer />
              </HStack>
            </Button>
          </Section>

          <Section title="About">
            <HStack spacing={12} alignment="center">
              <Text modifiers={[font({ size: 16 })]}>App</Text>
              <Spacer />
              <Text modifiers={[font({ size: 16 }), foregroundStyle('secondary')]}>
                Repeat.it
              </Text>
            </HStack>
            <HStack spacing={12} alignment="center">
              <Text modifiers={[font({ size: 16 })]}>Version</Text>
              <Spacer />
              <Text modifiers={[font({ size: 16 }), foregroundStyle('secondary')]}>
                1.0.0
              </Text>
            </HStack>
          </Section>
        </List>
      </VStack>
    </Host>
  );
}
