const express = require('express');
const router = express.Router();
const { authenticate } = require('../middlewares/authMiddleware');

const isId = (value) => /^\d+$/.test(String(value));

// Lister les commentaires d'un article (public)
router.get('/articles/:id/comments', async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  try {
    const [results] = await req.db.execute('SELECT * FROM comments WHERE article_id = ?', [id]);
    res.json(results);
  } catch (err) {
    console.error('Erreur lors de la récupération des commentaires :', err.message);
    res.status(500).json({ error: 'Erreur lors de la récupération des commentaires' });
  }
});

// Récupérer un commentaire (public)
router.get('/comments/:id', async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  try {
    const [results] = await req.db.execute('SELECT * FROM comments WHERE id = ?', [id]);
    if (results.length === 0) {
      return res.status(404).json({ error: 'Commentaire introuvable' });
    }
    res.json(results[0]);
  } catch (err) {
    console.error('Erreur lors de la récupération du commentaire :', err.message);
    res.status(500).json({ error: 'Erreur lors de la récupération du commentaire' });
  }
});

// Ajouter un commentaire : authentification requise, l'auteur vient du token
// (corrige l'injection SQL et l'usurpation via user_id)
router.post('/articles/:id/comments', authenticate, async (req, res) => {
  const { id } = req.params;
  const { content } = req.body;
  if (!isId(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  if (typeof content !== 'string' || !content.trim() || content.length > 2000) {
    return res.status(400).json({ error: 'Commentaire invalide (1 à 2000 caractères)' });
  }
  const user_id = req.user.id;
  try {
    const [article] = await req.db.execute('SELECT id FROM articles WHERE id = ?', [id]);
    if (article.length === 0) {
      return res.status(404).json({ error: 'Article introuvable' });
    }
    const [results] = await req.db.execute(
      'INSERT INTO comments (user_id, article_id, content) VALUES (?, ?, ?)',
      [user_id, id, content]
    );
    const newComment = { id: results.insertId, content, user_id, article_id: id };
    res.status(201).json({ message: "Commentaire ajouté à l'article", comment: newComment });
  } catch (err) {
    console.error('Erreur lors de la création du commentaire :', err.message);
    res.status(500).json({ error: 'Erreur lors de la création du commentaire' });
  }
});

// Supprimer un commentaire : auteur du commentaire ou admin (corrige le contrôle d'accès absent)
router.delete('/comments/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) {
    return res.status(400).json({ error: 'Identifiant invalide' });
  }
  try {
    const [rows] = await req.db.execute('SELECT user_id FROM comments WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Commentaire introuvable' });
    }
    const isOwner = Number(rows[0].user_id) === Number(req.user.id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Accès interdit' });
    }
    await req.db.execute('DELETE FROM comments WHERE id = ?', [id]);
    res.json({ message: 'Commentaire supprimé avec succès' });
  } catch (err) {
    console.error('Erreur lors de la suppression du commentaire :', err.message);
    res.status(500).json({ error: 'Erreur lors de la suppression du commentaire' });
  }
});

module.exports = router;
