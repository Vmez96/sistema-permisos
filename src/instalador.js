/**
 * SCRIPT DE INSTALACIÓN DEL SISTEMA
 * Ejecutar UNA SOLA VEZ para crear toda la infraestructura
 */

function instalarSistemaArchivos() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    Logger.log('===== INICIANDO INSTALACIÓN DEL SISTEMA =====');
    
    // PASO 1: Crear estructura de carpetas
    Logger.log('Paso 1: Creando estructura de carpetas...');
    const carpetas = crearEstructuraCarpetas_();
    Logger.log(`✅ Carpetas creadas. ID raíz: ${carpetas.raiz.getId()}`);
    
    // PASO 2: Agregar columnas nuevas a APROBACIONES
    Logger.log('Paso 2: Agregando columnas nuevas a hoja APROBACIONES...');
    agregarColumnasNuevas_();
    Logger.log('✅ Columnas agregadas correctamente');
    
    // PASO 3: Crear hoja de auditoría
    Logger.log('Paso 3: Creando hoja LOG_ACCESOS...');
    crearHojaAuditoria_();
    Logger.log('✅ Hoja de auditoría creada');
    
    // PASO 4: Guardar IDs en PropertiesService
    Logger.log('Paso 4: Guardando configuración...');
    guardarConfiguracionCarpetas_(carpetas);
    Logger.log('✅ Configuración guardada');
    
    // PASO 5: Generar reporte de instalación
    const reporte = generarReporteInstalacion_(carpetas);
    Logger.log('\n' + reporte);
    
    Logger.log('\n===== INSTALACIÓN COMPLETADA EXITOSAMENTE =====');
    
    return {
      exito: true,
      carpetas: carpetas,
      reporte: reporte
    };
    
  } catch (error) {
    Logger.log(`❌ ERROR EN INSTALACIÓN: ${error.message}`);
    Logger.log(error.stack);
    throw error;
  }
}


/**
 * Crea la estructura completa de carpetas
 */
function crearEstructuraCarpetas_() {
  const carpetaRaiz = DriveApp.createFolder('SISTEMA_PERMISOS');
  
  // Crear carpetas principales
  const carpetaSoportes = carpetaRaiz.createFolder('SOPORTES_EMPLEADOS');
  const carpetaFirmados = carpetaRaiz.createFolder('PERMISOS_FIRMADOS');
  
  // Crear estructura de años y meses
  const años = [2024, 2025];
  const meses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  
  años.forEach(año => {
    const carpetaAñoSoportes = carpetaSoportes.createFolder(año.toString());
    const carpetaAñoFirmados = carpetaFirmados.createFolder(año.toString());
    
    meses.forEach(mes => {
      carpetaAñoSoportes.createFolder(mes);
      carpetaAñoFirmados.createFolder(mes);
    });
  });
  
  Logger.log(`✅ Estructura de carpetas creada: ${años.length} años × ${meses.length} meses`);
  
  return {
    raiz: carpetaRaiz,
    soportes: carpetaSoportes,
    firmados: carpetaFirmados
  };
}


/**
 * Agrega las 4 columnas nuevas al final de APROBACIONES
 */
function agregarColumnasNuevas_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName(CONFIG_ARCHIVOS.HOJA_APROBACIONES);
  
  if (!hoja) {
    throw new Error('No se encontró la hoja APROBACIONES');
  }
  
  const ultimaColumna = hoja.getLastColumn();
  const headers = [
    'ARCHIVO_SOPORTE_ID',
    'ARCHIVO_SOPORTE_URL_PREVIEW',
    'ARCHIVO_SOPORTE_NOMBRE',
    'ARCHIVO_FIRMADO_ID'
  ];
  
  // Agregar headers en fila 1
  hoja.getRange(1, ultimaColumna + 1, 1, headers.length).setValues([headers]);
  
  // Formatear headers (negrita, centrado)
  hoja.getRange(1, ultimaColumna + 1, 1, headers.length)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setBackground('#E8EAED');
  
  Logger.log(`✅ Agregadas ${headers.length} columnas nuevas (${String.fromCharCode(65 + ultimaColumna)} - ${String.fromCharCode(65 + ultimaColumna + headers.length - 1)})`);
}


/**
 * Crea la hoja de auditoría LOG_ACCESOS
 */
function crearHojaAuditoria_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Verificar si ya existe
  let hoja = ss.getSheetByName(CONFIG_ARCHIVOS.HOJA_LOG_ACCESOS);
  if (hoja) {
    Logger.log('⚠️ Hoja LOG_ACCESOS ya existe, se omite creación');
    return;
  }
  
  // Crear nueva hoja
  hoja = ss.insertSheet(CONFIG_ARCHIVOS.HOJA_LOG_ACCESOS);
  
  // Headers
  const headers = [
    'Timestamp',
    'Usuario Email',
    'Tipo Usuario',
    'ID Permiso',
    'Accion',
    'Tipo Archivo',
    'Resultado',
    'IP',
    'User Agent'
  ];
  
  hoja.getRange(1, 1, 1, headers.length).setValues([headers]);
  
  // Formatear
  hoja.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setBackground('#4285F4')
    .setFontColor('#FFFFFF');
  
  // Ajustar anchos
  hoja.setColumnWidth(1, 150); // Timestamp
  hoja.setColumnWidth(2, 200); // Email
  hoja.setColumnWidth(4, 120); // ID Permiso
  hoja.setColumnWidth(9, 250); // User Agent
  
  // Freeze header
  hoja.setFrozenRows(1);
  
  Logger.log('✅ Hoja LOG_ACCESOS creada con formato');
}


/**
 * Guarda IDs de carpetas en PropertiesService
 */
function guardarConfiguracionCarpetas_(carpetas) {
  const props = PropertiesService.getScriptProperties();
  
  props.setProperties({
    'CARPETA_RAIZ_SISTEMA_ID': carpetas.raiz.getId(),
    'CARPETA_SOPORTES_EMPLEADOS_ID': carpetas.soportes.getId(),
    'CARPETA_PERMISOS_FIRMADOS_ID': carpetas.firmados.getId()
  });
  
  Logger.log('✅ IDs guardados en PropertiesService');
}


/**
 * Genera reporte de instalación
 */
function generarReporteInstalacion_(carpetas) {
  const urls = {
    raiz: carpetas.raiz.getUrl(),
    soportes: carpetas.soportes.getUrl(),
    firmados: carpetas.firmados.getUrl()
  };
  
  return `
╔═══════════════════════════════════════════════════════════════╗
║         REPORTE DE INSTALACIÓN - SISTEMA DE ARCHIVOS          ║
╚═══════════════════════════════════════════════════════════════╝

📁 CARPETAS CREADAS:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

✅ Carpeta Raíz: ${carpetas.raiz.getName()}
   ID: ${carpetas.raiz.getId()}
   URL: ${urls.raiz}

✅ Soportes Empleados: ${carpetas.soportes.getName()}
   ID: ${carpetas.soportes.getId()}
   Subcarpetas: 2024, 2025 (con 12 meses cada una)

✅ Permisos Firmados: ${carpetas.firmados.getName()}
   ID: ${carpetas.firmados.getId()}
   Subcarpetas: 2024, 2025 (con 12 meses cada una)

📊 COLUMNAS AGREGADAS A APROBACIONES:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

✅ Columna Z: ARCHIVO_SOPORTE_ID
✅ Columna AA: ARCHIVO_SOPORTE_URL_PREVIEW
✅ Columna AB: ARCHIVO_SOPORTE_NOMBRE
✅ Columna AC: ARCHIVO_FIRMADO_ID

📋 HOJA DE AUDITORÍA:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

✅ Hoja LOG_ACCESOS creada
   Columnas: 9 (Timestamp, Usuario, Acción, Resultado, etc.)

⚙️ PRÓXIMOS PASOS:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. Ejecutar actualizarCodeGS() para modificar captura de archivos
2. Ejecutar migrarArchivosExistentes() para organizar 261 archivos
3. Probar con 1 solicitud nueva desde el formulario
4. Verificar que el archivo se organiza automáticamente

╚═══════════════════════════════════════════════════════════════╝
  `;
}


/**
 * Función auxiliar: Obtener IDs guardados
 */
function obtenerIDsCarpetas_() {
  const props = PropertiesService.getScriptProperties();
  
  return {
    raiz: props.getProperty('CARPETA_RAIZ_SISTEMA_ID'),
    soportes: props.getProperty('CARPETA_SOPORTES_EMPLEADOS_ID'),
    firmados: props.getProperty('CARPETA_PERMISOS_FIRMADOS_ID')
  };
}
