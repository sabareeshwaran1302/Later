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
