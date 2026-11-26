import AsyncStorage from '@react-native-async-storage/async-storage';

// Lokalne przechowywanie zestawów fiszek w AsyncStorage pod kluczem `@downloaded_decks`.
// Statusy nauki: `known` (rozpoznawanie ABCD w Learn), `mastered` (bezbłędna odpowiedź pisemna).
export interface Flashcard {
  id: string;
  term: string;
  definition: string;
  known?: boolean;
  mastered?: boolean;
}

export interface Deck {
  id: string;
  title: string;
  description: string;
  category: string;
  cards: Flashcard[];
  flashcardsIndex?: number;
}

const LOCAL_DECKS_KEY = '@downloaded_decks';

type DecksChangeListener = () => void;
const decksChangeListeners = new Set<DecksChangeListener>();

// Pozwala ekranom (np. Learn i Settings) odświeżać listę po zmianach wykonanych z innego widoku lub modala.
export function subscribeToDecksChanges(listener: DecksChangeListener): () => void {
  decksChangeListeners.add(listener);
  return () => {
    decksChangeListeners.delete(listener);
  };
}

function notifyDecksChanged(): void {
  decksChangeListeners.forEach((listener) => listener());
}

export async function getLocalDecks(): Promise<Deck[]> {
  const json = await AsyncStorage.getItem(LOCAL_DECKS_KEY);
  return json ? JSON.parse(json) : [];
}

export async function saveDeckLocally(deck: Deck): Promise<void> {
  const currentDecks = await getLocalDecks();
  const index = currentDecks.findIndex((d) => d.id === deck.id);

  if (index >= 0) {
    currentDecks[index] = deck;
  } else {
    currentDecks.push(deck);
  }

  await AsyncStorage.setItem(LOCAL_DECKS_KEY, JSON.stringify(currentDecks));
  notifyDecksChanged();
}

export async function getDownloadedDeckIds(): Promise<string[]> {
  const currentDecks = await getLocalDecks();
  return currentDecks.map((d) => d.id);
}

export async function updateLocalDeck(updatedDeck: Deck): Promise<void> {
  const existingDecks = await getLocalDecks();
  const updatedList = existingDecks.map((deck) =>
    deck.id === updatedDeck.id ? updatedDeck : deck
  );
  await AsyncStorage.setItem(LOCAL_DECKS_KEY, JSON.stringify(updatedList));
  notifyDecksChanged();
}

export async function removeLocalDeck(deckId: string): Promise<Deck[]> {
  const currentDecks = await getLocalDecks();
  const updatedDecks = currentDecks.filter((d) => d.id !== deckId);
  await AsyncStorage.setItem(LOCAL_DECKS_KEY, JSON.stringify(updatedDecks));
  notifyDecksChanged();
  return updatedDecks;
}

export async function resetAllLocalProgress(): Promise<void> {
  const currentDecks = await getLocalDecks();
  const resetDecks: Deck[] = currentDecks.map((deck) => ({
    ...deck,
    flashcardsIndex: 0,
    cards: deck.cards.map((card) => ({
      ...card,
      known: false,
      mastered: false,
    })),
  }));
  await AsyncStorage.setItem(LOCAL_DECKS_KEY, JSON.stringify(resetDecks));
  notifyDecksChanged();
}

export async function clearAllLocalDecks(): Promise<void> {
  await AsyncStorage.setItem(LOCAL_DECKS_KEY, JSON.stringify([]));
  notifyDecksChanged();
}