import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Accessibility, Contrast, ShieldAlert } from 'lucide-react-native';
import { useAppTheme } from '../theme/ThemeContext';
import { useUserStore } from '../store/userStore';

export const PersistentHeader: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { colors, fontScale, scaleFont, isHighContrast, toggleHighContrast, cycleFontScale } = useAppTheme();
  const displayName = useUserStore((s) => s.displayName);
  const firstName = (displayName || 'there').split(' ')[0];

  const stepBtn = (label: string, active: boolean, onPress: () => void, a11y: string, hint: string) => (
    <TouchableOpacity
      style={[styles.stepBtn, active && { backgroundColor: colors.primary }]}
      onPress={onPress}
      accessibilityLabel={a11y}
      accessibilityHint={hint}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
    >
      <Text style={[styles.stepText, { color: active ? colors.onPrimary : colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background, paddingTop: Math.max(insets.top, 12) }]}
      accessible={false}
      accessibilityRole="header"
    >
      <View style={styles.row}>
        {/* Brand button + greeting */}
        <TouchableOpacity
          style={styles.left}
          onPress={() => navigation.navigate('Dashboard')}
          accessibilityLabel={`AccessOne AI home. Hello, ${firstName}`}
          accessibilityHint="Navigates to main dashboard"
          accessibilityRole="button"
          activeOpacity={0.7}
        >
          <View style={[styles.squareBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Accessibility size={19} color={colors.text} strokeWidth={2.2} />
          </View>
          <View style={styles.greeting}>
            <Text style={[styles.hello, { color: colors.text, fontSize: scaleFont(18) }]} numberOfLines={1}>
              Hello, {firstName}
            </Text>
            <Text style={[styles.brand, { color: colors.textMuted, fontSize: scaleFont(11) }]} numberOfLines={1}>
              AccessOne AI
            </Text>
          </View>
        </TouchableOpacity>

        {/* Right pill: text size, contrast, SOS */}
        <View style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.stepper} accessibilityRole="toolbar" accessibilityLabel="Text size controls">
            {stepBtn('A-', fontScale === 'sm', () => cycleFontScale('down'), 'Decrease text size', 'Scales font smaller across the app')}
            {stepBtn('Std', fontScale === 'std', () => cycleFontScale('std'), 'Standard text size', 'Resets text size to standard')}
            {stepBtn('A+', fontScale === 'lg' || fontScale === 'xl', () => cycleFontScale('up'), 'Increase text size', 'Scales font larger across the app')}
          </View>

          <TouchableOpacity
            style={[styles.iconBtn, { backgroundColor: isHighContrast ? colors.primary : colors.surfaceContainerLow }]}
            onPress={toggleHighContrast}
            accessibilityLabel={`Toggle High Contrast Mode. Currently ${isHighContrast ? 'enabled' : 'disabled'}`}
            accessibilityHint="Switches between light and maximum contrast black themes"
            accessibilityRole="switch"
            accessibilityState={{ checked: isHighContrast }}
            activeOpacity={0.75}
          >
            <Contrast size={17} color={isHighContrast ? colors.onPrimary : colors.text} strokeWidth={2.2} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.sosBtn, { backgroundColor: colors.sos }]}
            onPress={() => navigation.navigate('Safety')}
            accessibilityLabel="Emergency SOS Assistance shortcut"
            accessibilityHint="Immediately opens the Safety Assist emergency dispatch hub"
            accessibilityRole="button"
            activeOpacity={0.85}
          >
            <ShieldAlert size={15} color={colors.onSos} strokeWidth={2.5} />
            <Text style={[styles.sosText, { color: colors.onSos }]}>SOS</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    zIndex: 100,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 50,
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
  },
  squareBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#14141E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  greeting: { flexShrink: 1, minWidth: 0 },
  hello: { fontWeight: '600', letterSpacing: -0.3 },
  brand: { fontWeight: '500', marginTop: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#14141E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    minWidth: 28,
    height: 36,
    paddingHorizontal: 5,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 12, fontWeight: '700' },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 36,
    paddingHorizontal: 9,
    borderRadius: 11,
  },
  sosText: { fontWeight: '800', fontSize: 12, letterSpacing: 0.4 },
});
