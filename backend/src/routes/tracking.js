const express = require('express');
const fetch   = require('node-fetch');
const db      = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

// Detecta la naviera por el prefijo del contenedor
function detectCarrier(containerNum) {
  if (!containerNum) return null;
  const n = containerNum.toUpperCase().trim();
  if (n.startsWith('MSCU') || n.startsWith('MEDU') || n.startsWith('MSDU')) return 'MSC';
  if (n.startsWith('HLCU') || n.startsWith('HLXU'))                          return 'Hapag-Lloyd';
  if (n.startsWith('CSNU') || n.startsWith('CBHU') || n.startsWith('CCLU')) return 'COSCO';
  if (n.startsWith('MAEU') || n.startsWith('MSKU') || n.startsWith('MRKU')) return 'Maersk';
  if (n.startsWith('CMAU') || n.startsWith('CGMU'))                          return 'CMA CGM';
  if (n.startsWith('EISU') || n.startsWith('EGHU') || n.startsWith('EGSU')) return 'Evergreen';
  if (n.startsWith('ZIMU') || n.startsWith('ZCSU'))                          return 'ZIM';
  if (n.startsWith('YMLU') || n.startsWith('YMJU'))                          return 'Yang Ming';
  if (n.startsWith('OOLU') || n.startsWith('OOCU'))                          return 'OOCL';
  if (n.startsWith('APZU') || n.startsWith('APMU'))                          return 'APL';
  return null;
}

// URL de tracking directo en la naviera (fallback visual)
function carrierTrackingUrl(carrier, container, bl) {
  const ref = container || bl || '';
  switch (carrier) {
    case 'MSC':         return `https://www.msc.com/en/track-a-shipment?agencyPath=mwi&trackingNumber=${ref}`;
    case 'Hapag-Lloyd': return `https://www.hapag-lloyd.com/en/online-business/track/track-by-container-solution.html?container=${ref}`;
    case 'COSCO':       return `https://elines.coscoshipping.com/ebtracking/public?containerNo=${ref}`;
    case 'Maersk':      return `https://www.maersk.com/tracking/${ref}`;
    case 'CMA CGM':     return `https://www.cma-cgm.com/ebusiness/tracking/search?SearchBy=Container&Reference=${ref}`;
    case 'Evergreen':   return `https://www.evergreen-line.com/eservice/public/tare.do?containerNo=${ref}`;
    case 'ZIM':         return `https://www.zim.com/tools/track-a-shipment?consnumber=${ref}`;
    case 'Yang Ming':   return `https://www.yangming.com/e-service/Track_Trace/track_trace_cargo_tracking.aspx`;
    case 'OOCL':        return `https://www.oocl.com/eng/ourservices/eservices/cargotracking/Pages/cargotracking.aspx`;
    default:            return `https://www.searates.com/container/tracking/?container=${ref}`;
  }
}

async function fetchTracking(container, bl, carrier, apiKey) {
  // Sin API key: devolver estructura útil con link directo
  if (!apiKey) {
    return buildFallbackResult(container, bl, carrier);
  }

  try {
    // Con API key de trackcargo.co
    const trackingRef = container || bl;
    const type = container ? 'container' : 'mbl';

    const createRes = await fetch('https://trackcargo.co/api/v1/client-orders/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({ reference: trackingRef, type })
    });

    if (!createRes.ok) throw new Error('TrackCargo create failed: ' + createRes.status);
    const order = await createRes.json();
    const orderId = order.id || order.orderId;

    // Esperar y consultar el resultado
    await new Promise(r => setTimeout(r, 2000));

    const trackRes = await fetch(`https://trackcargo.co/api/v1/client-orders/${orderId}/tracking`, {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });

    if (!trackRes.ok) throw new Error('TrackCargo track failed: ' + trackRes.status);
    const trackData = await trackRes.json();

    return parseTrackCargoResult(trackData, container, bl, carrier);
  } catch (err) {
    console.error('TrackCargo error:', err.message);
    return buildFallbackResult(container, bl, carrier);
  }
}

function parseTrackCargoResult(data, container, bl, carrier) {
  const events = data.events || data.trackingEvents || [];
  const last = events[0] || {};
  const origin = events[events.length - 1] || {};

  return {
    source:      'TrackCargo API',
    carrier:     carrier || data.carrier || 'Desconocida',
    container:   container || data.containerNumber || '',
    bl:          bl || data.blNumber || '',
    vessel:      data.vessel || data.vesselName || '',
    voyage:      data.voyage || '',
    status:      data.status || (events.length ? last.status : 'En tránsito'),
    origin_port: data.pol || origin.location || '',
    dest_port:   data.pod || data.destination || '',
    eta:         data.eta || data.estimatedArrival || '',
    atd:         data.atd || data.actualDeparture || '',
    last_event:  last.description || last.status || '',
    last_location: last.location || '',
    last_date:   last.date || last.timestamp || '',
    events:      events.slice(0, 8).map(e => ({
      date:     e.date || e.timestamp || '',
      location: e.location || '',
      status:   e.description || e.status || ''
    })),
    tracking_url: carrierTrackingUrl(carrier, container, bl),
    live: true
  };
}

function buildFallbackResult(container, bl, carrier) {
  const det = carrier || 'la naviera';
  return {
    source:       'Fallback — sin API key',
    carrier:      carrier || 'Desconocida',
    container:    container || '',
    bl:           bl || '',
    vessel:       '',
    status:       'Consultar en naviera',
    origin_port:  '',
    dest_port:    '',
    eta:          '',
    last_event:   `Para ver el estado en tiempo real, consulte directamente en ${det}.`,
    events:       [],
    tracking_url: carrierTrackingUrl(carrier, container, bl),
    live:         false
  };
}

// GET /api/tracking/:id — obtener tracking de un envío
router.get('/:id', async (req, res) => {
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(req.params.id);
  if (!shipment) return res.status(404).json({ ok: false, msg: 'Envío no encontrado.' });
  if (shipment.user_id !== req.user.id && req.user.role !== 'admin')
    return res.status(403).json({ ok: false, msg: 'Sin acceso.' });

  const container = shipment.container || '';
  const bl        = shipment.bl_number || '';
  const carrier   = shipment.carrier || detectCarrier(container);

  // Si ya tenemos datos recientes (menos de 4 horas), devolver caché
  if (shipment.tracking_data && shipment.tracking_updated) {
    const updated = new Date(shipment.tracking_updated);
    const hours   = (Date.now() - updated.getTime()) / 3600000;
    if (hours < 4) {
      return res.json({ ok: true, cached: true, data: JSON.parse(shipment.tracking_data) });
    }
  }

  const apiKey  = process.env.TRACKCARGO_KEY || '';
  const result  = await fetchTracking(container, bl, carrier, apiKey);

  // Guardar en caché y actualizar carrier
  db.prepare(`UPDATE shipments SET tracking_data = ?, tracking_updated = ?, carrier = ? WHERE id = ?`)
    .run(JSON.stringify(result), new Date().toISOString(), result.carrier, shipment.id);

  res.json({ ok: true, cached: false, data: result });
});

// POST /api/tracking/:id/refresh — forzar actualización ignorando caché
router.post('/:id/refresh', async (req, res) => {
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(req.params.id);
  if (!shipment) return res.status(404).json({ ok: false, msg: 'No encontrado.' });
  if (shipment.user_id !== req.user.id && req.user.role !== 'admin')
    return res.status(403).json({ ok: false, msg: 'Sin acceso.' });

  const container = shipment.container || '';
  const bl        = shipment.bl_number || '';
  const carrier   = shipment.carrier || detectCarrier(container);
  const apiKey    = process.env.TRACKCARGO_KEY || '';

  const result = await fetchTracking(container, bl, carrier, apiKey);

  db.prepare(`UPDATE shipments SET tracking_data = ?, tracking_updated = ?, carrier = ? WHERE id = ?`)
    .run(JSON.stringify(result), new Date().toISOString(), result.carrier, shipment.id);

  res.json({ ok: true, data: result });
});

router.get('/detect/:container', (req, res) => {
  const carrier = detectCarrier(req.params.container);
  const url     = carrierTrackingUrl(carrier, req.params.container, '');
  res.json({ ok: true, carrier: carrier || 'Desconocida', tracking_url: url });
});

module.exports = router;
