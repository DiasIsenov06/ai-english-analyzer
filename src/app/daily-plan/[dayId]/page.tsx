'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { ErrorNotice, Loading, PageHeader } from '@/components/LearningUI';
import { getLesson } from '@/data/curriculum';
import { authFetch } from '@/lib/authFetch';
import { useLearning } from '@/lib/useLearning';
import { focusLabels, formatPlanDate, parseCurriculumDay, planDayCompletion, type SavedPlanDay } from '@/lib/plan-curriculum';
type DetailedDay = SavedPlanDay & { tasks: { id: string; title: string; status: string; type: string }[] };
export default function DayPage() { return <ProtectedRoute><DayContent /></ProtectedRoute>; }
function DayContent() {
  const { dayId } = useParams<{ dayId: string }>();
  const { progress, loading: progressLoading, error: progressError } = useLearning();
  const [day, setDay] = useState<DetailedDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await authFetch(`/api/plan/day/${encodeURIComponent(dayId)}`);
      if (!response.ok) throw new Error(response.status === 404 ? 'Бұл күнге жоспар табылмады. Алдымен жеке жоспар құр.' : 'Күн тапсырмаларын жүктеу мүмкін болмады.');
      setDay((await response.json()).day);
    } catch (e) { setError(e instanceof Error ? e.message : 'Байланысты тексеріп, қайталаңыз.'); }
    finally { setLoading(false); }
  }, [dayId]);
  useEffect(() => { void load(); }, [load]);
  const data = day ? parseCurriculumDay(day.dataJson) : null;
  const completion = day ? planDayCompletion(day, progress) : null;
  return <div className="page"><PageHeader eyebrow="Жеке оқу жоспары" title={day ? `${day.dayIndex}-күн: ${data?.title ?? 'Бұрынғы тапсырмалар'}` : 'Күн тапсырмалары'} description={day ? formatPlanDate(day.date) : undefined} action={<Link className="button subtle" href="/plan">Жоспарға оралу</Link>} />
    {error && <ErrorNotice message={error} retry={() => void load()} />}{progressError && <ErrorNotice message={progressError} />}
    {loading || progressLoading ? <Loading /> : day ? <div className="stack">
      {data ? <>
        <section className="panel"><div className="panel-header"><span className="chip mint">{data.level} · {focusLabels[data.focus]}</span><span className={`chip ${completion?.completed ? 'lime' : ''}`}>{completion?.completed ? 'Нәтижемен расталды' : `${completion?.completeCount ?? 0} / ${completion?.total ?? 0} сабақ`}</span></div><h2>Бүгінгі мақсатың</h2><p style={{ marginTop: 14 }}>{data.description}</p><p style={{ marginTop: 12, color: 'var(--muted)' }}>{data.estimatedMinutes} минут шамасында. {data.kind === 'lesson' ? 'Күн сабақтан кемінде 80% жинағанда аяқталады.' : 'Қайталау осы күннен бастап қайта тапсырып, кемінде 80% жинаған нәтижемен расталады.'}</p></section>
        <div className="stack">{data.reviewLessonIds.map(id => {
          const lesson = getLesson(id)!;
          const unlocked = progress?.unlockedLessonIds.includes(id) ?? false;
          const last = progress?.lessonProgress.find(item => item.lessonId === id);
          return <article className="panel" key={id}><div className="panel-header"><div><p className="eyebrow">{lesson.level} · {lesson.unit}</p><h2>{lesson.title}</h2></div><Icon name={unlocked ? 'book' : 'lock'} /></div><p>{lesson.objective}</p><p style={{ color: 'var(--muted)', marginTop: 12 }}>{lesson.exercises.length} тапсырма · {lesson.durationMinutes} минут шамасында{last ? ` · соңғы нәтиже ${last.accuracy}%` : ' · әлі тапсырылмаған'}</p><div style={{ marginTop: 22 }}>{unlocked ? <Link href={`/learn/${id}`} className="button primary">{last ? 'Сабақты қайталау' : 'Сабақты бастау'}</Link> : <><p style={{ color: 'var(--muted)', marginBottom: 12 }}>Алдымен осы деңгейдің алдыңғы сабағын аяқта.</p><Link href={`/learn?level=${lesson.level}`} className="button subtle">Оқу жолын ашу</Link></>}</div></article>;
        })}</div>
        <section className="notice"><Icon name="spark" /><p>Қателерді түсіну — оқу процесінің бөлігі. <Link href="/training" className="text-button">Барыстан түсіндірме сұра</Link> немесе сабақтағы жауаптарды қайта талда.</p></section>
      </> : <section className="panel"><span className="chip">Архивтегі жоспар</span><h2 style={{ marginTop: 18 }}>Бұрын сақталған тапсырмалар</h2><p style={{ marginTop: 12, color: 'var(--muted)' }}>Бұл тапсырмалардағы белгі қолданушының өз есебі ретінде сақталған. Олар жаңа XP немесе тексерілген сабақ прогресі болып саналмайды.</p><div className="stack" style={{ marginTop: 24 }}>{day.tasks.map(task => <div className="notice" key={task.id}><span>{task.title}</span><small>{task.status === 'completed' ? 'Бұрын орындалды деп белгіленген' : 'Бұрынғы тапсырма'}</small></div>)}</div><Link className="button primary" href="/plan" style={{ marginTop: 24 }}>Жаңа оқу жоспарына көшу</Link></section>}
    </div> : null}
  </div>;
}
