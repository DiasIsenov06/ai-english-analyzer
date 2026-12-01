import { curriculum, getLesson, type CefrLevel, type Exercise, type Lesson } from "@/data/curriculum";
import { normalizeAnswer } from "@/lib/lesson-grading";
import { VOCAB_WORDS } from "@/data/vocabularyData";
import { normalizeTutorWord, type TutorWord } from "@/lib/tutor-word";
import type { TutorCapability } from "@/lib/tutor-types";

export const TUTOR_META = JSON.stringify({ source: "tutor", version: 1 });
export const TUTOR_HISTORY_LIMIT = 40;
export const TUTOR_MODES = ["chat", "translate", "practice", "explain", "review"] as const;
export type TutorMode = (typeof TUTOR_MODES)[number];
export type TutorInput = { content: string; mode: TutorMode; lessonId?: string };
export type TutorState = { lessonId: string | null; exerciseId: string | null; practiceIndex: number; lastMode: TutorMode };
export type TutorMistake = { lessonId: string; exerciseId: string; answer?: string };
export type TutorContext = { level?: string | null; state?: TutorState; mistakes?: TutorMistake[]; hasAttempts?: boolean };

export const tutorCapability: TutorCapability = {
  title: "Барыс · оқу көмекшісі",
  description: "Дайын сабақтарды қазақша түсіндіремін, қысқа тапсырмалар беремін және сақталған қателерді қайталауға көмектесемін.",
  limitations: [
    "Бұл чат AI-сыз жұмыс істейді: жауаптар тек сабақтар каталогы мен тексерілген нәтижелерден құралады.",
    "Еркін эссені, айтылымды немесе жалпы тіл деңгейін бағаламаймын. Чат үшін XP берілмейді.",
    "AI қосылмаған кезде аударма тек дайын сөздіктегі сөздермен шектеледі. Қазір сыртқы AI-ға мәтін жіберілмейді.",
  ],
  modes: [
    { id: "chat", label: "Еркін сұрақ", description: "Сөз сұра, тақырыпты түсін немесе жаттығуды баста." },
    { id: "translate", label: "Сөз аудару", description: "Ағылшын–қазақ аудармасы, мысал және сөздікке сақталатын карточка." },
    { id: "practice" as const, label: "Жаттығу", description: "Бір сұраққа қысқа жауап беріп, эталонмен салыстырыңыз." },
    { id: "explain" as const, label: "Түсіндіру", description: "Таңдалған сабақтың ережесі мен мысалдары." },
    { id: "review" as const, label: "Қателерді қайталау", description: "Сақталған сабақ нәтижелеріндегі қателерді талдау." },
  ],
};

export function getTutorCapability(aiEnabled: boolean): TutorCapability {
  if (!aiEnabled) return tutorCapability;
  return {
    ...tutorCapability,
    description: "Қазақша түсіндіретін AI көмекші: сөз аудармасы, ағылшынша жаттығу және жауаптарыңа түсініктеме.",
    limitations: [
      "Сөзді аударып, мысалмен түсіндіремін. Карточкадағы батырмамен оны өз сөздігіңе сақтай аласың.",
      "Жаттығу сұрасаң, тапсырма беремін және жауабыңды талдаймын. Чат үшін XP берілмейді; сабақ прогресі өзгермейді.",
      "AI қателесуі мүмкін. Осы чаттың соңғы хабарламалары мен таңдалған оқу тақырыбы жауап дайындау үшін Groq қызметіне жіберіледі.",
    ],
  };
}

export function validateTutorInput(value: unknown): TutorInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (typeof input.content !== "string" || !input.content.trim() || input.content.length > 2000) return null;
  if (!TUTOR_MODES.includes(input.mode as TutorMode)) return null;
  if (input.lessonId !== undefined && (typeof input.lessonId !== "string" || !getLesson(input.lessonId))) return null;
  return { content: input.content.trim(), mode: input.mode as TutorMode, ...(input.lessonId ? { lessonId: input.lessonId as string } : {}) };
}

export function parseTutorState(raw: string | null | undefined): TutorState {
  const empty: TutorState = { lessonId: null, exerciseId: null, practiceIndex: 0, lastMode: "practice" };
  try {
    const state = JSON.parse(raw || "null") as Partial<TutorState> | null;
    if (!state || typeof state !== "object") return empty;
    const lesson = typeof state.lessonId === "string" ? getLesson(state.lessonId) : undefined;
    return {
      lessonId: lesson?.id ?? null,
      exerciseId: lesson?.exercises.some(e => e.id === state.exerciseId) ? state.exerciseId! : null,
      practiceIndex: typeof state.practiceIndex === "number" && Number.isInteger(state.practiceIndex) && state.practiceIndex >= 0 ? Math.min(state.practiceIndex, 10000) : 0,
      lastMode: TUTOR_MODES.includes(state.lastMode as TutorMode) ? state.lastMode! : "practice",
    };
  } catch { return empty; }
}

function searchLesson(content: string): Lesson | undefined {
  const text = content.toLocaleLowerCase();
  // Exact lesson titles and meaningful English topic words are lookup keys, never arbitrary user instructions.
  const exact = curriculum.find(l => text.includes(l.title.toLocaleLowerCase()));
  if (exact) return exact;
  const words = text.match(/[a-z]{4,}/g) ?? [];
  const scored = curriculum.map(lesson => ({ lesson, score: words.filter(word => lesson.title.toLowerCase().includes(word)).length }));
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.score ? scored[0].lesson : undefined;
}

export function chooseTutorLesson(input: TutorInput, context: TutorContext): Lesson {
  const explicit = input.lessonId ? getLesson(input.lessonId) : undefined;
  const review = input.mode === "review" && context.mistakes?.[0] ? getLesson(context.mistakes[0].lessonId) : undefined;
  const current = context.state?.lessonId ? getLesson(context.state.lessonId) : undefined;
  // A short answer can itself be another lesson title. Keep an active exercise attached to its original lesson.
  if (input.mode === "practice" && context.state?.lastMode === "practice" && context.state.exerciseId && current) return explicit || current;
  return explicit || review || searchLesson(input.content) || current || curriculum.find(l => l.level === context.level) || curriculum[0];
}

function exerciseText(exercise: Exercise): string {
  const lines = [exercise.passage, exercise.audioText ? `Тыңдалым мәтіні (чатта мәтін түрінде): ${exercise.audioText}` : undefined, exercise.prompt];
  if (exercise.options?.length) lines.push(exercise.options.map((option, i) => `${i + 1}. ${option}`).join("\n"));
  if (exercise.tokens?.length) lines.push(`Сөздер: ${exercise.tokens.join(" · ")}`);
  lines.push(exercise.options?.length ? "Жауап нұсқасының мәтінін немесе нөмірін жазыңыз." : "Жауабыңызды ағылшынша жазыңыз.");
  return lines.filter(Boolean).join("\n\n");
}

function submittedAnswer(exercise: Exercise, text: string) {
  if (exercise.options && /^[1-9]$/.test(text.trim())) return exercise.options[Number(text.trim()) - 1] ?? text;
  return text;
}

function practiceCommand(content: string) {
  return /^(жаттығу|бастау|келесі|жаңа тапсырма|практика|practice|start|next|help|жаттығуды бастау)[.!?\s]*$/i.test(content.trim());
}

function dictionaryWords(content: string): TutorWord[] {
  const query = content.normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim();
  const quoted = content.match(/[«“"]([^»”"]{1,100})[»”"]/)?.[1]?.toLocaleLowerCase().trim();
  const matches = VOCAB_WORDS.filter(word => {
    const keys = [word.word, ...word.kz.split(/[,;/]/)].map(key => key.trim().toLocaleLowerCase());
    return keys.some(key => key === query || key === quoted || (' ' + query + ' ').includes(' ' + key + ' '));
  });
  matches.sort((a, b) => Number(b.word.toLowerCase() === quoted || b.word.toLowerCase() === query || b.kz.toLowerCase() === query) - Number(a.word.toLowerCase() === quoted || a.word.toLowerCase() === query || a.kz.toLowerCase() === query));
  return matches.slice(0, 6).map(normalizeTutorWord).filter((word): word is TutorWord => word !== null);
}

type OfflineTutorReply = { reply: string; words: TutorWord[]; state: TutorState; lesson: { id: string; title: string; level: string } | null };

export function buildOfflineTutorReply(input: TutorInput, context: TutorContext = {}): OfflineTutorReply {
  if (input.mode === 'chat') {
    const text = input.content.trim();
    const practiceRequest = practiceCommand(text) || /(?:жаттығу|тапсырма).{0,24}(?:бер|баста|ұсын|жаса)/i.test(text) || /^(?:(?:can|could|would) you |please )?(?:give(?: me)?|start|create|make).{0,35}(?:exercise|practice|quiz|question)/i.test(text);
    if (practiceRequest) return buildOfflineTutorReply({ ...input, mode: 'practice', content: 'Бастау' }, context);
    if (/^(?:сақталған\s+)?қателер(?:ім(?:ді)?|ді)?(?:\s+(?:көрсет|қайталайық|талда))?[.!?\s]*$/i.test(text) || /^(?:review|show)(?:\s+my)?\s+mistakes[.!?\s]*$/i.test(text)) return buildOfflineTutorReply({ ...input, mode: 'review' }, context);
    if (/аудар|ағылшынша|қазақшасы|мағына|деген\s+не/i.test(text) || /^(?:(?:can|could) you |please )?translate\b|^what (?:does|is)\b.*(?:mean|meaning)|^meaning of\b/i.test(text)) return buildOfflineTutorReply({ ...input, mode: 'translate' }, context);
    if (/түсіндір|^(?:(?:can|could) you |please )?explain\b/i.test(text)) return buildOfflineTutorReply({ ...input, mode: 'explain' }, context);
    // A short English answer can also be a dictionary entry or mention "practice".
    // Finish that specific exercise before interpreting bare words as new intents.
    if (context.state?.lastMode === 'practice' && context.state.exerciseId) return buildOfflineTutorReply({ ...input, mode: 'practice' }, context);
    if (dictionaryWords(text).some(word => word.word.toLowerCase() === text.toLowerCase() || word.kz.toLowerCase() === text.toLowerCase())) return buildOfflineTutorReply({ ...input, mode: 'translate' }, context);
    if (/grammar/i.test(text)) return buildOfflineTutorReply({ ...input, mode: 'explain' }, context);
    return { reply: 'Сәлем! Қазір AI-сыз режимдемін. Дайын сөздіктен сөз аударып бере аламын (мысалы, «hello сөзін аудар»), сабақ ережесін түсіндіремін немесе «Жаттығу бер» десең тапсырма ұсынамын. Еркін сұрақтарға AI жауабы Groq қосылғанда қолжетімді болады.', words: [], state: { ...(context.state ?? parseTutorState(null)), lastMode: 'chat' }, lesson: null };
  }
  if (input.mode === 'translate') {
    const words = dictionaryWords(input.content);
    return {
      reply: words.length ? `Дайын сөздіктен табылған аударма:\n\n${words.map(word => `${word.word} — ${word.kz}\nМысал: ${word.example}`).join('\n\n')}\n\nКерек сөзді төмендегі карточкадан сөздігіңе сақтай аласың.` : 'Бұл сөз дайын сөздіктен табылмады. Қазір AI-сыз режимдемін, сондықтан аударманы ойдан қоспаймын. Groq қосылғанда жаңа сөздер мен сөйлемдерді де аударып бере аламын.',
      words, state: { ...(context.state ?? parseTutorState(null)), exerciseId: null, lastMode: 'translate' }, lesson: null,
    };
  }
  const lesson = chooseTutorLesson(input, context);
  const state: TutorState = { lessonId: lesson.id, exerciseId: null, practiceIndex: 0, lastMode: input.mode };
  const heading = `${lesson.level} · ${lesson.title}`;
  let reply: string;
  if (input.mode === "explain") {
    reply = `${heading}\n\nМақсат: ${lesson.objective}\n\n${lesson.explanation}\n\nМысалдар:\n${lesson.examples.map(e => `• ${e}`).join("\n")}\n\nБекіту үшін «Жаттығу» режимін таңдаңыз. Бұл түсіндірме дайын оқу материалынан алынды.`;
  } else if (input.mode === "review") {
    const mistakes = (context.mistakes ?? []).map(mistake => {
      const source = getLesson(mistake.lessonId);
      const exercise = source?.exercises.find(e => e.id === mistake.exerciseId);
      return source && exercise ? { source, exercise, answer: mistake.answer } : null;
    }).filter((item): item is NonNullable<typeof item> => item !== null).slice(0, 3);
    reply = mistakes.length
      ? `Сақталған сабақ нәтижелерінен ${mistakes.length} тапсырманы қайталайық.\n\n${mistakes.map(({ source, exercise, answer }, i) => `${i + 1}. ${source.title}\n${exercise.prompt}${answer ? `\nСіздің жауабыңыз: ${answer}` : ""}\nДұрыс жауап: ${exercise.answer}\n${exercise.explanation}`).join("\n\n")}\n\nҚателерді түзету үшін осы сабақтарды қайта өтіңіз. Бұл чат оқу нәтижелерін өзгертпейді.`
      : context.hasAttempts
        ? "Соңғы сақталған сабақ нәтижелерінде қайталайтын қате жоқ. Жаңа сабаққа өтіңіз немесе «Жаттығу» режимімен бекітіңіз. Бұл бүкіл ағылшын тілін меңгердіңіз деген баға емес."
        : "Әзірге сақталған сабақ нәтижесі жоқ. Алдымен оқу жолындағы бір сабақты аяқтаңыз. Содан кейін нақты қателеріңіз осы жерде пайда болады. Қазір «Түсіндіру» не «Жаттығу» режимін пайдалануға болады.";
  } else {
    const previous = context.state;
    const previousExercise = previous?.lessonId === lesson.id && previous.lastMode === "practice" && previous.exerciseId
      ? lesson.exercises.find(e => e.id === previous.exerciseId) : undefined;
    const isAnswer = previousExercise && !practiceCommand(input.content);
    let index = previous?.lessonId === lesson.id ? previous.practiceIndex : 0;
    let feedback = "";
    if (isAnswer && input.content.length > 240) {
      state.exerciseId = previousExercise.id;
      state.practiceIndex = index;
      reply = `Мен еркін мәтінді немесе эссені бағаламаймын. Төмендегі бір тапсырмаға қысқа жауап беріңіз.\n\n${exerciseText(previousExercise)}`;
      return { reply, words: [], state, lesson: { id: lesson.id, title: lesson.title, level: lesson.level } };
    }
    if (isAnswer) {
      const answer = submittedAnswer(previousExercise, input.content);
      const accepted = [previousExercise.answer, ...(previousExercise.alternatives ?? [])];
      const correct = accepted.some(expected => normalizeAnswer(expected) === normalizeAnswer(answer));
      feedback = `${correct ? "Дұрыс жауап!" : "Бұл жауап осы тапсырманың эталонына сәйкес келмейді."}\nДұрыс жауап: ${previousExercise.answer}\n${previousExercise.explanation}\n\n`;
      index = (lesson.exercises.findIndex(e => e.id === previousExercise.id) + 1) % lesson.exercises.length;
    }
    const exercise = lesson.exercises[index % lesson.exercises.length];
    state.exerciseId = exercise.id;
    state.practiceIndex = index;
    reply = `${feedback}${heading} · ${index + 1}/${lesson.exercises.length}\n\n${exerciseText(exercise)}\n\nБұл — чаттағы жаттығу. XP және сақталатын сабақ прогресі оқу жолында есептеледі.`;
  }
  return { reply, words: [], state, lesson: { id: lesson.id, title: lesson.title, level: lesson.level } };
}

export function tutorSuggestions(level?: string | null, lessonId?: string | null) {
  const lesson = (lessonId ? getLesson(lessonId) : undefined) || curriculum.find(l => l.level === (level as CefrLevel)) || curriculum[0];
  return [
    { label: "Сөзді аудар", content: "hello сөзін қазақшаға аудар", mode: "translate" as const },
    { label: "Ережені түсіндір", content: `${lesson.title} тақырыбын түсіндір`, mode: "explain" as const, lessonId: lesson.id },
    { label: "Бірге жаттығайық", content: "Жаттығуды бастау", mode: "practice" as const, lessonId: lesson.id },
    { label: "Қателерімді қайталайық", content: "Сақталған қателерімді көрсет", mode: "review" as const },
  ];
}
