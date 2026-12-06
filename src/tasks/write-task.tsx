import React, { useRef, useState } from 'react';
import {
  Button,
  HStack,
  Image,
  Spacer,
  Text,
  TextField,
  useNativeState,
  VStack,
  ZStack,
  type TextFieldRef,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  cornerRadius,
  disabled,
  font,
  foregroundStyle,
  multilineTextAlignment,
  onSubmit,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';

import { useAppTheme } from '@/context/app-theme';
import { evaluateWrittenAnswer } from '@/services/studyService';
import { BaseTaskProps, TaskResult } from './types';

function SyncedTextField({
  placeholder,
  onTextChange,
  autoFocus = false,
  isDisabled = false,
  onSubmitAction,
  inputRef,
}: {
  placeholder: string;
  onTextChange: (val: string) => void;
  autoFocus?: boolean;
  isDisabled?: boolean;
  onSubmitAction?: () => void;
  inputRef?: React.RefObject<TextFieldRef | null>;
}) {
  const nativeText = useNativeState('');
  return (
    <TextField
      ref={inputRef}
      text={nativeText}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onTextChange={onTextChange}
      modifiers={[
        disabled(isDisabled),
        ...(onSubmitAction ? [onSubmit(onSubmitAction)] : []),
      ]}
    />
  );
}

export interface WriteTaskAttempt {
  isCorrect: boolean;
  isCloseMatch: boolean;
  userAnswer: string;
  skipped: boolean;
  hadPreviousMistake: boolean;
}

export interface WriteTaskResult extends TaskResult {
  userAnswer: string;
  wasOverridden: boolean;
  hadMistake: boolean;
  skipped: boolean;
}

export interface WriteTaskProps extends BaseTaskProps<WriteTaskResult> {
  /** Etykieta w górnym rogu karty pytania (np. "DEFINITION • TYPE THE TERM"). */
  promptLabel: string;
  /** Kolor etykiety nagłówka karty pytania. */
  promptLabelColor?: string;
  /** Kolor głównego przycisku "Check Answer" (domyślnie "#0A84FF"). */
  accentTint?: string;
  /** Wymaga poprawnego przepisania terminu po błędzie przed przejściem dalej (tryb Learn). */
  requireCorrection?: boolean;
  /** Pokazuje przycisk "Don't know" pozwalający pominąć pytanie (tryb Test). */
  allowDontKnow?: boolean;
  /** Przy literówce o 1 znak pokazuje przycisk "I'm right" (tryb Test). */
  allowCloseMatchOverride?: boolean;
  /** Zamyka klawiaturę po sprawdzeniu odpowiedzi lub pominięciu (tryb Test). */
  blurOnSubmit?: boolean;
  /** Etykieta przycisku przejścia dalej (domyślnie "Continue"). */
  continueLabel?: string;
  /** Podpis pod komunikatem "Correct!" (domyślnie poprawny termin). */
  correctSubtitle?: string | ((hadMistake: boolean) => string);
  /** Opcjonalne ostrzeżenie w bloku błędnej odpowiedzi (np. "Learned status removed"). */
  incorrectWarning?: string | null;
  /** Wywoływane natychmiast po sprawdzeniu odpowiedzi lub pominięciu. */
  onAttempt?: (attempt: WriteTaskAttempt) => void;
}

/**
 * Zadanie pisemne (definition -> term) współdzielone m.in. przez tryby Learn i Test.
 * Przekaż unikalny `key` dla każdego pytania, aby zresetować stan pola tekstowego i wyniku.
 */
export default function WriteTask({
  card,
  promptLabel,
  promptLabelColor = '#0A84FF',
  accentTint = '#0A84FF',
  requireCorrection = false,
  allowDontKnow = false,
  allowCloseMatchOverride = false,
  blurOnSubmit = false,
  continueLabel = 'Continue',
  correctSubtitle,
  incorrectWarning,
  onAttempt,
  onComplete,
}: WriteTaskProps) {
  const { isDark } = useAppTheme();
  const cardBgColor = isDark ? '#2C2C2E' : '#FFFFFF';
  const textColor = isDark ? '#FFFFFF' : '#000000';

  const textFieldRef = useRef<TextFieldRef | null>(null);

  const [typedAnswer, setTypedAnswer] = useState('');
  const [submittedAnswer, setSubmittedAnswer] = useState('');
  const [inputKey, setInputKey] = useState(0);
  const [answerState, setAnswerState] = useState<'correct' | 'incorrect' | null>(null);
  const [isCloseMatch, setIsCloseMatch] = useState(false);
  const [hadMistake, setHadMistake] = useState(false);
  const [skipped, setSkipped] = useState(false);

  const isLocked = requireCorrection
    ? answerState === 'correct'
    : answerState !== null;

  const handleCheckAnswer = () => {
    if (isLocked || !typedAnswer.trim()) return;

    if (blurOnSubmit) {
      textFieldRef.current?.blur().catch(() => {});
    }

    const trimmed = typedAnswer.trim();
    const evaluation = evaluateWrittenAnswer(trimmed, card.term);
    const hadPreviousMistake = hadMistake;

    setSubmittedAnswer(trimmed);
    setSkipped(false);

    if (evaluation.isExact) {
      setAnswerState('correct');
      setIsCloseMatch(false);
      onAttempt?.({
        isCorrect: true,
        isCloseMatch: false,
        userAnswer: trimmed,
        skipped: false,
        hadPreviousMistake,
      });
      return;
    }

    const closeMatch = allowCloseMatchOverride && evaluation.isCloseMatch;
    setAnswerState('incorrect');
    setHadMistake(true);
    setIsCloseMatch(closeMatch);

    if (requireCorrection) {
      setTypedAnswer('');
      setInputKey((prev) => prev + 1);
    }

    onAttempt?.({
      isCorrect: false,
      isCloseMatch: evaluation.isCloseMatch,
      userAnswer: trimmed,
      skipped: false,
      hadPreviousMistake,
    });
  };

  const handleDontKnow = () => {
    if (isLocked || !allowDontKnow) return;

    if (blurOnSubmit) {
      textFieldRef.current?.blur().catch(() => {});
    }

    const hadPreviousMistake = hadMistake;
    setSubmittedAnswer('');
    setIsCloseMatch(false);
    setHadMistake(true);
    setSkipped(true);
    setAnswerState('incorrect');

    onAttempt?.({
      isCorrect: false,
      isCloseMatch: false,
      userAnswer: '',
      skipped: true,
      hadPreviousMistake,
    });
  };

  const handleMarkAsRight = () => {
    if (answerState !== 'incorrect' || !isCloseMatch) return;

    onComplete({
      isCorrect: true,
      userAnswer: submittedAnswer,
      wasOverridden: true,
      hadMistake: false,
      skipped: false,
    });
  };

  const handleContinue = () => {
    if (requireCorrection && answerState !== 'correct') return;
    if (!requireCorrection && answerState === null) return;

    onComplete({
      isCorrect: answerState === 'correct',
      userAnswer: submittedAnswer,
      wasOverridden: false,
      hadMistake,
      skipped,
    });
  };

  const resolvedCorrectSubtitle =
    typeof correctSubtitle === 'function'
      ? correctSubtitle(hadMistake)
      : correctSubtitle ?? card.term;

  return (
    <ZStack>
      <VStack
        spacing={20}
        modifiers={[padding({ horizontal: 20, top: 8, bottom: 28 })]}>
        <VStack
          spacing={12}
          alignment="leading"
          modifiers={[
            padding({ horizontal: 24, vertical: 28 }),
            background(cardBgColor),
            cornerRadius(20),
          ]}>
          <HStack alignment="center">
            <Text
              modifiers={[
                font({ size: 11, weight: 'bold' }),
                foregroundStyle(promptLabelColor),
              ]}>
              {promptLabel}
            </Text>
            <Spacer />
          </HStack>
          <HStack>
            <Text
              modifiers={[
                font({ size: 24, weight: 'bold' }),
                foregroundStyle(textColor),
                multilineTextAlignment('leading'),
              ]}>
              {card.definition}
            </Text>
            <Spacer />
          </HStack>
        </VStack>

        <VStack
          spacing={12}
          modifiers={[
            padding({ horizontal: 18, vertical: 16 }),
            background(cardBgColor),
            cornerRadius(16),
          ]}>
          <SyncedTextField
            key={`write_input_${inputKey}`}
            inputRef={textFieldRef}
            placeholder={
              requireCorrection && answerState === 'incorrect'
                ? 'Type the correct spelling to continue...'
                : 'Type the term...'
            }
            autoFocus={!isLocked}
            isDisabled={isLocked}
            onTextChange={setTypedAnswer}
            onSubmitAction={handleCheckAnswer}
          />
        </VStack>

        {answerState === 'correct' ? (
          <HStack
            spacing={10}
            alignment="center"
            modifiers={[
              padding({ horizontal: 18, vertical: 16 }),
              background('#30D15825'),
              cornerRadius(16),
            ]}>
            <Image
              systemName="checkmark.circle.fill"
              color="#30D158"
              size={22}
            />
            <VStack alignment="leading" spacing={2}>
              <Text
                modifiers={[
                  font({ size: 16, weight: 'bold' }),
                  foregroundStyle('#30D158'),
                ]}>
                Correct!
              </Text>
              <Text
                modifiers={[
                  font({ size: requireCorrection ? 13 : 14 }),
                  foregroundStyle('secondary'),
                ]}>
                {resolvedCorrectSubtitle}
              </Text>
            </VStack>
            <Spacer />
          </HStack>
        ) : answerState === 'incorrect' ? (
          <VStack
            alignment="leading"
            spacing={requireCorrection ? 8 : 10}
            modifiers={[
              padding({ horizontal: 18, vertical: 16 }),
              background('#FF3B3025'),
              cornerRadius(16),
            ]}>
            <HStack spacing={8} alignment="center">
              <Image
                systemName="xmark.circle.fill"
                color="#FF3B30"
                size={22}
              />
              <Text
                modifiers={[
                  font({ size: 16, weight: 'bold' }),
                  foregroundStyle('#FF3B30'),
                ]}>
                {requireCorrection
                  ? 'Incorrect — type the correct spelling below'
                  : isCloseMatch
                    ? 'Almost! Off by 1 character'
                    : 'Incorrect'}
              </Text>
              <Spacer />
            </HStack>

            {!requireCorrection && submittedAnswer ? (
              <VStack alignment="leading" spacing={2}>
                <Text
                  modifiers={[
                    font({ size: 11, weight: 'semibold' }),
                    foregroundStyle('secondary'),
                  ]}>
                  YOUR ANSWER:
                </Text>
                <Text
                  modifiers={[
                    font({ size: 17, weight: 'semibold' }),
                    foregroundStyle('#FF3B30'),
                  ]}>
                  {submittedAnswer}
                </Text>
              </VStack>
            ) : null}

            <VStack alignment="leading" spacing={2}>
              <Text
                modifiers={[
                  font({
                    size: requireCorrection ? 12 : 11,
                    weight: 'semibold',
                  }),
                  foregroundStyle('secondary'),
                ]}>
                {requireCorrection ? 'CORRECT SPELLING:' : 'CORRECT TERM:'}
              </Text>
              <Text
                modifiers={[
                  font({ size: 20, weight: 'bold' }),
                  foregroundStyle('#30D158'),
                ]}>
                {card.term}
              </Text>
            </VStack>

            {incorrectWarning ? (
              <HStack spacing={6} alignment="center">
                <Image
                  systemName="exclamationmark.triangle.fill"
                  color="#FF9F0A"
                  size={14}
                />
                <Text
                  modifiers={[
                    font({ size: 12, weight: 'medium' }),
                    foregroundStyle('#FF9F0A'),
                  ]}>
                  {incorrectWarning}
                </Text>
                <Spacer />
              </HStack>
            ) : null}
          </VStack>
        ) : null}

        <Spacer />
      </VStack>

      <VStack>
        <Spacer />
        <HStack
          spacing={12}
          alignment="center"
          modifiers={[padding({ horizontal: 20, bottom: 28 })]}>
          {!isLocked ? (
            <>
              {allowDontKnow ? (
                <Button
                  modifiers={[buttonStyle('bordered'), tint('#8E8E93')]}
                  onPress={handleDontKnow}>
                  <HStack
                    alignment="center"
                    modifiers={[padding({ horizontal: 10, vertical: 6 })]}>
                    <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                      {"Don't know"}
                    </Text>
                  </HStack>
                </Button>
              ) : null}

              <Button
                modifiers={[
                  buttonStyle('borderedProminent'),
                  tint(accentTint),
                  disabled(!typedAnswer.trim()),
                ]}
                onPress={handleCheckAnswer}>
                <HStack
                  spacing={8}
                  alignment="center"
                  modifiers={[
                    padding({ horizontal: allowDontKnow ? 20 : 28, vertical: 6 }),
                  ]}>
                  <Text modifiers={[font({ size: 17, weight: 'semibold' })]}>
                    Check Answer
                  </Text>
                </HStack>
              </Button>
            </>
          ) : answerState === 'correct' ? (
            <Button
              modifiers={[
                buttonStyle('borderedProminent'),
                tint(requireCorrection && hadMistake ? '#FF9F0A' : '#30D158'),
              ]}
              onPress={handleContinue}>
              <HStack
                spacing={8}
                alignment="center"
                modifiers={[padding({ horizontal: 28, vertical: 6 })]}>
                <Text modifiers={[font({ size: 17, weight: 'semibold' })]}>
                  {continueLabel}
                </Text>
                <Image systemName="arrow.right" color="#FFFFFF" size={16} />
              </HStack>
            </Button>
          ) : (
            <>
              {isCloseMatch ? (
                <Button
                  modifiers={[buttonStyle('borderedProminent'), tint('#30D158')]}
                  onPress={handleMarkAsRight}>
                  <HStack
                    spacing={6}
                    alignment="center"
                    modifiers={[padding({ horizontal: 14, vertical: 6 })]}>
                    <Image systemName="checkmark" color="#FFFFFF" size={15} />
                    <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                      {"I'm right"}
                    </Text>
                  </HStack>
                </Button>
              ) : null}

              <Button
                modifiers={[buttonStyle('borderedProminent'), tint('#FF9F0A')]}
                onPress={handleContinue}>
                <HStack
                  spacing={8}
                  alignment="center"
                  modifiers={[
                    padding({
                      horizontal: isCloseMatch ? 16 : 28,
                      vertical: 6,
                    }),
                  ]}>
                  <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                    {continueLabel}
                  </Text>
                  <Image systemName="arrow.right" color="#FFFFFF" size={16} />
                </HStack>
              </Button>
            </>
          )}
        </HStack>
      </VStack>
    </ZStack>
  );
}
