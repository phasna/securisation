const express = require('express');
const router = express.Router();
const { authenticate, authorizeAdmin } = require('../middlewares/authMiddleware');

// Échappe les caractères spéciaux de LIKE (%, _, \) pour que la recherche soit littérale
const escapeLike = (value) => String(value).replace(/[\\%_]/g, (c) => `\\${c}`);

// Route pour récupérer tous les articles
router.get('/', async (req, res) => {
  try {
    const [results] = await req.db.execute('SELECT * FROM articles');
    res.json(results);
  } catch (err) {
    console.error('Erreur lors de la récupération des articles :', err.message);
    res.status(500).json({ error: 'Erreur lors de la récupération des articles' });
  }
});

// Recherche d'un article par titre (requête paramétrée, correction de l'injection SQL)
router.post('/search', async (req, res) => {
  const { title } = req.body;
  if (typeof title !== 'string' || title.length > 100) {
    return res.status(400).json({ error: 'Terme de recherche invalide' });
  }
  const sql = 'SELECT * FROM articles WHERE title LIKE ?';
  try {
    const [results] = await req.db.execute(sql, [`%${escapeLike(title)}%`]);
    res.json(results);
  } catch (err) {
    console.error('Erreur lors de la recherche des articles :', err.message);
    res.status(500).json({ error: 'Erreur lors de la recherche des articles' });
  }
});

// Route pour récupérer un article spécifique
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  try {
    const [results] = await req.db.execute('SELECT * FROM articles WHERE id = ?', [id]);
    // Correction du bug : un seul envoi de réponse (return évite le "headers already sent")
    if (results.length === 0) {
      return res.status(404).json({ error: 'Article introuvable' });
    }
    res.json(results[0]);
  } catch (err) {
    console.error('Erreur lors de la récupération de l\'article :', err.message);
    res.status(500).json({ error: 'Erreur lors de la récupération de l\'article' });
  }
});

// Création d'un article : authentification requise, l'auteur vient du token
router.post('/', authenticate, async (req, res) => {
  const { title, content } = req.body;
  if (typeof title !== 'string' || !title.trim() || title.length > 255) {
    return res.status(400).json({ error: 'Titre invalide' });
  }
  if (typeof content !== 'string' || !content.trim()) {
    return res.status(400).json({ error: 'Contenu invalide' });
  }
  const author_id = req.user.id;
  const sql = 'INSERT INTO articles (title, content, author_id) VALUES (?, ?, ?)';
  try {
    const [results] = await req.db.execute(sql, [title, content, author_id]);
    const newArticle = { id: results.insertId, title, content, author_id };
    res.status(201).json({ message: 'Article créé avec succès', article: newArticle });
  } catch (err) {
    console.error('Erreur lors de la création de l\'article :', err.message);
    res.status(500).json({ error: 'Erreur lors de la création de l\'article' });
  }
});

// Modification : auteur de l'article ou admin uniquement
router.put('/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const { title, content } = req.body;
  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  if (typeof title !== 'string' || !title.trim() || title.length > 255) {
    return res.status(400).json({ error: 'Titre invalide' });
  }
  if (typeof content !== 'string' || !content.trim()) {
    return res.status(400).json({ error: 'Contenu invalide' });
  }
  try {
    const [rows] = await req.db.execute('SELECT author_id FROM articles WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Article introuvable' });
    }
    const isOwner = Number(rows[0].author_id) === Number(req.user.id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Accès interdit : vous n\'êtes pas l\'auteur' });
    }
    // author_id n'est plus modifiable depuis le corps de la requête
    await req.db.execute('UPDATE articles SET title = ?, content = ? WHERE id = ?', [title, content, id]);
    res.json({ message: 'Article modifié avec succès', article: { id, title, content, author_id: rows[0].author_id } });
  } catch (err) {
    console.error('Erreur lors de la modification de l\'article :', err.message);
    res.status(500).json({ error: 'Erreur lors de la modification de l\'article' });
  }
});

// Suppression : admin uniquement (inchangé, déjà protégé)
router.delete('/:id', authenticate, authorizeAdmin, async (req, res) => {
  const { id } = req.params;
  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  try {
    const [results] = await req.db.execute('DELETE FROM articles WHERE id = ?', [id]);
    if (results.affectedRows === 0) {
      return res.status(404).json({ error: 'Article introuvable' });
    }
    res.json({ message: 'Article supprimé avec succès' });
  } catch (err) {
    console.error('Erreur lors de la suppression de l\'article :', err.message);
    res.status(500).json({ error: 'Erreur lors de la suppression de l\'article' });
  }
});

module.exports = router;
