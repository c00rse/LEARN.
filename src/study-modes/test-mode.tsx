import React, { useState, useRef } from 'react';
import {
    List,
    Section,
    VStack,
    HStack,
    ZStack,
    Text,
    Button,
    Image,
    Spacer,
    Gauge,
} from '@expo/ui/swift-ui';
import {
    listStyle,
    font,
    foregroundStyle,
    buttonStyle,
    padding,
    background,
    gaugeStyle,
    tint,
    cornerRadius,
    multilineTextAlignment,
    preferredColorScheme,
} from '@expo/ui/swift-ui/modifiers';

import { useAppTheme } from '@/context/app-theme';

import { getCardKey, shuffleCards } from '@/services/studyService';
import { WriteTask, type WriteTaskAttempt, type WriteTaskResult } from '@/tasks';
import { Deck, Flashcard, updateLocalDeck } from '@/utils/storage';
import { StudyModeComponentProps } from './flashcards-mode';

interface TestResultItem {
    card: Flashcard;
    userAnswer: string;
    isCorrect: boolean;
    wasOverridden: boolean;
    lostMastered: boolean;
}

// Test pisemny obejmujący wszystkie karty z zestawu w losowej kolejności (definition -> term).
// Błąd usuwa status `mastered`; przy różnicy 1 znaku dostępny jest przycisk "I'm right" cofający ten błąd.
export default function TestMode({
    deck,
    onBack,
    onDeckUpdated,
}: StudyModeComponentProps) {
    const { isDark, preferredSwiftUIScheme, accentColor } = useAppTheme();

    const modalBgColor = isDark ? '#1C1C1E' : '#F2F2F7';
    const cardBgColor = isDark ? '#2C2C2E' : '#FFFFFF';
    const textColor = isDark ? '#FFFFFF' : '#000000';

    const allCardsRef = useRef<Flashcard[]>(deck.cards);
    const persistQueueRef = useRef<Promise<void>>(Promise.resolve());

    const [testCards, setTestCards] = useState<Flashcard[]>(() =>
        shuffleCards(deck.cards)
    );
    const [testSessionId, setTestSessionId] = useState(0);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isFinished, setIsFinished] = useState(deck.cards.length === 0);

    const [hasAnsweredCurrent, setHasAnsweredCurrent] = useState(false);
    const [hadMasteredBeforeAnswer, setHadMasteredBeforeAnswer] = useState(false);
    const [results, setResults] = useState<TestResultItem[]>([]);

    const total = testCards.length;
    const currentCard = testCards[currentIndex];

    // Kolejkujemy zapisy do AsyncStorage, aby szybkie kliknięcie "I'm right" po błędzie
    // nie zostało nadpisane wcześniejszym zapisem usuwającym `mastered`.
    const updateCardMastered = (targetCard: Flashcard, mastered: boolean) => {
        const targetKey = getCardKey(targetCard);
        const updatedAll = allCardsRef.current.map((c) =>
            getCardKey(c) === targetKey ? { ...c, mastered } : c
        );

        allCardsRef.current = updatedAll;
        const updatedDeck: Deck = { ...deck, cards: updatedAll };
        onDeckUpdated(updatedDeck);

        persistQueueRef.current = persistQueueRef.current
            .then(() => updateLocalDeck(updatedDeck))
            .catch(() => {});
    };

    const advanceToNextCard = (resultItem: TestResultItem) => {
        setResults((prev) => [...prev, resultItem]);
        setHasAnsweredCurrent(false);
        setHadMasteredBeforeAnswer(false);

        if (currentIndex + 1 < total) {
            setCurrentIndex((prev) => prev + 1);
        } else {
            setIsFinished(true);
        }
    };

    // Przy błędnej odpowiedzi lub pominięciu natychmiast odbiera karcie status `mastered`.
    const handleTaskAttempt = (attempt: WriteTaskAttempt) => {
        if (!currentCard) return;
        setHasAnsweredCurrent(true);

        if (attempt.isCorrect) {
            setHadMasteredBeforeAnswer(false);
            return;
        }

        const latestCard = allCardsRef.current.find(
            (c) => getCardKey(c) === getCardKey(currentCard)
        );
        const wasMastered = Boolean(latestCard?.mastered);

        setHadMasteredBeforeAnswer(wasMastered);

        if (wasMastered) {
            updateCardMastered(currentCard, false);
        }
    };

    const handleTaskComplete = (result: WriteTaskResult) => {
        if (!currentCard) return;

        // Kliknięcie "I'm right" przywraca ewentualny status `mastered` sprzed odpowiedzi.
        if (result.wasOverridden && hadMasteredBeforeAnswer) {
            updateCardMastered(currentCard, true);
        }

        advanceToNextCard({
            card: currentCard,
            userAnswer: result.userAnswer,
            isCorrect: result.isCorrect,
            wasOverridden: result.wasOverridden,
            lostMastered: !result.isCorrect && hadMasteredBeforeAnswer,
        });
    };

    const handleRetake = () => {
        const nextCards = shuffleCards(allCardsRef.current);
        setTestCards(nextCards);
        setTestSessionId((prev) => prev + 1);
        setCurrentIndex(0);
        setIsFinished(nextCards.length === 0);
        setHasAnsweredCurrent(false);
        setHadMasteredBeforeAnswer(false);
        setResults([]);
    };

    const score = results.filter((r) => r.isCorrect).length;
    const lostMasteredCount = results.filter((r) => r.lostMastered).length;
    const finalPercent = total > 0 ? Math.round((score / total) * 100) : 0;
    const progressRatio =
        total === 0 || isFinished
            ? 1
            : (currentIndex + (hasAnsweredCurrent ? 1 : 0)) / total;
    const isLastCard = currentIndex + 1 >= total;

    return (
        <VStack
            spacing={0}
            modifiers={[
                background(modalBgColor),
                preferredColorScheme(preferredSwiftUIScheme),
            ]}>
                    <VStack spacing={10} modifiers={[padding({ bottom: 8 })]}>
                        <ZStack
                            alignment="center"
                            modifiers={[
                                background(modalBgColor),
                                padding({ horizontal: 20, top: 10, bottom: 4 }),
                            ]}>
                            <HStack alignment="center">
                                <Button modifiers={[buttonStyle('borderless')]} onPress={onBack}>
                                    <HStack spacing={4} alignment="center">
                                        <Image systemName="chevron.left" color={accentColor} size={16} />
                                        <Text
                                            modifiers={[
                                                foregroundStyle(accentColor),
                                                font({ size: 17 }),
                                            ]}>
                                            Back
                                        </Text>
                                    </HStack>
                                </Button>
                                <Spacer />
                                <Text
                                    modifiers={[
                                        font({ size: 14, weight: 'semibold' }),
                                        foregroundStyle('secondary'),
                                    ]}>
                                    {isFinished
                                        ? 'Result'
                                        : `${currentIndex + 1} / ${total}`}
                                </Text>
                            </HStack>

                            <Text modifiers={[font({ size: 17, weight: 'bold' })]}>
                                Test
                            </Text>
                        </ZStack>

                        <VStack modifiers={[padding({ horizontal: 20 })]}>
                            <Gauge
                                value={progressRatio}
                                modifiers={[gaugeStyle('linearCapacity'), tint('#FF9F0A')]}
                            />
                        </VStack>
                    </VStack>

                    {total === 0 ? (
                        <VStack
                            spacing={20}
                            alignment="center"
                            modifiers={[padding({ horizontal: 24, top: 40, bottom: 40 })]}>
                            <Spacer />
                            <VStack
                                spacing={16}
                                alignment="center"
                                modifiers={[
                                    padding({ horizontal: 24, vertical: 32 }),
                                    background(cardBgColor),
                                    cornerRadius(24),
                                ]}>
                                <Image
                                    systemName="tray"
                                    color="#8E8E93"
                                    size={48}
                                />
                                <Text
                                    modifiers={[
                                        font({ size: 22, weight: 'bold' }),
                                        foregroundStyle(textColor),
                                    ]}>
                                    No Cards in Set
                                </Text>
                                <Button
                                    modifiers={[
                                        buttonStyle('borderedProminent'),
                                        tint('#0A84FF'),
                                    ]}
                                    onPress={onBack}>
                                    <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                                        Done
                                    </Text>
                                </Button>
                            </VStack>
                            <Spacer />
                        </VStack>
                    ) : isFinished ? (
                        <VStack
                            spacing={12}
                            modifiers={[background(modalBgColor), padding({ vertical: 12 })]}>
                            <VStack
                                alignment="center"
                                spacing={6}
                                modifiers={[padding({ horizontal: 20, top: 8, bottom: 4 })]}>
                                <Image
                                    systemName={
                                        finalPercent >= 80
                                            ? 'checkmark.seal.fill'
                                            : 'chart.bar.fill'
                                    }
                                    color={finalPercent >= 80 ? '#30D158' : '#FF9F0A'}
                                    size={40}
                                />
                                <Text
                                    modifiers={[
                                        font({ size: 36, weight: 'bold' }),
                                        foregroundStyle(
                                            finalPercent >= 80 ? '#30D158' : '#FF9F0A'
                                        ),
                                    ]}>
                                    {`${finalPercent}%`}
                                </Text>
                                <Text
                                    modifiers={[
                                        font({ size: 17, weight: 'semibold' }),
                                        foregroundStyle(textColor),
                                    ]}>
                                    {`Score: ${score} / ${total}`}
                                </Text>
                                {lostMasteredCount > 0 ? (
                                    <Text
                                        modifiers={[
                                            font({ size: 13 }),
                                            foregroundStyle('#FF9F0A'),
                                            multilineTextAlignment('center'),
                                        ]}>
                                        {`${lostMasteredCount} card(s) lost learned status and are back in Learn mode.`}
                                    </Text>
                                ) : null}
                            </VStack>

                            <List modifiers={[listStyle('insetGrouped')]}>
                                <Section title="Test Results">
                                    {results.map((item, idx) => (
                                        <HStack
                                            key={item.card.id ?? String(idx)}
                                            spacing={10}
                                            alignment="center"
                                            modifiers={[padding({ vertical: 4 })]}>
                                            <Image
                                                systemName={
                                                    item.isCorrect
                                                        ? 'checkmark.circle.fill'
                                                        : 'xmark.circle.fill'
                                                }
                                                color={item.isCorrect ? '#30D158' : '#FF3B30'}
                                                size={18}
                                            />
                                            <VStack alignment="leading" spacing={2}>
                                                <HStack>
                                                    <Text
                                                        modifiers={[
                                                            font({ size: 16, weight: 'semibold' }),
                                                            foregroundStyle(textColor),
                                                            multilineTextAlignment('leading'),
                                                        ]}>
                                                        {item.card.term}
                                                    </Text>
                                                    <Spacer />
                                                </HStack>
                                                <HStack>
                                                    <Text
                                                        modifiers={[
                                                            font({ size: 14 }),
                                                            foregroundStyle('secondary'),
                                                            multilineTextAlignment('leading'),
                                                        ]}>
                                                        {item.card.definition}
                                                    </Text>
                                                    <Spacer />
                                                </HStack>
                                                {!item.isCorrect ? (
                                                    <HStack>
                                                        <Text
                                                            modifiers={[
                                                                font({ size: 13 }),
                                                                foregroundStyle('#FF3B30'),
                                                                multilineTextAlignment('leading'),
                                                            ]}>
                                                            {item.userAnswer
                                                                ? `Your answer: ${item.userAnswer}`
                                                                : 'Skipped'}
                                                        </Text>
                                                        <Spacer />
                                                    </HStack>
                                                ) : item.wasOverridden ? (
                                                    <HStack>
                                                        <Text
                                                            modifiers={[
                                                                font({ size: 12 }),
                                                                foregroundStyle('#30D158'),
                                                                multilineTextAlignment('leading'),
                                                            ]}>
                                                            {`Accepted ("${item.userAnswer}")`}
                                                        </Text>
                                                        <Spacer />
                                                    </HStack>
                                                ) : null}
                                                {item.lostMastered ? (
                                                    <HStack>
                                                        <Text
                                                            modifiers={[
                                                                font({ size: 12 }),
                                                                foregroundStyle('#FF9F0A'),
                                                                multilineTextAlignment('leading'),
                                                            ]}>
                                                            Learned status removed
                                                        </Text>
                                                        <Spacer />
                                                    </HStack>
                                                ) : null}
                                            </VStack>
                                        </HStack>
                                    ))}
                                </Section>
                            </List>

                            <HStack
                                spacing={12}
                                alignment="center"
                                modifiers={[padding({ horizontal: 20, top: 8, bottom: 28 })]}>
                                <Spacer />
                                <Button
                                    modifiers={[buttonStyle('bordered'), tint('#FF9F0A')]}
                                    onPress={handleRetake}>
                                    <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                                        Retake Test
                                    </Text>
                                </Button>

                                <Button
                                    modifiers={[
                                        buttonStyle('borderedProminent'),
                                        tint('#0A84FF'),
                                    ]}
                                    onPress={onBack}>
                                    <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                                        Done
                                    </Text>
                                </Button>
                                <Spacer />
                            </HStack>
                        </VStack>
                    ) : currentCard ? (
                        <WriteTask
                            key={`test_${testSessionId}_${currentIndex}_${getCardKey(currentCard)}`}
                            card={currentCard}
                            promptLabel="DEFINITION • TYPE THE TERM"
                            promptLabelColor="#FF9F0A"
                            accentTint="#FF9F0A"
                            allowDontKnow
                            allowCloseMatchOverride
                            blurOnSubmit
                            continueLabel={isLastCard ? 'See Results' : 'Continue'}
                            incorrectWarning={
                                hadMasteredBeforeAnswer ? 'Learned status removed' : null
                            }
                            onAttempt={handleTaskAttempt}
                            onComplete={handleTaskComplete}
                        />
                    ) : null}
        </VStack>
    );
}
