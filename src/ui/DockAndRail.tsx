import { motion } from 'framer-motion';
import {
  Compass,
  Headphones,
  Home,
  Library,
  Pause,
  Play,
  Podcast,
  Radio,
  Search,
  Settings,
  SkipForward,
  Sparkles,
  Users,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { usePlayerStore } from '../stores/playerStore';
import { useSettingsStore } from '../stores/settingsStore';
import { BlackwholeLogo } from './Logo';

const MOBILE_TABS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/podcasts', label: 'Podcasts', icon: Podcast },
  { to: '/library', label: 'Library', icon: Library },
];

const DESKTOP_RAIL = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/podcasts', label: 'Podcasts', icon: Podcast },
  { to: '/radio', label: 'Radio', icon: Radio },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/wrapped', label: 'Wrapped', icon: Sparkles },
  { to: '/together', label: 'Together', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function DesktopRail() {
  const glass = useSettingsStore((s) => s.settings.appearance.glassMaterial);

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden lg:flex lg:w-20 lg:shrink-0 lg:flex-col lg:items-center lg:justify-between lg:border-r lg:border-[var(--bw-border)] lg:py-6"
    >
      <div className="flex flex-col items-center gap-6">
        <NavLink
          to="/"
          aria-label="Blackwhole Home"
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bw-bg-card)] text-[var(--bw-text)]"
        >
          <BlackwholeLogo size={26} />
        </NavLink>

        <nav className="flex flex-col items-center gap-2">
          {DESKTOP_RAIL.slice(0, 7).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                aria-label={item.label}
                title={item.label}
                className={({ isActive }) =>
                  `relative flex h-11 w-11 items-center justify-center rounded-2xl transition-colors ${
                    isActive
                      ? 'bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                      : 'text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-hover)] hover:text-[var(--bw-text)]'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        {DESKTOP_RAIL.slice(7).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label={item.label}
              title={item.label}
              className={({ isActive }) =>
                `bw-glass flex h-11 w-11 items-center justify-center rounded-2xl transition-colors ${
                  isActive
                    ? 'bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                    : 'text-[var(--bw-text-secondary)] hover:text-[var(--bw-text)]'
                }`
              }
              data-glass={glass}
            >
              <Icon className="h-5 w-5" />
            </NavLink>
          );
        })}
      </div>
    </aside>
  );
}

export function MobileDock({ minimized }: { minimized: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const appearance = useSettingsStore((s) => s.settings.appearance);
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const setPlayerOpen = usePlayerStore((s) => s.setPlayerOpen);

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const ringCircumference = 2 * Math.PI * 16;

  const dockTransform = minimized
    ? appearance.dockMinimizeStyle === 'sink'
      ? 'translate-y-4 opacity-85 scale-95'
      : appearance.dockMinimizeStyle === 'capsule'
        ? 'scale-90 opacity-95'
        : 'scale-95 opacity-95'
    : 'translate-y-0 opacity-100 scale-100';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2.5 px-3 pb-safe lg:hidden">
      {/* Mini Now-Playing Card with progress ring */}
      {currentTrack && (
        <div
          className="bw-glass pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-3xl px-3 py-2"
          data-glass={appearance.glassMaterial}
        >
          <button
            type="button"
            onClick={() => setPlayerOpen(true)}
            className="relative flex h-10 w-10 shrink-0 items-center justify-center"
            aria-label="Open full-screen player"
          >
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r="16"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.16"
                strokeWidth="2.5"
              />
              <circle
                cx="18"
                cy="18"
                r="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - progress)}
                strokeLinecap="round"
              />
            </svg>
            {currentTrack.artwork ? (
              <img
                src={currentTrack.artwork}
                alt=""
                className="h-7 w-7 rounded-full object-cover"
              />
            ) : (
              <Headphones className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setPlayerOpen(true)}
            className="min-w-0 flex-1 text-left"
          >
            <div className="truncate text-xs font-semibold">{currentTrack.title}</div>
            <div className="truncate text-[11px] text-[var(--bw-text-secondary)]">
              {currentTrack.artist}
            </div>
          </button>

          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="rounded-full p-2 hover:bg-[var(--bw-bg-hover)]"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => void next()}
            aria-label="Next track"
            className="rounded-full p-2 hover:bg-[var(--bw-bg-hover)]"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Floating Glass Dock + Round Search Button */}
      <div className={`pointer-events-auto flex items-center gap-2.5 transition-all duration-200 ${dockTransform}`}>
        <nav
          aria-label="Mobile navigation dock"
          className="bw-glass flex items-center gap-1 rounded-full px-2 py-1.5"
          data-glass={appearance.glassMaterial}
        >
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.to === '/' ? location.pathname === '/' : location.pathname.startsWith(tab.to);
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                aria-label={tab.label}
                className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
                  active ? 'text-[var(--bw-accent-fg)]' : 'text-[var(--bw-text-secondary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dock-lens"
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--bw-accent)]"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <Icon className="h-4 w-4" />
                {!minimized && <span className="hidden xs:inline sm:inline">{tab.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => navigate('/search')}
          aria-label="Search"
          className={`bw-glass flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
            location.pathname === '/search'
              ? 'bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
              : 'text-[var(--bw-text)]'
          }`}
          data-glass={appearance.glassMaterial}
        >
          <Search className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export function DesktopFloatingPlayerPill() {
  const glass = useSettingsStore((s) => s.settings.appearance.glassMaterial);
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const setPlayerOpen = usePlayerStore((s) => s.setPlayerOpen);

  if (!currentTrack) return null;
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 hidden -translate-x-1/2 lg:block">
      <div
        className="bw-glass pointer-events-auto relative flex w-[380px] items-center gap-3 overflow-hidden rounded-full px-3 py-2"
        data-glass={glass}
      >
        <div
          className="absolute inset-y-0 left-0 bg-white/10 transition-all"
          style={{ width: `${pct}%` }}
          aria-hidden="true"
        />
        <button
          type="button"
          onClick={() => setPlayerOpen(true)}
          className="relative flex min-w-0 flex-1 items-center gap-3 text-left"
          aria-label="Expand full-screen player"
        >
          {currentTrack.artwork ? (
            <img src={currentTrack.artwork} alt="" className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bw-bg-card)] text-xs font-bold">
              BW
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold">{currentTrack.title}</div>
            <div className="truncate text-[11px] text-[var(--bw-text-secondary)]">
              {currentTrack.artist}
            </div>
          </div>
        </button>

        <div className="relative flex items-center gap-1">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="rounded-full bg-[var(--bw-accent)] p-2 text-[var(--bw-accent-fg)]"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void next()}
            aria-label="Next track"
            className="rounded-full p-2 text-[var(--bw-text)] hover:bg-[var(--bw-bg-hover)]"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
