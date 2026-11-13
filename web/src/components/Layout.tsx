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
