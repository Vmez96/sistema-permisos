// =================================================================
// CONFIGURACIÓN Y CONTROL DE ACCESO
// =================================================================
// IDs, correos y URL se leen de Propiedades del script (Configuración del proyecto):
//   SUPERADMIN_EMAIL, ADMIN_EMAIL     Correos con rol Admin
//   EMAIL_ALIAS                       Alias "from" verificado en Gmail para notificaciones
//   REPORT_EMAIL, REPORT_TEST_EMAIL   Destino del reporte semanal y de pruebas
//   SIGNATURE_FOLDER_ID               Carpeta de firmas de aprobadores
//   PDF_FOLDER_ID                     Carpeta PDF legacy
//   ROOT_FOLDER_ID, SUPPORTS_FOLDER_ID, SIGNED_FOLDER_ID, LEGACY_FORM_FOLDER_ID
//   WEBAPP_URL                        URL /exec del despliegue
//   ALLOWED_DOMAIN                    Dominio de Workspace (p. ej. empresa.test)
//   GOOGLE_CHAT_WEBHOOK_URL           Webhook para recordatorios

function prop_(clave) {
  return PropertiesService.getScriptProperties().getProperty(clave) || '';
}

function propRequerida_(clave) {
  const valor = prop_(clave);
  if (!valor) throw new Error('Falta la propiedad del script ' + clave + '.');
  return valor;
}

/** Correo de la sesión; con acceso DOMAIN Apps Script lo entrega para cuentas del dominio. */
function emailSesion_() {
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  if (!email) throw new Error('Debes iniciar sesión con tu cuenta corporativa.');
  const dominio = prop_('ALLOWED_DOMAIN').trim().toLowerCase();
  if (dominio && !email.endsWith('@' + dominio)) throw new Error('Cuenta no autorizada.');
  return email;
}

function esAdmin_(email) {
  const admins = [prop_('SUPERADMIN_EMAIL'), prop_('ADMIN_EMAIL')]
    .map(e => String(e).trim().toLowerCase()).filter(Boolean);
  return admins.includes(String(email || '').toLowerCase());
}

function escaparHtml_(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const MIME_FIRMA_PERMITIDOS_ = ['image/png', 'image/jpeg'];
const MAX_FIRMA_BYTES_ = 5 * 1024 * 1024;

/** Valida la firma enviada por el aprobador antes de guardarla en Drive. */
function validarFirmaAprobacion_(approvalData) {
  if (!approvalData || typeof approvalData !== 'object') throw new Error('Datos de aprobación no válidos.');
  const datos = String(approvalData.data || '');
  if (!datos || !/^[A-Za-z0-9+/=]+$/.test(datos)) throw new Error('Firma no válida.');
  if (datos.length * 0.75 > MAX_FIRMA_BYTES_) throw new Error('La firma excede 5 MB.');
  if (approvalData.method === 'draw') return { datos: datos, mimeType: 'image/png', extension: 'png' };
  if (approvalData.method === 'upload') {
    const mime = String(approvalData.mimeType || '').toLowerCase().replace('image/jpg', 'image/jpeg');
    if (!MIME_FIRMA_PERMITIDOS_.includes(mime)) throw new Error('Solo se aceptan firmas PNG o JPG.');
    return { datos: datos, mimeType: mime, extension: mime === 'image/png' ? 'png' : 'jpg' };
  }
  throw new Error('Método de aprobación no válido.');
}

/** Funciones de mantenimiento: solo SUPERADMIN_EMAIL o ADMIN_EMAIL. */
function exigirAdmin_() {
  const email = emailSesion_();
  if (!esAdmin_(email) && !esPropietario_(email)) throw new Error('Solo un administrador puede ejecutar esta función.');
}

function esPropietario_(email) {
  const propietario = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  return propietario !== '' && String(email || '').toLowerCase() === propietario;
}

/**
 * Handlers de triggers (formulario, recordatorios, reporte semanal). Son funciones globales,
 * así que google.script.run podría llamarlas: solo se permiten cuando corre el propietario.
 */
function exigirEjecucionInterna_() {
  const activo = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!esPropietario_(activo)) throw new Error('Ejecución no permitida.');
}
