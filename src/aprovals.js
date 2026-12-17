/**
 * @OnlyCurrentDoc
 */

// =================================================================
// CONFIGURACIÓN GLOBAL UNIFICADA
// =================================================================
const CONFIG_PERMISOS = {
  SHEET_NAME: 'APROBACIONES',
  CONFIG_SHEET_NAME: 'Configuracion',
  DB_SHEET_NAME: 'DB',
  AUDIT_SHEET_NAME: 'Auditoria',
  // Correos e IDs en Propiedades del script (ver Seguridad.js)
  SUPERADMIN_EMAIL: PropertiesService.getScriptProperties().getProperty('SUPERADMIN_EMAIL') || '',
  ADMIN_EMAIL: PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || '',
  SIGNATURE_FOLDER_ID: PropertiesService.getScriptProperties().getProperty('SIGNATURE_FOLDER_ID') || '',
  PDF_FOLDER_ID: PropertiesService.getScriptProperties().getProperty('PDF_FOLDER_ID') || '',
  PDF_TEMPLATE_NAME: 'PlantillaPermiso',
  EMAIL_ALIAS: PropertiesService.getScriptProperties().getProperty('EMAIL_ALIAS') || ''
};

// =================================================================
// FUNCIONES PARA LA APLICACIÓN WEB (REACT)
// =================================================================

function obtenerRolParaFrontend() {
    const email = emailSesion_();
    return {
        email: email,
        nombre: email.split('@')[0],
        rol: esAdmin_(email) ? "Admin" : "Aprobador"
    };
}

/** Sin correo de sesión no hay rol: evita que filas con aprobador vacío queden visibles. */
function obtenerDatosUsuario_() {
    const email = emailSesion_();
    return { email, rol: esAdmin_(email) ? "Admin" : "Aprobador" };
}

// REEMPLAZAR/AGREGAR en aprovals.js
function doGet(e) {
  console.log('doGet ejecutado con parámetros:', e?.parameter);
  
  // Si viene PWA, cargar la PWA con configuración específica
  if (e && e.parameter && e.parameter.pwa === 'true') {
    console.log('Sirviendo PWA con método Inline Embedding');
    return HtmlService.createHtmlOutputFromFile('index-pwa')
      .setTitle("Mis Permisos")
      .setSandboxMode(HtmlService.SandboxMode.IFRAME)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  }
  
  // Por defecto cargar sistema de administradores
  console.log('Sirviendo sistema de administradores');
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle("Gestión de Permisos")
    .setSandboxMode(HtmlService.SandboxMode.IFRAME)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}



function obtenerPendientesPorJefe() {
  try {
    const { email: emailUsuario, rol } = obtenerDatosUsuario_();
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
    if (!hoja) return JSON.stringify([]);
    
    const data = hoja.getDataRange().getDisplayValues(); 
    const headers = data.shift();
    const idx = {};
    headers.forEach((header, i) => { idx[header.trim()] = i; });

    const pendientesFiltrados = data.filter(row => {
      const estado = String(row[idx['ESTADO']] || '').trim().toLowerCase();
      if (estado !== 'pendiente') return false;
      
      if (rol === 'Admin') {
          return true; // El Admin ve todo lo pendiente.
      } else { // Rol 'Aprobador'
          return String(row[idx['EMAIL_APROBADOR']] || '').trim().toLowerCase() === emailUsuario;
      }
    });

    const resultadoFinal = pendientesFiltrados.map(row => {
        const nombreColumnaDuracion = 'DURACION_PERMISO'; 
        return {
            id: row[idx['ID']],
            nombreEmpleado: row[idx['NOMBRE DEL EMPLEADO']],
            fechaPermiso: row[idx['FECHA DEL PERMISO']],
            motivo: row[idx['MOTIVO']],
            cargo: row[idx['CARGO']],
            area: row[idx['AREA']],
            horaSalida: row[idx['HORA DE SALIDA']],
            horaEntrada: row[idx['HORA DE ENTRADA']],
            duracionMinutos: row[idx[nombreColumnaDuracion]], 
            soportesAdjuntados: row[idx['SOPORTES ADJUNTADOS']]
        };
    });
    
    return JSON.stringify(resultadoFinal);

  } catch (e) {
    Logger.log(`Error en obtenerPendientesPorJefe: ${e.message}`);
    return JSON.stringify([]);
  }
}


function obtenerDatosDashboard(startDateStr, endDateStr) {
  try {
    const { email: emailUsuario, rol } = obtenerDatosUsuario_();
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
    if (!hoja) return {};

    const data = hoja.getDataRange().getValues();
    const headers = data.shift();
    const idx = {};
    headers.forEach((header, i) => { idx[header.trim()] = i; });

    let dataFiltradaPorJefe;
    if (rol === 'Admin') {
        dataFiltradaPorJefe = data; // Admin ve todos los datos
    } else { // Rol 'Aprobador'
        dataFiltradaPorJefe = data.filter(row => String(row[idx['EMAIL_APROBADOR']]).trim().toLowerCase() === emailUsuario);
    }
    
    const startDate = startDateStr ? new Date(startDateStr) : null;
    const endDate = endDateStr ? new Date(endDateStr) : null;

    if(startDate) startDate.setHours(0, 0, 0, 0);
    if(endDate) endDate.setHours(23, 59, 59, 999);

    const dataFiltradaFinal = dataFiltradaPorJefe.filter(row => {
      const fechaPermiso = new Date(row[idx['FECHA DEL PERMISO']]);
      if (!startDate || !endDate) return true;
      return fechaPermiso >= startDate && fechaPermiso <= endDate;
    });
    
    const stats = { 
      totalPermisos: 0, 
      areaCount: {}, 
      motivoCount: {}, 
      monthData: new Array(12).fill(0) 
    };
    
    dataFiltradaFinal.forEach(row => {
      const area = row[idx['AREA']], 
            motivo = row[idx['MOTIVO']], 
            fecha = new Date(row[idx['FECHA DEL PERMISO']]);

      if (area) { stats.areaCount[area] = (stats.areaCount[area] || 0) + 1; }
      if (motivo) { stats.motivoCount[motivo] = (stats.motivoCount[motivo] || 0) + 1; }
      if (fecha && fecha.getMonth) {
        stats.monthData[fecha.getMonth()]++;
      }
      stats.totalPermisos++;
    });

    stats.monthLabels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

    return stats;
  } catch (e) {
    Logger.log(`Error en obtenerDatosDashboard: ${e.message}`);
    return {};
  }
}

function obtenerHistorialPorJefe(page = 1, pageSize = 20, filters = {}) {
    const { email: emailUsuario, rol } = obtenerDatosUsuario_();
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
    const data = hoja.getDataRange().getValues();
    const headers = data.shift();
    const idx = {};
    headers.forEach((header, i) => { idx[header.trim()] = i; });
    
    const historialCompleto = data.filter(row => {
        const estado = String(row[idx['ESTADO']] || '').trim();
        const gestionado = estado === 'Aprobado' || estado === 'Rechazado';
        if (!gestionado) return false;

        if (rol === 'Admin') {
            return true; // Admin ve todo el historial
        } else { // Rol 'Aprobador'
            return String(row[idx['EMAIL_APROBADOR']]).trim().toLowerCase() === emailUsuario;
        }
    });

    // El resto de la función de filtrado y paginación sigue igual...
    const filtrado = historialCompleto.filter(row => {
        const searchTerm = (filters.searchTerm || '').toLowerCase();
        const status = (filters.status || 'todos').toLowerCase();
        const matchSearch = searchTerm === '' || 
                              String(row[idx['ID']]).toLowerCase().includes(searchTerm) || 
                              String(row[idx['NOMBRE DEL EMPLEADO']]).toLowerCase().includes(searchTerm);
        const matchStatus = status === 'todos' || String(row[idx['ESTADO']]).toLowerCase() === status;
        return matchSearch && matchStatus;
    });

    const totalRecords = filtrado.length;
    const startIndex = (page - 1) * pageSize;
    const pageData = filtrado.slice(startIndex, startIndex + pageSize);

    const records = pageData.map(row => ({
        id: row[idx['ID']],
        nombreEmpleado: row[idx['NOMBRE DEL EMPLEADO']],
        fechaPermiso: new Date(row[idx['FECHA DEL PERMISO']]).toLocaleDateString('es-CO'),
        estado: row[idx['ESTADO']],
        fechaAprobacion: row[idx['FECHA DE APROBACION']] ? new Date(row[idx['FECHA DE APROBACION']]).toLocaleDateString('es-CO') : 'N/A'
    }));

    return { records, totalRecords };
}

/**
 * Bloquea, valida actor y estado, y devuelve la fila. Lanza error si no procede.
 * Solo el aprobador asignado o un Admin puede decidir, y solo sobre solicitudes Pendientes.
 */
function validarDecision_(hoja, id) {
    const email = emailSesion_();
    const fila = encontrarFilaPorId_(id, hoja);
    if (fila === -1) throw new Error("ID no encontrado.");
    const estado = String(hoja.getRange(fila, encontrarColumnaPorNombre_('ESTADO', hoja)).getValue()).trim().toLowerCase();
    if (estado !== 'pendiente') throw new Error("La solicitud ya fue gestionada.");
    const aprobador = String(hoja.getRange(fila, encontrarColumnaPorNombre_('EMAIL_APROBADOR', hoja)).getValue()).trim().toLowerCase();
    if (!esAdmin_(email) && aprobador !== email) throw new Error("No estás autorizado para gestionar esta solicitud.");
    return { fila, email };
}

function aprobarSolicitud(id, approvalData) {
    const firma = validarFirmaAprobacion_(approvalData);
    const idLimpio = String(id || '').trim();
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
        const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
        const { fila, email } = validarDecision_(hoja, idLimpio);

        const folder = DriveApp.getFolderById(propRequerida_('SIGNATURE_FOLDER_ID'));
        const nombreArchivo = `firma_${idLimpio.replace(/[^A-Za-z0-9_-]/g, '')}.${firma.extension}`;
        const blob = Utilities.newBlob(Utilities.base64Decode(firma.datos), firma.mimeType, nombreArchivo);
        const file = folder.createFile(blob);

        hoja.getRange(fila, encontrarColumnaPorNombre_('ESTADO', hoja)).setValue('Aprobado');
        hoja.getRange(fila, encontrarColumnaPorNombre_('FECHA DE APROBACION', hoja)).setValue(new Date());
        hoja.getRange(fila, encontrarColumnaPorNombre_('FIRMA_APROBADOR', hoja)).setValue(file.getUrl());
        SpreadsheetApp.flush();
        registrarAuditoria_('APROBADO', idLimpio, email, { method: approvalData.method });
        return { success: true };
    } finally {
        lock.releaseLock();
    }
}

function rechazarSolicitud(id, motivo, sugerencias) {
    const idLimpio = String(id || '').trim();
    const motivoLimpio = String(motivo || '').trim().slice(0, 1000);
    if (!motivoLimpio) throw new Error("El motivo del rechazo es obligatorio.");
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    let notificacion;
    try {
        const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
        const { fila, email } = validarDecision_(hoja, idLimpio);
        const fecha = new Date();
        hoja.getRange(fila, encontrarColumnaPorNombre_('ESTADO', hoja)).setValue('Rechazado');
        hoja.getRange(fila, encontrarColumnaPorNombre_('FECHA DE APROBACION', hoja)).setValue(fecha);
        hoja.getRange(fila, encontrarColumnaPorNombre_('MOTIVO_RECHAZO', hoja)).setValue(motivoLimpio);
        SpreadsheetApp.flush();
        registrarAuditoria_('RECHAZADO', idLimpio, email, { motivo: motivoLimpio, sugerencias: String(sugerencias || '').slice(0, 1000) });
        notificacion = {
            correo: hoja.getRange(fila, encontrarColumnaPorNombre_('DIRECCION DE CORREO ELECTRONICO', hoja)).getValue(),
            nombre: hoja.getRange(fila, encontrarColumnaPorNombre_('NOMBRE DEL EMPLEADO', hoja)).getValue(),
            fecha: Utilities.formatDate(fecha, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss")
        };
    } finally {
        lock.releaseLock();
    }
    // El correo va fuera del lock: si falla, el rechazo ya quedó guardado y auditado.
    enviarCorreoNotificacion_(notificacion.correo, notificacion.nombre, idLimpio, motivoLimpio, 'Rechazado', notificacion.fecha);
    return { success: true };
}

/** Auditoría solo del lado del servidor; el cliente ya no puede escribir entradas. */
function registrarAuditoria_(accion, idPermiso, usuario, detalles = {}) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let hojaAuditoria = ss.getSheetByName(CONFIG_PERMISOS.AUDIT_SHEET_NAME);
    if (!hojaAuditoria) {
      hojaAuditoria = ss.insertSheet(CONFIG_PERMISOS.AUDIT_SHEET_NAME);
      hojaAuditoria.appendRow(['Fecha', 'Usuario', 'Acción', 'ID permiso', 'Detalles']);
    }
    hojaAuditoria.appendRow([ new Date(), usuario, accion, idPermiso, JSON.stringify(detalles) ]);
  } catch (e) {
    Logger.log(`Fallo al registrar auditoría para el ID ${idPermiso}: ${e.message}`);
  }
}

function enviarCorreoNotificacion_(correo, nombre, id, motivo, estado, fecha) {
  try {
    if (!correo) return;
    const asunto = `Notificación de permiso no aprobado: ${nombre}`;
    const cuerpo = `
      Estimado(a) ${nombre},

      Tu solicitud con ID ${id} ha sido ${estado.toLowerCase()}.

      ${estado === 'Rechazado' ? `Motivo del rechazo: ${motivo}\n` : ''}
      Fecha: ${fecha}

      Si tienes alguna pregunta, contacta a tu jefe inmediato o al área correspondiente.

      Saludos cordiales,
      Recursos Humanos.

      Esta dirección es solo para notificaciones; las respuestas no se revisan.
    `;
    const opciones = {};
    if (CONFIG_PERMISOS.EMAIL_ALIAS) opciones.from = CONFIG_PERMISOS.EMAIL_ALIAS;
    GmailApp.sendEmail(correo, asunto, cuerpo, opciones);
  } catch (error) {
    Logger.log("Error al enviar el correo: " + error.message);
  }
}

function verificarYEnviarNotificaciones() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
  if (!hoja) {
    Logger.log('❌ Hoja APROBACIONES no encontrada');
    return;
  }
  
  const data = hoja.getDataRange().getValues();
  const headers = data.shift();
  const idx = {};
  headers.forEach((h, i) => idx[h.trim()] = i);

  // Validar columnas requeridas
  const columnasRequeridas = [
    'NOMBRE DEL EMPLEADO', 'NUMERO DE IDENTIFICACION', 'CARGO', 'AREA',
    'FECHA DEL PERMISO', 'HORA DE SALIDA', 'HORA DE ENTRADA', 'MOTIVO',
    'ANEXA SOPORTE', 'ID', 'NOMINA', 'APROBADOR', 'FECHA DE APROBACION',
    'DURACION_PERMISO', 'FIRMA_APROBADOR', 'ESTADO', 'NOTIFICADO', 'URL_PDF'
  ];
  
  const columnasFaltantes = columnasRequeridas.filter(col => idx[col] === undefined);
  if (columnasFaltantes.length > 0) {
    Logger.log(`❌ Columnas faltantes: ${columnasFaltantes.join(', ')}`);
    return;
  }

  const filasParaProcesar = data.map((fila, i) => ({ fila, index: i }))
    .filter(({ fila }) => 
      String(fila[idx['ESTADO']]).toLowerCase() === 'aprobado' && 
      fila[idx['NOTIFICADO']] !== 'Sí'
    );

  if (filasParaProcesar.length === 0) {
    Logger.log('ℹ️ No hay permisos aprobados pendientes de notificar');
    return;
  }

  Logger.log('╔═══════════════════════════════════════════════════════════╗');
  Logger.log(`║  Procesando ${filasParaProcesar.length} permisos aprobados`);
  Logger.log('╚═══════════════════════════════════════════════════════════╝\n');

  let exitosos = 0;
  let errores = 0;

  filasParaProcesar.forEach(({ fila, index }) => {
    const filaReal = index + 2;
    
    try {
      const nombreEmpleado = fila[idx['NOMBRE DEL EMPLEADO']];
      Logger.log(`\n📝 [${exitosos + errores + 1}/${filasParaProcesar.length}] ${nombreEmpleado} (Fila ${filaReal})`);
      
      // ============================================================
      // CREAR TEMPLATE CON TODOS LOS DATOS
      // ============================================================
      const template = HtmlService.createTemplateFromFile(CONFIG_PERMISOS.PDF_TEMPLATE_NAME);
      
      // Datos básicos del empleado
      template.nombreEmpleado = nombreEmpleado;
      template.numeroIdentificacion = fila[idx['NUMERO DE IDENTIFICACION']] || '';
      template.cargo = fila[idx['CARGO']] || '';
      template.area = fila[idx['AREA']] || '';
      
      // Datos del permiso
      
const fechaPermiso = fila[idx['FECHA DEL PERMISO']];
template.fechaPermiso = fechaPermiso ? new Date(fechaPermiso).toLocaleDateString('es-CO') : '';

// ✅ CORRECCIÓN OPCIÓN 1: Extraer horas/minutos directamente SIN conversión de zona horaria
const horaSalidaRaw = fila[idx['HORA DE SALIDA']];
if (horaSalidaRaw && typeof horaSalidaRaw === 'object' && horaSalidaRaw instanceof Date) {
  template.horaSalida = String(horaSalidaRaw.getHours()).padStart(2, '0') + ':' + 
                        String(horaSalidaRaw.getMinutes()).padStart(2, '0');
} else {
  template.horaSalida = horaSalidaRaw ? String(horaSalidaRaw) : '';
}

const horaEntradaRaw = fila[idx['HORA DE ENTRADA']];
if (horaEntradaRaw && typeof horaEntradaRaw === 'object' && horaEntradaRaw instanceof Date) {
  template.horaEntrada = String(horaEntradaRaw.getHours()).padStart(2, '0') + ':' + 
                         String(horaEntradaRaw.getMinutes()).padStart(2, '0');
} else {
  template.horaEntrada = horaEntradaRaw ? String(horaEntradaRaw) : '';
}

template.anexaSoporte = fila[idx['ANEXA SOPORTE']] || '';

      
      // Nuevos campos mapeados
      template.idPermiso = fila[idx['ID']] || '---';
      template.empresa = fila[idx['NOMINA']] || ''; // NOMINA es la empresa
      template.motivo = fila[idx['MOTIVO']] || ''; // MOTIVO es el tipo de permiso
      template.nombreAprobador = fila[idx['APROBADOR']] || '';
      template.duracionMinutos = fila[idx['DURACION_PERMISO']] || '0';
      
      // Formatear fecha de aprobación
      const fechaAprobRaw = fila[idx['FECHA DE APROBACION']];
      template.fechaAprobacion = fechaAprobRaw ? new Date(fechaAprobRaw).toLocaleDateString('es-CO') : '';

      // ============================================================
      // PROCESAMIENTO DE FIRMA
      // ============================================================
      let firmaHtml = '<p class="firma-placeholder">Sin firma</p>';
      const urlFirmaJefe = fila[idx['FIRMA_APROBADOR']];
      
      if (urlFirmaJefe && String(urlFirmaJefe).trim() !== '') {
        try {
          Logger.log(`   🖊️  Procesando firma...`);
          
          let fileId = null;
          const urlStr = String(urlFirmaJefe).trim();
          
          // Extraer ID del archivo de Drive
          let match = urlStr.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
          if (match) fileId = match[1];
          
          if (!fileId) {
            match = urlStr.match(/[?&]id=([a-zA-Z0-9_-]+)/);
            if (match) fileId = match[1];
          }
          
          if (!fileId) {
            match = urlStr.match(/open\?id=([a-zA-Z0-9_-]+)/);
            if (match) fileId = match[1];
          }
          
          if (!fileId && /^[a-zA-Z0-9_-]{25,}$/.test(urlStr)) {
            fileId = urlStr;
          }
          
          if (fileId) {
            const file = DriveApp.getFileById(fileId);
            const imageBlob = file.getBlob();
            const base64Image = Utilities.base64Encode(imageBlob.getBytes());
            
            firmaHtml = `<img src="data:image/png;base64,${base64Image}" style="max-width: 200px; max-height: 55px; height: auto;" alt="Firma" />`;
            
            Logger.log(`   ✅ Firma cargada: ${file.getName()}`);
          } else {
            Logger.log(`   ⚠️  No se pudo extraer ID de la URL`);
          }
          
        } catch (errorFirma) {
          Logger.log(`   ❌ Error cargando firma: ${errorFirma.message}`);
        }
      } else {
        Logger.log(`   ℹ️  Sin firma adjunta`);
      }
      
      template.firmaJefeHtml = firmaHtml;
      
      // ============================================================
      // GENERAR PDF
      // ============================================================
      Logger.log(`   📄 Generando PDF...`);
      
      const htmlOutput = template.evaluate();
      const htmlContent = htmlOutput.getContent();
      
      // Crear blob temporal (se renombrará en organizarPDFPermiso_)
      const pdfBlob = Utilities.newBlob(htmlContent, 'text/html', 'temp.pdf')
                              .getAs(MimeType.PDF);
      
      // ============================================================
      // ORGANIZAR PDF EN ESTRUCTURA DE CARPETAS
      // ============================================================
      Logger.log(`   📁 Organizando en carpetas...`);
      
      const pdfOrganizado = organizarPDFPermiso_(
        fila[idx['NUMERO DE IDENTIFICACION']],
        fila[idx['NOMBRE DEL EMPLEADO']],
        fila[idx['FECHA DEL PERMISO']],
        fila[idx['MOTIVO']],
        fila[idx['ID']],
        pdfBlob,
        idx['DIRECCION DE CORREO ELECTRONICO'] !== undefined ? fila[idx['DIRECCION DE CORREO ELECTRONICO']] : ''
      );
      
      Logger.log(`   ✓ Archivo: ${pdfOrganizado.nombre}`);
      Logger.log(`   ✓ Ruta: ${pdfOrganizado.carpetaPath}`);
      
      // ============================================================
      // ACTUALIZAR HOJA
      // ============================================================
      hoja.getRange(filaReal, encontrarColumnaPorNombre_('URL_PDF', hoja)).setValue(pdfOrganizado.url);
      hoja.getRange(filaReal, encontrarColumnaPorNombre_('NOTIFICADO', hoja)).setValue('Sí');
      
      Logger.log(`   ✅ Completado\n`);
      exitosos++;

    } catch (error) {
      Logger.log(`   ❌ Error: ${error.message}`);
      Logger.log(`   Stack: ${error.stack}\n`);
      errores++;
    }
  });
  
  // ============================================================
  // RESUMEN FINAL
  // ============================================================
  Logger.log('═══════════════════════════════════════════════════════════');
  Logger.log('                    RESUMEN FINAL                          ');
  Logger.log('═══════════════════════════════════════════════════════════');
  Logger.log(`✅ Exitosos: ${exitosos}`);
  Logger.log(`❌ Errores: ${errores}`);
  Logger.log(`📊 Total: ${filasParaProcesar.length}`);
  Logger.log('═══════════════════════════════════════════════════════════');
  
  if (errores === 0) {
    Logger.log('🎉 TODOS LOS PDFs SE GENERARON CORRECTAMENTE');
  } else {
    Logger.log(`⚠️  ${errores} PDF(s) tuvieron problemas. Revisa el log.`);
  }
  Logger.log('═══════════════════════════════════════════════════════════');
}

function encontrarFilaPorId_(id, hoja) {
    const idCol = encontrarColumnaPorNombre_('ID', hoja) - 1;
    const data = hoja.getRange(2, idCol + 1, hoja.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < data.length; i++) {
        if (data[i][0] == id) { return i + 2; }
    }
    return -1;
}

function encontrarColumnaPorNombre_(nombre, hoja) {
    const headers = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
    const index = headers.indexOf(nombre);
    if (index === -1) throw new Error(`No se encontró la columna con el nombre "${nombre}"`);
    return index + 1;
}


