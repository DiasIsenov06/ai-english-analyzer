import { NextResponse } from 'next/server';
import { authenticate } from './requestAuth';

export async function authenticateAdmin(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return { response: auth.response };
  if (auth.role !== 'admin') return { response: NextResponse.json({ error: 'Бұл бөлім тек әкімшіге қолжетімді.' }, { status: 403, headers: { 'Cache-Control': 'private, no-store' } }) };
  return { userId: auth.userId, role: auth.role, response: undefined };
}
