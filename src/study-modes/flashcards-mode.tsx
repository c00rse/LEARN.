import {
  Button,
  Gauge,
  GlassEffectContainer,
  Host,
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
  disabled,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  glassEffect,
  multilineTextAlignment,
  padding,
  preferredColorScheme,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { useAppTheme } from '@/context/app-theme';

import { clampFlashcardIndex } from '@/services/studyService';
import { Deck, updateLocalDeck } from '@/utils/storage';

export interface StudyModeComponentProps {
  deck: Deck;
  onBack: () => void;
  onDeckUpdated: (updatedDeck: Deck) => void;
}

export interface FlashcardsModeProps extends StudyModeComponentProps {
  onStartLearn?: () => void;
}

// Tryb fiszek z animacją obrotu 3D; zapamiętuje indeks ostatnio przeglądanej karty w `deck.flashcardsIndex`
// i nie modyfikuje statusów nauki kart (`known` / `mastered`).
export default function FlashcardsMode({
  deck,
  onBack,
  onDeckUpdated,
  onStartLearn,
}: FlashcardsModeProps) {
  const { isDark, preferredSwiftUIScheme, accentColor } = useAppTheme();

  const modalBgColor = isDark ? '#1C1C1E' : '#F2F2F7';
  const textColor = isDark ? '#FFFFFF' : '#000000';

  const cards = deck.cards;
  const totalCards = cards.length;
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());

  const [currentIndex, setCurrentIndex] = useState(() =>
    clampFlashcardIndex(deck.flashcardsIndex, totalCards)
  );
  const [isFinished, setIsFinished] = useState(totalCards === 0);

  // Wartość obrotu 3D karty: 0° = przód (term), 180° = tył (definition).
  const flipAnim = useRef(new Animated.Value(0)).current;
  const isFlippedRef = useRef(false);

  const resetCardFlip = () => {
    flipAnim.setValue(0);
    isFlippedRef.current = false;
  };

  // Kolejkujemy zapis pozycji w AsyncStorage, aby szybkie przeklikiwanie kart nie gubiło ostatniego indeksu.
  const persistPosition = (nextIndex: number) => {
    const updatedDeck: Deck = {
      ...deck,
      flashcardsIndex: nextIndex,
    };

    onDeckUpdated(updatedDeck);
    persistQueueRef.current = persistQueueRef.current
      .then(() => updateLocalDeck(updatedDeck))
      .catch(() => { });
  };

  const handleFlipCard = () => {
    const nextFlipped = !isFlippedRef.current;
    isFlippedRef.current = nextFlipped;

    Animated.spring(flipAnim, {
      toValue: nextFlipped ? 180 : 0,
      friction: 8,
      tension: 12,
      useNativeDriver: true,
    }).start();
  };

  const handleNext = () => {
    if (totalCards === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    resetCardFlip();

    if (currentIndex + 1 < totalCards) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      persistPosition(nextIndex);
    } else {
      setIsFinished(true);
      persistPosition(0);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
      resetCardFlip();
      const prevIndex = currentIndex - 1;
      setCurrentIndex(prevIndex);
      persistPosition(prevIndex);
    }
  };

  // Przełączanie widoczności stron w połowie obrotu (89–90°) zapobiega migotaniu przy animacji 3D.
  const frontRotateY = flipAnim.interpolate({
    inputRange: [0, 180],
    outputRange: ['0deg', '180deg'],
  });

  const backRotateY = flipAnim.interpolate({
    inputRange: [0, 180],
    outputRange: ['180deg', '360deg'],
  });

  const frontOpacity = flipAnim.interpolate({
    inputRange: [89, 90],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const backOpacity = flipAnim.interpolate({
    inputRange: [89, 90],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const currentCard = cards[currentIndex];
  const progressRatio = totalCards > 0 ? (currentIndex + 1) / totalCards : 0;

  const renderSwiftUICardFace = (isBack: boolean) => (
    <View pointerEvents="none" style={{ flex: 1, padding: 15, paddingBottom: 5 }}>
      <Host style={{ flex: 1, backgroundColor: 'transparent' }}>
        <ZStack
          modifiers={[
            padding({ horizontal: 24, vertical: 24 }),
            glassEffect({
              glass: { variant: 'regular', interactive: true },
              shape: 'roundedRectangle',
              cornerRadius: 24,
            }),
            preferredColorScheme(preferredSwiftUIScheme),
          ]}>
          <VStack>
            <HStack alignment="center">
              <Text
                modifiers={[
                  font({ size: 12, weight: 'bold' }),
                  foregroundStyle(isBack ? accentColor : 'secondary'),
                ]}>
                {isBack ? 'DEFINITION' : 'TERM'}
              </Text>

              <Spacer />
            </HStack>
            <Spacer />
          </VStack>
          <VStack><Spacer />
            <HStack alignment="center">
              <Spacer />
              <Text
                modifiers={[
                  font({ size: 28, weight: 'bold' }),
                  foregroundStyle(textColor),
                  multilineTextAlignment('center'),
                ]}>
                {isBack
                  ? currentCard?.definition ?? ''
                  : currentCard?.term ?? ''}
              </Text>
              <Spacer />
            </HStack>
            <Spacer />
          </VStack>
        </ZStack>
      </Host>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: modalBgColor }}>
      <View style={{ height: 82 }}>
        <Host style={{ flex: 1, backgroundColor: modalBgColor }}>
          <VStack
            spacing={10}
            modifiers={[
              background(modalBgColor),
              preferredColorScheme(preferredSwiftUIScheme),
            ]}>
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
                    <Text modifiers={[foregroundStyle(accentColor), font({ size: 17 })]}>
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
                  {isFinished ? 'Done' : `${currentIndex + 1} / ${totalCards}`}
                </Text>
              </HStack>

              <Text modifiers={[font({ size: 17, weight: 'bold' })]}>
                Flashcards
              </Text>
            </ZStack>

            <VStack modifiers={[padding({ horizontal: 20 })]}>
              <Gauge
                value={isFinished ? 1 : progressRatio}
                modifiers={[gaugeStyle('linearCapacity'), tint(accentColor)]}
              />
            </VStack>
          </VStack>
        </Host>
      </View>

      {isFinished ? (
        <Host
          alignment="center"
          colorScheme={preferredSwiftUIScheme ?? undefined}
          style={{ flex: 1, backgroundColor: modalBgColor }}>
          <VStack
            spacing={0}
            alignment="center"
            modifiers={[
              background(modalBgColor),
              preferredColorScheme(preferredSwiftUIScheme),
            ]}>
            <Spacer />

            <HStack alignment="center">
              <Spacer />

              <VStack
                spacing={12}
                alignment="center"
                modifiers={[padding({ horizontal: 28, bottom: 82 })]}>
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
                  Session Complete!
                </Text>

                <Text
                  modifiers={[
                    font({ size: 15 }),
                    foregroundStyle('secondary'),
                    multilineTextAlignment('center'),
                    frame({ maxWidth: 280, alignment: 'center' }),
                  ]}>
                  {totalCards === 0
                    ? 'There are no cards in this set yet.'
                    : `You have reviewed all ${totalCards} ${totalCards === 1 ? 'card' : 'cards'}`}
                </Text>

                <GlassEffectContainer spacing={12}>
                  <HStack
                    spacing={12}
                    alignment="center"
                    modifiers={[padding({ top: 16 })]}>
                    <Button
                      modifiers={[buttonStyle('borderless')]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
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
                          Restart
                        </Text>
                      </HStack>
                    </Button>

                    {totalCards > 0 && onStartLearn ? (
                      <Button
                        modifiers={[buttonStyle('borderless')]}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                          onStartLearn();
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
                            Start Learning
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
        </Host>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: 20, paddingBottom: 44 }}>
          <Pressable
            onPress={handleFlipCard}
            style={{ flex: 1, marginBottom: 20 }}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  backfaceVisibility: 'hidden',
                  opacity: frontOpacity,
                  transform: [{ perspective: 1200 }, { rotateY: frontRotateY }],
                },
              ]}>
              {renderSwiftUICardFace(false)}
            </Animated.View>

            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  backfaceVisibility: 'hidden',
                  opacity: backOpacity,
                  transform: [{ perspective: 1200 }, { rotateY: backRotateY }],
                },
              ]}>
              {renderSwiftUICardFace(true)}
            </Animated.View>
          </Pressable>

          <View style={{ height: 130 }}>
            <Host style={{ flex: 1, backgroundColor: modalBgColor }}>
              <VStack>
                <HStack alignment="center">
                  <Spacer />
                  <Text
                    modifiers={[
                      font({ size: 13 }),
                      foregroundStyle('secondary'),
                    ]}>
                    Tap card to flip
                  </Text>
                  <Spacer />
                </HStack>
                <HStack
                  alignment="center"
                  modifiers={[
                    background(modalBgColor),
                    padding({ top: 4, horizontal: 16 }),
                  ]}>
                  <Spacer />

                  <Button
                    modifiers={[
                      buttonStyle('borderless'),
                      disabled(currentIndex === 0),
                    ]}
                    onPress={handlePrev}>
                    <ZStack alignment="center">
                      <Image
                        systemName="circle.fill"
                        color={currentIndex === 0 ? '#8E8E9315' : `${accentColor}20`}
                        size={64}
                      />
                      <Image
                        systemName="arrow.left"
                        color={currentIndex === 0 ? '#8E8E9350' : accentColor}
                        size={24}
                      />
                    </ZStack>
                  </Button>

                  <Spacer />

                  {/* Niewidoczny element zachowuje dokładnie te same pozycje bocznych przycisków co w układzie 3-przyciskowym */}
                  <Image
                    systemName="circle.fill"
                    color="#00000000"
                    size={54}
                  />

                  <Spacer />

                  <Button
                    modifiers={[buttonStyle('borderless')]}
                    onPress={handleNext}>
                    <ZStack alignment="center">
                      <Image
                        systemName="circle.fill"
                        color={`${accentColor}20`}
                        size={64}
                      />
                      <Image
                        systemName="arrow.right"
                        color={accentColor}
                        size={24}
                      />
                    </ZStack>
                  </Button>

                  <Spacer />
                </HStack>
              </VStack>
            </Host>
          </View>
        </View>
      )}
    </View>
  );
}