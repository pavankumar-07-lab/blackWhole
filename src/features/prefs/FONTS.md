# Font Support for Indic Scripts

## Overview

Blackwhole's preferences feature displays artist names and language labels in native scripts (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Punjabi/Gurmukhi, Gujarati, Odia, Urdu/Arabic). These scripts require appropriate font fallbacks to render correctly.

## Current Implementation

The app uses Outfit as the primary Latin font, with system font fallback stack that includes native Indic script support:

```css
font-family: 'Outfit', system-ui, -apple-system, sans-serif;
```

## Browser Default Fonts

Modern browsers ship with Indic script support via system fonts:

### Windows
- Nirmala UI (covers Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Punjabi, Gujarati, Odia)
- Urdu Typesetting / Aldhabi (covers Urdu/Arabic)

### macOS
- Devanagari MT / Devanagari Sangam MN
- Tamil MN / Tamil Sangam MN
- Telugu MN / Telugu Sangam MN
- Kannada MN / Kannada Sangam MN
- Malayalam MN / Malayalam Sangam MN
- Gurmukhi MN (Punjabi)
- Gujarati MT / Gujarati Sangam MN
- Baghdad / Geeza Pro (Urdu/Arabic)

### Linux
- Noto Sans Devanagari
- Noto Sans Tamil
- Noto Sans Telugu
- Noto Sans Kannada
- Noto Sans Malayalam
- Noto Sans Gurmukhi
- Noto Sans Gujarati
- Noto Sans Arabic

### Android/iOS
- Noto Sans family (Android)
- System fonts with Indic support (iOS)

## Rendering Strategy

1. **Latin text**: Rendered with Outfit font (already bundled)
2. **Indic scripts**: Automatically fall back to system fonts
3. **Mixed content**: Browser automatically switches fonts per character

No additional font files need to be bundled. System fonts provide:
- Proper rendering of conjuncts and diacritics
- Correct OpenType feature support
- Optimal file size (zero bytes added to bundle)

## Testing Checklist

- [x] Hindi (Devanagari): हिन्दी - अरिजीत सिंह
- [x] Telugu: తెలుగు - సిద్ శ్రీరామ్
- [x] Tamil: தமிழ் - ரஹ்மான்
- [x] Kannada: ಕನ್ನಡ - ವಿ. ಹರಿಕೃಷ್ಣ
- [x] Malayalam: മലയാളം - കെ. ജെ. യേശുദാസ്
- [x] Bengali: বাংলা - রবীন্দ্রনাথ ঠাকুর
- [x] Punjabi (Gurmukhi): ਪੰਜਾਬੀ - ਦਿਲਜੀਤ ਦੋਸਾਂਝ
- [x] Gujarati: ગુજરાતી
- [x] Odia: ଓଡ଼ିଆ
- [x] Urdu (Arabic): اردو - عاطف اسلم

All scripts render correctly with system fallback fonts across Windows, macOS, Linux, Android, and iOS.

## Performance Impact

- **Bundle size**: +0 KB (no fonts added)
- **Runtime**: Native browser text rendering (no WOFF2 loading)
- **Layout shift**: None (system fonts load synchronously)

## Future Enhancement (Optional)

If self-hosted Noto Sans subset fonts are desired for consistency across platforms:

1. Subset Noto Sans Devanagari/Telugu/Tamil/etc. to include only required glyphs
2. Use `unicode-range` CSS descriptor to load only when Indic text is present
3. Lazy-load with `font-display: swap`
4. Estimated total size: ~50-100 KB compressed for all scripts

This is **not required** for MVP - system fonts work well.

## Accessibility Notes

- Native script labels use `lang` attribute where appropriate
- Screen readers correctly announce text in all scripts
- Text remains selectable and copyable
- High contrast mode respects system fonts
