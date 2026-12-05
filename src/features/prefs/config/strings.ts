// [prefs-patch] Strings for onboarding and preferences UI
// Centralized for future translation/localization

export const PREFS_STRINGS = {
  onboarding: {
    title: 'Make Blackwhole yours',
    subtitle: 'Personalize your music discovery in 3 quick steps',
    skip: 'Skip for now',
    back: 'Back',
    continue: 'Continue',
    finish: 'Finish setup',
    
    // Step 1: Languages
    step1Title: 'What languages do you listen to?',
    step1Subtitle: "Pick as many as you like — this helps us find music you'll love",
    step1EmptyHint: 'Select at least one language to get better recommendations',
    step1Counter: (count: number) => `${count} selected`,
    
    // Step 2: Artists
    step2Title: 'Who are your favorite artists?',
    step2Subtitle: 'Choose 3 or more to personalize your experience',
    step2SearchPlaceholder: 'Search for artists...',
    step2EmptyHint: 'Pick at least 3 artists to get started',
    step2Counter: (count: number) => `${count} picked`,
    step2RecommendedMin: 'Recommended: at least 3',
    step2AddCustom: 'Add other artists',
    
    // Step 3: Sources
    step3Title: 'Connect your music',
    step3Subtitle: 'Blackwhole finds free music, live radio, and plays your own files',
    step3Explanation: "Many new film songs are licensed and can't be streamed free. Blackwhole finds free & independent music, live radio in your languages, and plays your own files or your own server.",
    step3AddFiles: 'Add my music files',
    step3ConnectServer: 'Connect my Navidrome/Subsonic server',
    step3EnableRadio: 'Turn on live radio in my languages',
    step3RadioEnabled: 'Live radio enabled',
    step3Optional: 'Optional — set up anytime in Settings',
    
    // Completion
    completeTitle: 'All set!',
    completeSubtitle: 'Your personalized shelves are ready',
    completeMessage: "We've created radio stations, artist picks, and indie music shelves based on your choices.",
  },
  
  settings: {
    sectionTitle: 'Music Preferences',
    sectionSubtitle: 'Languages and artists you listen to',
    languagesLabel: 'Languages',
    artistsLabel: 'Favorite artists',
    editButton: 'Edit preferences',
    rerunButton: 'Re-run setup',
    clearButton: 'Clear preferences',
    clearConfirm: 'This will remove all your music preferences. Continue?',
    noLanguages: 'No languages selected',
    noArtists: 'No artists selected',
    privacyNote: 'Your preferences never leave this device',
  },
  
  home: {
    radioShelfTitle: (language: string) => `Live radio in ${language}`,
    radioShelfSubtitle: 'Free community stations',
    artistShelfTitle: (artist: string) => `Because you like ${artist}`,
    artistShelfSubtitle: 'From all your sources',
    indieShelfTitle: (language: string) => `Free & independent in ${language}`,
    indieShelfSubtitle: 'Creative Commons and open music',
    yourMusicShelfTitle: 'From your own music',
    yourMusicShelfSubtitle: 'Local files and your server',
    artistsYouPickedTitle: 'Artists you picked',
    whyThisShelf: 'Why am I seeing this?',
    shelfExplanation: (reason: string) => `Showing because: ${reason}`,
  },
  
  search: {
    languageFilterAll: 'All languages',
    radioResultsTitle: 'Live Radio Stations',
    noResultsTitle: 'No results found',
    noResultsExplanation: 'Many commercial film songs are licensed and not available from free sources. Try live radio, independent artists, or add your own files.',
    noResultsRadioButton: 'Find radio in this language',
    noResultsIndieButton: 'Browse free music',
    noResultsLocalButton: 'Add local files',
    noResultsServerButton: 'Connect server',
    noResultsReportButton: 'Report a source idea',
  },
  
  artistPage: {
    notAvailable: 'Licensed catalogue — not available from free sources',
    notAvailableExplanation: "This artist's commercial releases are not legally streamable for free.",
    findInFilesButton: 'Find in my files',
    searchServerButton: 'Search my server',
    relatedRadioButton: 'Listen to related radio',
    infoOnly: 'Info only — not playable here',
  },
};
