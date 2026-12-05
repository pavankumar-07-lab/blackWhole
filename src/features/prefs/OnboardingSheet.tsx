// [prefs-patch] Onboarding flow for first-run user preferences
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Search, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrefsStore } from '../../stores/prefsStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { PREFS_STRINGS } from './config/strings';
import { LANGUAGES, getLanguagesByIds } from './config/languages';
import { ARTIST_SEEDS, getArtistsForLanguages, searchArtists, type ArtistSeed } from './config/artists';
import { getArtistImage, cacheArtistImage } from '../../data/repositories';

interface OnboardingSheetProps {
  onComplete: () => void;
  onDismiss: () => void;
}

export function OnboardingSheet({ onComplete, onDismiss }: OnboardingSheetProps) {
  const glass = useSettingsStore((s) => s.settings.appearance.glassMaterial);
  const reduceMotion = useSettingsStore((s) => s.settings.appearance.reduceMotion);
  const updateLanguages = usePrefsStore((s) => s.updateLanguages);
  const updateArtists = usePrefsStore((s) => s.updateArtists);
  const setOnboardingDone = usePrefsStore((s) => s.setOnboardingDone);

  const [step, setStep] = useState(1);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [selectedArtists, setSelectedArtists] = useState<ArtistSeed[]>([]);
  const [artistSearch, setArtistSearch] = useState('');

  const handleLanguageToggle = (languageId: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(languageId)
        ? prev.filter((id) => id !== languageId)
        : [...prev, languageId]
    );
  };

  const handleArtistToggle = (artist: ArtistSeed) => {
    setSelectedArtists((prev) =>
      prev.some((a) => a.id === artist.id)
        ? prev.filter((a) => a.id !== artist.id)
        : [...prev, artist]
    );
  };

  const handleNext = useCallback(() => {
    if (step === 1) {
      void updateLanguages(selectedLanguages);
      setStep(2);
    } else if (step === 2) {
      const artistsForPrefs = selectedArtists.map((a) => ({
        id: a.id,
        name: a.name,
        nativeName: a.nativeName,
        mbid: a.mbid,
        languages: a.languages,
      }));
      void updateArtists(artistsForPrefs);
      setStep(3);
    } else if (step === 3) {
      void setOnboardingDone(true, 1);
      onComplete();
    }
  }, [step, selectedLanguages, selectedArtists, updateLanguages, updateArtists, setOnboardingDone, onComplete]);

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleSkip = () => {
    void setOnboardingDone(true, 1);
    onDismiss();
  };

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredArtists = artistSearch.trim()
    ? searchArtists(artistSearch)
    : getArtistsForLanguages(selectedLanguages);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <motion.div
        initial={reduceMotion ? {} : { opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="bw-glass relative w-full max-w-3xl rounded-3xl p-6 shadow-2xl sm:p-8"
        data-glass={glass}
      >
        {/* Header */}
        <div className="mb-6 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--bw-accent)]" aria-hidden="true" />
              <h1 id="onboarding-title" className="text-xl font-bold tracking-tight sm:text-2xl">
                {PREFS_STRINGS.onboarding.title}
              </h1>
            </div>
            <p className="mt-1 text-sm text-[var(--bw-text-secondary)]">
              {PREFS_STRINGS.onboarding.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Skip onboarding"
            className="rounded-full p-2 hover:bg-[var(--bw-bg-hover)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Progress indicator */}
        <div className="mb-6 flex gap-2" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={3}>
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1 flex-1 rounded-full ${
                s <= step ? 'bg-[var(--bw-accent)]' : 'bg-[var(--bw-border)]'
              }`}
            />
          ))}
        </div>

        {/* Step content */}
        <div className="mb-6 min-h-[400px] overflow-y-auto sm:min-h-[480px]">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <LanguageStep
                key="step1"
                selectedLanguages={selectedLanguages}
                onToggle={handleLanguageToggle}
                reduceMotion={reduceMotion}
              />
            )}
            {step === 2 && (
              <ArtistStep
                key="step2"
                selectedArtists={selectedArtists}
                onToggle={handleArtistToggle}
                filteredArtists={filteredArtists}
                searchQuery={artistSearch}
                onSearchChange={setArtistSearch}
                reduceMotion={reduceMotion}
              />
            )}
            {step === 3 && (
              <SourcesStep
                key="step3"
                selectedLanguages={getLanguagesByIds(selectedLanguages)}
                reduceMotion={reduceMotion}
              />
            )}
          </AnimatePresence>
        </div>

        {/* Footer buttons */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleSkip}
            className="rounded-full px-5 py-2.5 text-sm font-medium text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-hover)]"
          >
            {PREFS_STRINGS.onboarding.skip}
          </button>
          <div className="flex gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="flex items-center gap-2 rounded-full border border-[var(--bw-border)] px-5 py-2.5 text-sm font-semibold hover:border-[var(--bw-border-strong)]"
              >
                <ArrowLeft className="h-4 w-4" />
                {PREFS_STRINGS.onboarding.back}
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="flex items-center gap-2 rounded-full bg-[var(--bw-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--bw-accent-fg)] hover:opacity-90"
            >
              {step === 3 ? PREFS_STRINGS.onboarding.finish : PREFS_STRINGS.onboarding.continue}
              {step < 3 ? <ArrowRight className="h-4 w-4" /> : <Check className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// Step 1: Language Selection
function LanguageStep({
  selectedLanguages,
  onToggle,
  reduceMotion,
}: {
  selectedLanguages: string[];
  onToggle: (id: string) => void;
  reduceMotion: boolean;
}) {
  return (
    <motion.div
      initial={reduceMotion ? {} : { opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? {} : { opacity: 0, x: -20 }}
      transition={{ duration: 0.2 }}
    >
      <h2 className="mb-2 text-lg font-semibold">{PREFS_STRINGS.onboarding.step1Title}</h2>
      <p className="mb-4 text-sm text-[var(--bw-text-secondary)]">
        {PREFS_STRINGS.onboarding.step1Subtitle}
      </p>
      {selectedLanguages.length > 0 && (
        <p className="mb-3 text-xs font-medium text-[var(--bw-text-muted)]">
          {PREFS_STRINGS.onboarding.step1Counter(selectedLanguages.length)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {LANGUAGES.map((lang) => {
          const isSelected = selectedLanguages.includes(lang.id);
          return (
            <button
              key={lang.id}
              type="button"
              onClick={() => onToggle(lang.id)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                isSelected
                  ? 'border-[var(--bw-accent)] bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                  : 'border-[var(--bw-border)] hover:border-[var(--bw-border-strong)]'
              }`}
              aria-pressed={isSelected}
            >
              <span>{lang.label}</span>
              {lang.nativeLabel !== lang.label && (
                <span className="ml-1.5 opacity-70">{lang.nativeLabel}</span>
              )}
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

// Step 2: Artist Selection
function ArtistStep({
  selectedArtists,
  onToggle,
  filteredArtists,
  searchQuery,
  onSearchChange,
  reduceMotion,
}: {
  selectedArtists: ArtistSeed[];
  onToggle: (artist: ArtistSeed) => void;
  filteredArtists: ArtistSeed[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  reduceMotion: boolean;
}) {
  return (
    <motion.div
      initial={reduceMotion ? {} : { opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? {} : { opacity: 0, x: -20 }}
      transition={{ duration: 0.2 }}
    >
      <h2 className="mb-2 text-lg font-semibold">{PREFS_STRINGS.onboarding.step2Title}</h2>
      <p className="mb-4 text-sm text-[var(--bw-text-secondary)]">
        {PREFS_STRINGS.onboarding.step2Subtitle}
      </p>

      {/* Search box */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--bw-text-muted)]" aria-hidden="true" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={PREFS_STRINGS.onboarding.step2SearchPlaceholder}
          className="w-full rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] py-2.5 pl-10 pr-4 text-sm focus:border-[var(--bw-border-strong)] focus:outline-none"
          aria-label="Search for artists"
        />
      </div>

      {selectedArtists.length > 0 && (
        <p className="mb-3 text-xs font-medium text-[var(--bw-text-muted)]">
          {PREFS_STRINGS.onboarding.step2Counter(selectedArtists.length)}
          {selectedArtists.length < 3 && ` • ${PREFS_STRINGS.onboarding.step2RecommendedMin}`}
        </p>
      )}

      {/* Artist grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {filteredArtists.slice(0, 24).map((artist) => {
          const isSelected = selectedArtists.some((a) => a.id === artist.id);
          return (
            <ArtistCard
              key={artist.id}
              artist={artist}
              isSelected={isSelected}
              onToggle={() => onToggle(artist)}
            />
          );
        })}
      </div>
    </motion.div>
  );
}

function ArtistCard({
  artist,
  isSelected,
  onToggle,
}: {
  artist: ArtistSeed;
  isSelected: boolean;
  onToggle: () => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  useEffect(() => {
    // Try to load cached image
    void getArtistImage(artist.id).then((url) => {
      if (url) setImageUrl(url);
    });
  }, [artist.id]);

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`group relative overflow-hidden rounded-2xl border p-3 text-left transition ${
        isSelected
          ? 'border-[var(--bw-accent)] bg-[var(--bw-accent)]/10'
          : 'border-[var(--bw-border)] hover:border-[var(--bw-border-strong)]'
      }`}
      aria-pressed={isSelected}
    >
      {/* Avatar */}
      <div className="relative mx-auto mb-2 aspect-square w-full overflow-hidden rounded-full bg-[var(--bw-bg-card)]">
        {imageUrl ? (
          <img src={imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-700 to-zinc-900 text-lg font-bold text-white">
            {artist.name.slice(0, 2).toUpperCase()}
          </div>
        )}
        {isSelected && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--bw-accent)]/90">
            <Check className="h-6 w-6 text-[var(--bw-accent-fg)]" aria-hidden="true" />
          </div>
        )}
      </div>
      {/* Name */}
      <div className="text-center">
        <div className="truncate text-sm font-semibold">{artist.name}</div>
        {artist.nativeName && artist.nativeName !== artist.name && (
          <div className="truncate text-xs text-[var(--bw-text-secondary)]">{artist.nativeName}</div>
        )}
      </div>
    </button>
  );
}

// Step 3: Sources Setup
function SourcesStep({
  selectedLanguages,
  reduceMotion,
}: {
  selectedLanguages: Array<{ label: string; nativeLabel: string }>;
  reduceMotion: boolean;
}) {
  return (
    <motion.div
      initial={reduceMotion ? {} : { opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? {} : { opacity: 0, x: -20 }}
      transition={{ duration: 0.2 }}
      className="space-y-4"
    >
      <h2 className="mb-2 text-lg font-semibold">{PREFS_STRINGS.onboarding.step3Title}</h2>
      <p className="mb-4 text-sm leading-relaxed text-[var(--bw-text-secondary)]">
        {PREFS_STRINGS.onboarding.step3Explanation}
      </p>

      <div className="space-y-3">
        <SourceOptionCard
          title={PREFS_STRINGS.onboarding.step3AddFiles}
          description="Import MP3, FLAC, or other audio files from your device"
          linkTo="/library"
          icon="📁"
        />
        <SourceOptionCard
          title={PREFS_STRINGS.onboarding.step3ConnectServer}
          description="Stream your personal collection from Navidrome or Subsonic"
          linkTo="/settings"
          icon="🖥️"
        />
        <div className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-4">
          <div className="mb-2 flex items-start gap-3">
            <span className="text-2xl" role="img" aria-label="Radio">
              📻
            </span>
            <div className="flex-1">
              <h3 className="font-semibold">{PREFS_STRINGS.onboarding.step3EnableRadio}</h3>
              <p className="mt-1 text-xs text-[var(--bw-text-secondary)]">
                50,000+ free stations
                {selectedLanguages.length > 0 && ` in ${selectedLanguages.map((l) => l.label).join(', ')}`}
              </p>
            </div>
            <Check className="h-5 w-5 text-green-500" aria-label="Enabled" />
          </div>
          <p className="text-xs text-[var(--bw-text-muted)]">
            {PREFS_STRINGS.onboarding.step3RadioEnabled} — always free, no account needed
          </p>
        </div>
      </div>

      <p className="pt-2 text-center text-xs text-[var(--bw-text-muted)]">
        {PREFS_STRINGS.onboarding.step3Optional}
      </p>
    </motion.div>
  );
}

function SourceOptionCard({
  title,
  description,
  linkTo,
  icon,
}: {
  title: string;
  description: string;
  linkTo: string;
  icon: string;
}) {
  return (
    <Link
      to={linkTo}
      className="block rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-4 transition hover:border-[var(--bw-border-strong)]"
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl" role="img">
          {icon}
        </span>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="mt-1 text-xs text-[var(--bw-text-secondary)]">{description}</p>
        </div>
        <ArrowRight className="ml-auto h-5 w-5 text-[var(--bw-text-muted)]" aria-hidden="true" />
      </div>
    </Link>
  );
}
