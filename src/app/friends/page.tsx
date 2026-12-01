'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import Barys from '@/components/Barys';
import { CopyButton, LearnerCard } from '@/components/CommunityUI';
import { ErrorNotice, Loading, PageHeader } from '@/components/LearningUI';
import { useCommunity } from '@/context/CommunityContext';
import { useAuth } from '@/context/AuthContext';
import { authFetch } from '@/lib/authFetch';
import type { FriendAction, FriendsResponse, PublicLearner } from '@/lib/community-types';

export default function FriendsPage() { const { user } = useAuth(); return <ProtectedRoute><FriendsContent key={user?.id ?? 'guest'} /></ProtectedRoute>; }
function FriendsContent() {
  const { summary, refresh } = useCommunity();
  const [data, setData] = useState<FriendsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicLearner[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [notice, setNotice] = useState('');
  const searchSequence = useRef(0);
  const mutationRevision = useRef(0);
  const actionInFlight = useRef(false);
  const listInFlight = useRef(false);
  const lastListAttempt = useRef(0);
  const load = useCallback(async (background = false) => {
    if (listInFlight.current || actionInFlight.current) return;
    listInFlight.current = true; lastListAttempt.current = Date.now();
    const revision = mutationRevision.current;
    if (!background) { setLoading(true); setError(''); }
    try {
      const response = await authFetch('/api/friends');
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || 'Достар тізімі жүктелмеді.');
      if (revision === mutationRevision.current && !actionInFlight.current) { setData(next); if (background) void refresh(); }
    } catch (cause) { if (revision === mutationRevision.current && !actionInFlight.current) setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { listInFlight.current = false; if (!background) setLoading(false); }
  }, [refresh]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastListAttempt.current >= 60_000) void load(true);
    };
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update); document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
  }, [load]);
  async function search(event: FormEvent) {
    event.preventDefault();
    if (actionInFlight.current) return;
    const searchTerm = query.trim().replace(/^@/, '');
    if (searchTerm.length < 2) { setSearchError('Кемінде екі таңба жазыңыз.'); return; }
    const sequence = ++searchSequence.current;
    const revision = mutationRevision.current;
    setSearching(true); setSearchError('');
    try {
      const response = await authFetch('/api/friends/search?q=' + encodeURIComponent(searchTerm));
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || 'Іздеу орындалмады.');
      if (sequence === searchSequence.current && revision === mutationRevision.current) setResults(next.users);
    } catch (cause) { if (sequence === searchSequence.current) setSearchError(cause instanceof Error ? cause.message : 'Қайта іздеп көріңіз.'); }
    finally { if (sequence === searchSequence.current) setSearching(false); }
  }
  async function action(kind: FriendAction, userId: string) {
    if (actionInFlight.current) return;
    actionInFlight.current = true; mutationRevision.current++;
    setBusy(userId); setError(''); setNotice('');
    try {
      const response = await authFetch('/api/friends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: kind, targetUserId: userId }) });
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || 'Өтініш орындалмады.');
      const friends = next as FriendsResponse;
      setData(friends);
      setResults(previous => previous?.map(person => ({
        ...person,
        friendship: friends.friends.some(friend => friend.userId === person.userId) ? 'friends' :
          friends.incoming.some(friend => friend.userId === person.userId) ? 'incoming' :
          friends.outgoing.some(friend => friend.userId === person.userId) ? 'outgoing' : person.friendship === 'self' ? 'self' : 'none',
      })) ?? null);
      const messages: Record<FriendAction, string> = { send: 'Достық өтініші жіберілді.', accept: 'Дос қосылды. Бірге алға!', decline: 'Өтініш қабылданбады.', cancel: 'Өтініш қайтарылды.', remove: 'Достық тоқтатылды.' };
      setNotice(messages[kind]); void refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { actionInFlight.current = false; setBusy(''); }
  }
  const cards = (people: PublicLearner[]) => <div className="learner-grid">{people.map(person => <LearnerCard key={person.userId} learner={person} busy={Boolean(busy)} onAction={(kind, userId) => void action(kind, userId)} />)}</div>;
  return <div className="page community-page"><PageHeader eyebrow="Бірге өсу оңайырақ" title="Достарым" description="Достарыңды тап, жетістіктерін көр және бір-біріңе үлгі бол." action={<div className="actions"><button className="button ghost small" disabled={loading || Boolean(busy)} onClick={() => { void load(); void refresh(); }}><Icon name="refresh" size={17} />Жаңарту</button><Link href="/league" className="button ghost small"><Icon name="trophy" size={17} />Лигаға өту</Link></div>} />
    <section className="friends-welcome panel"><div><p className="eyebrow">Өз ортаңды тап</p><h2>Бір қадам — бірге басталады.</h2><p>Аты немесе дос коды арқылы ізде. Достық өтінішін екі жақ та қабылдаған соң байланыс орнайды.</p>{summary && <div className="inline-code"><code>@{summary.profile.handle}</code><CopyButton value={summary.profile.handle} label="Менің кодым" /></div>}</div><Barys mood="happy" /></section>
    <section className="panel section-gap"><div className="panel-header"><h2>Дос іздеу</h2><Icon name="user-plus" /></div><form onSubmit={search} className="friend-search"><div className="form-field"><label htmlFor="friend-search">Аты немесе дос коды</label><input id="friend-search" value={query} maxLength={40} minLength={2} onChange={event => setQuery(event.target.value)} placeholder="Мысалы: barys_… немесе досыңның аты" autoComplete="off" /></div><button className="button primary" disabled={searching || Boolean(busy) || query.trim().replace(/^@/, '').length < 2}>{searching ? 'Ізделуде…' : 'Іздеу'}</button></form><p className="community-fineprint">Email бойынша іздеу жоқ. Нәтижеде ең көбі 20 профиль көрсетіледі.</p>
      {searchError && <ErrorNotice message={searchError} />}{results !== null && <div className="section-gap"><h3 className="list-heading">Іздеу нәтижелері · {results.length}</h3>{results.length ? cards(results) : <p className="community-empty">Ешкім табылмады. Досыңнан кодын сұрап, дәл сол кодпен іздеп көр.</p>}</div>}
    </section>
    {error && <div className="section-gap"><ErrorNotice message={error} retry={() => void load()} /></div>}{notice && <p className="success-text section-gap" role="status">{notice}</p>}
    {loading && !data ? <Loading /> : data && <>
      <section className="section-gap"><div className="panel-header"><h2>Келген өтініштер</h2><span className="chip mint">{data.incoming.length}</span></div>{data.incoming.length ? cards(data.incoming) : <div className="community-empty">Әзірге жаңа өтініш жоқ.</div>}</section>
      <section className="section-gap"><div className="panel-header"><h2>Менің достарым</h2><span className="chip">{data.friends.length} дос</span></div>{data.friends.length ? cards(data.friends) : <div className="panel empty-community"><Icon name="users" size={38} /><h3>Алғашқы досыңды шақыр</h3><p>Жоғарыдағы кодыңды досыңа жібер немесе оның профилін ізде. Жетістіктері осы жерден қолжетімді болады.</p></div>}</section>
      <section className="section-gap"><div className="panel-header"><h2>Жіберілген өтініштер</h2><span className="chip">{data.outgoing.length}</span></div>{data.outgoing.length ? cards(data.outgoing) : <div className="community-empty">Жауап күтіп тұрған өтініш жоқ.</div>}</section>
    </>}
  </div>;
}
