import express from 'express';

import { authRouter } from './auth.js';
import { syncRouter } from './sync.js';

// Sestavi aplikacijo Express. Loceno od zagona, da jo lahko uporabijo testi.
export function createApp() {
  const app = express();

  // Render streznik stoji za posrednikom (proxy); brez tega omejitev poskusov ne vidi pravega IP.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Preverjanje, ali streznik dela (Render ga uporablja za health check).
  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRouter);
  app.use('/api/sync', syncRouter);

  app.use((req, res) => res.status(404).json({ error: 'Ta naslov ne obstaja.' }));

  // Napake, ki jih nihce ni ujel. Uporabnik ne vidi podrobnosti, v dnevniku pa so.
  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Telo zahteve ni veljaven JSON.' });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Zahteva je prevelika.' });
    }
    console.error(error);
    res.status(500).json({ error: 'Napaka na strežniku.' });
  });

  return app;
}
