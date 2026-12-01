'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { CopyButton, FriendControls, LearnerAvatar } from '@/components/CommunityUI';
import { ErrorNotice, Loading, Meter, PageHeader, Stat } from '@/components/LearningUI';
import { useCommunity } from '@/context/CommunityContext';
import { useAuth } from '@/context/AuthContext';
import { authFetch } from '@/lib/authFetch';
import { communityDate } from '@/lib/community-format';
import type { FriendAction, PublicProfile } from '@/lib/community-types';

export default function PublicProfilePage() { const { user } = useAuth(); const { userId } = useParams<{ userId: string }>(); return <ProtectedRoute><PublicProfileContent key={(user?.id ?? 'guest') + ':' + userId} /></ProtectedRoute>; }
function PublicProfileContent() {
  const { userId } = useParams<{ userId: string }>();
  const { refresh } = useCommunity();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shareLink, setShareLink] = useState('');
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError('');
    try {
      const response = await authFetch('/api/profiles/' + encodeURIComponent(userId), { signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Профиль табылмады.');
      if (!signal?.aborted) setProfile(data.profile);
    } catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'Профиль жүктелмеді.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [userId]);
  useEffect(() => {
    setProfile(null); setNotice(''); setShareLink(window.location.origin + '/profile/' + encodeURIComponent(userId));
    const controller = new AbortController(); void load(controller.signal);
    return () => controller.abort();
  }, [load, userId]);
  async function action(kind: FriendAction, targetUserId: string) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await authFetch('/api/friends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: kind, targetUserId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Достық өзгертілмеді.');
      setNotice(kind === 'send' ? 'Достық өтініші жіберілді.' : kind === 'accept' ? 'Енді доссыңдар!' : 'Достық күйі жаңарды.');
      await load(); void refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { setBusy(false); }
  }
  return <div className="page community-page"><PageHeader eyebrow="Бір қауымдастық · әркімнің өз жолы" title="Оқушы профилі" action={<Link href="/friends" className="button ghost small"><Icon name="users" size={17} />Достарға оралу</Link>} />
    {error && <ErrorNotice message={error} retry={() => void load()} />}{loading && !profile ? <Loading /> : profile && <>
      <section className="public-profile-hero panel"><LearnerAvatar learner={profile} large /><div className="public-profile-name"><h1>{profile.displayName}</h1><p>@{profile.handle}</p><span className="chip mint">{profile.friendship === 'friends' ? 'Сенің досың' : profile.friendship === 'self' ? 'Бұл сенің профилің' : profile.friendship === 'incoming' ? 'Достық өтінішін жіберді' : profile.friendship === 'outgoing' ? 'Өтінішің жауап күтуде' : 'Ағылшын үйренуші'}</span></div><div className="public-profile-actions"><FriendControls learner={profile} busy={busy} onAction={(kind, targetUserId) => void action(kind, targetUserId)} />{shareLink && <CopyButton value={shareLink} label="Профиль сілтемесі" />}</div></section>
      {notice && <p className="success-text" role="status">{notice}</p>}
      <div className="stat-grid section-gap"><Stat icon="bolt" value={profile.totalXp} label="Жалпы XP" note="Меңгерілген сабақтардан" color="lime" /><Stat icon="flame" value={profile.streak + ' күн'} label="Кіру сериясы" note="Күн сайын сайтқа кіру" color="orange" /><Stat icon="crown" value={profile.longestStreak + ' күн'} label="Ең ұзақ кіру сериясы" note="Жеке рекорд" /><Stat icon="book" value={profile.completedLessons + ' / ' + profile.totalLessons} label="Меңгерілген сабақ" note="Кемінде 80% нәтиже" color="mint" /></div>
      <section className="section-gap"><div className="panel-header"><div><h2>Жетістіктері</h2><p>{profile.achievements.filter(achievement => achievement.earned).length} / {profile.achievements.length} белгі ашылған</p></div><Icon name="star" /></div><div className="achievement-grid">{profile.achievements.map(achievement => <article key={achievement.id} className={'achievement ' + (achievement.earned ? 'earned' : 'locked')}><span className="icon-tile lime"><Icon name={achievement.earned ? achievement.icon : 'lock'} size={25} /></span><h3>{achievement.title}</h3><p>{achievement.description}</p><Meter value={achievement.current / achievement.target * 100} label={achievement.title} /><small>{achievement.earned ? 'Иеленген' : Math.min(achievement.current, achievement.target) + ' / ' + achievement.target}</small></article>)}</div></section>
      <div className="profile-public-footer"><p><Icon name="calendar" size={17} />{communityDate(profile.joinedAt)} · тіркелген күні</p><p>Email, тест жауаптары және жеке деректер көрсетілмейді.</p></div>
    </>}
  </div>;
}
