import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Linking, Pressable, ScrollView, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { clickAd, getAds, type ApiAd } from '../../api/user';
import { colors, fonts, themedStyles } from '../../theme';
import { useT } from '../../i18n';

/** Banner shape (about 1200 × 500, as the panel asks for) */
const ASPECT = 12 / 5;
/** Seconds each banner stays before the next one slides in */
const AUTO_SLIDE_MS = 5000;

type Props = {
  /** Page padding on each side (the banner is as wide as the content) */
  horizontalPadding: number;
  /** Changes on pull-to-refresh / focus: the ads are loaded again */
  reloadKey?: number;
};

/**
 * Sponsor banners from the panel's Ads Campaigns (GET /user/ads: the ones running today). A slider that moves by
 * itself; a tap counts a click (POST /user/ads/:id/click) and opens the ad's link. Nothing shows when no ad runs
 */
export default function AdBanner({ horizontalPadding, reloadKey = 0 }: Props) {
  const t = useT();
  const { width } = useWindowDimensions();
  const [ads, setAds] = useState<ApiAd[]>([]);
  const [index, setIndex] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const bannerWidth = width - horizontalPadding * 2;

  useEffect(() => {
    let active = true;
    getAds()
      .then(({ data }) => active && setAds(data.ads))
      .catch(() => {}); // no ads offline: the Home screen shows without them
    return () => {
      active = false;
    };
  }, [reloadKey]);

  // Slides to the next banner every few seconds (back to the first after the last)
  useEffect(() => {
    if (ads.length < 2) return undefined;
    const timer = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % ads.length;
        scroller.current?.scrollTo({ x: next * bannerWidth, animated: true });
        return next;
      });
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [ads.length, bannerWidth]);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setIndex(Math.round(e.nativeEvent.contentOffset.x / bannerWidth));

  const open = useCallback((ad: ApiAd) => {
    clickAd(ad.id).catch(() => {});
    if (ad.link_url) Linking.openURL(ad.link_url).catch(() => {});
  }, []);

  if (!ads.length) return null;

  return (
    <View style={styles.wrap}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        style={{ width: bannerWidth }}
      >
        {ads.map((ad) => (
          <Pressable
            key={ad.id}
            onPress={() => open(ad)}
            style={{ width: bannerWidth }}
            accessibilityRole={ad.link_url ? 'link' : 'image'}
            accessibilityLabel={ad.title}
          >
            <Image source={{ uri: ad.image_url }} style={[styles.image, { width: bannerWidth, height: bannerWidth / ASPECT }]} resizeMode="cover" />
            <View style={styles.label}>
              <Text style={styles.labelText}>{ad.sponsor_name ? `${t('Sponsored')} · ${ad.sponsor_name}` : t('Sponsored')}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {ads.length > 1 ? (
        <View style={styles.dots}>
          {ads.map((ad, i) => (
            <View key={ad.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: { marginTop: 16 },
  image: { borderRadius: 14, backgroundColor: colors.border },
  label: { position: 'absolute', left: 8, top: 8, backgroundColor: colors.backdropStrong, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  labelText: { fontFamily: fonts.medium, fontSize: 10, color: colors.white },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotActive: { width: 16, backgroundColor: colors.primary },
}));
