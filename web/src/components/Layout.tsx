import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { getToken } from '../api';
import type { LiveEvent } from '../types';
import Brand from './Brand';

export interface LayoutContext {
  refreshKey: number;
  refresh: () => void;
}

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/add', label: 'Add watch' },
  { to: '/watches', label: 'My watches' },
  { to: '/board', label: 'Board' },
  { to: '/public', label: 'Public pages' },
  { to: '/settings', label: 'Settings' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<{ text: string; link?: string } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const refresh = () => setRefreshKey((value) => value + 1);

  useEffect(() => {
    const token = getToken();
    if (!token) return;

    const source = new EventSource(`/api/stream?token=${encodeURIComponent(token)}`);
    const show = (text: string, link?: string) => {
      setToast({ text, link });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 7000);
    };

    const onNotice = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as LiveEvent;
        show(`New notice: ${data.title ?? 'check the board'}`, '/board?state=new');
      } catch {
        refresh();
      }
      refresh();
    };
    const onRemoved = () => refresh();
    const onReminder = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as LiveEvent;
        const dayWord = data.daysLeft === 1 ? 'day' : 'days';
        show(`Closing in ${data.daysLeft ?? 7} ${dayWord}: ${data.title ?? 'saved notice'}`, '/board?state=saved');
      } catch {
        refresh();
      }
      refresh();
    };
    const onWatch = () => refresh();

    source.addEventListener('notice', onNotice as EventListener);
    source.addEventListener('removed', onRemoved);
    source.addEventListener('reminder', onReminder as EventListener);
    source.addEventListener('watch', onWatch);

    return () => {
      source.removeEventListener('notice', onNotice as EventListener);
      source.removeEventListener('removed', onRemoved);
      source.removeEventListener('reminder', onReminder as EventListener);
      source.removeEventListener('watch', onWatch);
      source.close();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${
      isActive ? 'bg-ink text-paper' : 'text-muted hover:bg-line/60 hover:text-ink'
    }`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
          <div className="flex h-16 items-center justify-between gap-4">
            <Brand to="/" />
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden max-w-[180px] truncate text-muted sm:inline">{user?.name}</span>
              <button type="button" onClick={handleLogout} className="btn-quiet">
                Log out
              </button>
            </div>
          </div>
          <nav className="-mt-1 flex gap-1 overflow-x-auto pb-2" aria-label="Main">
            {LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={linkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Outlet context={{ refreshKey, refresh } satisfies LayoutContext} />
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-1 px-4 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Later watches public notice pages only. Never share a portal password.</p>
          <p>Checks run on a schedule, not instantly.</p>
        </div>
      </footer>

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-ink px-4 py-3 text-sm text-paper shadow-xl">
            <span className="min-w-0 truncate">{toast.text}</span>
            {toast.link && (
              <button
                type="button"
                onClick={() => {
                  setToast(null);
                  navigate(toast.link!);
                }}
                className="shrink-0 rounded-full bg-paper/15 px-3 py-1 text-xs font-medium text-paper hover:bg-paper/25"
              >
                View
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
