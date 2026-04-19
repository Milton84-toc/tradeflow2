const express = require('express');
const cors    = require('cors');

require('./db/database');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: '*' }));
app.use(express.json());

app.use('/api/auth',      require('./routes/auth'));
app.use('/api/shipments', require('./routes/shipments'));
app.use('/api/fda',       require('./routes/fda'));
app.use('/api/tracking',  require('./routes/tracking'));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, msg: 'TradeFlow SV — Backend corriendo', port: PORT, ts: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`\nTradeFlow SV — Backend en http://localhost:${PORT}/api\n`);
});
