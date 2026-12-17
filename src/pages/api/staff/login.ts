import type { APIRoute } from 'astro';
import { apriSessione, chiudiSessione, verificaPin } from '../../../lib/server/auth';
import { contatoreErrori, ipCliente } from '../../../lib/server/http';

export const prerender = false;

// Errori di PIN: max 8 per IP e max 40 in totale ogni 15 minuti.
// Il tetto globale ferma chi cambia IP a ogni tentativo (a costo di bloccare
// per qualche minuto anche lo staff, che però ha già la sessione aperta).
const perIp = contatoreErrori(8, 15 * 60_000);
const globale = contatoreErrori(40, 15 * 60_000);

function destinazioneSicura(v: FormDataEntryValue | null): string {
  const s = typeof v === 'string' ? v : '';
  return /^\/(comanda|cassa)(\/.*)?$/.test(s) ? s : '/comanda';
}

export const POST: APIRoute = async ({ request, cookies, redirect, clientAddress }) => {
  const ip = ipCliente(request, clientAddress);
  const form = await request.formData();
  const next = destinazioneSicura(form.get('next'));
  if (form.get('esci') === '1') {
    chiudiSessione(cookies);
    return redirect('/staff/login', 303);
  }
  if (perIp.bloccato(ip) || globale.bloccato('*')) {
    return redirect(`/staff/login?next=${encodeURIComponent(next)}&e=troppi`, 303);
  }
  const ruolo = verificaPin(String(form.get('pin') ?? '').trim());
  if (!ruolo) {
    perIp.registra(ip);
    globale.registra('*');
    await new Promise((r) => setTimeout(r, 400));
    return redirect(`/staff/login?next=${encodeURIComponent(next)}&e=pin`, 303);
  }
  apriSessione(cookies, ruolo);
  if (next.startsWith('/cassa') && ruolo !== 'cassa') return redirect('/comanda', 303);
  return redirect(next, 303);
};
