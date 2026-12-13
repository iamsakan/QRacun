import express from 'express';

import { transaction } from './db.js';
import { requireAuth } from './auth.js';
import { checkCustomer, checkInvoice, checkProfile } from './validate.js';

// Sinhronizacija med aplikacijo in streznikom.
//
// Aplikacija poslje:
//   since   - najvecja stevilka spremembe (version), ki jo ze ima
//   changes - zapise, ki jih je spremenila od zadnje sinhronizacije
// Streznik vsak zapis shrani, ce je novejsi od shranjenega (pravilo
// "zadnja sprememba zmaga", primerja se updatedAt), in vrne vse zapise,
// ki so se na strezniku spremenili po "since", ter nov cursor.

export const syncRouter = express.Router();

// Vrstica iz baze -> oblika, ki jo uporablja aplikacija.
function customerOut(row) {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    city: row.city,
    taxNumber: row.tax_number,
    email: row.email,
    deleted: row.deleted,
    updatedAt: row.updated_at.toISOString(),
  };
}

function invoiceOut(row) {
  return {
    id: row.id,
    number: row.number,
    customerId: row.customer_id,
    issueDate: row.issue_date,
    serviceDate: row.service_date,
    dueDate: row.due_date,
    paidDate: row.paid_date,
    vatRate: row.vat_rate,
    note: row.note,
    items: row.items,
    deleted: row.deleted,
    updatedAt: row.updated_at.toISOString(),
  };
}

syncRouter.post('/', requireAuth, async (req, res) => {
  const since = req.body?.since ?? 0;
  const changes = req.body?.changes ?? {};
  const customers = changes.customers ?? [];
  const invoices = changes.invoices ?? [];
  const profile = changes.profile ?? null;

  // Preverjanje vhoda. Ce je karkoli narobe, ne shranimo nicesar.
  if (!Number.isInteger(since) || since < 0) {
    return res.status(400).json({ error: 'Neveljaven since.' });
  }
  if (!Array.isArray(customers) || !Array.isArray(invoices) || customers.length + invoices.length > 2000) {
    return res.status(400).json({ error: 'Neveljaven seznam sprememb.' });
  }
  const error =
    customers.map(checkCustomer).find(Boolean) ||
    invoices.map(checkInvoice).find(Boolean) ||
    (profile ? checkProfile(profile) : null);
  if (error) {
    return res.status(400).json({ error });
  }

  const userId = req.userId;
  const result = await transaction(async (db) => {
    // 1. Zapisi iz aplikacije. "WHERE ... < EXCLUDED.updated_at" pomeni:
    //    obstojeci zapis posodobimo samo, ce je poslani novejsi.
    for (const c of customers) {
      await db.query(
        `INSERT INTO customers (user_id, id, name, address, city, tax_number, email, deleted, updated_at, version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, nextval('change_seq'))
         ON CONFLICT (user_id, id) DO UPDATE SET
           name = EXCLUDED.name, address = EXCLUDED.address, city = EXCLUDED.city,
           tax_number = EXCLUDED.tax_number, email = EXCLUDED.email, deleted = EXCLUDED.deleted,
           updated_at = EXCLUDED.updated_at, version = nextval('change_seq')
         WHERE customers.updated_at < EXCLUDED.updated_at`,
        [userId, c.id, c.name, c.address, c.city, c.taxNumber, c.email, c.deleted, c.updatedAt]
      );
    }
    for (const inv of invoices) {
      await db.query(
        `INSERT INTO invoices (user_id, id, number, customer_id, issue_date, service_date, due_date,
           paid_date, vat_rate, note, items, deleted, updated_at, version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, nextval('change_seq'))
         ON CONFLICT (user_id, id) DO UPDATE SET
           number = EXCLUDED.number, customer_id = EXCLUDED.customer_id, issue_date = EXCLUDED.issue_date,
           service_date = EXCLUDED.service_date, due_date = EXCLUDED.due_date, paid_date = EXCLUDED.paid_date,
           vat_rate = EXCLUDED.vat_rate, note = EXCLUDED.note, items = EXCLUDED.items, deleted = EXCLUDED.deleted,
           updated_at = EXCLUDED.updated_at, version = nextval('change_seq')
         WHERE invoices.updated_at < EXCLUDED.updated_at`,
        [
          userId, inv.id, inv.number, inv.customerId, inv.issueDate, inv.serviceDate, inv.dueDate,
          inv.paidDate, inv.vatRate, inv.note, JSON.stringify(inv.items), inv.deleted, inv.updatedAt,
        ]
      );
    }
    if (profile) {
      await db.query(
        `INSERT INTO profiles (user_id, data, updated_at, version)
         VALUES ($1, $2, $3, nextval('change_seq'))
         ON CONFLICT (user_id) DO UPDATE SET
           data = EXCLUDED.data, updated_at = EXCLUDED.updated_at, version = nextval('change_seq')
         WHERE profiles.updated_at < EXCLUDED.updated_at`,
        [userId, JSON.stringify(profile.data), profile.updatedAt]
      );
    }

    // 2. Spremembe za aplikacijo: vse, kar je novejse od "since", in vsi poslani
    //    zapisi (ce jih streznik ni sprejel, ker je imel novejse, aplikacija dobi te).
    const customerIds = customers.map((c) => c.id);
    const invoiceIds = invoices.map((i) => i.id);
    const customerRows = await db.query(
      'SELECT * FROM customers WHERE user_id = $1 AND (version > $2 OR id = ANY($3)) ORDER BY version',
      [userId, since, customerIds]
    );
    const invoiceRows = await db.query(
      'SELECT * FROM invoices WHERE user_id = $1 AND (version > $2 OR id = ANY($3)) ORDER BY version',
      [userId, since, invoiceIds]
    );
    const profileRow = await db.query(
      'SELECT * FROM profiles WHERE user_id = $1 AND (version > $2 OR $3::boolean)',
      [userId, since, Boolean(profile)]
    );

    // 3. Nov cursor: najvecja stevilka spremembe med vsemi zapisi uporabnika.
    const max = await db.query(
      `SELECT GREATEST(
         (SELECT COALESCE(MAX(version), 0) FROM customers WHERE user_id = $1),
         (SELECT COALESCE(MAX(version), 0) FROM invoices WHERE user_id = $1),
         (SELECT COALESCE(MAX(version), 0) FROM profiles WHERE user_id = $1)
       ) AS cursor`,
      [userId]
    );

    const p = profileRow.rows[0];
    return {
      cursor: max.rows[0].cursor,
      changes: {
        profile: p ? { data: p.data, updatedAt: p.updated_at.toISOString() } : null,
        customers: customerRows.rows.map(customerOut),
        invoices: invoiceRows.rows.map(invoiceOut),
      },
    };
  });

  res.json(result);
});
