'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { ErrorNotice, Meter } from '@/components/LearningUI';
import { useCommunity } from '@/context/CommunityContext';
import { useAuth } from '@/context/AuthContext';
import { authFetch } from '@/lib/authFetch';
import type { CommunitySummary, FriendAction, PublicLearner } from '@/lib/community-types';
import Avatar from '@/components/Avatar';
import AvatarEditor from '@/components/AvatarEditor';
import ProfileNameField from '@/components/ProfileNameField';
import { normalizeAvatar, DEFAULT_AVATAR, type AvatarConfig } from '@/lib/avatar';

export function LearnerAvatar({ learner, large = false }: { learner: Pick<PublicLearner, 'displayName' | 'avatarColor'> & { avatar?: AvatarConfig }; large?: boolean }) {
  return <span className={'learner-avatar illustrated-avatar avatar-' + learner.avatarColor + (large ? ' large' : '')} aria-hidden="true"><Avatar value={learner.avatar} decorative /></span>;
}
export function CopyButton({ value, label = 'Көшіру' }: { value: string; label?: string }) {
  const [status, setStatus] = useState('');
  return <div className="copy-action"><button className="button ghost small" onClick={async () => {
    try { await navigator.clipboard.writeText(value); setStatus('Көшірілді'); }
    catch { setStatus('Көшірілмеді. Мәтінді белгілеп көшіріңіз.'); }
  }}><Icon name="copy" size={16} />{label}</button><small role="status">{status}</small></div>;
}
export function FriendControls({ learner, busy, onAction }: { learner: PublicLearner; busy: boolean; onAction: (action: FriendAction, userId: string) => void }) {
  const act = (action: FriendAction) => onAction(action, learner.userId);
  if (learner.friendship === 'self') return <Link href="/profile" className="button ghost small">Менің профилім</Link>;
  if (learner.friendship === 'friends') return <button className="button ghost small" disabled={busy} onClick={() => act('remove')} aria-label={learner.displayName + ' — достықты тоқтату'}>Достықты тоқтату</button>;
  if (learner.friendship === 'incoming') return <div className="actions friend-actions"><button className="button primary small" disabled={busy} onClick={() => act('accept')} aria-label={learner.displayName + ' өтінішін қабылдау'}>Қабылдау</button><button className="button ghost small" disabled={busy} onClick={() => act('decline')} aria-label={learner.displayName + ' өтінішін қабылдамау'}>Қабылдамау</button></div>;
  if (learner.friendship === 'outgoing') return <button className="button ghost small" disabled={busy} onClick={() => act('cancel')}>Өтінішті қайтару</button>;
  return <button className="button subtle small" disabled={busy} onClick={() => act('send')} aria-label={learner.displayName + ' — досқа қосу'}><Icon name="user-plus" size={16} />Досқа қосу</button>;
}
export function LearnerCard({ learner, busy, onAction }: { learner: PublicLearner; busy: boolean; onAction: (action: FriendAction, userId: string) => void }) {
  return <article className="learner-card"><Link className="learner-identity" href={'/profile/' + encodeURIComponent(learner.userId)}><LearnerAvatar learner={learner} /><span><strong>{learner.displayName}</strong><small>@{learner.handle}</small></span></Link><div className="learner-metrics"><span><Icon name="bolt" size={16} />{learner.totalXp} XP</span><span><Icon name="flame" size={16} />{learner.streak} күн</span></div><div className="learner-card-actions"><FriendControls learner={learner} busy={busy} onAction={onAction} /></div></article>;
}
export function CommunityNotice() {
  const { notice, dismissNotice, summary } = useCommunity();
  return <>{summary?.needsProfileName && <div className="community-notice name-choice-notice"><Icon name="user" size={22} /><p>Достарың сені танысын: өз атыңды таңдап, аватарыңды жаса.</p><Link className="button subtle small" href="/profile#profile-settings">Профильді баптау</Link></div>}{notice && <div className="community-notice" role="status"><Icon name="gift" size={22} /><p>{notice}</p><button className="icon-button" aria-label="Хабарламаны жабу" onClick={dismissNotice}><Icon name="close" size={17} /></button></div>}</>;
}
export function CommunityWallet({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { summary, error, loading, refresh } = useCommunity();
  if (!user) return null;
  if (!summary) return <div className={'wallet-strip' + (compact ? ' compact' : '')}>{error ? <button className="text-button" onClick={() => void refresh()} disabled={loading}>Серияны қайта жүктеу</button> : <small role="status">Отың мен кристаллың жүктелуде…</small>}</div>;
  return <div className={'wallet-strip' + (compact ? ' compact' : '')}><Link href="/shop" className={'wallet-stat fire' + (summary.checkedInToday ? ' is-lit' : '')} title="Күнделікті кіру сериясы"><Icon name="flame" size={20} /><strong>{summary.streak}</strong><span>күн</span></Link><Link href="/shop" className="wallet-stat crystals" title="Кристалл әмияны"><Icon name="gem" size={20} /><strong>{summary.crystals}</strong><span>кристалл</span></Link>{!compact && <Link className="wallet-stat freeze" href="/shop" title="Мұздатқыш қоры"><Icon name="snowflake" size={20} /><strong>{summary.freezes}/{summary.maxFreezes}</strong><span>мұздатқыш</span></Link>}</div>;
}
export function CommunityDashboard() {
  const { summary, loading, error, refresh } = useCommunity();
  return <section className="community-dashboard panel"><div className="panel-header"><div><p className="eyebrow">Бірге үйренейік</p><h2>Күнделікті қадамың бағалы</h2></div><Link href="/league" className="button subtle small"><Icon name="trophy" size={17} />Апталық лига</Link></div>
    {error && <ErrorNotice message={error} retry={() => void refresh()} />}
    <CommunityWallet />
    {summary && <><div className="bonus-heading"><p>Келесі сыйлыққа <strong>{summary.nextBonusIn} кіру күні</strong></p><span className="crystal-label"><Icon name="gem" size={17} />+{summary.bonusAmount}</span></div><Meter value={(5 - summary.nextBonusIn) / 5 * 100} label="Келесі бес күндік сыйлық" color="mint" /><p className="community-fineprint">{summary.checkedInToday ? 'Бүгінгі кіруің есептелді. ' : ''}Кіру сериясы — сайтқа күн сайын кіру. Оқу сериясы сабақтарды орындауға байланысты бөлек сақталады.</p></>}
    {!summary && loading && <p className="community-fineprint">Сабақтарды жалғастыра беруге болады.</p>}
    <div className="community-shortcuts"><Link href="/friends"><Icon name="users" size={20} />Достар {summary && summary.incomingRequests > 0 && <span className="nav-count">{summary.incomingRequests}</span>}<Icon name="arrow" size={16} /></Link><Link href="/shop"><Icon name="shop" size={20} />Кристалл дүкені<Icon name="arrow" size={16} /></Link></div>
  </section>;
}
export function ProfileEditor() {
  const { summary, updateSummary, error: contextError, refresh } = useCommunity();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarConfig>({ ...DEFAULT_AVATAR });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const profileId = summary?.profile.userId;
  useEffect(() => {
    if (summary) { setName(summary.needsProfileName ? '' : summary.profile.displayName); setAvatar(normalizeAvatar(summary.profile.avatar)); }
    // Keep an in-progress edit intact when balance refreshes in the background.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setSaved(false);
    try {
      // Finish any midnight/focus check-in before the profile PATCH snapshots
      // its wallet, so changing a nickname cannot hide a freshly earned bonus.
      await refresh();
      const response = await authFetch('/api/community', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: name.trim(), avatar }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Профиль сақталмады.');
      updateSummary(data as CommunitySummary); setName(data.profile.displayName); setSaved(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { setBusy(false); }
  }
  return <section className="panel profile-editor" id="profile-settings"><div className="panel-header"><div><p className="eyebrow">Өзіңді таныстыр</p><h2>Профиль баптаулары</h2><p>Бірегей атың мен өзің жасаған аватар достарыңа көрінеді.</p></div><Icon name="users" /></div>{!summary ? contextError ? <ErrorNotice message={contextError} retry={() => void refresh()} /> : <p className="muted" role="status">Профиль жүктелуде…</p> : <>
    <form className="form-stack" onSubmit={save}><div className="profile-name-row"><ProfileNameField id="display-name" value={name} currentName={summary.needsProfileName ? '' : summary.profile.displayName} disabled={busy} onChange={value => { setName(value); setSaved(false); }} /><div className="profile-name-note"><Icon name="lock" size={20} /><p>Email басқа адамдарға көрсетілмейді. Оқу тарихың мен XP атыңды өзгерткенде сақталады.</p></div></div><div className="avatar-editor-heading"><h3>Аватарыңды құрастыр</h3><p>Әр бөлшегін өзің таңда. Өзгерісті төмендегі батырмамен сақта.</p></div><AvatarEditor value={avatar} disabled={busy} onChange={value => { setAvatar(value); setSaved(false); }} />{error && <ErrorNotice message={error} />}<div className="profile-save-row"><div className="actions"><button className="button primary" disabled={busy || name.trim().length < 2}>{busy ? 'Сақталуда…' : 'Өзгерісті сақтау'}</button><Link className="text-button" href={'/profile/' + summary.profile.userId}>Профильді көру <Icon name="arrow" size={16} /></Link></div><small>{saved ? 'Сақталған түрің барлық бетте көрсетіледі.' : 'Өзгерістер сақтау батырмасын басқанда қолданылады.'}</small></div>{saved && <p className="success-text" role="status">Атың мен аватарың сақталды.</p>}</form>
    <div className="friend-code"><small>Досың іздейтін код</small><strong>@{summary.profile.handle}</strong><CopyButton value={summary.profile.handle} label="Кодты көшіру" /></div></>}
  </section>;
}
