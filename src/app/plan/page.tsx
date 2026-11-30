'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import Barys from '@/components/Barys';
import Icon from '@/components/Icon';
import { ErrorNotice, Loading, Meter, PageHeader, Stat } from '@/components/LearningUI';
import { authFetch } from '@/lib/authFetch';
import { useLearning } from '@/lib/useLearning';
import { CURRICULUM_PLAN_SOURCE, focusLabels, formatPlanDate, parseCurriculumDay, parsePlanMeta, planDayCompletion, type SavedPlan } from '@/lib/plan-curriculum';

export default function PlanPage() { return <ProtectedRoute><PlanContent /></ProtectedRoute>; }
function PlanContent() {
  const { progress, loading: progressLoading, error: progressError, reload } = useLearning();
  const [plan, setPlan] = useState<SavedPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await authFetch('/api/plan/current');
      if (!response.ok) throw new Error('Жоспарды жүктеу мүмкін болмады.');
      const data = await response.json(); setPlan(data.plan ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Байланысты тексеріп, қайталаңыз.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function generate() {
    setSaving(true); setError('');
    try {
      const response = await authFetch('/api/plan/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan ? { replacePlanId: plan.id } : {}) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Жоспар сақталмады.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Қайта көріңіз.'); }
    finally { setSaving(false); }
  }
  const meta = plan ? parsePlanMeta(plan.metaJson) : null;
  const isCurrent = meta?.source === CURRICULUM_PLAN_SOURCE;
  const completed = isCurrent && plan ? plan.days.filter(day => planDayCompletion(day, progress).completed).length : 0;
  return <div className="page">
    <PageHeader eyebrow="Өз қарқыныңмен" title="28 күн. Нақты бағыт." description="Жаңа сабақтар, әлсіз тақырыптарды бекіту және әр аптадағы қайталау — бір жоспарда." action={<Link href="/learn" className="button subtle"><Icon name="path" />Оқу жолы</Link>} />
    {error && <ErrorNotice message={error} retry={() => void load()} />}
    {progressError && <ErrorNotice message={progressError} retry={() => void reload()} />}
    {loading || progressLoading ? <Loading /> : !plan && !error ? <section className="continue-card">
      <div><p className="eyebrow">Барыспен бірге</p><h2>Бірінші қадамыңды жоспарлайық</h2><p>Қазіргі деңгейіңе сай сабақтарды 4 аптаға бөлеміз. Сабақ нәтижелері сақталып, аяқталған күндер автоматты белгіленеді.</p><button className="button primary" onClick={() => void generate()} disabled={saving}>{saving ? 'Жоспар құрылуда…' : 'Жеке жоспар құру'}</button></div><Barys />
    </section> : plan ? <div className="stack">
      {!isCurrent && <section className="notice"><div><strong>Бұрынғы жоспарың сақталған</strong><p>Бұл нұсқада тапсырмалар қолмен белгіленген. Ол жаңа сабақ прогресі мен XP-ге қосылмайды. Деңгейіңе сай тексерілетін сабақтары бар жаңа жоспар құра аласың.</p></div><button className="button primary" disabled={saving} onClick={() => void generate()}>{saving ? 'Құрылуда…' : 'Жаңа оқу жоспарын құру'}</button></section>}
      <div className="stat-grid">
        <Stat icon="calendar" value={plan.days.length} label="Жоспардағы күн" note={`${formatPlanDate(plan.days[0]?.date ?? plan.createdAt)} бастап`} />
        <Stat icon="globe" value={meta?.level || progress?.selectedLevel || 'A1'} label="Жаттығу деңгейі" note="Оқу күрделілігінің бағдары" color="mint" />
        <Stat icon="check" value={isCurrent ? `${completed} / ${plan.days.length}` : 'Архив'} label={isCurrent ? 'Нәтижемен расталған күн' : 'Бұрынғы жоспар'} note={isCurrent ? 'Сабақтағы ≥80% нәтиже' : 'Қолмен қойылған белгілер'} color="lime" />
        <Stat icon="target" value={meta?.weakFocus && focusLabels[meta.weakFocus] ? focusLabels[meta.weakFocus] : 'Грамматика'} label="Негізгі назар" note="Жоспар құрылған кездегі дерек" />
      </div>
      {isCurrent && <section className="panel"><div className="panel-header"><div><h2>Жоспардың орындалуы</h2><p>Сабақты оқу жолында аяқта: нәтиже осында автоматты көрінеді.</p></div><span className="chip lime">{completed} күн</span></div><Meter value={plan.days.length ? completed / plan.days.length * 100 : 0} label="28 күндік жоспардың орындалуы" /><p style={{ marginTop: 16, color: 'var(--muted)', fontSize: '.9rem' }}>Қайталау күні сол күннен бастап қайта өткен сабақпен расталады. Күндер ұсыныс ретінде берілген: сабақтарды өз қарқыныңмен оқи аласың.</p></section>}
      {Array.from({ length: Math.ceil(plan.days.length / 7) }, (_, week) => <section className="stack" key={week} aria-labelledby={`week-${week}`}>
        <div className="panel-header"><h2 id={`week-${week}`}>{week + 1}-апта</h2><span className="chip">{week < 2 ? 'Үйрену және бекіту' : 'Қайталау және сенімділік'}</span></div>
        <div className="plan-grid">{plan.days.slice(week * 7, week * 7 + 7).map(day => {
          const data = parseCurriculumDay(day.dataJson);
          const done = isCurrent && planDayCompletion(day, progress).completed;
          return <article className={`plan-day ${done ? 'done' : ''}`} key={day.id}>
            <div className="panel-header"><span className="chip">{day.dayIndex}-күн</span>{done ? <Icon name="check" /> : <Icon name={data?.kind === 'review' ? 'refresh' : 'book'} />}</div>
            <small>{formatPlanDate(day.date)}</small><h3>{data?.title ?? `Архивтегі ${day.dayIndex}-күн`}</h3>
            <p>{data ? `${data.estimatedMinutes} мин шамасында · ${data.kind === 'lesson' ? 'Жаңа сабақ' : 'Қайталау'}` : 'Бұрын сақталған тапсырмалар'}</p>
            <Link href={`/daily-plan/${day.dayIndex}`} className={`button ${done ? 'subtle' : 'ghost'} small`}>{done ? 'Қайта ашу' : 'Күнді ашу'}</Link>
          </article>;
        })}</div>
      </section>)}
      {isCurrent && <section className="panel"><div className="panel-header"><div><h2>Бағытты жаңарту</h2><p>Деңгейің не әлсіз тақырыптарың өзгерсе, бүгіннен басталатын жаңа жоспар құр. Бұрынғы жазбалар мен сабақ нәтижелері сақталады.</p></div><button className="button subtle" disabled={saving} onClick={() => void generate()}>{saving ? 'Құрылуда…' : 'Жоспарды жаңарту'}</button></div></section>}
    </div> : null}
  </div>;
}
