import type { TaskType } from '@/tasks/types';
import { Flashcard } from '@/utils/storage';

// Czysta warstwa logiki nauki (niezależna od UI): harmonogram mini-zestawów w trybie Learn,
// tasowanie Fisher-Yates, normalizacja odpowiedzi oraz odległość Levenshteina dla trybu Test.

export const MINI_SET_SIZE = 8;

export type StepType = TaskType;

export interface LessonStep {
  chunkIndex: number;
  type: StepType;
  cards: Flashcard[];
}

export interface AnswerEvaluation {
  isExact: boolean;
  isCloseMatch: boolean;
  distance: number;
}

export function getCardKey(card: Flashcard): string {
  return card.id ?? `${card.term}:::${card.definition}`;
}

export function normalizeAnswer(text: string): string {
  return text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getUnmasteredCards(cards: Flashcard[]): Flashcard[] {
  return cards.filter((card) => !card.mastered);
}

export function clampFlashcardIndex(
  index: number | undefined,
  totalCards: number
): number {
  if (totalCards <= 0) return 0;
  return Math.min(Math.max(index ?? 0, 0), totalCards - 1);
}

// Tasowanie Fisher-Yates zapewniające równomierną losową kolejność kart.
export function shuffleCards(cards: Flashcard[]): Flashcard[] {
  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function chunkCards(
  cards: Flashcard[],
  size: number = MINI_SET_SIZE
): Flashcard[][] {
  const result: Flashcard[][] = [];
  for (let i = 0; i < cards.length; i += size) {
    result.push(cards.slice(i, i + size));
  }
  return result;
}

/**
 * Buduje przeplatany harmonogram:
 * ABCD 1, ABCD 2, Pisemny 1, ABCD 3, Pisemny 2, ABCD 4, Pisemny 3, ..., Pisemny N
 */
export function buildLessonSchedule(chunks: Flashcard[][]): LessonStep[] {
  const n = chunks.length;
  if (n === 0) return [];
  if (n === 1) {
    return [
      { chunkIndex: 0, type: 'choice', cards: chunks[0] },
      { chunkIndex: 0, type: 'write', cards: chunks[0] },
    ];
  }

  const schedule: LessonStep[] = [
    { chunkIndex: 0, type: 'choice', cards: chunks[0] },
    { chunkIndex: 1, type: 'choice', cards: chunks[1] },
    { chunkIndex: 0, type: 'write', cards: chunks[0] },
  ];

  for (let i = 2; i < n; i++) {
    schedule.push({ chunkIndex: i, type: 'choice', cards: chunks[i] });
    schedule.push({ chunkIndex: i - 1, type: 'write', cards: chunks[i - 1] });
  }

  schedule.push({ chunkIndex: n - 1, type: 'write', cards: chunks[n - 1] });

  return schedule;
}

// Odległość Levenshteina liczona po znakach Unicode (poprawna obsługa polskich liter i diakrytyków).
export function getLevenshteinDistance(a: string, b: string): number {
  const charsA = Array.from(a);
  const charsB = Array.from(b);
  const m = charsA.length;
  const n = charsB.length;

  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = charsA[i - 1] === charsB[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= n; j++) {
      prev[j] = curr[j];
    }
  }

  return prev[n];
}

// Ocenia odpowiedź pisemną: rozróżnia dokładne trafienie od literówki o 1 znak (przycisk "I'm right").
export function evaluateWrittenAnswer(
  typed: string,
  expectedTerm: string
): AnswerEvaluation {
  const userNorm = normalizeAnswer(typed);
  const correctNorm = normalizeAnswer(expectedTerm);
  const distance = getLevenshteinDistance(userNorm, correctNorm);

  return {
    isExact: distance === 0,
    isCloseMatch: userNorm.length > 0 && distance === 1,
    distance,
  };
}
