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
	`);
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
export function creaOrdine(tavolo: number, richiesta: RichiestaRiga[], note?: string): number {
  const d = getDb();
  const righe = richiesta.map((r) => {
    const voce = CATALOGO.get(r.id);
    if (!voce) throw new Error(`Prodotto non valido: ${r.id}`);
    return { voce, qta: r.qta };
  });
  d.exec('BEGIN');
  try {
    const { lastInsertRowid } = d
      .prepare('INSERT INTO ordini (tavolo, note) VALUES (?, ?)')
      .run(tavolo, note?.trim() || null);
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
