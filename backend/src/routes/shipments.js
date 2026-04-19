const express = require('express');
const db      = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/', (req, res) => {
  const rows = req.user.role === 'admin'
    ? db.prepare(`SELECT s.*, u.company, u.name as owner_name
                  FROM shipments s JOIN users u ON u.id = s.user_id
                  ORDER BY s.created_at DESC`).all()
    : db.prepare('SELECT * FROM shipments WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);

  res.json({ ok: true, data: rows });
});

router.get('/:id', (req, res) => {
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(req.params.id);
  if (!shipment) return res.status(404).json({ ok: false, msg: 'Envío no encontrado.' });

  if (shipment.user_id !== req.user.id && req.user.role !== 'admin')
    return res.status(403).json({ ok: false, msg: 'Sin acceso.' });

  res.json({
    ok: true,
    data: {
      ...shipment,
      fda_holds: db.prepare('SELECT * FROM fda_holds WHERE shipment_id = ?').all(shipment.id),
      costs:     db.prepare('SELECT * FROM costs WHERE shipment_id = ?').all(shipment.id)
    }
  });
});

router.post('/', (req, res) => {
  const { entry_number, bl_number, vessel, container, product, origin_port, dest_port, etd, eta, broker } = req.body;

  if (!entry_number || !product)
    return res.status(400).json({ ok: false, msg: 'Entry number y producto son requeridos.' });

  const result = db.prepare(`
    INSERT INTO shipments (user_id, entry_number, bl_number, vessel, container, product, origin_port, dest_port, etd, eta, broker, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'transit')
  `).run(req.user.id, entry_number, bl_number, vessel, container, product, origin_port, dest_port, etd, eta, broker);

  res.json({ ok: true, msg: 'Envío registrado.', id: result.lastInsertRowid });
});

router.put('/:id', (req, res) => {
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(req.params.id);
  if (!shipment) return res.status(404).json({ ok: false, msg: 'No encontrado.' });
  if (shipment.user_id !== req.user.id && req.user.role !== 'admin')
    return res.status(403).json({ ok: false, msg: 'Sin acceso.' });

  const { status, arrived_at, vessel, eta } = req.body;
  db.prepare('UPDATE shipments SET status = ?, arrived_at = ?, vessel = ?, eta = ? WHERE id = ?')
    .run(status || shipment.status, arrived_at || shipment.arrived_at, vessel || shipment.vessel, eta || shipment.eta, shipment.id);

  res.json({ ok: true, msg: 'Envío actualizado.' });
});

router.delete('/:id', (req, res) => {
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(req.params.id);
  if (!shipment) return res.status(404).json({ ok: false, msg: 'No encontrado.' });
  if (shipment.user_id !== req.user.id && req.user.role !== 'admin')
    return res.status(403).json({ ok: false, msg: 'Sin acceso.' });

  db.prepare('DELETE FROM fda_holds WHERE shipment_id = ?').run(shipment.id);
  db.prepare('DELETE FROM costs WHERE shipment_id = ?').run(shipment.id);
  db.prepare('DELETE FROM shipments WHERE id = ?').run(shipment.id);
  res.json({ ok: true, msg: 'Envío eliminado.' });
});

router.post('/:id/costs', (req, res) => {
  const { item, amount, type } = req.body;
  db.prepare('INSERT INTO costs (shipment_id, item, amount, type) VALUES (?, ?, ?, ?)')
    .run(req.params.id, item, amount, type || 'normal');
  res.json({ ok: true, msg: 'Costo agregado.' });
});

router.post('/:id/holds', (req, res) => {
  const { charge_code, section, description } = req.body;
  db.prepare('INSERT INTO fda_holds (shipment_id, charge_code, section, description) VALUES (?, ?, ?, ?)')
    .run(req.params.id, charge_code, section, description);
  res.json({ ok: true, msg: 'Hold registrado.' });
});

module.exports = router;
