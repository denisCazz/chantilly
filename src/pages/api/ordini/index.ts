import type { APIRoute } from 'astro';
import {
  creaOrdine,
  ordiniApertiTavolo,
  totaleRighe,
  MAX_QTA,
  MAX_RIGHE,
} from '../../../lib/server/db';
import { tavoloValido } from '../../../lib/server/auth';
import { clienteCorrente } from '../../../lib/server/clienti';
import { errore, json, leggiJson, limitatore } from '../../../lib/server/http';

export const prerender = false;

const perTavolo = limitatore(6, 60_000);

/** Il cliente vede il proprio conto aperto (riepilogo, senza dati di altri tavoli). */
export const GET: APIRoute = ({ url }) => {
  const tavolo = Number(url.searchParams.get('t'));
  if (!tavoloValido(tavolo, url.searchParams.get('k') ?? undefined))
    return errore('Tavolo non valido', 404);
  const ordini = ordiniApertiTavolo(tavolo);
  return json({
    tavolo,
    totale: ordini.reduce((t, o) => t + totaleRighe(o.righe), 0),
    ordini: ordini.map((o) => ({
      id: o.id,
      creato_il: o.creato_il,
      righe: o.righe
        .filter((r) => !r.stornata)
        .map((r) => ({ nome: r.nome, qta: r.qta, prezzo: r.prezzo, pronto: !!r.evasa_il })),
    })),
  });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const body = await leggiJson(request);
  if (!body) return errore('Richiesta non valida');
  const tavolo = Number(body.tavolo);
  if (!tavoloValido(tavolo, typeof body.k === 'string' ? body.k : undefined)) {
    return errore('Tavolo non valido: riprova a inquadrare il QR del tavolo', 404);
  }
  if (!perTavolo(String(tavolo)))
    return errore('Troppi ordini in poco tempo, attendi un momento', 429);

  const righe = Array.isArray(body.righe) ? body.righe : [];
  if (righe.length === 0 || righe.length > MAX_RIGHE) return errore('Ordine vuoto o troppo lungo');
  const pulite: { id: string; qta: number }[] = [];
  for (const r of righe) {
    const id = typeof r?.id === 'string' ? r.id : '';
    const qta = Number(r?.qta);
    if (!id || !Number.isInteger(qta) || qta < 1 || qta > MAX_QTA)
      return errore('Quantità non valida');
    pulite.push({ id, qta });
  }
  const note = typeof body.note === 'string' ? body.note.slice(0, 200) : undefined;

  try {
    const id = creaOrdine(tavolo, pulite, note, clienteCorrente(cookies)?.id);
    return json({ ok: true, id }, 201);
  } catch (e) {
    return errore(e instanceof Error ? e.message : 'Errore');
  }
};
