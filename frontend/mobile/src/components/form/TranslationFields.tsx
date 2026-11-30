import { useState } from 'react';
import { Text, View } from 'react-native';
import { colors, fonts, themedStyles } from '../../theme';
import { Ionicons } from '../../icons';
import type { ContentCopies } from '../../types';
import { useT } from '../../i18n';
import FormField from './FormField';
import InputField from './InputField';
import SegmentedTabs from './SegmentedTabs';
import TextAreaField from './TextAreaField';

type Lang = 'gu' | 'hi';
const LANGS = [
  ['gu', 'ગુજરાતી'],
  ['hi', 'हिन्दी'],
] as const;

export type CopyField = { key: string; label: string; placeholder?: string; multiline?: boolean; maxLength: number };

type Props = {
  fields: CopyField[];
  value: ContentCopies;
  onChange: (next: ContentCopies) => void;
};

/** How many of the fields are filled in one language ("2 / 3") */
const filledCount = (value: ContentCopies, lang: Lang, fields: CopyField[]) => fields.filter((f) => value[lang]?.[f.key]?.trim()).length;

/**
 * The Gujarati and Hindi copies of an event's / notice's text, typed by its creator (optional). They are saved in
 * the database with it, and members who use the app in that language see them; an empty field shows the English text
 */
export default function TranslationFields({ fields, value, onChange }: Props) {
  const t = useT();
  const [lang, setLang] = useState<Lang>('gu');
  const set = (key: string, text: string) => onChange({ ...value, [lang]: { ...(value[lang] ?? {}), [key]: text } });

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Ionicons name="language-outline" size={18} color={colors.primary} />
        <Text style={styles.title}>{t('Gujarati & Hindi (optional)')}</Text>
      </View>
      <Text style={styles.hint}>{t('Members who use the app in Gujarati or Hindi see this text. Leave it empty to show the English text.')}</Text>
      <SegmentedTabs
        tabs={LANGS.map(([code, label]) => [code, `${label} (${filledCount(value, code, fields)}/${fields.length})`] as const)}
        selected={lang}
        onSelect={setLang}
        style={styles.tabs}
      />
      {fields.map((f) => (
        <FormField key={`${lang}-${f.key}`} label={f.label} required={false}>
          {f.multiline ? (
            <TextAreaField
              placeholder={f.placeholder}
              maxLength={f.maxLength}
              minHeight={90}
              value={value[lang]?.[f.key] ?? ''}
              onChangeText={(text) => set(f.key, text)}
            />
          ) : (
            <InputField placeholder={f.placeholder} maxLength={f.maxLength} value={value[lang]?.[f.key] ?? ''} onChangeText={(text) => set(f.key, text)} />
          )}
        </FormField>
      ))}
    </View>
  );
}

/** The copies to send: trimmed, empty ones as "" (so a cleared field is removed on the server) */
export const cleanCopies = (value: ContentCopies, fields: { key: string }[]): ContentCopies =>
  Object.fromEntries(
    (['gu', 'hi'] as const).map((lang) => [lang, Object.fromEntries(fields.map((f) => [f.key, value[lang]?.[f.key]?.trim() ?? '']))]),
  );

const styles = themedStyles(() => ({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, marginBottom: 16, backgroundColor: colors.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textDark },
  hint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 4, marginBottom: 10 },
  tabs: { marginBottom: 12 },
}));
