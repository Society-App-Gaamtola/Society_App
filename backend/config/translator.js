import constant from "./constant.js";

// Reads the stored Gujarati / Hindi copies of content typed by people (event / notice titles, descriptions,
// venues…) from the content_translations table. Nothing calls an outside translation service: the rows are
// stored in the database, and when a language has no row the original text is shown.

const { TRANSLATABLE, TRANSLATION_LANGUAGES } = constant;

/**
 * SQL that puts the user's language in place of the original columns, for list queries:
 *   ${translatedColumns("event", "e", lang)} → "COALESCE(tr.t->>'title', e.title) AS title, …"
 *   ${translationJoin("event", "e", lang)}   → the LEFT JOIN that loads tr.t (one JSON object per row)
 * For the stored language (English) or the executive view both give the plain columns / nothing.
 * `lang` is always one of constant.LANGUAGES (checked by extractHeaderLanguage), so it is safe to inline
 */
const translates = (lang) => lang && lang !== constant.DEFAULT_LANGUAGE && TRANSLATION_LANGUAGES.includes(lang);

export const translatedColumns = (entityType, alias, lang) =>
    TRANSLATABLE[entityType].fields
        .map((f) => (translates(lang) ? `COALESCE(tr.t->>'${f}', ${alias}.${f}) AS ${f}` : `${alias}.${f}`))
        .join(", ");

export const translationJoin = (entityType, alias, lang) =>
    translates(lang)
        ? `LEFT JOIN LATERAL (
              SELECT jsonb_object_agg(c.field, c.value) AS t FROM content_translations c
              WHERE c.entity_type = '${entityType}' AND c.entity_id = ${alias}.id AND c.lang = '${lang}'
           ) tr ON TRUE`
        : "";

/**
 * For the executive view (edit forms): every stored copy of the item as one JSON column,
 *   { "gu": { "title": "…", "description": "…" }, "hi": { … } }   ({} when there is none)
 */
export const translationsColumn = (entityType, alias) =>
    `(SELECT COALESCE(jsonb_object_agg(x.lang, x.t), '{}'::jsonb) FROM (
         SELECT c.lang, jsonb_object_agg(c.field, c.value) AS t FROM content_translations c
         WHERE c.entity_type = '${entityType}' AND c.entity_id = ${alias}.id GROUP BY c.lang
     ) x) AS translations`;

/**
 * Saves the Gujarati / Hindi copies typed with an event or notice (inside its save transaction):
 *   translations = { gu: { title, description, … }, hi: { … } }
 * A filled field is stored (or replaced); an empty one is removed, so that language shows the original again.
 * Only TRANSLATABLE fields and TRANSLATION_LANGUAGES are used (the rest is ignored). undefined = leave them as they are
 */
export async function saveTranslations(tx, entityType, entityId, translations) {
    if (!translations) return;
    for (const lang of TRANSLATION_LANGUAGES) {
        const copy = translations[lang];
        if (!copy) continue;
        for (const field of TRANSLATABLE[entityType].fields) {
            if (!(field in copy)) continue;
            const value = String(copy[field] ?? "").trim();
            if (value) {
                await tx.query(
                    `INSERT INTO content_translations (entity_type, entity_id, lang, field, value) VALUES (?, ?, ?, ?, ?)
                     ON CONFLICT (entity_type, entity_id, lang, field) DO UPDATE SET value = EXCLUDED.value`,
                    [entityType, entityId, lang, field, value],
                );
            } else {
                await tx.query(
                    "DELETE FROM content_translations WHERE entity_type = ? AND entity_id = ? AND lang = ? AND field = ?",
                    [entityType, entityId, lang, field],
                );
            }
        }
    }
}

export default { translatedColumns, translationJoin, translationsColumn, saveTranslations };
