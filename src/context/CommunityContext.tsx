'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { authFetch } from '@/lib/authFetch';
import type { CheckInResponse, CommunitySummary } from '@/lib/community-types';

type CommunityContextValue = {
  summary: CommunitySummary | null; loading: boolean; error: string; notice: string;
  refresh: () => Promise<void>; updateSummary: (summary: CommunitySummary) => void; dismissNotice: () => void;
};
const CommunityContext = createContext<CommunityContextValue | null>(null);
function localDay() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Qyzylorda', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}
export function CommunityProvider({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  // Administrators have no learner community session. A role change also
  // clears cached wallet/profile data and cancels an in-flight check-in.
  const userId = !isLoading && user?.role === 'user' ? user.id : null;
  const identity = useRef(userId); identity.current = userId;
  const [summary, setSummary] = useState<CommunitySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const inFlight = useRef<{ userId: string; promise: Promise<void>; controller: AbortController } | null>(null);
  const checkedDay = useRef('');
  const lastAttempt = useRef(0);
  const revision = useRef(0);
  const sessionIdentity = useRef(userId);
  const resetIdentity = useCallback((nextUserId: string | null) => {
    if (sessionIdentity.current === nextUserId) return;
    sessionIdentity.current = nextUserId;
    inFlight.current?.controller.abort(); inFlight.current = null;
    checkedDay.current = ''; lastAttempt.current = 0; revision.current++;
    setSummary(null); setError(''); setNotice(''); setLoading(false);
  }, []);
  const updateSummary = useCallback((next: CommunitySummary) => {
    if (next.profile.userId !== identity.current) return;
    revision.current++;
    setSummary(next);
    if (next.checkedInToday) checkedDay.current = next.lastCheckInDate ?? '';
    setError('');
  }, []);
  const refresh = useCallback(async () => {
    if (!userId || isLoading) return;
    // Children can start their effects before this provider. Initialize a new
    // account here too, so the parent effect joins that request instead of
    // cancelling the check-in a shop page is already awaiting.
    resetIdentity(userId);
    if (inFlight.current?.userId === userId) return inFlight.current.promise;
    const controller = new AbortController();
    const currentRevision = revision.current;
    lastAttempt.current = Date.now();
    setLoading(true);
    const promise = (async () => {
      await Promise.resolve();
      try {
        const response = await authFetch('/api/community/check-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Кіру сериясын жаңарту мүмкін болмады.');
        if (identity.current !== userId || controller.signal.aborted) return;
        const result = data as CheckInResponse;
        if (revision.current === currentRevision) setSummary(result.summary);
        if ((result.summary.lastCheckInDate ?? '') > checkedDay.current) checkedDay.current = result.summary.lastCheckInDate ?? '';
        setError('');
        if (!result.checkIn.alreadyCheckedIn) {
          const messages = [];
          if (result.checkIn.crystalsAwarded) messages.push('Кіру сериясы үшін +' + result.checkIn.crystalsAwarded + ' кристалл!');
          if (result.checkIn.freezesUsed) messages.push(result.checkIn.freezesUsed + ' мұздатқыш отыңды сақтап қалды.');
          if (result.checkIn.streakReset) messages.push('Жаңа серия басталды. Бүгінгі қадамың есептелді.');
          if (messages.length) setNotice(messages.join(' '));
        }
      } catch (cause) {
        if (!controller.signal.aborted && identity.current === userId && revision.current === currentRevision) setError(cause instanceof Error ? cause.message : 'Қауымдастықпен байланыс үзілді.');
      } finally {
        if (identity.current === userId && !controller.signal.aborted) setLoading(false);
        if (inFlight.current?.controller === controller) inFlight.current = null;
      }
    })();
    inFlight.current = { userId, promise, controller };
    return promise;
  }, [isLoading, resetIdentity, userId]);
  useEffect(() => {
    resetIdentity(userId);
    if (!userId || isLoading) return;
    void refresh();
    const onFocus = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastAttempt.current > 60_000) void refresh();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && checkedDay.current !== localDay() && Date.now() - lastAttempt.current > 60_000) void refresh();
    }, 60_000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      // Keep a same-account shared request alive through effect replays. An
      // actual account change cancels it in resetIdentity before the next call.
    };
  }, [isLoading, refresh, resetIdentity, userId]);
  const visibleSummary = summary?.profile.userId === userId ? summary : null;
  return <CommunityContext.Provider value={{ summary: visibleSummary, loading, error, notice: visibleSummary ? notice : '', refresh, updateSummary, dismissNotice: () => setNotice('') }}>{children}</CommunityContext.Provider>;
}
export function useCommunity() {
  const context = useContext(CommunityContext);
  if (!context) throw new Error('CommunityProvider is required.');
  return context;
}
