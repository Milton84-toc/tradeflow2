
(function checkAuth() {
  if (!localStorage.getItem('tf_token')) { window.location.href = '/login.html'; return; }
  const user = getUser();
  if (!user) return;
  const el = document.getElementById('ub-company');
  if (el) el.textContent = user.company;
  const ior = document.getElementById('ub-ior');
  if (ior) ior.textContent = user.ior_number || 'No registrado';
  const rb = document.getElementById('ub-role-badge');
  if (rb && user.role === 'admin') rb.innerHTML = '<span class="tag blue" style="font-size:9px;margin-left:8px">ADMIN</span>';
})();

function doLogout() { localStorage.clear(); }
function fmt(n) { return Number(n).toLocaleString('es-SV'); }
function fmtDate(d) { return d ? d.substring(0,10) : '—'; }

function tag(text, color) {
  return `<span class="tag ${color}">${text}</span>`;
}
function statusTag(s) {
  const m = { held:'FDA Hold', clear:'Liberado', transit:'En Transito', review:'CBP Review' };
  const c = { held:'red', clear:'green', transit:'blue', review:'amber' };
  return tag(m[s]||s, c[s]||'neutral');
}
function statusColor(s) {
  return { held:'var(--red-mid)', clear:'#15803d', transit:'var(--blue)', review:'#d97706' }[s] || 'var(--ink3)';
}
function catColor(cat='') {
  const c = cat.toLowerCase();
  if (c.includes('food')) return 'red';
  if (c.includes('drug')) return 'amber';
  if (c.includes('cosm')) return 'neutral';
  return 'neutral';
}

function toast(msg, type='ok') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show ' + type;
  setTimeout(() => el.classList.remove('show'), 3000);
}
function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

/* ── NAVIGATION ── */
const pageLoaders = {
  'mi-dashboard':  loadMyDashboard,
  'mis-envios':    loadMisEnvios,
  'mi-fda':        loadMyFDA,
  'inteligencia':  loadInteligencia,
  'referencia':    loadReferencia,
  'perfil':        loadPerfil,
};

function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg = document.getElementById('page-' + name);
  if (pg) pg.classList.add('active');
  const nb = document.querySelector(`[data-page="${name}"]`);
  if (nb) nb.classList.add('active');
  if (pageLoaders[name]) pageLoaders[name]();
}

function showSub(subId, btn) {
  const parent = btn.closest('.page-wrap');
  parent.querySelectorAll('.sub-pane').forEach(p => p.classList.remove('active'));
  parent.querySelectorAll('.sub-tab').forEach(b => b.classList.remove('active'));
  document.getElementById('sub-' + subId).classList.add('active');
  btn.classList.add('active');

  // Lazy load
  if (subId === 'intel-dash'     && !document.getElementById('dash-content').dataset.loaded) loadIntelDash();
  if (subId === 'intel-rechazos' && !document.getElementById('rf-tbody').dataset.loaded)     loadRefusals();
  if (subId === 'intel-alerts'   && !document.getElementById('alerts-content').dataset.loaded) loadAlerts();
}

/* ════════════════════════════════════════
   1. MI DASHBOARD
════════════════════════════════════════ */
async function loadMyDashboard() {
  const c = document.getElementById('mi-dash-content');
  const user = getUser();

  // Update header
  const titleEl = document.getElementById('dash-company-title');
  if (titleEl) titleEl.textContent = user ? user.company : 'Mi Dashboard';
  const dateEl = document.getElementById('dash-date');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('es-SV', { weekday:'long', year:'numeric', month:'long', day:'numeric' });

  c.innerHTML = `<div class="loading"><div class="spinner"></div>Cargando su panel...</div>`;

  const [shipmentsData, alertsData] = await Promise.all([
    API.shipments(),
    API.fdaAlerts(),
  ]);

  const shipments = shipmentsData.data || [];
  const alerts    = alertsData.data  || [];

  const counts = shipments.reduce((a,s) => { a[s.status] = (a[s.status]||0)+1; return a; }, {});
  const totalCost = shipments.reduce((sum, s) => {
    // estimado base por status
    const base = { held:8500, clear:4000, transit:3500, review:4200 };
    return sum + (base[s.status] || 4000);
  }, 0);

  // Check if company appears in any alert
  const myCompany = (user?.company || '').toLowerCase();
  const myAlerts  = alerts.filter(a =>
    (a.alertTitle||'').toLowerCase().includes('el salvador') ||
    (a.products||'').toLowerCase().includes(myCompany)
  );

  const heldShipments = shipments.filter(s => s.status === 'held');

  c.innerHTML = `<div class="fade-in">

    ${heldShipments.length ? `
    <div class="alert-banner">
      <div>
        <div class="ab-title">Atencion — ${heldShipments.length} envio(s) con FDA Hold activo</div>
        <div class="ab-text">Tiene ${heldShipments.length} cargamento(s) detenido(s) por la FDA. Cuenta con 90 dias para responder o reexportar el producto.</div>
      </div>
      <a href="#" onclick="showPage('mis-envios')" class="ab-action">Ver mis envios &rarr;</a>
    </div>` : `
    <div class="ok-banner"><strong>Sin detenciones FDA activas.</strong> Todos sus envios activos estan en regla.</div>`}

    <!-- KPIs -->
    <div class="kpi-strip" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
      <div class="kpi-cell kpi-red">
        <div class="kpi-label">FDA Hold</div>
        <div class="kpi-value">${counts.held||0}</div>
        <div class="kpi-note">envio(s) detenidos</div>
      </div>
      <div class="kpi-cell kpi-amber">
        <div class="kpi-label">CBP Review</div>
        <div class="kpi-value">${counts.review||0}</div>
        <div class="kpi-note">en revision aduanas</div>
      </div>
      <div class="kpi-cell kpi-blue">
        <div class="kpi-label">En Transito</div>
        <div class="kpi-value">${counts.transit||0}</div>
        <div class="kpi-note">navegando actualmente</div>
      </div>
      <div class="kpi-cell kpi-green">
        <div class="kpi-label">Liberados</div>
        <div class="kpi-value">${counts.clear||0}</div>
        <div class="kpi-note">entregados</div>
      </div>
    </div>

    <div class="my-dash-grid two">

      <!-- Mis envios activos -->
      <div class="panel">
        <div class="panel-header">
          <div class="panel-title">Envios Activos</div>
          <a href="#" onclick="showPage('mis-envios')" style="font-family:var(--font-mono);font-size:10px;color:var(--ink3)">Ver todos &rarr;</a>
        </div>
        <div class="panel-body">
          ${shipments.length === 0 ? `
            <div style="text-align:center;padding:24px;color:var(--ink3)">
              <div style="font-size:13px;margin-bottom:8px">Sin envios registrados</div>
              <button class="btn-primary" onclick="openModal('modal-add')">Registrar primer envio</button>
            </div>` :
            shipments.slice(0,5).map(s => `
            <div class="shipment-row" onclick="showPage('mis-envios')">
              <div class="sr-status-bar" style="background:${statusColor(s.status)}"></div>
              <div class="sr-info">
                <div class="sr-entry">${s.entry_number}</div>
                <div class="sr-company">${s.product.substring(0,40)}${s.product.length>40?'...':''}</div>
                <div class="sr-product">${s.vessel||'—'} &middot; ${s.dest_port ? s.dest_port.split(',')[0] : '—'}</div>
              </div>
              <div class="sr-meta">
                ${statusTag(s.status)}
                <div style="font-family:var(--font-mono);font-size:10px;color:var(--ink3)">${fmtDate(s.eta)}</div>
              </div>
            </div>`).join('')
          }
        </div>
      </div>

      <!-- Panel derecho -->
      <div style="display:flex;flex-direction:column;gap:16px">

        <!-- Resumen de costos estimados -->
        <div class="panel">
          <div class="panel-header"><div class="panel-title">Costos Estimados</div><div class="panel-meta">todos los envios</div></div>
          <div class="panel-body">
            <div class="cost-summary-row">
              <span class="csr-label">Total envios activos</span>
              <span class="csr-value">$${fmt(totalCost)}</span>
            </div>
            <div class="cost-summary-row">
              <span class="csr-label">Costo promedio / envio</span>
              <span class="csr-value">$${shipments.length ? fmt(Math.round(totalCost/shipments.length)) : '0'}</span>
            </div>
            <div class="cost-summary-row" style="${heldShipments.length ? 'color:var(--red-mid)' : ''}">
              <span class="csr-label">Costos adicionales FDA Hold</span>
              <span class="csr-value" style="color:${heldShipments.length?'var(--red-mid)':'var(--green)'}">
                ${heldShipments.length ? '$' + fmt(heldShipments.length * 7430) : 'Sin costos adicionales'}
              </span>
            </div>
            <div style="margin-top:10px;font-size:10px;color:var(--ink4);font-family:var(--font-mono)">Estimado basado en tarifas promedio de mercado</div>
          </div>
        </div>

        <!-- Estado FDA de la empresa -->
        <div class="panel">
          <div class="panel-header"><div class="panel-title">Estado FDA</div><div class="panel-meta">su empresa</div></div>
          <div class="panel-body">
            <div style="margin-bottom:10px">
              <div style="font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--ink3);margin-bottom:4px">Import Alerts activos</div>
              ${myAlerts.length ? `
                <div style="font-family:var(--font-serif);font-size:22px;font-weight:700;color:var(--red)">${myAlerts.length}</div>
                <div style="font-size:11px;color:var(--ink3);margin-top:2px">Verifique la seccion Mi Historial FDA</div>
              ` : `
                <div style="font-family:var(--font-serif);font-size:22px;font-weight:700;color:var(--green)">Ninguno</div>
                <div style="font-size:11px;color:var(--ink3);margin-top:2px">Su empresa no aparece en lista negra</div>
              `}
            </div>
            <div style="border-top:1px solid var(--rule);padding-top:10px">
              <div style="font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--ink3);margin-bottom:4px">Acceso rapido</div>
              <a href="#" onclick="showPage('mi-fda')" style="display:block;font-size:12px;color:var(--ink);font-weight:600;padding:5px 0;border-bottom:1px solid var(--rule)">Ver mi historial FDA &rarr;</a>
              <a href="#" onclick="showPage('inteligencia')" style="display:block;font-size:12px;color:var(--ink3);padding:5px 0">Ver inteligencia de mercado &rarr;</a>
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>`;
}

/* ════════════════════════════════════════
   2. MIS ENVIOS (tracker completo)
════════════════════════════════════════ */
let myShipments = [];

async function loadMisEnvios() {
  const c = document.getElementById('mis-content');
  c.innerHTML = `<div class="loading"><div class="spinner"></div>Cargando...</div>`;
  const data = await API.shipments();
  myShipments = data.data || [];
  const sub = document.getElementById('mis-sub');
  if (sub) sub.textContent = `${myShipments.length} envio(s) registrado(s)`;

  if (!myShipments.length) {
    c.innerHTML = `<div style="text-align:center;padding:56px;color:var(--ink3)">
      <div style="font-family:var(--font-serif);font-size:18px;font-weight:700;color:var(--ink);margin-bottom:8px">Sin envios registrados</div>
      <div style="font-size:13px;margin-bottom:16px">Registre su primer envio para comenzar el seguimiento.</div>
      <button class="btn-primary" onclick="openModal('modal-add')">Registrar Envio</button>
    </div>`;
    return;
  }

  const counts = myShipments.reduce((a,s)=>{a[s.status]=(a[s.status]||0)+1;return a;},{});

  c.innerHTML = `
  <div class="kpi-strip" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
    <div class="kpi-cell kpi-red"><div class="kpi-label">FDA Hold</div><div class="kpi-value">${counts.held||0}</div></div>
    <div class="kpi-cell kpi-amber"><div class="kpi-label">CBP Review</div><div class="kpi-value">${counts.review||0}</div></div>
    <div class="kpi-cell kpi-blue"><div class="kpi-label">En Transito</div><div class="kpi-value">${counts.transit||0}</div></div>
    <div class="kpi-cell kpi-green"><div class="kpi-label">Liberados</div><div class="kpi-value">${counts.clear||0}</div></div>
  </div>
  <div class="panel">
    <table class="data-table">
      <thead><tr><th>Entry No.</th><th>Producto</th><th>Barco / Contenedor</th><th>Ruta</th><th>ETA</th><th>Estado</th><th></th></tr></thead>
      <tbody>
        ${myShipments.map(s=>`<tr>
          <td><div style="font-family:var(--font-mono);font-size:11px">${s.entry_number}</div><div style="font-family:var(--font-mono);font-size:10px;color:var(--ink4)">${s.bl_number||'—'}</div></td>
          <td style="max-width:180px">${s.product}</td>
          <td><div style="font-size:12px;font-weight:600">${s.vessel||'—'}</div><div style="font-family:var(--font-mono);font-size:10px;color:var(--ink3)">${s.container||'—'}</div></td>
          <td style="font-size:11px;color:var(--ink3)">${(s.origin_port||'').split(',')[0]||'—'} &rarr; ${(s.dest_port||'').split(',')[0]||'—'}</td>
          <td style="font-family:var(--font-mono);font-size:11px">${fmtDate(s.eta)}</td>
          <td>${statusTag(s.status)}</td>
          <td style="white-space:nowrap">
            <button onclick="viewShipment(${s.id})" style="background:none;border:1px solid var(--rule2);border-radius:var(--radius);padding:4px 10px;font-size:11px;cursor:pointer;color:var(--ink2);font-family:var(--font-sans);font-weight:600;text-transform:uppercase;letter-spacing:.5px">Ver</button>
            <button onclick="deleteShipment(${s.id})" style="background:none;border:none;cursor:pointer;color:var(--red-mid);font-size:14px;padding:2px 4px">&#215;</button>
          </td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

async function viewShipment(id) {
  const data = await API.shipment(id);
  if (!data.ok) return toast('Error al cargar el envio.','err');
  const s = data.data;
  const modal = document.createElement('div');
  modal.className = 'overlay open';
  const total = (s.costs||[]).filter(c=>c.type==='normal').reduce((a,c)=>a+c.amount,0);
  const extra = (s.costs||[]).filter(c=>c.type==='extra').reduce((a,c)=>a+c.amount,0);
  const hasTracking = s.container || s.bl_number;

  modal.innerHTML = `<div class="modal" style="max-width:720px">
    <div class="modal-head">
      <div><div class="modal-title">${s.entry_number}</div><div class="modal-sub">${s.product} &middot; ${s.broker||'—'}</div></div>
      <button class="modal-close" onclick="this.closest('.overlay').remove()">&#215;</button>
    </div>
    <div class="modal-body">
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px">
        ${[['Barco',s.vessel||'—'],['Contenedor',s.container||'—'],['Destino',(s.dest_port||'—').split(',')[0]],['Estado',s.status]].map(([l,v])=>
        `<div class="info-cell"><div class="ic-label">${l}</div><div class="ic-value">${l==='Estado'?statusTag(v):v}</div></div>`).join('')}
      </div>
      ${hasTracking ? `
      <div class="panel" style="margin-bottom:16px">
        <div class="panel-header">
          <div class="panel-title">Tracking Naviera en Tiempo Real</div>
          <button onclick="loadShipmentTracking(${s.id},this)" style="background:#111;color:#fff;border:none;border-radius:4px;padding:3px 10px;font-size:11px;cursor:pointer;font-family:Arial,sans-serif">Consultar</button>
        </div>
        <div class="panel-body" id="track-panel-${s.id}">
          <div style="font-size:12px;color:#888;font-family:'Courier New',monospace">
            Contenedor: <strong>${s.container||'—'}</strong> &nbsp;|&nbsp; BL: <strong>${s.bl_number||'—'}</strong>
            &nbsp;&mdash;&nbsp; Presione "Consultar" para ver el estado actual.
          </div>
        </div>
      </div>` : ''}
      ${(s.fda_holds||[]).length ? `
      <div class="fda-hold-panel">
        <div class="fhp-title">FDA Hold &mdash; ${s.fda_holds.length} cargo(s) de refusal</div>
        <div class="fhp-sub">90 dias para responder, reconditioner o reexportar el producto.</div>
        <table class="data-table" style="background:var(--white);border-radius:var(--radius)">
          <thead><tr><th>Codigo</th><th>Seccion</th><th>Descripcion</th><th>Referencia</th></tr></thead>
          <tbody>${s.fda_holds.map(h=>`<tr>
            <td>${tag(h.charge_code,'red')}</td>
            <td style="font-family:var(--font-mono);font-size:10px;color:var(--red-mid)">${h.section}</td>
            <td style="font-size:12px">${h.description}</td>
            <td><a href="https://www.ecfr.gov/current/title-21" target="_blank" style="font-family:var(--font-mono);font-size:10px">eCFR</a></td>
          </tr>`).join('')}</tbody>
        </table>
      </div>` : `<div class="ok-banner"><strong>Sin cargos FDA.</strong> Producto liberado sin restricciones.</div>`}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="panel">
          <div class="panel-header"><div class="panel-title">Costos de Importacion</div></div>
          <table class="data-table">
            ${(s.costs||[]).filter(c=>c.type==='normal').map(c=>`<tr><td>${c.item}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${c.amount===0?'$0 (CAFTA)':'$'+fmt(c.amount)}</td></tr>`).join('')}
            <tr style="border-top:2px solid var(--rule2)"><td style="font-weight:700">Subtotal</td><td style="text-align:right;font-weight:700;font-family:var(--font-mono)">$${fmt(total)}</td></tr>
          </table>
        </div>
        ${extra>0 ? `
        <div class="panel">
          <div class="panel-header" style="background:var(--red-light)"><div class="panel-title" style="color:var(--red)">Costos FDA Hold</div></div>
          <table class="data-table">
            ${(s.costs||[]).filter(c=>c.type==='extra').map(c=>`<tr><td>${c.item}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px;color:var(--red-mid)">$${fmt(c.amount)}</td></tr>`).join('')}
            <tr style="border-top:2px solid var(--red-rule)"><td style="font-weight:700;color:var(--red)">Total con hold</td><td style="text-align:right;font-weight:700;font-family:var(--font-mono);color:var(--red-mid)">$${fmt(total+extra)}</td></tr>
          </table>
        </div>` : `<div class="panel" style="display:flex;align-items:center;justify-content:center;flex-direction:column;gap:6px;padding:24px"><div style="font-family:var(--font-serif);font-size:14px;font-weight:700;color:var(--green)">Sin costos adicionales</div></div>`}
      </div>
    </div>
  </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target===modal) modal.remove(); });
}

async function deleteShipment(id) {
  if (!confirm('Eliminar este envio?')) return;
  const data = await API.deleteShipment(id);
  if (data.ok) { toast('Envio eliminado.'); loadMisEnvios(); loadMyDashboard(); }
  else toast(data.msg||'Error.','err');
}

async function submitShipment(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-add-ship');
  btn.textContent = 'Registrando...'; btn.disabled = true;
  const body = {
    entry_number: document.getElementById('s-entry').value,
    bl_number:    document.getElementById('s-bl').value,
    product:      document.getElementById('s-product').value,
    vessel:       document.getElementById('s-vessel').value,
    container:    document.getElementById('s-container').value,
    origin_port:  document.getElementById('s-origin').value,
    dest_port:    document.getElementById('s-dest').value,
    etd:          document.getElementById('s-etd').value,
    eta:          document.getElementById('s-eta').value,
    broker:       document.getElementById('s-broker').value,
  };
  const data = await API.createShipment(body);
  btn.textContent = 'Registrar Envio'; btn.disabled = false;
  if (data.ok) {
    closeModal('modal-add');
    toast('Envio registrado.');
    e.target.reset();
    showPage('mis-envios');
    loadMyDashboard();
  } else toast(data.msg||'Error.','err');
}

/* ════════════════════════════════════════
   3. MI HISTORIAL FDA
════════════════════════════════════════ */
async function loadMyFDA() {
  const c = document.getElementById('mi-fda-content');
  const user = getUser();
  const company = user?.company || '';
  c.innerHTML = `<div class="loading"><div class="spinner"></div>Buscando "${company}" en FDA...</div>`;

  const [firmData, alertsData, chargesData] = await Promise.all([
    API.fdaFirm(company),
    API.fdaAlerts(),
    API.fdaCharges(),
  ]);

  const refusals = (firmData.data && firmData.data.results) ? firmData.data.results : [];
  const alerts   = alertsData.data || [];

  // Charges relevant to this company's refusals
  const myCodes = [...new Set(
    refusals.flatMap(r => (r.RefusalCharges||'').split(',').map(c=>c.trim()).filter(Boolean))
  )];

  c.innerHTML = `<div class="fade-in">

    <div class="my-dash-grid">
      <div class="kpi-cell kpi-red" style="border:1px solid var(--rule);border-radius:var(--radius);padding:14px 16px;background:var(--white);position:relative">
        <div class="kpi-cell kpi-red" style="position:absolute;top:0;left:0;right:0;height:3px;background:var(--red-mid);border-radius:var(--radius) var(--radius) 0 0"></div>
        <div class="kpi-label">Rechazos Historicos</div>
        <div class="kpi-value" style="color:${refusals.length?'var(--red)':'var(--green)'}">${refusals.length}</div>
        <div class="kpi-note">${firmData.source||'FDA API'}</div>
      </div>
      <div style="background:var(--white);border:1px solid var(--rule);border-radius:var(--radius);padding:14px 16px;position:relative">
        <div style="position:absolute;top:0;left:0;right:0;height:3px;background:${alerts.length?'#d97706':'#15803d'};border-radius:var(--radius) var(--radius) 0 0"></div>
        <div class="kpi-label">Import Alerts SV activos</div>
        <div class="kpi-value" style="color:${alerts.length?'var(--amber)':'var(--green)'}">${alerts.length}</div>
        <div class="kpi-note">Aplican a toda empresa SV</div>
      </div>
      <div style="background:var(--white);border:1px solid var(--rule);border-radius:var(--radius);padding:14px 16px;position:relative">
        <div style="position:absolute;top:0;left:0;right:0;height:3px;background:var(--blue);border-radius:var(--radius) var(--radius) 0 0"></div>
        <div class="kpi-label">Tipos de cargo</div>
        <div class="kpi-value" style="color:var(--blue)">${myCodes.length}</div>
        <div class="kpi-note">Codigos de refusal distintos</div>
      </div>
    </div>

    <!-- Rechazos de mi empresa -->
    <div class="panel" style="margin-bottom:20px">
      <div class="panel-header">
        <div class="panel-title">Rechazos FDA &mdash; ${company}</div>
        <div class="panel-meta">${firmData.source||'FDA'}</div>
      </div>
      ${refusals.length === 0 ? `
      <div class="panel-body">
        <div class="ok-banner"><strong>Sin rechazos encontrados.</strong> No se encontraron registros de rechazo para "${company}" en la base de datos publica de la FDA.</div>
        <div style="font-size:11px;color:var(--ink3);font-family:var(--font-mono)">Nota: Los datos publicos de la FDA pueden tener un retraso de varias semanas. Para datos en tiempo real se requiere acceso a la cuenta CBP ACE del importador.</div>
      </div>` : `
      <table class="data-table">
        <thead><tr><th>Shipment ID</th><th>Producto</th><th>Puerto</th><th>Cargos de Refusal</th><th>Fecha</th></tr></thead>
        <tbody>
          ${refusals.map(r => {
            const charges = (r.RefusalCharges||'').split(',').map(c=>c.trim()).filter(Boolean);
            return `<tr>
              <td style="font-family:var(--font-mono);font-size:11px">${r.ShipmentID||'—'}</td>
              <td style="font-size:12px">${r.ProductCodeDescription||'—'}</td>
              <td style="font-size:11px;color:var(--ink3)">${r.DistrictDescription||'—'}</td>
              <td>${charges.map(ch=>tag(ch,/LISTERIA|SALMONELLA|FILTHY|INSANITARY|PESTICIDE|AFLATOXIN/.test(ch)?'red':'amber')).join(' ')}</td>
              <td style="font-family:var(--font-mono);font-size:11px">${fmtDate(r.RefusalDate)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`}
    </div>

    <!-- Import Alerts que aplican -->
    <div class="panel" style="margin-bottom:20px">
      <div class="panel-header">
        <div class="panel-title">Import Alerts Activos &mdash; El Salvador</div>
        <div class="panel-meta">Aplican a toda empresa exportadora SV</div>
      </div>
      <div class="panel-body">
        <div class="notice warn" style="margin-bottom:12px">
          Estos ${alerts.length} Import Alerts aplican a <strong>todas las empresas de El Salvador</strong> que exporten los productos listados. Verifique si sus productos estan incluidos.
        </div>
        ${alerts.slice(0,5).map(a=>`
        <div style="padding:10px 0;border-bottom:1px solid var(--rule);display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
          <div>
            <div style="font-family:var(--font-mono);font-size:11px;font-weight:600;color:var(--ink);margin-bottom:3px">Alert ${a.alertNumber} &mdash; ${tag('DWPE','red')}</div>
            <div style="font-size:12px;color:var(--ink2);margin-bottom:3px">${a.alertTitle.substring(0,80)}${a.alertTitle.length>80?'...':''}</div>
            <div style="font-size:11px;color:var(--ink3)"><strong>Productos:</strong> ${a.products}</div>
          </div>
          <a href="${a.url}" target="_blank" style="font-family:var(--font-mono);font-size:10px;color:var(--ink);border:1px solid var(--rule2);border-radius:var(--radius);padding:3px 8px;text-decoration:none;white-space:nowrap;background:var(--cream)">FDA &rarr;</a>
        </div>`).join('')}
        ${alerts.length > 5 ? `<div style="padding-top:10px;font-size:11px;color:var(--ink3);font-family:var(--font-mono)">+${alerts.length-5} mas &mdash; <a href="#" onclick="showPage('inteligencia')" style="color:var(--ink)">Ver todos en Inteligencia de Mercado</a></div>` : ''}
      </div>
    </div>

    ${myCodes.length ? `
    <div class="panel">
      <div class="panel-header"><div class="panel-title">Codigos de Refusal de su Empresa</div><div class="panel-meta">${myCodes.length} codigos distintos</div></div>
      <div class="panel-body">
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">
          ${myCodes.map(code => tag(code,'red')).join('')}
        </div>
        <div style="font-size:11px;color:var(--ink3)">Consulte la seccion <a href="#" onclick="showPage('referencia')" style="color:var(--ink);font-weight:600">Referencia</a> para ver la descripcion legal completa de cada codigo.</div>
      </div>
    </div>` : ''}
  </div>`;
}

/* ════════════════════════════════════════
   4. INTELIGENCIA DE MERCADO
════════════════════════════════════════ */
function loadInteligencia() {
  // Load first sub-pane by default
  const firstPane = document.getElementById('sub-intel-dash');
  if (firstPane && !document.getElementById('dash-content').dataset.loaded) {
    loadIntelDash();
  }
}

async function loadIntelDash() {
  const c = document.getElementById('dash-content');
  c.dataset.loaded = '1';
  c.innerHTML = `<div class="loading"><div class="spinner"></div>Consultando FDA API...</div>`;
  const data = await API.fdaSummary();
  renderDashboard(data);
}

function renderDashboard(data) {
  const c = document.getElementById('dash-content');
  const cats    = data.byCategory || {};
  const years   = data.byYear     || {};
  const charges = data.topCharges || [];
  const total   = data.total || 0;
  const catArr  = Object.entries(cats).slice(0,4);
  const catColors = ['#9b1c1c','#92400e','#1e3a5f','#14532d'];
  const yearArr = Object.entries(years).sort((a,b)=>a[0].localeCompare(b[0]));
  const maxY    = Math.max(...yearArr.map(e=>e[1]),1);

  c.innerHTML = `
  <div class="notice info" style="margin-top:4px">
    Datos generales de todos los exportadores de El Salvador. Para ver solo los datos de su empresa, use <a href="#" onclick="showPage('mi-fda')" style="color:var(--ink);font-weight:600">Mi Historial FDA</a>.
  </div>

  <div class="kpi-strip">
    <div class="kpi-cell kpi-red"><div class="kpi-label">Total detenciones SV</div><div class="kpi-value">${fmt(total)}</div><div class="kpi-note">${data.source||'FDA'}</div></div>
    <div class="kpi-cell kpi-amber"><div class="kpi-label">Alimentos humanos</div><div class="kpi-value">${fmt(cats['Human Foods']||0)}</div></div>
    <div class="kpi-cell kpi-blue"><div class="kpi-label">Medicamentos</div><div class="kpi-value">${fmt(cats['Drugs and Biologics']||0)}</div></div>
    <div class="kpi-cell kpi-neutral"><div class="kpi-label">Cosmeticos</div><div class="kpi-value">${fmt(cats['Cosmetics']||0)}</div></div>
    <div class="kpi-cell kpi-neutral"><div class="kpi-label">Costo prom.</div><div class="kpi-value">$4,200</div><div class="kpi-note">USD por detencion</div></div>
  </div>

  <div class="grid-2">
    <div class="panel">
      <div class="panel-header"><div class="panel-title">Principales Causas de Detencion</div></div>
      <div class="panel-body">
        <div class="hbar-list">
          ${charges.slice(0,8).map(([code,count],i)=>{
            const pct=Math.round((count/(charges[0][1]||1))*100);
            const cols=['red','red','amber','amber','blue','blue','neutral','neutral'];
            return `<div class="hbar">
              <div class="hbar-label">${code}</div>
              <div class="hbar-track"><div class="hbar-fill ${cols[i]}" data-w="${pct}%" style="width:0%">${count}</div></div>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>
    <div class="panel">
      <div class="panel-header"><div class="panel-title">Detenciones por Ano Fiscal</div></div>
      <div class="panel-body">
        <div class="col-chart">
          ${yearArr.map(([yr,val])=>{
            const h=Math.round((val/maxY)*100);
            const isLast=yr===yearArr[yearArr.length-1][0];
            return `<div class="col-wrap"><div class="col-fill ${isLast?'current':''}" style="height:${h}%"><span class="col-num">${val}</span></div><div class="col-label">${yr}</div></div>`;
          }).join('')}
        </div>
      </div>
    </div>
  </div>
  <div style="font-size:10px;color:var(--ink4);text-align:right;font-family:var(--font-mono)">datadashboard.fda.gov &middot; api-datadashboard.fda.gov/v1/import_refusals</div>`;

  setTimeout(()=>document.querySelectorAll('.hbar-fill[data-w]').forEach(el=>el.style.width=el.dataset.w),150);
}

let allRf = [], rfFilter = 'all';

async function loadRefusals() {
  const tbody = document.getElementById('rf-tbody');
  tbody.dataset.loaded = '1';
  tbody.innerHTML = `<tr><td colspan="6"><div class="loading"><div class="spinner"></div>Consultando FDA...</div></td></tr>`;
  const data = await API.fdaRefusals({ limit:100 });
  allRf = (data.data && data.data.results) ? data.data.results : [];
  document.getElementById('rf-source').textContent = data.source || 'FDA';
  renderRfTable(allRf);
}

function renderRfTable(rows) {
  document.getElementById('rf-count').textContent = rows.length;
  const tbody = document.getElementById('rf-tbody');
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--ink3);font-family:var(--font-mono)">Sin resultados</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r=>{
    const charges=(r.RefusalCharges||'').split(',').map(c=>c.trim()).filter(Boolean);
    return `<tr>
      <td style="font-family:var(--font-mono);font-size:11px">${r.ShipmentID||'—'}</td>
      <td><div style="font-weight:600;font-size:13px">${r.FirmName||'—'}</div><div style="font-size:11px;color:var(--ink3)">${r.City||''}</div></td>
      <td>${tag(r.ProductCategory||'N/A',catColor(r.ProductCategory))}</td>
      <td style="font-size:12px;max-width:160px">${r.ProductCodeDescription||'—'}</td>
      <td>${charges.map(c=>tag(c,/LISTERIA|SALMONELLA|FILTHY|INSANITARY|PESTICIDE|AFLATOXIN/.test(c)?'red':'amber')).join(' ')}</td>
      <td style="font-family:var(--font-mono);font-size:11px">${fmtDate(r.RefusalDate)}</td>
    </tr>`;
  }).join('');
}

function filterRefusals() {
  const q = document.getElementById('rf-search').value.toLowerCase();
  let rows = allRf;
  if (rfFilter!=='all') rows=rows.filter(r=>(r.ProductCategory||'').toLowerCase().includes(rfFilter));
  if (q) rows=rows.filter(r=>(r.FirmName||'').toLowerCase().includes(q)||(r.ProductCodeDescription||'').toLowerCase().includes(q)||(r.RefusalCharges||'').toLowerCase().includes(q));
  renderRfTable(rows);
}

function setRfFilter(btn, f) {
  rfFilter = f;
  document.querySelectorAll('#page-inteligencia .filter-tab').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  filterRefusals();
}

async function loadAlerts() {
  const c = document.getElementById('alerts-content');
  c.dataset.loaded = '1';
  c.innerHTML = `<div class="loading"><div class="spinner"></div>Cargando...</div>`;
  const data = await API.fdaAlerts();
  const alerts = data.data || [];

  c.innerHTML = `
    <div class="notice warn" style="margin-bottom:16px">
      <strong>DWPE &mdash; Detention Without Physical Examination.</strong>
      Empresas listadas en estos alerts son detenidas automaticamente en el puerto de entrada sin inspeccion fisica individual.
      Fuente: <a href="https://www.accessdata.fda.gov/cms_ia/country_SV.html" target="_blank" style="color:var(--ink);font-weight:600">accessdata.fda.gov/cms_ia/country_SV.html</a>
    </div>
    <div class="count-row">
      <span style="font-size:12px;font-weight:600;color:var(--ink)">${alerts.length} Import Alerts activos para El Salvador</span>
      <a href="https://www.accessdata.fda.gov/cms_ia/country_SV.html" target="_blank">Ver en FDA.gov</a>
    </div>
    ${alerts.map(a=>`
    <div class="alert-card">
      <div class="alert-card-head">
        <div class="alert-num">Import Alert ${a.alertNumber}</div>
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-family:var(--font-mono);font-size:10px;color:var(--ink3)">${a.publishDate}</span>
          ${tag('DWPE','red')}
          <a href="${a.url}" target="_blank" style="font-family:var(--font-mono);font-size:10px;color:var(--ink);border:1px solid var(--rule2);border-radius:var(--radius);padding:2px 8px;text-decoration:none;background:var(--white)">FDA</a>
        </div>
      </div>
      <div class="alert-card-body">
        <div class="alert-title">${a.alertTitle}</div>
        <div class="alert-meta-row">
          <div class="alert-meta-item"><strong>Productos:</strong> ${a.products}</div>
          <div class="alert-meta-item"><strong>Cargo:</strong> ${a.charge}</div>
        </div>
        <div class="alert-reason"><strong>Razon:</strong> ${a.reason}</div>
      </div>
    </div>`).join('')}
    <div style="margin-top:10px;font-size:10px;color:var(--ink4);font-family:var(--font-mono);text-align:right">
      accessdata.fda.gov/cms_ia/country_SV.html &mdash; ${new Date().toLocaleDateString('es-SV')}
    </div>`;
}

/* ════════════════════════════════════════
   5. REFERENCIA
════════════════════════════════════════ */
let allCodes = [], codeFilter = 'all';

async function loadReferencia() {
  if (allCodes.length) return;
  const data = await API.fdaCharges();
  allCodes = data.data || [];
  renderCodes(allCodes);
}

function renderCodes(rows) {
  document.getElementById('cd-count').textContent = rows.length;
  const tbody = document.getElementById('cd-tbody');
  tbody.innerHTML = rows.map(r=>`<tr>
    <td>${tag(r.code,r.category==='ADULTERATION'?'red':'amber')}<div style="font-family:var(--font-mono);font-size:9px;color:var(--ink4);margin-top:3px">ID: ${r.asc_id||'—'}</div></td>
    <td style="font-family:var(--font-mono);font-size:10px;color:var(--red-mid)">${r.section}</td>
    <td>${tag(r.category,r.category==='ADULTERATION'?'red':'amber')}</td>
    <td><div style="font-size:12px;font-weight:600;color:var(--ink);margin-bottom:2px">${r.desc_es}</div><div style="font-size:11px;color:var(--ink3)">${r.desc_en?r.desc_en.substring(0,90)+'...':''}</div></td>
    <td><a href="https://www.ecfr.gov/current/title-21" target="_blank" style="font-family:var(--font-mono);font-size:11px;color:var(--ink)">eCFR</a></td>
  </tr>`).join('');
}

function filterCodes() {
  const q = document.getElementById('cd-search').value.toLowerCase();
  let rows = allCodes;
  if (codeFilter!=='all') rows=rows.filter(r=>r.category===codeFilter);
  if (q) rows=rows.filter(r=>r.code.toLowerCase().includes(q)||r.desc_es.toLowerCase().includes(q)||r.section.toLowerCase().includes(q));
  renderCodes(rows);
}

function setCodeFilter(btn, f) {
  codeFilter = f;
  document.querySelectorAll('#page-referencia .filter-tab').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  filterCodes();
}

/* ════════════════════════════════════════
   PERFIL
════════════════════════════════════════ */
async function loadPerfil() {
  const c = document.getElementById('perfil-content');
  const data = await API.me();
  if (!data.ok) return;
  const u = data.user;
  c.innerHTML = `<div style="max-width:700px">
    <div class="grid-2">
      <div class="panel">
        <div class="panel-header"><div class="panel-title">Informacion de Cuenta</div></div>
        <div class="panel-body">
          <form onsubmit="updatePerfil(event)">
            <div class="form-group"><label class="form-label">Nombre</label><input class="form-input" id="p-name" value="${u.name}"></div>
            <div class="form-group"><label class="form-label">Empresa</label><input class="form-input" id="p-company" value="${u.company}"></div>
            <div class="form-group"><label class="form-label">Correo</label><input class="form-input" value="${u.email}" disabled style="opacity:.5"></div>
            <div class="form-group"><label class="form-label">Numero IOR (CBP)</label><input class="form-input" id="p-ior" value="${u.ior_number||''}"><div class="form-hint">Importer of Record &mdash; asignado por CBP</div></div>
            <div class="form-group"><label class="form-label">Tipo de cuenta</label><div class="form-input" style="background:var(--cream);cursor:default">${u.role==='admin'?'Administrador':u.role==='broker'?'Broker Aduanal':'Importador'}</div></div>
            <button type="submit" class="btn-primary" style="width:100%;margin-top:4px">Guardar cambios</button>
          </form>
        </div>
      </div>
      <div class="panel">
        <div class="panel-header"><div class="panel-title">Cambiar Contrasena</div></div>
        <div class="panel-body">
          <form onsubmit="changePassword(event)">
            <div class="form-group"><label class="form-label">Contrasena actual</label><input type="password" class="form-input" id="p-cur"></div>
            <div class="form-group"><label class="form-label">Nueva contrasena</label><input type="password" class="form-input" id="p-new"></div>
            <div class="form-group"><label class="form-label">Confirmar nueva</label><input type="password" class="form-input" id="p-new2"></div>
            <button type="submit" class="btn-primary" style="width:100%;margin-top:4px">Actualizar contrasena</button>
          </form>
        </div>
      </div>
    </div>
  </div>`;
}

async function updatePerfil(e) {
  e.preventDefault();
  const data = await API.updateMe({ name:document.getElementById('p-name').value, company:document.getElementById('p-company').value, ior_number:document.getElementById('p-ior').value });
  if (data.ok) {
    toast('Perfil actualizado.');
    const user=getUser(); user.name=document.getElementById('p-name').value; user.company=document.getElementById('p-company').value;
    localStorage.setItem('tf_user',JSON.stringify(user));
    document.getElementById('ub-company').textContent=user.company;
  } else toast(data.msg,'err');
}

async function changePassword(e) {
  e.preventDefault();
  const np=document.getElementById('p-new').value, np2=document.getElementById('p-new2').value;
  if (np!==np2) { toast('Las contrasenas no coinciden.','err'); return; }
  const data = await API.password({ current:document.getElementById('p-cur').value, newpass:np });
  if (data.ok) { toast('Contrasena actualizada.'); e.target.reset(); } else toast(data.msg,'err');
}

/* ── INIT ── */
document.addEventListener('DOMContentLoaded', () => showPage('mi-dashboard'));

/* ════════════════════════════════════════
   TRACKING DE NAVIERAS
════════════════════════════════════════ */
async function loadShipmentTracking(shipmentId, btn) {
  const panel = document.getElementById('track-panel-' + shipmentId);
  if (!panel) return;

  btn.textContent = 'Consultando...';
  btn.disabled    = true;
  panel.innerHTML = '<div class="loading"><div class="spinner"></div>Consultando naviera...</div>';

  try {
    const data = await API.tracking(shipmentId);
    if (!data.ok) throw new Error(data.msg || 'Error');
    const t = data.data;

    const liveTag  = t.live
      ? '<span style="background:#f0fdf4;color:#166534;border:1px solid #bbf7d0;padding:2px 8px;border-radius:3px;font-size:10px;font-weight:700">LIVE</span>'
      : '<span style="background:#f7f7f7;color:#888;border:1px solid #ddd;padding:2px 8px;border-radius:3px;font-size:10px">Sin API key</span>';

    const eventsHtml = t.events && t.events.length
      ? `<table class="data-table" style="margin-top:12px">
           <thead><tr><th>Fecha</th><th>Ubicacion</th><th>Evento</th></tr></thead>
           <tbody>${t.events.map(e => `<tr>
             <td style="font-family:'Courier New',monospace;font-size:11px;white-space:nowrap">${fmtDate(e.date)}</td>
             <td style="font-size:12px">${e.location||'—'}</td>
             <td style="font-size:12px">${e.status||'—'}</td>
           </tr>`).join('')}</tbody>
         </table>` : '';

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <div>
          ${liveTag}
          <span style="font-size:12px;color:#555;margin-left:8px">Naviera: <strong>${t.carrier||'—'}</strong></span>
          ${data.cached ? '<span style="font-size:10px;color:#aaa;margin-left:8px;font-family:\'Courier New\',monospace">caché</span>' : ''}
        </div>
        <button onclick="refreshTracking(${shipmentId},this)" style="background:none;border:1px solid #ddd;border-radius:4px;padding:3px 10px;font-size:11px;cursor:pointer;color:#555">Actualizar</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px">
        ${[
          ['Barco',    t.vessel||'—'],
          ['Contenedor', t.container||'—'],
          ['Estado',   t.status||'—'],
          ['ETA',      fmtDate(t.eta)||'—'],
          ['Origen',   t.origin_port||'—'],
          ['Destino',  t.dest_port||'—'],
        ].map(([l,v])=>`
          <div style="background:#f7f7f7;border:1px solid #e0e0e0;border-radius:5px;padding:8px 10px">
            <div style="font-size:10px;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:3px">${l}</div>
            <div style="font-family:'Courier New',monospace;font-size:12px;font-weight:700;color:#111">${v}</div>
          </div>`).join('')}
      </div>
      ${t.last_event ? `<div style="background:#fffbeb;border:1px solid #fde68a;border-left:3px solid #d97706;border-radius:4px;padding:8px 12px;font-size:12px;color:#555;margin-bottom:12px">
        <strong>Ultimo evento:</strong> ${t.last_event} ${t.last_location ? '&mdash; ' + t.last_location : ''} ${t.last_date ? '<span style="font-family:\'Courier New\',monospace;font-size:10px;color:#aaa">' + fmtDate(t.last_date) + '</span>' : ''}
      </div>` : ''}
      ${eventsHtml}
      <div style="margin-top:10px;text-align:right">
        <a href="${t.tracking_url}" target="_blank" style="font-family:'Courier New',monospace;font-size:11px;color:#111;border:1px solid #ddd;border-radius:4px;padding:4px 10px;text-decoration:none;background:#f7f7f7">
          Ver en ${t.carrier||'naviera'} &rarr;
        </a>
      </div>`;

    btn.textContent = 'Actualizar';
    btn.disabled    = false;
    btn.onclick     = () => refreshTracking(shipmentId, btn);

  } catch(err) {
    panel.innerHTML = `<div style="color:#b91c1c;font-size:12px;padding:8px">Error al consultar: ${err.message}</div>`;
    btn.textContent = 'Reintentar';
    btn.disabled    = false;
  }
}

async function refreshTracking(shipmentId, btn) {
  const panel = document.getElementById('track-panel-' + shipmentId);
  if (!panel) return;
  btn.textContent = 'Actualizando...';
  btn.disabled    = true;
  panel.innerHTML = '<div class="loading"><div class="spinner"></div>Actualizando...</div>';

  try {
    const data = await API.trackingRefresh(shipmentId);
    if (!data.ok) throw new Error(data.msg || 'Error');
    // Re-renderizar usando loadShipmentTracking con el botón original
    const fakeBtn = { textContent: '', disabled: false, onclick: null };
    await loadShipmentTracking(shipmentId, fakeBtn);
    btn.textContent = 'Actualizar';
    btn.disabled    = false;
  } catch(err) {
    panel.innerHTML = `<div style="color:#b91c1c;font-size:12px;padding:8px">Error: ${err.message}</div>`;
    btn.textContent = 'Reintentar';
    btn.disabled    = false;
  }
}

// Detectar naviera al escribir número de contenedor
function detectContainerCarrier(value) {
  const hint = document.getElementById('s-carrier-hint');
  if (!hint) return;
  if (!value || value.length < 4) { hint.style.display = 'none'; return; }

  const prefixes = {
    'MSCU':'MSC','MEDU':'MSC','MSDU':'MSC',
    'HLCU':'Hapag-Lloyd','HLXU':'Hapag-Lloyd',
    'CSNU':'COSCO','CBHU':'COSCO','CCLU':'COSCO',
    'MAEU':'Maersk','MSKU':'Maersk','MRKU':'Maersk',
    'CMAU':'CMA CGM','CGMU':'CMA CGM',
    'EISU':'Evergreen','EGHU':'Evergreen',
    'ZIMU':'ZIM','ZCSU':'ZIM',
    'YMLU':'Yang Ming','OOLU':'OOCL'
  };
  const prefix = value.toUpperCase().substring(0, 4);
  const carrier = prefixes[prefix];

  if (carrier) {
    hint.style.display = 'block';
    hint.style.color   = '#16a34a';
    hint.textContent   = '✓ Naviera detectada: ' + carrier;
  } else if (value.length >= 4) {
    hint.style.display = 'block';
    hint.style.color   = '#888';
    hint.textContent   = 'Naviera: no identificada por prefijo';
  }
}
