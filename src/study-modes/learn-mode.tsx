import React, { useState, useMemo, useRef } from 'react';
import * as Haptics from 'expo-haptics';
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
    GlassEffectContainer,
} from '@expo/ui/swift-ui';
import {
    listStyle,
    font,
    foregroundStyle,
    frame,
    buttonStyle,
    padding,
    background,
    gaugeStyle,
    glassEffect,
    tint,
    multilineTextAlignment,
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
    shuffleCards,
} from '@/services/studyService';
import {
    MultipleChoiceTask,
    WriteTask,
    type MultipleChoiceTaskResult,
    type WriteTaskAttempt,
    type WriteTaskResult,
} from '@/tasks';
import { Deck, Flashcard, updateLocalDeck } from '@/utils/storage';
import { StudyModeComponentProps } from './flashcards-mode';

type ScreenState = 'active' | 'summary' | 'final_review' | 'all_finished';

export interface LearnModeProps extends StudyModeComponentProps {
    onStartTest?: () => void;
}

// Tryb aktywnej nauki: przetwarza wyłącznie karty bez statusu `mastered`,
// przeplatając kroki ABCD (ustawiające `known`) z krokami pisemnymi (ustawiającymi `mastered`).
export default function LearnMode({
    deck,
    onBack,
    onDeckUpdated,
    onStartTest,
}: LearnModeProps) {
    const { isDark, preferredSwiftUIScheme, accentColor } = useAppTheme();

    const modalBgColor = isDark ? '#1C1C1E' : '#F2F2F7';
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
    // Unikalny licznik wymuszający świeży stan komponentu zadania nawet gdy ta sama karta powtarza się od razu.
    const [questionCounter, setQuestionCounter] = useState(0);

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

    // Etap ABCD: poprawna odpowiedź nadaje status `known`, błędna odsyła kartę na koniec kolejki.
    const handleChoiceSelect = async (_option: string, isCorrect: boolean) => {
        if (!currentCard || !isCorrect) return;
        await updateCardStatus(currentCard, { known: true });
    };

    const handleChoiceComplete = (result: MultipleChoiceTaskResult) => {
        if (!currentCard) return;
        setQuestionCounter((prev) => prev + 1);

        if (result.isCorrect) {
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
    const handleWriteAttempt = async (attempt: WriteTaskAttempt) => {
        if (!currentCard) return;
        const cardKey = getCardKey(currentCard);

        if (attempt.isCorrect) {
            // Nadajemy mastered tylko jeśli nie było błędu przy tym słówku
            if (screenState === 'active' && currentStep?.type === 'write') {
                if (!attempt.hadPreviousMistake && !missedInCurrentStep.has(cardKey)) {
                    await updateCardStatus(currentCard, {
                        known: true,
                        mastered: true,
                    });
                }
            } else if (screenState === 'final_review') {
                if (!attempt.hadPreviousMistake) {
                    await updateCardStatus(currentCard, {
                        known: true,
                        mastered: true,
                    });
                }
            }
            return;
        }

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
    };

    const handleWriteComplete = (result: WriteTaskResult) => {
        if (!currentCard) return;
        setQuestionCounter((prev) => prev + 1);

        if (!result.hadMistake) {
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
        setQuestionCounter((prev) => prev + 1);

        if (nextIdx < schedule.length) {
            const nextStep = schedule[nextIdx];
            setCurrentStepIndex(nextIdx);
            setMissedInCurrentStep(new Set());

            const nextCards =
                nextStep.type === 'write'
                    ? shuffleCards(nextStep.cards)
                    : [...nextStep.cards];

            setActiveQueue(nextCards);
            setScreenState('active');
        } else if (missedWrittenCards.length > 0) {
            setActiveQueue(missedWrittenCards.map((c) => ({ ...c })));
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
        setMissedInCurrentStep(new Set());
        setMissedWrittenCards([]);
        setQuestionCounter((prev) => prev + 1);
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
                                        screenState === 'all_finished'
                                            ? accentColor
                                            : screenState === 'final_review'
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
                            spacing={0}
                            alignment="center"
                            modifiers={[background(modalBgColor)]}>
                            <Spacer />

                            <HStack alignment="center">
                                <Spacer />

                                <VStack
                                    spacing={12}
                                    alignment="center"
                                    modifiers={[padding({ horizontal: 28, bottom: 72 })]}>
                                    <Image
                                        systemName="checkmark.seal.fill"
                                        color={accentColor}
                                        size={64}
                                    />

                                    <Text
                                        modifiers={[
                                            font({ size: 28, weight: 'bold' }),
                                            foregroundStyle(textColor),
                                            multilineTextAlignment('center'),
                                            padding({ top: 4 }),
                                        ]}>
                                        {allCards.length === 0
                                            ? 'No Cards in Set'
                                            : startedWithoutUnmasteredRef.current
                                                ? 'All Cards Learned!'
                                                : 'All Lessons Completed!'}
                                    </Text>

                                    <Text
                                        modifiers={[
                                            font({ size: 15 }),
                                            foregroundStyle('secondary'),
                                            multilineTextAlignment('center'),
                                            frame({ maxWidth: 280, alignment: 'center' }),
                                        ]}>
                                        {allCards.length === 0
                                            ? 'Add cards to this set to start learning.'
                                            : startedWithoutUnmasteredRef.current
                                                ? 'All cards in this set already have learned status. Take a Test to review them.'
                                                : 'Great job! You have learned all words in this session.'}
                                    </Text>

                                    <GlassEffectContainer spacing={12}>
                                        <HStack
                                            spacing={12}
                                            alignment="center"
                                            modifiers={[padding({ top: 16 })]}>
                                            <Button
                                                modifiers={[buttonStyle('borderless')]}
                                                onPress={() => {
                                                    Haptics.impactAsync(
                                                        Haptics.ImpactFeedbackStyle.Light
                                                    ).catch(() => {});
                                                    onBack();
                                                }}>
                                                <HStack
                                                    alignment="center"
                                                    modifiers={[
                                                        frame({ height: 48, alignment: 'center' }),
                                                        padding({ horizontal: 24 }),
                                                        glassEffect({
                                                            glass: {
                                                                variant: 'regular',
                                                                interactive: true,
                                                            },
                                                            shape: 'capsule',
                                                        }),
                                                    ]}>
                                                    <Text
                                                        modifiers={[
                                                            font({ size: 16, weight: 'semibold' }),
                                                            foregroundStyle(textColor),
                                                        ]}>
                                                        Back
                                                    </Text>
                                                </HStack>
                                            </Button>

                                            {hasRemainingUnmastered ? (
                                                <Button
                                                    modifiers={[buttonStyle('borderless')]}
                                                    onPress={() => {
                                                        Haptics.impactAsync(
                                                            Haptics.ImpactFeedbackStyle.Light
                                                        ).catch(() => {});
                                                        handleRestartAll();
                                                    }}>
                                                    <HStack
                                                        alignment="center"
                                                        modifiers={[
                                                            frame({ height: 48, alignment: 'center' }),
                                                            padding({ horizontal: 18 }),
                                                            glassEffect({
                                                                glass: {
                                                                    variant: 'regular',
                                                                    interactive: true,
                                                                    tint: accentColor,
                                                                },
                                                                shape: 'capsule',
                                                            }),
                                                        ]}>
                                                        <Text
                                                            modifiers={[
                                                                font({ size: 16, weight: 'semibold' }),
                                                                foregroundStyle('#FFFFFF'),
                                                            ]}>
                                                            Practice Remaining
                                                        </Text>
                                                    </HStack>
                                                </Button>
                                            ) : allCards.length > 0 && onStartTest ? (
                                                <Button
                                                    modifiers={[buttonStyle('borderless')]}
                                                    onPress={() => {
                                                        Haptics.impactAsync(
                                                            Haptics.ImpactFeedbackStyle.Light
                                                        ).catch(() => {});
                                                        onStartTest();
                                                    }}>
                                                    <HStack
                                                        alignment="center"
                                                        modifiers={[
                                                            frame({ height: 48, alignment: 'center' }),
                                                            padding({ horizontal: 20 }),
                                                            glassEffect({
                                                                glass: {
                                                                    variant: 'regular',
                                                                    interactive: true,
                                                                    tint: accentColor,
                                                                },
                                                                shape: 'capsule',
                                                            }),
                                                        ]}>
                                                        <Text
                                                            modifiers={[
                                                                font({ size: 16, weight: 'semibold' }),
                                                                foregroundStyle('#FFFFFF'),
                                                            ]}>
                                                            Start Test
                                                        </Text>
                                                    </HStack>
                                                </Button>
                                            ) : null}
                                        </HStack>
                                    </GlassEffectContainer>
                                </VStack>

                                <Spacer />
                            </HStack>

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
                                            : `All ${currentStep.cards.length} words learned on the first try!`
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
                    ) : screenState === 'active' && currentStep?.type === 'choice' && currentCard ? (
                        <MultipleChoiceTask
                            key={`choice_${questionCounter}_${getCardKey(currentCard)}`}
                            card={currentCard}
                            promptLabel={`SET ${currentStep.chunkIndex + 1} • SELECT THE MATCHING DEFINITION`}
                            optionPool={currentStep.cards}
                            fallbackPool={fallbackCardsRef.current}
                            onSelect={handleChoiceSelect}
                            onComplete={handleChoiceComplete}
                        />
                    ) : currentCard ? (
                        <WriteTask
                            key={`write_${questionCounter}_${getCardKey(currentCard)}`}
                            card={currentCard}
                            promptLabel={
                                screenState === 'final_review'
                                    ? 'FINAL REVIEW • TYPE THE TERM'
                                    : `SET ${(currentStep?.chunkIndex ?? 0) + 1} • TYPE THE MATCHING TERM`
                            }
                            promptLabelColor={
                                screenState === 'final_review' ? '#FF9F0A' : '#0A84FF'
                            }
                            accentTint="#0A84FF"
                            requireCorrection
                            correctSubtitle={(hadMistake) =>
                                hadMistake ||
                                (screenState === 'active' &&
                                    missedInCurrentStep.has(getCardKey(currentCard)))
                                    ? 'Good correction! You will review this word again.'
                                    : 'Word learned!'
                            }
                            onAttempt={handleWriteAttempt}
                            onComplete={handleWriteComplete}
                        />
                    ) : null}
        </VStack>
    );
}