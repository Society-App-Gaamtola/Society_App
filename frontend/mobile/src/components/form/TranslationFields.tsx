import { useState } from 'react';
import { Text, View } from 'react-native';
import { colors, fonts, themedStyles } from '../../theme';
import { Ionicons } from '../../icons';
import type { ContentCopies } from '../../types';
import type { Language } from '../../theme';
import { useT } from '../../i18n';
import FormField from './FormField';
import InputField from './InputField';
import SegmentedTabs from './SegmentedTabs';
import TextAreaField from './TextAreaField';

/** Each language in its own script (the same in every app language) */
const LANGS: [Language, string][] = [
  ['en', 'English'],
  ['gu', 'ગુજરાતી'],
  ['hi', 'हिन्दी'],
];
const languageName = (lang: Language) => LANGS.find(([code]) => code === lang)?.[1] ?? lang;
/** The languages an item's copies are typed in: every app language except the one its own text is in */
const otherLanguages = (source: Language) => LANGS.filter(([code]) => code !== source);

export type CopyField = { key: string; label: string; placeholder?: string; multiline?: boolean; maxLength: number };

type Props = {
  /** The language the form's own fields are typed in (the creator's app language, or the saved item's) */
  source: Language;
  fields: CopyField[];
  value: ContentCopies;
  onChange: (next: ContentCopies) => void;
};

/** How many of the fields are filled in one language ("2 / 3") */
const filledCount = (value: ContentCopies, lang: Language, fields: CopyField[]) => fields.filter((f) => value[lang]?.[f.key]?.trim()).length;

/**
 * The copies of an event's / notice's text in the other two app languages (Gujarati → English and Hindi, Hindi →
 * English and Gujarati, English → Gujarati and Hindi), typed by its creator (optional). They are saved in the database
 * with it, and members who use the app in that language see them; an empty field shows the text as typed above
 */
export default function TranslationFields({ source, fields, value, onChange }: Props) {
  const t = useT();
  const others = otherLanguages(source);
  const [picked, setLang] = useState<Language>(others[0][0]);
  const lang = others.some(([code]) => code === picked) ? picked : others[0][0];
  const set = (key: string, text: string) => onChange({ ...value, [lang]: { ...(value[lang] ?? {}), [key]: text } });

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Ionicons name="language-outline" size={18} color={colors.primary} />
        <Text style={styles.title}>{t('{first} & {second} (optional)', { first: others[0][1], second: others[1][1] })}</Text>
      </View>
      <Text style={styles.hint}>
        {t('Members who use the app in these languages see this text. Leave a field empty to show the text typed above ({language}).', {
          language: languageName(source),
        })}
      </Text>
      <SegmentedTabs
        tabs={others.map(([code, label]) => [code, `${label} (${filledCount(value, code, fields)}/${fields.length})`] as const)}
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

/** The copies to send, in the two languages other than `source`: trimmed, empty ones as "" (so a cleared field is
 *  removed on the server) */
export const cleanCopies = (value: ContentCopies, fields: { key: string }[], source: Language): ContentCopies =>
  Object.fromEntries(
    otherLanguages(source).map(([lang]) => [lang, Object.fromEntries(fields.map((f) => [f.key, value[lang]?.[f.key]?.trim() ?? '']))]),
  );

const styles = themedStyles(() => ({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, marginBottom: 16, backgroundColor: colors.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textDark },
  hint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 4, marginBottom: 10 },
  tabs: { marginBottom: 12 },
}));
