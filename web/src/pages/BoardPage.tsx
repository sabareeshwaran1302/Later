import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import ItemCard from '../components/ItemCard';
import type { LayoutContext } from '../components/Layout';
import type { ItemState, NoticeItem } from '../types';

const TABS: Array<{ value: ItemState; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'ignored', label: 'Ignored' },
];

const EMPTY_TEXT: Record<ItemState, string> = {
  new: 'No new notices. Add a watch and Later will fill this tab when something appears.',
  saved: 'Nothing saved yet. Use Save on the home page or on the New tab.',
  applied: 'No applications marked yet. Mark a notice as Applied to keep the record.',
  ignored: 'Nothing ignored. Ignored notices stay out of your way here.',
};

function isState(value: string | null): value is ItemState {
  return value === 'new' || value === 'saved' || value === 'applied' || value === 'ignored';
}

export default function BoardPage() {
  const { refreshKey } = useOutletContext<LayoutContext>();
  const [searchParams, setSearchParams] = useSearchParams();
  const stateParam = searchParams.get('state');
  const tab: ItemState = isState(stateParam) ? stateParam : 'new';
  const [items, setItems] = useState<NoticeItem[]>([]);
  const [search, setSearch] = useState('');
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

  const counts = TABS.reduce<Record<ItemState, number>>(
    (accumulator, current) => {
      accumulator[current.value] = items.filter(
        (item) => item.state === current.value && !item.removedAt,
      ).length;
      return accumulator;
    },
    { new: 0, saved: 0, applied: 0, ignored: 0 },
  );

  const query = search.trim().toLowerCase();
  const visible = items.filter((item) => {
    if (item.state !== tab) return false;
    if (!query) return true;
    return `${item.title} ${item.pageTitle || ''} ${item.link}`.toLowerCase().includes(query);
  });

  const handleChanged = (updated: NoticeItem) => {
    setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Opportunity board</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
          Every notice, in one place
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Move notices between New, Saved, Applied and Ignored. Confirm the last date on a saved
          notice to get reminders 7 days and 1 day before it closes.
        </p>
      </header>

      {error && (
        <p className="rounded-xl border border-[#e8c3b9] bg-rose-soft px-4 py-3 text-sm text-accent-dark">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-card p-1">
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setSearchParams({ state: item.value })}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                tab === item.value ? 'bg-ink text-paper' : 'text-muted hover:bg-line/60 hover:text-ink'
              }`}
            >
              {item.label}
              <span className={`ml-1.5 text-xs ${tab === item.value ? 'text-paper/60' : 'text-muted/70'}`}>
                {counts[item.value]}
              </span>
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search title or page"
          aria-label="Search notices"
          className="input sm:max-w-xs"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="card h-44 animate-pulse bg-card/60" />
          <div className="card h-44 animate-pulse bg-card/60" />
        </div>
      ) : visible.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-display text-xl">
            {query ? 'No notices match that search.' : EMPTY_TEXT[tab]}
          </p>
          {tab === 'new' && !query && (
            <Link to="/add" className="btn-primary mt-5">
              Add a watch
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <ItemCard key={item.id} item={item} variant="board" onChanged={handleChanged} />
          ))}
        </div>
      )}
    </div>
  );
}
