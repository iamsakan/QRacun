import express from 'express';

import { transaction } from './db.js';
import { requireAuth } from './auth.js';
import { checkCustomer, checkInvoice, checkProfile } from './validate.js';

// Sinhronizacija med aplikacijo in streznikom.
//
// Aplikacija poslje zapise, ki jih je spremenila od zadnje sinhronizacije.
// Streznik vsak zapis shrani, ce je novejsi od shranjenega (pravilo
// "zadnja sprememba zmaga", primerja se updatedAt). Vsak shranjen zapis
// dobi naslednjo stevilko spremembe (version).

export const syncRouter = express.Router();

syncRouter.post('/', requireAuth, async (req, res) => {
  const changes = req.body?.changes ?? {};
  const customers = changes.customers ?? [];
  const invoices = changes.invoices ?? [];
  const profile = changes.profile ?? null;

  // Preverjanje vhoda. Ce je karkoli narobe, ne shranimo nicesar.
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
  await transaction(async (db) => {
    // Zapisi iz aplikacije. "WHERE ... < EXCLUDED.updated_at" pomeni:
    // obstojeci zapis posodobimo samo, ce je poslani novejsi.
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
  });

  res.status(204).end();
});
