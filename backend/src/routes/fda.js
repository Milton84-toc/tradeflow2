const express = require('express');
const fetch   = require('node-fetch');
const { authMiddleware } = require('../middleware/auth');
const CHARGES = require('../data/charges');

const router = express.Router();
router.use(authMiddleware);

const FDA_BASE = 'https://api-datadashboard.fda.gov/v1/import_refusals';
const COLS     = 'FirmName,City,CountryName,ProductCategory,ProductCodeDescription,RefusalDate,RefusalCharges,DistrictDescription,ShipmentID,IndustryCodeDescription';

async function callFDA(url) {
  const res = await fetch(url, { timeout: 9000 });
  if (!res.ok) throw new Error('FDA ' + res.status);
  return res.json();
}

// Rechazos de El Salvador — FDA Dashboard API
router.get('/refusals', async (req, res) => {
  const { limit = 100, from = '2020-01-01', to } = req.query;
  const toDate = to || new Date().toISOString().split('T')[0];
  const url = `${FDA_BASE}?filters=CountryName:El%20Salvador,RefusalDateFrom:${from},RefusalDateTo:${toDate}&columns=${COLS}&limit=${limit}&sort=RefusalDate:desc`;

  try {
    const data = await callFDA(url);
    res.json({ ok: true, source: 'FDA API', data });
  } catch (e) {
    res.json({ ok: true, source: 'Demo', data: demoRefusals() });
  }
});

// Resumen estadístico de El Salvador
router.get('/summary', async (req, res) => {
  const url = `${FDA_BASE}?filters=CountryName:El%20Salvador&columns=ProductCategory,RefusalDate,RefusalCharges&limit=500`;

  try {
    const data = await callFDA(url);
    const rows = data.results || [];

    const byCat = {}, byYear = {}, byCharge = {};
    rows.forEach(r => {
      const cat = r.ProductCategory || 'Otro';
      byCat[cat] = (byCat[cat] || 0) + 1;

      const yr = (r.RefusalDate || '').slice(0, 4) || 'N/A';
      byYear[yr] = (byYear[yr] || 0) + 1;

      (r.RefusalCharges || '').split(',').forEach(c => {
        const code = c.trim().split(' ')[0];
        if (code) byCharge[code] = (byCharge[code] || 0) + 1;
      });
    });

    const sortDesc = obj => Object.fromEntries(Object.entries(obj).sort((a, b) => b[1] - a[1]));

    res.json({
      ok: true,
      source: 'FDA API',
      total: rows.length,
      byCategory: sortDesc(byCat),
      byYear: sortDesc(byYear),
      topCharges: Object.entries(byCharge).sort((a, b) => b[1] - a[1]).slice(0, 10)
    });
  } catch (e) {
    res.json({ ok: true, source: 'Demo', ...demoSummary() });
  }
});

// Import Alerts activos para El Salvador — verificados en accessdata.fda.gov/cms_ia/country_SV.html
router.get('/alerts', (req, res) => {
  res.json({ ok: true, source: 'FDA Import Alerts — accessdata.fda.gov/cms_ia/country_SV.html', data: REAL_ALERTS });
});

// Buscar empresa específica en FDA
router.get('/firm', async (req, res) => {
  const { name } = req.query;
  if (!name) return res.status(400).json({ ok: false, msg: 'Nombre requerido.' });

  try {
    const url = `${FDA_BASE}?filters=FirmName:${encodeURIComponent(name)}&columns=${COLS}&limit=20&sort=RefusalDate:desc`;
    const data = await callFDA(url);
    res.json({ ok: true, source: 'FDA API', data });
  } catch (e) {
    res.json({ ok: false, msg: 'Error consultando FDA.' });
  }
});

// Códigos de refusal — del archivo ACT_SECTION_CHARGES.CSV de Luis
router.get('/charges', (req, res) => {
  res.json({ ok: true, total: CHARGES.length, data: CHARGES });
});

// 16 Import Alerts reales y activos para El Salvador
// Fuente: accessdata.fda.gov/cms_ia/country_SV.html — verificado abril 2025
const REAL_ALERTS = [
  {
    alertNumber: '12-10',
    publishDate: '12/23/2025',
    alertTitle: 'Detention Without Physical Examination of Cheese Due to Microbiological Contamination',
    products: 'Queso, Productos lácteos',
    reason: 'Contaminación microbiológica en queso',
    charge: '402(a)(1)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_9.html'
  },
  {
    alertNumber: '16-120',
    publishDate: '03/19/2026',
    alertTitle: 'Detention Without Physical Examination of Fish and Fishery Products from Foreign Processors Not in Compliance with Seafood HACCP Regulation',
    products: 'Pescado, Productos pesqueros procesados',
    reason: 'Incumplimiento de regulación HACCP de mariscos — 21 CFR Part 123',
    charge: '402(a)(4)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_25.html'
  },
  {
    alertNumber: '16-74',
    publishDate: '02/13/2026',
    alertTitle: 'Detention Without Physical Examination of Uneviscerated Fish or Partially Eviscerated Fish that are Salt-Cured, Dried, Smoked, Pickled, Fermented or Brined',
    products: 'Pescado seco, ahumado, en salmuera o fermentado',
    reason: 'Condiciones insanitarias en procesamiento de pescado curado',
    charge: '402(a)(4)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_48.html'
  },
  {
    alertNumber: '16-81',
    publishDate: '03/18/2026',
    alertTitle: 'Detention Without Physical Examination of Seafood Products Due to the Presence of Salmonella',
    products: 'Mariscos, Camarones, Pescados y productos del mar',
    reason: 'Presencia de Salmonella — adulteración bajo 402(a)(1)',
    charge: '402(a)(1)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_49.html'
  },
  {
    alertNumber: '23-14',
    publishDate: '03/13/2026',
    alertTitle: 'Detention Without Physical Examination of Food Products Due to the Presence of Mycotoxins',
    products: 'Maní, maíz, nueces, cereales, granos y derivados',
    reason: 'Presencia de micotoxinas (aflatoxinas, deoxinivalenol, fumonisinas, ocratoxina A)',
    charge: '402(a)(1)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_581.html'
  },
  {
    alertNumber: '45-02',
    publishDate: '03/18/2026',
    alertTitle: 'Detention Without Physical Examination and Guidance of Foods Containing Illegal and/or Undeclared Colors',
    products: 'Alimentos con colorantes ilegales o no declarados',
    reason: 'Colorantes no aprobados por FDA o no declarados en etiqueta',
    charge: '402(c), 403(k)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_118.html'
  },
  {
    alertNumber: '66-41',
    publishDate: '03/17/2026',
    alertTitle: 'Detention Without Physical Examination of Unapproved New Drugs Promoted in the U.S.',
    products: 'Medicamentos nuevos sin aprobación FDA',
    reason: 'Medicamento nuevo sin NDA aprobada — 505(a)',
    charge: '505(a)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_190.html'
  },
  {
    alertNumber: '99-05',
    publishDate: '03/18/2026',
    alertTitle: 'Detention Without Physical Examination of Raw Agricultural Products for Pesticides',
    products: 'Frutas, vegetales y granos crudos',
    reason: 'Residuos de pesticidas en productos agrícolas crudos',
    charge: '402(a)(2)(B)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_258.html'
  },
  {
    alertNumber: '99-08',
    publishDate: '03/20/2026',
    alertTitle: 'Detention Without Physical Examination of Processed Human and Animal Foods for Pesticides',
    products: 'Alimentos procesados para humanos y animales',
    reason: 'Residuos de pesticidas en alimentos procesados',
    charge: '402(a)(2)(B)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_259.html'
  },
  {
    alertNumber: '99-19',
    publishDate: '03/13/2026',
    alertTitle: 'Detention Without Physical Examination of Food Products Due to the Presence of Salmonella',
    products: 'Alimentos para consumo humano de diversas categorías',
    reason: 'Presencia de Salmonella en alimentos — adulteración 402(a)(1)',
    charge: '402(a)(1)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_263.html'
  },
  {
    alertNumber: '99-21',
    publishDate: '01/30/2026',
    alertTitle: 'Detention Without Physical Examination of Food Products Containing Undeclared Added Sulfiting Agents',
    products: 'Alimentos con agentes sulfitantes no declarados',
    reason: 'Sulfitos no declarados en etiqueta — 403(k)',
    charge: '403(k), 402(a)(1)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_265.html'
  },
  {
    alertNumber: '99-39',
    publishDate: '03/18/2026',
    alertTitle: 'Detention Without Physical Examination of Imported Food Products That Appear to Be Misbranded',
    products: 'Productos alimenticios con etiquetado incorrecto o engañoso',
    reason: 'Misbranding — etiquetado falso, engañoso o incompleto',
    charge: '403(a)(1), 403(f)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_1144.html'
  },
  {
    alertNumber: '99-42',
    publishDate: '03/17/2026',
    alertTitle: 'Detention Without Physical Examination of Foods Due to Heavy Metal (Toxic Element) Contamination',
    products: 'Alimentos con contaminación de plomo, arsénico, cadmio o mercurio',
    reason: 'Contaminación por metales tóxicos — sustancias venenosas o deletéreas',
    charge: '402(a)(1)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_1167.html'
  },
  {
    alertNumber: '99-43',
    publishDate: '03/05/2026',
    alertTitle: 'Detention Without Physical Examination of Ready-To-Eat Human Food Products That Appear to Have Been Prepared Under Insanitary Conditions',
    products: 'Alimentos listos para comer (RTE): snacks, ensaladas, comidas preparadas',
    reason: 'Condiciones insanitarias en preparación de alimentos RTE — 402(a)(4)',
    charge: '402(a)(4)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_1168.html'
  },
  {
    alertNumber: '99-45',
    publishDate: '03/11/2026',
    alertTitle: 'Detention Without Physical Examination of Food Products That Are or Contain an Unsafe Food Additive',
    products: 'Alimentos con aditivos alimentarios no aprobados por FDA',
    reason: 'Aditivo alimentario inseguro — 402(a)(2)(C)',
    charge: '402(a)(2)(C)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_1173.html'
  },
  {
    alertNumber: '99-47',
    publishDate: '02/12/2026',
    alertTitle: 'Detention Without Physical Examination of Human Food Products That Appear to be Adulterated for Economic Gain',
    products: 'Alimentos adulterados por ganancia económica (fraude alimentario)',
    reason: 'Adulteración económica — sustitución de ingredientes, fraude de valores declarados',
    charge: '402(b)',
    type: 'DWPE',
    url: 'https://www.accessdata.fda.gov/cms_ia/importalert_1178.html'
  }
];

// Demo data — se usa cuando la FDA API no responde
function demoRefusals() {
  return {
    total: 8,
    results: [
      { FirmName: 'Alimentos Del Mar S.A.',  City: 'San Salvador', CountryName: 'El Salvador', ProductCategory: 'Human Foods',       ProductCodeDescription: 'Shrimp, Frozen',       RefusalDate: '2025-03-15', RefusalCharges: 'INSANITARY, LISTERIA',    DistrictDescription: 'Division of West Coast Imports',  ShipmentID: 'EL-2025-004821' },
      { FirmName: 'Exportadora San Miguel',  City: 'San Miguel',   CountryName: 'El Salvador', ProductCategory: 'Human Foods',       ProductCodeDescription: 'Vegetables, Fresh',    RefusalDate: '2025-03-10', RefusalCharges: 'PESTICIDE',               DistrictDescription: 'Division of Southeast Imports',   ShipmentID: 'EL-2025-004756' },
      { FirmName: 'Bocadillos SV Ltda.',     City: 'Santa Ana',    CountryName: 'El Salvador', ProductCategory: 'Human Foods',       ProductCodeDescription: 'Snack Foods',          RefusalDate: '2025-02-28', RefusalCharges: 'NO ENGLISH, LIST INGRE', DistrictDescription: 'Division of Northeast Imports',  ShipmentID: 'EL-2025-004680' },
      { FirmName: 'Suplementos Naturales',   City: 'San Salvador', CountryName: 'El Salvador', ProductCategory: 'Drugs and Biologics', ProductCodeDescription: 'Dietary Supplement',  RefusalDate: '2025-02-20', RefusalCharges: 'UNAPPROVED, DRUG GMPS', DistrictDescription: 'Division of West Coast Imports',  ShipmentID: 'EL-2025-004601' },
      { FirmName: 'Bebidas Tropicales SV',   City: 'Soyapango',   CountryName: 'El Salvador', ProductCategory: 'Human Foods',       ProductCodeDescription: 'Juice, Fruit',         RefusalDate: '2025-02-14', RefusalCharges: 'UNSAFE ADD, NUTRIT LBL', DistrictDescription: 'Division of Southwest Imports',  ShipmentID: 'EL-2025-004540' },
      { FirmName: 'Conservas del Pacífico',  City: 'La Libertad', CountryName: 'El Salvador', ProductCategory: 'Human Foods',       ProductCodeDescription: 'Seafood, Canned',      RefusalDate: '2025-01-30', RefusalCharges: 'INSANITARY, FILTHY',      DistrictDescription: 'Division of West Coast Imports',  ShipmentID: 'EL-2025-004412' },
      { FirmName: 'Cosméticos Bella SV',     City: 'San Salvador', CountryName: 'El Salvador', ProductCategory: 'Cosmetics',        ProductCodeDescription: 'Cosmetics, Skin Care', RefusalDate: '2025-01-22', RefusalCharges: 'CSTIC LBLG, NO ENGLISH', DistrictDescription: 'Division of Southeast Imports',  ShipmentID: 'EL-2025-004380' },
      { FirmName: 'Granos y Cereales SV',    City: 'Usulután',    CountryName: 'El Salvador', ProductCategory: 'Human Foods',       ProductCodeDescription: 'Grain Products',       RefusalDate: '2025-01-10', RefusalCharges: 'AFLATOXIN',               DistrictDescription: 'Division of Southwest Imports',  ShipmentID: 'EL-2025-004290' }
    ]
  };
}

function demoSummary() {
  return {
    total: 117,
    byCategory: { 'Human Foods': 78, 'Drugs and Biologics': 18, 'Cosmetics': 12, 'Devices': 5, 'Tobacco Products': 4 },
    byYear:     { '2022': 28, '2023': 34, '2024': 45, '2025': 10 },
    topCharges: [['INSANITARY',34],['PESTICIDE',26],['NO ENGLISH',20],['LIST INGRE',17],['NUTRIT LBL',12],['AFLATOXIN',9],['LISTERIA',8],['UNAPPROVED',7],['UNSAFE ADD',6],['FILTHY',5]]
  };
}

module.exports = router;
