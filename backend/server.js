const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
require('dotenv').config();

const initializeDbConnection = require('./db');

const app = express();

// En-têtes de sécurité (CSP, X-Frame-Options, nosniff, etc.)
app.use(helmet());
// CORS restreint à l'origine du frontend (au lieu de "*")
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:4000' }));
// Taille des requêtes limitée
app.use(express.json({ limit: '100kb' }));

const startServer = async () => {
  try {
    const db = await initializeDbConnection();
    console.log('Base de données initialisée avec succès.');

    app.use((req, res, next) => {
      req.db = db;
      next();
    });

    app.use('/api/auth', require('./routes/auth'));
    app.use('/api/users', require('./routes/users'));
    app.use('/api/articles', require('./routes/articles'));
    app.use('/api/', require('./routes/comments'));

    // Gestionnaire d'erreurs : ne renvoie jamais la stack trace au client
    app.use((err, req, res, next) => {
      console.error('Erreur serveur :', err.message);
      res.status(err.status || 500).json({ error: 'Requête invalide' });
    });

    const PORT = 5100;
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  } catch (error) {
    console.error('Erreur lors de l\'initialisation du serveur :', error.message);
    process.exit(1);
  }
};

startServer();
