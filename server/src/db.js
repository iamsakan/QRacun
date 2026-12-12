import fs from 'node:fs';
import pg from 'pg';

// Povezava z bazo PostgreSQL. Naslov baze je v spremenljivki DATABASE_URL.

// Stolpce tipa date vracamo kot besedilo "2026-11-20", ne kot Date,
// da se datum ne premakne zaradi casovnega pasu.
pg.types.setTypeParser(1082, (value) => value);
// Stevilke tipa bigint (version) so v nasem primeru dovolj majhne za Number.
pg.types.setTypeParser(20, (value) => Number(value));

let pool = null;

export function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error('Manjka spremenljivka DATABASE_URL.');
    }
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  }
  return pool;
}

export function query(text, params) {
  return getPool().query(text, params);
}

// Izvede funkcijo v eni transakciji. Ce funkcija vrze napako, se vse razveljavi.
export async function transaction(work) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Ustvari tabele, ce se ne obstajajo.
export async function migrate() {
  const sql = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await query(sql);
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
