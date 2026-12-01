'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import Barys from '@/components/Barys';
import Icon from '@/components/Icon';
import { PageHeader, Loading, ErrorNotice } from '@/components/LearningUI';
import { curriculum } from '@/data/curriculum';
import { VOCAB_WORDS } from '@/data/vocabularyData';
import { authFetch } from '@/lib/authFetch';
import type { TutorMode } from '@/lib/tutor';
import type { TutorData } from '@/lib/tutor-types';
import type { VocabularyNotebook } from '@/lib/learning-types';
import { tutorWordKey, type TutorWord } from '@/lib/tutor-word';
import '@/app/tutor/tutor.css';

export default function Tutor() { return <ProtectedRoute><Content /></ProtectedRoute>; }

function Content() {
  const [data, setData] = useState<TutorData | null>(null);
  const [notebook, setNotebook] = useState<VocabularyNotebook | null>(null);
  const [mode, setMode] = useState<TutorMode>('chat');
  const [lessonId, setLessonId] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [outgoing, setOutgoing] = useState('');
  const [error, setError] = useState('');
  const [savingWord, setSavingWord] = useState<string | null>(null);
  const [wordError, setWordError] = useState('');
  const [wordNotice, setWordNotice] = useState('');
  const messages = useRef<HTMLDivElement>(null);
  const sendingLock = useRef(false);
  const savingLock = useRef(false);
  const notebookRevision = useRef(0);
  const waiting = sending || Boolean(data?.pending);

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError('');
    try {
      const response = await authFetch('/api/tutor', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Чат тарихын жүктеу мүмкін болмады.');
      setData(result);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Байланысты тексеріңіз.'); }
    finally { if (showLoading) setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
    const revision = notebookRevision.current;
    void (async () => {
      try {
        const response = await authFetch('/api/vocabulary-progress', { cache: 'no-store' });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (revision === notebookRevision.current) setNotebook(result);
      } catch { if (revision === notebookRevision.current) setWordError('Сөздік белгілерін жүктеу мүмкін болмады. Сөзді қайта сақтау оны екі рет қоспайды.'); }
    })();
  }, [load]);

  useEffect(() => {
    if (!data?.pending || sending) return;
    const timer = window.setInterval(() => { void load(false); }, 3000);
    return () => window.clearInterval(timer);
  }, [data?.pending, sending, load]);

  useEffect(() => {
    if (messages.current) messages.current.scrollTop = messages.current.scrollHeight;
  }, [data?.messages, sending]);

  const savedKeys = useMemo(() => {
    const ids = new Set(notebook?.savedWordIds ?? []);
    return new Set([
      ...VOCAB_WORDS.filter(word => ids.has(word.id)).map(tutorWordKey),
      ...(notebook?.customWords ?? []).map(tutorWordKey),
    ]);
  }, [notebook]);

  async function send(content = input, selectedMode = mode, selectedLesson = lessonId) {
    const text = content.trim();
    if (!text || sendingLock.current || data?.pending) return;
    sendingLock.current = true;
    setSending(true); setOutgoing(text); setError('');
    try {
      const response = await authFetch('/api/tutor', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text, mode: selectedMode, ...(selectedLesson ? { lessonId: selectedLesson } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Хабарлама жіберілмеді.');
      setData(result); setInput(''); setMode(selectedMode);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Хабарлама жіберілмеді. Қайта көріңіз.'); }
    finally { sendingLock.current = false; setSending(false); setOutgoing(''); }
  }

  async function saveWord(word: TutorWord) {
    const key = tutorWordKey(word);
    if (savingLock.current || savedKeys.has(key)) return;
    savingLock.current = true;
    setSavingWord(key); setWordError(''); setWordNotice('');
    try {
      const response = await authFetch('/api/vocabulary-progress', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-custom', word }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Сөз сақталмады.');
      notebookRevision.current++;
      setNotebook(result); setWordNotice(`«${word.word}» сөздік қорының «Сақталған» бөліміне қосылды.`);
    } catch (reason) { setWordError(reason instanceof Error ? reason.message : 'Сөз сақталмады. Қайта көріңіз.'); }
    finally { savingLock.current = false; setSavingWord(null); }
  }

  return <div className="page tutor-page">
    <PageHeader eyebrow="СЕНІҢ ОҚУ СЕРІГІҢ" title="Барыспен бірге жаттығайық." description="Сөздің аудармасын сұра, ағылшын ережесін қазақша түсін немесе қысқа жаттығу орында." />
    {loading ? <Loading /> : !data ? <ErrorNotice message={error} retry={() => void load()} /> : <div className="chat-layout">
      <section className="chat-panel">
        <div className="chat-head"><Barys /><div><h2>Барыс</h2><small>Ағылшын үйренуге көмектесемін</small></div><span className={'chip ' + (data.aiEnabled && data.mode === 'groq' ? 'lime' : 'mint')}>{data.aiEnabled && data.mode === 'groq' ? 'Groq AI' : 'AI-сыз режим'}</span></div>
        {data.notice && <p className="tutor-status-note" role="status">{data.notice}</p>}
        <div className="chat-messages" ref={messages} role="log" aria-live="polite" aria-label="Барыспен әңгіме">
          {data.messages.length ? data.messages.map(message => <div key={message.id} className={'chat-bubble ' + (message.role === 'user' ? 'user' : '')}>
            <div className="tutor-message-meta"><small>{message.role === 'user' ? 'СЕН' : 'БАРЫС'}</small>{message.role === 'assistant' && message.provider && <span>{message.provider === 'groq' ? 'Groq AI' : 'Дайын материал'}</span>}</div>
            <div className="tutor-message-text">{message.content}</div>
            {message.role === 'assistant' && Boolean(message.words?.length) && <div className="tutor-word-list">{message.words.map((word, index) => {
              const key = tutorWordKey(word), saved = savedKeys.has(key);
              return <article className="tutor-word-card" key={key + index} aria-label={`${word.word} — сөз карточкасы`}>
                <div className="tutor-word-heading"><h3 lang="en">{word.word}</h3><span className="level-tag">{word.level}</span></div>
                {word.transcription && <p className="tutor-word-pronunciation" lang="en">{word.transcription}</p>}
                <p className="tutor-word-meaning">{word.kz}</p><p className="tutor-word-example" lang="en">{word.example}</p>
                <button className={'button small ' + (saved ? 'subtle' : 'primary')} type="button" disabled={saved || savingWord !== null} onClick={() => void saveWord(word)} aria-label={`${word.word} — ${saved ? 'сөздікте сақталған' : 'сөздікке сақтау'}`}><Icon name={saved ? 'check' : 'book'} size={16} />{savingWord === key ? 'Сақталуда…' : saved ? 'Сөздікте сақталған' : 'Сөздікке сақтау'}</button>
              </article>;
            })}</div>}
          </div>) : <div className="chat-bubble"><small>БАРЫС</small><div className="tutor-message-text">Сәлем! Маған «hello сөзін аудар», «Present Simple түсіндір» немесе «A1 деңгейіне жаттығу бер» деп жаз. Жаттығудың жауабын келесі хабарламада жібере аласың. Керек сөздеріңді карточкадағы батырмамен сөздігіңе сақта.</div></div>}
          {sending && outgoing && <div className="chat-bubble user"><small>СЕН</small><div className="tutor-message-text">{outgoing}</div></div>}
          {waiting && <div className="chat-bubble" role="status">Барыс жауап дайындап жатыр…</div>}
        </div>
        <div className="suggestions">{data.suggestions.slice(0, 3).map(suggestion => <button key={suggestion.label} disabled={waiting} className="suggestion" onClick={() => void send(suggestion.content, suggestion.mode, suggestion.lessonId)}>{suggestion.label}</button>)}</div>
        {error && <ErrorNotice message={error} retry={() => void load(false)} />}
        {wordError && <div className="tutor-save-notice"><ErrorNotice message={wordError} /></div>}
        {wordNotice && <p className="tutor-save-notice" role="status">{wordNotice} <Link href="/vocabulary?view=saved">Сақталған сөздерге өту →</Link></p>}
        <div className="chat-compose"><form onSubmit={event => { event.preventDefault(); void send(); }}><label className="sr-only" htmlFor="tutor-input">Хабарлама немесе жауап</label><textarea id="tutor-input" rows={2} maxLength={2000} disabled={waiting} value={input} onChange={event => setInput(event.target.value)} placeholder={mode === 'translate' ? 'Қай сөзді немесе тіркесті аударайын?' : mode === 'practice' ? 'Жаттығу сұра немесе жауабыңды жаз…' : 'Сөз аудармасы, түсіндіру немесе жаттығу сұра…'} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} /><button type="submit" className="button primary" disabled={waiting || !input.trim()} aria-label="Хабарламаны жіберу"><Icon name="play" size={18} /></button></form><small>Enter — жіберу · Shift + Enter — жаңа жол · {input.length}/2000</small></div>
      </section>
      <aside className="stack"><div className="panel"><h2 className="tutor-side-title">Бүгін не істейміз?</h2><div className="mode-options">{data.capability.modes.map(item => <button key={item.id} disabled={waiting} className={'mode-option ' + (mode === item.id ? 'active' : '')} aria-pressed={mode === item.id} onClick={() => setMode(item.id)}><strong>{item.label}</strong><small>{item.description}</small></button>)}</div><div className="form-field tutor-lesson"><label htmlFor="tutor-lesson">Сабақ тақырыбы</label><select id="tutor-lesson" value={lessonId} disabled={waiting} onChange={event => setLessonId(event.target.value)}><option value="">Автоматты таңдау</option>{curriculum.map(lesson => <option key={lesson.id} value={lesson.id}>{lesson.level} · {lesson.title}</option>)}</select></div>{data.activeLesson && <p className="tutor-last-lesson">Соңғы тақырып: <Link className="purple-text" href={'/learn/' + data.activeLesson.id}>{data.activeLesson.title}</Link></p>}</div>
        <div className="panel"><div className="panel-header"><h2>Менің сөздігім</h2><Icon name="book" size={20} /></div><p className="tutor-side-description">Жауаптағы сөз карточкасынан «Сөздікке сақтау» батырмасын бас. Сөз, қазақша мағынасы мен мысалы аккаунтыңда қалады.</p><Link href="/vocabulary?view=saved" className="button subtle wide">Сақталған сөздер <Icon name="arrow" size={16} /></Link></div>
        <div className="panel"><div className="panel-header"><h2>Көмекшінің мүмкіндігі</h2><Icon name="spark" size={20} /></div><ul className="rule-list">{data.capability.limitations.map(text => <li key={text}>{text}</li>)}</ul><Link href="/learn" className="button subtle wide tutor-lesson-link">XP үшін сабаққа өту</Link></div>
      </aside>
    </div>}
  </div>;
}
