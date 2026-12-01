import { NextResponse } from 'next/server';
import { CommunityError } from './community-store';

export function communityJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function communityFailure(error: unknown) {
  return communityJson({ error: error instanceof CommunityError ? error.message : 'Сұрау орындалмады. Қайта байқап көріңіз.' }, error instanceof CommunityError ? error.status : 500);
}

export async function readCommunityBody(request: Request, expectedKeys: string[]): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') ?? '0') > 4096) throw new CommunityError(413, 'Сұрау тым үлкен.');
  const text = await request.text().catch(() => { throw new CommunityError(400, 'Сұрау оқылмады.'); });
  if (text.length > 4096) throw new CommunityError(413, 'Сұрау тым үлкен.');
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new CommunityError(400, 'JSON пішімі дұрыс емес.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== expectedKeys.length || Object.keys(body).some(key => !expectedKeys.includes(key))) throw new CommunityError(400, 'Сұрау өрістері дұрыс емес.');
  return body as Record<string, unknown>;
}

export function validUserId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
