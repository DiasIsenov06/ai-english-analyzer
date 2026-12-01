'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Icon from '@/components/Icon';
import { ErrorNotice, Loading, PageHeader } from '@/components/LearningUI';
import { VOCAB_WORDS, type VocabWord } from '@/data/vocabularyData';
import { authFetch } from '@/lib/authFetch';
import type { VocabularyNotebook } from '@/lib/learning-types';

const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
type WordAction = 'save' | 'remove' | 'review' | 'reset-review';
type NotebookWord = Omit<VocabWord, 'id'> & { id: number | string; custom?: boolean; reviewed?: boolean };

export default function VocabularyPage() {
  return <ProtectedRoute><VocabularyContent /></ProtectedRoute>;
}

function VocabularyContent() {
  const [notebook, setNotebook] = useState<VocabularyNotebook | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<number | string | null>(null);
  const [activeLevel, setActiveLevel] = useState<VocabWord['level'] | 'ALL'>('ALL');
  const [view, setView] = useState<'all' | 'saved' | 'reviewed'>('all');
  const [search, setSearch] = useState('');
  const [revealed, setRevealed] = useState<Set<number | string>>(new Set());
  const [visibleCount, setVisibleCount] = useState(24);
  const [canSpeak, setCanSpeak] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | string | null>(null);
  const [speechNotice, setSpeechNotice] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await authFetch('/api/vocabulary-progress', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Сөздік дәптері жүктелмеді.');
      setNotebook(data);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Желіге қосылуды тексеріңіз.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
    const requestedView = new URLSearchParams(window.location.search).get('view');
    if (requestedView === 'saved' || requestedView === 'reviewed') setView(requestedView);
    setCanSpeak('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window);
    return () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); };
  }, [load]);

  const savedIds = useMemo(() => new Set(notebook?.savedWordIds ?? []), [notebook]);
  const reviewedIds = useMemo(() => new Set(notebook?.reviewedWordIds ?? []), [notebook]);
  const customWords = useMemo<NotebookWord[]>(() => (notebook?.customWords ?? []).map(word => ({ ...word, ru: '', topic: 'Чаттан', custom: true })), [notebook]);
  const savedCount = savedIds.size + customWords.length;
  const reviewedCount = reviewedIds.size + customWords.filter(word => word.reviewed).length;
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    // Put new chat cards first in the personal notebook; keep the catalog order in All.
    const candidates: NotebookWord[] = view === 'all' ? [...VOCAB_WORDS, ...customWords] : [...customWords, ...VOCAB_WORDS];
    return candidates.filter((word) => (activeLevel === 'ALL' || word.level === activeLevel) &&
      (view === 'all' || (view === 'saved' ? word.custom || (typeof word.id === 'number' && savedIds.has(word.id)) : word.custom ? word.reviewed : typeof word.id === 'number' && reviewedIds.has(word.id))) &&
      (!query || `${word.word} ${word.kz} ${word.ru} ${word.topic}`.toLocaleLowerCase().includes(query)));
  }, [activeLevel, view, search, savedIds, reviewedIds, customWords]);

  async function update(word: NotebookWord, action: WordAction) {
    if (pendingId !== null) return;
    setPendingId(word.id); setError(''); setSavedNotice('');
    try {
      const response = await authFetch('/api/vocabulary-progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(typeof word.id === 'string' ? { customWordId: word.id, action } : { wordId: word.id, action }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Өзгеріс сақталмады.');
      setNotebook(data);
      setSavedNotice(action === 'save' ? `«${word.word}» қайталау тізіміне сақталды.` : action === 'remove' ? `«${word.word}» тізімнен алынды.` : action === 'review' ? `«${word.word}» қайталанды деп белгіленді.` : `«${word.word}» қайта жаттығуға дайын.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Өзгеріс сақталмады. Қайта көріңіз.'); }
    finally { setPendingId(null); }
  }

  function speak(word: NotebookWord) {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    const voice = new SpeechSynthesisUtterance(word.word);
    utterance.current = voice;
    voice.lang = 'en-US'; voice.rate = 0.85;
    const englishVoice = window.speechSynthesis.getVoices().find((item) => item.lang.startsWith('en'));
    if (englishVoice) voice.voice = englishVoice;
    voice.onend = () => { if (utterance.current === voice) setSpeakingId(null); };
    voice.onerror = (event) => {
      if (utterance.current !== voice) return;
      setSpeakingId(null);
      if (event.error !== 'interrupted' && event.error !== 'canceled') setSpeechNotice('Дыбыстау қолжетімсіз. Сөздің транскрипциясын қолдануға болады.');
    };
    setSpeechNotice(''); setSpeakingId(word.id);
    window.speechSynthesis.speak(voice);
  }

  function reveal(id: number | string) {
    setRevealed((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  return <div className="page vocabulary-page">
    <PageHeader eyebrow="СӨЗДІК ДӘПТЕРІ" title="Әр сөз — жаңа мүмкіндік." description={`${VOCAB_WORDS.length} дайын сөз, қазақша мағына және күнделікті мысалдар. Чаттан қосқан сөздеріңіз де осы жеке дәптерде сақталады.`} />
    <section className="panel vocab-toolbar" aria-label="Сөздерді іздеу және сүзу">
      <div className="vocab-search">
        <label htmlFor="word-search">Сөзді іздеу</label>
        <input id="word-search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setVisibleCount(24); }} placeholder="Мысалы: journey немесе саяхат" autoComplete="off" />
      </div>
      <div className="level-tabs" role="group" aria-label="Сөздік бөлімі">
        <button className={`level-tab ${view === 'all' ? 'active' : ''}`} aria-pressed={view === 'all'} onClick={() => { setView('all'); setVisibleCount(24); }}>Барлық сөздер</button>
        <button className={`level-tab ${view === 'saved' ? 'active' : ''}`} aria-pressed={view === 'saved'} onClick={() => { setView('saved'); setVisibleCount(24); }}>Сақталған {notebook ? savedCount : '…'}</button>
        <button className={`level-tab ${view === 'reviewed' ? 'active' : ''}`} aria-pressed={view === 'reviewed'} onClick={() => { setView('reviewed'); setVisibleCount(24); }}>Қайталанған {notebook ? reviewedCount : '…'}</button>
      </div>
      <div className="level-tabs" role="group" aria-label="Сөздердің деңгейі">
        <button className={`level-tab ${activeLevel === 'ALL' ? 'active' : ''}`} aria-pressed={activeLevel === 'ALL'} onClick={() => { setActiveLevel('ALL'); setVisibleCount(24); }}>Барлығы</button>
        {levels.map((level) => <button className={`level-tab ${activeLevel === level ? 'active' : ''}`} key={level} aria-pressed={activeLevel === level} onClick={() => { setActiveLevel(level); setVisibleCount(24); }}>{level}</button>)}
      </div>
    </section>
    {error && <ErrorNotice message={error} retry={() => void load()} />}
    {savedNotice && <p className="notice" role="status">{savedNotice}</p>}
    {speechNotice && <p className="notice" role="status">{speechNotice}</p>}
    {!canSpeak && !loading && <p className="notice">Бұл браузер сөзді дыбыстай алмайды. Транскрипция мен мысалдар қолжетімді.</p>}
    {loading ? <Loading /> : !notebook ? null : <>
      <div className="section-heading"><p aria-live="polite">{filtered.length} сөз табылды</p><small>«Қайталадым» — өз белгіңіз. XP сабақ нәтижесі үшін беріледі.</small></div>
      {filtered.length === 0 ? <div className="panel empty-state"><Icon name="book" size={40} /><h2>{view === 'all' ? 'Сөз табылмады' : 'Әзірге сөз жоқ'}</h2><p>{view === 'all' ? 'Іздеу сөзін немесе деңгей сүзгісін өзгертіңіз.' : 'Сөздерді сақтап, мағынасын еске түсірген соң қайталанды деп белгілеңіз.'}</p><button className="button subtle" onClick={() => { setSearch(''); setView('all'); setActiveLevel('ALL'); }}>Барлық сөздерді көрсету</button></div> :
        <div className="vocab-grid">{filtered.slice(0, visibleCount).map((word) => {
          const saved = Boolean(word.custom || (typeof word.id === 'number' && savedIds.has(word.id))); const reviewed = word.custom ? Boolean(word.reviewed) : typeof word.id === 'number' && reviewedIds.has(word.id); const open = revealed.has(word.id);
          return <article className={`vocab-card ${reviewed ? 'reviewed' : ''}`} key={word.id}>
            <div className="vocab-card-top"><span className="level-tag">{word.level}</span>{word.custom && <span className="chip mint">Чаттан</span>}<button className="icon-button" aria-label={`«${word.word}» сөзін тыңдау`} title="Сөзді тыңдау" disabled={!canSpeak} onClick={() => speak(word)}><Icon name="sound" />{speakingId === word.id && <span className="sr-only">Дыбысталып жатыр</span>}</button></div>
            <h2 lang="en">{word.word}</h2><p className="pronunciation" lang="en">{word.transcription}</p>
            <p className="vocab-example" lang="en">{word.example}</p>
            <button className="text-button" aria-expanded={open} aria-controls={`word-meaning-${word.id}`} onClick={() => reveal(word.id)}>{open ? 'Мағынасын жасыру' : 'Мағынасын ашу'}</button>
            <div className="vocab-translation" id={`word-meaning-${word.id}`} hidden={!open}>{word.kz}</div>
            <div className="vocab-actions"><button className={`button ${saved ? 'subtle' : 'primary'}`} disabled={pendingId !== null} onClick={() => void update(word, saved ? 'remove' : 'save')}><Icon name={saved ? 'check' : 'book'} size={17} />{pendingId === word.id ? 'Сақталуда…' : saved ? 'Сақталған · алып тастау' : 'Қайталауға сақтау'}</button>
              {saved && <button className="text-button" disabled={pendingId !== null} onClick={() => void update(word, reviewed ? 'reset-review' : 'review')}>{reviewed ? 'Қайта жаттығу' : 'Қайталадым'}</button>}
            </div>
          </article>;
        })}</div>}
      {filtered.length > visibleCount && <div className="load-more"><button className="button subtle" onClick={() => setVisibleCount((count) => count + 24)}>Тағы {Math.min(24, filtered.length - visibleCount)} сөз көрсету</button></div>}
    </>}
  </div>;
}
