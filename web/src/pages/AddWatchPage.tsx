import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { formatFrequency } from '../lib/format';
import type { Preview } from '../types';

const FREQUENCIES = [30, 60, 180, 360, 720, 1440];

export default function AddWatchPage() {
  const navigate = useNavigate();
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState('');
  const [keywords, setKeywords] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [busy, setBusy] = useState<'preview' | 'create' | null>(null);
  const [error, setError] = useState('');

  async function handlePreview(event: FormEvent) {
    event.preventDefault();
    setBusy('preview');
    setError('');
    setPreview(null);
    setSelected('');
    try {
      const response = await api<Preview>('/pages/preview', { method: 'POST', body: { url } });
      setPreview(response);
      if (response.candidates.length === 1) setSelected(response.candidates[0].selector);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!preview || !selected) return;
    setBusy('create');
    setError('');
    try {
      await api('/watches', {
        method: 'POST',
        body: {
          url: preview.url,
          selector: selected,
          keywords,
          intervalMinutes,
        },
      });
      navigate('/watches');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }
