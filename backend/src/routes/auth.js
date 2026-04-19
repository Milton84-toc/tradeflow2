const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const db      = require('../db/database');
const { SECRET, authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { name, email, password, company, ior_number, role } = req.body;

  if (!name || !email || !password || !company)
    return res.status(400).json({ ok: false, msg: 'Nombre, correo, contraseña y empresa son requeridos.' });

  if (password.length < 6)
    return res.status(400).json({ ok: false, msg: 'La contraseña debe tener al menos 6 caracteres.' });

  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email))
    return res.status(400).json({ ok: false, msg: 'Este correo ya está registrado.' });

  const hash     = bcrypt.hashSync(password, 10);
  const userRole = role === 'broker' ? 'broker' : 'importer';

  try {
    const result = db.prepare(
      'INSERT INTO users (name, email, password, company, ior_number, role) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(name, email, hash, company, ior_number || null, userRole);

    const token = jwt.sign(
      { id: result.lastInsertRowid, email, name, company, role: userRole },
      SECRET, { expiresIn: '7d' }
    );

    res.json({
      ok: true,
      msg: 'Cuenta creada exitosamente.',
      token,
      user: { id: result.lastInsertRowid, name, email, company, ior_number, role: userRole }
    });
  } catch (e) {
    res.status(500).json({ ok: false, msg: 'Error al crear la cuenta: ' + e.message });
  }
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ ok: false, msg: 'Correo y contraseña requeridos.' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ ok: false, msg: 'Correo o contraseña incorrectos.' });

  const token = jwt.sign(
    { id: user.id, email: user.email, name: user.name, company: user.company, role: user.role },
    SECRET, { expiresIn: '7d' }
  );

  res.json({
    ok: true,
    token,
    user: { id: user.id, name: user.name, email: user.email, company: user.company, ior_number: user.ior_number, role: user.role }
  });
});

router.get('/me', authMiddleware, (req, res) => {
  const user = db.prepare(
    'SELECT id, name, email, company, ior_number, role, created_at FROM users WHERE id = ?'
  ).get(req.user.id);
  if (!user) return res.status(404).json({ ok: false, msg: 'Usuario no encontrado.' });
  res.json({ ok: true, user });
});

router.put('/me', authMiddleware, (req, res) => {
  const { name, company, ior_number } = req.body;
  db.prepare('UPDATE users SET name = ?, company = ?, ior_number = ? WHERE id = ?')
    .run(name, company, ior_number, req.user.id);
  res.json({ ok: true, msg: 'Perfil actualizado.' });
});

router.put('/password', authMiddleware, (req, res) => {
  const { current, newpass } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

  if (!bcrypt.compareSync(current, user.password))
    return res.status(400).json({ ok: false, msg: 'Contraseña actual incorrecta.' });

  if (!newpass || newpass.length < 6)
    return res.status(400).json({ ok: false, msg: 'La nueva contraseña debe tener al menos 6 caracteres.' });

  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(bcrypt.hashSync(newpass, 10), req.user.id);
  res.json({ ok: true, msg: 'Contraseña actualizada.' });
});

module.exports = router;
