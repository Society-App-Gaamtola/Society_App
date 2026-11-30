import { memo, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { common, surface } from '../styles/common';
import { colors, fonts, tones, themedStyles } from '../theme';
import {
  deleteFamilyMember,
  getFamilyMembers,
  inviteFamilyMember,
  saveFamilyMember,
  type ApiFamilyMember,
  type FamilyRelation,
  type ShareText,
} from '../api/user';
import { shareAnywhere } from '../services/share';
import { Ionicons } from '../icons';
import { formatDate, fromIsoDay, toIsoDay } from '../utils/date';
import { digitsOnly } from '../utils/validation';
import { showToast } from '../utils/toast';
import { AppHeader, EmptyState, FilterChips, FormField, InputField, MetaRow, OutlineButton, PickerField, Pill, PrimaryButton } from '../components';
import ModalSheet from '../components/sheets/ModalSheet';
import DatePickerSheet from '../components/sheets/DatePickerSheet';
import { useLanguage, useT } from '../i18n';

const RELATIONS: { value: FamilyRelation; label: string }[] = [
  { value: 'spouse', label: 'Spouse' },
  { value: 'son', label: 'Son' },
  { value: 'daughter', label: 'Daughter' },
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
  { value: 'brother', label: 'Brother' },
  { value: 'sister', label: 'Sister' },
  { value: 'grandparent', label: 'Grandparent' },
  { value: 'grandchild', label: 'Grandchild' },
  { value: 'other', label: 'Other' },
];
const RELATION_LABELS = RELATIONS.map((r) => r.label);
const relationLabel = (value: FamilyRelation) => RELATIONS.find((r) => r.value === value)?.label ?? 'Other';
const relationOf = (label: string) => RELATIONS.find((r) => r.label === label)?.value ?? 'other';

/** Whole years since the date of birth */
const ageOf = (day: string) => {
  const born = fromIsoDay(day);
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  if (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) years -= 1;
  return Math.max(0, years);
};

type Form = { id?: number; name: string; relation: FamilyRelation; dob: string | null; mobile: string };
const EMPTY_FORM: Form = { name: '', relation: 'spouse', dob: null, mobile: '' };

/**
 * The text goes to WhatsApp with the family member's number already chosen (wa.me/<country code + mobile>), or to
 * the phone's share sheet when there is no number or WhatsApp can't be opened
 */
async function sendInvite(member: Pick<ApiFamilyMember, 'country_code' | 'mobile_number'>, share: ShareText) {
  const phone = member.mobile_number ? digitsOnly(`${member.country_code ?? '+91'}${member.mobile_number}`) : '';
  if (phone) {
    try {
      await Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(share.message)}`);
      return;
    } catch {
      // no WhatsApp: the share sheet below
    }
  }
  await shareAnywhere(share.message);
}

const Separator = () => <View style={styles.separator} />;

/**
 * My Family (RFP 5A): the member's family members (GET / POST / PUT / DELETE /user/family-members), each with
 * "Send Request": an invitation to download the app, sent from the phone by WhatsApp or the share sheet
 * (PUT /user/family-members/:id/invite records it). Share App sends the same download link to anyone
 */
export default function FamilyScreen() {
  const t = useT();
  const language = useLanguage();
  const [members, setMembers] = useState<ApiFamilyMember[] | null>(null);
  const [max, setMax] = useState(20);
  const [share, setShare] = useState<ShareText | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await getFamilyMembers();
      setMembers(data.family_members);
      setMax(data.max);
      setShare(data.share);
      setError(false);
    } catch {
      setError(true);
    }
  }, [language]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const onInvite = useCallback(
    async (m: ApiFamilyMember) => {
      setBusyId(m.id);
      try {
        const { data } = await inviteFamilyMember(m.id);
        setMembers((list) => list?.map((x) => (x.id === m.id ? data.family_member : x)) ?? null);
        await sendInvite(data.family_member, data.share);
      } catch (e) {
        Alert.alert(t('Something went wrong'), e instanceof Error ? e.message : t('Please try again.'));
      } finally {
        setBusyId(null);
      }
    },
    [t],
  );

  const onEdit = useCallback(
    (m: ApiFamilyMember) => setForm({ id: m.id, name: m.name, relation: m.relation, dob: m.date_of_birth, mobile: m.mobile_number ?? '' }),
    [],
  );

  const onDelete = useCallback(
    (m: ApiFamilyMember) =>
      Alert.alert(t('Remove family member'), t('Remove {name} from your family list?', { name: m.name }), [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Remove'),
          style: 'destructive',
          onPress: () =>
            deleteFamilyMember(m.id)
              .then(({ message }) => {
                showToast(message);
                setMembers((list) => list?.filter((x) => x.id !== m.id) ?? null);
              })
              .catch((e) => Alert.alert(t('Could not delete'), e instanceof Error ? e.message : t('Please try again.'))),
        },
      ]),
    [t],
  );

  const renderItem = useCallback(
    ({ item }: { item: ApiFamilyMember }) => (
      <FamilyCard member={item} busy={busyId === item.id} onInvite={onInvite} onEdit={onEdit} onDelete={onDelete} />
    ),
    [busyId, onInvite, onEdit, onDelete],
  );

  const full = (members?.length ?? 0) >= max;

  return (
    <View style={common.screen}>
      <AppHeader leftType="back" rightIcons={['bell', 'avatar']} />
      <FlatList
        data={members ?? []}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Separator}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View>
            <View style={styles.titleRow}>
              <View style={common.flex}>
                <Text style={common.heading}>{t('My Family')}</Text>
                <Text style={common.subtextRelaxed}>{t('Add your family members and invite them to the society app.')}</Text>
              </View>
              <Pressable
                style={[styles.addButton, full && styles.addButtonOff]}
                onPress={() => (full ? Alert.alert(t('My Family'), t('You can add up to {max} family members.', { max })) : setForm(EMPTY_FORM))}
                accessibilityRole="button"
              >
                <Text style={styles.addButtonText}>{t('+ Add')}</Text>
              </Pressable>
            </View>

            <Pressable style={styles.shareCard} onPress={() => share && shareAnywhere(share.message)} disabled={!share} accessibilityRole="button">
              <View style={styles.shareIcon}>
                <Ionicons name="share-social-outline" size={22} color={colors.white} />
              </View>
              <View style={common.flex}>
                <Text style={styles.shareTitle}>{t('Share App')}</Text>
                <Text style={styles.shareText}>{t('Send the app download link to friends and relatives.')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.white} />
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          !members && !error ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : (
            <EmptyState
              icon={<Ionicons name={error ? 'cloud-offline-outline' : 'people-outline'} size={40} color={colors.lightGold} />}
              text={error ? "Couldn't load. Pull down to try again." : 'No family members added yet'}
            />
          )
        }
        renderItem={renderItem}
      />

      {form ? (
        <FamilySheet
          form={form}
          onClose={() => setForm(null)}
          onSaved={(saved, isNew) => {
            setForm(null);
            setMembers((list) => (isNew ? [...(list ?? []), saved] : (list ?? []).map((x) => (x.id === saved.id ? saved : x))));
          }}
        />
      ) : null}
    </View>
  );
}

type CardProps = {
  member: ApiFamilyMember;
  busy: boolean;
  onInvite: (m: ApiFamilyMember) => void;
  onEdit: (m: ApiFamilyMember) => void;
  onDelete: (m: ApiFamilyMember) => void;
};

const FamilyCard = memo(function FamilyCard({ member, busy, onInvite, onEdit, onDelete }: CardProps) {
  const t = useT();
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{member.name.slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={common.flex}>
          <Text style={styles.name}>{member.name}</Text>
          <Text style={styles.relation}>{t(relationLabel(member.relation))}</Text>
        </View>
        {member.on_app ? (
          <Pill label="On the app" tone={tones.success} />
        ) : member.invited_at ? (
          <Pill label="Invited" tone={tones.info} />
        ) : null}
      </View>
      {member.date_of_birth ? (
        <MetaRow
          icon="gift-outline"
          text={`${formatDate(fromIsoDay(member.date_of_birth))} · ${t('{years} years', { years: ageOf(member.date_of_birth) })}`}
        />
      ) : null}
      {member.mobile_number ? <MetaRow icon="call-outline" text={`${member.country_code ?? ''} ${member.mobile_number}`.trim()} /> : null}
      <View style={styles.actions}>
        {!member.on_app ? (
          <Pressable style={styles.action} onPress={() => onInvite(member)} disabled={busy} hitSlop={6} accessibilityRole="button">
            {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="paper-plane-outline" size={16} color={colors.primary} />}
            <Text style={[styles.actionText, styles.primary]}>{t(member.invited_at ? 'Send Again' : 'Send Request')}</Text>
          </Pressable>
        ) : null}
        <Pressable style={styles.action} onPress={() => onEdit(member)} hitSlop={6} accessibilityRole="button">
          <Ionicons name="create-outline" size={16} color={colors.textDark} />
          <Text style={styles.actionText}>{t('Edit')}</Text>
        </Pressable>
        <Pressable style={styles.action} onPress={() => onDelete(member)} hitSlop={6} accessibilityRole="button">
          <Ionicons name="trash-outline" size={16} color={colors.danger} />
          <Text style={[styles.actionText, styles.danger]}>{t('Remove')}</Text>
        </Pressable>
      </View>
    </View>
  );
});

/** Add / edit a family member in a bottom sheet */
function FamilySheet({ form, onClose, onSaved }: { form: Form; onClose: () => void; onSaved: (member: ApiFamilyMember, isNew: boolean) => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(form);
  const [errors, setErrors] = useState<{ name?: string; mobile?: string }>({});
  const [saving, setSaving] = useState(false);
  const [iosDate, setIosDate] = useState<Date | null>(null);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const pickDate = () => {
    const value = draft.dob ? fromIsoDay(draft.dob) : new Date(1990, 0, 1);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ mode: 'date', value, maximumDate: new Date(), onChange: (e, d) => e.type === 'set' && d && set('dob', toIsoDay(d)) });
    } else {
      setIosDate(value);
    }
  };

  const save = async () => {
    const found: typeof errors = {};
    if (draft.name.trim().length < 2) found.name = t('Please enter the name.');
    if (draft.mobile && !/^\d{7,15}$/.test(draft.mobile)) found.mobile = t('Enter a valid mobile number.');
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const { data, message } = await saveFamilyMember(
        { name: draft.name.trim(), relation: draft.relation, date_of_birth: draft.dob, mobile_number: draft.mobile || null },
        draft.id,
      );
      showToast(message);
      onSaved(data.family_member, !draft.id);
    } catch (e) {
      Alert.alert(t('Could not save'), e instanceof Error ? e.message : t('Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet visible animationType="slide" onClose={onClose} style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.sheetTitle}>{t(draft.id ? 'Edit Family Member' : 'Add Family Member')}</Text>
        <FormField label="Full Name" error={errors.name}>
          <InputField icon="person-outline" placeholder="Full name" value={draft.name} onChangeText={(v) => set('name', v)} maxLength={128} />
        </FormField>
        <FormField label="Relation">
          <FilterChips options={RELATION_LABELS} selected={relationLabel(draft.relation)} onSelect={(label) => set('relation', relationOf(label))} />
        </FormField>
        <FormField label="Date of Birth" required={false}>
          <PickerField icon="calendar-outline" placeholder="Choose date" value={draft.dob ? formatDate(fromIsoDay(draft.dob)) : undefined} onPress={pickDate} />
        </FormField>
        {draft.dob ? (
          <Pressable onPress={() => set('dob', null)} hitSlop={8}>
            <Text style={styles.clearDate}>{t('Clear date')}</Text>
          </Pressable>
        ) : null}
        <FormField label="Mobile Number" required={false} error={errors.mobile}>
          <InputField
            icon="call-outline"
            placeholder="For the app invitation on WhatsApp"
            value={draft.mobile}
            onChangeText={(v) => set('mobile', digitsOnly(v).slice(0, 15))}
            keyboardType="phone-pad"
          />
        </FormField>
        <View style={styles.buttons}>
          <OutlineButton title="Cancel" onPress={onClose} style={styles.half} />
          <PrimaryButton title="Save" onPress={save} loading={saving} style={styles.half} />
        </View>
      </ScrollView>
      {iosDate ? (
        <DatePickerSheet
          mode="date"
          value={iosDate}
          onChange={setIosDate}
          onCancel={() => setIosDate(null)}
          onDone={() => {
            set('dob', toIsoDay(iosDate));
            setIosDate(null);
          }}
        />
      ) : null}
    </ModalSheet>
  );
}

const styles = themedStyles(() => ({
  list: { padding: 16, paddingBottom: 32, flexGrow: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  addButton: { height: 34, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.primary, justifyContent: 'center', marginTop: 4 },
  addButtonOff: { opacity: 0.5 },
  addButtonText: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.white },
  shareCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.primary, borderRadius: 14, padding: 14, marginTop: 14, marginBottom: 16 },
  shareIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  shareTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.white },
  shareText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  loading: { marginVertical: 24 },
  separator: { height: 12 },
  card: { ...surface, padding: 12, gap: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 16, color: colors.primary },
  name: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textDark },
  relation: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionText: { fontFamily: fonts.medium, fontSize: 12, color: colors.textDark },
  danger: { color: colors.danger },
  primary: { color: colors.primary },
  sheet: { backgroundColor: colors.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '90%' },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.textDark, marginBottom: 12 },
  clearDate: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary, marginTop: -8, marginBottom: 12 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 6 },
  half: { flex: 1, width: 'auto' },
}));
