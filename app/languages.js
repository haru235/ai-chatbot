import languages from "@cospired/i18n-iso-languages";
import englishLanguageNames from "@cospired/i18n-iso-languages/langs/en.json";

// Reply language choices: "Same as the visitor's message" first, then every
// language by name.
languages.registerLocale(englishLanguageNames);

export const SAME_AS_MESSAGE = { code: "auto", name: "Same as the visitor's message" };

export const LANGUAGE_OPTIONS = [
  SAME_AS_MESSAGE,
  ...Object.entries(languages.getNames("en"))
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name)),
];
