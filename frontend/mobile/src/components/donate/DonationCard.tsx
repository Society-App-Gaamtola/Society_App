import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { common, surface } from '../../styles/common';
import { colors, fonts, tones, themedStyles } from '../../theme';
import { Ionicons, MaterialCommunityIcons } from '../../icons';
import type { MyDonation } from '../../types';
import { formatDateTime } from '../../utils/date';
import { formatINR } from '../../utils/format';
import { donationReceiptPdf, receiptNo, shareFile, type Donor } from '../../services/receipt';
import IconCircle from '../ui/IconCircle';
import Pill from '../ui/Pill';
import { useT } from '../../i18n';

/**
 * One of the member's donations (My Donations, and the Donate screen's Payment History after a donation).
 * onFinish: a UPI donation saved before paying (no UTR yet) reopens its payment on the Donate screen.
 */
export default function DonationCard({ donation, donor, onFinish }: { donation: MyDonation; donor: Donor; onFinish: () => void }) {
  const t = useT();
  const successful = donation.status === 'Successful';
  const failed = donation.status === 'Failed';
  const awaiting = donation.status === 'Awaiting payment';
  const [busy, setBusy] = useState(false);

  // A verified donation: a receipt PDF, shared through the phone's share sheet (WhatsApp, email, save …)
  const shareReceipt = async () => {
    setBusy(true);
    try {
      const uri = await donationReceiptPdf(donation, donor);
      await shareFile(uri, 'PDF', t('Receipt {no}', { no: receiptNo(donation.id) }));
    } catch (e) {
      Alert.alert(t('Could not create the receipt'), e instanceof Error ? e.message : t('Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <IconCircle size={44}>
          <MaterialCommunityIcons name={donation.icon} size={22} color={colors.primary} />
        </IconCircle>
        <View style={common.flex}>
          <Text style={styles.title}>{t(donation.title)}</Text>
          <Text style={styles.date}>{`${receiptNo(donation.id)} · ${formatDateTime(new Date(donation.date))} · ${t(donation.method)}`}</Text>
        </View>
        <View style={styles.amountCol}>
          <Text style={styles.amount}>{formatINR(donation.amount)}</Text>
          <Pill label={donation.status} tone={successful ? tones.success : failed ? tones.danger : tones.warning} />
        </View>
      </View>
      <View style={common.divider} />
      <Pressable
        style={styles.receipt}
        disabled={busy}
        onPress={() =>
          awaiting
            ? onFinish()
            : successful
            ? shareReceipt()
            : failed
              ? Alert.alert(t('Not received'), t('The treasurer could not match this donation. Please contact the Mandal office.'))
              : Alert.alert(t('Receipt pending'), t('Your receipt will be ready once the treasurer verifies this donation.'))
        }
        accessibilityRole="button"
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons name={awaiting ? 'qr-code-outline' : successful ? 'share-social-outline' : 'download-outline'} size={18} color={colors.primary} />
        )}
        <Text style={styles.receiptText}>{t(awaiting ? 'Finish Payment' : successful ? 'Share Receipt (PDF)' : 'View Receipt')}</Text>
        {successful ? <Ionicons name="logo-whatsapp" size={16} color={colors.whatsapp} /> : <Ionicons name="chevron-forward" size={16} color={colors.mutedIcon} />}
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { ...surface, paddingHorizontal: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  title: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textDark },
  date: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  amountCol: { alignItems: 'flex-end', gap: 6 },
  amount: { fontFamily: fonts.bold, fontSize: 16, color: colors.textDark },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  receiptText: { flex: 1, fontFamily: fonts.semiBold, fontSize: 13, color: colors.primary },
}));
