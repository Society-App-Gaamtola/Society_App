import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { colors, fonts, radius, themedStyles } from '../../theme';
import { Ionicons } from '../../icons';
import OutlineButton from '../ui/OutlineButton';
import { useT } from '../../i18n';
import { useAppInfo } from '../../services/appInfo';

type Props = {
  /** Venue pin. Without it only the "Open in Google Maps" button is shown. */
  coords?: { latitude: number; longitude: number } | null;
  venueName: string;
  address?: string | null;
  /** A link the event creator pasted (Google Maps share link); used when there is no pin. */
  mapLink?: string | null;
};

// How much area the preview shows around the pin (about 1 km)
const DELTA = 0.01;

// Google Maps on Android needs an API key in a built app (APK); Expo Go brings its own. Until the
// react-native-maps plugin has `androidGoogleMapsApiKey` in app.json, a built Android app shows the
// "Open in Google Maps" button instead of the map (a map without a key would close the app).
// The browser (expo start --web) has no map at all (metro.config.js leaves react-native-maps out there).
const CAN_SHOW_MAP =
  Platform.OS !== 'web' && (Platform.OS !== 'android' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient);

/**
 * Where the event is on Google Maps (opens the Google Maps app when installed): its pin, else the map link its creator
 * pasted, else the society's location (App Settings → Society Map Link, as the admin panel does), else a search for
 * the venue. A venue search alone ("Ahmedabad, <society address>") lands on the wrong place.
 */
export const googleMapsUrl = ({ coords, venueName, address, mapLink }: Props, societyMapLink?: string | null) => {
  if (coords) return `https://www.google.com/maps/search/?api=1&query=${coords.latitude},${coords.longitude}`;
  if (mapLink) return mapLink;
  if (societyMapLink) return societyMapLink;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([venueName, address].filter(Boolean).join(', '))}`;
};

/**
 * Small map preview of the venue with a pin. Tapping it opens Google Maps at that location.
 * The map itself doesn't scroll or zoom, so the screen scrolls normally over it.
 */
export default function EventMapCard(props: Props) {
  const t = useT();
  const { map_link } = useAppInfo();
  const open = () => Linking.openURL(googleMapsUrl(props, map_link)).catch(() => {});

  if (!props.coords || !CAN_SHOW_MAP) {
    return <OutlineButton title="Open in Google Maps" icon="map-outline" onPress={open} />;
  }

  const region = { ...props.coords, latitudeDelta: DELTA, longitudeDelta: DELTA };
  return (
    <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={`Open ${props.venueName} in Google Maps`} style={styles.card}>
      <View pointerEvents="none">
        <MapView
          style={styles.map}
          initialRegion={region}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          // A static image of the map on Android: lighter in a scrolling screen
          liteMode={Platform.OS === 'android'}
        >
          <Marker coordinate={props.coords} title={props.venueName} />
        </MapView>
      </View>
      <View style={styles.footer}>
        <Ionicons name="navigate-outline" size={16} color={colors.primary} />
        <Text style={styles.footerText} numberOfLines={1}>
          {props.address ? `${props.venueName}, ${props.address}` : props.venueName}
        </Text>
        <Text style={styles.open}>{t('Open in Google Maps')}</Text>
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  card: { borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  map: { width: '100%', height: 170 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  footerText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, color: colors.textDark },
  open: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.primary },
}));
