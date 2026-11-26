import React, { useState, useMemo, useRef } from 'react';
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
    MINI_SET_SIZE,
    type LessonStep,
    buildLessonSchedule,
    chunkCards,
    getCardKey,
    getUnmasteredCards,
    normalizeAnswer,
    shuffleCards,
} from '@/services/studyService';
import { Deck, Flashcard, updateLocalDeck } from '@/utils/storage';
import { StudyModeComponentProps } from './flashcards-mode';

type ScreenState = 'active' | 'summary' | 'final_review' | 'all_finished';

function SyncedTextField({
    placeholder,
    onTextChange,
    autoFocus = false,
    isDisabled = false,
    onSubmitAction,
}: {
    placeholder: string;
    onTextChange: (val: string) => void;
    autoFocus?: boolean;
    isDisabled?: boolean;
    onSubmitAction?: () => void;
}) {
    const nativeText = useNativeState('');
    return (
        <TextField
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

// Tryb aktywnej nauki: przetwarza wyłącznie karty bez statusu `mastered`,
// przeplatając kroki ABCD (ustawiające `known`) z krokami pisemnymi (ustawiającymi `mastered`).
export default function LearnMode({
    deck,
    onBack,
    onDeckUpdated,
}: StudyModeComponentProps) {
    const { isDark, preferredSwiftUIScheme, accentColor } = useAppTheme();

    const modalBgColor = isDark ? '#1C1C1E' : '#F2F2F7';
    const cardBgColor = isDark ? '#2C2C2E' : '#FFFFFF';
    const textColor = isDark ? '#FFFFFF' : '#000000';

    // Pełna lista kart służy wyłącznie jako pula dystraktorów w pytaniach ABCD, gdy nieopanowanych kart jest mniej niż 4.
    const fallbackCardsRef = useRef(deck.cards);
    const allCardsRef = useRef<Flashcard[]>(deck.cards);
    const [allCards, setAllCards] = useState<Flashcard[]>(deck.cards);
    const startedWithoutUnmasteredRef = useRef(
        deck.cards.every((c) => Boolean(c.mastered))
    );

    const [schedule, setSchedule] = useState<LessonStep[]>(() => {
        const unmastered = getUnmasteredCards(deck.cards);
        return buildLessonSchedule(chunkCards(unmastered, MINI_SET_SIZE));
    });

    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [screenState, setScreenState] = useState<ScreenState>(() =>
        deck.cards.some((c) => !c.mastered) ? 'active' : 'all_finished'
    );

    const [activeQueue, setActiveQueue] = useState<Flashcard[]>(
        () => schedule[0]?.cards ?? []
    );

    const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);

    const [typedAnswer, setTypedAnswer] = useState('');
    const [inputKey, setInputKey] = useState(0);
    const [writeResult, setWriteResult] = useState<'correct' | 'incorrect' | null>(null);
    const [hadMistakeOnCurrentCard, setHadMistakeOnCurrentCard] = useState(false);

    // Błędy w bieżącym kroku pisemnym blokują natychmiastowe nadanie `mastered` i trafiają do powtórki finałowej.
    const [missedInCurrentStep, setMissedInCurrentStep] = useState<Set<string>>(
        () => new Set()
    );
    const [missedWrittenCards, setMissedWrittenCards] = useState<Flashcard[]>([]);

    const currentStep = schedule[currentStepIndex];
    const currentCard = activeQueue[0];

    const totalInStage =
        screenState === 'final_review'
            ? missedWrittenCards.length
            : currentStep?.cards.length ?? 0;
    const completedInStage = Math.max(0, totalInStage - activeQueue.length);

    const stageProgress = useMemo(() => {
        if (screenState === 'all_finished' || screenState === 'summary') return 1;
        if (totalInStage === 0) return 1;
        return completedInStage / totalInStage;
    }, [screenState, completedInStage, totalInStage]);

    const updateCardStatus = async (
        targetCard: Flashcard,
        updates: Partial<Pick<Flashcard, 'known' | 'mastered'>>
    ) => {
        const targetKey = getCardKey(targetCard);
        const updatedAll = allCardsRef.current.map((c) =>
            getCardKey(c) === targetKey ? { ...c, ...updates } : c
        );

        allCardsRef.current = updatedAll;
        setAllCards(updatedAll);
        const updatedDeck: Deck = { ...deck, cards: updatedAll };
        await updateLocalDeck(updatedDeck);
        onDeckUpdated(updatedDeck);
    };

    // Buduje 4 opcje ABCD dla bieżącego słowa; przy małej liczbie nieopanowanych kart dobiera dystraktory z całej talii.
    const options = useMemo(() => {
        if (!currentCard || screenState !== 'active' || currentStep?.type !== 'choice') {
            return [];
        }

        const chunkDefs = currentStep.cards
            .filter((c) => c.definition !== currentCard.definition)
            .map((c) => c.definition);

        let selectedWrong = [...chunkDefs]
            .sort(() => Math.random() - 0.5)
            .slice(0, 3);

        if (selectedWrong.length < 3) {
            const needed = 3 - selectedWrong.length;
            const fallbackDefs = fallbackCardsRef.current
                .filter(
                    (c) =>
                        c.definition !== currentCard.definition &&
                        !selectedWrong.includes(c.definition)
                )
                .map((c) => c.definition)
                .sort(() => Math.random() - 0.5)
                .slice(0, needed);

            selectedWrong = [...selectedWrong, ...fallbackDefs];
        }

        return [currentCard.definition, ...selectedWrong].sort(
            () => Math.random() - 0.5
        );
    }, [currentCard, currentStep, screenState]);

    // Etap ABCD: poprawna odpowiedź nadaje status `known`, błędna odsyła kartę na koniec kolejki.
    const handleSelectOption = async (option: string) => {
        if (selectedAnswer !== null || !currentCard) return;
        setSelectedAnswer(option);

        if (option === currentCard.definition) {
            await updateCardStatus(currentCard, { known: true });
        }
    };

    const handleNextChoiceStep = () => {
        if (!currentCard) return;
        const isCorrect = selectedAnswer === currentCard.definition;
        setSelectedAnswer(null);

        if (isCorrect) {
            const nextQueue = activeQueue.slice(1);
            if (nextQueue.length === 0) {
                setActiveQueue([]);
                setScreenState('summary');
            } else {
                setActiveQueue(nextQueue);
            }
        } else {
            setActiveQueue((prev) => [...prev.slice(1), { ...prev[0] }]);
        }
    };

    // Etap pisemny i powtórka finałowa: bezbłędna odpowiedź nadaje `mastered`, błąd wymaga przepisania i powtórki na końcu.
    const handleCheckWrittenAnswer = async () => {
        if (writeResult === 'correct' || !currentCard || !typedAnswer.trim()) return;

        const isCorrect =
            normalizeAnswer(typedAnswer) === normalizeAnswer(currentCard.term);
        const cardKey = getCardKey(currentCard);

        if (isCorrect) {
            setWriteResult('correct');

            // Nadajemy mastered tylko jeśli nie było błędu przy tym słówku
            if (screenState === 'active' && currentStep?.type === 'write') {
                if (!hadMistakeOnCurrentCard && !missedInCurrentStep.has(cardKey)) {
                    await updateCardStatus(currentCard, {
                        known: true,
                        mastered: true,
                    });
                }
            } else if (screenState === 'final_review') {
                if (!hadMistakeOnCurrentCard) {
                    await updateCardStatus(currentCard, {
                        known: true,
                        mastered: true,
                    });
                }
            }
        } else {
            // Po błędzie wymuszamy poprawne przepisanie słowa, a następnie odsyłamy je na koniec kolejki.
            setWriteResult('incorrect');
            setHadMistakeOnCurrentCard(true);
            setTypedAnswer('');
            setInputKey((prev) => prev + 1);

            if (screenState === 'active' && currentStep?.type === 'write') {
                setMissedInCurrentStep((prev) => {
                    const next = new Set(prev);
                    next.add(cardKey);
                    return next;
                });

                setMissedWrittenCards((prev) => {
                    const alreadyAdded = prev.some((c) => getCardKey(c) === cardKey);
                    return alreadyAdded ? prev : [...prev, currentCard];
                });
            }
        }
    };

    const handleNextWrittenStep = () => {
        if (!currentCard || writeResult !== 'correct') return;

        const shouldRepeatLater = hadMistakeOnCurrentCard;

        setWriteResult(null);
        setHadMistakeOnCurrentCard(false);
        setTypedAnswer('');
        setInputKey((prev) => prev + 1);

        if (!shouldRepeatLater) {
            const nextQueue = activeQueue.slice(1);
            if (nextQueue.length === 0) {
                setActiveQueue([]);
                if (screenState === 'final_review') {
                    setScreenState('all_finished');
                } else {
                    setScreenState('summary');
                }
            } else {
                setActiveQueue(nextQueue);
            }
        } else {
            setActiveQueue((prev) => [...prev.slice(1), { ...prev[0] }]);
        }
    };

    // Przechodzi do kolejnego kroku harmonogramu, a po ostatnim kroku uruchamia powtórkę finałową dla błędnych słów.
    const handleContinueAfterSummary = () => {
        const nextIdx = currentStepIndex + 1;
        if (nextIdx < schedule.length) {
            const nextStep = schedule[nextIdx];
            setCurrentStepIndex(nextIdx);
            setSelectedAnswer(null);
            setTypedAnswer('');
            setWriteResult(null);
            setHadMistakeOnCurrentCard(false);
            setMissedInCurrentStep(new Set());
            setInputKey((prev) => prev + 1);

            const nextCards =
                nextStep.type === 'write'
                    ? shuffleCards(nextStep.cards)
                    : [...nextStep.cards];

            setActiveQueue(nextCards);
            setScreenState('active');
        } else if (missedWrittenCards.length > 0) {
            setActiveQueue(missedWrittenCards.map((c) => ({ ...c })));
            setTypedAnswer('');
            setWriteResult(null);
            setHadMistakeOnCurrentCard(false);
            setInputKey((prev) => prev + 1);
            setScreenState('final_review');
        } else {
            setScreenState('all_finished');
        }
    };

    const handleRestartAll = () => {
        const unmastered = getUnmasteredCards(allCardsRef.current);
        if (unmastered.length === 0) {
            setScreenState('all_finished');
            return;
        }
        const newSchedule = buildLessonSchedule(chunkCards(unmastered, MINI_SET_SIZE));
        setSchedule(newSchedule);
        setCurrentStepIndex(0);
        setActiveQueue(newSchedule[0]?.cards ?? []);
        setSelectedAnswer(null);
        setTypedAnswer('');
        setWriteResult(null);
        setHadMistakeOnCurrentCard(false);
        setMissedInCurrentStep(new Set());
        setMissedWrittenCards([]);
        setInputKey((prev) => prev + 1);
        setScreenState('active');
    };

    const hasRemainingUnmastered = allCards.some((c) => !c.mastered);

    const nextStepPreview = schedule[currentStepIndex + 1];

    const headerRightLabel = () => {
        if (screenState === 'all_finished') return 'Done';
        if (screenState === 'final_review') return `Review (${activeQueue.length} left)`;
        return `Step ${currentStepIndex + 1}/${schedule.length}`;
    };

    const nextButtonLabel = () => {
        if (nextStepPreview) {
            return nextStepPreview.type === 'write'
                ? `Write Set ${nextStepPreview.chunkIndex + 1}`
                : `Quiz Set ${nextStepPreview.chunkIndex + 1}`;
        }
        return missedWrittenCards.length > 0 ? 'Start Final Review' : 'Finish';
    };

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
                                        font({ size: 13, weight: 'semibold' }),
                                        foregroundStyle('secondary'),
                                    ]}>
                                    {headerRightLabel()}
                                </Text>
                            </HStack>

                            <Text modifiers={[font({ size: 17, weight: 'bold' })]}>
                                {screenState === 'final_review' ? 'Final Review' : 'Learn'}
                            </Text>
                        </ZStack>

                        <VStack modifiers={[padding({ horizontal: 20 })]}>
                            <Gauge
                                value={stageProgress}
                                modifiers={[
                                    gaugeStyle('linearCapacity'),
                                    tint(
                                        screenState === 'final_review'
                                            ? '#FF9F0A'
                                            : currentStep?.type === 'write'
                                                ? '#0A84FF'
                                                : '#30D158'
                                    ),
                                ]}
                            />
                        </VStack>
                    </VStack>

                    {screenState === 'all_finished' ? (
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
                                    systemName="checkmark.seal.fill"
                                    color="#30D158"
                                    size={56}
                                />

                                <Text
                                    modifiers={[
                                        font({ size: 24, weight: 'bold' }),
                                        foregroundStyle(textColor),
                                    ]}>
                                    {allCards.length === 0
                                        ? 'No Cards in Set'
                                        : startedWithoutUnmasteredRef.current
                                            ? 'All Cards Mastered!'
                                            : 'All Lessons Completed!'}
                                </Text>

                                <Text
                                    modifiers={[
                                        font({ size: 15 }),
                                        foregroundStyle('secondary'),
                                        multilineTextAlignment('center'),
                                    ]}>
                                    {allCards.length === 0
                                        ? 'Add cards to this set to start learning.'
                                        : startedWithoutUnmasteredRef.current
                                            ? 'All cards in this set already have mastered status. Take a Test to review them.'
                                            : 'Great job! You have mastered all words in this session.'}
                                </Text>

                                <HStack
                                    spacing={12}
                                    alignment="center"
                                    modifiers={[padding({ top: 8 })]}>
                                    {hasRemainingUnmastered ? (
                                        <Button
                                            modifiers={[buttonStyle('bordered'), tint('#0A84FF')]}
                                            onPress={handleRestartAll}>
                                            <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                                                Practice Remaining
                                            </Text>
                                        </Button>
                                    ) : null}

                                    <Button
                                        modifiers={[
                                            buttonStyle('borderedProminent'),
                                            tint('#30D158'),
                                        ]}
                                        onPress={onBack}>
                                        <Text modifiers={[font({ size: 16, weight: 'semibold' })]}>
                                            Back to Set
                                        </Text>
                                    </Button>
                                </HStack>
                            </VStack>

                            <Spacer />
                        </VStack>
                    ) : screenState === 'summary' && currentStep ? (
                        <VStack
                            spacing={12}
                            modifiers={[background(modalBgColor), padding({ vertical: 12 })]}>
                            <VStack
                                alignment="center"
                                spacing={6}
                                modifiers={[padding({ horizontal: 20, top: 8, bottom: 4 })]}>
                                <Image
                                    systemName={
                                        currentStep.type === 'write'
                                            ? 'star.circle.fill'
                                            : 'sparkles'
                                    }
                                    color={currentStep.type === 'write' ? '#30D158' : '#0A84FF'}
                                    size={32}
                                />
                                <Text
                                    modifiers={[
                                        font({ size: 20, weight: 'bold' }),
                                        foregroundStyle(textColor),
                                        multilineTextAlignment('center'),
                                    ]}>
                                    {currentStep.type === 'write'
                                        ? `Written Set ${currentStep.chunkIndex + 1} complete!`
                                        : `You learned ${currentStep.cards.length} new words!`}
                                </Text>
                                <Text
                                    modifiers={[
                                        font({ size: 13 }),
                                        foregroundStyle('secondary'),
                                    ]}>
                                    {currentStep.type === 'write'
                                        ? missedInCurrentStep.size > 0
                                            ? `${missedInCurrentStep.size} word(s) will be reviewed again at the end.`
                                            : `All ${currentStep.cards.length} words mastered on the first try!`
                                        : `You'll practice writing these words in a moment.`}
                                </Text>
                            </VStack>

                            <List modifiers={[listStyle('insetGrouped')]}>
                                <Section title={`Set ${currentStep.chunkIndex + 1} words`}>
                                    {currentStep.cards.map((word, idx) => {
                                        const wasMissed =
                                            currentStep.type === 'write' &&
                                            missedInCurrentStep.has(getCardKey(word));

                                        const iconName =
                                            currentStep.type === 'choice'
                                                ? 'checkmark.circle.fill'
                                                : wasMissed
                                                    ? 'clock.arrow.circlepath'
                                                    : 'star.circle.fill';

                                        const iconColor =
                                            currentStep.type === 'choice'
                                                ? '#0A84FF'
                                                : wasMissed
                                                    ? '#FF9F0A'
                                                    : '#30D158';

                                        return (
                                            <HStack
                                                key={word.id ?? String(idx)}
                                                spacing={10}
                                                alignment="center"
                                                modifiers={[padding({ vertical: 4 })]}>
                                                <Image
                                                    systemName={iconName as any}
                                                    color={iconColor}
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
                                                            {word.term}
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
                                                            {word.definition}
                                                        </Text>
                                                        <Spacer />
                                                    </HStack>
                                                </VStack>
                                            </HStack>
                                        );
                                    })}
                                </Section>
                            </List>

                            <HStack
                                alignment="center"
                                modifiers={[padding({ horizontal: 24, top: 8, bottom: 28 })]}>
                                <Spacer />
                                <Button
                                    modifiers={[
                                        buttonStyle('borderedProminent'),
                                        tint('#0A84FF'),
                                    ]}
                                    onPress={handleContinueAfterSummary}>
                                    <HStack
                                        spacing={8}
                                        alignment="center"
                                        modifiers={[padding({ horizontal: 24, vertical: 6 })]}>
                                        <Text modifiers={[font({ size: 17, weight: 'semibold' })]}>
                                            {nextButtonLabel()}
                                        </Text>
                                        <Image systemName="arrow.right" color="#FFFFFF" size={16} />
                                    </HStack>
                                </Button>
                                <Spacer />
                            </HStack>
                        </VStack>
                    ) : screenState === 'active' && currentStep?.type === 'choice' ? (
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
                                                foregroundStyle('secondary'),
                                            ]}>
                                            {`SET ${currentStep.chunkIndex + 1} • SELECT THE MATCHING DEFINITION`}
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
                                            {currentCard?.term ?? ''}
                                        </Text>
                                        <Spacer />
                                    </HStack>
                                </VStack>

                                <Spacer />
                                <Spacer />

                                <VStack spacing={10}>
                                    {options.map((option, idx) => {
                                        const isSelected = selectedAnswer === option;
                                        const isCorrectOption = option === currentCard?.definition;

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
                                                            systemName={'circle'}
                                                            color={'#ffffff00'}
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
                                                tint(
                                                    selectedAnswer === currentCard?.definition
                                                        ? '#30D158'
                                                        : '#FF9F0A'
                                                ),
                                                padding({ horizontal: 28, vertical: 36 }),
                                            ]}
                                            onPress={handleNextChoiceStep}>
                                            <HStack
                                                spacing={8}
                                                alignment="center"
                                                modifiers={[padding({ horizontal: 28, vertical: 6 })]}>
                                                <Text
                                                    modifiers={[font({ size: 17, weight: 'semibold' })]}>
                                                    Continue
                                                </Text>
                                                <Image
                                                    systemName="arrow.right"
                                                    color="#FFFFFF"
                                                    size={16}
                                                />
                                            </HStack>
                                        </Button>
                                    </HStack>
                                </VStack>
                            ) : null}
                        </ZStack>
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
                                                foregroundStyle(
                                                    screenState === 'final_review'
                                                        ? '#FF9F0A'
                                                        : '#0A84FF'
                                                ),
                                            ]}>
                                            {screenState === 'final_review'
                                                ? 'FINAL REVIEW • TYPE THE TERM'
                                                : `SET ${(currentStep?.chunkIndex ?? 0) + 1} • TYPE THE MATCHING TERM`}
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
                                        key={`write_input_${inputKey}`}
                                        placeholder={
                                            writeResult === 'incorrect'
                                                ? 'Type the correct spelling to continue...'
                                                : 'Type the term...'
                                        }
                                        autoFocus={writeResult !== 'correct'}
                                        isDisabled={writeResult === 'correct'}
                                        onTextChange={setTypedAnswer}
                                        onSubmitAction={handleCheckWrittenAnswer}
                                    />
                                </VStack>

                                {writeResult === 'correct' ? (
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
                                                    font({ size: 13 }),
                                                    foregroundStyle('secondary'),
                                                ]}>
                                                {hadMistakeOnCurrentCard ||
                                                    (screenState === 'active' &&
                                                        currentCard &&
                                                        missedInCurrentStep.has(getCardKey(currentCard)))
                                                    ? 'Good correction! You will review this word again.'
                                                    : 'Word mastered!'}
                                            </Text>
                                        </VStack>
                                        <Spacer />
                                    </HStack>
                                ) : writeResult === 'incorrect' ? (
                                    <VStack
                                        alignment="leading"
                                        spacing={8}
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
                                                Incorrect — type the correct spelling below
                                            </Text>
                                            <Spacer />
                                        </HStack>

                                        <VStack alignment="leading" spacing={2}>
                                            <Text
                                                modifiers={[
                                                    font({ size: 12, weight: 'semibold' }),
                                                    foregroundStyle('secondary'),
                                                ]}>
                                                CORRECT SPELLING:
                                            </Text>
                                            <Text
                                                modifiers={[
                                                    font({ size: 20, weight: 'bold' }),
                                                    foregroundStyle('#30D158'),
                                                ]}>
                                                {currentCard?.term ?? ''}
                                            </Text>
                                        </VStack>
                                    </VStack>
                                ) : null}

                                <Spacer />
                            </VStack>

                            <VStack>
                                <Spacer />
                                <HStack alignment="center">
                                    {writeResult === 'correct' ? (
                                        <Button
                                            modifiers={[
                                                buttonStyle('borderedProminent'),
                                                tint(hadMistakeOnCurrentCard ? '#FF9F0A' : '#30D158'),
                                                padding({ horizontal: 28, vertical: 36 }),
                                            ]}
                                            onPress={handleNextWrittenStep}>
                                            <HStack
                                                spacing={8}
                                                alignment="center"
                                                modifiers={[padding({ horizontal: 28, vertical: 6 })]}>
                                                <Text
                                                    modifiers={[font({ size: 17, weight: 'semibold' })]}>
                                                    Continue
                                                </Text>
                                                <Image
                                                    systemName="arrow.right"
                                                    color="#FFFFFF"
                                                    size={16}
                                                />
                                            </HStack>
                                        </Button>
                                    ) : (
                                        <Button
                                            modifiers={[
                                                buttonStyle('borderedProminent'),
                                                tint('#0A84FF'),
                                                disabled(!typedAnswer.trim()),
                                                padding({ horizontal: 28, vertical: 36 }),
                                            ]}
                                            onPress={handleCheckWrittenAnswer}>
                                            <HStack
                                                spacing={8}
                                                alignment="center"
                                                modifiers={[padding({ horizontal: 28, vertical: 6 })]}>
                                                <Text
                                                    modifiers={[font({ size: 17, weight: 'semibold' })]}>
                                                    Check Answer
                                                </Text>
                                            </HStack>
                                        </Button>
                                    )}
                                </HStack>
                            </VStack>
                        </ZStack>
                    )}
        </VStack>
    );
}