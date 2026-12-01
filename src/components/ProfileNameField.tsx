'use client';

import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import Icon from '@/components/Icon';

export default function ProfileNameField({ id, value, onChange, disabled = false, currentName = '' }: { id: string; value: string; onChange: (value: string) => void; disabled?: boolean; currentName?: string }) {
  const [result, setResult] = useState<{ value: string; state: 'free' | 'taken' | 'checking' | 'error'; message: string } | null>(null);
  useEffect(() => {
    if (value.trim().length < 2 || value === currentName) { setResult(null); return; }
    const controller = new AbortController();
    setResult({ value, state: 'checking', message: 'Аттың бос екенін тексеріп жатырмыз…' });
    const timer = window.setTimeout(async () => {
      try {
        const response = await authFetch('/api/profile-name?name=' + encodeURIComponent(value), { signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        setResult({ value, state: response.ok ? data.available ? 'free' : 'taken' : 'error', message: data.message || data.error || 'Атты тексеру уақытша қолжетімсіз.' });
      } catch { if (!controller.signal.aborted) setResult({ value, state: 'error', message: 'Байланыс жоқ. Сақтау кезінде қайта тексеріледі.' }); }
    }, 400);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [currentName, value]);
  const shown = result?.value === value ? result : null;
  return <div className="form-field profile-name-field"><label htmlFor={id}>Қолданушы аты</label><input id={id} value={value} onChange={event => onChange(event.target.value)} minLength={2} maxLength={32} required autoComplete="nickname" placeholder="Мысалы: Есқат_English" disabled={disabled} aria-describedby={id + '-hint ' + id + '-status'} aria-invalid={shown?.state === 'taken' || undefined} /><small id={id + '-hint'}>2–32 таңба: әріп, сан, бос орын, нүкте, _ немесе -. Ат бірегей болуы керек; бас әріп пен бос орын оны басқа атқа айналдырмайды.</small><div id={id + '-status'} className={'name-availability ' + (shown?.state ?? '')} role="status">{shown && <><Icon name={shown.state === 'free' ? 'check' : shown.state === 'checking' ? 'refresh' : 'user'} size={16} /><span>{shown.message}</span></>}</div></div>;
}
