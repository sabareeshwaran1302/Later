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
