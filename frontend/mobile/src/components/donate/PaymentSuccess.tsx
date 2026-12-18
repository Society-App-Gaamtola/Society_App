import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { colors, fonts, tones, themedStyles } from '../../theme';
import { Ionicons } from '../../icons';
import { DONATION_SUCCESS_MS } from '../../config';
import type { MyDonation } from '../../types';
import { formatINR } from '../../utils/format';
import { receiptNo } from '../../services/receipt';
import { useT } from '../../i18n';

const CIRCLE = 112;
// The native driver doesn't exist in the browser (expo start --web)
const useNativeDriver = Platform.OS !== 'web';

/**
 * Full-screen "payment done" moment after a donation is saved, like a UPI app's: a green circle pops in, the tick
 * bounces, two rings spread out, then the amount and the thank-you fade in. After DONATION_SUCCESS_MS it fades away
 * and onDone() shows the Payment History. A tap skips it.
 */
export default function PaymentSuccess({ donation, onDone }: { donation: MyDonation; onDone: () => void }) {
  const t = useT();
  const circle = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const rings = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const done = useRef(false);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    const run = Animated.sequence([
      Animated.spring(circle, { toValue: 1, friction: 5, tension: 90, useNativeDriver }),
      Animated.parallel([
        Animated.spring(tick, { toValue: 1, friction: 4, tension: 120, useNativeDriver }),
        Animated.timing(rings, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver }),
        Animated.timing(text, { toValue: 1, duration: 400, delay: 150, useNativeDriver }),
      ]),
      Animated.delay(DONATION_SUCCESS_MS),
      Animated.timing(fade, { toValue: 0, duration: 350, useNativeDriver }),
    ]);
    run.start(({ finished }) => finished && finish());
    return () => run.stop();
  }, []);

  // The second ring starts a little after the first, so they spread out one behind the other
  const ring = (start: number) => ({
    opacity: rings.interpolate({ inputRange: [start, start + 0.15, 1], outputRange: [0, 0.45, 0], extrapolate: 'clamp' }),
    transform: [{ scale: rings.interpolate({ inputRange: [start, 1], outputRange: [1, 2.4], extrapolate: 'clamp' }) }],
  });
  const cash = donation.method === 'Cash';

  return (
    <Animated.View style={[styles.screen, { opacity: fade }]} accessibilityLiveRegion="polite">
      <Pressable style={styles.fill} onPress={finish} accessibilityRole="button" accessibilityLabel={t('Thank you for your donation!')}>
        <View style={styles.badge}>
          <Animated.View style={[styles.ring, ring(0)]} />
          <Animated.View style={[styles.ring, ring(0.25)]} />
          <Animated.View style={[styles.circle, { transform: [{ scale: circle }] }]}>
            <Animated.View style={{ opacity: tick, transform: [{ scale: tick }] }}>
              <Ionicons name="checkmark-sharp" size={64} color={colors.white} />
            </Animated.View>
          </Animated.View>
        </View>

        <Animated.View
          style={[styles.texts, { opacity: text, transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}
        >
          <Text style={styles.amount}>{formatINR(donation.amount)}</Text>
          <Text style={styles.title}>{t('Thank you for your donation!')}</Text>
          <Text style={styles.meta}>{`${receiptNo(donation.id)} · ${t(donation.purpose)} · ${t(donation.method)}`}</Text>
          <Text style={styles.note}>
            {t(cash
              ? 'Please pay at the office. Your receipt is confirmed once the treasurer receives it.'
              : 'We have your payment details. The treasurer will verify them shortly.')}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  screen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.background },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  badge: { width: CIRCLE, height: CIRCLE, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, backgroundColor: tones.success.text },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: tones.success.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { alignItems: 'center', gap: 6, marginTop: 48 },
  amount: { fontFamily: fonts.bold, fontSize: 34, color: colors.textDark },
  title: { fontFamily: fonts.bold, fontSize: 18, color: colors.textDark },
  meta: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textMuted },
  note: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.textMuted, textAlign: 'center', marginTop: 6 },
}));
