
const BASE = 'http://localhost:3001/api';

function getToken() { return localStorage.getItem('tf_token'); }
function getUser()  { return JSON.parse(localStorage.getItem('tf_user') || 'null'); }

function authHeaders() {
  return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() };
}

async function api(method, endpoint, body) {
  const res = await fetch(BASE + endpoint, {
    method,
    headers: authHeaders(),
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  if (!data.ok && res.status === 401) {
    localStorage.clear();
    window.location.href = '/login.html';
  }
  return data;
}

const API = {
  // Auth
  register: (body)    => fetch(BASE+'/auth/register', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }).then(r=>r.json()),
  login:    (body)    => fetch(BASE+'/auth/login',    { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }).then(r=>r.json()),
  me:       ()        => api('GET', '/auth/me'),
  updateMe: (body)    => api('PUT', '/auth/me', body),
  password: (body)    => api('PUT', '/auth/password', body),

  // Shipments
  shipments:       ()     => api('GET',    '/shipments'),
  shipment:        (id)   => api('GET',    '/shipments/'+id),
  createShipment:  (body) => api('POST',   '/shipments', body),
  updateShipment:  (id,b) => api('PUT',    '/shipments/'+id, b),
  deleteShipment:  (id)   => api('DELETE', '/shipments/'+id),
  addCost:         (id,b) => api('POST',   '/shipments/'+id+'/costs', b),
  addHold:         (id,b) => api('POST',   '/shipments/'+id+'/holds', b),

  // FDA
  fdaRefusals:  (p) => api('GET', '/fda/refusals'+(p?'?'+new URLSearchParams(p):'')),
  fdaSummary:   ()  => api('GET', '/fda/summary'),
  fdaAlerts:    ()  => api('GET', '/fda/alerts'),
  fdaFirm:      (n) => api('GET', '/fda/firm?name='+encodeURIComponent(n)),
  fdaCharges:   ()  => api('GET', '/fda/charges'),
};

window.API     = API;
window.getUser = getUser;

// Tracking de navieras
API.tracking        = (id)  => api('GET',  '/tracking/' + id);
API.trackingRefresh = (id)  => api('POST', '/tracking/' + id + '/refresh');
API.detectCarrier   = (num) => api('GET',  '/tracking/detect/' + num);
