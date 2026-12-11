'use client';

import { useState } from 'react';
import { Languages } from 'lucide-react';
import { Field } from '@/components/common';
import { Input, Textarea } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { ContentCopies, ContentLang } from '@/types';

const LANGS: { value: ContentLang; label: string; font: string }[] = [
  { value: 'en', label: 'English', font: '' },
  { value: 'gu', label: 'ગુજરાતી', font: 'font-gujarati' },
  { value: 'hi', label: 'हिन्दी', font: '' },
];
/** The languages an item's copies are typed in: every app language except the one its own text is in */
const otherLanguages = (source: ContentLang) => LANGS.filter((l) => l.value !== source);

export type CopyField = { key: string; label: string; multiline?: boolean; maxLength: number };

/**
 * The copies of an event's / notice's text in its other two languages, typed with it and saved in the database
 * (content_translations). `source` is the language the form's own fields are in: English for a new item from the
 * panel, the item's own for an edit (one posted from the app in Gujarati gets English and Hindi here). Members who use
 * the app in a copy's language see it; an empty field shows the text as typed
 */
export function TranslationInputs({
  source,
  fields,
  value,
  onChange,
}: {
  source: ContentLang;
  fields: CopyField[];
  value: ContentCopies;
  onChange: (next: ContentCopies) => void;
}) {
  const others = otherLanguages(source);
  const [picked, setLang] = useState<ContentLang>(others[0].value);
  const lang = others.some((l) => l.value === picked) ? picked : others[0].value;
  const font = LANGS.find((l) => l.value === lang)?.font ?? '';
  const sourceLabel = LANGS.find((l) => l.value === source)?.label ?? source;
  const set = (key: string, text: string) => onChange({ ...value, [lang]: { ...(value[lang] ?? {}), [key]: text } });
  const filled = (code: ContentLang) => fields.filter((f) => value[code]?.[f.key]?.trim()).length;

  return (
    <div className="rounded-lg border border-border bg-[#FBF7F1] p-3">
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Languages className="h-4 w-4 text-maroon" /> {others[0].label} &amp; {others[1].label} (optional)
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        Members who use the app in these languages see this text. Leave a field empty to show the text typed above ({sourceLabel}).
      </p>
      <div role="tablist" aria-label="Language" className="mb-3 inline-flex rounded-lg border border-input bg-white p-1">
        {others.map((l) => (
          <button
            key={l.value}
            type="button"
            role="tab"
            aria-selected={lang === l.value}
            onClick={() => setLang(l.value)}
            className={cn('rounded-md px-3 py-1 text-sm font-medium', lang === l.value ? 'bg-maroon text-white' : 'text-muted-foreground hover:bg-[#F5EEE4]', l.font)}
          >
            {l.label} ({filled(l.value)}/{fields.length})
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {fields.map((f) => (
          <Field key={`${lang}-${f.key}`} label={f.label}>
            {f.multiline ? (
              <Textarea className={font} rows={3} maxLength={f.maxLength} value={value[lang]?.[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
            ) : (
              <Input className={font} maxLength={f.maxLength} value={value[lang]?.[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
            )}
          </Field>
        ))}
      </div>
    </div>
  );
}

/** The copies to send, in the two languages other than `source`: trimmed, every field present ("" removes a copy) */
export const cleanCopies = (value: ContentCopies, fields: { key: string }[], source: ContentLang): ContentCopies =>
  Object.fromEntries(
    otherLanguages(source).map(({ value: lang }) => [lang, Object.fromEntries(fields.map((f) => [f.key, value[lang]?.[f.key]?.trim() ?? '']))]),
  );
