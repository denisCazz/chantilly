import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { CATALOGO, type Reparto } from '../../data/menu';

const DB_PATH = process.env.DB_PATH ?? './data/chantilly.db';

let db: DatabaseSync | undefined;

function getDb(): DatabaseSync {
  if (db) return db;
  mkdirSync(dirname(DB_PATH), { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA foreign_keys = ON;
		CREATE TABLE IF NOT EXISTS ordini (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			tavolo INTEGER NOT NULL,
			note TEXT,
			creato_il TEXT NOT NULL DEFAULT (datetime('now')),
			stato TEXT NOT NULL DEFAULT 'aperto' CHECK (stato IN ('aperto', 'pagato')),
			pagato_il TEXT
		);
		CREATE TABLE IF NOT EXISTS righe (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			ordine_id INTEGER NOT NULL REFERENCES ordini(id) ON DELETE CASCADE,
			voce_id TEXT NOT NULL,
			nome TEXT NOT NULL,
			reparto TEXT NOT NULL,
			prezzo INTEGER NOT NULL,
			qta INTEGER NOT NULL CHECK (qta > 0),
			evasa_il TEXT,
			stornata INTEGER NOT NULL DEFAULT 0
		);
		CREATE INDEX IF NOT EXISTS idx_ordini_tavolo_stato ON ordini(tavolo, stato);
		CREATE INDEX IF NOT EXISTS idx_righe_ordine ON righe(ordine_id);
		CREATE INDEX IF NOT EXISTS idx_righe_reparto_evasa ON righe(reparto, evasa_il);
		CREATE TABLE IF NOT EXISTS clienti (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			email TEXT NOT NULL UNIQUE COLLATE NOCASE,
			nome TEXT NOT NULL,
			telefono TEXT,
			password TEXT NOT NULL,
			marketing INTEGER NOT NULL DEFAULT 0,
			versione INTEGER NOT NULL DEFAULT 1,
			creato_il TEXT NOT NULL DEFAULT (datetime('now'))
		);
	`);
  // Migrazione: collega gli ordini al cliente registrato (se ha ordinato da loggato).
  const colonne = db.prepare('PRAGMA table_info(ordini)').all() as { name: string }[];
  if (!colonne.some((c) => c.name === 'cliente_id')) {
    db.exec(
      'ALTER TABLE ordini ADD COLUMN cliente_id INTEGER REFERENCES clienti(id) ON DELETE SET NULL'
    );
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_ordini_cliente ON ordini(cliente_id, id)');
  return db;
}

export interface Riga {
  id: number;
  ordine_id: number;
  voce_id: string;
  nome: string;
  reparto: Reparto;
  prezzo: number;
  qta: number;
  evasa_il: string | null;
  stornata: number;
}

export interface Ordine {
  id: number;
  tavolo: number;
  note: string | null;
  creato_il: string;
  stato: 'aperto' | 'pagato';
  righe: Riga[];
}

export interface RichiestaRiga {
  id: string;
  qta: number;
}

export const MAX_RIGHE = 30;
export const MAX_QTA = 20;

/** Crea un ordine. I prezzi vengono sempre presi dal catalogo, mai dal client. */
export function creaOrdine(
  tavolo: number,
  richiesta: RichiestaRiga[],
  note?: string,
  clienteId?: number | null
): number {
  const d = getDb();
  const righe = richiesta.map((r) => {
    const voce = CATALOGO.get(r.id);
    if (!voce) throw new Error(`Prodotto non valido: ${r.id}`);
    return { voce, qta: r.qta };
  });
  d.exec('BEGIN');
  try {
    const { lastInsertRowid } = d
      .prepare('INSERT INTO ordini (tavolo, note, cliente_id) VALUES (?, ?, ?)')
      .run(tavolo, note?.trim() || null, clienteId ?? null);
    const ins = d.prepare(
      'INSERT INTO righe (ordine_id, voce_id, nome, reparto, prezzo, qta) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const { voce, qta } of righe) {
      ins.run(lastInsertRowid, voce.id, voce.nome, voce.reparto, voce.prezzo, qta);
    }
    d.exec('COMMIT');
    return Number(lastInsertRowid);
  } catch (e) {
    d.exec('ROLLBACK');
    throw e;
  }
}

function caricaRighe(ordini: Omit<Ordine, 'righe'>[], filtroRighe = ''): Ordine[] {
  if (ordini.length === 0) return [];
  const ids = ordini.map((o) => o.id);
  const righe = getDb()
    .prepare(
      `SELECT * FROM righe WHERE ordine_id IN (${ids.map(() => '?').join(',')}) ${filtroRighe} ORDER BY id`
    )
    .all(...ids) as unknown as Riga[];
  return ordini.map((o) => ({ ...o, righe: righe.filter((r) => r.ordine_id === o.id) }));
}

/** Ordini del conto aperto di un tavolo (vista cliente e cassa). */
export function ordiniApertiTavolo(tavolo: number): Ordine[] {
  const ordini = getDb()
    .prepare("SELECT * FROM ordini WHERE tavolo = ? AND stato = 'aperto' ORDER BY id")
    .all(tavolo) as unknown as Omit<Ordine, 'righe'>[];
  return caricaRighe(ordini);
}

/** Righe ancora da preparare, raggruppate per ordine. reparto null = tutti. */
export function daPreparare(reparto: Reparto | null): Ordine[] {
  const filtro = reparto ? 'AND r.reparto = ?' : '';
  const args = reparto ? [reparto] : [];
  const ordini = getDb()
    .prepare(
      `SELECT DISTINCT o.* FROM ordini o JOIN righe r ON r.ordine_id = o.id
			 WHERE r.evasa_il IS NULL AND r.stornata = 0 ${filtro} ORDER BY o.id`
    )
    .all(...args) as unknown as Omit<Ordine, 'righe'>[];
  return caricaRighe(
    ordini,
    `AND evasa_il IS NULL AND stornata = 0 ${reparto ? "AND reparto = '" + reparto + "'" : ''}`
  );
}

/** Ultimi ordini evasi, per poter annullare un tocco sbagliato. */
export function evasiDiRecente(reparto: Reparto | null, limite = 8): Ordine[] {
  const filtro = reparto ? 'AND r.reparto = ?' : '';
  const args = reparto ? [reparto] : [];
  const ordini = getDb()
    .prepare(
      `SELECT o.*, MAX(r.evasa_il) AS ultima FROM ordini o JOIN righe r ON r.ordine_id = o.id
			 WHERE r.evasa_il IS NOT NULL AND r.stornata = 0 ${filtro}
			   AND r.evasa_il > datetime('now', '-3 hours')
			 GROUP BY o.id ORDER BY ultima DESC LIMIT ${Number(limite)}`
    )
    .all(...args) as unknown as Omit<Ordine, 'righe'>[];
  return caricaRighe(
    ordini,
    `AND evasa_il IS NOT NULL AND stornata = 0 ${reparto ? "AND reparto = '" + reparto + "'" : ''}`
  );
}

export function segnaEvaso(ordineId: number, reparto: Reparto | null, evaso: boolean): void {
  const filtro = reparto ? 'AND reparto = ?' : '';
  const args = reparto ? [ordineId, reparto] : [ordineId];
  getDb()
    .prepare(
      `UPDATE righe SET evasa_il = ${evaso ? "datetime('now')" : 'NULL'}
			 WHERE ordine_id = ? AND stornata = 0 ${filtro}`
    )
    .run(...args);
}

export interface ContoTavolo {
  tavolo: number;
  totale: number;
  pezzi: number;
  primo_ordine: string;
  da_preparare: number;
}

/** Riepilogo dei tavoli con un conto aperto. */
export function contiAperti(): ContoTavolo[] {
  return getDb()
    .prepare(
      `SELECT o.tavolo,
			        COALESCE(SUM(CASE WHEN r.stornata = 0 THEN r.prezzo * r.qta END), 0) AS totale,
			        COALESCE(SUM(CASE WHEN r.stornata = 0 THEN r.qta END), 0) AS pezzi,
			        MIN(o.creato_il) AS primo_ordine,
			        COALESCE(SUM(CASE WHEN r.stornata = 0 AND r.evasa_il IS NULL THEN r.qta END), 0) AS da_preparare
			 FROM ordini o JOIN righe r ON r.ordine_id = o.id
			 WHERE o.stato = 'aperto'
			 GROUP BY o.tavolo ORDER BY o.tavolo`
    )
    .all() as unknown as ContoTavolo[];
}

/** Chiude il conto: tutti gli ordini aperti del tavolo diventano pagati. */
export function chiudiConto(tavolo: number): number {
  const { changes } = getDb()
    .prepare(
      "UPDATE ordini SET stato = 'pagato', pagato_il = datetime('now') WHERE tavolo = ? AND stato = 'aperto'"
    )
    .run(tavolo);
  return Number(changes);
}

/** Storna (o ripristina) una riga di un conto ancora aperto. */
export function stornaRiga(rigaId: number, stornata: boolean): void {
  getDb()
    .prepare(
      `UPDATE righe SET stornata = ? WHERE id = ?
			 AND ordine_id IN (SELECT id FROM ordini WHERE stato = 'aperto')`
    )
    .run(stornata ? 1 : 0, rigaId);
}

export function totaleRighe(righe: Riga[]): number {
  return righe.filter((r) => !r.stornata).reduce((t, r) => t + r.prezzo * r.qta, 0);
}

// --- Clienti registrati ----------------------------------------------------

export interface Cliente {
  id: number;
  email: string;
  nome: string;
  telefono: string | null;
  password: string;
  marketing: number;
  versione: number;
  creato_il: string;
}

export function creaCliente(dati: {
  email: string;
  nome: string;
  telefono: string | null;
  password: string;
  marketing: boolean;
}): number | null {
  try {
    const { lastInsertRowid } = getDb()
      .prepare(
        'INSERT INTO clienti (email, nome, telefono, password, marketing) VALUES (?, ?, ?, ?, ?)'
      )
      .run(dati.email, dati.nome, dati.telefono, dati.password, dati.marketing ? 1 : 0);
    return Number(lastInsertRowid);
  } catch (e) {
    if (e instanceof Error && /UNIQUE/.test(e.message)) return null;
    throw e;
  }
}

export function clientePerEmail(email: string): Cliente | undefined {
  return getDb().prepare('SELECT * FROM clienti WHERE email = ?').get(email) as Cliente | undefined;
}

export function clientePerId(id: number): Cliente | undefined {
  return getDb().prepare('SELECT * FROM clienti WHERE id = ?').get(id) as Cliente | undefined;
}

export function aggiornaProfilo(
  id: number,
  dati: { nome: string; telefono: string | null; marketing: boolean }
): void {
  getDb()
    .prepare('UPDATE clienti SET nome = ?, telefono = ?, marketing = ? WHERE id = ?')
    .run(dati.nome, dati.telefono, dati.marketing ? 1 : 0, id);
}

/** Cambia la password e invalida tutte le sessioni aperte. Restituisce la nuova versione. */
export function impostaPassword(id: number, hash: string): number {
  getDb()
    .prepare('UPDATE clienti SET password = ?, versione = versione + 1 WHERE id = ?')
    .run(hash, id);
  return clientePerId(id)?.versione ?? 0;
}

/** Elimina l'account. Gli ordini restano (servono alla cassa) ma senza legame col cliente. */
export function eliminaCliente(id: number): void {
  const d = getDb();
  d.prepare('UPDATE ordini SET cliente_id = NULL WHERE cliente_id = ?').run(id);
  d.prepare('DELETE FROM clienti WHERE id = ?').run(id);
}

/** Ultimi ordini del cliente, righe stornate escluse. */
export function storicoCliente(clienteId: number, limite = 20): Ordine[] {
  const ordini = getDb()
    .prepare(`SELECT * FROM ordini WHERE cliente_id = ? ORDER BY id DESC LIMIT ${Number(limite)}`)
    .all(clienteId) as unknown as Omit<Ordine, 'righe'>[];
  return caricaRighe(ordini, 'AND stornata = 0').filter((o) => o.righe.length > 0);
}

export function ordineDelCliente(ordineId: number, clienteId: number): Ordine | undefined {
  const o = getDb()
    .prepare('SELECT * FROM ordini WHERE id = ? AND cliente_id = ?')
    .get(ordineId, clienteId) as Omit<Ordine, 'righe'> | undefined;
  return o ? caricaRighe([o], 'AND stornata = 0')[0] : undefined;
}
