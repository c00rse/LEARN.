import {
    Button,
    Gauge,
    HStack,
    Image,
    List,
    Section,
    Spacer,
    Text,
    VStack,
    ZStack,
} from '@expo/ui/swift-ui';
import {
    background,
    buttonStyle,
    font,
    foregroundStyle,
    frame,
    gaugeStyle,
    glassEffect,
    listStyle,
    multilineTextAlignment,
    padding,
    preferredColorScheme,
    scaleEffect,
    tint,
} from '@expo/ui/swift-ui/modifiers';
import { useEffect, useState } from 'react';

import { useAppTheme } from '@/context/app-theme';

import { getDeckMasteryStats } from '@/services/deckService';
import { Deck } from '@/utils/storage';
import CreateSetModal from './create-set';

export type StudyMode = 'flashcards' | 'learn' | 'test';

interface StudySetModalProps {
    deck: Deck | null;
    onClose: () => void;
    onDeckUpdated?: (updatedDeck: Deck) => void;
    onSelectMode?: (mode: StudyMode, deck: Deck) => void;
}

// Modal szczegółów zestawu: prezentuje postęp opanowania (learned), edycję oraz uruchamianie pełnoekranowych trybów nauki.
export default function StudySetModal({
    deck,
    onClose,
    onDeckUpdated,
    onSelectMode,
}: StudySetModalProps) {
    const { isDark, preferredSwiftUIScheme, accentColor } = useAppTheme();

    const modalBgColor = isDark ? '#1C1C1E' : '#F2F2F7';
    const textColor = isDark ? '#FFFFFF' : '#000000';

    // Lokalna kopia zestawu zapobiega pustemu ekranowi podczas animacji zamykania BottomSheet.
    const [isEditing, setIsEditing] = useState(false);
    const [currentDeck, setCurrentDeck] = useState<Deck | null>(deck);

    useEffect(() => {
        if (deck) {
            setCurrentDeck(deck);
            setIsEditing(false);
        }
    }, [deck]);

    if (!currentDeck) return null;

    const handleDeckChange = (updated: Deck) => {
        setCurrentDeck(updated);
        onDeckUpdated?.(updated);
    };

    if (isEditing) {
        return (
            <CreateSetModal
                initialDeck={currentDeck}
                onClose={() => setIsEditing(false)}
                onSaved={(updatedDeck) => {
                    handleDeckChange(updatedDeck);
                    setIsEditing(false);
                }}
            />
        );
    }

    const {
        totalCards,
        masteredCards,
        ratio: masteryRatio,
        percentage: masteryPercentage,
    } = getDeckMasteryStats(currentDeck);
    const ringColor = masteryPercentage === 100 ? '#30D158' : accentColor;

    return (
        <VStack
            spacing={0}
            modifiers={[
                background(modalBgColor),
                preferredColorScheme(preferredSwiftUIScheme),
            ]}>
            <ZStack
                alignment="center"
                modifiers={[
                    background(modalBgColor),
                    padding({ horizontal: 20, top: 20, bottom: 8 }),
                ]}>
                <HStack alignment="center">
                    <Button modifiers={[buttonStyle('borderless')]} onPress={onClose}>
                        <HStack
                            alignment="center"
                            modifiers={[
                                frame({ width: 38, height: 38, alignment: 'center' }),
                                glassEffect({
                                    glass: { variant: 'regular', interactive: true },
                                    shape: 'circle',
                                }),
                            ]}>
                            <Image systemName="xmark" color={textColor} size={15} />
                        </HStack>
                    </Button>
                    <Spacer />
                    <Button
                        modifiers={[buttonStyle('borderless')]}
                        onPress={() => setIsEditing(true)}>
                        <HStack
                            alignment="center"
                            modifiers={[
                                padding({ horizontal: 14 }),
                                frame({ height: 38, alignment: 'center' }),
                                glassEffect({
                                    glass: { variant: 'regular', interactive: true },
                                    shape: 'capsule',
                                }),
                            ]}>
                            <Text
                                modifiers={[
                                    foregroundStyle(accentColor),
                                    font({ size: 16, weight: 'medium' }),
                                ]}>
                                Edit
                            </Text>
                        </HStack>
                    </Button>
                </HStack>

                <Text modifiers={[font({ size: 17, weight: 'bold' })]}>
                    Study Set
                </Text>
            </ZStack>

            <List modifiers={[listStyle('insetGrouped')]}>
                <Section>
                    <HStack alignment="center">
                        <Spacer />
                        <VStack
                            alignment="center"
                            spacing={24}
                            modifiers={[padding({ vertical: 24 })]}>
                            <VStack modifiers={[padding({ vertical: 28 })]}>
                                <Gauge
                                    value={masteryRatio}
                                    modifiers={[
                                        gaugeStyle('circularCapacity'),
                                        tint(ringColor),
                                        scaleEffect(2.2),
                                    ]}
                                    currentValueLabel={
                                        <Text
                                            modifiers={[
                                                font({ size: 13, weight: 'bold' }),
                                            ]}>
                                            {masteryPercentage}%
                                        </Text>
                                    }>
                                </Gauge>
                            </VStack>

                            <VStack alignment="center" spacing={6}>
                                <Text modifiers={[font({ size: 22, weight: 'bold' })]}>
                                    {currentDeck.title}
                                </Text>
                                <Text
                                    modifiers={[
                                        font({ size: 14 }),
                                        foregroundStyle('secondary'),
                                    ]}>
                                    {`${currentDeck.category} • ${masteredCards}/${totalCards} cards learned`}
                                </Text>
                                {currentDeck.description ? (
                                    <Text
                                        modifiers={[
                                            font({ size: 13 }),
                                            foregroundStyle('secondary'),
                                        ]}>
                                        {currentDeck.description}
                                    </Text>
                                ) : null}
                            </VStack>
                        </VStack>
                        <Spacer />
                    </HStack>
                </Section>

                <Section title="Study Modes">
                    <Button
                        modifiers={[buttonStyle('borderless')]}
                        onPress={() => onSelectMode?.('flashcards', currentDeck)}>
                        <HStack
                            spacing={14}
                            alignment="center"
                            modifiers={[padding({ vertical: 6 })]}>
                            <ZStack alignment="center">
                                <Image systemName="circle.fill" color={`${accentColor}25`} size={42} />
                                <Image
                                    systemName="rectangle.on.rectangle.angled"
                                    color={accentColor}
                                    size={20}
                                />
                            </ZStack>
                            <VStack alignment="leading" spacing={2}>
                                <Text
                                    modifiers={[
                                        font({ size: 17, weight: 'semibold' }),
                                        foregroundStyle(accentColor),
                                    ]}>
                                    Flashcards
                                </Text>
                                <Text
                                    modifiers={[
                                        font({ size: 13 }),
                                        foregroundStyle('secondary'),
                                        multilineTextAlignment('leading'),
                                    ]}>
                                    Flip through cards to review terms and definitions
                                </Text>
                            </VStack>
                            <Spacer />
                            <Image systemName="chevron.right" color="#8E8E93" size={14} />
                        </HStack>
                    </Button>

                    <Button
                        modifiers={[buttonStyle('borderless')]}
                        onPress={() => onSelectMode?.('learn', currentDeck)}>
                        <HStack
                            spacing={14}
                            alignment="center"
                            modifiers={[padding({ vertical: 6 })]}>
                            <ZStack alignment="center">
                                <Image systemName="circle.fill" color={`${accentColor}25`} size={42} />
                                <Image
                                    systemName="brain.head.profile"
                                    color={accentColor}
                                    size={20}
                                />
                            </ZStack>
                            <VStack alignment="leading" spacing={2}>
                                <Text
                                    modifiers={[
                                        font({ size: 17, weight: 'semibold' }),
                                        foregroundStyle(accentColor),
                                    ]}>
                                    Learn
                                </Text>
                                <Text
                                    modifiers={[
                                        font({ size: 13 }),
                                        foregroundStyle('secondary'),
                                        multilineTextAlignment('leading'),
                                    ]}>
                                    Active recall session adapting to your progress
                                </Text>
                            </VStack>
                            <Spacer />
                            <Image systemName="chevron.right" color="#8E8E93" size={14} />
                        </HStack>
                    </Button>

                    <Button
                        modifiers={[buttonStyle('borderless')]}
                        onPress={() => onSelectMode?.('test', currentDeck)}>
                        <HStack
                            spacing={14}
                            alignment="center"
                            modifiers={[padding({ vertical: 6 })]}>
                            <ZStack alignment="center">
                                <Image systemName="circle.fill" color={`${accentColor}25`} size={42} />
                                <Image
                                    systemName="checkmark.seal.fill"
                                    color={accentColor}
                                    size={20}
                                />
                            </ZStack>
                            <VStack alignment="leading" spacing={2}>
                                <Text
                                    modifiers={[
                                        font({ size: 17, weight: 'semibold' }),
                                        foregroundStyle(accentColor),
                                    ]}>
                                    Test
                                </Text>
                                <Text
                                    modifiers={[
                                        font({ size: 13 }),
                                        foregroundStyle('secondary'),
                                        multilineTextAlignment('leading'),
                                    ]}>
                                    Check your knowledge with a scored quiz
                                </Text>
                            </VStack>
                            <Spacer />
                            <Image systemName="chevron.right" color="#8E8E93" size={14} />
                        </HStack>
                    </Button>
                </Section>
            </List>
        </VStack>
    );
}