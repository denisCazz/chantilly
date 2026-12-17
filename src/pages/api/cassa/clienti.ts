import type { APIRoute } from 'astro';
import { randomInt } from 'node:crypto';
import { autorizzato } from '../../../lib/server/auth';
import { clientePerEmail, impostaPassword } from '../../../lib/server/db';
import { hashPassword, normalizzaEmail } from '../../../lib/server/clienti';
import { errore, json, leggiJson } from '../../../lib/server/http';

export const prerender = false;

/** La cassa genera una password temporanea per un cliente che l'ha dimenticata. */
export const POST: APIRoute = async ({ cookies, request }) => {
  if (!autorizzato(cookies, 'cassa')) return errore('Non autorizzato', 401);
  const body = await leggiJson(request);
  const email = normalizzaEmail(body?.email);
  const cliente = email ? clientePerEmail(email) : undefined;
  if (!cliente) return errore('Nessun cliente con questa email', 404);
  // 10 caratteri senza simboli ambigui (0/O, 1/l/I), da dettare a voce.
  const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789';
  const temporanea = Array.from({ length: 10 }, () => alfabeto[randomInt(alfabeto.length)]).join(
    ''
  );
  impostaPassword(cliente.id, await hashPassword(temporanea));
  return json({ ok: true, nome: cliente.nome, password: temporanea });
};
