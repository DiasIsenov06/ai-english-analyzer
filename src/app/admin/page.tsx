'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { ErrorNotice, Loading, Meter, PageHeader } from '@/components/LearningUI';
import { useAuth } from '@/context/AuthContext';
import { authFetch } from '@/lib/authFetch';
import { communityDate } from '@/lib/community-format';
import type { AdminAuditEntry, AdminOverview, AdminUserDetail, AdminUsers } from '@/lib/admin-types';
import './admin.css';

const auditLabels: Record<string, string> = { 'account-suspended': 'Аккаунт шектелді', 'account-restored': 'Шектеу алынды', 'admin-created': 'Әкімші аккаунты құрылды' };
const walletLabels: Record<string, string> = { 'streak-bonus': 'Кіру сериясының сыйлығы', 'league-prize': 'Лига жүлдесі', 'freeze-purchase': 'Мұздатқыш сатып алу' };
async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authFetch(path, init);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Әкімші деректері жүктелмеді.');
  return data as T;
}
function AuditList({ entries }: { entries: AdminAuditEntry[] }) {
  return entries.length ? <div className="admin-audit-list">{entries.map(entry => <article key={entry.id}><span className={'admin-audit-icon ' + (entry.action === 'account-suspended' ? 'warn' : '')}><Icon name={entry.action === 'account-suspended' ? 'lock' : 'check'} size={19} /></span><div><h3>{auditLabels[entry.action] ?? 'Әкімші әрекеті'}</h3><p>{entry.targetName && <strong>{entry.targetName} · </strong>}{entry.reason}</p><small>{entry.actor} · {communityDate(entry.createdAt, { time: true })}</small></div></article>)}</div> : <div className="admin-empty"><Icon name="lock" /><p>Әзірге әкімші әрекеттері жоқ.</p></div>;
}
export default function AdminPage() {
  const { user, isLoading } = useAuth();
  return <ProtectedRoute>{isLoading ? <Loading /> : user?.role === 'admin' ? <AdminContent key={user.id} currentUserId={user.id} /> : <div className="page"><PageHeader eyebrow="Қорғалған бөлім" title="Әкімші рұқсаты қажет" description="Бұл бөлімді тек әкімші аккаунты аша алады." /><Link href="/dashboard" className="button primary">Оқу кеңістігіне оралу</Link></div>}</ProtectedRoute>;
}
function AdminContent({ currentUserId }: { currentUserId: string }) {
  const [tab, setTab] = useState<'overview' | 'users' | 'curriculum' | 'audit'>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUsers | null>(null);
  const [loading, setLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(false);
  const [error, setError] = useState('');
  const [usersError, setUsersError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState({ query: '', filter: 'all', page: 1 });
  const [selected, setSelected] = useState('');
  const overviewRequest = useRef(0);
  const usersRequest = useRef(0);
  const loadOverview = useCallback(async () => {
    const request = ++overviewRequest.current; setLoading(true); setError('');
    try { const data = await adminFetch<AdminOverview>('/api/admin'); if (request === overviewRequest.current) setOverview(data); }
    catch (cause) { if (request === overviewRequest.current) setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { if (request === overviewRequest.current) setLoading(false); }
  }, []);
  const loadUsers = useCallback(async () => {
    const request = ++usersRequest.current; setUsersLoading(true); setUsersError('');
    try { const data = await adminFetch<AdminUsers>('/api/admin/users?' + new URLSearchParams({ q: search.query, page: String(search.page), status: search.filter })); if (request === usersRequest.current) setUsers(data); }
    catch (cause) { if (request === usersRequest.current) setUsersError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { if (request === usersRequest.current) setUsersLoading(false); }
  }, [search]);
  useEffect(() => { void loadOverview(); }, [loadOverview]);
  useEffect(() => { if (tab === 'users') void loadUsers(); }, [loadUsers, tab]);
  const changed = () => { void loadOverview(); void loadUsers(); };
  return <div className="page admin-page"><PageHeader eyebrow="BARYS · БАСҚАРУ ОРТАЛЫҒЫ" title="Әкімші панелі" description="Қауымдастықтың нақты жағдайы, оқу белсенділігі және аккаунттарды басқару." action={<button className="button ghost small" disabled={loading || usersLoading} onClick={() => { void loadOverview(); if (tab === 'users') void loadUsers(); }}><Icon name="refresh" size={17} />Жаңарту</button>} />
    <div className="admin-access-note"><span className="icon-tile mint"><Icon name="lock" size={20} /></span><div><strong>Әкімші ретінде кірдіңіз</strong><p>Бұл аккаунт тек басқаруға арналған: оқушыларға көрінбейді, достыққа және лигаға қатыспайды. Әр шектеу мен оны алу әрекеті журналға сақталады.</p></div></div>
    <div className="admin-tabs" role="tablist" aria-label="Әкімші бөлімдері">{([{ id: 'overview', label: 'Шолу', icon: 'chart' }, { id: 'users', label: 'Қолданушылар', icon: 'users' }, { id: 'curriculum', label: 'Оқу мазмұны', icon: 'book' }, { id: 'audit', label: 'Әрекеттер журналы', icon: 'lock' }] as const).map(item => <button key={item.id} role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} className={tab === item.id ? 'selected' : ''}><Icon name={item.icon} size={19} />{item.label}</button>)}</div>
    {error && <ErrorNotice message={error} retry={() => void loadOverview()} />}
    {loading && !overview ? <Loading /> : overview && <>
      {tab === 'overview' && <div role="tabpanel" aria-label="Шолу"><div className="admin-metrics">{[
        { label: 'Барлық аккаунт', value: overview.stats.users, note: overview.stats.admins + ' әкімші', icon: 'users' },
        { label: '7 күнде кіргендер', value: overview.stats.active7Days, note: 'Кіру күні тіркелген аккаунттар', icon: 'flame' },
        { label: 'Осы аптаның XP', value: overview.stats.weeklyXp, note: communityDate(overview.weekStart, { year: false }) + ' бастап', icon: 'bolt' },
        { label: 'Меңгерілген сабақ', value: overview.stats.completedLessons, note: 'Әр оқушының алғаш меңгеруі', icon: 'book' },
        { label: 'Шектелген аккаунт', value: overview.stats.suspended, note: 'Қолжетімділігі уақытша тоқтаған', icon: 'lock' },
        { label: 'Кристалл айналымы', value: overview.stats.crystalsInCirculation, note: 'Әмияндардағы қазіргі қалдық', icon: 'gem' },
      ].map(metric => <article className="admin-metric panel" key={metric.label}><Icon name={metric.icon as 'users'} size={23} /><p>{metric.label}</p><strong>{metric.value.toLocaleString('en-US')}</strong><small>{metric.note}</small></article>)}</div>
        <div className="admin-overview-grid"><section className="panel"><div className="panel-header"><div><h2>Платформа жағдайы</h2><p>Жүйеден алынған ағымдағы деректер</p></div><Icon name="check" /></div><dl className="admin-system"><div><dt>Дерекқор</dt><dd className="mint-text">Қосылған</dd></div><div><dt>Оқу мазмұны</dt><dd>{overview.curriculum.reduce((sum, level) => sum + level.lessons, 0)} сабақ · A1–C2</dd></div><div><dt>Апталық топтар</dt><dd>{overview.stats.weekGroups} белсенді топ</dd></div><div><dt>Жалпы оқу XP</dt><dd>{overview.stats.totalXp}</dd></div><div><dt>AI режимі</dt><dd>{overview.system.aiEnabled && overview.system.externalAiConfigured ? 'AI қосулы' : 'Дайын оқу көмекшісі'}</dd></div><div><dt>Уақыт белдеуі</dt><dd>Asia/Qyzylorda</dd></div></dl><p className="community-fineprint">XP мен сабақ нәтижелері оқушының серверде бағаланған жұмысынан есептеледі.</p></section><section className="panel"><div className="panel-header"><h2>Соңғы әрекеттер</h2><button className="text-button" onClick={() => setTab('audit')}>Барлығын көру</button></div><AuditList entries={overview.audit.slice(0, 5)} /></section></div>
      </div>}
      {tab === 'users' && <div role="tabpanel" aria-label="Қолданушылар"><section className="panel"><div className="panel-header"><div><h2>Қолданушыларды басқару</h2><p>Аты, дос коды немесе email арқылы іздеңіз.</p></div><span className="chip">{users?.total ?? '…'} аккаунт</span></div><form className="admin-search" onSubmit={(event: FormEvent) => { event.preventDefault(); setSelected(''); setSearch({ query: query.trim(), filter, page: 1 }); }}><div className="form-field"><label htmlFor="admin-search">Аты немесе email</label><input id="admin-search" value={query} onChange={event => setQuery(event.target.value)} maxLength={80} placeholder="Қолданушыны іздеу" /></div><div className="form-field"><label htmlFor="admin-filter">Аккаунт күйі</label><select id="admin-filter" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Барлығы</option><option value="active">Қолжетімді</option><option value="suspended">Шектелген</option></select></div><button className="button primary" disabled={usersLoading}>Іздеу</button></form>
        {usersError && <ErrorNotice message={usersError} retry={() => void loadUsers()} />}{usersLoading && !users ? <Loading /> : users && <><div className="admin-user-list" aria-busy={usersLoading}>{users.users.length ? users.users.map(account => <article className="admin-user-row" key={account.id}><div className="admin-user-name"><span className="admin-initial" aria-hidden="true">{Array.from(account.displayName)[0]}</span><div><strong>{account.displayName}</strong><small>{account.email}</small><span className={'chip ' + (account.isSuspended ? 'admin-warning' : account.role === 'admin' ? 'mint' : '')}>{account.role === 'admin' ? 'Әкімші' : account.isSuspended ? 'Шектелген' : 'Қолданушы'}</span></div></div><div className="admin-user-stats"><span><Icon name="bolt" size={15} />{account.totalXp} XP</span><span><Icon name="book" size={15} />{account.completedLessons} сабақ</span><span><Icon name="flame" size={15} />{account.loginStreak} күн</span></div><button className="button ghost small" onClick={() => setSelected(account.id)} aria-label={account.displayName + ' аккаунтын қарау'}>Қарау</button></article>) : <div className="admin-empty">Қолданушы табылмады.</div>}</div><div className="admin-pagination"><span>{users.page} / {users.pages} бет</span><div className="actions"><button className="button ghost small" disabled={usersLoading || users.page <= 1} onClick={() => setSearch(previous => ({ ...previous, page: previous.page - 1 }))}>Алдыңғы</button><button className="button ghost small" disabled={usersLoading || users.page >= users.pages} onClick={() => setSearch(previous => ({ ...previous, page: previous.page + 1 }))}>Келесі</button></div></div></>}
      </section>{selected && <AdminDetail key={selected} userId={selected} currentUserId={currentUserId} onChanged={changed} onClose={() => setSelected('')} />}</div>}
      {tab === 'curriculum' && <section role="tabpanel" aria-label="Оқу мазмұны"><div className="panel-header"><div><h2>A1–C2 оқу каталогы</h2><p>Қолданыстағы сабақтар мен тапсырмалар саны</p></div><span className="chip mint">{overview.curriculum.reduce((sum, level) => sum + level.exercises, 0)} тапсырма</span></div><div className="admin-curriculum">{overview.curriculum.map(level => <section className="panel" key={level.level}><div className="panel-header"><h2>{level.level}</h2><span className="chip">{level.lessons} сабақ</span></div><ol>{level.items.map(lesson => <li key={lesson.id}><span>{lesson.title}</span><small>{lesson.exercises} тапсырма</small></li>)}</ol></section>)}</div></section>}
      {tab === 'audit' && <section className="panel" role="tabpanel" aria-label="Әрекеттер журналы"><div className="panel-header"><div><h2>Әкімші әрекеттерінің журналы</h2><p>Соңғы 40 әрекет · кім, қашан және қандай себеппен орындады</p></div><Icon name="lock" /></div><AuditList entries={overview.audit} /></section>}
      <p className="admin-updated">Жаңартылды: {communityDate(overview.generatedAt, { time: true })}</p>
    </>}
  </div>;
}
function AdminDetail({ userId, currentUserId, onChanged, onClose }: { userId: string; currentUserId: string; onChanged: () => void; onClose: () => void }) {
  const [data, setData] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const panel = useRef<HTMLElement | null>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError('');
    try { const next = await adminFetch<AdminUserDetail>('/api/admin/users/' + encodeURIComponent(userId), { signal }); if (!signal?.aborted) setData(next); }
    catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [userId]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); panel.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return () => controller.abort(); }, [load]);
  async function changeStatus(event: FormEvent) {
    event.preventDefault(); if (!data || busy) return; setBusy(true); setError(''); setNotice('');
    try { const next = await adminFetch<AdminUserDetail>('/api/admin/users/' + encodeURIComponent(userId), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: data.user.isSuspended ? 'restore' : 'suspend', reason: reason.trim() }) }); setData(next); setReason(''); setNotice(next.user.isSuspended ? 'Аккаунт шектелді. Себебі журналға сақталды.' : 'Шектеу алынды. Қолданушы қайта кіре алады.'); onChanged(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Өзгеріс сақталмады.'); }
    finally { setBusy(false); }
  }
  return <section className="panel admin-detail section-gap" ref={panel}><div className="panel-header"><h2>Аккаунт мәліметі</h2><button className="icon-button" aria-label="Аккаунт мәліметін жабу" onClick={onClose}><Icon name="close" /></button></div>{error && <ErrorNotice message={error} retry={() => void load()} />}{loading && !data ? <Loading /> : data && <><div className="admin-detail-heading"><div><h3>{data.user.displayName}</h3><p>{data.user.email}</p><small>Тіркелген: {communityDate(data.user.createdAt)}</small></div><span className={'chip ' + (data.user.isSuspended ? 'admin-warning' : 'mint')}>{data.user.role === 'admin' ? 'Әкімші' : data.user.isSuspended ? 'Уақытша шектелген' : 'Қолжетімді'}</span></div><div className="admin-detail-numbers"><span><strong>{data.user.totalXp}</strong> жалпы XP</span><span><strong>{data.user.weeklyXp}</strong> апталық XP</span><span><strong>{data.user.crystals}</strong> кристалл</span><span><strong>{data.user.freezes}</strong> мұздатқыш</span><span><strong>{data.learning.accuracy ?? '—'}{data.learning.accuracy !== null ? '%' : ''}</strong> дәлдік</span></div>
      <div className="admin-detail-grid"><section><h3>Деңгейлердегі прогресс</h3><div className="admin-levels">{data.learning.levels.map(level => <div key={level.level}><div><strong>{level.level}</strong><span>{level.completed}/{level.total}</span></div><Meter value={level.completed / level.total * 100} label={level.level + ' меңгерілген сабақтар'} /></div>)}</div></section><section><h3>Қолжетімділікті басқару</h3>{data.user.role === 'admin' || userId === currentUserId ? <p className="community-fineprint">Әкімші аккаунты бұл бөлімнен шектелмейді.</p> : <form onSubmit={changeStatus} className="form-stack"><p className="community-fineprint">{data.user.isSuspended ? 'Шектеуді алғанда пайдаланушы бұрынғы нәтижелерімен оқуын жалғастырады.' : 'Шектеу жаңа кіруді және қолданыстағы сеанстардың сұрауларын тоқтатады. Оқу тарихы сақталады.'}</p>{data.user.suspensionReason && <p className="admin-reason">Қазіргі себеп: {data.user.suspensionReason}</p>}<div className="form-field"><label htmlFor="admin-action-reason">{data.user.isSuspended ? 'Шектеуді алу себебі' : 'Шектеу себебі'}</label><textarea id="admin-action-reason" value={reason} onChange={event => setReason(event.target.value)} required minLength={5} maxLength={300} rows={3} placeholder="Себебін нақты жазыңыз" /></div><button className={'button ' + (data.user.isSuspended ? 'primary' : 'admin-danger')} disabled={busy || reason.trim().length < 5}>{busy ? 'Сақталуда…' : data.user.isSuspended ? 'Шектеуді алуды растау' : 'Уақытша шектеуді растау'}</button></form>}{notice && <p className="success-text" role="status">{notice}</p>}</section></div>
      <details className="admin-history"><summary>Кристалл тарихы · {data.wallet.length}</summary>{data.wallet.length ? data.wallet.map(item => <div key={item.id}><span>{walletLabels[item.reason] ?? 'Кристалл операциясы'}<small>{communityDate(item.createdAt, { time: true })}</small></span><strong>{item.amount > 0 ? '+' : ''}{item.amount}</strong></div>) : <p>Әзірге операция жоқ.</p>}</details><details className="admin-history"><summary>Лига тарихы · {data.leagues.length}</summary>{data.leagues.length ? data.leagues.map(item => <div key={item.weekStart}><span>{communityDate(item.weekStart, { year: false })} · {item.groupNumber} топ<small>{item.finalRank === null ? 'Апта әлі аяқталмаған' : item.finalRank + '-орын · ' + item.finalXp + ' XP'}</small></span><strong>+{item.prize}</strong></div>) : <p>Әзірге лигаға қатыспаған.</p>}</details><div className="section-gap"><h3>Осы аккаунт бойынша әрекеттер</h3><AuditList entries={data.audit} /></div>
    </>}</section>;
}
