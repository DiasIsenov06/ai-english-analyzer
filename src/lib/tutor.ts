import { curriculum, getLesson, type CefrLevel, type Exercise, type Lesson } from "@/data/curriculum";
import { normalizeAnswer } from "@/lib/lesson-grading";

export const TUTOR_META = JSON.stringify({ source: "tutor", version: 1 });
export const TUTOR_HISTORY_LIMIT = 40;
export const TUTOR_MODES = ["practice", "explain", "review"] as const;
export type TutorMode = (typeof TUTOR_MODES)[number];
export type TutorInput = { content: string; mode: TutorMode; lessonId?: string };
export type TutorState = { lessonId: string | null; exerciseId: string | null; practiceIndex: number; lastMode: TutorMode };
export type TutorMistake = { lessonId: string; exerciseId: string; answer?: string };
export type TutorContext = { level?: string | null; state?: TutorState; mistakes?: TutorMistake[]; hasAttempts?: boolean };

export const tutorCapability = {
  title: "Барыс · оқу көмекшісі",
  description: "Дайын сабақтарды қазақша түсіндіремін, қысқа тапсырмалар беремін және сақталған қателерді қайталауға көмектесемін.",
  limitations: [
    "Бұл чат AI-сыз жұмыс істейді: жауаптар тек сабақтар каталогы мен тексерілген нәтижелерден құралады.",
    "Еркін эссені, айтылымды немесе жалпы тіл деңгейін бағаламаймын. Чат үшін XP берілмейді.",
    "AI арқылы еркін диалог бөлек провайдер қосылғанда ғана қолжетімді болады. Қазір сыртқы AI-ға мәтін жіберілмейді.",
  ],
  modes: [
    { id: "practice" as const, label: "Жаттығу", description: "Бір сұраққа қысқа жауап беріп, эталонмен салыстырыңыз." },
    { id: "explain" as const, label: "Түсіндіру", description: "Таңдалған сабақтың ережесі мен мысалдары." },
    { id: "review" as const, label: "Қателерді қайталау", description: "Сақталған сабақ нәтижелеріндегі қателерді талдау." },
  ],
};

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

export function buildOfflineTutorReply(input: TutorInput, context: TutorContext = {}) {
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
      return { reply, state, lesson: { id: lesson.id, title: lesson.title, level: lesson.level } };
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
  return { reply, state, lesson: { id: lesson.id, title: lesson.title, level: lesson.level } };
}

export function tutorSuggestions(level?: string | null, lessonId?: string | null) {
  const lesson = (lessonId ? getLesson(lessonId) : undefined) || curriculum.find(l => l.level === (level as CefrLevel)) || curriculum[0];
  return [
    { label: "Ережені түсіндір", content: `${lesson.title} тақырыбын түсіндір`, mode: "explain" as const, lessonId: lesson.id },
    { label: "Бірге жаттығайық", content: "Жаттығуды бастау", mode: "practice" as const, lessonId: lesson.id },
    { label: "Қателерімді қайталайық", content: "Сақталған қателерімді көрсет", mode: "review" as const },
  ];
}
