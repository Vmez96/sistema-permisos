const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { cargarProyecto } = require('./gas-mock');

const SRC = path.join(__dirname, '..', 'src');
const PROPS = { ALLOWED_DOMAIN: 'empresa.test', SUPERADMIN_EMAIL: 'ti@empresa.test', ADMIN_EMAIL: 'gh@empresa.test' };

// Hoja simulada con dos solicitudes.
function hojaSimulada() {
  const headers = ['ID', 'ESTADO', 'EMAIL_APROBADOR', 'FECHA DE APROBACION', 'FIRMA_APROBADOR', 'MOTIVO_RECHAZO',
    'DIRECCION DE CORREO ELECTRONICO', 'NOMBRE DEL EMPLEADO', 'NUMERO DE IDENTIFICACION'];
  const filas = [headers,
    ['P1', 'Pendiente', 'jefe@empresa.test', '', '', '', 'ana@empresa.test', 'Ana', '1000001'],
    ['P2', 'Aprobado', 'jefe@empresa.test', '', '', '', 'luis@empresa.test', 'Luis', '1000002']];
  const hoja = {
    filas,
    getLastRow: () => filas.length,
    getLastColumn: () => headers.length,
    getDataRange: () => ({ getValues: () => filas.map(r => r.slice()) }),
    getRange: (r, c, nr, nc) => ({
      getValue: () => filas[r - 1][c - 1],
      setValue: v => { filas[r - 1][c - 1] = v; },
      getValues: () => (nr ? filas.slice(r - 1, r - 1 + nr) : [filas[r - 1]]).map(x => x.slice(c - 1, c - 1 + (nc || headers.length))),
    }),
    appendRow: r => filas.push(r),
  };
  return hoja;
}

function cargar(activeUser) {
  const hoja = hojaSimulada();
  const auditoria = { filas: [], appendRow(r) { this.filas.push(r); } };
  const creados = [];
  const ctx = cargarProyecto(SRC, {
    activeUser,
    props: Object.assign({ SIGNATURE_FOLDER_ID: 'carpeta' }, PROPS),
    extra: {
      SpreadsheetApp: {
        getActiveSpreadsheet: () => ({ getSheetByName: n => (n === 'Auditoria' || /audit/i.test(n) ? auditoria : hoja), insertSheet: () => auditoria }),
        flush() {},
      },
      DriveApp: { getFolderById: () => ({ createFile: b => { creados.push(b); return { getUrl: () => 'https://drive.test/f' }; } }) },
      Utilities: {
        base64Decode: s => Buffer.from(s, 'base64'),
        newBlob: (data, mime, name) => ({ data, mime, name }),
        formatDate: () => '2026-01-01 00:00:00',
      },
    },
  });
  return { ctx, hoja, auditoria, creados };
}

const firma = { method: 'draw', data: Buffer.from('png').toString('base64') };

test('PWA: la cédula sola no basta, debe coincidir con el correo de la sesión', () => {
  const { ctx } = cargar('intruso@empresa.test');
  assert.deepEqual(JSON.parse(ctx.obtenerPermisosPWA('1000001')), []);
});

test('PWA: el titular ve solo sus solicitudes', () => {
  const { ctx } = cargar('ana@empresa.test');
  const r = JSON.parse(ctx.obtenerPermisosPWA('1000001'));
  assert.equal(r.length, 1);
  assert.equal(r[0].id, 'P1');
});

test('PWA: cédula con formato inválido se rechaza', () => {
  const { ctx } = cargar('ana@empresa.test');
  assert.deepEqual(JSON.parse(ctx.obtenerPermisosPWA("1' OR '1'='1")), []);
});

test('aprobar: otro usuario del dominio no puede aprobar', () => {
  const { ctx, hoja } = cargar('otro@empresa.test');
  assert.throws(() => ctx.aprobarSolicitud('P1', firma), /No estás autorizado/);
  assert.equal(hoja.filas[1][1], 'Pendiente');
});

test('aprobar: el aprobador asignado aprueba y queda auditoría del servidor', () => {
  const { ctx, hoja, auditoria } = cargar('jefe@empresa.test');
  ctx.aprobarSolicitud('P1', firma);
  assert.equal(hoja.filas[1][1], 'Aprobado');
  assert.equal(auditoria.filas.at(-1)[1], 'jefe@empresa.test');
});

test('aprobar: no se puede decidir dos veces', () => {
  const { ctx } = cargar('jefe@empresa.test');
  assert.throws(() => ctx.aprobarSolicitud('P2', firma), /ya fue gestionada/);
});

test('aprobar: firma con tipo no permitido se rechaza', () => {
  const { ctx } = cargar('jefe@empresa.test');
  assert.throws(() => ctx.aprobarSolicitud('P1', { method: 'upload', mimeType: 'text/html', data: 'AAAA' }), /PNG o JPG/);
});

test('rechazar: exige motivo y aprobador; admin puede', () => {
  const a = cargar('jefe@empresa.test');
  assert.throws(() => a.ctx.rechazarSolicitud('P1', '  '), /obligatorio/);
  const b = cargar('otro@empresa.test');
  assert.throws(() => b.ctx.rechazarSolicitud('P1', 'x'), /No estás autorizado/);
  const c = cargar('gh@empresa.test');
  c.ctx.rechazarSolicitud('P1', 'Sin soporte');
  assert.equal(c.hoja.filas[1][1], 'Rechazado');
});

test('sin sesión o fuera del dominio no hay rol', () => {
  assert.throws(() => cargar('').ctx.obtenerRolParaFrontend(), /iniciar sesión/);
  assert.throws(() => cargar('x@gmail.com').ctx.obtenerRolParaFrontend(), /no autorizada/);
  assert.equal(cargar('ti@empresa.test').ctx.obtenerRolParaFrontend().rol, 'Admin');
});

test('la auditoría ya no se puede escribir desde el cliente', () => {
  const { ctx } = cargar('jefe@empresa.test');
  assert.equal(typeof ctx.registrarAuditoria, 'undefined');
});

test('handlers de triggers y mantenimiento rechazan usuarios normales', () => {
  const { ctx } = cargar('jefe@empresa.test');
  assert.throws(() => ctx.onFormSubmit({}), /no permitida/);
  assert.throws(() => ctx.enviarReporteSemanal(), /no permitida/);
  assert.throws(() => ctx.instalarSistemaArchivos(), /administrador/);
  assert.throws(() => ctx.guardarURLProduccion('https://evil.test'), /administrador/);
});

test('helpers internos no quedan expuestos', () => {
  const { ctx } = cargar('jefe@empresa.test');
  for (const n of ['enviarCorreoNotificacion', 'guardarSolicitudEnHoja', 'organizarPDFPermiso', 'compartirPDFConSolicitante', 'obtenerInfoVerificada', 'enviarReporte']) {
    assert.equal(typeof ctx[n], 'undefined', n);
  }
});
