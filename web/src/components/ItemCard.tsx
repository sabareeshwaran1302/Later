import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { deadlineLabel, formatDate, timeAgo, todayInputDate } from '../lib/format';
import type { ItemState, NoticeItem } from '../types';

interface ItemCardProps {
  item: NoticeItem;
  variant?: 'home' | 'board';
  onChanged?: (item: NoticeItem) => void;
}

const STATES: Array<{ value: ItemState; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'ignored', label: 'Ignored' },
];

export default function ItemCard({ item, variant = 'board', onChanged }: ItemCardProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [deadlineInput, setDeadlineInput] = useState(item.deadline ?? '');

  useEffect(() => {
    setDeadlineInput(item.deadline ?? '');
  }, [item.deadline]);

  const removed = Boolean(item.removedAt);
  const closed = item.deadline ? deadlineLabel(item.deadline) : '';

  async function patch(body: { state?: ItemState; deadline?: string | null }, key: string) {
    setBusy(key);
    setError('');
    try {
      const response = await api<{ item: NoticeItem }>(`/items/${item.id}`, {
        method: 'PATCH',
        body,
      });
      onChanged?.(response.item);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function saveDeadline(event: React.FormEvent) {
    event.preventDefault();
    if (!deadlineInput) return;
    await patch({ deadline: deadlineInput }, 'deadline');
  }
