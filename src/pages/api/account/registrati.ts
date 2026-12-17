import type { APIRoute } from 'astro';
import { creaCliente } from '../../../lib/server/db';
import {
  PASSWORD_MIN,
  apriSessioneCliente,
  destinazioneCliente,
  hashPassword,
  normalizzaEmail,
  testo,
} from '../../../lib/server/clienti';
import { ipCliente, limitatore } from '../../../lib/server/http';

export const prerender = false;

const perIp = limitatore(5, 60 * 60_000);

export const POST: APIRoute = async ({ request, cookies, redirect, clientAddress }) => {
  const form = await request.formData();
  const next = destinazioneCliente(form.get('next'));
  const torna = (e: string) =>
    redirect(`/account/registrati?e=${e}&next=${encodeURIComponent(next)}`, 303);

  const email = normalizzaEmail(form.get('email'));
  const nome = testo(form.get('nome'), 60);
  const telefono = testo(form.get('telefono'), 20).replace(/[^\d+ ]/g, '') || null;
  const password = String(form.get('password') ?? '');
  if (!nome || !email) return torna('dati');
  if (password.length < PASSWORD_MIN || password.length > 200) return torna('password');
  if (form.get('privacy') !== 'on') return torna('privacy');
  if (!perIp(ipCliente(request, clientAddress))) return torna('troppi');

  const id = creaCliente({
    email,
    nome,
    telefono,
    password: await hashPassword(password),
    marketing: form.get('marketing') === 'on',
  });
  if (!id) return torna('esiste');
  apriSessioneCliente(cookies, { id, versione: 1 });
  return redirect(next, 303);
};
