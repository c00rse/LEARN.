import React, { useState } from 'react';
import { Alert } from 'react-native';
import {
  List,
  Section,
  VStack,
  HStack,
  ZStack,
  Text,
  TextField,
  Button,
  Image,
  Picker,
  Toggle,
  Spacer,
  ProgressView,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  listStyle,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  buttonStyle,
  padding,
  background,
  pickerStyle,
  preferredColorScheme,
  tag,
} from '@expo/ui/swift-ui/modifiers';

import { useAppTheme } from '@/context/app-theme';
import {
  createCardId,
  generateLocalDeckId,
  normalizeCategoryName,
  validateDeckInput,
  validateFlashcardInput,
} from '@/services/deckService';
import { clampFlashcardIndex } from '@/services/studyService';
import { CATEGORIES } from '@/utils/categories';
import { Flashcard, saveDeckLocally, updateLocalDeck, Deck } from '@/utils/storage';
import { createSetInDB } from '@/utils/getDataDB';
import { importDeckFromJSON } from '@/utils/fileTransfer';

// Mostek dla SwiftUI TextField: inicjalizuje natywny stan przy montowaniu,
// więc programowa zmiana wartości z zewnątrz wymaga zmiany klucza (key) rodzica.
function SyncedTextField({
  initialText = '',
  placeholder,
  onTextChange,
}: {
  initialText?: string;
  placeholder: string;
  onTextChange: (val: string) => void;
}) {
  const nativeText = useNativeState(initialText);
  return (
    <TextField
      text={nativeText}
      placeholder={placeholder}
      onTextChange={onTextChange}
    />
  );
}

interface CreateSetModalProps {
  onClose: () => void;
  initialDeck?: Deck;
  onSaved?: (updatedDeck: Deck) => void;
}

// Natywna zawartość SwiftUI BottomSheet do tworzenia nowego zestawu lub edycji istniejącego (`initialDeck`).
export default function CreateSetModal({
  onClose,
  initialDeck,
  onSaved,
}: CreateSetModalProps) {
  const isEditMode = Boolean(initialDeck);
  const { isDark, preferredSwiftUIScheme, accentColor } = useAppTheme();

  const modalBgColor = isDark ? '#1C1C1E' : '#F2F2F7';
  const textColor = isDark ? '#FFFFFF' : '#000000';

  const [title, setTitle] = useState(initialDeck?.title ?? '');
  const [category, setCategory] = useState(initialDeck?.category ?? '');
  const [description, setDescription] = useState(initialDeck?.description ?? '');
  const [shareOnline, setShareOnline] = useState(false);

  const [term, setTerm] = useState('');
  const [definition, setDefinition] = useState('');
  const [inputKey, setInputKey] = useState(0);
  const [detailsKey, setDetailsKey] = useState(0);

  const [cards, setCards] = useState<Flashcard[]>(() =>
    initialDeck
      ? initialDeck.cards.map((card, index) => ({
          ...card,
          id: card.id ?? `card_${index}_${Date.now()}`,
        }))
      : []
  );
  const [saving, setSaving] = useState(false);

  // Wczytuje dane z pliku JSON, dopasowuje kategorię do listy CATEGORIES i dopisuje fiszki do formularza.
  const handleImportJSON = async () => {
    try {
      const importedData = await importDeckFromJSON();
      if (!importedData) return;

      if (importedData.title) setTitle(importedData.title);
      if (importedData.category) {
        setCategory(normalizeCategoryName(importedData.category));
      }
      if (importedData.description) setDescription(importedData.description);

      // Odświeżamy klucz sekcji Set Details, aby SyncedTextField zainicjował useNativeState z wczytanym tekstem
      if (importedData.title || importedData.category || importedData.description) {
        setDetailsKey((prev) => prev + 1);
      }

      setCards((prev) => [...prev, ...importedData.cards]);

      Alert.alert(
        'Zaimportowano!',
        `Wczytano ${importedData.cards.length} fiszek z pliku JSON.`
      );
    } catch (error: any) {
      Alert.alert(
        'Błąd importu',
        error.message || 'Nie udało się odczytać pliku JSON.'
      );
    }
  };

  const handleAddCard = () => {
    const validation = validateFlashcardInput(term, definition, cards);
    if (!validation.valid) {
      Alert.alert(
        validation.title ?? 'Uwaga',
        validation.message ?? 'Sprawdź poprawność fiszki.'
      );
      return;
    }

    const newCard: Flashcard = {
      id: createCardId(),
      term: term.trim(),
      definition: definition.trim(),
    };

    setCards((prev) => [...prev, newCard]);
    setTerm('');
    setDefinition('');
    setInputKey((prev) => prev + 1);
  };

  const handleUpdateCard = (
    id: string,
    field: 'term' | 'definition',
    value: string
  ) => {
    setCards((prev) =>
      prev.map((card) => (card.id === id ? { ...card, [field]: value } : card))
    );
  };

  const handleRemoveCard = (id: string | undefined) => {
    setCards((prev) => prev.filter((card) => card.id !== id));
  };

  // Zapisuje nowy zestaw lub aktualizuje istniejący (dołączając ewentualnie niewysłaną fiszkę z formularza)
  // i opcjonalnie publikuje go w Firestore.
  const handleSaveSet = async () => {
    const hasPartialDraft =
      (term.trim().length > 0 && definition.trim().length === 0) ||
      (term.trim().length === 0 && definition.trim().length > 0);

    if (hasPartialDraft) {
      Alert.alert(
        'Niepełna nowa fiszka',
        'Uzupełnij oba pola nowej fiszki ("Term" i "Definition") albo wyczyść niepełne pole przed zapisem.'
      );
      return;
    }

    const finalCards = [...cards];
    if (term.trim() && definition.trim()) {
      finalCards.push({
        id: createCardId(),
        term: term.trim(),
        definition: definition.trim(),
      });
    }

    const validation = validateDeckInput({
      title,
      category,
      description,
      cards: finalCards,
    });

    if (!validation.valid) {
      Alert.alert(
        validation.title ?? 'Błąd walidacji',
        validation.message ?? 'Popraw błędne pola przed zapisaniem zestawu.'
      );
      return;
    }

    const cleanedCards = finalCards.map((card) => ({
      ...card,
      term: card.term.trim(),
      definition: card.definition.trim(),
    }));

    try {
      setSaving(true);

      const deckData: Omit<Deck, 'id'> = {
        title: title.trim(),
        category: category.trim(),
        description: description.trim(),
        cards: cleanedCards,
      };

      let finalDeck: Deck;

      if (initialDeck) {
        if (shareOnline) {
          await createSetInDB(deckData);
        }

        const nextFlashcardsIndex =
          initialDeck.flashcardsIndex !== undefined
            ? clampFlashcardIndex(initialDeck.flashcardsIndex, cleanedCards.length)
            : undefined;

        finalDeck = {
          ...initialDeck,
          ...deckData,
          ...(nextFlashcardsIndex !== undefined
            ? { flashcardsIndex: nextFlashcardsIndex }
            : {}),
        };

        await updateLocalDeck(finalDeck);
      } else {
        finalDeck = {
          id: generateLocalDeckId(title),
          ...deckData,
        };

        if (shareOnline) {
          const cloudId = await createSetInDB(deckData);
          finalDeck = {
            id: cloudId,
            ...deckData,
          };
        }

        await saveDeckLocally(finalDeck);
      }

      const handleDone = () => {
        if (onSaved) {
          onSaved(finalDeck);
        } else {
          onClose();
        }
      };

      Alert.alert(
        'Sukces',
        isEditMode
          ? shareOnline
            ? 'Zapisano zmiany i opublikowano zestaw w bazie online!'
            : 'Zapisano zmiany w zestawie!'
          : shareOnline
            ? 'Zestaw zapisano w telefonie i opublikowano w bazie online!'
            : 'Zestaw zapisano w pamięci telefonu!',
        [{ text: 'OK', onPress: handleDone }]
      );
    } catch (error: any) {
      Alert.alert('Błąd zapisu', error.message || 'Nie udało się zapisać zestawu.');
    } finally {
      setSaving(false);
    }
  };

  // Jeśli edytowany zestaw ma kategorię spoza `CATEGORIES`, zachowujemy ją na liście opcji Pickera.
  const availableCategories: string[] =
    category && !CATEGORIES.some((c) => c === category)
      ? [category, ...CATEGORIES]
      : [...CATEGORIES];

  const hasValidCards =
    cards.length > 0 || (term.trim().length > 0 && definition.trim().length > 0);
  const isSaveIncomplete = !title.trim() || !category.trim() || !hasValidCards;

  return (
    <ZStack
      modifiers={[
        background(modalBgColor),
        preferredColorScheme(preferredSwiftUIScheme),
      ]}>
      {saving ? (
        <VStack>
          <Spacer />
          <HStack alignment="center">
            <Spacer />
            <VStack spacing={12} alignment="center">
              <ProgressView />
              <Text modifiers={[foregroundStyle('secondary')]}>
                Zapisywanie zestawu...
              </Text>
            </VStack>
            <Spacer />
          </HStack>
          <Spacer />
        </VStack>
      ) : (
        <>
          <VStack spacing={0}>
            <ZStack
              alignment="center"
              modifiers={[
                background(modalBgColor),
                padding({ horizontal: 20, top: 20, bottom: 12 }),
              ]}>
              <HStack alignment="center">
                <Button modifiers={[buttonStyle('borderless')]} onPress={onClose}>
                  <HStack
                    alignment="center"
                    modifiers={[
                      frame({ width: 38, height: 38, alignment: 'center' }),
                      glassEffect({
                        glass: { variant: 'regular', interactive: true },
                        shape: 'circle',
                      }),
                    ]}>
                    <Image systemName="xmark" color={textColor} size={15} />
                  </HStack>
                </Button>
                <Spacer />
              </HStack>

              <Text modifiers={[font({ size: 17, weight: 'bold' })]}>
                {isEditMode ? 'Edit Set' : 'Create Set'}
              </Text>
            </ZStack>

            <List modifiers={[listStyle('insetGrouped')]}>
              <Section>
                <Button
                  modifiers={[buttonStyle('borderless')]}
                  onPress={handleImportJSON}>
                  <HStack spacing={10} alignment="center">
                    <Image systemName="square.and.arrow.down" color={accentColor} size={20} />
                    <VStack alignment="leading" spacing={2}>
                      <Text modifiers={[font({ size: 16, weight: 'semibold' }), foregroundStyle(accentColor)]}>
                        Import from JSON file
                      </Text>
                      <Text modifiers={[font({ size: 12 }), foregroundStyle('secondary')]}>
                        Load set details and flashcards from device storage
                      </Text>
                    </VStack>
                  </HStack>
                </Button>
              </Section>

              <Section key={`details_section_${detailsKey}`} title="Set Details">
                <SyncedTextField
                  initialText={title}
                  placeholder="Title (e.g. Spanish Basics)"
                  onTextChange={setTitle}
                />
                <Picker
                  label="Category"
                  selection={category}
                  onSelectionChange={(value) => setCategory(String(value ?? ''))}
                  modifiers={[pickerStyle('menu')]}>
                  <Text modifiers={[tag('')]}>Select category...</Text>
                  {availableCategories.map((cat) => (
                    <Text key={cat} modifiers={[tag(cat)]}>
                      {cat}
                    </Text>
                  ))}
                </Picker>
                <SyncedTextField
                  initialText={description}
                  placeholder="Description (optional)"
                  onTextChange={setDescription}
                />
                <VStack alignment="leading" spacing={6}>
                  <Toggle
                    label="Dodaj również do bazy danych online"
                    isOn={shareOnline}
                    onIsOnChange={setShareOnline}
                  />
                  <Text modifiers={[font({ size: 12 }), foregroundStyle('secondary')]}>
                    {shareOnline
                      ? 'Ten zestaw zostanie zapisany w telefonie oraz udostępniony innym w zakładce Explore.'
                      : 'Ten zestaw zostanie zapisany wyłącznie lokalnie w pamięci Twojego telefonu.'}
                  </Text>
                </VStack>
              </Section>

              {cards.map((card, index) => (
                <Section
                  key={card.id ?? String(index)}
                  title={index === 0 ? `Flashcards: ${cards.length}` : undefined}>
                  <List.ForEach
                    data={[card]}
                    keyExtractor={(item) => item.id ?? String(index)}
                    onDelete={() => handleRemoveCard(card.id)}>
                    {({ item }) => (
                      <VStack alignment="leading" spacing={8} modifiers={[padding({ vertical: 4 })]}>
                        <Text modifiers={[font({ size: 10 }), foregroundStyle('secondary')]}>
                          {`Card #${index + 1}`}
                        </Text>

                        <HStack spacing={8} alignment="center">
                          <Text modifiers={[foregroundStyle('secondary'), font({ size: 14 })]}>
                            Term:
                          </Text>
                          <SyncedTextField
                            initialText={item.term}
                            placeholder="Term"
                            onTextChange={(val) => handleUpdateCard(item.id, 'term', val)}
                          />
                        </HStack>

                        <HStack spacing={8} alignment="center">
                          <Text modifiers={[foregroundStyle('secondary'), font({ size: 14 })]}>
                            Definition:
                          </Text>
                          <SyncedTextField
                            initialText={item.definition}
                            placeholder="Definition"
                            onTextChange={(val) =>
                              handleUpdateCard(item.id, 'definition', val)
                            }
                          />
                        </HStack>
                      </VStack>
                    )}
                  </List.ForEach>
                </Section>
              ))}

              <Section
                key={`new_card_section_${inputKey}`}
                title={cards.length === 0 ? 'Flashcards: 0' : undefined}>
                <SyncedTextField
                  placeholder="Term"
                  onTextChange={setTerm}
                />
                <SyncedTextField
                  placeholder="Definition"
                  onTextChange={setDefinition}
                />
                <Button
                  modifiers={[buttonStyle('borderless')]}
                  onPress={handleAddCard}>
                  <HStack spacing={8} alignment="center">
                    <Image systemName="plus.circle.fill" color={accentColor} />
                    <Text
                      modifiers={[
                        font({ weight: 'semibold' }),
                        foregroundStyle(accentColor),
                      ]}>
                      Add Flashcard
                    </Text>
                  </HStack>
                </Button>
              </Section>

              {/* Odstęp dolny, aby pływający przycisk zapisu nie zasłaniał ostatniej sekcji */}
              <Section><Text /></Section>
            </List>
          </VStack>

          <VStack>
            <Spacer />
            <HStack alignment="center" modifiers={[padding({ bottom: 24 })]}>
              <Button
                modifiers={[buttonStyle('borderless')]}
                onPress={handleSaveSet}>
                <HStack
                  spacing={8}
                  alignment="center"
                  modifiers={[
                    padding({ horizontal: 24, vertical: 14 }),
                    glassEffect({
                      glass: {
                        variant: 'regular',
                        interactive: true,
                        tint: isSaveIncomplete ? '#8E8E93' : accentColor,
                      },
                      shape: 'capsule',
                    }),
                  ]}>
                  <Image
                    systemName={
                      shareOnline
                        ? 'icloud.and.arrow.up.fill'
                        : 'checkmark.circle.fill'
                    }
                    color="#FFFFFF"
                    size={18}
                  />
                  <Text
                    modifiers={[
                      font({ size: 16, weight: 'semibold' }),
                      foregroundStyle('#FFFFFF'),
                    ]}>
                    {shareOnline
                      ? 'Save & Publish Online'
                      : isEditMode
                        ? 'Save Changes'
                        : 'Save Set on Device'}
                  </Text>
                </HStack>
              </Button>
            </HStack>
          </VStack>
        </>
      )}
    </ZStack>
  );
}
