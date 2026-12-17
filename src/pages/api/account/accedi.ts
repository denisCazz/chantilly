import type { APIRoute } from 'astro';
import { clientePerEmail } from '../../../lib/server/db';
import {
  apriSessioneCliente,
  destinazioneCliente,
  normalizzaEmail,
  verificaPassword,
} from '../../../lib/server/clienti';
import { contatoreErrori, ipCliente } from '../../../lib/server/http';

export const prerender = false;

// Errori: max 10 per IP e max 6 per email ogni 15 minuti.
const perIp = contatoreErrori(10, 15 * 60_000);
const perEmail = contatoreErrori(6, 15 * 60_000);

export const POST: APIRoute = async ({ request, cookies, redirect, clientAddress }) => {
  const form = await request.formData();
  const next = destinazioneCliente(form.get('next'));
  const ip = ipCliente(request, clientAddress);
  const email = normalizzaEmail(form.get('email'));
  const torna = (e: string) =>
    redirect(`/account/accedi?e=${e}&next=${encodeURIComponent(next)}`, 303);

  if (perIp.bloccato(ip) || (email && perEmail.bloccato(email))) return torna('troppi');
  const cliente = email ? clientePerEmail(email) : undefined;
  const ok = await verificaPassword(String(form.get('password') ?? ''), cliente?.password);
  if (!cliente || !ok) {
    perIp.registra(ip);
    if (email) perEmail.registra(email);
    return torna('credenziali');
  }
  apriSessioneCliente(cookies, cliente);
  return redirect(next, 303);
};
