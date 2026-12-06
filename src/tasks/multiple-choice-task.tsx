import React, { useState } from 'react';
import {
  Button,
  HStack,
  Image,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  cornerRadius,
  font,
  foregroundStyle,
  multilineTextAlignment,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';

import { useAppTheme } from '@/context/app-theme';
import { Flashcard } from '@/utils/storage';
import { BaseTaskProps, TaskResult } from './types';

export interface MultipleChoiceTaskResult extends TaskResult {
  selectedOption: string;
}

export interface MultipleChoiceTaskProps
  extends BaseTaskProps<MultipleChoiceTaskResult> {
  /** Etykieta w górnym rogu karty pytania (np. "SET 1 • SELECT THE MATCHING DEFINITION"). */
  promptLabel: string;
  /** Kolor etykiety nagłówka karty pytania (domyślnie "secondary"). */
  promptLabelColor?: string;
  /** Główna pula kart, z której losowane są błędne odpowiedzi. */
  optionPool: Flashcard[];
  /** Zapasowa pula kart używana, gdy w `optionPool` brakuje unikalnych definicji. */
  fallbackPool?: Flashcard[];
  /** Maksymalna liczba wyświetlanych opcji (domyślnie 4). */
  optionCount?: number;
  /** Etykieta przycisku przejścia dalej (domyślnie "Continue"). */
  continueLabel?: string;
  /** Wywoływane natychmiast po wybraniu opcji (np. do zapisania statusu `known`). */
  onSelect?: (selectedOption: string, isCorrect: boolean) => void;
}

function buildMultipleChoiceOptions(
  card: Flashcard,
  optionPool: Flashcard[],
  fallbackPool: Flashcard[],
  optionCount: number
): string[] {
  const maxWrong = Math.max(0, optionCount - 1);

  const uniquePoolDefs = Array.from(
    new Set(
      optionPool
        .filter((c) => c.definition !== card.definition)
        .map((c) => c.definition)
    )
  );

  let selectedWrong = [...uniquePoolDefs]
    .sort(() => Math.random() - 0.5)
    .slice(0, maxWrong);

  if (selectedWrong.length < maxWrong) {
    const needed = maxWrong - selectedWrong.length;
    const uniqueFallbackDefs = Array.from(
      new Set(
        fallbackPool
          .filter(
            (c) =>
              c.definition !== card.definition &&
              !selectedWrong.includes(c.definition)
          )
          .map((c) => c.definition)
      )
    );

    const extraWrong = [...uniqueFallbackDefs]
      .sort(() => Math.random() - 0.5)
      .slice(0, needed);

    selectedWrong = [...selectedWrong, ...extraWrong];
  }

  return [card.definition, ...selectedWrong].sort(() => Math.random() - 0.5);
}

/**
 * Zadanie wyboru wielokrotnego (ABCD): wyświetla termin i losuje pasujące opcje definicji.
 * Przekaż unikalny `key` dla każdego pytania, aby zresetować stan wyboru i opcji.
 */
export default function MultipleChoiceTask({
  card,
  promptLabel,
  promptLabelColor = 'secondary',
  optionPool,
  fallbackPool = [],
  optionCount = 4,
  continueLabel = 'Continue',
  onSelect,
  onComplete,
}: MultipleChoiceTaskProps) {
  const { isDark } = useAppTheme();
  const cardBgColor = isDark ? '#2C2C2E' : '#FFFFFF';
  const textColor = isDark ? '#FFFFFF' : '#000000';

  const [options] = useState<string[]>(() =>
    buildMultipleChoiceOptions(card, optionPool, fallbackPool, optionCount)
  );
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);

  const handleSelectOption = (option: string) => {
    if (selectedAnswer !== null) return;
    const isCorrect = option === card.definition;
    setSelectedAnswer(option);
    onSelect?.(option, isCorrect);
  };

  const handleContinue = () => {
    if (selectedAnswer === null) return;
    onComplete({
      isCorrect: selectedAnswer === card.definition,
      selectedOption: selectedAnswer,
    });
  };

  return (
    <ZStack>
      <VStack
        spacing={16}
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
                font({ size: 26, weight: 'bold' }),
                foregroundStyle(textColor),
                multilineTextAlignment('leading'),
              ]}>
              {card.term}
            </Text>
            <Spacer />
          </HStack>
        </VStack>

        <Spacer />
        <Spacer />

        <VStack spacing={10}>
          {options.map((option, idx) => {
            const isSelected = selectedAnswer === option;
            const isCorrectOption = option === card.definition;

            let optionBg = cardBgColor;
            let optionTextColor = textColor;
            let iconName: string | null = null;
            let iconColor = '#8E8E93';

            if (selectedAnswer !== null) {
              if (isCorrectOption) {
                optionBg = '#30D15825';
                optionTextColor = '#30D158';
                iconName = 'checkmark.circle.fill';
                iconColor = '#30D158';
              } else if (isSelected) {
                optionBg = '#FF3B3025';
                optionTextColor = '#FF3B30';
                iconName = 'xmark.circle.fill';
                iconColor = '#FF3B30';
              }
            }

            return (
              <Button
                key={idx}
                modifiers={[buttonStyle('borderless')]}
                onPress={() => handleSelectOption(option)}>
                <HStack
                  spacing={12}
                  alignment="center"
                  modifiers={[
                    padding({ horizontal: 18, vertical: 16 }),
                    background(optionBg),
                    cornerRadius(16),
                  ]}>
                  <Text
                    modifiers={[
                      font({ size: 16, weight: 'medium' }),
                      foregroundStyle(optionTextColor),
                      multilineTextAlignment('leading'),
                    ]}>
                    {option}
                  </Text>

                  <Spacer />

                  {iconName ? (
                    <Image
                      systemName={iconName as any}
                      color={iconColor}
                      size={20}
                    />
                  ) : (
                    <Image
                      systemName="circle"
                      color="#ffffff00"
                      size={20}
                    />
                  )}
                </HStack>
              </Button>
            );
          })}
        </VStack>

        <Spacer />
      </VStack>

      {selectedAnswer !== null ? (
        <VStack>
          <Spacer />
          <HStack alignment="center">
            <Button
              modifiers={[
                buttonStyle('borderedProminent'),
                tint(selectedAnswer === card.definition ? '#30D158' : '#FF9F0A'),
                padding({ horizontal: 28, vertical: 36 }),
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
          </HStack>
        </VStack>
      ) : null}
    </ZStack>
  );
}
