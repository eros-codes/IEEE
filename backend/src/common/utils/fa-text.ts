/**
 * Arabic ي/ى/ك typed on an Arabic keyboard (or pasted from elsewhere) look the same as Persian ی/ک but are other
 * characters: a search for «یادگیری» wouldn't find «يادگيري». Text is stored with the Persian letters.
 */
export const normalizeFa = (s: string) => (/[يىك]/.test(s) ? s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک') : s);
