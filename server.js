// server.js
// Serveur principal Express - Billetterie locale

require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const QRCode = require('qrcode');
const cookieSession = require('cookie-session');

const db = require('./db/database');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin1234';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev_secret';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(cookieSession({
  name: 'session',
  secret: SESSION_SECRET,
  maxAge: 24 * 60 * 60 * 1000 // 24h
}));

// ---------- Utilitaires ----------

// Génère un token signé (HMAC) pour un ticket donné, afin de détecter toute falsification du QR code
function signTicket(ticketId) {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(ticketId)
    .digest('hex');
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.redirect('/admin/login');
}

// ---------- Routes publiques ----------

// Accueil : liste des événements
app.get('/', (req, res) => {
  const events = db.prepare('SELECT * FROM events ORDER BY event_date ASC').all();
  res.render('index', { events });
});

// Page de sélection du nombre de billets pour un événement
app.get('/event/:id', (req, res) => {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!event) return res.status(404).send('Événement introuvable');
  res.render('event', { event });
});

// Page de paiement (formulaire fictif)
app.get('/checkout/:id', (req, res) => {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!event) return res.status(404).send('Événement introuvable');
  const qty = Math.max(1, Math.min(10, parseInt(req.query.qty) || 1));
  res.render('checkout', { event, qty });
});

// Traitement du "paiement" fictif -> génère les billets
app.post('/checkout/:id', (req, res) => {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!event) return res.status(404).send('Événement introuvable');

  const { buyer_name, buyer_email, quantity } = req.body;
  const qty = Math.max(1, Math.min(10, parseInt(quantity) || 1));

  if (!buyer_name || !buyer_email) {
    return res.status(400).send('Nom et email requis');
  }

  const insertTicket = db.prepare(`
    INSERT INTO tickets (id, event_id, buyer_name, buyer_email, token, status, purchase_date)
    VALUES (?, ?, ?, ?, ?, 'valide', datetime('now'))
  `);

  const ticketIds = [];
  const createTickets = db.transaction(() => {
    for (let i = 0; i < qty; i++) {
      const id = uuidv4();
      const token = signTicket(id);
      insertTicket.run(id, event.id, buyer_name, buyer_email, token);
      ticketIds.push(id);
    }
  });
  createTickets();

  // Redirige vers la page de confirmation avec les IDs des billets créés
  const idsParam = encodeURIComponent(ticketIds.join(','));
  res.redirect(`/confirmation?ids=${idsParam}&email=${encodeURIComponent(buyer_email)}`);
});

// Page de confirmation : affiche les billets avec QR codes
app.get('/confirmation', async (req, res) => {
  const ids = (req.query.ids || '').split(',').filter(Boolean);
  if (ids.length === 0) return res.redirect('/');

  const placeholders = ids.map(() => '?').join(',');
  const tickets = db.prepare(`
    SELECT t.*, e.name AS event_name, e.event_date, e.location
    FROM tickets t JOIN events e ON t.event_id = e.id
    WHERE t.id IN (${placeholders})
  `).all(...ids);

  // Génère un QR code (data URL) par billet, encodant id + token
  const ticketsWithQr = await Promise.all(tickets.map(async (t) => {
    const payload = JSON.stringify({ id: t.id, token: t.token });
    const qrDataUrl = await QRCode.toDataURL(payload, { margin: 1, width: 260 });
    return { ...t, qrDataUrl };
  }));

  res.render('confirmation', {
    tickets: ticketsWithQr,
    email: req.query.email || ''
  });
});

// Affichage/impression d'un billet unique (utile pour "télécharger")
app.get('/ticket/:id', async (req, res) => {
  const t = db.prepare(`
    SELECT t.*, e.name AS event_name, e.event_date, e.location
    FROM tickets t JOIN events e ON t.event_id = e.id
    WHERE t.id = ?
  `).get(req.params.id);
  if (!t) return res.status(404).send('Billet introuvable');

  const payload = JSON.stringify({ id: t.id, token: t.token });
  const qrDataUrl = await QRCode.toDataURL(payload, { margin: 1, width: 300 });

  res.render('ticket-single', { ticket: { ...t, qrDataUrl } });
});

// ---------- Authentification admin ----------

app.get('/admin/login', (req, res) => {
  res.render('admin-login', { error: null });
});

app.post('/admin/login', (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    return res.redirect('/admin');
  }
  res.render('admin-login', { error: 'Mot de passe incorrect.' });
});

app.get('/admin/logout', (req, res) => {
  req.session = null;
  res.redirect('/admin/login');
});

// ---------- Interface admin ----------

app.get('/admin', requireAdmin, (req, res) => {
  const tickets = db.prepare(`
    SELECT t.*, e.name AS event_name
    FROM tickets t JOIN events e ON t.event_id = e.id
    ORDER BY t.purchase_date DESC
  `).all();

  const validatedCount = db.prepare(`
    SELECT COUNT(*) AS c FROM tickets WHERE status = 'déjà_entré'
  `).get().c;

  res.render('admin', { tickets, validatedCount });
});

// API de scan : vérifie un ticket (par payload QR ou saisie manuelle de l'id)
app.post('/admin/scan', requireAdmin, (req, res) => {
  let { payload, manualId } = req.body;

  let ticketId, token;

  if (manualId) {
    ticketId = manualId.trim();
  } else if (payload) {
    try {
      const parsed = JSON.parse(payload);
      ticketId = parsed.id;
      token = parsed.token;
    } catch (e) {
      return res.json({ result: 'invalide', message: 'QR code illisible ou corrompu.' });
    }
  } else {
    return res.json({ result: 'invalide', message: 'Aucune donnée reçue.' });
  }

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId);

  if (!ticket) {
    return res.json({ result: 'invalide', message: 'Billet inconnu dans la base de données.' });
  }

  // Vérifie l'authenticité du token si fourni (protection anti-falsification)
  if (token) {
    const expectedToken = signTicket(ticketId);
    if (token !== expectedToken) {
      return res.json({ result: 'invalide', message: 'Signature du billet invalide (falsification détectée).' });
    }
  }

  if (ticket.status === 'déjà_entré') {
    return res.json({
      result: 'déjà_utilisé',
      message: `Billet déjà utilisé le ${ticket.entry_date}`,
      buyer_name: ticket.buyer_name,
      event_name: db.prepare('SELECT name FROM events WHERE id = ?').get(ticket.event_id).name
    });
  }

  if (ticket.status === 'refusé') {
    return res.json({ result: 'invalide', message: 'Ce billet a été marqué comme refusé.' });
  }

  // Billet valide -> on le marque comme "déjà_entré"
  db.prepare(`
    UPDATE tickets SET status = 'déjà_entré', entry_date = datetime('now') WHERE id = ?
  `).run(ticketId);

  const event = db.prepare('SELECT name FROM events WHERE id = ?').get(ticket.event_id);

  res.json({
    result: 'valide',
    message: 'Entrée autorisée',
    buyer_name: ticket.buyer_name,
    event_name: event.name
  });
});

// Compteur d'entrées en temps réel (poll simple)
app.get('/admin/count', requireAdmin, (req, res) => {
  const validatedCount = db.prepare(`
    SELECT COUNT(*) AS c FROM tickets WHERE status = 'déjà_entré'
  `).get().c;
  const total = db.prepare('SELECT COUNT(*) AS c FROM tickets').get().c;
  res.json({ validatedCount, total });
});

app.listen(PORT, () => {
  console.log(`\n✔ Billetterie lancée : http://localhost:${PORT}`);
  console.log(`✔ Interface admin   : http://localhost:${PORT}/admin (mot de passe: ${ADMIN_PASSWORD})\n`);
});
