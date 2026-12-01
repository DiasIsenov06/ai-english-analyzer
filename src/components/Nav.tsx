'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useCommunity } from '@/context/CommunityContext';
import { CommunityWallet, LearnerAvatar } from './CommunityUI';
import Icon, { type IconName } from './Icon';
import Barys from './Barys';

const items: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Басты бет', icon: 'home' },
  { href: '/learn', label: 'Оқу жолы', icon: 'path' },
  { href: '/dashboard', label: 'Менің прогресім', icon: 'chart' },
  { href: '/plan', label: 'Жеке жоспар', icon: 'calendar' },
  { href: '/vocabulary', label: 'Сөздік қор', icon: 'book' },
  { href: '/tutor', label: 'Барыспен жаттығу', icon: 'chat' },
  { href: '/friends', label: 'Достарым', icon: 'users' },
  { href: '/league', label: 'Апталық лига', icon: 'trophy' },
  { href: '/shop', label: 'Дүкен', icon: 'shop' },
];
export default function Nav() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { summary } = useCommunity();
  const [open, setOpen] = useState(false);
  const isAdmin = user?.role === 'admin';
  const name = summary?.profile.displayName ?? user?.displayName ?? (user ? 'Менің аккаунтым' : 'Саяхатыңды баста');
  const visibleItems = isAdmin ? [{ href: '/admin', label: 'Админ панелі', icon: 'lock' as const }] : items;
  const homeHref = isAdmin ? '/admin' : '/';
  const brand = <><span className="brand-symbol"><Icon name="bolt" size={25} /></span><span>English<span className="brand-sub">ANALYZER</span></span></>;
  return <>
    <a className="skip-link" href="#main-content">Мазмұнға өту</a>
    <div className="mobile-top"><Link className="brand" href={homeHref}>{brand}</Link><div className="mobile-wallet">{isAdmin ? <span className="chip mint"><Icon name="lock" size={14} />Әкімші</span> : <CommunityWallet compact />}</div><button className="icon-button" aria-label={open ? 'Мәзірді жабу' : 'Мәзірді ашу'} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button></div>
    {open && <button className="nav-overlay" aria-label="Мәзірді жабу" onClick={() => setOpen(false)} />}
    <aside className={'sidebar ' + (open ? 'is-open' : '')}>
      <Link className="brand" href={homeHref} onClick={() => setOpen(false)}>{brand}</Link>
      {!isAdmin && <CommunityWallet compact />}
      <span className="sidebar-caption">{isAdmin ? 'ӘКІМШІ КЕҢІСТІГІ' : 'СЕНІҢ ОҚУ КЕҢІСТІГІҢ'}</span>
      <div className="sidebar-scroll"><nav aria-label="Негізгі навигация">{visibleItems.map(item => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return <Link key={item.href} href={item.href} onClick={() => setOpen(false)} aria-current={active ? 'page' : undefined} className={'nav-item ' + (active ? 'active' : '')}><Icon name={item.icon} /><span>{item.label}</span>{item.href === '/friends' && Boolean(summary?.incomingRequests) && <span className="nav-count" aria-label={summary!.incomingRequests + ' жаңа өтініш'}>{summary!.incomingRequests}</span>}</Link>;
      })}</nav>{!isAdmin && <div className="sidebar-companion"><Barys /><p>Кішкентай қадам.<br /><strong>Үлкен өзгеріс.</strong></p><Link href="/test" onClick={() => setOpen(false)} className="button subtle small">Деңгейді анықтау</Link></div>}</div>
      <div className="sidebar-bottom"><Link href={isAdmin ? '/admin' : user ? '/profile' : '/login'} onClick={() => setOpen(false)} className="profile-link">{!isAdmin && summary ? <LearnerAvatar learner={summary.profile} /> : <span className="avatar"><Icon name={isAdmin ? 'lock' : 'user'} size={18} /></span>}<span><strong>{name}</strong><small>{isAdmin ? 'Басқару аккаунты' : user ? 'Жеке кабинет' : 'Кіру / Тіркелу'}</small></span>{user && <Icon name="arrow" size={16} />}</Link>{user && <button className="logout-button" onClick={() => { logout(); setOpen(false); }}><Icon name="logout" size={16} />Шығу</button>}<Link href="/privacy" className="privacy-link" onClick={() => setOpen(false)}>Деректер және құпиялық</Link></div>
    </aside>
  </>;
}
