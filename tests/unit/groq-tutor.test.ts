import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GROQ_MODEL, GROQ_TIMEOUT_MS, GroqTutorError, groqFallbackNotice, isGroqTutorEnabled, requestGroqTutorReply } from '@/lib/groq-tutor';
import { decodeTutorMessage, encodeTutorReply, parseTutorReply } from '@/lib/tutor-messages';
import type { TutorInput } from '@/lib/tutor';

const word = { word: 'resilience', kz: 'қиындыққа төзімділік', transcription: '/rɪˈzɪliəns/', example: 'Learning a language builds resilience.', level: 'B2' as const };
const answer = { reply: 'Resilience — қиындыққа төзімділік. Мысалды карточкадан қара.', words: [word] };
const input: TutorInput = { content: 'resilience сөзінің мағынасы қандай?', mode: 'translate' };
const fetchMock = vi.fn();
function providerResponse(content: unknown = answer, finishReason = 'stop') {
  return new Response(JSON.stringify({ choices: [{ finish_reason: finishReason, message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }), { status: 200 });
}
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  vi.stubEnv('GROQ_TUTOR_ENABLED', 'true');
  vi.stubEnv('GROQ_API_KEY', 'synthetic-private-groq-key');
  vi.stubEnv('GROQ_MODEL', '');
  vi.stubEnv('AI_ENABLED', 'false');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Groq tutor transport', () => {
  it('requires explicit tutor enablement and a nonempty server key', async () => {
    expect(isGroqTutorEnabled()).toBe(true);
    vi.stubEnv('GROQ_TUTOR_ENABLED', 'false');
    expect(isGroqTutorEnabled()).toBe(false);
    await expect(requestGroqTutorReply(input, {}, [])).rejects.toMatchObject({ kind: 'unconfigured' });
    vi.stubEnv('GROQ_TUTOR_ENABLED', 'true'); vi.stubEnv('GROQ_API_KEY', ' ');
    await expect(requestGroqTutorReply(input, {}, [])).rejects.toMatchObject({ kind: 'unconfigured' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('uses the fixed Groq endpoint with bounded context, JSON output and server-only authorization', async () => {
    fetchMock.mockResolvedValue(providerResponse());
    const history = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' as const : 'user' as const, content: String(i) + 'x'.repeat(4000) }));
    expect(await requestGroqTutorReply(input, { level: 'B2' }, history)).toEqual(answer);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(request.headers.Authorization).toBe('Bearer synthetic-private-groq-key');
    expect(request.redirect).toBe('error');
    expect(request.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(request.body);
    expect(body.model).toBe(DEFAULT_GROQ_MODEL);
    expect(body.messages).toHaveLength(14);
    expect(body.messages[1].content.startsWith('8x')).toBe(true);
    expect(body.messages.slice(1, -1).every((item: { content: string }) => item.content.length <= 3000)).toBe(true);
    expect(body.messages.at(-1)).toEqual({ role: 'user', content: input.content });
    expect(body.messages[0].content).toContain('Kazakh');
    expect(body.messages[0].content).toContain('"level":"B2"');
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.max_completion_tokens).toBe(4096);
    expect(body.include_reasoning).toBe(false);
    expect(JSON.stringify(body)).not.toContain('synthetic-private-groq-key');
  });
  it('supports a configured model without attaching GPT-specific reasoning options', async () => {
    vi.stubEnv('GROQ_MODEL', 'llama-3.3-70b-versatile'); fetchMock.mockResolvedValue(providerResponse());
    await requestGroqTutorReply(input, {}, []);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.model).toBe('llama-3.3-70b-versatile');
    expect(body).not.toHaveProperty('include_reasoning');
    expect(body).not.toHaveProperty('reasoning_effort');
  });
  it('retains numbered word-card context without forwarding private storage IDs', async () => {
    fetchMock.mockResolvedValue(providerResponse());
    await requestGroqTutorReply({ content: 'Екінші сөзбен сөйлем құра', mode: 'chat' }, {}, [{ role: 'assistant', content: 'Міне, екі сөз.', words: [word, { ...word, word: 'perseverance', kz: 'табандылық' }] }]);
    const history = JSON.parse(fetchMock.mock.calls[0][1].body).messages[1];
    expect(history.content).toContain('Міне, екі сөз.');
    expect(history.content).toContain('"word":"perseverance"');
    expect(history.content.length).toBeLessThanOrEqual(3000);
  });
  it.each([[401, 'authentication'], [403, 'authentication'], [429, 'rate-limit'], [503, 'unavailable']])('redacts provider error details for HTTP %s', async (status, kind) => {
    fetchMock.mockResolvedValue(new Response('private provider or key details', { status: Number(status) }));
    let failure: unknown;
    try { await requestGroqTutorReply(input, {}, []); } catch (error) { failure = error; }
    expect(failure).toMatchObject({ kind });
    expect(String(failure)).not.toContain('private');
    expect(groqFallbackNotice(failure)).not.toContain('private');
  });
  it.each([
    { reply: '', words: [] }, { reply: 'x'.repeat(6001), words: [] }, { reply: 'ok', words: [null] },
    { reply: 'ok', words: [{ ...word, level: 'C3' }] }, { reply: 'ok', words: [{ ...word, word: '<script>' }] },
    { reply: 'ok', words: Array(7).fill(word) }, 'not json',
  ])('rejects malformed structured output %#', async content => {
    fetchMock.mockResolvedValue(providerResponse(content));
    await expect(requestGroqTutorReply(input, {}, [])).rejects.toMatchObject({ kind: 'invalid-response' });
  });
  it('rejects truncated and oversized responses', async () => {
    fetchMock.mockResolvedValueOnce(providerResponse(answer, 'length'));
    await expect(requestGroqTutorReply(input, {}, [])).rejects.toMatchObject({ kind: 'invalid-response' });
    fetchMock.mockResolvedValueOnce(new Response('x'.repeat(100001)));
    await expect(requestGroqTutorReply(input, {}, [])).rejects.toMatchObject({ kind: 'invalid-response' });
  });
  it('aborts delayed providers and does not leak a network exception', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('private transport details')))));
    const result = requestGroqTutorReply(input, {}, []).catch(error => error);
    await vi.advanceTimersByTimeAsync(GROQ_TIMEOUT_MS + 1);
    const failure = await result;
    expect(failure).toBeInstanceOf(GroqTutorError);
    expect(failure.kind).toBe('timeout');
    expect(failure.message).not.toContain('private');
  });
});

describe('persisted tutor cards', () => {
  it('round-trips cards/provider while keeping historical plain text readable', () => {
    const base = { id: 'message', role: 'assistant', createdAt: new Date('2026-12-01T00:00:00Z') };
    const decoded = decodeTutorMessage({ ...base, content: encodeTutorReply(answer, 'groq') });
    expect(decoded).toMatchObject({ content: answer.reply, words: [word], provider: 'groq' });
    expect(decodeTutorMessage({ ...base, content: 'Ескі жауап' })).toMatchObject({ content: 'Ескі жауап', words: [], provider: 'offline' });
    expect(decodeTutorMessage({ ...base, role: 'user', content: encodeTutorReply(answer, 'groq') })).toMatchObject({ words: [], provider: null });
  });
  it('deduplicates identical cards without mixing distinct senses', () => {
    expect(parseTutorReply({ reply: 'ok', words: [word, word, { ...word, kz: 'серпімділік' }] })?.words).toHaveLength(2);
  });
});
