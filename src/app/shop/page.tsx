'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { ErrorNotice, Loading, Meter, PageHeader } from '@/components/LearningUI';
import { useCommunity } from '@/context/CommunityContext';
import { useAuth } from '@/context/AuthContext';
import { authFetch } from '@/lib/authFetch';
import { communityDate } from '@/lib/community-format';
import type { ShopResponse } from '@/lib/community-types';

const reasons: Record<string, string> = { 'streak-bonus': 'Бес күндік кіру сыйлығы', 'freeze-purchase': 'Мұздатқыш сатып алу', 'league-prize': 'Апталық лига сыйлығы' };
function entryDate(value: string) { return communityDate(value, { time: true }); }
export default function ShopPage() { const { user } = useAuth(); return <ProtectedRoute><ShopContent key={user?.id ?? 'guest'} /></ProtectedRoute>; }
function ShopContent() {
  const { user } = useAuth();
  const { summary: communitySummary, refresh, updateSummary } = useCommunity();
  const [data, setData] = useState<ShopResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const purchaseKey = useRef<string | null>(null);
  const purchaseInFlight = useRef(false);
  const loadInFlight = useRef(false);
  const revision = useRef(0);
  const observedWallet = useRef('');
  const storageKey = 'barys-freeze-purchase:' + user?.id;
  const load = useCallback(async (settleCheckIn = true) => {
    if (purchaseInFlight.current || loadInFlight.current) return;
    loadInFlight.current = true;
    const requestRevision = revision.current;
    setLoading(true); setError('');
    try {
      // The provider owns check-in. Waiting for its shared request prevents reading
      // yesterday's balance before a new five-day reward is committed.
      if (settleCheckIn) await refresh();
      const response = await authFetch('/api/shop');
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || 'Дүкен жүктелмеді.');
      if (requestRevision !== revision.current || purchaseInFlight.current) return;
      setData(next);
      // Keep this GET snapshot local: the provider owns check-in balances.
    } catch (cause) { if (requestRevision === revision.current) setError(cause instanceof Error ? cause.message : 'Қайта көріңіз.'); }
    finally { loadInFlight.current = false; setLoading(false); }
  }, [refresh]);
  useEffect(() => {
    try { purchaseKey.current = sessionStorage.getItem(storageKey); setPending(Boolean(purchaseKey.current)); } catch { /* In-memory retry key still prevents double charging in this view. */ }
    void load();
  }, [load, storageKey]);
  useEffect(() => {
    if (!communitySummary) return;
    const signature = [communitySummary.lastCheckInDate, communitySummary.crystals, communitySummary.freezes].join(':');
    const previous = observedWallet.current;
    observedWallet.current = signature;
    // Midnight/focus awards can arrive while this page stays open. Reload the
    // receipt list once, without starting another check-in cycle.
    if (previous && previous !== signature && !purchaseInFlight.current && !loadInFlight.current) void load(false);
  }, [communitySummary, load]);
  async function purchase() {
    if (purchaseInFlight.current || loadInFlight.current || !data) return;
    purchaseInFlight.current = true; revision.current++;
    setBusy(true); setError(''); setNotice('');
    if (!purchaseKey.current) {
      purchaseKey.current = crypto.randomUUID();
      try { sessionStorage.setItem(storageKey, purchaseKey.current); } catch { /* Keep the same in-memory key for retries. */ }
    }
    setPending(true);
    try {
      const response = await authFetch('/api/shop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: 'streak-freeze', idempotencyKey: purchaseKey.current }) });
      const next = await response.json();
      if (!response.ok) {
        // A definitive validation rejection has not charged the wallet. Network/5xx retries retain the key.
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          purchaseKey.current = null; setPending(false);
          try { sessionStorage.removeItem(storageKey); } catch { /* No persistent storage available. */ }
        }
        throw new Error(next.error || 'Сатып алу расталмады. Сол өтінішті қайта тексеріңіз.');
      }
      setData(next); updateSummary(next.summary);
      purchaseKey.current = null; setPending(false);
      try { sessionStorage.removeItem(storageKey); } catch { /* No persistent storage available. */ }
      setNotice('Сатып алу расталды. Мұздатқыш қорың жаңарды.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Байланысты тексеріп, қайта көріңіз.'); }
    finally { purchaseInFlight.current = false; setBusy(false); }
  }
  const wallet = communitySummary ?? data?.summary;
  const item = data?.items.find(product => product.id === 'streak-freeze');
  const full = Boolean(wallet && wallet.freezes >= wallet.maxFreezes);
  const affordable = Boolean(wallet && item && wallet.crystals >= item.price);
  return <div className="page community-page"><PageHeader eyebrow="Тұрақтылығың — өз сыйлығың" title="Кристалл дүкені" description="Кристалл жина. Күтпеген үзілісте отыңды сақтайтын мұздатқыш ал." action={<Link href="/league" className="button ghost small"><Icon name="trophy" size={17} />Лига сыйлықтары</Link>} />
    {error && <ErrorNotice message={error} retry={() => void load()} />}{notice && <p className="success-text section-gap" role="status">{notice}</p>}
    {loading && !data ? <Loading /> : data && wallet && <>
      <section className="wallet-banner"><div className="crystal-hero" aria-hidden="true"><Icon name="gem" size={57} /></div><div><p className="eyebrow">Сенің әмияның</p><strong>{wallet.crystals}<span> кристалл</span></strong><p>Оқудағы тұрақтылығың мен лигадағы жеңісің үшін.</p></div><Link href="/friends" className="button ghost small">Достарым <Icon name="arrow" size={16} /></Link></section>
      <div className="shop-grid"><section className="shop-product panel"><div className="product-heading"><span className="chip mint">Кіру сериясын қорғайды</span><span className="chip">{wallet.freezes} / {wallet.maxFreezes} қорда</span></div><div className="freeze-art" aria-hidden="true"><Icon name="snowflake" size={88} /><span><Icon name="flame" size={28} /></span></div><h2>{item?.name || 'Серияны мұздатқыш'}</h2><p>{item?.description || 'Өткізіп алған бір күніңде отыңды сақтайды.'}</p><div className="product-price"><Icon name="gem" size={25} /><strong>{item?.price ?? '—'}</strong><span>кристалл / 1 дана</span></div>
        <button className="button primary wide" onClick={() => void purchase()} disabled={busy || loading || !item || (!pending && (full || !affordable))}>{busy ? 'Сатып алу тексерілуде…' : pending ? 'Алдыңғы сатып алуды тексеру' : full ? 'Қорың толық' : !affordable ? 'Кристалл жеткіліксіз' : 'Мұздатқыш сатып алу'}</button>
        {pending && <p className="community-fineprint">Бұрынғы өтініш қайта тексеріледі. Сол сатып алу үшін кристалл екінші рет алынбайды.</p>}
        <p className="community-fineprint">Мұздатқыш автоматты іске қосылады. Бір күнді бір дана қорғайды, ең көбі {wallet.maxFreezes} дана сақталады.</p>
      </section><aside className="stack"><section className="panel bonus-card"><div className="panel-header"><h2>Бес күндік сыйлық</h2><Icon name="gift" /></div><div className="streak-number"><Icon name="flame" size={31} /><strong>{wallet.streak}</strong><span>кіру күні</span></div><p>Тағы <strong>{wallet.nextBonusIn} күн</strong> кірсең, <strong className="crystal-label">+{wallet.bonusAmount} кристалл</strong> аласың.</p><Meter value={(5 - wallet.nextBonusIn) / 5 * 100} label="Бес күндік кристалл сыйлығына дейін" color="mint" /><div className="bonus-days" aria-hidden="true">{Array.from({ length: 5 }, (_, index) => <span key={index} className={index < 5 - wallet.nextBonusIn ? 'done' : ''}>{index === 4 ? <Icon name="gift" size={18} /> : <Icon name="check" size={17} />}</span>)}</div><small>{wallet.checkedInToday ? 'Бүгінгі кіру есептелді.' : 'Бүгінгі кіруді жаңарту үшін бетті қайта аш.'} Уақыт белдеуі: Қазақстан.</small></section><section className="panel"><h2>От қалай сақталады?</h2><ul className="community-rules"><li>Аккаунтыңмен күн сайын сайтқа кір. Бір күнде бірнеше рет кіру бір рет қана есептеледі.</li><li>Мұздатқышты үзілістен бұрын ал. Келесі кіргенде жететін қор болса, өткізіп алған күндер автоматты қорғалады.</li><li>Мұздатылған күн серияны ұзартып, сыйлық бермейді. Ол тек жиналған серияны сақтайды.</li><li>Қор үзілістің барлық күнін жабуға жетпесе, жаңа серия басталады. Қалған мұздатқыш босқа жұмсалмайды.</li></ul></section></aside></div>
      <section className="panel section-gap"><div className="panel-header"><div><h2>Кристалл тарихы</h2><p>Сыйлықтар мен сатып алулардың сақталған есебі</p></div><Icon name="gem" /></div>{data.transactions.length ? <div className="wallet-history">{data.transactions.map(entry => <article key={entry.id}><span className={'icon-tile ' + (entry.amount > 0 ? 'mint' : 'purple')}><Icon name={entry.amount > 0 ? 'gift' : 'snowflake'} size={20} /></span><div><h3>{reasons[entry.reason] || 'Кристалл операциясы'}</h3><p>{entryDate(entry.createdAt)}</p><small>Операциядан кейін: {entry.balanceAfter} кристалл</small></div><strong className={entry.amount > 0 ? 'mint-text' : 'muted'}>{entry.amount > 0 ? '+' : ''}{entry.amount}</strong></article>)}</div> : <p className="community-empty">Алғашқы бес күндік сыйлық немесе лига жүлдесі осы жерде көрінеді.</p>}</section>
    </>}
  </div>;
}
