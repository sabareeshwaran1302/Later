import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api, errorMessage } from '../api';
import ItemCard from '../components/ItemCard';
import type { LayoutContext } from '../components/Layout';
import { daysUntil, deadlineLabel, formatDate, timeAgo } from '../lib/format';
import type { NoticeItem } from '../types';

export default function HomePage() {
  const { user } = useAuth();
  const { refreshKey } = useOutletContext<LayoutContext>();
  const [items, setItems] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await api<{ items: NoticeItem[] }>('/items');
      setItems(response.items);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const active = items.filter((item) => !item.removedAt);
  const newItems = active.filter((item) => item.state === 'new');
  const closing = active
    .filter(
      (item) =>
        item.deadline &&
        (item.state === 'new' || item.state === 'saved') &&
        daysUntil(item.deadline) >= 0,
    )
    .sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));
  const thisWeek = closing.filter((item) => daysUntil(item.deadline || '') <= 7).length;
  const firstName = user?.name.split(' ')[0] || 'there';
  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const handleChanged = (updated: NoticeItem) => {
    setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{today}</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Hello, {firstName}.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Here are the notices that arrived since your last look, and the ones closing soon.
          </p>
        </div>
        <Link to="/add" className="btn-accent w-fit">
          Add a watch
        </Link>
      </section>

      {error && (
        <p className="rounded-xl border border-[#e8c3b9] bg-rose-soft px-4 py-3 text-sm text-accent-dark">
          {error}
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">New notices</p>
          <p className="mt-2 font-display text-4xl font-bold">{loading ? '–' : newItems.length}</p>
          <p className="mt-1 text-sm text-muted">
            {newItems.length === 0
              ? 'Nothing new on your watched pages.'
              : 'Click a title to open the notice. Save the useful ones.'}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            Closing in 7 days
          </p>
          <p className="mt-2 font-display text-4xl font-bold">{loading ? '–' : thisWeek}</p>
          <p className="mt-1 text-sm text-muted">
            {closing.length === 0
              ? 'Confirm a last date on the board to set reminders.'
              : `${closing.length} deadline${closing.length === 1 ? '' : 's'} on your board.`}
          </p>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">New notices</h2>
            <p className="mt-1 text-sm text-muted">Arrived on pages you follow.</p>
          </div>
          <Link to="/board?state=new" className="text-sm font-medium text-accent hover:underline">
            Open board
          </Link>
        </div>
