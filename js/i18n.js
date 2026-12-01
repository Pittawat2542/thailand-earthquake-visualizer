/**
 * Lightweight internationalization helper for template interpolation
 * and DOM attribute localization.
 */

import { TRANSLATIONS } from './constants.js';

/**
 * Translates a key for the given language and interpolates `{token}` placeholders.
 */
export function t(lang, key, params = {}) {
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    let text = dict[key] ?? TRANSLATIONS.en[key] ?? key;

    for (const [paramKey, paramValue] of Object.entries(params)) {
        text = text.replaceAll(`{${paramKey}}`, String(paramValue));
    }
    return text;
}

/**
 * Applies translations to DOM elements annotated with `data-i18n*` attributes.
 */
export function applyTranslationsToDom(lang, root = document) {
    if (!root) return;

    root.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (key) {
            el.textContent = t(lang, key);
        }
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (key) {
            el.setAttribute('placeholder', t(lang, key));
        }
    });

    root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
        const key = el.getAttribute('data-i18n-aria-label');
        if (key) {
            el.setAttribute('aria-label', t(lang, key));
        }
    });

    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
        const key = el.getAttribute('data-i18n-title');
        if (key) {
            el.setAttribute('title', t(lang, key));
        }
    });
}
