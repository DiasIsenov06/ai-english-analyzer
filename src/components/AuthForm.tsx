'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import Barys from './Barys';
import { ErrorNotice } from './LearningUI';
import ProfileNameField from './ProfileNameField';

export default function AuthForm({ registering = false }: { registering?: boolean }) {
  const { login, register, loginError } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [level, setLevel] = useState('');
  const [goal, setGoal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <div className="auth-layout"><section className="auth-intro"><Barys mood="celebrate" /><h2>{registering ? 'Жаңа жол осы жерден.' : 'Қайта келгеніңе қуаныштымын!'}</h2><p>Кішкентай қадамдар үлкен нәтижеге жеткізеді. Бүгінгі ағылшының кешегіден жақсы болсын.</p></section><section className="auth-card"><p className="eyebrow">ENGLISH ANALYZER</p><h1>{registering ? 'Саяхатыңды баста' : 'Оқуды жалғастыр'}</h1><p>{registering ? 'Өзіңе ат таңда. Аккаунт ашқан соң аватарыңды құрастыр.' : 'Аккаунтыңа кір. Барыс сені күтіп отыр.'}</p><form className="form-stack" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (registering) { const result = await register({ email, password, displayName, level: level || undefined, goal: goal || undefined }); if (!result.ok) setError(result.error || 'Тіркелу мүмкін болмады.'); }
      else if (!await login(email, password)) setError('Кіру орындалмады.');
    } finally { setBusy(false); }
  }}>
    {registering && <ProfileNameField id="auth-name" value={displayName} onChange={setDisplayName} disabled={busy} />}
    <div className="form-field"><label htmlFor="auth-email">Электрондық пошта</label><input id="auth-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} placeholder="name@example.com" /></div>
    <div className="form-field"><label htmlFor="auth-password">Құпиясөз</label><input id="auth-password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} required minLength={registering ? 8 : 1} maxLength={72} placeholder={registering ? 'Кемінде 8 таңба' : 'Құпиясөзіңіз'} /></div>
    {registering && <div className="form-row"><div className="form-field"><label htmlFor="auth-level">Өзің бағалаған деңгей</label><select id="auth-level" value={level} onChange={event => setLevel(event.target.value)}><option value="">Әзірге білмеймін</option>{['A1','A2','B1','B2','C1','C2'].map(item => <option key={item}>{item}</option>)}</select></div><div className="form-field"><label htmlFor="auth-goal">Оқу мақсаты</label><select id="auth-goal" value={goal} onChange={event => setGoal(event.target.value)}><option value="">Жалпы ағылшын</option><option value="Speaking">Еркін сөйлесу</option><option value="Work">Жұмыс</option><option value="Travel">Саяхат</option><option value="IELTS">IELTS-ке негіз</option></select></div></div>}
    {error && <ErrorNotice message={!registering && loginError ? loginError : error} />}<button className="button primary wide" disabled={busy} type="submit">{busy ? 'Күте тұрыңыз…' : registering ? 'Тіркелу' : 'Кіру'}</button>
  </form><p className="auth-switch">{registering ? 'Аккаунтың бар ма?' : 'Жаңа келгенсің бе?'} <Link href={registering ? '/login' : '/register'}>{registering ? 'Кіру' : 'Тіркелу'}</Link></p><p className="auth-switch"><Link href="/privacy">Деректер қалай сақталады?</Link></p></section></div>;
}
