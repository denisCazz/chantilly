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
