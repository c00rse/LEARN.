import MultipleChoiceTask, {
  type MultipleChoiceTaskProps,
  type MultipleChoiceTaskResult,
} from './multiple-choice-task';
import { StudyTask, type StudyTaskProps } from './study-task';
import WriteTask, {
  type WriteTaskAttempt,
  type WriteTaskProps,
  type WriteTaskResult,
} from './write-task';
import type {
  BaseTaskProps,
  TaskDefinition,
  TaskResult,
  TaskType,
} from './types';

export { MultipleChoiceTask, StudyTask, WriteTask };
export type {
  BaseTaskProps,
  MultipleChoiceTaskProps,
  MultipleChoiceTaskResult,
  StudyTaskProps,
  TaskDefinition,
  TaskResult,
  TaskType,
  WriteTaskAttempt,
  WriteTaskProps,
  WriteTaskResult,
};

/**
 * Centralny rejestr dostępnych typów zadań.
 * Nowe typy zadań (np. prawda/fałsz, łączenie par, audio) wystarczy dopisać tutaj i w `study-task.tsx`.
 */
export const TASK_DEFINITIONS: Record<TaskType, TaskDefinition> = {
  choice: {
    type: 'choice',
    title: 'Multiple Choice',
    description: 'Select the matching definition from available options',
  },
  write: {
    type: 'write',
    title: 'Written Answer',
    description: 'Type the matching term for the given definition',
  },
};
