/**
 * Mandatory onboarding after authentication:
 *   1. About you   2. Disability   3. Guardian   4. NGO (optional, with live office location)
 *   5. Terms & conditions + on-screen signature
 * Everything is saved atomically via the `complete_onboarding` database function.
 */
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  LogOut,
  MapPin,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react-native';
import { useAppTheme } from '../theme/ThemeContext';
import { useUserStore } from '../store/userStore';
import { DISABILITY_OPTIONS, TERMS_VERSION } from '../constants/disabilities';
import { TERMS_SECTIONS } from '../constants/terms';
import { SignaturePad } from '../components/onboarding/SignaturePad';
import { AppLogo } from '../components/AppLogo';
import { APP_LANGUAGES, normalizeAppLanguage, useT } from '../i18n/translations';
import type { DisabilityType } from '../types/database';
import type { OnboardingPayload } from '../services/supabase/onboarding';

const STEPS = ['About you', 'Disability', 'Guardian', 'NGO', 'Terms & sign'] as const;
const RELATIONSHIPS = ['Parent', 'Spouse', 'Sibling', 'Child', 'Caregiver', 'Other'];
const ID_PROOFS = ['UDID card', 'Aadhaar', 'Other'];

type NgoLocation = { latitude: number; longitude: number; accuracy: number; capturedAt: string; address: string };

const isPhone = (v: string) => v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15;
const isEmail = (v: string) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export const OnboardingScreen: React.FC = () => {
  const { colors, scaleFont } = useAppTheme();
  const insets = useSafeAreaInsets();
  const displayName = useUserStore((s) => s.displayName);
  const language = useUserStore((s) => s.language);
  const setLanguage = useUserStore((s) => s.setLanguage);
  const activeLang = normalizeAppLanguage(language);
  const { t } = useT();
  const completeOnboarding = useUserStore((s) => s.completeOnboarding);
  const signOut = useUserStore((s) => s.signOut);
  const scrollRef = useRef<any>(null);

  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scrollLocked, setScrollLocked] = useState(false);

  // Step 1
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  // Step 2
  const [disabilities, setDisabilities] = useState<DisabilityType[]>([]);
  const [notes, setNotes] = useState('');
  // Step 3
  const [gName, setGName] = useState('');
  const [gRelation, setGRelation] = useState('Parent');
  const [gPhone, setGPhone] = useState('');
  const [gEmail, setGEmail] = useState('');
  const [gAddress, setGAddress] = useState('');
  const [gIdType, setGIdType] = useState('');
  const [gIdNumber, setGIdNumber] = useState('');
  // Step 4
  const [hasNgo, setHasNgo] = useState<boolean | null>(null);
  const [ngoMember, setNgoMember] = useState<'self' | 'guardian' | 'both'>('self');
  const [ngoName, setNgoName] = useState('');
  const [ngoReg, setNgoReg] = useState('');
  const [ngoContact, setNgoContact] = useState('');
  const [ngoPhone, setNgoPhone] = useState('');
  const [ngoEmail, setNgoEmail] = useState('');
  const [ngoAddress, setNgoAddress] = useState('');
  const [ngoLocation, setNgoLocation] = useState<NgoLocation | null>(null);
  const [locating, setLocating] = useState(false);
  // Step 5
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeData, setAgreeData] = useState(false);
  const [signerRole, setSignerRole] = useState<'self' | 'guardian'>('self');
  const [signerName, setSignerName] = useState(displayName || '');
  const [signature, setSignature] = useState<string | null>(null);

  const input = (extra?: object) => [
    styles.input,
    { borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, fontSize: scaleFont(16) },
    extra,
  ];

  const captureNgoLocation = async () => {
    setLocating(true);
    setError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setError('Location permission is needed to verify the NGO office.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      let address = '';
      try {
        const [place] = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        if (place) {
          address = [place.name, place.street, place.district, place.city, place.region, place.postalCode]
            .filter(Boolean)
            .join(', ');
        }
      } catch {}
      setNgoLocation({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy || 0),
        capturedAt: new Date(pos.timestamp || Date.now()).toISOString(),
        address,
      });
      if (!ngoAddress.trim() && address) setNgoAddress(address);
    } catch (e: any) {
      setError(`Could not get location: ${e?.message || e}`);
    } finally {
      setLocating(false);
    }
  };

  const validate = (): string | null => {
    if (step === 0) {
      if (phone.trim() && !isPhone(phone)) return 'Enter a valid phone number (7–15 digits).';
      if (dob.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) return 'Enter date of birth as YYYY-MM-DD.';
    }
    if (step === 1 && !disabilities.length) return 'Select at least one disability so we can show the right features.';
    if (step === 2) {
      if (gName.trim().length < 2) return "Enter the guardian's full name.";
      if (!isPhone(gPhone)) return "Enter the guardian's phone number (7–15 digits).";
      if (!isEmail(gEmail)) return "Enter a valid guardian email or leave it empty.";
    }
    if (step === 3) {
      if (hasNgo === null) return 'Choose whether you or your guardian belong to an NGO.';
      if (hasNgo) {
        if (ngoName.trim().length < 2) return 'Enter the NGO name.';
        if (ngoPhone.trim() && !isPhone(ngoPhone)) return 'Enter a valid NGO phone number.';
        if (!isEmail(ngoEmail)) return 'Enter a valid NGO email or leave it empty.';
        if (!ngoLocation) return 'Capture the live location at the NGO office for verification.';
      }
    }
    if (step === 4) {
      if (!agreeTerms || !agreeData) return 'Please accept both consent statements.';
      if (signerName.trim().length < 2) return 'Enter the name of the person signing.';
      if (!signature) return 'Please sign in the signature box.';
    }
    return null;
  };

  const next = async () => {
    const problem = validate();
    setError(problem);
    if (problem) return;
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const payload: OnboardingPayload = {
      disabilities,
      disability_notes: notes.trim() || undefined,
      phone: phone.trim() || undefined,
      date_of_birth: dob.trim() || undefined,
      guardian: {
        full_name: gName.trim(),
        relationship: gRelation,
        phone: gPhone.trim(),
        email: gEmail.trim() || undefined,
        address: gAddress.trim() || undefined,
        id_proof_type: gIdType || undefined,
        id_proof_number: gIdNumber.trim() || undefined,
      },
      ngo: hasNgo
        ? {
            affiliated_member: ngoMember,
            ngo_name: ngoName.trim(),
            registration_number: ngoReg.trim() || undefined,
            contact_person: ngoContact.trim() || undefined,
            phone: ngoPhone.trim() || undefined,
            email: ngoEmail.trim() || undefined,
            office_address: ngoAddress.trim() || undefined,
            office_latitude: ngoLocation?.latitude,
            office_longitude: ngoLocation?.longitude,
            location_accuracy_m: ngoLocation?.accuracy,
            location_captured_at: ngoLocation?.capturedAt,
          }
        : null,
      consent: {
        terms_version: TERMS_VERSION,
        signer_name: signerName.trim(),
        signer_role: signerRole,
        signature_svg: signature!,
        device_info: { platform: Platform.OS, version: String(Platform.Version), signed_at_local: new Date().toString() },
      },
    };
    setSaving(true);
    const res = await completeOnboarding(payload);
    setSaving(false);
    if (!res.success) setError(res.error || 'Could not save. Please try again.');
  };

  const back = () => {
    setError(null);
    if (step > 0) setStep(step - 1);
  };

  const Chip: React.FC<{ label: string; selected: boolean; onPress: () => void }> = ({ label, selected, onPress }) => (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border }]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '600', fontSize: scaleFont(13) }}>{label}</Text>
    </TouchableOpacity>
  );

  const Label: React.FC<{ text: string; required?: boolean }> = ({ text, required }) => (
    <Text style={[styles.label, { color: colors.text, fontSize: scaleFont(14) }]}>
      {text}
      {required ? <Text style={{ color: colors.sos }}> *</Text> : null}
    </Text>
  );

  const Check2: React.FC<{ checked: boolean; onPress: () => void; text: string }> = ({ checked, onPress, text }) => (
    <Pressable onPress={onPress} style={styles.checkRow} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View style={[styles.checkbox, { borderColor: checked ? colors.primary : colors.textMuted, backgroundColor: checked ? colors.primary : 'transparent' }]}>
        {checked && <Check size={16} color={colors.onPrimary} />}
      </View>
      <Text style={{ flex: 1, color: colors.text, fontSize: scaleFont(14), lineHeight: 20 }}>{text}</Text>
    </Pressable>
  );

  const StepIcon = [UserRound, Accessibility, Users, Building2, ShieldCheck][step];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.headerRow}>
          <AppLogo size={42} borderRadius={12} style={styles.iconBox} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.textMuted, fontSize: scaleFont(12), fontWeight: '600' }}>
              Step {step + 1} of {STEPS.length}
            </Text>
            <Text style={{ color: colors.text, fontSize: scaleFont(20), fontWeight: '700' }}>{STEPS[step]}</Text>
          </View>
          <TouchableOpacity onPress={signOut} style={styles.signOut} accessibilityRole="button" accessibilityLabel="Sign out">
            <LogOut size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
        <View style={styles.progress}>
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.progressSeg, { backgroundColor: i <= step ? colors.primary : colors.surfaceContainerHigh }]} />
          ))}
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!scrollLocked}
      >
        {step === 0 && (
          <View style={styles.gap}>
            <Text style={[styles.lead, { color: colors.textSecondary, fontSize: scaleFont(15) }]}>
              {t('helloPrefix')}, {displayName?.split(' ')[0] || t('guestName')}. A few details help us set up AccessOne for you. You can change them later in Settings.
            </Text>
            <Label text={t('settingsLanguageTitle')} />
            <View style={styles.chips}>
              {APP_LANGUAGES.map((item) => (
                <Chip
                  key={item.code}
                  label={item.nativeLabel}
                  selected={activeLang === item.code}
                  onPress={() => setLanguage(item.code)}
                />
              ))}
            </View>
            <Label text="Your mobile number" />
            <TextInput style={input()} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+91 98765 43210" placeholderTextColor={colors.textMuted} accessibilityLabel="Your mobile number" />
            <Label text="Date of birth (YYYY-MM-DD)" />
            <TextInput style={input()} value={dob} onChangeText={setDob} placeholder="2001-08-15" placeholderTextColor={colors.textMuted} keyboardType="numbers-and-punctuation" accessibilityLabel="Date of birth" />
          </View>
        )}

        {step === 1 && (
          <View style={styles.gap}>
            <Text style={[styles.lead, { color: colors.textSecondary, fontSize: scaleFont(15) }]}>
              Select every disability that applies. The app will show only the features you need.
            </Text>
            {DISABILITY_OPTIONS.map((d) => {
              const selected = disabilities.includes(d.id);
              return (
                <Pressable
                  key={d.id}
                  onPress={() => setDisabilities((cur) => (selected ? cur.filter((x) => x !== d.id) : [...cur, d.id]))}
                  style={[styles.option, { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border, borderWidth: selected ? 2 : 1 }]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${d.label}. ${d.description}`}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: scaleFont(16) }}>{d.label}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: scaleFont(13), marginTop: 2 }}>{d.description}</Text>
                  </View>
                  <View style={[styles.checkbox, { borderColor: selected ? colors.primary : colors.textMuted, backgroundColor: selected ? colors.primary : 'transparent' }]}>
                    {selected && <Check size={16} color={colors.onPrimary} />}
                  </View>
                </Pressable>
              );
            })}
            <Label text="Anything else we should know? (optional)" />
            <TextInput style={input({ minHeight: 80, textAlignVertical: 'top' })} multiline value={notes} onChangeText={setNotes} placeholder="e.g. Uses ISL, partial vision in left eye" placeholderTextColor={colors.textMuted} />
          </View>
        )}

        {step === 2 && (
          <View style={styles.gap}>
            <Text style={[styles.lead, { color: colors.textSecondary, fontSize: scaleFont(15) }]}>
              Your guardian or primary caregiver is contacted in emergencies and confirms these details.
            </Text>
            <Label text="Guardian full name" required />
            <TextInput style={input()} value={gName} onChangeText={setGName} placeholder="Full name" placeholderTextColor={colors.textMuted} accessibilityLabel="Guardian full name" />
            <Label text="Relationship" required />
            <View style={styles.chips}>
              {RELATIONSHIPS.map((r) => (
                <Chip key={r} label={r} selected={gRelation === r} onPress={() => setGRelation(r)} />
              ))}
            </View>
            <Label text="Guardian phone" required />
            <TextInput style={input()} value={gPhone} onChangeText={setGPhone} keyboardType="phone-pad" placeholder="+91 98765 43210" placeholderTextColor={colors.textMuted} accessibilityLabel="Guardian phone" />
            <Label text="Guardian email" />
            <TextInput style={input()} value={gEmail} onChangeText={setGEmail} keyboardType="email-address" autoCapitalize="none" placeholder="name@example.com" placeholderTextColor={colors.textMuted} />
            <Label text="Address" />
            <TextInput style={input({ minHeight: 70, textAlignVertical: 'top' })} multiline value={gAddress} onChangeText={setGAddress} placeholder="House, street, city, PIN" placeholderTextColor={colors.textMuted} />
            <Label text="ID proof (optional)" />
            <View style={styles.chips}>
              {ID_PROOFS.map((r) => (
                <Chip key={r} label={r} selected={gIdType === r} onPress={() => setGIdType(gIdType === r ? '' : r)} />
              ))}
            </View>
            {!!gIdType && (
              <TextInput style={input()} value={gIdNumber} onChangeText={setGIdNumber} autoCapitalize="characters" placeholder={`${gIdType} number`} placeholderTextColor={colors.textMuted} />
            )}
          </View>
        )}

        {step === 3 && (
          <View style={styles.gap}>
            <Text style={[styles.lead, { color: colors.textSecondary, fontSize: scaleFont(15) }]}>
              Do you or your guardian belong to an NGO or disability organisation?
            </Text>
            <View style={styles.chips}>
              <Chip label="Yes" selected={hasNgo === true} onPress={() => setHasNgo(true)} />
              <Chip label="No" selected={hasNgo === false} onPress={() => setHasNgo(false)} />
            </View>
            {hasNgo && (
              <>
                <Label text="Who is the member?" required />
                <View style={styles.chips}>
                  <Chip label="Me" selected={ngoMember === 'self'} onPress={() => setNgoMember('self')} />
                  <Chip label="My guardian" selected={ngoMember === 'guardian'} onPress={() => setNgoMember('guardian')} />
                  <Chip label="Both" selected={ngoMember === 'both'} onPress={() => setNgoMember('both')} />
                </View>
                <Label text="NGO name" required />
                <TextInput style={input()} value={ngoName} onChangeText={setNgoName} placeholder="e.g. Enable India" placeholderTextColor={colors.textMuted} />
                <Label text="Registration number" />
                <TextInput style={input()} value={ngoReg} onChangeText={setNgoReg} autoCapitalize="characters" placeholder="NGO Darpan / society reg. no." placeholderTextColor={colors.textMuted} />
                <Label text="Contact person" />
                <TextInput style={input()} value={ngoContact} onChangeText={setNgoContact} placeholder="Name" placeholderTextColor={colors.textMuted} />
                <Label text="NGO phone" />
                <TextInput style={input()} value={ngoPhone} onChangeText={setNgoPhone} keyboardType="phone-pad" placeholder="+91 …" placeholderTextColor={colors.textMuted} />
                <Label text="NGO email" />
                <TextInput style={input()} value={ngoEmail} onChangeText={setNgoEmail} keyboardType="email-address" autoCapitalize="none" placeholder="office@ngo.org" placeholderTextColor={colors.textMuted} />

                <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.rowCenter}>
                    <MapPin size={18} color={colors.text} />
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: scaleFont(15) }}>NGO office live location *</Text>
                  </View>
                  <Text style={{ color: colors.textMuted, fontSize: scaleFont(13), lineHeight: 19 }}>
                    Be at the NGO office and tap the button. Your current GPS location is recorded once to verify the office.
                  </Text>
                  {ngoLocation && (
                    <View style={[styles.locBox, { backgroundColor: colors.successContainer }]}>
                      <CheckCircle2 size={16} color={colors.success} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '700', fontSize: scaleFont(13) }}>
                          {ngoLocation.latitude.toFixed(6)}, {ngoLocation.longitude.toFixed(6)} (±{ngoLocation.accuracy} m)
                        </Text>
                        {!!ngoLocation.address && <Text style={{ color: colors.textSecondary, fontSize: scaleFont(12) }}>{ngoLocation.address}</Text>}
                        <Text style={{ color: colors.textMuted, fontSize: scaleFont(11) }}>Captured {new Date(ngoLocation.capturedAt).toLocaleString()}</Text>
                        <Text
                          style={{ color: colors.accent, fontSize: scaleFont(12), fontWeight: '700', marginTop: 4 }}
                          onPress={() => Linking.openURL(`https://maps.google.com/?q=${ngoLocation.latitude},${ngoLocation.longitude}`)}
                          accessibilityRole="link"
                        >
                          View on map
                        </Text>
                      </View>
                    </View>
                  )}
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { borderColor: colors.primary }]}
                    onPress={captureNgoLocation}
                    disabled={locating}
                    accessibilityRole="button"
                    accessibilityLabel="Capture live location of the NGO office"
                  >
                    {locating ? <ActivityIndicator color={colors.primary} /> : <MapPin size={18} color={colors.primary} />}
                    <Text style={{ color: colors.primary, fontWeight: '700', fontSize: scaleFont(14) }}>
                      {ngoLocation ? 'Capture again' : 'Capture office location'}
                    </Text>
                  </TouchableOpacity>
                  <Label text="Office address" />
                  <TextInput style={input({ minHeight: 70, textAlignVertical: 'top' })} multiline value={ngoAddress} onChangeText={setNgoAddress} placeholder="Filled from GPS; edit if needed" placeholderTextColor={colors.textMuted} />
                </View>
              </>
            )}
          </View>
        )}

        {step === 4 && (
          <View style={styles.gap}>
            <View style={[styles.terms, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <ScrollView nestedScrollEnabled style={{ maxHeight: 320 }} accessibilityLabel="Terms and conditions">
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: scaleFont(16), marginBottom: 8 }}>
                  Terms & Conditions for Users with Disabilities
                </Text>
                {TERMS_SECTIONS.map((t) => (
                  <View key={t.title} style={{ marginBottom: 12 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: scaleFont(14) }}>{t.title}</Text>
                    <Text style={{ color: colors.textSecondary, fontSize: scaleFont(13), lineHeight: 20, marginTop: 2 }}>{t.body}</Text>
                  </View>
                ))}
                <Text style={{ color: colors.textMuted, fontSize: scaleFont(11) }}>Version {TERMS_VERSION}</Text>
              </ScrollView>
            </View>
            <Check2 checked={agreeTerms} onPress={() => setAgreeTerms(!agreeTerms)} text="I have read (or had read to me) and agree to the Terms & Conditions." />
            <Check2
              checked={agreeData}
              onPress={() => setAgreeData(!agreeData)}
              text="I consent to AccessOne storing my disability, guardian and NGO details to personalise the app and keep me safe."
            />
            <Label text="Who is signing?" required />
            <View style={styles.chips}>
              <Chip label="Myself" selected={signerRole === 'self'} onPress={() => { setSignerRole('self'); setSignerName(displayName || ''); }} />
              <Chip label="Guardian on my behalf" selected={signerRole === 'guardian'} onPress={() => { setSignerRole('guardian'); setSignerName(gName); }} />
            </View>
            <Label text="Full name of signer" required />
            <TextInput style={input()} value={signerName} onChangeText={setSignerName} placeholder="Full name" placeholderTextColor={colors.textMuted} accessibilityLabel="Full name of signer" />
            <Label text="Digital signature" required />
            <SignaturePad onChange={setSignature} onDrawingChange={setScrollLocked} />
            <Text style={{ color: colors.textMuted, fontSize: scaleFont(12) }}>
              Signed on {new Date().toLocaleDateString()} · stored securely as your consent record
            </Text>
          </View>
        )}

        {error && <Text style={[styles.error, { color: colors.sos, fontSize: scaleFont(14) }]} accessibilityLiveRegion="assertive">{error}</Text>}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12), backgroundColor: colors.background }]}>
        {step > 0 && (
          <TouchableOpacity style={[styles.backBtn, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={back} accessibilityRole="button" accessibilityLabel="Back">
            <ArrowLeft size={20} color={colors.text} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.nextBtn, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]}
          onPress={next}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={step === STEPS.length - 1 ? 'Agree, sign and finish' : 'Continue'}
        >
          {saving ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: scaleFont(16) }}>
                {step === STEPS.length - 1 ? 'Agree, sign & finish' : 'Continue'}
              </Text>
              <ArrowRight size={18} color={colors.onPrimary} />
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  signOut: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', gap: 6 },
  progressSeg: { flex: 1, height: 5, borderRadius: 3 },
  body: { padding: 16, paddingBottom: 32 },
  gap: { gap: 12 },
  lead: { lineHeight: 22 },
  label: { fontWeight: '600', marginTop: 4 },
  input: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, minHeight: 50 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, minHeight: 40, justifyContent: 'center' },
  option: { borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72 },
  checkbox: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  checkRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 6, minHeight: 44 },
  card: { borderWidth: 1, borderRadius: 20, padding: 14, gap: 10, marginTop: 6 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  locBox: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, alignItems: 'flex-start' },
  secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderRadius: 24, minHeight: 48 },
  terms: { borderWidth: 1, borderRadius: 20, padding: 14 },
  error: { marginTop: 16, fontWeight: '600' },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  backBtn: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  nextBtn: { flex: 1, height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
