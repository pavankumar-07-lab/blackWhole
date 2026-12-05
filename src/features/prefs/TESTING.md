# Testing Instructions - Preferences Feature

## Running Tests

### Unit Tests

```bash
npm test
```

This runs all unit tests including:
- `src/features/prefs/__tests__/PreferenceRanker.test.ts` - Ranking logic tests
- `src/features/prefs/__tests__/searchEnhancer.test.ts` - Search enhancement tests
- `src/data/__tests__/preferenceMigration.test.ts` - Dexie v2 migration tests
- `src/data/__tests__/backupWithPrefs.test.ts` - Backup/export tests
- All existing tests (should pass with zero regressions)

### E2E Tests

```bash
npm run test:e2e
```

This runs Playwright tests including:
- `tests/prefs-feature-flag.test.ts` - Feature flag regression tests
- All existing E2E tests (should pass with zero regressions)

### Watch Mode (Development)

```bash
npm run test:watch
```

Runs tests in watch mode for development.

## Test Coverage

### Unit Tests

#### PreferenceRanker (src/features/prefs/__tests__/PreferenceRanker.test.ts)
- ✅ Exact artist name matching
- ✅ Native script artist name matching
- ✅ Language detection from tags
- ✅ Language detection from genre
- ✅ Liked track boosting
- ✅ Recency penalty for recently played tracks
- ✅ Play count behavioral signals
- ✅ Exploration bonus
- ✅ Featured artist credit detection
- ✅ Ranking by score
- ✅ Diversity injection (85% personalized + 15% exploration)

#### searchEnhancer (src/features/prefs/__tests__/searchEnhancer.test.ts)
- ✅ Unicode NFC normalization
- ✅ Transliteration variant generation (Latin → Devanagari, Tamil, etc.)
- ✅ Artist alias expansion
- ✅ Indic script detection (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Punjabi, Gujarati, Odia)
- ✅ Diacritic removal for fuzzy matching
- ✅ Max 3 variants limit
- ✅ Handles already-Indic queries

#### preferenceMigration (src/data/__tests__/preferenceMigration.test.ts)
- ✅ Database opens with v2 schema
- ✅ userPrefs table exists
- ✅ artistImageCache table exists
- ✅ All v1 tables preserved (tracks, playlists, playHistory, scrobbles)
- ✅ Add and retrieve user preferences
- ✅ Update user preferences
- ✅ Add and retrieve artist image cache
- ✅ Handle missing preferences gracefully
- ✅ Support complex artist objects with MBIDs
- ✅ Maintain data integrity during schema upgrade

#### backupWithPrefs (src/data/__tests__/backupWithPrefs.test.ts)
- ✅ Export includes userPrefs when present
- ✅ Export handles missing userPrefs
- ✅ Export includes version and timestamp
- ✅ Import restores userPrefs
- ✅ Import handles old backups without userPrefs (backward compatibility)
- ✅ Import preserves existing data
- ✅ Import handles complex artist data
- ✅ Import handles invalid JSON gracefully
- ✅ Round-trip export/import preserves preferences

### E2E Tests

#### prefs-feature-flag (tests/prefs-feature-flag.test.ts)
- ✅ Show onboarding on first run (flag ON)
- ✅ Complete onboarding flow (3 steps)
- ✅ Show personalized shelves after onboarding
- ✅ Hide onboarding when flag OFF
- ✅ Hide personalized shelves when flag OFF
- ✅ Maintain existing home content when flag OFF
- ✅ Search works normally when flag OFF
- ✅ Enhanced search when flag ON + prefs exist
- ✅ Preferences visible in settings when flag ON
- ✅ Handle migration from flag OFF to ON
- ✅ Export and import preferences

## Regression Testing Checklist

### Flag ON (Default)

- [ ] Fresh install shows onboarding
- [ ] User can complete onboarding (languages, artists, sources)
- [ ] Home page shows personalized shelves after onboarding
- [ ] Search shows language filter chips
- [ ] Search generates transliteration variants
- [ ] Settings shows Music Preferences tab
- [ ] Export includes userPrefs field
- [ ] Import restores userPrefs

### Flag OFF

- [ ] No onboarding shown on first run
- [ ] No personalized shelves on home page
- [ ] Home page shows all existing shelves (Recent, Playlists, etc.)
- [ ] Search works exactly as before (no variants, no filter chips)
- [ ] Settings doesn't show Music Preferences tab (or shows as disabled)
- [ ] No performance regression
- [ ] All existing features work normally

### Backward Compatibility

- [ ] Old backups without userPrefs field import successfully
- [ ] Dexie v1 databases migrate to v2 without errors
- [ ] No data loss during migration
- [ ] Feature can be toggled ON/OFF without breaking existing data

## Manual Testing

### Visual Testing

1. **Indic Script Rendering**:
   - Open onboarding → Verify Hindi (अरिजीत सिंह), Telugu (తెలుగు), Tamil (தமிழ்) render correctly
   - Check on Windows, macOS, Linux, Android, iOS

2. **Accessibility**:
   - Tab navigation through onboarding
   - Screen reader announces all content correctly
   - Focus indicators visible
   - Reduced motion setting respected

3. **Performance**:
   - Measure Time to Interactive (should be < 3s)
   - Check bundle size increase (should be < 10KB gzipped on critical path)
   - Verify no layout shift during onboarding load

### Integration Testing

1. **Provider Integration**:
   - RadioBrowser returns Hindi/Telugu/Tamil radio stations
   - Jamendo artist search works for Indian artists
   - Audius returns results for language queries
   - Internet Archive searches by creator
   - Local/Subsonic filter by artist

2. **Personalization**:
   - Play 10 Hindi songs → Home shows "Radio: Hindi" shelf
   - Like tracks by Arijit Singh → More Arijit tracks recommended
   - Play Telugu songs → Telugu radio appears on home

3. **Search Enhancement**:
   - Search "Arijit" → Also searches "अरिजीत"
   - Search "Rahman" → Also searches "ரஹ்மான்"
   - Search "नमस्ते" → Works correctly (Indic input)

## Automated Testing Notes

### Mocking

- IndexedDB operations use `fake-indexeddb` in tests
- Provider API calls should be mocked in unit tests
- E2E tests use real browser but may need network stubbing

### CI/CD

Add to CI pipeline:
```yaml
- name: Run unit tests
  run: npm test

- name: Run E2E tests
  run: npm run test:e2e

- name: Check bundle size
  run: npm run build && du -h dist/assets/*.js
```

### Known Limitations

- Full Indic script testing requires actual fonts on test machine
- Transliteration quality depends on Unicode normalization
- E2E tests may be slow due to API calls (consider mocking)
- Screen reader testing requires manual verification

## Debug Tips

### If tests fail:

1. **IndexedDB errors**: Clear fake-indexeddb state between tests
2. **Async timing issues**: Increase timeouts or use `waitFor` helpers
3. **Script rendering issues**: Check system fonts are installed
4. **Feature flag not working**: Verify settings store mock

### Common Issues

- **"Database not found"**: Clear IndexedDB before test
- **"Cannot read property of undefined"**: Check null safety in ranking logic
- **"Test timeout"**: Provider API call taking too long, mock it
- **"Snapshot mismatch"**: Unicode normalization differences

## Success Criteria

All tests must pass with:
- ✅ Zero unit test failures
- ✅ Zero E2E test failures
- ✅ Zero regressions in existing tests
- ✅ Feature works with flag ON
- ✅ Feature disabled cleanly with flag OFF
- ✅ No performance degradation
- ✅ No accessibility regressions
