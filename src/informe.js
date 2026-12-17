// ============================================
// CONFIGURACIÓN
// ============================================
const CONFIG = {
  HOJA: 'APROBACIONES',
  // Correos en Propiedades del script: REPORT_EMAIL, REPORT_TEST_EMAIL, EMAIL_ALIAS
  EMAIL_PRODUCCION: PropertiesService.getScriptProperties().getProperty('REPORT_EMAIL') || '',
  EMAIL_PRUEBA: PropertiesService.getScriptProperties().getProperty('REPORT_TEST_EMAIL') || '',
  ALIAS_EMAIL: PropertiesService.getScriptProperties().getProperty('EMAIL_ALIAS') || '',
  ALIAS_NOMBRE: 'Sistema de Permisos',
  AREAS_FILTRO: new Set(['RECURSOS HUMANOS', 'TESORERIA']), // Set para búsqueda O(1)
  CARGOS_FILTRO: new Set(['COORDINADOR ADMINISTRATIVO', 'COORDINADOR DE TESORERIA']),
  ESTADO_VALIDO: 'APROBADO',
  DEBUG_MODE: false // Activar solo para pruebas
};

// ============================================
// UTILIDADES
// ============================================

const obtenerHoja = () => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.HOJA);

const obtenerDatos = () => {
  const hoja = obtenerHoja();
  if (!hoja) throw new Error(`Hoja "${CONFIG.HOJA}" no encontrada`);
  return hoja.getDataRange().getValues();
};

const log = (mensaje, esError = false) => {
  if (CONFIG.DEBUG_MODE || esError) Logger.log(mensaje);
};

// Cache de timezone
let _timezone = null;
const getTimezone = () => {
  if (!_timezone) _timezone = Session.getScriptTimeZone();
  return _timezone;
};

// ============================================
// FUNCIONES DE PRODUCCIÓN
// ============================================

function enviarReporteSemanal() {
  exigirEjecucionInterna_();
  enviarReporte_(false);
}

function enviarReporteManual() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  enviarReporte_(true);
}

function enviarReporte_(esManual = false) {
  try {
    const datos = obtenerDatos();
    const reporteData = procesarDatosPermisos_(datos);
    const htmlBody = generarTablaHTML_(reporteData);
    const rangoFecha = obtenerRangoSemanalPasada_();
    
    if (!CONFIG.EMAIL_PRODUCCION) throw new Error('Falta la propiedad del script REPORT_EMAIL.');
    const opciones = {
      name: CONFIG.ALIAS_NOMBRE,
      htmlBody: htmlBody
    };
    if (CONFIG.ALIAS_EMAIL) opciones.from = CONFIG.ALIAS_EMAIL;
    
    const asunto = esManual 
      ? `📬 [MANUAL] Reporte Semanal de Permisos - ${rangoFecha}`
      : `Reporte Semanal de Permisos - ${rangoFecha}`;
    
    GmailApp.sendEmail(CONFIG.EMAIL_PRODUCCION, asunto, '', opciones);
    
    const mensaje = `✅ Reporte ${esManual ? 'manual' : 'automático'} enviado: ${reporteData.length} empleados`;
    Logger.log(mensaje);
    
    if (esManual) {
      const totalPermisos = reporteData.reduce((s, i) => s + i.cantidadPermisos, 0);
      SpreadsheetApp.getUi().alert(
        '✅ Reporte Enviado',
        `Enviado a: ${CONFIG.EMAIL_PRODUCCION}\n\nEmpleados: ${reporteData.length}\nPermisos: ${totalPermisos}\nPeríodo: ${rangoFecha}`,
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    }
    
  } catch (error) {
    Logger.log(`❌ Error: ${error.message}`);
    GmailApp.sendEmail(
      Session.getActiveUser().getEmail(),
      '⚠️ Error en Reporte de Permisos',
      `Error: ${error.message}\n\n${error.stack}`
    );
    
    if (esManual) {
      SpreadsheetApp.getUi().alert(
        '❌ Error',
        `No se pudo enviar el reporte:\n${error.message}`,
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    }
  }
}

function procesarDatosPermisos_(datos) {
  const headers = datos[0];
  
  // Mapeo de columnas con validación
  const columnas = {
    empleado: 'NOMBRE DEL EMPLEADO',
    area: 'AREA',
    cargo: 'CARGO',
    tiempo: 'DURACION_PERMISO',
    motivo: 'MOTIVO',
    fechaAprobacion: 'FECHA DE APROBACION',
    estado: 'ESTADO'
  };
  
  const indices = {};
  const columnasNoEncontradas = [];
  
  for (const [key, nombre] of Object.entries(columnas)) {
    indices[key] = headers.indexOf(nombre);
    if (indices[key] === -1) columnasNoEncontradas.push(nombre);
  }
  
  // Validar columnas críticas
  if (columnasNoEncontradas.length > 0) {
    const mensaje = `⚠️ Columnas no encontradas: ${columnasNoEncontradas.join(', ')}`;
    log(mensaje, true);
    if (indices.empleado === -1 || indices.estado === -1) {
      throw new Error(`Columnas críticas faltantes: ${columnasNoEncontradas.join(', ')}`);
    }
  }
  
  const { lunesInicio, sabadoFin } = obtenerSemanaLaboralPasada_();
  const resumen = {};
  
  // Contadores de estadísticas
  const stats = {
    procesados: 0,
    descartadosEstado: 0,
    descartadosFecha: 0,
    descartadosArea: 0
  };
  
  // Pre-procesar fechas para comparación más rápida
  const lunesTimestamp = lunesInicio.getTime();
  const sabadoTimestamp = sabadoFin.getTime();
  
  for (let i = 1; i < datos.length; i++) {
    const fila = datos[i];
    
    // Validación rápida de empleado
    const empleado = fila[indices.empleado];
    if (!empleado) continue;
    
    stats.procesados++;
    
    // Filtro por estado (optimizado con normalización única)
    const estado = normalizar_(fila[indices.estado]);
    if (estado !== CONFIG.ESTADO_VALIDO) {
      stats.descartadosEstado++;
      continue;
    }
    
    // Filtro por fecha (optimizado con timestamps)
    const fechaAprobacion = new Date(fila[indices.fechaAprobacion]);
    const fechaTimestamp = fechaAprobacion.getTime();
    if (isNaN(fechaTimestamp) || fechaTimestamp < lunesTimestamp || fechaTimestamp > sabadoTimestamp) {
      stats.descartadosFecha++;
      continue;
    }
    
    // Filtro por área o cargo (optimizado con Set.has)
    const area = normalizar_(fila[indices.area]);
    const cargo = normalizar_(fila[indices.cargo]);
    
    if (!CONFIG.AREAS_FILTRO.has(area) && !CONFIG.CARGOS_FILTRO.has(cargo)) {
      stats.descartadosArea++;
      continue;
    }
    
    // Agregar al resumen
    if (!resumen[empleado]) {
      resumen[empleado] = {
        empleado,
        cantidadPermisos: 0,
        tiempoTotal: 0,
        motivos: []
      };
    }
    
    resumen[empleado].cantidadPermisos++;
    resumen[empleado].tiempoTotal += parseFloat(fila[indices.tiempo]) || 0;
    resumen[empleado].motivos.push(fila[indices.motivo] || 'Sin motivo');
  }
  
  // Logging de estadísticas solo en debug
  log('\n📊 Resumen de filtrado:');
  log(`  Total procesados: ${stats.procesados}`);
  log(`  Descartados por estado: ${stats.descartadosEstado}`);
  log(`  Descartados por fecha: ${stats.descartadosFecha}`);
  log(`  Descartados por área/cargo: ${stats.descartadosArea}`);
  log(`  ✅ Incluidos: ${Object.keys(resumen).length} empleados`);
  
  return Object.values(resumen).sort((a, b) => a.empleado.localeCompare(b.empleado));
}

// Función auxiliar para normalizar_ strings
function normalizar_(valor) {
  return String(valor || '').toUpperCase().trim();
}

function generarTablaHTML_(datos) {
  const partes = [
    '<html><body>',
    '<p><strong>Reporte Semanal de Permisos</strong></p>',
    `<p>Período: ${obtenerRangoSemanalPasada_()}</p>`,
    '<p>Áreas: Recursos Humanos, Tesorería, Coordinador Administrativo, Coordinador de Tesorería</p>',
    '<table border="1" cellpadding="5" cellspacing="0" style="border-collapse: collapse;">',
    '<tr style="background-color: #f0f0f0;">',
    '<th>Empleado</th><th>Cantidad</th><th>Tiempo Total</th><th>Motivos</th>',
    '</tr>'
  ];
  
  if (datos.length === 0) {
    partes.push(
      '<tr><td colspan="4" style="text-align:center; padding:20px;">',
      '✅ No hay permisos aprobados en este período',
      '</td></tr>'
    );
  } else {
    datos.forEach(item => {
      const horas = Math.floor(item.tiempoTotal / 60);
      const minutos = Math.round(item.tiempoTotal % 60);
      partes.push(
        '<tr>',
        `<td>${item.empleado}</td>`,
        `<td style="text-align:center;">${item.cantidadPermisos}</td>`,
        `<td style="text-align:center;">${horas}h ${minutos}m</td>`,
        `<td>${item.motivos.join(', ')}</td>`,
        '</tr>'
      );
    });
  }
  
  partes.push(
    '</table>',
    '<p style="margin-top:20px; font-size:12px; color:#666;">',
    `Generado: ${new Date().toLocaleDateString('es-CO')}`,
    '</p></body></html>'
  );
  
  return partes.join('');
}

function obtenerSemanaLaboralPasada_() {
  const hoy = new Date();
  const diaSemana = hoy.getDay();
  const diasDesdeUltimoLunes = diaSemana === 0 ? 6 : diaSemana - 1;
  
  const lunesInicio = new Date(hoy);
  lunesInicio.setDate(hoy.getDate() - diasDesdeUltimoLunes - 7);
  lunesInicio.setHours(0, 0, 0, 0);
  
  const sabadoFin = new Date(lunesInicio);
  sabadoFin.setDate(lunesInicio.getDate() + 5);
  sabadoFin.setHours(23, 59, 59, 999);
  
  return { lunesInicio, sabadoFin };
}

function obtenerRangoSemanalPasada_() {
  const { lunesInicio, sabadoFin } = obtenerSemanaLaboralPasada_();
  const tz = getTimezone();
  return `${Utilities.formatDate(lunesInicio, tz, 'dd/MM/yyyy')} - ${Utilities.formatDate(sabadoFin, tz, 'dd/MM/yyyy')}`;
}

function crearTriggerSemanal() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  const triggersExistentes = ScriptApp.getProjectTriggers().filter(
    trigger => trigger.getHandlerFunction() === 'enviarReporteSemanal'
  );
  
  triggersExistentes.forEach(trigger => ScriptApp.deleteTrigger(trigger));
  
  ScriptApp.newTrigger('enviarReporteSemanal')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(7)
    .create();
  
  Logger.log('✅ Trigger creado: Lunes ~7:30 AM');
}

// ============================================
// FUNCIONES DE PRUEBA
// ============================================

function prueba1_VerificarAlias() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    const aliases = GmailApp.getAliases();
    Logger.log('=== ALIAS CONFIGURADOS ===');
    
    if (aliases.length === 0) {
      Logger.log('❌ No tienes alias configurados');
      Logger.log('Configura en: Gmail > Configuración > Cuentas > Enviar correo como');
      return;
    }
    
    Logger.log('✅ Alias disponibles:');
    aliases.forEach(alias => Logger.log(`  - ${alias}`));
    
    const mensaje = aliases.includes(CONFIG.ALIAS_EMAIL)
      ? `\n✅ Alias OK: ${CONFIG.ALIAS_EMAIL}`
      : `\n⚠️ Alias "${CONFIG.ALIAS_EMAIL}" NO configurado`;
    Logger.log(mensaje);
    
  } catch (error) {
    Logger.log(`❌ Error: ${error.message}`);
  }
}

function prueba2_InspeccionarEstructura() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    const hoja = obtenerHoja();
    if (!hoja) {
      Logger.log(`❌ Hoja no encontrada: ${CONFIG.HOJA}`);
      return;
    }
    
    const datos = hoja.getDataRange().getValues();
    const headers = datos[0];
    
    Logger.log('=== ESTRUCTURA ===');
    Logger.log(`Filas: ${datos.length}`);
    Logger.log('\nColumnas:');
    headers.forEach((h, i) => Logger.log(`${i}: ${h}`));
    
    const estadoIdx = headers.indexOf('ESTADO');
    if (estadoIdx === -1) {
      Logger.log('\n⚠️ IMPORTANTE: Columna "ESTADO" no encontrada');
    } else {
      Logger.log(`\n✅ Columna "ESTADO" en posición: ${estadoIdx}`);
      
      const estadosUnicos = new Set();
      const maxFilas = Math.min(50, datos.length);
      for (let i = 1; i < maxFilas; i++) {
        const estado = datos[i][estadoIdx];
        if (estado) estadosUnicos.add(normalizar_(estado));
      }
      Logger.log(`Estados encontrados: ${Array.from(estadosUnicos).join(', ')}`);
    }
    
    Logger.log('\n=== RANGO DE FECHAS ===');
    Logger.log(`Período laboral: ${obtenerRangoSemanalPasada_()} (Lun-Sáb)`);
    
  } catch (error) {
    Logger.log(`❌ Error: ${error.message}`);
  }
}

function prueba3_VerPreview() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  CONFIG.DEBUG_MODE = true; // Activar logs
  
  try {
    const datos = obtenerDatos();
    const reporteData = procesarDatosPermisos_(datos);
    
    Logger.log('\n=== PREVIEW ===');
    Logger.log(`Período: ${obtenerRangoSemanalPasada_()} (Lun-Sáb)`);
    Logger.log(`Estado requerido: ${CONFIG.ESTADO_VALIDO}`);
    Logger.log(`Empleados: ${reporteData.length}`);
    Logger.log(`Total permisos: ${reporteData.reduce((s, i) => s + i.cantidadPermisos, 0)}`);
    
    if (reporteData.length === 0) {
      Logger.log('\n⚠️ Sin registros APROBADOS en este período');
    } else {
      Logger.log('\n--- Detalle ---');
      reporteData.forEach(item => {
        const horas = Math.floor(item.tiempoTotal / 60);
        const minutos = item.tiempoTotal % 60;
        Logger.log(`\n${item.empleado}`);
        Logger.log(`  Permisos: ${item.cantidadPermisos}`);
        Logger.log(`  Tiempo: ${horas}h ${minutos}m`);
      });
    }
  } catch (error) {
    Logger.log(`❌ Error: ${error.message}`);
  } finally {
    CONFIG.DEBUG_MODE = false; // Desactivar logs
  }
}

function prueba4_EnviarCorreoPrueba() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    const datos = obtenerDatos();
    const reporteData = procesarDatosPermisos_(datos);
    const htmlBody = generarTablaHTML_(reporteData);
    
    GmailApp.sendEmail(
      CONFIG.EMAIL_PRUEBA,
      `PRUEBA - Reporte Semanal - ${obtenerRangoSemanalPasada_()}`,
      '',
      {
        from: CONFIG.ALIAS_EMAIL,
        name: CONFIG.ALIAS_NOMBRE,
        htmlBody: htmlBody
      }
    );
    
    Logger.log(`✅ Correo enviado a: ${CONFIG.EMAIL_PRUEBA}`);
    Logger.log(`📧 Alias: ${CONFIG.ALIAS_NOMBRE} <${CONFIG.ALIAS_EMAIL}>`);
    
  } catch (error) {
    Logger.log(`❌ Error: ${error.message}`);
  }
}

function prueba5_SimularSinRegistros() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    const htmlBody = generarTablaHTML_([]);
    
    GmailApp.sendEmail(
      CONFIG.EMAIL_PRUEBA,
      `PRUEBA (Sin Registros) - Reporte Semanal - ${obtenerRangoSemanalPasada_()}`,
      '',
      {
        from: CONFIG.ALIAS_EMAIL,
        name: CONFIG.ALIAS_NOMBRE,
        htmlBody: htmlBody
      }
    );
    
    Logger.log('✅ Correo enviado simulando período sin permisos');
    
  } catch (error) {
    Logger.log(`❌ Error: ${error.message}`);
  }
}

/* function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('📊 Reportes de Permisos')
    .addItem('📧 Enviar Reporte Manual', 'enviarReporteManual')
    .addSeparator()
    .addItem('🧪 Ver Preview de Datos', 'prueba3_VerPreview')
    .addItem('📬 Prueba: Enviar Correo', 'prueba4_EnviarCorreoPrueba')
    .addItem('📭 Prueba: Sin Registros', 'prueba5_SimularSinRegistros')
    .addSeparator()
    .addItem('⚙️ Configurar Trigger Semanal', 'crearTriggerSemanal')
    .addToUi();
}
 */