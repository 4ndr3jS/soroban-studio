import { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from './components/Icon';
import { FlashPage } from './pages/FlashPage';
import { GuidedPage } from './pages/GuidedPage';
import { LearnPage } from './pages/LearnPage';
import { ProgressPage } from './pages/ProgressPage';
import { clampFlashConfig, type FlashConfig } from './engine/flash';
import {
  MAX_STORED_ATTEMPTS,
  loadAttempts,
  loadFlashConfig,
  loadLessonProgress,
  loadTheme,
  saveAttempts,
  saveFlashConfig,
  saveLessonProgress,
  saveTheme,
  type LessonProgress,
  type ThemeName,
} from './engine/storage';
import type { Attempt } from './engine/stats';

type ViewName = 'guided' | 'flash' | 'learn' | 'progress';

const NAV_ITEMS: Array<{ id: ViewName; label: string; icon: IconName; title: string }> = [
  { id: 'guided', label: 'Guided', icon: 'abacus', title: 'Watch and control a bead-by-bead calculation' },
  { id: 'flash', label: 'Flash Anzan', icon: 'bolt', title: 'Train mental arithmetic with flashing numbers' },
  { id: 'learn', label: 'Learn', icon: 'book', title: 'Nine interactive lessons from first bead to speed' },
  { id: 'progress', label: 'Progress', icon: 'chart', title: 'Your accuracy, speed, streaks, and history' },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeName>(() => loadTheme());
  const [view, setView] = useState<ViewName>('guided');
  const [flashConfig, setFlashConfig] = useState<FlashConfig>(() => loadFlashConfig());
  const [attempts, setAttempts] = useState<Attempt[]>(() => loadAttempts());
  const [lessonProgress, setLessonProgress] = useState<LessonProgress>(() => loadLessonProgress());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b0e13' : '#f2ede4');
  }, [theme]);

  useEffect(() => {
    saveFlashConfig(flashConfig);
  }, [flashConfig]);

  useEffect(() => {
    saveAttempts(attempts);
  }, [attempts]);

  useEffect(() => {
    saveLessonProgress(lessonProgress);
  }, [lessonProgress]);

  const navigate = useCallback((next: ViewName) => {
    setView(next);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  }, []);

  const handleFlashConfigChange = useCallback((next: FlashConfig) => {
    setFlashConfig(clampFlashConfig(next));
  }, []);

  const handleAttempt = useCallback((attempt: Attempt) => {
    setAttempts((previous) => [...previous, attempt].slice(-MAX_STORED_ATTEMPTS));
  }, []);

  const toggleTheme = () => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  };

  const renderNavItems = (variant: 'desktop' | 'mobile') =>
    NAV_ITEMS.map((item) => {
      const active = view === item.id;
      return (
        <button
          key={item.id}
          type="button"
          className={`app-nav__item ${active ? 'is-active' : ''}`}
          aria-current={active ? 'page' : undefined}
          onClick={() => navigate(item.id)}
          title={item.title}
          data-testid={variant === 'desktop' ? `nav-${item.id}` : `nav-mobile-${item.id}`}
        >
          <Icon name={item.icon} size={18} />
          <span>{item.label}</span>
        </button>
      );
    });

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="app-header">
        <div className="app-header__inner">
          <button
            type="button"
            className="brand"
            onClick={() => navigate('guided')}
            aria-label="Soroban Studio — open Guided calculation"
          >
            <span className="brand__seal" aria-hidden="true">
              算
            </span>
            <span className="brand__text">
              <strong>SOROBAN</strong>
              <span>Flash Anzan Studio</span>
            </span>
          </button>

          <nav className="app-nav app-nav--desktop" aria-label="Primary navigation">
            {renderNavItems('desktop')}
          </nav>

          <div className="app-header__tools">
            <button
              type="button"
              className="theme-toggle"
              role="switch"
              aria-checked={theme === 'light'}
              aria-label={`Light theme ${theme === 'light' ? 'on' : 'off'}`}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={toggleTheme}
              data-testid="theme-toggle"
            >
              <span className="theme-toggle__icon">
                <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={17} />
              </span>
              <span className="theme-toggle__label">{theme === 'dark' ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </div>
      </header>

      <nav className="app-nav app-nav--mobile" aria-label="Primary navigation mobile">
        {renderNavItems('mobile')}
      </nav>

      <main className="app-main" id="main-content">
        <div className="view" key={view}>
          {view === 'guided' && <GuidedPage />}
          {view === 'flash' && (
            <FlashPage
              config={flashConfig}
              onConfigChange={handleFlashConfigChange}
              onAttempt={handleAttempt}
            />
          )}
          {view === 'learn' && (
            <LearnPage
              progress={lessonProgress}
              onChangeProgress={setLessonProgress}
              onOpenFlash={() => navigate('flash')}
            />
          )}
          {view === 'progress' && (
            <ProgressPage attempts={attempts} onStartTraining={() => navigate('flash')} />
          )}
        </div>
      </main>

      <footer className="app-footer">
        <span className="app-footer__seal" aria-hidden="true">
          珠
        </span>
        <span>
          Soroban Studio — every bead counts. Progress and settings stay in this browser.
        </span>
      </footer>
    </div>
  );
}
