/**
 * Settings card: edit the disabilities that decide which features are shown,
 * and view the guardian / NGO details captured during onboarding.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Accessibility, Building2, Check, Users } from 'lucide-react-native';
import { useAppTheme } from '../../theme/ThemeContext';
import { useUserStore } from '../../store/userStore';
import { DISABILITY_OPTIONS } from '../../constants/disabilities';
import { onboardingService, Guardian, NgoAffiliation } from '../../services/supabase/onboarding';
import type { DisabilityType } from '../../types/database';

const STATUS_STYLE = {
  pending: { bg: '#FEF3C7', fg: '#B45309', label: 'Verification pending' },
  verified: { bg: '#E6F6EC', fg: '#15803D', label: 'Verified' },
  rejected: { bg: '#FDECEC', fg: '#B91C1C', label: 'Not verified' },
} as const;

export const DisabilityProfileCard: React.FC = () => {
  const { colors, scaleFont } = useAppTheme();
  const user = useUserStore((s) => s.user);
  const saved = useUserStore((s) => s.profile?.disabilities) || [];
  const setDisabilities = useUserStore((s) => s.setDisabilities);
  const [selected, setSelected] = useState<DisabilityType[]>(saved);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [guardian, setGuardian] = useState<Guardian | null>(null);
  const [ngo, setNgo] = useState<NgoAffiliation | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    onboardingService.getGuardian(user.id).then(setGuardian);
    onboardingService.getNgo(user.id).then(setNgo);
  }, [user?.id]);

  const dirty = selected.slice().sort().join() !== saved.slice().sort().join();

  const save = async () => {
    setSaving(true);
    const res = await setDisabilities(selected);
    setSaving(false);
    setMessage(res.success ? { ok: true, text: 'Saved. Your tabs and home screen now match this profile.' } : { ok: false, text: res.error || 'Could not save.' });
  };

  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }];
  return (
    <View style={styles.wrap}>
      <View style={card}>
        <View style={styles.row}>
          <Accessibility size={18} color={colors.text} />
          <Text style={[styles.title, { color: colors.text, fontSize: scaleFont(16) }]}>My disability profile</Text>
        </View>
        <Text style={{ color: colors.textMuted, fontSize: scaleFont(13) }}>Only the features for these are shown in the app.</Text>
        <View style={styles.chips}>
          {DISABILITY_OPTIONS.map((d) => {
            const on = selected.includes(d.id);
            return (
              <TouchableOpacity
                key={d.id}
                onPress={() => setSelected((cur) => (on ? cur.filter((x) => x !== d.id) : [...cur, d.id]))}
                style={[styles.chip, { backgroundColor: on ? colors.primary : colors.surface, borderColor: on ? colors.primary : colors.border }]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                {on && <Check size={14} color={colors.onPrimary} />}
                <Text style={{ color: on ? colors.onPrimary : colors.text, fontWeight: '600', fontSize: scaleFont(13) }}>{d.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {dirty && (
          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: colors.primary, opacity: selected.length ? 1 : 0.5 }]}
            onPress={save}
            disabled={saving || !selected.length}
            accessibilityRole="button"
          >
            {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Save disability profile</Text>}
          </TouchableOpacity>
        )}
        {message && <Text style={{ color: message.ok ? colors.success : colors.sos, fontSize: scaleFont(13) }}>{message.text}</Text>}
      </View>

      {guardian && (
        <View style={card}>
          <View style={styles.row}>
            <Users size={18} color={colors.text} />
            <Text style={[styles.title, { color: colors.text, fontSize: scaleFont(16) }]}>Guardian</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: scaleFont(15), fontWeight: '600' }}>
            {guardian.full_name} · {guardian.relationship}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: scaleFont(13) }} onPress={() => Linking.openURL(`tel:${guardian.phone}`)}>
            {guardian.phone}
            {guardian.email ? `  ·  ${guardian.email}` : ''}
          </Text>
          {!!guardian.address && <Text style={{ color: colors.textMuted, fontSize: scaleFont(12) }}>{guardian.address}</Text>}
        </View>
      )}

      {ngo && (
        <View style={card}>
          <View style={styles.row}>
            <Building2 size={18} color={colors.text} />
            <Text style={[styles.title, { color: colors.text, fontSize: scaleFont(16), flex: 1 }]}>NGO</Text>
            <Text style={[styles.badge, { backgroundColor: STATUS_STYLE[ngo.verification_status].bg, color: STATUS_STYLE[ngo.verification_status].fg }]}>
              {STATUS_STYLE[ngo.verification_status].label}
            </Text>
          </View>
          <Text style={{ color: colors.text, fontSize: scaleFont(15), fontWeight: '600' }}>{ngo.ngo_name}</Text>
          {!!ngo.office_address && <Text style={{ color: colors.textSecondary, fontSize: scaleFont(13) }}>{ngo.office_address}</Text>}
          {ngo.office_latitude != null && ngo.office_longitude != null && (
            <Text
              style={{ color: colors.accent, fontWeight: '700', fontSize: scaleFont(13) }}
              onPress={() => Linking.openURL(`https://maps.google.com/?q=${ngo.office_latitude},${ngo.office_longitude}`)}
              accessibilityRole="link"
            >
              Office location: {Number(ngo.office_latitude).toFixed(5)}, {Number(ngo.office_longitude).toFixed(5)} · View on map
            </Text>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 12, marginBottom: 16 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40 },
  saveBtn: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
});
