import StudySetModal from '@/modals/deck-view';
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
  Text,
  TextField,
  useNativeState,
  VStack,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  listStyle,
  multilineTextAlignment,
  padding,
  pickerStyle,
  preferredColorScheme,
  presentationDetents,
  presentationDragIndicator,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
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
  const { preferredSwiftUIScheme, accentColor } = useAppTheme();

  const [localDecks, setLocalDecks] = useState<Deck[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchKey, setSearchKey] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<DeckSortOption>('title_asc');
  const [loading, setLoading] = useState(true);

  const [selectedDeckForStudy, setSelectedDeckForStudy] = useState<Deck | null>(null);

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
      Alert.alert('Błąd odczytu', error.message || 'Nie udało się wczytać pobranych zestawów.');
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

  // Potwierdzenie usunięcia chroni przed przypadkową utratą fiszek i postępu nauki.
  const handleDelete = (indices: number[]) => {
    const decksToDelete = indices
      .map((index) => filteredDecks[index])
      .filter((deck): deck is Deck => Boolean(deck));

    if (decksToDelete.length === 0) return;

    const totalCardsCount = decksToDelete.reduce((sum, d) => sum + d.cards.length, 0);
    const targetDescription =
      decksToDelete.length === 1
        ? `zestaw "${decksToDelete[0].title}" (${totalCardsCount} fiszek)`
        : `${decksToDelete.length} zestawy (${totalCardsCount} fiszek)`;

    Alert.alert(
      'Usuń zestaw',
      `Czy na pewno chcesz usunąć ${targetDescription} wraz z całym postępem nauki?`,
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń',
          style: 'destructive',
          onPress: async () => {
            try {
              const idsToDelete = decksToDelete.map((d) => d.id);
              setLocalDecks((prev) =>
                prev.filter((deck) => !idsToDelete.includes(deck.id))
              );
              for (const id of idsToDelete) {
                await removeLocalDeck(id);
              }
            } catch (error: any) {
              Alert.alert(
                'Błąd usuwania',
                error.message || 'Nie udało się usunąć zestawu.'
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
        'Błąd eksportu',
        error.message || 'Nie udało się wyeksportować zestawu.'
      );
    }
  };

  const renderDeckRow = ({ item }: { item: Deck }) => {
    const stats = getDeckMasteryStats(item);

    return (
      <ContextMenu>
        <ContextMenu.Items>
          <Button
            label="Export to JSON"
            systemImage="square.and.arrow.up"
            onPress={() => handleExportDeck(item)}
          />
        </ContextMenu.Items>

        <ContextMenu.Trigger>
          <HStack spacing={12} alignment="center">
            <VStack alignment="leading" spacing={4}>
              <Text modifiers={[font({ weight: 'semibold', size: 17 })]}>
                {item.title}
              </Text>
              <Text modifiers={[font({ size: 13 }), foregroundStyle('secondary')]}>
                {`${item.category} • ${stats.totalCards} cards • ${stats.percentage}% mastered`}
              </Text>
            </VStack>

            <Spacer />

            <Button
              modifiers={[buttonStyle('borderless')]}
              onPress={() => setSelectedDeckForStudy(item)}>
              <Image systemName="play.circle.fill" color={accentColor} size={30} />
            </Button>
          </HStack>
        </ContextMenu.Trigger>
      </ContextMenu>
    );
  };

  const sectionTitle = loading
    ? 'Downloaded sets'
    : selectedCategory
      ? `${selectedCategory} • ${filteredDecks.length}`
      : `Downloaded sets: ${filteredDecks.length}`;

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
                <List.ForEach
                  data={filteredDecks}
                  keyExtractor={(item) => item.id}
                  onDelete={handleDelete}>
                  {renderDeckRow}
                </List.ForEach>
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
                // Aktualizujemy tylko listę localDecks (bez zmiany referencji selectedDeckForStudy),
                // aby nie resetować aktywnego trybu nauki w trakcie sesji.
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
