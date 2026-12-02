const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { generateToken } = require('../utils/jwt');

// Limite les tentatives de connexion : 5 essais par 15 minutes et par IP (anti brute-force)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de tentatives de connexion, réessayez plus tard' },
});

// Hash factice utilisé quand l'email est inconnu, pour un temps de réponse identique
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

const isValidEmail = (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 255;
const isValidUsername = (v) => typeof v === 'string' && /^[A-Za-z0-9_.-]{3,50}$/.test(v);

// Inscription : mot de passe haché, rôle toujours 'user' (le rôle n'est pas accepté du client)
router.post('/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!isValidUsername(username)) {
    return res.status(400).json({ error: 'Nom d\'utilisateur invalide (3 à 50 caractères alphanumériques)' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Email invalide' });
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Le mot de passe doit contenir entre 8 et 128 caractères' });
  }
  try {
    const [existing] = await req.db.execute(
      'SELECT id FROM users WHERE email = ? OR username = ?',
      [email, username]
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Inscription impossible avec ces informations' });
    }
    const hash = await bcrypt.hash(password, 10);
    const [results] = await req.db.execute(
      'INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)',
      [username, email, hash, 'user']
    );
    res.status(201).json({ message: 'Utilisateur créé avec succès', id: results.insertId });
  } catch (err) {
    console.error('Erreur lors de l\'inscription :', err.message);
    res.status(500).json({ error: 'Erreur lors de l\'inscription' });
  }
});

// Connexion : mot de passe vérifié par hash, message d'erreur unique (pas d'énumération de comptes)
router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!isValidEmail(email) || typeof password !== 'string') {
    return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
  }
  try {
    const [results] = await req.db.execute(
      'SELECT id, username, email, role, password FROM users WHERE email = ?',
      [email]
    );
    const user = results[0];
    const valid = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
    if (!user || !valid) {
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    }
    const token = generateToken(user);
    // Le hash du mot de passe n'est jamais renvoyé au client
    const { password: _omit, ...safeUser } = user;
    res.json({ message: 'Connexion réussie', token, user: safeUser });
  } catch (err) {
    console.error('Erreur lors de la connexion :', err.message);
    res.status(500).json({ error: 'Erreur lors de la connexion' });
  }
});

module.exports = router;
