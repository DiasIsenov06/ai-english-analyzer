import type { TutorMode } from '@/lib/tutor';
import type { TutorWord } from '@/lib/tutor-word';

export type TutorProvider = 'groq' | 'offline';
export type TutorMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  words: TutorWord[];
  provider: TutorProvider | null;
};
export type TutorCapability = {
  title: string;
  description: string;
  limitations: string[];
  modes: { id: TutorMode; label: string; description: string }[];
};
export type TutorData = {
  mode: TutorProvider;
  aiEnabled: boolean;
  capability: TutorCapability;
  sessionId: string | null;
  messages: TutorMessage[];
  activeLesson: { id: string; title: string; level: string } | null;
  suggestions: { label: string; content: string; mode: TutorMode; lessonId?: string }[];
  pending: boolean;
  notice?: string;
  reply?: string;
};
