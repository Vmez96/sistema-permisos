/**
 * @OnlyCurrentDoc
 */

// =================================================================
// FUNCIONES PARA EL FORMULARIO DE GOOGLE
// Este archivo ahora depende de la configuración en 'approvals.gs'
// =================================================================

function onFormSubmit(e) {
  exigirEjecucionInterna_();
  try {
    const respuestas = e.namedValues;
    const cedulaEnviada = respuestas['NUMERO DE IDENTIFICACION'][0];

    // --- INICIO DE LA VALIDACIÓN CON LA HOJA MAESTRA "DB" ---
    const infoEmpleadoVerificada = obtenerInfoVerificada_(cedulaEnviada);

    if (!infoEmpleadoVerificada) {
      Logger.log(`FALLO DE VALIDACIÓN: La cédula "${cedulaEnviada}" no fue encontrada en la hoja "DB".`);
      const adminEmail = CONFIG_PERMISOS.ADMIN_EMAIL; 
      if (adminEmail) {
        const asunto = "Error en Envío de Permiso - ID No Válido";
        const cuerpo = `
          <p>Hola,</p>
          <p>Se ha intentado enviar una solicitud de permiso con un número de identificación que no se encuentra en la base de datos de empleados.</p>
          <ul>
            <li><strong>ID Ingresado:</strong> ${escaparHtml_(cedulaEnviada)}</li>
            <li><strong>Correo del Solicitante:</strong> ${escaparHtml_(respuestas['DIRECCION DE CORREO ELECTRONICO'][0])}</li>
            <li><strong>Fecha del Intento:</strong> ${new Date().toLocaleString('es-CO')}</li>
          </ul>
          <p>Por favor, verifica si el número de identificación es correcto o si el empleado necesita ser añadido a la hoja "DB".</p>
          <p>El proceso para esta solicitud ha sido detenido.</p>
        `;
        MailApp.sendEmail(adminEmail, asunto, "", { htmlBody: cuerpo });
        Logger.log(`Notificación de error enviada a ${adminEmail}.`);
      }
      return; // Detiene el proceso.
    }
    Logger.log(`Validación exitosa para la cédula ${cedulaEnviada}. Nombre verificado: ${infoEmpleadoVerificada.nombre}`);
    // --- FIN DE LA VALIDACIÓN ---

    // Construimos el objeto de la solicitud usando los datos verificados
    const datosSolicitud = {
      correoSolicitante: respuestas['DIRECCION DE CORREO ELECTRONICO'][0],
      numeroIdentificacion: infoEmpleadoVerificada.cedula,
      nombre: infoEmpleadoVerificada.nombre,
      cargo: infoEmpleadoVerificada.cargo,
      empresa: infoEmpleadoVerificada.empresa,
      jefeInmediato: infoEmpleadoVerificada.jefeInmediato,
      ciudad: infoEmpleadoVerificada.ciudad,
      sucursal: infoEmpleadoVerificada.sucursal,
      aprobador: infoEmpleadoVerificada.aprobador,
      area: respuestas['AREA'][0],
      motivo: respuestas['MOTIVO'][0],
      fechaPermiso: respuestas['FECHA DEL PERMISO'][0],
      horaSalida: respuestas['HORA DE SALIDA'][0],
      horaEntrada: respuestas['HORA DE ENTRADA'][0],
      anexaSoporte: respuestas['ANEXA SOPORTE'][0],
      soportesAdjuntados: (respuestas['SOPORTES ADJUNTADOS'] || []).join(', ')
    };

    // --- INICIO: CÁLCULO DE DURACIÓN ---
    const duracionMinutos = calcularDuracionPermiso_(
      datosSolicitud.fechaPermiso,
      datosSolicitud.horaSalida,
      datosSolicitud.horaEntrada
    );
    datosSolicitud.duracionMinutos = duracionMinutos;
    Logger.log(`Duración del permiso calculada en: ${duracionMinutos} minutos.`);
    // --- FIN: CÁLCULO DE DURACIÓN ---

    // ============================================
    // BLOQUE MODIFICADO: ELECCIÓN DEL CORREO JEFE
    // ============================================

    let correoJefe = obtenerCorreoJefe_(datosSolicitud.aprobador);
    if (!correoJefe) {
      throw new Error(
        `No se pudo encontrar el correo para el aprobador: ${datosSolicitud.aprobador}. Revisa la hoja 'Configuracion'.`
      );
    }

    datosSolicitud.idUnico = generateUniqueId_();
    datosSolicitud.correoJefe = correoJefe;
    datosSolicitud.urlConsulta = ScriptApp.getService().getUrl() + '?view=consulta&id=' + datosSolicitud.idUnico;

    guardarSolicitudEnHoja_(datosSolicitud);
    enviarCorreoDeSolicitud_(datosSolicitud);

    try {
      Logger.log('🔄 Iniciando captura de archivos adjuntos...');
      capturarYOrganizarArchivos_(e, datosSolicitud);
    } catch (errorArchivos) {
      Logger.log(`⚠️ Error en organización de archivos (no crítico): ${errorArchivos.message}`);
    }

  } catch (error) {
    Logger.log(`Error crítico en onFormSubmit: ${error.message}\n${error.stack}`);
  }
}


/**
 * Función auxiliar que busca una cédula en la hoja "DB" y devuelve los datos correctos.
 */
function obtenerInfoVerificada_(cedula) {
  const hojaEmpleados = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.DB_SHEET_NAME);
  const datosEmpleados = hojaEmpleados.getRange(2, 1, hojaEmpleados.getLastRow() - 1, 8).getValues();

  for (const empleado of datosEmpleados) {
    if (String(empleado[0]).trim() === String(cedula).trim()) {
      return {
        cedula: empleado[0],
        nombre: empleado[1],
        cargo: empleado[2],
        empresa: empleado[3],
        jefeInmediato: empleado[4],
        ciudad: empleado[5],
        sucursal: empleado[6],
        aprobador: empleado[7]
      };
    }
  }
  return null;
}

/**
 * Guarda los datos en el orden correcto, incluyendo la duración calculada.
 */
function guardarSolicitudEnHoja_(datos) {
  try {
    const hojaAprobaciones = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
    
    // El orden de este array debe coincidir con el orden de tus columnas en "APROBACIONES"
    hojaAprobaciones.appendRow([
      datos.idUnico,              // A
      datos.correoSolicitante,    // B
      datos.ciudad,               // C
      datos.numeroIdentificacion, // D
      datos.nombre,               // E
      datos.cargo,                // F
      datos.area,                 // G
      datos.jefeInmediato,        // H
      datos.empresa,              // I
      datos.motivo,               // J
      datos.fechaPermiso,         // K
      datos.horaSalida,           // L
      datos.horaEntrada,          // M
      datos.anexaSoporte,         // N
      datos.soportesAdjuntados,   // O
      'Pendiente',                // P
      '',                         // Q 
      '',                         // R
      datos.aprobador,            // S
      datos.correoJefe,           // T
      '',                         // U
      'No',                       // V
      '',                         // W
      datos.urlConsulta,          // X
      datos.duracionMinutos,      // Y (NUEVO CAMPO - Duración en minutos)
      '',                         // Z
      '',                         // AA
      datos.sucursal              // AB
    ]);
  } catch (error) {
    throw new Error(`Error al guardar en la hoja 'APROBACIONES': ${error.message}`);
  }
}

function enviarCorreoDeSolicitud_(datos) {
  try {
    const plantilla = HtmlService.createTemplateFromFile('plantilla');
    plantilla.datos = datos;
    plantilla.urlConsulta = obtenerURLProduccion_();
    const cuerpoHtml = plantilla.evaluate().getContent();
    const asunto = `SOLICITUD DE PERMISO - ${datos.nombre} / ${datos.empresa}`;
    GmailApp.sendEmail(datos.correoJefe, asunto, "", { from: CONFIG_PERMISOS.EMAIL_ALIAS, htmlBody: cuerpoHtml });
  } catch (error) {
    throw new Error(`Error al enviar el correo: ${error.message}`);
  }
}

function obtenerCorreoJefe_(nombreJefe) {
  const hojaConfig = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.CONFIG_SHEET_NAME);
  if (!hojaConfig) {
    Logger.log(`Error: No se encontró la hoja de configuración llamada '${CONFIG_PERMISOS.CONFIG_SHEET_NAME}'.`);
    return null;
  }
  const datos = hojaConfig.getRange(2, 1, hojaConfig.getLastRow() - 1, 2).getValues();
  const jefeEncontrado = datos.find(fila => fila[0].trim().toUpperCase() === nombreJefe.trim().toUpperCase());
  return jefeEncontrado ? jefeEncontrado[1].trim() : null;
}

function generateUniqueId_() {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return Array.from({ length: 10 }, () => characters.charAt(Math.floor(Math.random() * characters.length))).join('');
}


// =================================================================
// FUNCIÓN PARA CALCULAR LA DURACIÓN DEL PERMISO
// =================================================================

/**
 * Calcula la diferencia en minutos entre dos horas en una fecha específica.
 * Maneja formatos de 12/24 horas, fechas D/M/YYYY y permisos que cruzan la medianoche.
 * @param {string} fechaStr La fecha del permiso (ej. "2/8/2025").
 * @param {string} horaSalidaStr La hora de salida (ej. "14:00" o "2:00 PM").
 * @param {string} horaEntradaStr La hora de entrada (ej. "16:30" o "4:30 PM").
 * @returns {number|string} La duración total en minutos o un mensaje de error.
 */
function calcularDuracionPermiso_(fechaStr, horaSalidaStr, horaEntradaStr) {
  try {
    const partesFecha = fechaStr.split('/');
    if (partesFecha.length !== 3) {
        Logger.log(`Formato de fecha no reconocido: ${fechaStr}`);
        return 'Error de formato de fecha';
    }
    const dia = partesFecha[0];
    const mes = partesFecha[1];
    const anio = partesFecha[2];
    const fechaISO = `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;

    // --- CORRECCIÓN: Normalizar la cadena de hora para estandarizar AM/PM ---
    const normalizarHora = (hora) => {
      if (typeof hora !== 'string') return '';
      // Reemplaza cualquier variación de a.m. o p.m. por AM/PM estándar.
      return hora.replace(/a\.?\s*m\.?/i, 'AM').replace(/p\.?\s*m\.?/i, 'PM');
    };

    const horaSalidaNormalizada = normalizarHora(horaSalidaStr);
    const horaEntradaNormalizada = normalizarHora(horaEntradaStr);
    // --- FIN DE LA CORRECCIÓN ---

    const fechaSalida = new Date(`${fechaISO} ${horaSalidaNormalizada}`);
    const fechaEntrada = new Date(`${fechaISO} ${horaEntradaNormalizada}`);

    if (isNaN(fechaSalida.getTime()) || isNaN(fechaEntrada.getTime())) {
      Logger.log(`Fecha u hora inválida. Salida: "${fechaISO} ${horaSalidaNormalizada}", Entrada: "${fechaISO} ${horaEntradaNormalizada}"`);
      return 'Error de formato';
    }
    
    if (fechaEntrada < fechaSalida) {
      fechaEntrada.setDate(fechaEntrada.getDate() + 1);
      Logger.log(`INFO: Permiso cruza la medianoche. Se ajustó la fecha de entrada a: ${fechaEntrada}`);
    }

    const diferenciaMs = fechaEntrada.getTime() - fechaSalida.getTime();
    const diferenciaMinutos = diferenciaMs / (1000 * 60);
    
    return diferenciaMinutos;
  } catch (error) {
    Logger.log(`Error en calcularDuracionPermiso_: ${error.message}`);
    return 'Error de cálculo';
  }
}
// AGREGAR AL FINAL DE Codigo.js - NOMBRES ÚNICOS PARA PWA
// =================================================================
// BACKEND EXCLUSIVO PARA LA PWA (NOMBRES ÚNICOS)
// =================================================================

/**
 * La PWA ya no se autentica solo con la cédula: la identidad es la cuenta de Google
 * de la sesión (despliegue con acceso DOMAIN) y la cédula debe estar ligada a ese
 * correo en alguna solicitud. Así no se pueden consultar datos de otra persona.
 */
function filasPropiasPWA_(cedula) {
  const email = emailSesion_();
  const cedulaBuscada = String(cedula || '').trim();
  if (!/^\d{5,15}$/.test(cedulaBuscada)) throw new Error('Número de identificación no válido.');

  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
  if (!hoja) throw new Error('No se encontró la hoja de solicitudes.');
  const data = hoja.getDataRange().getValues();
  const headers = data.shift();
  const idx = {};
  headers.forEach((header, i) => idx[String(header).trim()] = i);

  const filas = data.filter(row =>
    String(row[idx['NUMERO DE IDENTIFICACION']] || '').trim() === cedulaBuscada &&
    String(row[idx['DIRECCION DE CORREO ELECTRONICO']] || '').trim().toLowerCase() === email
  );
  return { email, idx, filas };
}

function validarUsuarioPWA(cedula) {
  const { email, filas } = filasPropiasPWA_(cedula);
  const empleado = obtenerInfoVerificada_(cedula);
  if (!empleado || filas.length === 0) {
    // Mensaje genérico: no revela si la cédula existe.
    throw new Error('No hay solicitudes asociadas a tu cuenta con ese número de identificación.');
  }
  return {
    cedula: empleado.cedula,
    nombre: empleado.nombre,
    cargo: empleado.cargo,
    departamento: empleado.empresa,
    area: empleado.ciudad,
    email: email,
    loginTime: new Date().toISOString(),
    rol: "Usuario"
  };
}

function obtenerPermisosPWA(cedula) {
  try {
    const { idx, filas } = filasPropiasPWA_(cedula);
    const resultadoFinal = filas.map(row => ({
      id: row[idx['ID']] || '',
      email: row[idx['DIRECCION DE CORREO ELECTRONICO']] || '',
      cedula: row[idx['NUMERO DE IDENTIFICACION']] || '',
      nombre: row[idx['NOMBRE DEL EMPLEADO']] || '',
      cargo: row[idx['CARGO']] || '',
      area: row[idx['AREA']] || '',
      jefe: row[idx['JEFE INMEDIATO']] || '',
      motivo: row[idx['MOTIVO']] || '',
      fechaPermiso: row[idx['FECHA DEL PERMISO']] || '',
      horaSalida: row[idx['HORA DE SALIDA']] || '',
      horaEntrada: row[idx['HORA DE ENTRADA']] || '',
      anexaSoporte: row[idx['ANEXA SOPORTE']] || '',
      estado: row[idx['ESTADO']] || 'Pendiente',
      fechaAprobacion: row[idx['FECHA DE APROBACION']] || '',
      aprobador: row[idx['APROBADOR']] || '',
      motivoRechazo: row[idx['MOTIVO_RECHAZO']] || '',
      duracion: row[idx['DURACION_PERMISO']] || '',
      urlPdf: row[idx['URL_PDF']] || ''
    }));
    resultadoFinal.sort((a, b) => new Date(b.fechaPermiso || '1970-01-01') - new Date(a.fechaPermiso || '1970-01-01'));
    return JSON.stringify(resultadoFinal);
  } catch (error) {
    console.error('PWA: Error obteniendo permisos:', error.message);
    return JSON.stringify([]);
  }
}

// FUNCIÓN PWA - OBTENER DATOS USUARIO (NOMBRE ÚNICO)  
function obtenerDatosUsuarioPWA_() {
  try {
    console.log('👤 PWA: Función no usada - datos van por localStorage');
    return null;
  } catch (error) {
    console.error('💥 PWA: Error función legacy:', error);
    return null;
  }
}


// 4. CERRAR SESIÓN PWA (opcional)
function cerrarSesionPWA_() {
  try {
    PropertiesService.getScriptProperties().deleteProperty('currentUserPWA');
    console.log('✅ PWA: Sesión cerrada');
    return true;
  } catch (error) {
    console.error('❌ PWA: Error cerrando sesión:', error);
    return false;
  }
}


/**
 * Guarda la URL /exec en la propiedad WEBAPP_URL. Ejecutar una vez como administrador
 * después de crear la implementación: Implementar > Administrar implementaciones.
 */
function guardarURLProduccion(url) {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  const limpia = String(url || '').trim();
  if (!/^https:\/\/script\.google\.com\/(a\/macros\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(limpia) &&
      !/^https:\/\/script\.google\.com\/a\/macros\/[^/]+\/s\/[A-Za-z0-9_-]+\/exec$/.test(limpia)) {
    throw new Error('URL de implementación no válida.');
  }
  PropertiesService.getScriptProperties().setProperty('WEBAPP_URL', limpia);
  Logger.log('✅ URL guardada en WEBAPP_URL');
}

function verificarURLGuardada() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  const url = prop_('WEBAPP_URL');
  Logger.log(url ? `✅ WEBAPP_URL: ${url}` : '❌ Falta WEBAPP_URL. Ejecuta guardarURLProduccion(url).');
}

/** URL usada en correos y recordatorios. */
function obtenerURLProduccion_() {
  return prop_('WEBAPP_URL') || ScriptApp.getService().getUrl();
}
