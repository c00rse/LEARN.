import {
  Button,
  GlassEffectContainer,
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
  disabled,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  listRowInsets,
  listStyle,
  multilineTextAlignment,
  padding,
  pickerStyle,
  preferredColorScheme,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useState } from 'react';
import { Alert } from 'react-native';

import { CategoryFlag } from '@/components/category-flag';
import { useAppTheme } from '@/context/app-theme';

import { CATEGORIES } from '@/utils/categories';
import { getSetsFromDB } from '@/utils/getDataDB';
import { Deck, getDownloadedDeckIds, saveDeckLocally } from '@/utils/storage';
import { DeckSortOption, filterAndSortDecks } from '@/services/deckService';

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

// Ekran przeglądania i pobierania publicznych zestawów z bazy Firestore.
export default function ExploreScreen() {
  const navigation = useNavigation();
  const { preferredSwiftUIScheme, accentColor } = useAppTheme();

  const [decks, setDecks] = useState<Deck[]>([]);
  const [downloadedIds, setDownloadedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchKey, setSearchKey] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<DeckSortOption>('title_asc');
  const [loading, setLoading] = useState(true);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: true,
      headerTitle: 'Explore',
      headerLargeTitle: true,
    });
  }, [navigation]);

  // Odświeżanie listy z bazy i lokalnych ID przy powrocie na ekran (np. po dodaniu nowego zestawu)
  useFocusEffect(
    useCallback(() => {
      async function loadAllData() {
        try {
          if (decks.length === 0) setLoading(true);
          const [cloudDecks, localIds] = await Promise.all([
            getSetsFromDB(),
            getDownloadedDeckIds(),
          ]);
          setDecks(cloudDecks);
          setDownloadedIds(localIds);
        } catch (error: any) {
          Alert.alert('Load Error', error.message || 'Failed to load sets.');
        } finally {
          setLoading(false);
        }
      }

      loadAllData();
    }, [])
  );

  // Zapisuje wybrany zestaw z Firestore lokalnie i oznacza go jako pobrany na liście.
  const handleDownload = async (deck: Deck) => {
    try {
      await saveDeckLocally(deck);
      setDownloadedIds((prev) => [...prev, deck.id]);
      Alert.alert('Success', `Set "${deck.title}" downloaded successfully!`);
    } catch (error: any) {
      Alert.alert('Save Error', error.message || 'Failed to save the set.');
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setSearchKey((prev) => prev + 1);
  };

  const filteredDecks = filterAndSortDecks(decks, {
    query: searchQuery,
    category: selectedCategory,
    sortBy,
  });

  const isFilterActive = selectedCategory !== null || sortBy !== 'title_asc';

  const sectionTitle = loading
    ? selectedCategory ?? 'Available sets'
    : selectedCategory
      ? `${selectedCategory} • ${filteredDecks.length}`
      : `Available sets: ${filteredDecks.length}`;

  return (
    <Host style={{ flex: 1 }}>
      <VStack
        spacing={0}
        modifiers={[preferredColorScheme(preferredSwiftUIScheme)]}>
        <HStack modifiers={[padding({ horizontal: 20, top: 16, bottom: 16 })]}>
          <VStack alignment="leading" spacing={6}>
            <Text modifiers={[font({ size: 34, weight: 'bold' })]}>
              Explore
            </Text>
            <Text
              modifiers={[
                foregroundStyle('secondary'),
                font({ size: 15 }),
                multilineTextAlignment('leading'),
              ]}>
              {'Looking for new words to learn?\nHere you can download anything you find interesting, or create and share your own set!'}
            </Text>
          </VStack>
          <Spacer />
        </HStack>

        {/* Wyszukiwarka (po nazwie i kategorii) + przycisk filtra kategorii w natywnym Liquid Glass */}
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
                key={`explore_search_${searchKey}`}
                placeholder="Search by title..."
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
            ) : filteredDecks.length === 0 ? (
              <Text modifiers={[foregroundStyle('secondary')]}>
                No matching decks found
              </Text>
            ) : (
              filteredDecks.map((item) => {
                const isDownloaded = downloadedIds.includes(item.id);

                return (
                  <HStack
                    key={item.id}
                    spacing={12}
                    alignment="center"
                    modifiers={[
                      listRowInsets({ top: 10, bottom: 10, leading: 14, trailing: 16 }),
                    ]}>
                    <CategoryFlag
                      category={item.category}
                      accentColor={accentColor}
                    />

                    <VStack alignment="leading" spacing={4}>
                      <Text modifiers={[font({ weight: 'semibold', size: 17 })]}>
                        {item.title}
                      </Text>
                      <Text modifiers={[font({ size: 13 }), foregroundStyle('secondary')]}>
                        {`${item.category} • ${item.cards.length} ${item.cards.length === 1 ? 'card' : 'cards'}`}
                      </Text>
                      {item.description ? (
                        <Text
                          modifiers={[
                            font({ size: 13 }),
                            foregroundStyle('secondary'),
                            lineLimit(2),
                          ]}>
                          {item.description}
                        </Text>
                      ) : null}
                    </VStack>

                    <Spacer />

                    <Button
                      modifiers={[
                        buttonStyle('borderless'),
                        disabled(isDownloaded),
                      ]}
                      onPress={() => handleDownload(item)}>
                      <Image
                        systemName={
                          isDownloaded
                            ? 'checkmark.circle.fill'
                            : 'arrow.down.circle.fill'
                        }
                        color={isDownloaded ? '#34C759' : accentColor}
                        size={24}
                      />
                    </Button>
                  </HStack>
                );
              })
            )}
          </Section>
        </List>
      </VStack>
    </Host>
  );
}
