import constant from "./constant.js";

// Reads the stored copies of content typed by people (event / notice titles, descriptions, venues…) from the
// content_translations table. The original stays in its own table, in the language it was typed in (source_lang);
// the creator types the other two languages. Nothing calls an outside translation service, and when a language has
// no row the original text is shown.

const { TRANSLATABLE, TRANSLATION_LANGUAGES } = constant;

/**
 * SQL that puts the user's language in place of the original columns, for list queries:
 *   ${translatedColumns("event", "e", lang)} → "COALESCE(tr.t->>'title', e.title) AS title, …"
 *   ${translationJoin("event", "e", lang)}   → the LEFT JOIN that loads tr.t (one JSON object per row)
 * For the executive view (lang null) both give the plain columns / nothing. The item's own language has no row, so
 * it shows the original. `lang` is always one of constant.LANGUAGES (checked by extractHeaderLanguage), so it is safe
 * to inline
 */
const translates = (lang) => TRANSLATION_LANGUAGES.includes(lang);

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
 *   { "en": { "title": "…", "description": "…" }, "hi": { … } }   ({} when there is none)
 */
export const translationsColumn = (entityType, alias) =>
    `(SELECT COALESCE(jsonb_object_agg(x.lang, x.t), '{}'::jsonb) FROM (
         SELECT c.lang, jsonb_object_agg(c.field, c.value) AS t FROM content_translations c
         WHERE c.entity_type = '${entityType}' AND c.entity_id = ${alias}.id GROUP BY c.lang
     ) x) AS translations`;

/**
 * Copy `field` of the row `alias` in `lang`, else the original: for UPDATE … RETURNING, which can't join
 * (the English text of an event / notice for the members' email)
 */
export const copyColumn = (entityType, alias, lang, field, as = field) =>
    `COALESCE((SELECT c.value FROM content_translations c WHERE c.entity_type = '${entityType}' AND c.entity_id = ${alias}.id
               AND c.lang = '${lang}' AND c.field = '${field}'), ${alias}.${field}) AS ${as}`;

/**
 * Saves the copies typed with an event or notice in its other two languages (inside its save transaction, after the
 * row itself, so its source_lang is the one just saved):
 *   translations = { en: { title, description, … }, gu: { … }, hi: { … } }
 * A filled field is stored (or replaced); an empty one is removed, so that language shows the original again.
 * Only TRANSLATABLE fields and TRANSLATION_LANGUAGES are used (the rest is ignored). The item's own language never has
 * a copy (its text is the original): one left from before is removed. undefined = leave them as they are
 */
export async function saveTranslations(tx, entityType, entityId, translations) {
    if (!translations) return;
    const { table } = TRANSLATABLE[entityType];
    const [[row]] = await tx.query(`SELECT source_lang FROM ${table} WHERE id = ?`, [entityId]);
    await tx.query(
        "DELETE FROM content_translations WHERE entity_type = ? AND entity_id = ? AND lang = ?",
        [entityType, entityId, row.source_lang],
    );
    for (const lang of TRANSLATION_LANGUAGES) {
        const copy = translations[lang];
        if (!copy || lang === row.source_lang) continue;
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

export default { translatedColumns, translationJoin, translationsColumn, copyColumn, saveTranslations };
