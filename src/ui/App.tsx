import { lazy, Suspense, useEffect, useState } from 'react';
import { useRoute, navigate } from './router';
import { DEFAULT_SETTINGS, SettingsContext, type Settings } from './settings';
import { kvGet, kvSet, requestPersistence } from '../db/db';
import { PlayScreen } from './screens/PlayScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { analysisQueue } from '../analysis/queue';
import { useActiveSession } from './activeGame';
import { LadderScreen } from './screens/LadderScreen';
import { BotScreen } from './screens/BotScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AvatarScreen } from './screens/AvatarScreen';
import { MirrorScreen } from './screens/MirrorScreen';
import { Portrait } from './pixel/Portrait';
import { getAvatar } from './pixel/avatars';
import './registerHooks';
import { PixelIcon } from './pixel/icons';

const AnalysisScreen = lazy(() => import('./screens/AnalysisScreen'));
const ProfileScreen = lazy(() => import('./screens/ProfileScreen'));
const PlacementScreen = lazy(() => import('./screens/PlacementScreen'));

const NAV = [
  { path: '', label: 'Ladder', icon: 'ladder' },
  { path: 'play', label: 'Play', icon: 'play' },
  { path: 'profile', label: 'You', icon: 'you' },
  { path: 'history', label: 'Games', icon: 'games' },
  { path: 'settings', label: 'Settings', icon: 'settings' },
] as const;

export function App() {
  const route = useRoute();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const active = useActiveSession();

  useEffect(() => {
    void kvGet<Partial<Settings>>('settings', {}).then((s) => {
      const full = { ...DEFAULT_SETTINGS, ...s };
      setSettings(full);
      analysisQueue.preset = full.analysisPreset;
      setLoaded(true);
      void analysisQueue.resume();
    });
    void requestPersistence();
  }, []);

  const update = (patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      analysisQueue.preset = next.analysisPreset;
      void kvSet('settings', next);
      return next;
    });
  };

  useEffect(() => {
    const apply = () => {
      const dark = settings.look === 'neon' || settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.documentElement.dataset.look = settings.look;
      const bar = settings.look === 'neon' ? '#0d0816' : settings.look === 'cozy' ? (dark ? '#1f1a24' : '#e9d6ad') : dark ? '#111418' : '#f4f6f9';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme, settings.look]);

  const top = route.path[0] ?? '';
  let screen: React.ReactNode;
  switch (top) {
    case 'play':
      screen = <PlayScreen query={route.query} />;
      break;
    case 'history':
      screen = <HistoryScreen query={route.query} />;
      break;
    case 'profile':
      screen = (
        <Suspense fallback={<div className="muted">Loading…</div>}>
          <ProfileScreen />
        </Suspense>
      );
      break;
    case 'game':
      screen = (
        <Suspense fallback={<div className="muted">Loading…</div>}>
          <AnalysisScreen id={Number(route.path[1])} />
        </Suspense>
      );
      break;
    case 'settings':
      screen = <SettingsScreen />;
      break;
    case 'avatar':
      screen = <AvatarScreen />;
      break;
    case 'mirror':
      screen = <MirrorScreen />;
      break;
    case 'placement':
      screen = (
        <Suspense fallback={<div className="muted">Loading…</div>}>
          <PlacementScreen />
        </Suspense>
      );
      break;
    case 'bot':
      screen = <BotScreen id={route.path[1] ?? ''} />;
      break;
    default:
      screen = <LadderScreen />;
  }

  return (
    <SettingsContext.Provider value={{ settings, update }}>
      <div className="app">
        <header className="topbar">
          <button className="brand" onClick={() => navigate('/')}>
            <span className="brand-mark" aria-hidden>
              <PixelIcon name="ladder" size={16} />
            </span>
            The Ladder
          </button>
          <nav className="top-nav" aria-label="Main">
            {NAV.map((n) => (
              <button key={n.path} className={`top-nav-btn${top === n.path ? ' active' : ''}`} onClick={() => navigate('/' + n.path)}>
                {n.label}
              </button>
            ))}
          </nav>
          {active && !active.over && top !== 'play' && (
            <button className="btn small primary" onClick={() => navigate('/play')}>
              Game in progress →
            </button>
          )}
          {settings.avatarId && (
            <button className="me-btn" onClick={() => navigate('/profile')} aria-label="Your profile">
              <Portrait spec={getAvatar(settings.avatarId).portrait} size={34} ring={getAvatar(settings.avatarId).pieceHue} />
            </button>
          )}
        </header>
        <main className="content">{loaded ? settings.avatarId === null && top !== 'avatar' ? <AvatarScreen welcome /> : screen : null}</main>
        <nav className="bottom-nav" aria-label="Main">
          {NAV.map((n) => (
            <button key={n.path} className={`nav-btn${top === n.path ? ' active' : ''}`} onClick={() => navigate('/' + n.path)}>
              <span className="nav-icon" aria-hidden>
                <PixelIcon name={n.icon} size={22} />
              </span>
              <span className="nav-label">{n.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </SettingsContext.Provider>
  );
}
