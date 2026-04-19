const jwt = require('jsonwebtoken');
const SECRET = 'tradeflow_sv_secret_2025';

function authMiddleware(req, res, next) {
  const header = req.headers['authorization'];
  if (!header) return res.status(401).json({ ok: false, msg: 'Token requerido' });

  const token = header.replace('Bearer ', '');
  try {
    const decoded = jwt.verify(token, SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ ok: false, msg: 'Token inválido o expirado' });
  }
}

module.exports = { authMiddleware, SECRET };
