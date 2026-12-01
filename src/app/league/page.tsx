'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { LearnerAvatar } from '@/components/CommunityUI';
import { ErrorNotice, Loading, PageHeader } from '@/components/LearningUI';
import { authFetch } from '@/lib/authFetch';
import { communityDate } from '@/lib/community-format';
import { useAuth } from '@/context/AuthContext';
import type { LeagueResponse } from '@/lib/community-types';

function remaining(until: string, now: number) {
  const minutes = Math.max(0, Math.floor((Date.parse(until) - now) / 60_000));
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60);
  return minutes ? (days ? days + ' күн ' : '') + hours + ' сағ ' + minutes % 60 + ' мин' : 'Апта қорытындысы жаңаруда';
}
function weekLabel(value: string) {
  return communityDate(value, { year: false });
}
export default function LeaguePage() { const { user } = useAuth(); return <ProtectedRoute><LeagueContent key={user?.id ?? 'guest'} /></ProtectedRoute>; }
function LeagueContent() {
  const [data, setData] = useState<LeagueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const running = useRef(false);
  const rolledOver = useRef('');
  const load = useCallback(async () => {
    if (running.current) return;
    running.current = true; setLoading(true); setError('');
    try {
      const response = await authFetch('/api/league');
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || 'Лига жүктелмеді.');
      setData(next);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { running.current = false; setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const refreshTimer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(timer); window.clearInterval(refreshTimer); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);
  useEffect(() => {
    if (data && Date.parse(data.endsAt) <= now && rolledOver.current !== data.endsAt) { rolledOver.current = data.endsAt; void load(); }
  }, [data, load, now]);
  return <div className="page community-page"><PageHeader eyebrow="Апта сайын жаңа мүмкіндік" title="Апталық лига" description="Өз тобыңдағы 20 адамға дейінгі оқушымен сабақтан жиналған XP бойынша жарыс." action={<button className="button ghost small" disabled={loading} onClick={() => void load()}><Icon name="refresh" size={17} />{loading ? 'Жаңаруда…' : 'Жаңарту'}</button>} />
    {error && <ErrorNotice message={error} retry={() => void load()} />}{loading && !data ? <Loading /> : data && <>
      <section className="league-banner"><div className="league-emblem" aria-hidden="true"><Icon name="trophy" size={46} /></div><div><p className="eyebrow">{weekLabel(data.weekStart)} басталған апта · {data.groupNumber} топ</p><h2>Бүгінгі сабағың орныңды өзгерте алады.</h2><p>{data.members.length} / {data.capacity} қатысушы · Қазақстан уақыты</p></div><div className="league-countdown"><small>Апта аяқталғанша</small><strong>{remaining(data.endsAt, now)}</strong></div></section>
      <div className="league-prizes">{data.prizes.map(prize => <div key={prize.rank} className={'prize-card prize-' + prize.rank}><span className="medal-rank">{prize.rank}</span><div><h3>{prize.rank}-орын</h3><p><Icon name="gem" size={20} /><strong>{prize.crystals}</strong> кристалл</p></div><Icon name="trophy" size={25} /></div>)}</div>
      <div className="league-grid"><section className="panel leaderboard-panel"><div className="panel-header"><div><h2>Осы аптаның нәтижесі</h2><p>Сенің орның: {data.myRank || '—'} · {data.myWeeklyXp} XP</p></div><span className="chip lime">Нақты сабақ нәтижелері</span></div>
        <div className="leaderboard-head" aria-hidden="true"><span>Орын</span><span>Қатысушы</span><span>Апталық XP</span></div>
        <ol className="leaderboard" aria-label="Апталық лига рейтингі">{data.members.map(member => <li key={member.userId} className={(member.isMe ? 'is-me ' : '') + (member.rank <= 3 ? 'top-place' : '')}><span className={'rank-number rank-' + member.rank} aria-label={member.rank + '-орын'}>{member.rank}</span><Link className="learner-identity" href={'/profile/' + member.userId}><LearnerAvatar learner={member} /><span><strong>{member.displayName}{member.isMe && <small className="me-label">Сен</small>}</strong><small>{member.streak > 0 && <><Icon name="flame" size={13} />{member.streak} күн · </>}@{member.handle}</small></span></Link><div className="ranking-xp"><strong>{member.weeklyXp} <small>XP</small></strong>{member.prize > 0 && <span><Icon name="gem" size={13} />{member.prize}</span>}</div></li>)}</ol>
        {data.members.length < data.capacity && <div className="league-waiting"><Icon name="users" size={23} /><p>Топта {data.capacity - data.members.length} бос орын бар. Жаңа қатысушылар қосылған сайын рейтинг толады.</p></div>}
      </section><aside className="stack"><section className="panel league-my-score"><span className="icon-tile lime"><Icon name="bolt" /></span><p>Осы аптада жинағаның</p><strong>{data.myWeeklyXp}<small> XP</small></strong><Link href="/learn" className="button primary wide">Келесі сабақты өту <Icon name="arrow" size={17} /></Link></section><section className="panel"><h2>Жарыс ережесі</h2><ul className="community-rules"><li>Апта дүйсенбі 00:00-де басталып, келесі дүйсенбі 00:00-де аяқталады.</li><li>Тек осы аптада алғаш меңгерілген сабақтың XP ұпайы есептеледі. Қайталау қосымша XP бермейді.</li><li>XP тең болса, сол ұпайға ертерек жеткен қатысушы жоғары тұрады.</li><li>Сыйлық алу үшін кемінде 1 XP қажет. Апта біткеннен кейін келесі кіргенде 1–3 орынның сыйлығы әмиянға автоматты түседі.</li><li>Жаңа аптада жаңа топ пен жаңа есеп басталады. Жалпы XP сақталады.</li></ul></section></aside></div>
      <section className="panel section-gap"><div className="panel-header"><h2>Алдыңғы апталар</h2><Icon name="calendar" /></div>{data.history.length ? <div className="league-history">{data.history.map(week => <article key={week.leagueId}><span className="history-medal"><Icon name={week.rank <= 3 && week.prize > 0 ? 'trophy' : 'target'} size={22} /></span><div><h3>{weekLabel(week.weekStart)} аптасы</h3><p>{week.rank}-орын / {week.groupSize} қатысушы · {week.weeklyXp} XP</p></div><span className="crystal-label"><Icon name="gem" size={18} />+{week.prize}</span></article>)}</div> : <p className="community-empty">Алғашқы аптаң аяқталған соң орның мен сыйлығың осы жерде сақталады.</p>}</section>
    </>}
  </div>;
}
