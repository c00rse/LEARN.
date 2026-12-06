import { CATEGORIES } from '@/utils/categories';
import { Deck, Flashcard } from '@/utils/storage';

// Czysta warstwa logiki biznesowej dla operacji na zestawach (Deck) i fiszkach (Flashcard):
// walidacja, filtrowanie, sortowanie, statystyki postępu oraz generowanie identyfikatorów.

export type DeckSortOption =
  | 'title_asc'
  | 'title_desc'
  | 'cards_desc'
  | 'cards_asc'
  | 'mastery_desc';

export interface DeckFilterOptions {
  query?: string;
  category?: string | null;
  sortBy?: DeckSortOption;
}

export interface ValidationResult {
  valid: boolean;
  title?: string;
  message?: string;
}

export interface DeckProgressStats {
  totalCards: number;
  masteredCards: number;
  ratio: number;
  percentage: number;
}

export interface GlobalProgressStats {
  totalSets: number;
  totalCards: number;
  masteredCards: number;
  masteryPercent: number;
}

export const DECK_LIMITS = {
  MIN_TITLE_LENGTH: 2,
  MAX_TITLE_LENGTH: 60,
  MAX_DESCRIPTION_LENGTH: 200,
  MAX_CARD_TEXT_LENGTH: 150,
  MAX_CARDS_PER_DECK: 200,
} as const;

export function createCardId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function generateLocalDeckId(title: string): string {
  const cleanTitle = title
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);

  const randomChars = Math.random().toString(36).substring(2, 7);
  return `local_${cleanTitle || 'set'}_${randomChars}`;
}

export function normalizeCategoryName(rawCategory: string): string {
  const trimmed = rawCategory.trim();
  const matched = CATEGORIES.find(
    (cat) => cat.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ?? trimmed;
}

export function getDeckMasteryStats(deck: Deck): DeckProgressStats {
  const totalCards = deck.cards.length;
  const masteredCards = deck.cards.filter((c) => c.mastered).length;
  const ratio = totalCards > 0 ? masteredCards / totalCards : 0;
  const percentage = Math.round(ratio * 100);

  return { totalCards, masteredCards, ratio, percentage };
}

export function getGlobalProgressStats(decks: Deck[]): GlobalProgressStats {
  const totalSets = decks.length;
  const totalCards = decks.reduce((sum, deck) => sum + deck.cards.length, 0);
  const masteredCards = decks.reduce(
    (sum, deck) => sum + deck.cards.filter((c) => c.mastered).length,
    0
  );
  const masteryPercent =
    totalCards > 0 ? Math.round((masteredCards / totalCards) * 100) : 0;

  return { totalSets, totalCards, masteredCards, masteryPercent };
}

// Łączy wyszukiwanie tekstowe (po tytule i kategorii), filtr kategorii oraz sortowanie zestawów.
export function filterAndSortDecks(
  decks: Deck[],
  { query = '', category = null, sortBy = 'title_asc' }: DeckFilterOptions
): Deck[] {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = decks.filter((deck) => {
    const matchesCategory =
      category === null ||
      deck.category.trim().toLowerCase() === category.toLowerCase();

    const matchesQuery =
      normalizedQuery.length === 0 ||
      deck.title.toLowerCase().includes(normalizedQuery) ||
      deck.category.toLowerCase().includes(normalizedQuery);

    return matchesCategory && matchesQuery;
  });

  const sorted = [...filtered];

  switch (sortBy) {
    case 'title_asc':
      sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
      break;
    case 'title_desc':
      sorted.sort((a, b) => b.title.localeCompare(a.title, undefined, { sensitivity: 'base' }));
      break;
    case 'cards_desc':
      sorted.sort((a, b) => b.cards.length - a.cards.length || a.title.localeCompare(b.title));
      break;
    case 'cards_asc':
      sorted.sort((a, b) => a.cards.length - b.cards.length || a.title.localeCompare(b.title));
      break;
    case 'mastery_desc':
      sorted.sort(
        (a, b) =>
          getDeckMasteryStats(b).ratio - getDeckMasteryStats(a).ratio ||
          a.title.localeCompare(b.title)
      );
      break;
  }

  return sorted;
}

function normalizeTermKey(term: string): string {
  return term.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

// Waliduje pojedynczą fiszkę przy dodawaniu: wymagane pola, limity znaków/kart i brak duplikatów terminu.
export function validateFlashcardInput(
  term: string,
  definition: string,
  existingCards: Flashcard[] = []
): ValidationResult {
  const trimmedTerm = term.trim();
  const trimmedDef = definition.trim();

  if (!trimmedTerm || !trimmedDef) {
    return {
      valid: false,
      title: 'Incomplete Flashcard',
      message: 'Please fill in both "Term" and "Definition".',
    };
  }

  if (
    trimmedTerm.length > DECK_LIMITS.MAX_CARD_TEXT_LENGTH ||
    trimmedDef.length > DECK_LIMITS.MAX_CARD_TEXT_LENGTH
  ) {
    return {
      valid: false,
      title: 'Text Too Long',
      message: `"Term" and "Definition" can be at most ${DECK_LIMITS.MAX_CARD_TEXT_LENGTH} characters long.`,
    };
  }

  if (existingCards.length >= DECK_LIMITS.MAX_CARDS_PER_DECK) {
    return {
      valid: false,
      title: 'Flashcard Limit',
      message: `A set can contain at most ${DECK_LIMITS.MAX_CARDS_PER_DECK} flashcards.`,
    };
  }

  const normalizedNew = normalizeTermKey(trimmedTerm);
  const isDuplicate = existingCards.some(
    (card) => normalizeTermKey(card.term) === normalizedNew
  );

  if (isDuplicate) {
    return {
      valid: false,
      title: 'Duplicate Flashcard',
      message: `The term "${trimmedTerm}" already exists in this set. Enter a different word or edit the existing card.`,
    };
  }

  return { valid: true };
}

// Pełna walidacja zestawu przed zapisem (tytuł, kategoria, opis, min. 1 fiszka, brak duplikatów).
export function validateDeckInput(input: {
  title: string;
  category: string;
  description: string;
  cards: Flashcard[];
}): ValidationResult {
  const trimmedTitle = input.title.trim();
  const trimmedCategory = input.category.trim();
  const trimmedDescription = input.description.trim();

  if (!trimmedTitle) {
    return {
      valid: false,
      title: 'Missing Set Title',
      message: 'Please enter a set title (at least 2 characters) in "Set Details".',
    };
  }

  if (
    trimmedTitle.length < DECK_LIMITS.MIN_TITLE_LENGTH ||
    trimmedTitle.length > DECK_LIMITS.MAX_TITLE_LENGTH
  ) {
    return {
      valid: false,
      title: 'Invalid Title Length',
      message: `Set title must be between ${DECK_LIMITS.MIN_TITLE_LENGTH} and ${DECK_LIMITS.MAX_TITLE_LENGTH} characters.`,
    };
  }

  if (!trimmedCategory) {
    return {
      valid: false,
      title: 'Missing Category',
      message: 'Please select a category from the list in "Set Details".',
    };
  }

  if (trimmedDescription.length > DECK_LIMITS.MAX_DESCRIPTION_LENGTH) {
    return {
      valid: false,
      title: 'Description Too Long',
      message: `Set description can be at most ${DECK_LIMITS.MAX_DESCRIPTION_LENGTH} characters long.`,
    };
  }

  if (input.cards.length === 0) {
    return {
      valid: false,
      title: 'Empty Set',
      message: 'Please add at least one flashcard before saving the set.',
    };
  }

  if (input.cards.length > DECK_LIMITS.MAX_CARDS_PER_DECK) {
    return {
      valid: false,
      title: 'Too Many Flashcards',
      message: `A set can contain at most ${DECK_LIMITS.MAX_CARDS_PER_DECK} flashcards.`,
    };
  }

  const seenTerms = new Set<string>();

  for (let i = 0; i < input.cards.length; i++) {
    const cardTerm = input.cards[i].term.trim();
    const cardDef = input.cards[i].definition.trim();

    if (!cardTerm || !cardDef) {
      return {
        valid: false,
        title: 'Incomplete Flashcards',
        message: `Card #${i + 1} has an empty "Term" or "Definition" field. Complete or remove it.`,
      };
    }

    if (
      cardTerm.length > DECK_LIMITS.MAX_CARD_TEXT_LENGTH ||
      cardDef.length > DECK_LIMITS.MAX_CARD_TEXT_LENGTH
    ) {
      return {
        valid: false,
        title: 'Flashcard Too Long',
        message: `Card #${i + 1} exceeds the ${DECK_LIMITS.MAX_CARD_TEXT_LENGTH}-character limit.`,
      };
    }

    const key = normalizeTermKey(cardTerm);
    if (seenTerms.has(key)) {
      return {
        valid: false,
        title: 'Duplicate Terms',
        message: `The term "${cardTerm}" appears more than once in this set. Remove or edit the duplicate.`,
      };
    }
    seenTerms.add(key);
  }

  return { valid: true };
}
