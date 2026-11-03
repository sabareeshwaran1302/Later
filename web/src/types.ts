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
