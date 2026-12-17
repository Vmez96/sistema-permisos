/**
 * VALIDACIÓN COMPLETA DEL SISTEMA
 * Ejecuta esto para verificar que todo esté correctamente implementado
 */
function validarImplementacionCompleta() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  Logger.clear();
  Logger.log('╔═══════════════════════════════════════════════════════════╗');
  Logger.log('║     VALIDACIÓN COMPLETA DEL SISTEMA DE PERMISOS          ║');
  Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
  
  let errores = [];
  let advertencias = [];
  let exitos = 0;
  
  // ============================================================
  // 1. VERIFICAR FUNCIÓN obtenerURLProduccion_()
  // ============================================================
  Logger.log('1️⃣ Verificando función obtenerURLProduccion_()...');
  try {
    if (typeof obtenerURLProduccion_ === 'function') {
      const url = obtenerURLProduccion_();
      Logger.log(`   ✅ Función existe y retorna: ${url}`);
      
      if (!url || url.trim() === '') {
        errores.push('obtenerURLProduccion_() retorna valor vacío');
      } else if (!url.includes('script.google.com')) {
        advertencias.push('La URL no parece ser de Google Apps Script');
      } else if (!url.includes('/a/macros/' + (PropertiesService.getScriptProperties().getProperty('ALLOWED_DOMAIN') || '') + '/')) {
        advertencias.push('La URL no contiene el dominio de Workspace (/a/macros/<dominio>/)');
      } else {
        exitos++;
      }
    } else {
      errores.push('Función obtenerURLProduccion_() NO existe');
    }
  } catch (e) {
    errores.push(`Error al ejecutar obtenerURLProduccion_(): ${e.message}`);
  }
  Logger.log('');
  
  // ============================================================
  // 2. VERIFICAR SCRIPT PROPERTIES
  // ============================================================
  Logger.log('2️⃣ Verificando Script Properties...');
  try {
    const properties = PropertiesService.getScriptProperties();
    const urlGuardada = properties.getProperty('URL_WEB_APP');
    
    if (urlGuardada) {
      Logger.log(`   ✅ URL guardada en Properties: ${urlGuardada}`);
      
      if (!urlGuardada.includes('/a/macros/' + (PropertiesService.getScriptProperties().getProperty('ALLOWED_DOMAIN') || '') + '/')) {
        advertencias.push('URL guardada no contiene dominio de Workspace');
      } else {
        exitos++;
      }
    } else {
      advertencias.push('No hay URL guardada en Script Properties. Ejecuta: guardarURLProduccion(url)');
    }
  } catch (e) {
    errores.push(`Error accediendo Script Properties: ${e.message}`);
  }
  Logger.log('');
  
  // ============================================================
  // 3. VERIFICAR FUNCIÓN enviarCorreoDeSolicitud_()
  // ============================================================
  Logger.log('3️⃣ Verificando función enviarCorreoDeSolicitud_()...');
  try {
    if (typeof enviarCorreoDeSolicitud_ === 'function') {
      Logger.log('   ✅ Función existe');
      
      // Verificar que el código contenga la línea correcta
      const codigoFuncion = enviarCorreoDeSolicitud_.toString();
      
      if (codigoFuncion.includes('obtenerURLProduccion_()')) {
        Logger.log('   ✅ Función llama a obtenerURLProduccion_()');
        exitos++;
      } else {
        errores.push('enviarCorreoDeSolicitud_() NO llama a obtenerURLProduccion_()');
        Logger.log('   ❌ Falta agregar: plantilla.urlConsulta = obtenerURLProduccion_();');
      }
    } else {
      errores.push('Función enviarCorreoDeSolicitud_() NO existe');
    }
  } catch (e) {
    errores.push(`Error verificando enviarCorreoDeSolicitud_(): ${e.message}`);
  }
  Logger.log('');
  
  // ============================================================
  // 4. VERIFICAR PLANTILLA HTML
  // ============================================================
  Logger.log('4️⃣ Verificando plantilla.html...');
  try {
    const plantilla = HtmlService.createTemplateFromFile('plantilla');
    plantilla.datos = {
      nombre: 'TEST',
      empresa: 'TEST',
      cedula: '123',
      cargo: 'TEST',
      area: 'TEST',
      fechaPermiso: 'TEST',
      horaSalida: 'TEST',
      horaEntrada: 'TEST',
      motivo: 'TEST'
    };
    plantilla.urlConsulta = 'https://test-url.com';
    
    const html = plantilla.evaluate().getContent();
    
    if (html.includes('https://test-url.com')) {
      Logger.log('   ✅ Plantilla acepta variable urlConsulta correctamente');
      exitos++;
    } else if (html.includes('<?= urlConsulta ?>')) {
      errores.push('Plantilla tiene <?= urlConsulta ?> sin procesar (sintaxis incorrecta)');
    } else {
      advertencias.push('No se pudo verificar si la plantilla usa urlConsulta');
    }
    
    // Verificar que NO tenga URL hardcodeada
    if (/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec/.test(html)) {
      advertencias.push('Plantilla aún contiene URL hardcodeada antigua');
    }
    
  } catch (e) {
    errores.push(`Error verificando plantilla.html: ${e.message}`);
  }
  Logger.log('');
  
  // ============================================================
  // 5. VERIFICAR CONFIG_PERMISOS
  // ============================================================
  Logger.log('5️⃣ Verificando CONFIG_PERMISOS...');
  try {
    if (typeof CONFIG_PERMISOS !== 'undefined') {
      Logger.log('   ✅ CONFIG_PERMISOS existe');
      Logger.log(`   📧 Email alias: ${CONFIG_PERMISOS.EMAIL_ALIAS}`);
      exitos++;
    } else {
      errores.push('CONFIG_PERMISOS no está definido');
    }
  } catch (e) {
    errores.push(`Error verificando CONFIG_PERMISOS: ${e.message}`);
  }
  Logger.log('');
  
  // ============================================================
  // 6. PRUEBA DE INTEGRACIÓN
  // ============================================================
  Logger.log('6️⃣ Ejecutando prueba de integración...');
  try {
    const plantilla = HtmlService.createTemplateFromFile('plantilla');
    plantilla.datos = {
      nombre: 'JUAN PEREZ PRUEBA',
      empresa: 'EMPRESA DEMO S.A.S.',
      cedula: '1234567890',
      cargo: 'DESARROLLADOR',
      area: 'TI',
      fechaPermiso: '03/12/2025',
      horaSalida: '10:00 AM',
      horaEntrada: '12:00 PM',
      motivo: 'CITA MÉDICA - VALIDACIÓN'
    };
    plantilla.urlConsulta = obtenerURLProduccion_();
    
    const html = plantilla.evaluate().getContent();
    const urlUsada = obtenerURLProduccion_();
    
    if (html.includes(urlUsada)) {
      Logger.log('   ✅ Integración correcta: URL se inserta en plantilla');
      Logger.log(`   🔗 URL que se usará: ${urlUsada}`);
      exitos++;
    } else {
      errores.push('La URL no se está insertando correctamente en la plantilla');
    }
  } catch (e) {
    errores.push(`Error en prueba de integración: ${e.message}`);
  }
  Logger.log('');
  
  // ============================================================
  // RESUMEN FINAL
  // ============================================================
  Logger.log('╔═══════════════════════════════════════════════════════════╗');
  Logger.log('║                    RESUMEN FINAL                          ║');
  Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
  
  Logger.log(`✅ Validaciones exitosas: ${exitos}/6`);
  Logger.log(`⚠️  Advertencias: ${advertencias.length}`);
  Logger.log(`❌ Errores críticos: ${errores.length}\n`);
  
  if (advertencias.length > 0) {
    Logger.log('⚠️  ADVERTENCIAS:\n');
    advertencias.forEach((adv, i) => {
      Logger.log(`   ${i + 1}. ${adv}`);
    });
    Logger.log('');
  }
  
  if (errores.length > 0) {
    Logger.log('❌ ERRORES CRÍTICOS:\n');
    errores.forEach((err, i) => {
      Logger.log(`   ${i + 1}. ${err}`);
    });
    Logger.log('');
  }
  
  // ============================================================
  // CONCLUSIÓN
  // ============================================================
  if (errores.length === 0 && advertencias.length === 0) {
    Logger.log('╔═══════════════════════════════════════════════════════════╗');
    Logger.log('║  ✅✅✅ SISTEMA COMPLETAMENTE FUNCIONAL ✅✅✅            ║');
    Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
    Logger.log('🎉 Todo está correctamente implementado');
    Logger.log('📧 Los correos usarán la URL dinámica automáticamente\n');
    Logger.log('🧪 PRÓXIMO PASO: Ejecuta probarEnvioDeCorreoCompleto()');
  } else if (errores.length === 0) {
    Logger.log('╔═══════════════════════════════════════════════════════════╗');
    Logger.log('║  ✅ SISTEMA FUNCIONAL CON ADVERTENCIAS                   ║');
    Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
    Logger.log('⚠️  Revisa las advertencias arriba');
    Logger.log('🧪 Puedes hacer pruebas con: probarEnvioDeCorreoCompleto()');
  } else {
    Logger.log('╔═══════════════════════════════════════════════════════════╗');
    Logger.log('║  ❌ ERRORES CRÍTICOS ENCONTRADOS                         ║');
    Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
    Logger.log('⛔ Corrige los errores antes de continuar');
  }
  
  Logger.log('═══════════════════════════════════════════════════════════');
}


/**
 * PRUEBA COMPLETA: Enviar correo real de prueba
 */
function probarEnvioDeCorreoCompleto() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  Logger.log('╔═══════════════════════════════════════════════════════════╗');
  Logger.log('║           PRUEBA DE ENVÍO DE CORREO COMPLETO              ║');
  Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
  
  try {
    const datosPrueba = {
      nombre: 'JUAN PEREZ VALIDACIÓN',
      empresa: 'EMPRESA DEMO S.A.S.',
      cedula: '1234567890',
      cargo: 'DESARROLLADOR',
      area: 'TI',
      fechaPermiso: '03/12/2025',
      horaSalida: '10:00 AM',
      horaEntrada: '12:00 PM',
      motivo: 'CITA MÉDICA - PRUEBA SISTEMA',
      correoJefe: Session.getActiveUser().getEmail() // Tu correo
    };
    
    Logger.log('📧 Enviando correo de prueba a: ' + datosPrueba.correoJefe);
    Logger.log('🔗 URL que se usará: ' + obtenerURLProduccion_());
    Logger.log('');
    
    enviarCorreoDeSolicitud_(datosPrueba);
    
    Logger.log('✅ Correo enviado exitosamente\n');
    Logger.log('═══════════════════════════════════════════════════════════');
    Logger.log('📬 VERIFICA EN TU CORREO:');
    Logger.log('   1. Que recibiste el correo');
    Logger.log('   2. Que el botón "Consultar Solicitud" existe');
    Logger.log('   3. Haz clic derecho en el botón > Inspeccionar');
    Logger.log('   4. Verifica que la URL contenga: /a/macros/<dominio>/');
    Logger.log('   5. Haz clic en el botón para confirmar que funciona');
    Logger.log('═══════════════════════════════════════════════════════════');
    
  } catch (error) {
    Logger.log('❌ Error enviando correo de prueba:');
    Logger.log(`   ${error.message}`);
    Logger.log(`\n${error.stack}`);
  }
}

/**
 * PRUEBA con tu función actual
 */
function probarFirmaEnPDF() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  Logger.log('╔═══════════════════════════════════════════════════════════╗');
  Logger.log('║          PRUEBA DE FIRMA EN PDF                           ║');
  Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
  
  try {
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
    const data = hoja.getDataRange().getValues();
    const headers = data.shift();
    
    const idx = {};
    headers.forEach((h, i) => idx[h.trim()] = i);
    
    // Buscar permiso aprobado con firma
    const permisoConFirma = data.find(fila => 
      String(fila[idx['ESTADO']]).toLowerCase() === 'aprobado' &&
      fila[idx['FIRMA_APROBADOR']] && 
      String(fila[idx['FIRMA_APROBADOR']]).trim() !== ''
    );
    
    if (!permisoConFirma) {
      Logger.log('⚠️  No hay permisos aprobados con firma para probar');
      Logger.log('   Aprueba un permiso con firma primero');
      return;
    }
    
    Logger.log(`Probando con: ${permisoConFirma[idx['NOMBRE DEL EMPLEADO']]}`);
    Logger.log(`URL Firma: ${permisoConFirma[idx['FIRMA_APROBADOR']]}\n`);
    
    // Extraer ID
    const urlFirma = String(permisoConFirma[idx['FIRMA_APROBADOR']]);
    let fileId = null;
    
    let match = urlFirma.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match) fileId = match[1];
    
    if (!fileId) {
      match = urlFirma.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      if (match) fileId = match[1];
    }
    
    if (fileId) {
      Logger.log(`✓ ID extraído: ${fileId}`);
      
      const file = DriveApp.getFileById(fileId);
      Logger.log(`✓ Archivo: ${file.getName()}`);
      Logger.log(`✓ Tipo: ${file.getMimeType()}`);
      
      const blob = file.getBlob();
      const base64 = Utilities.base64Encode(blob.getBytes());
      Logger.log(`✓ Base64 generado: ${base64.substring(0, 50)}... (${base64.length} caracteres total)\n`);
      
      Logger.log('✅ La firma se puede obtener correctamente');
      Logger.log('\nAhora ejecuta: verificarYEnviarNotificaciones()');
      Logger.log('para generar el PDF con la firma incluida');
      
    } else {
      Logger.log('❌ No se pudo extraer ID de la URL');
    }
    
  } catch (error) {
    Logger.log(`❌ Error: ${error.message}`);
    Logger.log(error.stack);
  }
}

/**
 * ════════════════════════════════════════════════════════════════════════════════════
 * GENERAR PDF INDIVIDUAL DESDE SELECCIÓN
 * Permite generar PDFs de filas seleccionadas manualmente
 * ════════════════════════════════════════════════════════════════════════════════════
 */

function generarPDFIndividualDesdeSeleccion() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    Logger.clear();
    Logger.log('╔═══════════════════════════════════════════════════════════╗');
    Logger.log('║         GENERADOR DE PDF INDIVIDUAL                      ║');
    Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
    
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
    if (!hoja) {
      Logger.log('❌ Hoja APROBACIONES no encontrada');
      SpreadsheetApp.getUi().alert('Error: Hoja APROBACIONES no encontrada');
      return;
    }
    
    // ✅ CORRECCIÓN: Validación de selección
    const seleccion = hoja.getActiveRange();
    if (!seleccion) {
      Logger.log('❌ No hay filas seleccionadas');
      SpreadsheetApp.getUi().alert('⚠️ Debes seleccionar al menos una fila');
      return;
    }
    
    const filaInicio = seleccion.getRow();
    const numFilas = seleccion.getNumRows();
    
    if (filaInicio === 1) {
      Logger.log('⚠️ No se puede seleccionar el encabezado');
      SpreadsheetApp.getUi().alert('⚠️ No puedes seleccionar el encabezado');
      return;
    }
    
    Logger.log(`📋 Filas seleccionadas: ${numFilas} (desde fila ${filaInicio})\n`);
    
    const data = hoja.getDataRange().getValues();
    const headers = data.shift(); // Primera fila son headers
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
      SpreadsheetApp.getUi().alert(`❌ Columnas faltantes: ${columnasFaltantes.join(', ')}`);
      return;
    }
    
    let procesados = 0;
    let errores = 0;
    let saltados = 0;
    
    for (let i = 0; i < numFilas; i++) {
      const numeroFila = filaInicio + i;
      const filaData = data[numeroFila - 2]; // -1 porque eliminamos headers, -1 más porque es 0-indexed
      
      if (!filaData) {
        Logger.log(`⚠️ Fila ${numeroFila} no encontrada`);
        saltados++;
        continue;
      }
      
      try {
        const estado = String(filaData[idx['ESTADO']]).toLowerCase().trim();
        
        if (estado !== 'aprobado') {
          Logger.log(`⏭️ Fila ${numeroFila}: Estado no es APROBADO (actual: ${estado})`);
          saltados++;
          continue;
        }
        
        const nombreEmpleado = filaData[idx['NOMBRE DEL EMPLEADO']] || 'SIN_NOMBRE';
        Logger.log(`\n📝 [${procesados + 1}] Procesando: ${nombreEmpleado} (Fila ${numeroFila})`);
        
        // ============================================================
        // CREAR TEMPLATE CON TODOS LOS DATOS
        // ============================================================
        const template = HtmlService.createTemplateFromFile(CONFIG_PERMISOS.PDF_TEMPLATE_NAME);
        
        // Datos básicos del empleado
        template.nombreEmpleado = nombreEmpleado;
        template.numeroIdentificacion = filaData[idx['NUMERO DE IDENTIFICACION']] || '';
        template.cargo = filaData[idx['CARGO']] || '';
        template.area = filaData[idx['AREA']] || '';
        
        // Datos del permiso
// Datos del permiso
const fechaPermiso = filaData[idx['FECHA DEL PERMISO']];
template.fechaPermiso = fechaPermiso ? new Date(fechaPermiso).toLocaleDateString('es-CO') : '';

// ✅ CORRECCIÓN OPCIÓN 1: Extraer horas/minutos directamente SIN conversión de zona horaria
const horaSalidaRaw = filaData[idx['HORA DE SALIDA']];
if (horaSalidaRaw && typeof horaSalidaRaw === 'object' && horaSalidaRaw instanceof Date) {
  template.horaSalida = String(horaSalidaRaw.getHours()).padStart(2, '0') + ':' + 
                        String(horaSalidaRaw.getMinutes()).padStart(2, '0');
} else {
  template.horaSalida = horaSalidaRaw ? String(horaSalidaRaw) : '';
}

const horaEntradaRaw = filaData[idx['HORA DE ENTRADA']];
if (horaEntradaRaw && typeof horaEntradaRaw === 'object' && horaEntradaRaw instanceof Date) {
  template.horaEntrada = String(horaEntradaRaw.getHours()).padStart(2, '0') + ':' + 
                         String(horaEntradaRaw.getMinutes()).padStart(2, '0');
} else {
  template.horaEntrada = horaEntradaRaw ? String(horaEntradaRaw) : '';
}

template.anexaSoporte = filaData[idx['ANEXA SOPORTE']] || '';

        // Nuevos campos mapeados
        template.idPermiso = filaData[idx['ID']] || '---';
        template.empresa = filaData[idx['NOMINA']] || ''; // NOMINA es la empresa
        template.motivo = filaData[idx['MOTIVO']] || ''; // MOTIVO es el tipo de permiso
        template.nombreAprobador = filaData[idx['APROBADOR']] || '';
        template.duracionMinutos = filaData[idx['DURACION_PERMISO']] || '0';
        
        // Formatear fecha de aprobación
        const fechaAprobRaw = filaData[idx['FECHA DE APROBACION']];
        template.fechaAprobacion = fechaAprobRaw ? new Date(fechaAprobRaw).toLocaleDateString('es-CO') : '';
        
        // ============================================================
        // PROCESAMIENTO DE FIRMA
        // ============================================================
        let firmaHtml = '<p class="firma-placeholder">Sin firma</p>';
        const urlFirmaJefe = filaData[idx['FIRMA_APROBADOR']];
        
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
              Logger.log(`   ⚠️ No se pudo extraer ID de la URL`);
            }
            
          } catch (errorFirma) {
            Logger.log(`   ⚠️ Error cargando firma: ${errorFirma.message}`);
          }
        } else {
          Logger.log(`   ℹ️ Sin firma adjunta`);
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
          filaData[idx['NUMERO DE IDENTIFICACION']],
          nombreEmpleado,
          filaData[idx['FECHA DEL PERMISO']],
          filaData[idx['MOTIVO']],
          filaData[idx['ID']],
          pdfBlob
        );
        
        Logger.log(`   ✓ Archivo: ${pdfOrganizado.nombre}`);
        Logger.log(`   ✓ Ruta: ${pdfOrganizado.carpetaPath}`);
        
        // ============================================================
        // ACTUALIZAR HOJA
        // ============================================================
        hoja.getRange(numeroFila, encontrarColumnaPorNombre_('URL_PDF', hoja)).setValue(pdfOrganizado.url);
        hoja.getRange(numeroFila, encontrarColumnaPorNombre_('NOTIFICADO', hoja)).setValue('Sí');
        
        Logger.log(`   ✅ Completado\n`);
        procesados++;
        
      } catch (error) {
        Logger.log(`   ❌ Error en fila ${numeroFila}: ${error.message}`);
        Logger.log(`   Stack: ${error.stack}\n`);
        errores++;
      }
    }
    
    // ============================================================
    // RESUMEN FINAL
    // ============================================================
    Logger.log('═══════════════════════════════════════════════════════════');
    Logger.log('                    RESUMEN FINAL                          ');
    Logger.log('═══════════════════════════════════════════════════════════');
    Logger.log(`✅ PDFs generados: ${procesados}`);
    Logger.log(`⏭️ Saltados (no aprobados): ${saltados}`);
    Logger.log(`❌ Errores: ${errores}`);
    Logger.log(`📊 Total procesado: ${numFilas}`);
    Logger.log('═══════════════════════════════════════════════════════════');
    
    // Mostrar mensaje al usuario
    if (errores === 0 && procesados > 0) {
      Logger.log('🎉 TODOS LOS PDFs SE GENERARON CORRECTAMENTE');
      SpreadsheetApp.getUi().alert(
        `✅ Proceso completado\n\n` +
        `PDFs generados: ${procesados}\n` +
        `Saltados: ${saltados}\n` +
        `Errores: ${errores}`
      );
    } else if (procesados === 0) {
      Logger.log('⚠️ NO SE GENERÓ NINGÚN PDF');
      SpreadsheetApp.getUi().alert(
        `⚠️ No se generó ningún PDF\n\n` +
        `Verifica que las filas seleccionadas tengan estado APROBADO`
      );
    } else {
      Logger.log(`⚠️ ${errores} PDF(s) tuvieron problemas. Revisa el log.`);
      SpreadsheetApp.getUi().alert(
        `⚠️ Proceso completado con errores\n\n` +
        `PDFs generados: ${procesados}\n` +
        `Errores: ${errores}\n\n` +
        `Revisa el log (Ver > Registros) para más detalles`
      );
    }
    
    Logger.log('═══════════════════════════════════════════════════════════');
    
  } catch (error) {
    Logger.log(`\n❌ ERROR GENERAL: ${error.message}`);
    Logger.log(error.stack);
    SpreadsheetApp.getUi().alert(`❌ Error: ${error.message}`);
  }
}




