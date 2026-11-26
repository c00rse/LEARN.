import React, { useState, useRef } from 'react';
import {
    List,
    Section,
    VStack,
    HStack,
    ZStack,
    Text,
    TextField,
    Button,
    Image,
    Spacer,
    Gauge,
    useNativeState,
    type TextFieldRef,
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
    disabled,
    onSubmit,
    preferredColorScheme,
} from '@expo/ui/swift-ui/modifiers';

import { useAppTheme } from '@/context/app-theme';

import {
    evaluateWrittenAnswer,
    getCardKey,
    shuffleCards,
} from '@/services/studyService';
import { Deck, Flashcard, updateLocalDeck } from '@/utils/storage';
import { StudyModeComponentProps } from './flashcards-mode';

interface TestResultItem {
    card: Flashcard;
    userAnswer: string;
    isCorrect: boolean;
    wasOverridden: boolean;
    lostMastered: boolean;
}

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
    const textFieldRef = useRef<TextFieldRef | null>(null);

    const [testCards, setTestCards] = useState<Flashcard[]>(() =>
        shuffleCards(deck.cards)
    );
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isFinished, setIsFinished] = useState(deck.cards.length === 0);

    const [typedAnswer, setTypedAnswer] = useState('');
    const [submittedAnswer, setSubmittedAnswer] = useState('');
    const [inputKey, setInputKey] = useState(0);
    const [answerState, setAnswerState] = useState<'correct' | 'incorrect' | null>(
        null
    );
    const [isCloseMatch, setIsCloseMatch] = useState(false);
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
        setTypedAnswer('');
        setSubmittedAnswer('');
        setAnswerState(null);
        setIsCloseMatch(false);
        setHadMasteredBeforeAnswer(false);
        setInputKey((prev) => prev + 1);

        if (currentIndex + 1 < total) {
            setCurrentIndex((prev) => prev + 1);
        } else {
            setIsFinished(true);
        }
    };

    // Sprawdza odpowiedź odległością Levenshteina; przy błędzie natychmiast odbiera karcie status `mastered`.
    const handleCheckAnswer = () => {
        if (answerState !== null || !currentCard || !typedAnswer.trim()) return;

        textFieldRef.current?.blur().catch(() => {});

        const trimmed = typedAnswer.trim();
        const evaluation = evaluateWrittenAnswer(trimmed, currentCard.term);

        setSubmittedAnswer(trimmed);

        if (evaluation.isExact) {
            setAnswerState('correct');
            setIsCloseMatch(false);
            setHadMasteredBeforeAnswer(false);
            return;
        }

        const latestCard = allCardsRef.current.find(
            (c) => getCardKey(c) === getCardKey(currentCard)
        );
        const wasMastered = Boolean(latestCard?.mastered);

        setHadMasteredBeforeAnswer(wasMastered);
        setIsCloseMatch(evaluation.isCloseMatch);
        setAnswerState('incorrect');

        if (wasMastered) {
            updateCardMastered(currentCard, false);
        }
    };

    const handleDontKnow = () => {
        if (answerState !== null || !currentCard) return;

        textFieldRef.current?.blur().catch(() => {});

        const latestCard = allCardsRef.current.find(
            (c) => getCardKey(c) === getCardKey(currentCard)
        );
        const wasMastered = Boolean(latestCard?.mastered);

        setSubmittedAnswer('');
        setHadMasteredBeforeAnswer(wasMastered);
        setIsCloseMatch(false);
        setAnswerState('incorrect');

        if (wasMastered) {
            updateCardMastered(currentCard, false);
        }
    };

    // Dostępne przy różnicy dokładnie 1 znaku: przywraca ewentualny status `mastered`, zalicza słowo i przechodzi dalej.
    const handleMarkAsRight = () => {
        if (answerState !== 'incorrect' || !isCloseMatch || !currentCard) return;

        if (hadMasteredBeforeAnswer) {
            updateCardMastered(currentCard, true);
        }

        advanceToNextCard({
            card: currentCard,
            userAnswer: submittedAnswer,
            isCorrect: true,
            wasOverridden: true,
            lostMastered: false,
        });
    };

    const handleNext = () => {
        if (answerState === null || !currentCard) return;

        advanceToNextCard({
            card: currentCard,
            userAnswer: submittedAnswer,
            isCorrect: answerState === 'correct',
            wasOverridden: false,
            lostMastered: answerState === 'incorrect' && hadMasteredBeforeAnswer,
        });
    };

    const handleRetake = () => {
        const nextCards = shuffleCards(allCardsRef.current);
        setTestCards(nextCards);
        setCurrentIndex(0);
        setIsFinished(nextCards.length === 0);
        setTypedAnswer('');
        setSubmittedAnswer('');
        setAnswerState(null);
        setIsCloseMatch(false);
        setHadMasteredBeforeAnswer(false);
        setResults([]);
        setInputKey((prev) => prev + 1);
    };

    const score = results.filter((r) => r.isCorrect).length;
    const lostMasteredCount = results.filter((r) => r.lostMastered).length;
    const finalPercent = total > 0 ? Math.round((score / total) * 100) : 0;
    const progressRatio =
        total === 0 || isFinished
            ? 1
            : (currentIndex + (answerState !== null ? 1 : 0)) / total;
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
                                padding({ horizontal: 20, top: 20, bottom: 4 }),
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
                                            Modes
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
                                        Back to Set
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
                                        {`${lostMasteredCount} card(s) lost mastered status and are back in Learn mode.`}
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
                                                            Mastered status removed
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
                                        Back to Set
                                    </Text>
                                </Button>
                                <Spacer />
                            </HStack>
                        </VStack>
                    ) : (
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
                                                foregroundStyle('#FF9F0A'),
                                            ]}>
                                            DEFINITION • TYPE THE TERM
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
                                            {currentCard?.definition ?? ''}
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
                                        key={`test_input_${inputKey}`}
                                        inputRef={textFieldRef}
                                        placeholder="Type the term..."
                                        autoFocus={answerState === null}
                                        isDisabled={answerState !== null}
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
                                                    font({ size: 14 }),
                                                    foregroundStyle('secondary'),
                                                ]}>
                                                {currentCard?.term ?? ''}
                                            </Text>
                                        </VStack>
                                        <Spacer />
                                    </HStack>
                                ) : answerState === 'incorrect' ? (
                                    <VStack
                                        alignment="leading"
                                        spacing={10}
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
                                                {isCloseMatch
                                                    ? 'Almost! Off by 1 character'
                                                    : 'Incorrect'}
                                            </Text>
                                            <Spacer />
                                        </HStack>

                                        {submittedAnswer ? (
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
                                                    font({ size: 11, weight: 'semibold' }),
                                                    foregroundStyle('secondary'),
                                                ]}>
                                                CORRECT TERM:
                                            </Text>
                                            <Text
                                                modifiers={[
                                                    font({ size: 20, weight: 'bold' }),
                                                    foregroundStyle('#30D158'),
                                                ]}>
                                                {currentCard?.term ?? ''}
                                            </Text>
                                        </VStack>

                                        {hadMasteredBeforeAnswer ? (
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
                                                    Mastered status removed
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
                                    {answerState === null ? (
                                        <>
                                            <Button
                                                modifiers={[
                                                    buttonStyle('bordered'),
                                                    tint('#8E8E93'),
                                                ]}
                                                onPress={handleDontKnow}>
                                                <HStack
                                                    alignment="center"
                                                    modifiers={[padding({ horizontal: 10, vertical: 6 })]}>
                                                    <Text
                                                        modifiers={[
                                                            font({ size: 16, weight: 'semibold' }),
                                                        ]}>
                                                        Don't know
                                                    </Text>
                                                </HStack>
                                            </Button>

                                            <Button
                                                modifiers={[
                                                    buttonStyle('borderedProminent'),
                                                    tint('#FF9F0A'),
                                                    disabled(!typedAnswer.trim()),
                                                ]}
                                                onPress={handleCheckAnswer}>
                                                <HStack
                                                    spacing={8}
                                                    alignment="center"
                                                    modifiers={[padding({ horizontal: 20, vertical: 6 })]}>
                                                    <Text
                                                        modifiers={[
                                                            font({ size: 17, weight: 'semibold' }),
                                                        ]}>
                                                        Check Answer
                                                    </Text>
                                                </HStack>
                                            </Button>
                                        </>
                                    ) : answerState === 'correct' ? (
                                        <Button
                                            modifiers={[
                                                buttonStyle('borderedProminent'),
                                                tint('#30D158'),
                                            ]}
                                            onPress={handleNext}>
                                            <HStack
                                                spacing={8}
                                                alignment="center"
                                                modifiers={[padding({ horizontal: 28, vertical: 6 })]}>
                                                <Text
                                                    modifiers={[
                                                        font({ size: 17, weight: 'semibold' }),
                                                    ]}>
                                                    {isLastCard ? 'See Results' : 'Continue'}
                                                </Text>
                                                <Image
                                                    systemName="arrow.right"
                                                    color="#FFFFFF"
                                                    size={16}
                                                />
                                            </HStack>
                                        </Button>
                                    ) : (
                                        <>
                                            {isCloseMatch ? (
                                                <Button
                                                    modifiers={[
                                                        buttonStyle('borderedProminent'),
                                                        tint('#30D158'),
                                                    ]}
                                                    onPress={handleMarkAsRight}>
                                                    <HStack
                                                        spacing={6}
                                                        alignment="center"
                                                        modifiers={[
                                                            padding({ horizontal: 14, vertical: 6 }),
                                                        ]}>
                                                        <Image
                                                            systemName="checkmark"
                                                            color="#FFFFFF"
                                                            size={15}
                                                        />
                                                        <Text
                                                            modifiers={[
                                                                font({
                                                                    size: 16,
                                                                    weight: 'semibold',
                                                                }),
                                                            ]}>
                                                            I'm right
                                                        </Text>
                                                    </HStack>
                                                </Button>
                                            ) : null}

                                            <Button
                                                modifiers={[
                                                    buttonStyle('borderedProminent'),
                                                    tint('#FF9F0A'),
                                                ]}
                                                onPress={handleNext}>
                                                <HStack
                                                    spacing={8}
                                                    alignment="center"
                                                    modifiers={[
                                                        padding({
                                                            horizontal: isCloseMatch ? 16 : 28,
                                                            vertical: 6,
                                                        }),
                                                    ]}>
                                                    <Text
                                                        modifiers={[
                                                            font({ size: 16, weight: 'semibold' }),
                                                        ]}>
                                                        {isLastCard ? 'See Results' : 'Continue'}
                                                    </Text>
                                                    <Image
                                                        systemName="arrow.right"
                                                        color="#FFFFFF"
                                                        size={16}
                                                    />
                                                </HStack>
                                            </Button>
                                        </>
                                    )}
                                </HStack>
                            </VStack>
                        </ZStack>
                    )}
        </VStack>
    );
}
