'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { ErrorNotice, Loading, PageHeader, Stat } from '@/components/LearningUI';
import { useAuth } from '@/context/AuthContext';
import { authFetch } from '@/lib/authFetch';
import { useLearning } from '@/lib/useLearning';
import { useCommunity } from '@/context/CommunityContext';
import { CommunityDashboard, LearnerAvatar, ProfileEditor } from '@/components/CommunityUI';
type DiagnosticResult = { id: string; score: number; total: number; level: string; createdAt: string };
function formatDate(value: string) { const date = new Date(value); return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('kk-KZ', { dateStyle: 'medium', timeZone: 'Asia/Qyzylorda' }).format(date) : 'Күні белгісіз'; }
export default function ProfilePage() { const { user } = useAuth(); return <ProtectedRoute><ProfileContent key={user?.id ?? 'guest'} /></ProtectedRoute>; }
function ProfileContent() {
  const { user, logout } = useAuth();
  const { summary } = useCommunity();
  const { progress, loading, error, reload } = useLearning();
  const [results, setResults] = useState<DiagnosticResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true); setHistoryError('');
    try {
      const response = await authFetch('/api/test/results');
      if (!response.ok) throw new Error('Диагностика тарихын жүктеу мүмкін болмады.');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Диагностика тарихының пішімі дұрыс емес.');
      setResults(data);
    } catch (e) { setHistoryError(e instanceof Error ? e.message : 'Қайта көріңіз.'); }
    finally { setHistoryLoading(false); }
  }, []);
  useEffect(() => { void loadHistory(); }, [loadHistory]);
  return <div className="page"><PageHeader eyebrow="Сенің оқу кеңістігің" title="Менің профилім" description="Аккаунтың, оқу нәтижелерің және диагностиканың сақталған тарихы." />
    <section className="profile-hero panel">{summary ? <LearnerAvatar learner={summary.profile} large /> : <div className="avatar" aria-hidden="true">{user?.email?.slice(0, 1).toUpperCase() || 'B'}</div>}<div><h1 style={{ overflowWrap: 'anywhere' }}>{summary?.profile.displayName ?? 'Менің аккаунтым'}</h1><p>{user?.email} · тек саған көрінеді</p><p style={{ color: 'var(--muted)', marginTop: 8 }}>{user?.goal ? `Оқу мақсаты: ${user.goal}` : 'Күн сайын бір қадам алға'}</p><span className="chip mint" style={{ marginTop: 12 }}>{progress?.selectedLevel ?? user?.level ?? 'A1'} · оқу бағдары</span></div></section>
    {error && <ErrorNotice message={error} retry={() => void reload()} />}
    {loading ? <Loading /> : progress && <div className="stat-grid" style={{ marginTop: 24 }}><Stat icon="bolt" value={progress.totalXp} label="Жиналған XP" note="Тек алғаш өткен сабақтардан" color="lime" /><Stat icon="book" value={progress.completedLessonIds.length} label="Аяқталған сабақ" note={`${progress.totalLessons} сабақтың ішінен`} /><Stat icon="flame" value={progress.longestStreak} label="Ең ұзақ оқу сериясы" note="Қатарынан оқыған күндер" color="mint" /><Stat icon="target" value={progress.accuracy === null ? '—' : `${progress.accuracy}%`} label="Жаттығу дәлдігі" note={progress.accuracy === null ? 'Әзірге өлшенбеген' : 'Сабақтардың соңғы нәтижелері'} /></div>}
    <div className="section-gap"><CommunityDashboard /></div>
    <div className="section-gap"><ProfileEditor /></div>
    {progress && <section className="section-gap"><div className="panel-header"><h2>Оқудағы жетістіктерім</h2>{summary && <Link href={'/profile/' + summary.profile.userId} className="text-button">Барлық белгілерімді көру <Icon name="arrow" size={16} /></Link>}</div><div className="achievement-grid">{progress.achievements.map(achievement => <article className={'achievement ' + (achievement.earned ? 'earned' : 'locked')} key={achievement.id}><span className="icon-tile lime"><Icon name={achievement.earned ? achievement.icon : 'lock'} size={24} /></span><h3>{achievement.title}</h3><p>{achievement.description}</p><small>{achievement.earned ? 'Иелендің!' : Math.min(achievement.current, achievement.target) + ' / ' + achievement.target}</small></article>)}</div></section>}
    <div className="two-column" style={{ marginTop: 28 }}><section className="panel"><div className="panel-header"><div><h2>Диагностика тарихы</h2><p>Соңғы 10 сақталған нәтиже</p></div><Link href="/test" className="button subtle small">Қайта тапсыру</Link></div>
      {historyError && <ErrorNotice message={historyError} retry={() => void loadHistory()} />}{historyLoading ? <Loading /> : results.length ? <div className="stack">{results.map(result => <article key={result.id} className="notice"><div><strong>{result.level} · {result.score}/{result.total}</strong><p>{formatDate(result.createdAt)}</p></div><span className="chip">{result.total > 0 ? `${Math.round(result.score / result.total * 100)}%` : '—'}</span></article>)}</div> : !historyError && <div className="notice"><p>Әзірге диагностика нәтижесі жоқ. Бастапқы бағдар алу үшін тестті өт.</p></div>}
      <p style={{ color: 'var(--muted)', marginTop: 22, fontSize: '.9rem' }}>Қысқа диагностика оқу жолын таңдауға көмектеседі. Ол ресми CEFR сертификатын немесе сөйлеу деңгейінің толық бағасын алмастырмайды.</p>
    </section><div className="stack"><section className="panel"><div className="panel-header"><h2>Аккаунт пен деректер</h2><Icon name="user" /></div><p style={{ color: 'var(--muted)' }}>Бұл браузерде кіру сеансы сақталады. Ортақ құрылғыда жұмысты аяқтаған соң аккаунттан шық.</p><div className="stack" style={{ marginTop: 22 }}><Link href="/privacy" className="button subtle">Деректер қалай сақталады?</Link><button onClick={logout} className="button ghost"><Icon name="logout" />Аккаунттан шығу</button></div></section><section className="panel"><h2>Келесі қадамың</h2><p style={{ marginTop: 12, color: 'var(--muted)' }}>Жеке жоспарыңды жалғастыр немесе оқу жолынан жаңа тақырып таңда.</p><Link href="/plan" className="button primary" style={{ marginTop: 20 }}>Жоспарды ашу</Link></section></div></div>
  </div>;
}
