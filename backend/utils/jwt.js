const jwt = require('jsonwebtoken');

// Secret lu uniquement depuis l'environnement (jamais de valeur par défaut dans le code).
// Correctif : la clé "supersecretkey" était versionnée dans .env et facilement devinable.
const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET manquant ou trop court (32 caractères minimum)');
  }
  return secret;
};

// Génère un token JWT signé (HS256), valable 2 heures
const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, role: user.role },
    getSecret(),
    { expiresIn: '2h', algorithm: 'HS256' }
  );
};

// Vérifie le token en imposant l'algorithme (évite les attaques "alg: none")
const verifyToken = (token) => {
  return jwt.verify(token, getSecret(), { algorithms: ['HS256'] });
};

module.exports = {
  generateToken,
  verifyToken,
};
