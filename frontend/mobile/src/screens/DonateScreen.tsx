import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import type { DonateStackParamList } from '../navigation/types';
import { common, surface } from '../styles/common';
import { colors, fonts, themedStyles } from '../theme';
import { DONATION_PRESETS, MAX_PAGE_SIZE, MEDIA, MIN_EXECUTIVE_DONATION } from '../config';
import { useAuth } from '../context/AuthContext';
import { useDonationSettings } from '../hooks/useDonationSettings';
import { createDonation, donationPurposeIcon, getMyDonations, METHOD_TO_API, submitDonationPayment, toMyDonation } from '../api/member';
import { isUtr, upiDonationNote, upiPayUrl } from '../services/upi';
import { mediaFolder, uploadMedia } from '../services/media';
import { receiptNo, type Donor } from '../services/receipt';
import { Ionicons, MaterialCommunityIcons, type IoniconName } from '../icons';
import type { DonationMethod, DonationPurpose, MyDonation } from '../types';
import { formatINR } from '../utils/format';
import { digitsOnly } from '../utils/validation';
import { AppHeader, FieldLabel, FilterChips, IconCircle, InputField, OutlineButton, PrimaryButton, StepIndicator } from '../components';
import PaymentMethodList from '../components/donate/PaymentMethodList';
import UpiQrCard from '../components/donate/UpiQrCard';
import DonationCard from '../components/donate/DonationCard';
import PaymentSuccess from '../components/donate/PaymentSuccess';
import { useT } from '../i18n';

const STEPS = ['Amount', 'Payment', 'Receipt'];

/** Until App Settings' purposes arrive (GET /user/donation-settings → purposes) */
const FALLBACK_PURPOSES: DonationPurpose[] = ['General Fund', 'Other'];

/** Methods paid outside the app, confirmed by entering the UPI transaction ID. */
const UPI_WAYS: DonationMethod[] = ['UPI App', 'QR Code'];

/** The UPI donation saved before paying: its id (receipt number DON042) goes in the UPI note */
type UpiDraft = { id: number; amount: number; purpose: string };
/** A saved, still unpaid UPI donation reopened from My Donations or the Payment History (Finish Payment) */
type ResumeDonation = NonNullable<NonNullable<DonateStackParamList['DonateMain']>['resume']>;
type Screenshot = { uri: string; mimeType?: string; fileSize?: number };

/** raw: the text is shown as it is (a server message, or the note the admin typed), not looked up with t() */
function InfoBox({ icon, text, raw }: { icon: IoniconName; text: string; raw?: boolean }) {
  const t = useT();
  return (
    <View style={styles.info}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={styles.infoText}>{raw ? text : t(text)}</Text>
    </View>
  );
}

/** UPI safety notice and the donor's declaration, shown with the UPI methods (client review: RFP item) */
const UPI_SAFETY_TIPS = [
  'Pay only to the society UPI ID shown here, and check the payee name before you pay.',
  'Never share your UPI PIN or OTP with anyone. The society will never ask for it.',
  'You never need your UPI PIN to receive money. Ignore calls or messages that ask for it.',
  'Enter the UTR only after your payment app shows the payment as successful.',
];

function UpiSafetyNotice({ upiId }: { upiId?: string }) {
  const t = useT();
  return (
    <View style={styles.safety} accessibilityRole="summary">
      <View style={styles.safetyHeader}>
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
        <Text style={styles.safetyTitle}>{t('Pay safely with UPI')}</Text>
      </View>
      {upiId ? <Text style={styles.safetyLine}>{t('Society UPI ID: {id}', { id: upiId })}</Text> : null}
      {UPI_SAFETY_TIPS.map((tip) => (
        <Text key={tip} style={styles.safetyLine}>
          • {t(tip)}
        </Text>
      ))}
      <Text style={styles.declaration}>
        {t("By submitting, you confirm that this is a voluntary donation from your own funds for the society's activities.")}
      </Text>
    </View>
  );
}

// Donate, on one screen: choose purpose and amount, then right below them how to pay (UPI app, QR code or cash at the
// office). Cash is saved as pending when confirmed, and the treasurer verifies it once paid at the office.
// Picking a UPI way saves the donation first ("pending", POST /user/donations) so its receipt number (DON042) goes in the UPI
// note and shows on the society's bank statement. The QR / UPI link is built here from the society's UPI ID (App
// Settings in the panel) with the chosen amount. After paying, the donor sends the 12-digit UTR and, if they want, a
// screenshot (PUT /user/donations/:id/payment): a loader, then a full-screen "payment done" animation with the
// thank-you (PaymentSuccess), which fades away to leave the donor's Payment History (GET /user/donations) here. The treasurer matches the UTR with the
// bank statement and verifies it; the donor is then notified.
export default function DonateScreen() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<DonateStackParamList>>();
  const route = useRoute<RouteProp<DonateStackParamList, 'DonateMain'>>();
  const { user } = useAuth();
  const donor: Donor = { name: user?.name ?? '', memberId: user?.memberId };
  const settings = useDonationSettings();
  const upi = settings?.upi ?? null;
  // The donation categories the admin set in App Settings (Garba, Sandhya Aarti, …), in their order
  const purposes = settings?.purposes?.length ? settings.purposes : FALLBACK_PURPOSES;
  const minExecutiveDonation = settings?.executive_min_donation ?? MIN_EXECUTIVE_DONATION;
  const [saving, setSaving] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where "Choose payment method" starts in the scroll view: picking a way scrolls the payment into view
  const methodsY = useRef(0);
  const [purpose, setPurpose] = useState<DonationPurpose>('');
  const [preset, setPreset] = useState<number | null>(DONATION_PRESETS[1]);
  const [custom, setCustom] = useState('');
  const [method, setMethod] = useState<DonationMethod | null>(null);
  const [draft, setDraft] = useState<UpiDraft | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [utr, setUtr] = useState('');
  const [utrError, setUtrError] = useState('');
  const [screenshot, setScreenshot] = useState<Screenshot | null>(null);
  const [receipt, setReceipt] = useState<MyDonation | null>(null);
  // The "payment done" animation is playing over the screen (the Payment History loads under it meanwhile)
  const [celebrating, setCelebrating] = useState(false);
  const [history, setHistory] = useState<MyDonation[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Keep the choice on one of today's purposes: the first one until the donor picks another (or the admin removed it)
  useEffect(() => {
    if (!purposes.includes(purpose) && !draft) setPurpose(purposes[0]);
  }, [purposes, purpose, draft]);

  const amount = custom ? Number(custom) : (preset ?? 0);
  const isUpi = !!method && UPI_WAYS.includes(method);
  // The saved donation still matches what is on screen
  const draftReady = !!draft && draft.amount === amount && draft.purpose === purpose;
  const donationNo = draftReady ? receiptNo(String(draft.id)) : undefined;
  const payUrl = donationNo ? upiPayUrl(upi, amount, upiDonationNote(donationNo)) : null;
  const step = receipt ? 3 : method ? 2 : 1;

  const scrollToTop = () => scrollRef.current?.scrollTo({ y: 0, animated: false });

  // A new amount or purpose closes the payment below: the donation saved for its QR was for the old one
  const resetPayment = () => {
    setMethod(null);
    setUtr('');
    setUtrError('');
    setCreateError(null);
  };
  const choosePurpose = (value: DonationPurpose) => {
    setPurpose(value);
    resetPayment();
  };
  const choosePreset = (value: number) => {
    setPreset(value);
    setCustom('');
    resetPayment();
  };
  const typeAmount = (text: string) => {
    setCustom(digitsOnly(text).replace(/^0+/, '').slice(0, 7));
    resetPayment();
  };
  const chooseMethod = (value: DonationMethod) => {
    setMethod(value);
    setUtrError('');
  };

  // A way picked (or a saved donation reopened): bring its QR / UPI button into view
  useEffect(() => {
    if (!method) return;
    const timer = setTimeout(() => scrollRef.current?.scrollTo({ y: methodsY.current, animated: true }), 100);
    return () => clearTimeout(timer);
  }, [method]);

  // A UPI donation saved before paying, reopened (My Donations or the Payment History → Finish Payment)
  const openPayment = (saved: ResumeDonation) => {
    setReceipt(null);
    setCelebrating(false);
    setHistory(null);
    setPurpose(saved.purpose);
    setPreset(null);
    setCustom(String(saved.amount));
    setMethod(saved.method);
    setDraft({ id: saved.id, amount: saved.amount, purpose: saved.purpose });
    setUtr('');
    setUtrError('');
    setCreateError(null);
    setScreenshot(null);
  };
  const resume = route.params?.resume;
  useEffect(() => {
    if (!resume) return;
    openPayment(resume);
    navigation.setParams({ resume: undefined });
  }, [resume]);

  // A UPI way picked: save the donation once, to get its ID for the QR / UPI link
  const startUpiDonation = async (way: DonationMethod) => {
    setCreating(true);
    setCreateError(null);
    try {
      const { data } = await createDonation({ amount, purpose, method: METHOD_TO_API[way] });
      setDraft({ id: data.donation.id, amount, purpose });
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : t('Please try again.'));
    } finally {
      setCreating(false);
    }
  };
  useEffect(() => {
    if (method && isUpi && upi && !draftReady && !creating && !createError) startUpiDonation(method);
  }, [method, isUpi, upi, draftReady, creating, createError]);

  const loadHistory = async () => {
    setHistoryError(null);
    try {
      const { data } = await getMyDonations(1, MAX_PAGE_SIZE);
      setHistory(data.donations.map(toMyDonation));
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : t('Could not load your donations.'));
    }
  };
  const openUpiApp = async () => {
    if (!payUrl) {
      return Alert.alert(t('UPI not set up yet'), t("Online UPI payments will start once the admin adds the society's UPI ID."));
    }
    try {
      await Linking.openURL(payUrl);
    } catch {
      Alert.alert(t('No UPI app found'), t('Please install a UPI app such as Google Pay, PhonePe or Paytm.'));
    }
  };

  const pickScreenshot = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MEDIA.maxBytes.image) {
      return Alert.alert(t('File too large'), t('Image must be smaller than 10MB.'));
    }
    setScreenshot({ uri: asset.uri, mimeType: asset.mimeType, fileSize: asset.fileSize });
  };

  // After paying: the UTR (+ the screenshot, uploaded to Cloudinary proofs/user_<id>/ first) goes to the treasurer.
  // A loader covers the screen meanwhile; then the "payment done" animation
  const submitUtr = async () => {
    if (!isUtr(utr)) return setUtrError(t('Enter the 12-digit UPI transaction ID (UTR) from your payment app.'));
    if (!draft || !user || saving) return;
    setSaving(true);
    try {
      const proofUrl = screenshot
        ? (await uploadMedia({ uri: screenshot.uri, kind: 'image', mimeType: screenshot.mimeType, fileSize: screenshot.fileSize }, mediaFolder('proof', user.id))).url
        : undefined;
      const { data } = await submitDonationPayment(draft.id, {
        reference_no: utr.trim(),
        method: method === 'UPI App' ? 'upi_app' : 'upi_qr',
        proof_url: proofUrl,
      });
      showReceipt(toMyDonation(data.donation));
    } catch (e) {
      // A UTR problem belongs next to the UTR box
      setUtrError(e instanceof Error ? e.message : t('Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  // Saved: the "payment done" animation plays, while the Payment History (this donation first) loads under it
  const showReceipt = (donation: MyDonation) => {
    setDraft(null);
    resetPayment();
    setScreenshot(null);
    setReceipt(donation);
    setCelebrating(true);
    setHistory(null);
    loadHistory();
    scrollToTop();
  };

  // Cash: paid at the office later, saved now as pending (the same loader, then the thank-you)
  const recordCash = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await createDonation({ amount, purpose, method: 'cash' });
      showReceipt(toMyDonation(data.donation));
    } catch (e) {
      Alert.alert(t('Could not save the donation'), e instanceof Error ? e.message : t('Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const startAgain = () => {
    resetPayment();
    setScreenshot(null);
    setReceipt(null);
    setCelebrating(false);
    setHistory(null);
    scrollToTop();
  };

  return (
    <View style={common.screen}>
      <AppHeader leftType="menu" rightIcons={['bell', 'avatar']} />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={common.heading}>{t('Donate')}</Text>
        <Text style={common.subtextRelaxed}>{t('Your support helps us organise festivals, aarti and cultural programmes.')}</Text>
        <StepIndicator steps={STEPS} current={step} />

        {!receipt ? (
          <>
            <View style={styles.banner}>
              <MaterialCommunityIcons name="hand-heart-outline" size={34} color={colors.white} />
              <View style={common.flex}>
                <Text style={styles.bannerTitle}>{t('Contribute to Society Activities')}</Text>
                <Text style={styles.bannerText}>{t('Every donation gets a receipt in My Donations.')}</Text>
              </View>
            </View>

            <FieldLabel text="Purpose" />
            <FilterChips options={purposes} selected={purpose} onSelect={choosePurpose} style={styles.chips} />

            <FieldLabel text="Amount" />
            <View style={styles.presets}>
              {DONATION_PRESETS.map((value) => {
                const active = !custom && preset === value;
                return (
                  <Pressable
                    key={value}
                    onPress={() => choosePreset(value)}
                    style={[styles.preset, active && styles.presetActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.presetText, active && styles.presetTextActive]}>{formatINR(value)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <InputField
              icon="cash-outline"
              placeholder="Or enter another amount"
              value={custom}
              onChangeText={typeAmount}
              keyboardType="number-pad"
              containerStyle={styles.gapTop}
            />

            <View onLayout={(e) => (methodsY.current = e.nativeEvent.layout.y)}>
              <Text style={styles.sectionTitle}>{t('Choose payment method')}</Text>
              {amount > 0 && purpose ? (
                <PaymentMethodList selected={method} onSelect={chooseMethod} />
              ) : (
                <InfoBox icon="information-circle-outline" text="Choose an amount to see the payment options." />
              )}
            </View>

            {method ? (
              <View style={styles.panel}>
                <View style={styles.summary}>
                  <IconCircle size={44}>
                    <MaterialCommunityIcons name={donationPurposeIcon(purpose)} size={22} color={colors.primary} />
                  </IconCircle>
                  <View style={common.flex}>
                    <Text style={styles.summaryAmount}>{formatINR(amount)}</Text>
                    <Text style={styles.summaryPurpose}>{isUpi && donationNo ? `${t(purpose)} · ${donationNo}` : t(purpose)}</Text>
                  </View>
                </View>

                {!isUpi ? (
                  <>
                    <InfoBox
                      icon="business-outline"
                      text="Pay at the Mandal office (7:00 PM – 9:00 PM). The treasurer will verify it and your receipt will appear in My Donations."
                    />
                    <PrimaryButton title={t('Confirm {amount} Cash Donation', { amount: formatINR(amount) })} icon="cash-outline" onPress={recordCash} loading={saving} />
                  </>
                ) : !upi ? (
                  <>
                    {method === 'QR Code' ? <UpiQrCard amount={amount} url={null} upi={upi} /> : null}
                    <InfoBox icon="information-circle-outline" text="UPI opens once the admin adds the society's UPI ID." />
                  </>
                ) : !draftReady ? (
                  createError ? (
                    <>
                      <InfoBox icon="alert-circle-outline" text={createError} raw />
                      <OutlineButton title="Try Again" icon="refresh" onPress={() => setCreateError(null)} />
                    </>
                  ) : (
                    <View style={styles.preparing}>
                      <ActivityIndicator color={colors.primary} />
                      <Text style={styles.infoText}>{t('Preparing your donation ID…')}</Text>
                    </View>
                  )
                ) : (
                  <>
                    {method === 'QR Code' ? (
                      <UpiQrCard amount={amount} url={payUrl} upi={upi} donationNo={donationNo} />
                    ) : (
                      <PrimaryButton title={t('Pay {amount} with UPI App', { amount: formatINR(amount) })} icon="phone-portrait-outline" onPress={openUpiApp} />
                    )}
                    {upi.display_note ? <InfoBox icon="information-circle-outline" text={upi.display_note} raw /> : null}

                    <UpiSafetyNotice upiId={upi.upi_id} />
                    <FieldLabel text="UPI Transaction ID (UTR)" />
                    <InputField
                      icon="receipt-outline"
                      placeholder="12-digit number from your UPI app"
                      value={utr}
                      onChangeText={(text) => {
                        setUtr(digitsOnly(text).slice(0, 12));
                        setUtrError('');
                      }}
                      keyboardType="number-pad"
                      error={!!utrError}
                    />
                    {utrError ? <Text style={styles.error}>{t(utrError)}</Text> : null}

                    <FieldLabel text="Payment Screenshot (optional)" />
                    {screenshot ? (
                      <View style={styles.shot}>
                        <Image source={{ uri: screenshot.uri }} style={styles.shotImage} resizeMode="cover" />
                        <Text style={[styles.infoText, common.flex]}>{t('Screenshot added')}</Text>
                        <Pressable onPress={() => setScreenshot(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Remove')}>
                          <Ionicons name="close-circle" size={22} color={colors.mutedIcon} />
                        </Pressable>
                      </View>
                    ) : (
                      <OutlineButton title="Add Screenshot" icon="image-outline" onPress={pickScreenshot} />
                    )}

                    <PrimaryButton title="I've Paid – Submit" icon="checkmark-done-outline" onPress={submitUtr} loading={saving} />
                  </>
                )}
              </View>
            ) : null}

            <OutlineButton title="My Donations & Receipts" icon="receipt-outline" onPress={() => navigation.navigate('MyDonations')} style={styles.gapTopLarge} />

            {user?.role === 'member' ? (
              <Pressable style={styles.note} onPress={() => navigation.navigate('ExecutiveRequest')} accessibilityRole="button">
                <Ionicons name="ribbon-outline" size={22} color={colors.primary} />
                <Text style={styles.noteText}>
                  {t('Members who donate {amount} or more can apply to become an Executive.', { amount: formatINR(minExecutiveDonation) })}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedIcon} />
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <OutlineButton title="Make Another Donation" icon="heart-outline" onPress={startAgain} style={styles.gapTop} />

            <Text style={styles.sectionTitle}>{t('Payment History')}</Text>
            {history ? (
              <View style={styles.history}>
                {history.map((d) => (
                  <DonationCard
                    key={d.id}
                    donation={d}
                    donor={donor}
                    onFinish={() =>
                      openPayment({ id: Number(d.id), amount: d.amount, purpose: d.purpose, method: d.method === 'UPI App' ? 'UPI App' : 'QR Code' })
                    }
                  />
                ))}
              </View>
            ) : historyError ? (
              <>
                <InfoBox icon="cloud-offline-outline" text={historyError} raw />
                <OutlineButton title="Try Again" icon="refresh" onPress={loadHistory} style={styles.gapTop} />
              </>
            ) : (
              <View style={styles.preparing}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.infoText}>{t('Loading your payment history…')}</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {receipt && celebrating ? <PaymentSuccess donation={receipt} onDone={() => setCelebrating(false)} /> : null}

      {saving ? (
        <View style={styles.overlay} accessibilityLiveRegion="polite">
          <View style={styles.overlayCard}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.overlayText}>{t('Confirming your payment…')}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  content: { padding: 16, paddingBottom: 32 },
  gapTop: { marginTop: 12 },
  gapTopLarge: { marginTop: 20 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primary,
    borderRadius: 14,
    padding: 16,
    marginTop: 16,
    marginBottom: 18,
  },
  bannerTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.white },
  bannerText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  chips: { marginTop: 6, marginBottom: 18 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  preset: { ...surface, width: '30%', flexGrow: 1, height: 46, alignItems: 'center', justifyContent: 'center' },
  presetActive: { backgroundColor: colors.tint, borderColor: colors.primary },
  presetText: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textDark },
  presetTextActive: { color: colors.primary },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.noteBackground,
    borderRadius: 12,
    padding: 12,
    marginTop: 18,
  },
  noteText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.textDark },
  summary: { ...surface, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  summaryAmount: { fontFamily: fonts.bold, fontSize: 20, color: colors.primary },
  summaryPurpose: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textDark, marginTop: 20, marginBottom: 10 },
  panel: { gap: 12, marginTop: 16 },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.noteBackground, borderRadius: 12, padding: 12 },
  preparing: { ...surface, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  shot: { ...surface, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  shotImage: { width: 48, height: 48, borderRadius: 8, backgroundColor: colors.border },
  safety: { gap: 6, backgroundColor: colors.noteBackground, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.border },
  safetyHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  safetyTitle: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textDark },
  safetyLine: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.textDark },
  declaration: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.textMuted, marginTop: 4 },
  infoText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.textDark },
  error: { fontFamily: fonts.regular, fontSize: 11, color: colors.danger, marginTop: -6, marginLeft: 2 },
  history: { gap: 12 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.backdrop },
  overlayCard: { ...surface, alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 32 },
  overlayText: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textDark },
}));
