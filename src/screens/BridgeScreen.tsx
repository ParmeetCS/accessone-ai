import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';
import { useBridgeStore, BridgeMode } from '../store/bridgeStore';
import { SignKitPanel } from '../components/signkit/SignKitPanel';

const MODE_TABS: Array<{ id: BridgeMode; title: string; subtitle: string }> = [
  { id: 'voice-to-sign', title: 'Voice → Sign', subtitle: 'Speech to ISL Avatar' },
  { id: 'sign-to-voice', title: 'Sign → Voice', subtitle: 'Camera to Speech' },
  { id: 'text-to-sign', title: 'Text → Sign', subtitle: 'Type to 3D Signer' },
];

export const BridgeScreen: React.FC = () => {
  const { colors, scaleFont } = useAppTheme();
  const bridgeMode = useBridgeStore((s) => s.bridgeMode);
  const setBridgeMode = useBridgeStore((s) => s.setBridgeMode);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Mode Switcher Ribbon: Voice → Sign, Sign → Voice, Text → Sign */}
        <View
          style={[
            styles.modeRibbonContainer,
            { backgroundColor: colors.surfaceContainerLow, borderColor: colors.border },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.modeTabsScroll}
          >
            {MODE_TABS.map((tab) => {
              const isActive = bridgeMode === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[
                    styles.modeTabBtn,
                    {
                      backgroundColor: isActive ? colors.primary : colors.surface,
                      borderColor: isActive ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setBridgeMode(tab.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`${tab.title}: ${tab.subtitle}`}
                >
                  <Text
                    style={[
                      styles.modeTabTitle,
                      {
                        color: isActive ? colors.onPrimary : colors.text,
                        fontSize: scaleFont(12),
                      },
                    ]}
                  >
                    {tab.title}
                  </Text>
                  <Text
                    style={[
                      styles.modeTabSubtitle,
                      {
                        color: isActive ? colors.primaryFixedDim : colors.textMuted,
                        fontSize: scaleFont(9),
                      },
                    ]}
                  >
                    {tab.subtitle}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Sign Kit modes: Voice → Sign, Sign → Voice, Text → Sign */}
        <SignKitPanel mode={bridgeMode} onModeChange={setBridgeMode} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  modeRibbonContainer: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 6,
  },
  modeTabsScroll: {
    flexDirection: 'row',
    gap: 8,
  },
  modeTabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 96,
  },
  modeTabTitle: {
    fontWeight: '700',
  },
  modeTabSubtitle: {
    marginTop: 2,
    fontWeight: '500',
  },
});
