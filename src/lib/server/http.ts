/** Piccoli aiuti per le API JSON. */
export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export function errore(messaggio: string, status = 400): Response {
  return json({ errore: messaggio }, status);
}

export async function leggiJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Limitatore in memoria: max `max` eventi per chiave in `finestraMs`. */
export function limitatore(max: number, finestraMs: number) {
  const eventi = new Map<string, number[]>();
  return (chiave: string): boolean => {
    const ora = Date.now();
    const lista = (eventi.get(chiave) ?? []).filter((t) => ora - t < finestraMs);
    if (lista.length >= max) {
      eventi.set(chiave, lista);
      return false;
    }
    lista.push(ora);
    eventi.set(chiave, lista);
    if (eventi.size > 5000) eventi.clear();
    return true;
  };
}

/**
 * IP del client. Dietro il proxy di Coolify (Traefik) l'IP reale è l'ULTIMO
 * valore di X-Forwarded-For: i precedenti li può scrivere chiunque.
 */
export function ipCliente(request: Request, clientAddress: string): string {
  const xff = request.headers.get('x-forwarded-for');
  const ultimo = xff?.split(',').pop()?.trim();
  return ultimo || clientAddress;
}

/**
 * Conta solo i tentativi falliti: `bloccato` non consuma, `registra` aggiunge un errore.
 * Usato per i login, così un utente legittimo non si consuma il limite.
 */
export function contatoreErrori(max: number, finestraMs: number) {
  const eventi = new Map<string, number[]>();
  const recenti = (chiave: string) => {
    const ora = Date.now();
    const lista = (eventi.get(chiave) ?? []).filter((t) => ora - t < finestraMs);
    eventi.set(chiave, lista);
    return lista;
  };
  return {
    bloccato: (chiave: string) => recenti(chiave).length >= max,
    registra: (chiave: string) => {
      recenti(chiave).push(Date.now());
      if (eventi.size > 5000) eventi.clear();
    },
  };
}
