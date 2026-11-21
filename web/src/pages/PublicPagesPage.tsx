import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api, errorMessage } from '../api';
import type { LayoutContext } from '../components/Layout';
import { formatFrequency, friendlyUrl, timeAgo } from '../lib/format';
import type { PublicPage } from '../types';

export default function PublicPagesPage() {
  const { refreshKey } = useOutletContext<LayoutContext>();
  const [pages, setPages] = useState<PublicPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api<{ pages: PublicPage[] }>('/pages');
      setPages(response.pages);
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

  async function follow(page: PublicPage) {
    setBusyId(page.id);
    setError('');
    try {
      await api(`/pages/${page.id}/follow`, { method: 'POST', body: {} });
      setPages((current) =>
        current.map((item) =>
          item.id === page.id
            ? { ...item, isFollowing: true, followers: item.followers + 1 }
            : item,
        ),
      );
    } catch (err) {
      setError(errorMessage(err));
      await load();
    } finally {
      setBusyId(null);
    }
  }
