// db/database.js
// Base de données SQLite (fichier unique, aucune installation externe requise)

const path = require('path');
const Database = require('better-sqlite3');

const dbPath = path.join(__dirname, 'tickets.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');

// --- Création des tables si elles n'existent pas ---
db.exec(`
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  event_date TEXT NOT NULL,
  location TEXT NOT NULL,
  price REAL NOT NULL,
  image TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,          -- UUID
  event_id INTEGER NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  token TEXT NOT NULL,          -- token signé pour vérifier l'authenticité du QR
  status TEXT NOT NULL DEFAULT 'valide', -- valide | déjà_entré | refusé
  purchase_date TEXT NOT NULL,
  entry_date TEXT,
  FOREIGN KEY (event_id) REFERENCES events(id)
);
`);

// --- Peuplement initial avec des événements fictifs (une seule fois) ---
const eventCount = db.prepare('SELECT COUNT(*) AS c FROM events').get().c;

if (eventCount === 0) {
  const insertEvent = db.prepare(`
    INSERT INTO events (name, event_date, location, price, image)
    VALUES (@name, @event_date, @location, @price, @image)
  `);

  const seedEvents = [
    {
      name: 'Festival Lumières d\'Été',
      event_date: '2026-08-15 20:00',
      location: 'Parc des Expositions, Lyon',
      price: 39.9,
      image: '/images/event1.svg'
    },
    {
      name: 'Nuit Électro Underground',
      event_date: '2026-09-05 22:00',
      location: 'Le Hangar, Marseille',
      price: 24.5,
      image: '/images/event2.svg'
    },
    {
      name: 'Salon des Arts Numériques',
      event_date: '2026-10-12 10:00',
      location: 'Centre des Congrès, Bordeaux',
      price: 15.0,
      image: '/images/event3.svg'
    }
  ];

  const insertMany = db.transaction((events) => {
    for (const ev of events) insertEvent.run(ev);
  });

  insertMany(seedEvents);
  console.log('✔ Événements fictifs insérés dans la base de données.');
}

module.exports = db;
