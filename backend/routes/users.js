const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { authenticate, authorizeAdmin } = require('../middlewares/authMiddleware');

const isId = (value) => /^\d+$/.test(String(value));
const PUBLIC_FIELDS = 'id, username, email, role, created_at';

// Liste publique réduite : seulement id et nom, pour afficher les auteurs (aucun email, aucun mot de passe)
router.get('/public', async (req, res) => {
  try {
    const [results] = await req.db.execute('SELECT id, username FROM users');
    res.json(results);
  } catch (err) {
    console.error('Erreur lors de la récupération des utilisateurs :', err.message);
    res.status(500).json({ error: 'Erreur lors de la récupération des utilisateurs' });
  }
});

// Liste complète : admin uniquement, sans mots de passe
router.get('/', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const [results] = await req.db.execute(`SELECT ${PUBLIC_FIELDS} FROM users`);
    res.json(results);
  } catch (err) {
    console.error('Erreur lors de la récupération des utilisateurs :', err.message);
    res.status(500).json({ error: 'Erreur lors de la récupération des utilisateurs' });
  }
});

// Un utilisateur : soi-même ou admin
router.get('/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  if (Number(req.user.id) !== Number(id) && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Accès interdit' });
  }
  try {
    const [results] = await req.db.execute(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = ?`, [id]);
    if (results.length === 0) {
      return res.status(404).json({ error: 'Utilisateur introuvable' });
    }
    res.json(results[0]);
  } catch (err) {
    console.error('Erreur lors de la récupération de l\'utilisateur :', err.message);
    res.status(500).json({ error: 'Erreur lors de la récupération de l\'utilisateur' });
  }
});

// Suppression : admin uniquement
router.delete('/:id', authenticate, authorizeAdmin, async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  try {
    const [result] = await req.db.execute('DELETE FROM users WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Utilisateur introuvable' });
    }
    res.json({ message: 'Utilisateur supprimé avec succès' });
  } catch (err) {
    console.error('Erreur lors de la suppression de l\'utilisateur :', err.message);
    res.status(500).json({ error: 'Erreur lors de la suppression de l\'utilisateur' });
  }
});

// Modification : soi-même pour les champs de profil, admin pour tout, rôle réservé à l'admin
router.put('/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const { username, email, password, role } = req.body;
  const isAdmin = req.user.role === 'admin';
  if (!isId(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  if (Number(req.user.id) !== Number(id) && !isAdmin) {
    return res.status(403).json({ error: 'Accès interdit' });
  }
  // Correction de l'élévation de privilège : seul un admin peut changer un rôle
  if (role !== undefined && !isAdmin) {
    return res.status(403).json({ error: 'Seul un admin peut modifier le rôle' });
  }
  if (role !== undefined && !['user', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Rôle invalide' });
  }
  if (username !== undefined && !/^[A-Za-z0-9_.-]{3,50}$/.test(String(username))) {
    return res.status(400).json({ error: 'Nom d\'utilisateur invalide' });
  }
  if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    return res.status(400).json({ error: 'Email invalide' });
  }
  try {
    const [current] = await req.db.execute(
      `SELECT ${PUBLIC_FIELDS} FROM users WHERE id = ?`, [id]
    );
    if (current.length === 0) {
      return res.status(404).json({ error: 'Utilisateur introuvable' });
    }
    const merged = { ...current[0], ...(username !== undefined && { username }),
      ...(email !== undefined && { email }), ...(role !== undefined && { role }) };
    let hash = null;
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir entre 8 et 128 caractères' });
      }
      hash = await bcrypt.hash(password, 10);
    }
    if (hash) {
      await req.db.execute(
        'UPDATE users SET username = ?, email = ?, role = ?, password = ? WHERE id = ?',
        [merged.username, merged.email, merged.role, hash, id]
      );
    } else {
      await req.db.execute(
        'UPDATE users SET username = ?, email = ?, role = ? WHERE id = ?',
        [merged.username, merged.email, merged.role, id]
      );
    }
    res.json({ message: 'Utilisateur modifié avec succès', user: merged });
  } catch (err) {
    console.error('Erreur lors de la modification de l\'utilisateur :', err.message);
    res.status(500).json({ error: 'Erreur lors de la modification de l\'utilisateur' });
  }
});

module.exports = router;
