'use client';

import { useState } from 'react';
import { Languages } from 'lucide-react';
import { Field } from '@/components/common';
import { Input, Textarea } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { ContentCopies } from '@/types';

const LANGS = [
  { value: 'gu', label: 'ગુજરાતી', font: 'font-gujarati' },
  { value: 'hi', label: 'हिन्दी', font: '' },
] as const;

export type CopyField = { key: string; label: string; multiline?: boolean; maxLength: number };

/**
 * The Gujarati and Hindi copies of an event's / notice's text, typed with it and saved in the database
 * (content_translations). Members who use the app in that language see them; an empty field shows the English text
 */
export function TranslationInputs({ fields, value, onChange }: { fields: CopyField[]; value: ContentCopies; onChange: (next: ContentCopies) => void }) {
  const [lang, setLang] = useState<'gu' | 'hi'>('gu');
  const font = LANGS.find((l) => l.value === lang)?.font ?? '';
  const set = (key: string, text: string) => onChange({ ...value, [lang]: { ...(value[lang] ?? {}), [key]: text } });
  const filled = (code: 'gu' | 'hi') => fields.filter((f) => value[code]?.[f.key]?.trim()).length;

  return (
    <div className="rounded-lg border border-border bg-[#FBF7F1] p-3">
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Languages className="h-4 w-4 text-maroon" /> Gujarati &amp; Hindi (optional)
      </div>
      <p className="mb-3 text-xs text-muted-foreground">Members who use the app in Gujarati or Hindi see this text. Leave it empty to show the English text.</p>
      <div role="tablist" aria-label="Language" className="mb-3 inline-flex rounded-lg border border-input bg-white p-1">
        {LANGS.map((l) => (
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

/** The copies to send: trimmed, every field present ("" removes a copy on the server) */
export const cleanCopies = (value: ContentCopies, fields: { key: string }[]): ContentCopies =>
  Object.fromEntries(
    (['gu', 'hi'] as const).map((lang) => [lang, Object.fromEntries(fields.map((f) => [f.key, value[lang]?.[f.key]?.trim() ?? '']))]),
  );
