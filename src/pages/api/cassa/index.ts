import type { APIRoute } from 'astro';
import {
  chiudiConto,
  contiAperti,
  ordiniApertiTavolo,
  stornaRiga,
  totaleRighe,
} from '../../../lib/server/db';
import { autorizzato } from '../../../lib/server/auth';
import { errore, json, leggiJson } from '../../../lib/server/http';

export const prerender = false;

/** Senza parametri: elenco tavoli con conto aperto. Con ?tavolo=N: dettaglio. */
export const GET: APIRoute = ({ cookies, url }) => {
  if (!autorizzato(cookies, 'cassa')) return errore('Non autorizzato', 401);
  const t = url.searchParams.get('tavolo');
  if (t === null) return json({ conti: contiAperti() });
  const tavolo = Number(t);
  if (!Number.isInteger(tavolo)) return errore('Tavolo non valido');
  const ordini = ordiniApertiTavolo(tavolo);
  return json({ tavolo, ordini, totale: ordini.reduce((s, o) => s + totaleRighe(o.righe), 0) });
};

/** azione: "chiudi" (conto pagato) | "storna" | "ripristina" una riga. */
export const POST: APIRoute = async ({ cookies, request }) => {
  if (!autorizzato(cookies, 'cassa')) return errore('Non autorizzato', 401);
  const body = await leggiJson(request);
  switch (body?.azione) {
    case 'chiudi': {
      const tavolo = Number(body.tavolo);
      if (!Number.isInteger(tavolo)) return errore('Tavolo non valido');
      return json({ ok: true, ordiniChiusi: chiudiConto(tavolo) });
    }
    case 'storna':
    case 'ripristina': {
      const riga = Number(body.riga);
      if (!Number.isInteger(riga)) return errore('Riga non valida');
      stornaRiga(riga, body.azione === 'storna');
      return json({ ok: true });
    }
    default:
      return errore('Azione non valida');
  }
};
