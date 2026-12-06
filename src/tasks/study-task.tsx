import React from 'react';

import MultipleChoiceTask, {
  type MultipleChoiceTaskProps,
} from './multiple-choice-task';
import WriteTask, { type WriteTaskProps } from './write-task';

export type StudyTaskProps =
  | ({ type: 'choice' } & MultipleChoiceTaskProps)
  | ({ type: 'write' } & WriteTaskProps);

/**
 * Uniwersalny dispatcher renderujący odpowiedni komponent zadania na podstawie `type`.
 */
export function StudyTask(props: StudyTaskProps) {
  switch (props.type) {
    case 'choice': {
      const { type: _type, ...taskProps } = props;
      return <MultipleChoiceTask {...taskProps} />;
    }
    case 'write': {
      const { type: _type, ...taskProps } = props;
      return <WriteTask {...taskProps} />;
    }
  }
}
