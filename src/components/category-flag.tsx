import {
  Circle,
  HStack,
  Image,
  Rectangle,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  background,
  clipped,
  cornerRadius,
  foregroundStyle,
  frame,
  padding,
  rotationEffect,
} from '@expo/ui/swift-ui/modifiers';

import { useAppTheme } from '@/context/app-theme';

interface CategoryFlagProps {
  category: string;
  accentColor: string;
}

const FLAG_WIDTH = 31;
const FLAG_HEIGHT = 22;
const GAP = 1;

// Renderuje monochromatyczną flagę kategorii zbudowaną wyłącznie z odcieni koloru akcentu
// z miniaturową przerwą (1pt) oddzielającą sąsiednie pola.
export function CategoryFlag({ category, accentColor }: CategoryFlagProps) {
  const { isDark } = useAppTheme();
  const normalized = category.trim().toLowerCase();

  // Kolor tła wiersza listy używany jako delikatna przerwa między pasami flagi
  const gapColor = isDark ? '#2C2C2E' : '#FFFFFF';

  // Paleta odcieni (od najjaśniejszego po pełny kolor akcentu)
  const pale = `${accentColor}22`;
  const light = `${accentColor}4A`;
  const medium = `${accentColor}90`;
  const strong = accentColor;

  const renderPattern = () => {
    switch (normalized) {
      case 'polish':
        return (
          <VStack spacing={GAP}>
            <Rectangle
              modifiers={[
                foregroundStyle(pale),
                frame({ width: FLAG_WIDTH, height: 10.5 }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: FLAG_WIDTH, height: 10.5 }),
              ]}
            />
          </VStack>
        );

      case 'german':
        return (
          <VStack spacing={GAP}>
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: FLAG_WIDTH, height: 6.7 }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(medium),
                frame({ width: FLAG_WIDTH, height: 6.6 }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(light),
                frame({ width: FLAG_WIDTH, height: 6.7 }),
              ]}
            />
          </VStack>
        );

      case 'spanish':
        return (
          <VStack spacing={GAP}>
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: FLAG_WIDTH, height: 5 }),
              ]}
            />
            <ZStack alignment="leading">
              <Rectangle
                modifiers={[
                  foregroundStyle(light),
                  frame({ width: FLAG_WIDTH, height: 10 }),
                ]}
              />
              <ZStack alignment="center" modifiers={[padding({ leading: 6 })]}>
                <Circle
                  modifiers={[
                    foregroundStyle(gapColor),
                    frame({ width: 6, height: 6 }),
                  ]}
                />
                <Circle
                  modifiers={[
                    foregroundStyle(strong),
                    frame({ width: 4, height: 4 }),
                  ]}
                />
              </ZStack>
            </ZStack>
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: FLAG_WIDTH, height: 5 }),
              ]}
            />
          </VStack>
        );

      case 'french':
        return (
          <HStack spacing={GAP}>
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: 9.7, height: FLAG_HEIGHT }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(pale),
                frame({ width: 9.6, height: FLAG_HEIGHT }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(medium),
                frame({ width: 9.7, height: FLAG_HEIGHT }),
              ]}
            />
          </HStack>
        );

      case 'italian':
        return (
          <HStack spacing={GAP}>
            <Rectangle
              modifiers={[
                foregroundStyle(medium),
                frame({ width: 9.7, height: FLAG_HEIGHT }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(pale),
                frame({ width: 9.6, height: FLAG_HEIGHT }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: 9.7, height: FLAG_HEIGHT }),
              ]}
            />
          </HStack>
        );

      case 'japanese':
        return (
          <ZStack alignment="center">
            <Rectangle
              modifiers={[
                foregroundStyle(pale),
                frame({ width: FLAG_WIDTH, height: FLAG_HEIGHT }),
              ]}
            />
            <Circle
              modifiers={[
                foregroundStyle(gapColor),
                frame({ width: 12.5, height: 12.5 }),
              ]}
            />
            <Circle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: 10.5, height: 10.5 }),
              ]}
            />
          </ZStack>
        );

      case 'english':
        return (
          <ZStack alignment="center">
            <Rectangle
              modifiers={[
                foregroundStyle(pale),
                frame({ width: FLAG_WIDTH, height: FLAG_HEIGHT }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(gapColor),
                frame({ width: 42, height: 4.5 }),
                rotationEffect(35),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(gapColor),
                frame({ width: 42, height: 4.5 }),
                rotationEffect(-35),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(light),
                frame({ width: 42, height: 2.5 }),
                rotationEffect(35),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(light),
                frame({ width: 42, height: 2.5 }),
                rotationEffect(-35),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(gapColor),
                frame({ width: FLAG_WIDTH, height: 5.5 }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(gapColor),
                frame({ width: 5.5, height: FLAG_HEIGHT }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: FLAG_WIDTH, height: 3.5 }),
              ]}
            />
            <Rectangle
              modifiers={[
                foregroundStyle(strong),
                frame({ width: 3.5, height: FLAG_HEIGHT }),
              ]}
            />
          </ZStack>
        );

      default:
        return (
          <ZStack alignment="center">
            <Rectangle
              modifiers={[
                foregroundStyle(pale),
                frame({ width: FLAG_WIDTH, height: FLAG_HEIGHT }),
              ]}
            />
            <Image systemName="globe" color={strong} size={14} />
          </ZStack>
        );
    }
  };

  return (
    <ZStack
      alignment="center"
      modifiers={[
        frame({ width: FLAG_WIDTH + 2, height: FLAG_HEIGHT + 2, alignment: 'center' }),
        background(`${accentColor}35`),
        cornerRadius(5.5),
      ]}>
      <ZStack
        alignment="center"
        modifiers={[
          frame({ width: FLAG_WIDTH, height: FLAG_HEIGHT, alignment: 'center' }),
          background(gapColor),
          clipped(),
          cornerRadius(4.5),
        ]}>
        {renderPattern()}
      </ZStack>
    </ZStack>
  );
}
