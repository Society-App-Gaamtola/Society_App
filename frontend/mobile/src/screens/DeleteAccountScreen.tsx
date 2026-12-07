import { useState } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import * as authApi from '../api/auth';
import { common, surface } from '../styles/common';
import { colors, fonts, tones, themedStyles } from '../theme';
import { useFormErrors } from '../hooks/useFormErrors';
import { Ionicons } from '../icons';
import { showToast } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import { PRIVACY_POLICY_URL } from '../config';
import { AppHeader, FormField, IconCircle, InputField, KeyboardAvoid, PrimaryButton } from '../components';
import { useT } from '../i18n';

type Field = 'password';

// What DELETE /auth/account removes and keeps (backend authModule.eraseAccount)
const REMOVED = [
  'Your name, email, mobile number and address',
  'Your profile photo and family members',
  'Your gallery photos and videos',
  'Your notifications and logged-in devices',
];

/** Settings → Delete Account (Google Play rule): the password again, a last confirmation, then the account is gone. */
export default function DeleteAccountScreen() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const { errors, setErrors, fieldProps, handleApiError } = useFormErrors<Field>();

  const remove = async () => {
    setDeleting(true);
    try {
      const { message } = await authApi.deleteAccount(password);
      await signOut();
      showToast(message);
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (error) {
      handleApiError(error, { password: 'password' }, 'Could not delete the account');
      setDeleting(false);
    }
  };

  const onDelete = () => {
    if (!password) {
      setErrors({ password: 'Please enter your current password.' });
      return;
    }
    Alert.alert(t('Delete Account'), t('This cannot be undone. Delete your account?'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Delete'), style: 'destructive', onPress: remove },
    ]);
  };

  return (
    <View style={common.screen}>
      <AppHeader leftType="back" rightIcons={[]} />
      <KeyboardAvoid>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.intro}>
            <IconCircle size={52} radius={14} color={tones.danger.bg}>
              <Ionicons name="trash-outline" size={26} color={tones.danger.text} />
            </IconCircle>
            <View style={common.flex}>
              <Text style={common.heading}>{t('Delete Account')}</Text>
              <Text style={common.subtextRelaxed}>{t('Your account is deleted at once and logged out of every phone.')}</Text>
            </View>
          </View>

          <View style={styles.note}>
            <Text style={styles.noteTitle}>{t('What is deleted')}</Text>
            {REMOVED.map((line) => (
              <View key={line} style={styles.row}>
                <Ionicons name="close-circle-outline" size={16} color={tones.danger.text} />
                <Text style={styles.rowText}>{t(line)}</Text>
              </View>
            ))}
            <Text style={styles.noteTitle}>{t('What is kept')}</Text>
            <View style={styles.row}>
              <Ionicons name="document-text-outline" size={16} color={colors.textMuted} />
              <Text style={styles.rowText}>
                {t("Your donation records, for the society's accounts, without your name or contact details")}
              </Text>
            </View>
            <Text style={styles.link} onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})}>
              {t('Privacy Policy')}
            </Text>
          </View>

          <View style={styles.card}>
            <FormField label="Current Password" error={errors.password} style={styles.lastField}>
              <InputField
                icon="lock-closed-outline"
                placeholder="Enter your current password"
                secureTextEntry
                autoCapitalize="none"
                autoComplete="current-password"
                value={password}
                {...fieldProps('password', setPassword)}
              />
            </FormField>
          </View>

          <PrimaryButton
            title="Delete My Account"
            icon="trash-outline"
            onPress={onDelete}
            loading={deleting}
            style={styles.button}
          />
        </ScrollView>
      </KeyboardAvoid>
    </View>
  );
}

const styles = themedStyles(() => ({
  scroll: { padding: 16, paddingBottom: 32 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  note: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.noteBackground,
    borderWidth: 1,
    borderColor: colors.lightGold,
    gap: 6,
    marginBottom: 14,
  },
  noteTitle: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.textDark, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  rowText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.textDark },
  link: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.primary, marginTop: 6, textDecorationLine: 'underline' },
  card: { ...surface, borderRadius: 14, padding: 14 },
  lastField: { marginBottom: 0 },
  button: { marginTop: 22 },
}));
