import type { APIRoute } from 'astro';
import { daPreparare, evasiDiRecente, segnaEvaso } from '../../../lib/server/db';
import { autorizzato } from '../../../lib/server/auth';
import { errore, json, leggiJson } from '../../../lib/server/http';
import { REPARTI, type Reparto } from '../../../data/menu';

export const prerender = false;

function leggiReparto(v: unknown): Reparto | null | undefined {
  if (v === null || v === undefined || v === '' || v === 'tutti') return null;
  return typeof v === 'string' && v in REPARTI ? (v as Reparto) : undefined;
}

export const GET: APIRoute = ({ cookies, url }) => {
  if (!autorizzato(cookies, 'comanda')) return errore('Non autorizzato', 401);
  const reparto = leggiReparto(url.searchParams.get('reparto'));
  if (reparto === undefined) return errore('Reparto non valido');
  return json({ daPreparare: daPreparare(reparto), evasi: evasiDiRecente(reparto) });
};

/** Segna (o ripristina) come pronte le righe di un ordine per un reparto. */
export const POST: APIRoute = async ({ cookies, request }) => {
  if (!autorizzato(cookies, 'comanda')) return errore('Non autorizzato', 401);
  const body = await leggiJson(request);
  const ordine = Number(body?.ordine);
  const reparto = leggiReparto(body?.reparto);
  if (!Number.isInteger(ordine) || reparto === undefined) return errore('Richiesta non valida');
  segnaEvaso(ordine, reparto, body?.evaso !== false);
  return json({ ok: true });
};
