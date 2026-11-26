import {
  BottomSheet,
  Group,
  Host,
} from '@expo/ui/swift-ui';
import {
  presentationDetents,
  presentationDragIndicator,
} from '@expo/ui/swift-ui/modifiers';
import * as Haptics from 'expo-haptics';
import { NativeTabs } from 'expo-router/native-tabs';
import { useState } from 'react';
import { View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useAppTheme } from '@/context/app-theme';
import CreateSetModal from '@/modals/create-set';

// Natywny pasek zakładek iOS wraz z odseparowanym przyciskiem akcji "+" (role="search" + disabled),
// który otwiera natywny SwiftUI BottomSheet tworzenia zestawu bez opuszczania bieżącej zakładki.
export default function AppTabs() {
  const { resolvedScheme, accentColor } = useAppTheme();
  const colors = Colors[resolvedScheme];
  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);

  return (
    <>
      <NativeTabs
        tintColor={accentColor}
        backgroundColor={colors.background}
        indicatorColor={colors.backgroundElement}
        labelStyle={{ selected: { color: accentColor } }}
        screenListeners={{
          tabPress: () => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
              () => {}
            );
          },
        }}>
        <NativeTabs.Trigger name="explore">
          <NativeTabs.Trigger.Label>Explore</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="globe.europe.africa.fill" md="globe" />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Learn</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf="rectangle.fill.on.rectangle.angled.fill"
            md="quiz"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="settings">
          <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger
          name="create"
          role="search"
          prominent
          disabled
          listeners={{
            tabPress: () => {
              setIsCreateModalVisible(true);
            },
          }}>
          <NativeTabs.Trigger.Label hidden>Create</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="plus" md="add" />
        </NativeTabs.Trigger>
      </NativeTabs>

      {/* Niewidoczny kontener SwiftUI zakotwiczający natywny BottomSheet bez blokowania dotyku na NativeTabs */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', width: 0, height: 0 }}>
        <Host style={{ width: 0, height: 0 }}>
          <BottomSheet
            isPresented={isCreateModalVisible}
            onIsPresentedChange={(presented) => {
              if (!presented) setIsCreateModalVisible(false);
            }}>
            <Group
              modifiers={[
                presentationDetents(['large']),
                presentationDragIndicator('visible'),
              ]}>
              <CreateSetModal onClose={() => setIsCreateModalVisible(false)} />
            </Group>
          </BottomSheet>
        </Host>
      </View>
    </>
  );
}
