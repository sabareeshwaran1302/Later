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
