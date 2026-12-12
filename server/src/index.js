import { createApp } from './app.js';
import { migrate } from './db.js';

// Zagon streznika: najprej ustvari tabele (ce se ne obstajajo), nato poslusa.
const port = Number(process.env.PORT ?? 3000);

await migrate();
createApp().listen(port, () => {
  console.log(`QRačun strežnik posluša na vratih ${port}`);
});
