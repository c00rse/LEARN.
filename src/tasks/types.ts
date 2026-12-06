import { Flashcard } from '@/utils/storage';

/**
 * Dostępne typy zadań wykorzystywane w trybach nauki (Learn, Test i kolejnych).
 * Aby dodać nowy typ zadania:
 * 1. Dodaj identyfikator do `TaskType`.
 * 2. Utwórz osobny plik komponentu w `src/tasks/<nazwa>-task.tsx`.
 * 3. Zarejestruj go w `src/tasks/index.ts`.
 */
export type TaskType = 'choice' | 'write';

export interface TaskResult {
  isCorrect: boolean;
}

export interface BaseTaskProps<TResult extends TaskResult = TaskResult> {
  card: Flashcard;
  onComplete: (result: TResult) => void;
}

export interface TaskDefinition {
  type: TaskType;
  title: string;
  description: string;
}
