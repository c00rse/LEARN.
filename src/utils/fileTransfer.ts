import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Deck, Flashcard } from './storage';

export interface ImportedDeckData {
  title?: string;
  category?: string;
  description?: string;
  cards: Flashcard[];
}

/**
 * Otwiera selektor plików i parsuje JSON jako obiekt `{ title?, category?, description?, cards }`
 * lub płaską tablicę fiszek (akceptuje klucze `term`/`front` oraz `definition`/`back`).
 * Zwraca `null`, gdy użytkownik anuluje wybór.
 */
export async function importDeckFromJSON(): Promise<ImportedDeckData | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const fileUri = result.assets[0].uri;
  const response = await fetch(fileUri);
  const textContent = await response.text();

  let parsed: any;
  try {
    parsed = JSON.parse(textContent);
  } catch {
    throw new Error('Wybrany plik nie jest poprawnym plikiem JSON.');
  }

  const rawCards = Array.isArray(parsed) ? parsed : parsed?.cards;

  if (!Array.isArray(rawCards)) {
    throw new Error(
      'Plik JSON musi zawierać tablicę "cards" lub być tablicą obiektów z polami "term" i "definition".'
    );
  }

  const importedCards: Flashcard[] = rawCards
    .filter((item: any) => (item?.term || item?.front) && (item?.definition || item?.back))
    .map((item: any, index: number) => ({
      id: `${Date.now()}_${index}`,
      term: String(item.term ?? item.front).trim(),
      definition: String(item.definition ?? item.back).trim(),
    }));

  if (importedCards.length === 0) {
    throw new Error('Nie znaleziono poprawnych fiszek w wybranym pliku JSON.');
  }

  if (Array.isArray(parsed)) {
    return { cards: importedCards };
  }

  return {
    title: parsed.title ? String(parsed.title).trim() : undefined,
    category: parsed.category ? String(parsed.category).trim() : undefined,
    description: parsed.description ? String(parsed.description).trim() : undefined,
    cards: importedCards,
  };
}

/**
 * Eksportuje zestaw do pliku .json i otwiera systemowe menu udostępniania / zapisu do Plików.
 */
export async function exportDeckToJSON(deck: Deck): Promise<void> {
  const exportPayload = {
    title: deck.title,
    category: deck.category,
    description: deck.description ?? '',
    cards: deck.cards.map((card) => ({
      term: card.term,
      definition: card.definition,
    })),
  };

  const safeFileName =
    deck.title
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/g, 'l')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'flashcard-set';

  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!baseDir) {
    throw new Error('Brak dostępu do pamięci podręcznej urządzenia.');
  }

  const fileUri = `${baseDir}${safeFileName}.json`;
  const jsonString = JSON.stringify(exportPayload, null, 2);

  await FileSystem.writeAsStringAsync(fileUri, jsonString, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Udostępnianie plików nie jest dostępne na tym urządzeniu.');
  }

  await Sharing.shareAsync(fileUri, {
    mimeType: 'application/json',
    dialogTitle: `Export "${deck.title}"`,
    UTI: 'public.json', // Zapewnia rozpoznanie pliku JSON przez aplikację Pliki w iOS
  });
}