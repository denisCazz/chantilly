import type { APIRoute } from 'astro';
import { apriSessione, chiudiSessione, verificaPin } from '../../../lib/server/auth';
import { limitatore } from '../../../lib/server/http';

export const prerender = false;

const tentativi = limitatore(10, 10 * 60_000);

function destinazioneSicura(v: FormDataEntryValue | null): string {
  const s = typeof v === 'string' ? v : '';
  return /^\/(comanda|cassa)(\/.*)?$/.test(s) ? s : '/comanda';
}

export const POST: APIRoute = async ({ request, cookies, redirect, clientAddress }) => {
  // Dietro il proxy di Coolify l'IP reale arriva in X-Forwarded-For.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || clientAddress;
  const form = await request.formData();
  const next = destinazioneSicura(form.get('next'));
  if (form.get('esci') === '1') {
    chiudiSessione(cookies);
    return redirect('/staff/login', 303);
  }
  if (!tentativi(ip)) {
    return redirect(`/staff/login?next=${encodeURIComponent(next)}&e=troppi`, 303);
  }
  const ruolo = verificaPin(String(form.get('pin') ?? '').trim());
  if (!ruolo) return redirect(`/staff/login?next=${encodeURIComponent(next)}&e=pin`, 303);
  apriSessione(cookies, ruolo);
  if (next.startsWith('/cassa') && ruolo !== 'cassa') return redirect('/comanda', 303);
  return redirect(next, 303);
};
