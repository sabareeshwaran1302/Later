export interface User {
  id: number;
  name: string;
  email: string;
  emailAlerts: boolean;
}

export interface Candidate {
  selector: string;
  count: number;
  samples: string[];
}

export interface Preview {
  url: string;
  title: string;
  candidates: Candidate[];
}

export interface Watch {
  id: number;
  pageId: number;
  url: string;
  pageTitle: string | null;
  selector: string;
  intervalMinutes: number;
  status: 'active' | 'needs_attention';
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  keywords: string;
  paused: boolean;
  itemCount: number;
  newCount: number;
  lastError: string | null;
}

export type ItemState = 'new' | 'saved' | 'applied' | 'ignored';

export interface NoticeItem {
  id: number;
  title: string;
  link: string;
  pageId: number;
  pageTitle: string | null;
  pageUrl: string;
  selector: string;
  state: ItemState;
  deadline: string | null;
  deadlineHint: string | null;
  firstSeen: string;
  lastSeen: string;
  removedAt: string | null;
}

export interface PublicPage {
  id: number;
  url: string;
  title: string | null;
  selector: string;
  intervalMinutes: number;
  status: 'active' | 'needs_attention';
  lastCheckedAt: string | null;
  followers: number;
  latestNotice: string | null;
  latestNoticeAt: string | null;
  isFollowing: boolean;
}

export interface Settings {
  name: string;
  email: string;
  emailAlerts: boolean;
}

export interface CheckResult {
  result: 'ok' | 'error' | 'fault' | 'locked';
  itemsFound: number;
  added: number;
  removed: number;
  alerts: number;
  error?: string;
}

export interface LiveEvent {
  type: 'notice' | 'removed' | 'reminder' | 'watch' | 'item';
  title?: string;
  daysLeft?: number;
  itemId?: number;
  pageId?: number;
}
