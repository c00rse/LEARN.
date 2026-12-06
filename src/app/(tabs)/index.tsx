import StudySetModal, { StudyMode } from '@/modals/deck-view';
import {
  DeckSortOption,
  filterAndSortDecks,
  getDeckMasteryStats,
} from '@/services/deckService';
import { CATEGORIES } from '@/utils/categories';
import { exportDeckToJSON } from '@/utils/fileTransfer';
import {
  BottomSheet,
  Button,
  ContextMenu,
  GlassEffectContainer,
  Group,
  Host,
  HStack,
  Image,
  List,
  Menu,
  Picker,
  ProgressView,
  Section,
  Spacer,
  SwipeActions,
  Text,
  TextField,
  useNativeState,
  VStack,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  listStyle,
  multilineTextAlignment,
  onGeometryChange,
  padding,
  pickerStyle,
  preferredColorScheme,
  presentationDetents,
  presentationDragIndicator,
  shapes,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/context/app-theme';
import {
  Deck,
  getLocalDecks,
  removeLocalDeck,
  subscribeToDecksChanges,
} from '@/utils/storage';

// Mostek dla SwiftUI TextField w pasku wyszukiwania; zmiana klucza rodzica czyści pole.
function SearchInput({
  placeholder,
  onTextChange,
}: {
  placeholder: string;
  onTextChange: (val: string) => void;
}) {
  const nativeText = useNativeState('');
  return (
    <TextField
      text={nativeText}
      placeholder={placeholder}
      onTextChange={onTextChange}
    />
  );
}

// Główny ekran aplikacji: wyświetla lokalnie zapisane zestawy fiszek, obsługuje wyszukiwanie,
// filtrowanie, sortowanie, eksport, bezpieczne usuwanie oraz uruchamianie nauki.
export default function LearnScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const { preferredSwiftUIScheme, accentColor } = useAppTheme();

  const [localDecks, setLocalDecks] = useState<Deck[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchKey, setSearchKey] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<DeckSortOption>('title_asc');
  const [loading, setLoading] = useState(true);

  const [selectedDeckForStudy, setSelectedDeckForStudy] = useState<Deck | null>(null);
  const swipeTrackerRef = useRef<Record<string, { restX: number; swiped: boolean }>>({});

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: true,
      headerTitle: 'Learn',
      headerLargeTitle: true,
    });
  }, [navigation]);

  const loadLocalData = useCallback(async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);
      const savedDecks = await getLocalDecks();
      setLocalDecks(savedDecks);
    } catch (error: any) {
      Alert.alert('Load Error', error.message || 'Failed to load downloaded sets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadLocalData(localDecks.length === 0);
    }, [loadLocalData])
  );

  // Odświeża listę od razu po utworzeniu zestawu z przycisku "+" w pasku zakładek lub resecie w Settings.
  useEffect(() => {
    return subscribeToDecksChanges(() => {
      loadLocalData(false);
    });
  }, [loadLocalData]);

  const filteredDecks = filterAndSortDecks(localDecks, {
    query: searchQuery,
    category: selectedCategory,
    sortBy,
  });

  const isFilterActive = selectedCategory !== null || sortBy !== 'title_asc';

  const handleClearSearch = () => {
    setSearchQuery('');
    setSearchKey((prev) => prev + 1);
  };

  // Wykrywa przesunięcie wiersza w lewo (ujawnienie SwipeActions) po zmianie współrzędnej X i wyzwala delikatny haptic.
  const handleRowGeometryChange = (deckId: string, x: number) => {
    const tracker = swipeTrackerRef.current[deckId];
    if (!tracker) {
      swipeTrackerRef.current[deckId] = { restX: x, swiped: false };
      return;
    }

    if (x > tracker.restX) {
      tracker.restX = x;
      tracker.swiped = false;
      return;
    }

    const dragOffset = tracker.restX - x;
    if (!tracker.swiped && dragOffset >= 24) {
      tracker.swiped = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } else if (tracker.swiped && dragOffset <= 6) {
      tracker.swiped = false;
    }
  };

  // Potwierdzenie usunięcia chroni przed przypadkową utratą fiszek i postępu nauki.
  // Używamy SwipeActions zamiast List.ForEach.onDelete, ponieważ natywne .onDelete w SwiftUI
  // usuwa wiersz wizualnie od razu przed potwierdzeniem w Alercie, co po kliknięciu Cancel rozsynchronizowuje listę i crashuje aplikację.
  const handleDeleteDeck = (deck: Deck) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    const cardsCount = deck.cards.length;
    const cardLabel = cardsCount === 1 ? 'card' : 'cards';

    Alert.alert(
      'Delete Set',
      `Are you sure you want to delete the set "${deck.title}" (${cardsCount} ${cardLabel}) along with all study progress?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setLocalDecks((prev) => prev.filter((d) => d.id !== deck.id));
              delete swipeTrackerRef.current[deck.id];
              await removeLocalDeck(deck.id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                () => {}
              );
            } catch (error: any) {
              Alert.alert(
                'Delete Error',
                error.message || 'Failed to delete the set.'
              );
              loadLocalData(false);
            }
          },
        },
      ]
    );
  };

  const handleExportDeck = async (deck: Deck) => {
    try {
      await exportDeckToJSON(deck);
    } catch (error: any) {
      Alert.alert(
        'Export Error',
        error.message || 'Failed to export the set.'
      );
    }
  };

  const renderDeckRow = (item: Deck) => {
    const stats = getDeckMasteryStats(item);

    return (
      <SwipeActions key={item.id}>
        <ContextMenu>
          <ContextMenu.Items>
            <Button
              label="Export to JSON"
              systemImage="square.and.arrow.up"
              onPress={() => handleExportDeck(item)}
            />
            <Button
              label="Delete Set"
              systemImage="trash"
              role="destructive"
              onPress={() => handleDeleteDeck(item)}
            />
          </ContextMenu.Items>

          <ContextMenu.Trigger>
            <Button
              modifiers={[buttonStyle('plain')]}
              onPress={() => setSelectedDeckForStudy(item)}>
              <HStack
                spacing={12}
                alignment="center"
                modifiers={[
                  contentShape(shapes.rectangle()),
                  onGeometryChange((frame) => handleRowGeometryChange(item.id, frame.x)),
                ]}>
                <VStack alignment="leading" spacing={4}>
                  <Text
                    modifiers={[
                      font({ weight: 'semibold', size: 17 }),
                      foregroundStyle('primary'),
                    ]}>
                    {item.title}
                  </Text>
                  <Text modifiers={[font({ size: 13 }), foregroundStyle('secondary')]}>
                    {`${item.category} • ${stats.totalCards} cards • ${stats.percentage}% learned`}
                  </Text>
                </VStack>

                <Spacer />

                <Image systemName="play.circle.fill" color={accentColor} size={30} />
              </HStack>
            </Button>
          </ContextMenu.Trigger>
        </ContextMenu>

        <SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
          <Button
            label="Delete"
            systemImage="trash"
            modifiers={[tint('#FF3B30')]}
            onPress={() => handleDeleteDeck(item)}
          />
        </SwipeActions.Actions>
      </SwipeActions>
    );
  };

  const sectionTitle = loading
    ? 'Downloaded sets'
    : selectedCategory
      ? `${selectedCategory} • ${filteredDecks.length}`
      : `Downloaded sets: ${filteredDecks.length}`;

  const handleSelectStudyMode = (mode: StudyMode, deck: Deck) => {
    setSelectedDeckForStudy(null);
    // Krótkie opóźnienie pozwala na rozpoczęcie zamykania BottomSheet przed wypchnięciem pełnoekranowego ekranu na stos.
    setTimeout(() => {
      router.push({
        pathname: '/study/[mode]',
        params: { mode, deckId: deck.id },
      });
    }, 150);
  };

  return (
    <View style={styles.screen}>
      <Host style={{ flex: 1 }}>
        <VStack
          spacing={0}
          modifiers={[preferredColorScheme(preferredSwiftUIScheme)]}>
          <HStack modifiers={[padding({ horizontal: 20, top: 16, bottom: 16 })]}>
            <VStack alignment="leading" spacing={6}>
              <Text modifiers={[font({ size: 34, weight: 'bold' })]}>
                Learn
              </Text>
              <Text
                modifiers={[
                  foregroundStyle('secondary'),
                  font({ size: 15 }),
                  multilineTextAlignment('leading'),
                ]}>
                {'Here you can find your flashcards sets.\nHave fun learning!'}
              </Text>
            </VStack>
            <Spacer />
          </HStack>

          {/* Pasek wyszukiwania Liquid Glass + menu sortowania i filtrowania po kategorii */}
          <GlassEffectContainer spacing={10}>
            <HStack
              spacing={10}
              alignment="center"
              modifiers={[padding({ horizontal: 20, bottom: 12 })]}>
              <HStack
                spacing={8}
                alignment="center"
                modifiers={[
                  padding({ horizontal: 14, vertical: 11 }),
                  glassEffect({
                    glass: { variant: 'regular', interactive: true },
                    shape: 'capsule',
                  }),
                ]}>
                <Image systemName="magnifyingglass" color="#8E8E93" size={16} />
                <SearchInput
                  key={`learn_search_${searchKey}`}
                  placeholder="Search your sets..."
                  onTextChange={setSearchQuery}
                />
                {searchQuery.length > 0 ? (
                  <Button
                    modifiers={[buttonStyle('borderless')]}
                    onPress={handleClearSearch}>
                    <Image systemName="xmark.circle.fill" color="#8E8E93" size={16} />
                  </Button>
                ) : null}
              </HStack>

              <Menu
                label={
                  <HStack
                    alignment="center"
                    modifiers={[
                      frame({ width: 44, height: 44, alignment: 'center' }),
                      glassEffect({
                        glass: {
                          variant: 'regular',
                          interactive: true,
                          ...(isFilterActive ? { tint: accentColor } : {}),
                        },
                        shape: 'circle',
                      }),
                    ]}>
                    <Image
                      systemName={'line.3.horizontal.decrease'}
                      color={isFilterActive ? '#FFFFFF' : '#8E8E93'}
                      size={22}
                    />
                  </HStack>
                }>
                <Section title="Sort by">
                  <Picker
                    selection={sortBy}
                    onSelectionChange={(value) =>
                      setSortBy((value as DeckSortOption) ?? 'title_asc')
                    }
                    modifiers={[pickerStyle('inline')]}>
                    <Text modifiers={[tag('title_asc')]}>Name (A–Z)</Text>
                    <Text modifiers={[tag('title_desc')]}>Name (Z–A)</Text>
                    <Text modifiers={[tag('cards_desc')]}>Most cards</Text>
                    <Text modifiers={[tag('cards_asc')]}>Fewest cards</Text>
                    <Text modifiers={[tag('mastery_desc')]}>Progress (High–Low)</Text>
                  </Picker>
                </Section>

                <Section title="Category">
                  <Picker
                    selection={selectedCategory ?? ''}
                    onSelectionChange={(value) => {
                      const next = String(value ?? '');
                      setSelectedCategory(next === '' ? null : next);
                    }}
                    modifiers={[pickerStyle('inline')]}>
                    <Text modifiers={[tag('')]}>All Categories</Text>
                    {CATEGORIES.map((category) => (
                      <Text key={category} modifiers={[tag(category)]}>
                        {category}
                      </Text>
                    ))}
                  </Picker>
                </Section>
              </Menu>
            </HStack>
          </GlassEffectContainer>

          <List modifiers={[listStyle('insetGrouped')]}>
            <Section title={sectionTitle}>
              {loading ? (
                <HStack alignment="center" modifiers={[padding({ vertical: 20 })]}>
                  <Spacer />
                  <ProgressView />
                  <Spacer />
                </HStack>
              ) : localDecks.length === 0 ? (
                <Text
                  modifiers={[
                    foregroundStyle('secondary'),
                    multilineTextAlignment('center'),
                    padding({ vertical: 12 }),
                  ]}>
                  No sets downloaded yet. Go to explore page and choose a set to learn!
                </Text>
              ) : filteredDecks.length === 0 ? (
                <Text modifiers={[foregroundStyle('secondary')]}>
                  No matching sets found
                </Text>
              ) : (
                filteredDecks.map(renderDeckRow)
              )}
            </Section>
          </List>

          {/* Natywny BottomSheet wyświetlający szczegóły zestawu oraz wszystkie tryby nauki */}
          <BottomSheet
            isPresented={selectedDeckForStudy !== null}
            onIsPresentedChange={(presented) => {
              if (!presented) setSelectedDeckForStudy(null);
            }}>
            <Group
              modifiers={[
                presentationDetents(['large']),
                presentationDragIndicator('visible'),
              ]}>
              <StudySetModal
                deck={selectedDeckForStudy}
                onClose={() => setSelectedDeckForStudy(null)}
                onSelectMode={handleSelectStudyMode}
                onDeckUpdated={(updatedDeck: Deck) => {
                  setLocalDecks((prev) =>
                    prev.map((d) => (d.id === updatedDeck.id ? updatedDeck : d))
                  );
                }}
              />
            </Group>
          </BottomSheet>
        </VStack>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
