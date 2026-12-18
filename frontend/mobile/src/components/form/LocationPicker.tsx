import { useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { colors, fonts, tones, themedStyles } from '../../theme';
import { Ionicons, type IoniconName } from '../../icons';
import { useT } from '../../i18n';
import { useAppInfo } from '../../services/appInfo';
import { googleMapsUrl } from '../events/EventMapCard';
import FormField from './FormField';
import InputField from './InputField';

export type Coords = { latitude: number; longitude: number };
/** society = App Settings' address / map link / pin (read when shown); custom = the place typed here; none = no location */
export type PlaceMode = 'society' | 'custom' | 'none';
export type Place = { mode: PlaceMode; address: string; mapLink: string; pin: Coords | null };

const isLink = (text: string) => /^https?:\/\/\S+\.\S+/.test(text);
/** "22.30734, 73.18121" (the pin, as shown under the button) */
const pinText = ({ latitude, longitude }: Coords) => `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

/**
 * A saved item's place for the form. `mode`: a notice's location_type. An event has none: its own address / map
 * link / pin make it "Another place", nothing makes it the society's (also a new event)
 */
export const toPlace = (
  saved: { address?: string | null; mapLink?: string | null; latitude?: number | null; longitude?: number | null },
  mode?: PlaceMode,
): Place => {
  const pin = saved.latitude != null && saved.longitude != null ? { latitude: saved.latitude, longitude: saved.longitude } : null;
  const own = !!(saved.address || saved.mapLink || pin);
  return { mode: mode ?? (own ? 'custom' : 'society'), address: saved.address ?? '', mapLink: saved.mapLink ?? '', pin };
};

/** What is wrong with the place, or null. "Another place" needs an address, a map link or a pin */
export const placeError = (place: Place): string | null => {
  if (place.mode !== 'custom') return null;
  const link = place.mapLink.trim();
  if (link && !isLink(link)) return 'Paste the full Google Maps link (https://…).';
  if (!place.address.trim() && !link && !place.pin) return 'Add the address, a Google Maps link or your current location.';
  return null;
};

/** The saved fields: only "Another place" keeps its own; the society's / none are sent empty */
export const placeFields = (place: Place) => {
  const custom = place.mode === 'custom';
  return {
    venue_address: custom ? place.address.trim() : '',
    map_link: custom ? place.mapLink.trim() : '',
    latitude: custom ? (place.pin?.latitude ?? null) : null,
    longitude: custom ? (place.pin?.longitude ?? null) : null,
  };
};

type Props = {
  value: Place;
  onChange: (next: Place) => void;
  /** Notices: "No location" is a choice too */
  allowNone?: boolean;
  error?: string | null;
};

const OPTIONS: { mode: PlaceMode; title: string; icon: IoniconName }[] = [
  { mode: 'society', title: 'Society / Temple location', icon: 'business-outline' },
  { mode: 'custom', title: 'Another place', icon: 'navigate-outline' },
  { mode: 'none', title: 'No location', icon: 'remove-circle-outline' },
];

/**
 * Where an event / notice is (Create Event, Post Notice). The society's location (App Settings → address, map link
 * and pin, set in the admin panel) is the default; "Another place" takes an address, a Google Maps link and / or the
 * phone's current location as the pin.
 */
export default function LocationPicker({ value, onChange, allowNone, error }: Props) {
  const t = useT();
  const society = useAppInfo();
  const [locating, setLocating] = useState(false);
  const set = (patch: Partial<Place>) => onChange({ ...value, ...patch });

  const societyPin =
    society.society_latitude != null && society.society_longitude != null
      ? { latitude: society.society_latitude, longitude: society.society_longitude }
      : null;
  const societyMap =
    societyPin || society.map_link
      ? googleMapsUrl({ coords: societyPin, venueName: society.society_name, address: society.address }, society.map_link)
      : null;

  // "Use my current location": the phone's GPS position becomes the pin (for someone at the venue)
  const useCurrentLocation = async () => {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('Location permission needed'), t('Allow location access to pin the venue, or paste a Google Maps link instead.'));
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      set({ pin: { latitude: Number(coords.latitude.toFixed(6)), longitude: Number(coords.longitude.toFixed(6)) } });
    } catch {
      Alert.alert(t('Could not get your location'), t('Turn on location (GPS) and try again, or paste a Google Maps link.'));
    } finally {
      setLocating(false);
    }
  };

  return (
    <FormField label="Location" required={false} error={error}>
      <View style={styles.list} accessibilityRole="radiogroup">
        {OPTIONS.filter((o) => allowNone || o.mode !== 'none').map((option) => {
          const active = value.mode === option.mode;
          return (
            <View key={option.mode} style={[styles.option, active && styles.optionActive]}>
              <Pressable
                style={styles.head}
                onPress={() => set({ mode: option.mode })}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
              >
                <Ionicons name={option.icon} size={18} color={colors.primary} />
                <Text style={styles.title}>{t(option.title)}</Text>
                <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={20} color={active ? colors.primary : colors.mutedIcon} />
              </Pressable>

              {active && option.mode === 'society' ? (
                <View style={styles.body}>
                  <Text style={styles.address}>{society.address || t('The society address is not set yet (admin panel → App Settings).')}</Text>
                  {societyMap ? (
                    <Pressable style={styles.mapLink} onPress={() => Linking.openURL(societyMap).catch(() => {})} accessibilityRole="link" hitSlop={6}>
                      <Ionicons name={societyPin ? 'location' : 'map-outline'} size={14} color={colors.primary} />
                      <Text style={styles.mapLinkText}>{t('View on map')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {active && option.mode === 'custom' ? (
                <View style={styles.body}>
                  <InputField icon="map-outline" placeholder="Street, area, city" value={value.address} onChangeText={(address) => set({ address })} maxLength={512} />
                  <InputField
                    icon="link-outline"
                    placeholder="Paste a Google Maps link (optional)"
                    autoCapitalize="none"
                    keyboardType="url"
                    value={value.mapLink}
                    onChangeText={(mapLink) => set({ mapLink })}
                  />
                  <View style={styles.pinRow}>
                    <Pressable style={styles.pinButton} onPress={useCurrentLocation} disabled={locating} accessibilityRole="button">
                      <Ionicons name={locating ? 'hourglass-outline' : 'navigate-outline'} size={16} color={colors.primary} />
                      <Text style={styles.pinButtonText}>
                        {t(locating ? 'Finding your location…' : value.pin ? 'Update pin to my location' : 'Use my current location')}
                      </Text>
                    </Pressable>
                    {value.pin ? (
                      <View style={styles.pinInfo}>
                        <Ionicons name="location" size={14} color={tones.success.text} />
                        <Text style={styles.pinText}>{pinText(value.pin)}</Text>
                        <Pressable onPress={() => set({ pin: null })} hitSlop={8} accessibilityLabel={t('Remove pin')}>
                          <Ionicons name="close-circle" size={18} color={colors.mutedIcon} />
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {value.mode !== 'none' ? (
        <Text style={styles.hint}>{t('Shared with it on WhatsApp so members can open the exact place in Google Maps.')}</Text>
      ) : null}
    </FormField>
  );
}

const styles = themedStyles(() => ({
  list: { gap: 8 },
  option: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.card },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.softTint },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, minHeight: 46 },
  title: { flex: 1, fontFamily: fonts.semiBold, fontSize: 13, color: colors.textDark },
  body: { gap: 10, paddingHorizontal: 12, paddingBottom: 12 },
  address: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.textDark },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  mapLinkText: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.primary },
  pinRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  pinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.card,
  },
  pinButtonText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  pinInfo: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pinText: { fontFamily: fonts.medium, fontSize: 12, color: colors.textDark },
  hint: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.textMuted, marginTop: 6 },
}));
