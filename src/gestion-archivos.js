/**
 * SISTEMA DE GESTIÓN DE ARCHIVOS
 * Funciones para captura, organización y acceso controlado
 */


function capturarYOrganizarArchivos_(e, datosSolicitud) {
  try {
    Logger.log('Iniciando captura de archivos para permiso ID: ' + datosSolicitud.idUnico);
    
    const archivosCapturados = extraerArchivosDesdeEvento_(e);
    
    if (!archivosCapturados || archivosCapturados.length === 0) {
      Logger.log('No hay archivos adjuntos en esta solicitud');
      return null;
    }
    
    const archivoInfo = archivosCapturados[0];
    Logger.log('Archivo encontrado: ' + archivoInfo.nombre + ' (ID: ' + archivoInfo.id + ')');
    
    const archivoOrganizado = organizarSoporteEmpleado_(
      datosSolicitud.numeroIdentificacion,
      datosSolicitud.nombre,
      datosSolicitud.fechaPermiso,
      datosSolicitud.motivo,
      archivoInfo
    );
    
    actualizarColumnasArchivo_(
      datosSolicitud.idUnico,
      archivoOrganizado.id,
      archivoOrganizado.urlPreview,
      archivoOrganizado.nombre
    );
    
    Logger.log('Archivo organizado exitosamente en: ' + archivoOrganizado.carpetaPath);
    
    return archivoOrganizado;
    
  } catch (error) {
    Logger.log('Error capturando archivos: ' + error.message);
    Logger.log(error.stack);
    return null;
  }
}

function extraerArchivosDesdeEvento_(e) {
  try {
    const archivos = [];
    const nombreColumna = 'Soportes';
    const urlsRaw = e.namedValues[nombreColumna] ? e.namedValues[nombreColumna][0] : '';
    
    if (!urlsRaw || urlsRaw.trim() === '') {
      Logger.log('No se encontraron URLs de archivos en la respuesta');
      return [];
    }
    
    Logger.log('URLs capturadas: ' + urlsRaw);
    
    const urls = urlsRaw.includes(', ') ? urlsRaw.split(', ') : [urlsRaw];
    
    urls.forEach(function(url) {
      try {
        const id = extraerIdDeUrl_(url.trim());
        if (id) {
          const file = DriveApp.getFileById(id);
          archivos.push({
            id: id,
            nombre: file.getName(),
            mimeType: file.getMimeType(),
            tamaño: file.getSize(),
            file: file
          });
          Logger.log('Archivo extraído: ' + file.getName() + ' (' + id + ')');
        } else {
          Logger.log('No se pudo extraer ID de la URL: ' + url);
        }
      } catch (error) {
        Logger.log('Error obteniendo archivo desde URL ' + url + ': ' + error.message);
      }
    });
    
    return archivos;
    
  } catch (error) {
    Logger.log('Error extrayendo archivos del evento: ' + error.message);
    return [];
  }
}




/**
 * Organiza el soporte en la estructura de carpetas
 */
function organizarSoporteEmpleado_(cedula, nombre, fechaPermiso, motivo, archivoInfo) {
  try {
    // 1. Obtener carpeta destino
    const carpetaEmpleado = obtenerCarpetaEmpleado_(cedula, nombre, fechaPermiso);
    
    // 2. Generar nombre de archivo
    const nuevoNombre = generarNombreArchivo_(fechaPermiso, motivo, archivoInfo.nombre);
    
    // 3. Copiar archivo a carpeta organizada
    const archivoCopia = archivoInfo.file.makeCopy(nuevoNombre, carpetaEmpleado);
    
    // 4. Opcional: Eliminar archivo original de carpeta temporal
    // archivoInfo.file.setTrashed(true); // Descomentar si quieres mover en lugar de copiar
    
    // 5. Construir URL de preview
    const urlPreview = `https://drive.google.com/file/d/${archivoCopia.getId()}/preview`;
    
    Logger.log(`✅ Archivo copiado: ${nuevoNombre}`);
    
    return {
      id: archivoCopia.getId(),
      nombre: nuevoNombre,
      urlPreview: urlPreview,
      carpetaPath: obtenerRutaCarpeta_(carpetaEmpleado)
    };
    
  } catch (error) {
    Logger.log(`Error organizando archivo: ${error.message}`);
    throw error;
  }
}


/**
 * Obtiene o crea la carpeta del empleado
 */
function obtenerCarpetaEmpleado_(cedula, nombre, fechaPermiso) {
  const ids = obtenerIDsCarpetas_();
  const carpetaSoportes = DriveApp.getFolderById(ids.soportes);
  
  // Extraer año y mes de la fecha
  const fecha = new Date(fechaPermiso);
  const año = fecha.getFullYear();
  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 
                 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const mes = meses[fecha.getMonth()];
  
  // Navegar: SOPORTES_EMPLEADOS / AÑO / MES
  const carpetaAño = buscarOCrearCarpeta_(carpetaSoportes, año.toString());
  const carpetaMes = buscarOCrearCarpeta_(carpetaAño, mes);
  
  // Crear o buscar carpeta del empleado: "NOMBRE - CEDULA"
  const nombreCarpeta = `${nombre.toUpperCase()} - ${cedula}`;
  const carpetaEmpleado = buscarOCrearCarpeta_(carpetaMes, nombreCarpeta);
  
  return carpetaEmpleado;
}


/**
 * Busca una carpeta por nombre, si no existe la crea
 */
function buscarOCrearCarpeta_(carpetaPadre, nombreCarpeta) {
  const carpetas = carpetaPadre.getFoldersByName(nombreCarpeta);
  
  if (carpetas.hasNext()) {
    return carpetas.next();
  } else {
    return carpetaPadre.createFolder(nombreCarpeta);
  }
}


/**
 * Genera nombre de archivo con formato estándar
 */
function generarNombreArchivo_(fechaPermiso, motivo, nombreOriginal) {
  const fecha = new Date(fechaPermiso);
  const fechaStr = Utilities.formatDate(fecha, 'GMT-5', 'yyyy-MM-dd');
  
  // Limpiar motivo (solo letras y números, máx 30 caracteres)
  const motivoLimpio = motivo
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .replace(/\s+/g, '_')
    .substring(0, 30);
  
  // Obtener extensión del archivo original
  const extension = nombreOriginal.split('.').pop();
  
  return `${fechaStr}_${motivoLimpio}.${extension}`;
}


/**
 * Actualiza columnas de archivo en la hoja APROBACIONES (versión segura)
 */
function actualizarColumnasArchivo_(idPermiso, archivoId, urlPreview, nombreArchivo) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(CONFIG_ARCHIVOS.HOJA_APROBACIONES);
    
    const totalColumnas = hoja.getLastColumn();
    Logger.log(`Total de columnas en hoja: ${totalColumnas}`);
    
    // Verificar que CONFIG tenga los índices
    if (CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_ID === undefined) {
      throw new Error('CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_ID no está definido');
    }
    
    // Buscar fila por ID
    const data = hoja.getDataRange().getValues();
    let fila = -1;
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][CONFIG_ARCHIVOS.COLUMNAS.ID] === idPermiso) {
        fila = i + 1;
        break;
      }
    }
    
    if (fila === -1) {
      throw new Error(`No se encontró el permiso con ID: ${idPermiso}`);
    }
    
    Logger.log(`Fila encontrada: ${fila}`);
    
    // Calcular columnas (getRange usa base 1)
    const colAD = CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_ID + 1;
    const colAE = CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_URL_PREVIEW + 1;
    const colAF = CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_NOMBRE + 1;
    
    Logger.log(`Intentando escribir en columnas: AD=${colAD}, AE=${colAE}, AF=${colAF}`);
    
    // Verificar que las columnas existan
    if (colAD > totalColumnas || colAE > totalColumnas || colAF > totalColumnas) {
      throw new Error(`Las columnas calculadas (${colAD}, ${colAE}, ${colAF}) exceden el total de columnas (${totalColumnas})`);
    }
    
    // Escribir en batch (más eficiente)
    hoja.getRange(fila, colAD, 1, 3).setValues([[
      archivoId,
      urlPreview,
      nombreArchivo
    ]]);
    
    Logger.log(`✅ Columnas actualizadas exitosamente en fila ${fila}`);
    
  } catch (error) {
    Logger.log(`❌ Error actualizando columnas: ${error.message}`);
    Logger.log(error.stack);
    throw error;
  }
}

/**
 * PRUEBA COMPLETA del sistema de gestión de archivos
 * Simula el flujo completo: crear archivo → organizarlo → actualizar hoja
 */
function probarSistemaArchivosCompleto() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    Logger.log('═══════════════════════════════════════');
    Logger.log('🧪 INICIANDO PRUEBA COMPLETA DEL SISTEMA');
    Logger.log('═══════════════════════════════════════\n');
    
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(CONFIG_ARCHIVOS.HOJA_APROBACIONES);
    
    // 1. Obtener un ID de permiso existente (usamos el primero)
    const primerID = hoja.getRange(2, 1).getValue();
    const cedula = hoja.getRange(2, CONFIG_ARCHIVOS.COLUMNAS.CEDULA + 1).getValue();
    const nombre = hoja.getRange(2, CONFIG_ARCHIVOS.COLUMNAS.NOMBRE + 1).getValue();
    const motivo = hoja.getRange(2, CONFIG_ARCHIVOS.COLUMNAS.MOTIVO + 1).getValue();
    
    if (!primerID) {
      Logger.log('❌ No hay datos en la hoja para probar');
      return;
    }
    
    Logger.log('📋 Datos del permiso de prueba:');
    Logger.log(`   ID: ${primerID}`);
    Logger.log(`   Cédula: ${cedula}`);
    Logger.log(`   Nombre: ${nombre}`);
    Logger.log(`   Motivo: ${motivo}\n`);
    
    // 2. Crear archivo de prueba temporal
    Logger.log('📄 Creando archivo de prueba...');
    const contenido = `
    ARCHIVO DE PRUEBA
    ==================
    Sistema: Gestión de Permisos
    Fecha: ${new Date()}
    ID Permiso: ${primerID}
    Empleado: ${nombre}
    `;
    
    const blob = Utilities.newBlob(contenido, 'text/plain', 'soporte_prueba.txt');
    const carpetaTemporal = DriveApp.getRootFolder();
    const archivoPrueba = carpetaTemporal.createFile(blob);
    
    Logger.log(`   ✅ Archivo creado: ${archivoPrueba.getId()}\n`);
    
    // 3. Preparar info del archivo
    const archivoInfo = {
      id: archivoPrueba.getId(),
      nombre: archivoPrueba.getName(),
      mimeType: archivoPrueba.getMimeType(),
      tamaño: archivoPrueba.getSize(),
      file: archivoPrueba
    };
    
    // 4. Organizar archivo en carpetas
    Logger.log('📂 Organizando archivo en estructura de carpetas...');
    
    const resultado = organizarSoporteEmpleado_(
      cedula,
      nombre,
      new Date(),
      motivo,
      archivoInfo
    );
    
    Logger.log('   ✅ Archivo organizado exitosamente');
    Logger.log(`   ID: ${resultado.id}`);
    Logger.log(`   Nombre: ${resultado.nombre}`);
    Logger.log(`   URL: ${resultado.urlPreview}`);
    Logger.log(`   Ruta: ${resultado.carpetaPath}\n`);
    
    // 5. Actualizar columnas en la hoja
    Logger.log('📝 Actualizando columnas en la hoja...');
    
    actualizarColumnasArchivo_(
      primerID,
      resultado.id,
      resultado.urlPreview,
      resultado.nombre
    );
    
    Logger.log('   ✅ Columnas actualizadas\n');
    
    // 6. Verificar que se escribió correctamente
    Logger.log('🔍 Verificando escritura en la hoja...');
    
    const valorAD = hoja.getRange(2, CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_ID + 1).getValue();
    const valorAE = hoja.getRange(2, CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_URL_PREVIEW + 1).getValue();
    const valorAF = hoja.getRange(2, CONFIG_ARCHIVOS.COLUMNAS.ARCHIVO_SOPORTE_NOMBRE + 1).getValue();
    
    Logger.log(`   Columna AD: ${valorAD}`);
    Logger.log(`   Columna AE: ${valorAE}`);
    Logger.log(`   Columna AF: ${valorAF}\n`);
    
    // 7. Limpiar archivo temporal original
    archivoPrueba.setTrashed(true);
    Logger.log('🗑️ Archivo temporal limpiado\n');
    
    // 8. Resumen final
    Logger.log('═══════════════════════════════════════');
    Logger.log('✅✅✅ PRUEBA EXITOSA ✅✅✅');
    Logger.log('═══════════════════════════════════════');
    Logger.log('\n📊 RESUMEN:');
    Logger.log('   ✅ Archivo creado');
    Logger.log('   ✅ Archivo organizado en Drive');
    Logger.log('   ✅ Columnas actualizadas correctamente');
    Logger.log('   ✅ Sistema funcional\n');
    Logger.log('🎯 SIGUIENTE PASO:');
    Logger.log('   Envía un formulario real con archivo adjunto');
    Logger.log('   para probar el flujo automático completo.');
    Logger.log('═══════════════════════════════════════');
    
    return {
      exito: true,
      archivoId: resultado.id,
      archivoNombre: resultado.nombre,
      urlPreview: resultado.urlPreview
    };
    
  } catch (error) {
    Logger.log('\n═══════════════════════════════════════');
    Logger.log('❌❌❌ PRUEBA FALLIDA ❌❌❌');
    Logger.log('═══════════════════════════════════════');
    Logger.log(`Error: ${error.message}`);
    Logger.log(`Stack: ${error.stack}`);
    Logger.log('═══════════════════════════════════════');
    throw error;
  }
}

/**
 * SISTEMA DE GESTIÓN DE PDFs DE PERMISOS
 * Organiza PDFs en carpetas privadas
 */

/**
 * Organiza el PDF generado en la estructura de carpetas
 * y lo comparte solo con el solicitante
 */
function organizarPDFPermiso_(cedula, nombre, fechaPermiso, motivo, idPermiso, pdfBlob, correoSolicitante) {
  try {
    Logger.log(`📁 Organizando PDF para: ${nombre} (${cedula})`);
    
    // 1. Obtener carpeta destino
    const carpetaPDF = obtenerCarpetaPDFPermiso_(cedula, nombre, fechaPermiso);
    
    // 2. Generar nombre de archivo recomendado
    const nombrePDF = generarNombrePDFRecomendado_(fechaPermiso, cedula, nombre, motivo);
    
    // 3. Crear PDF en carpeta organizada
    const archivoPDF = carpetaPDF.createFile(pdfBlob.setName(nombrePDF));
    
    // 4. Compartir solo con el solicitante
    compartirPDFConSolicitante_(archivoPDF, correoSolicitante); // sin enlace público
    
    // 5. Construir URLs
    const urlPDF = archivoPDF.getUrl();
    const urlPreview = `https://drive.google.com/file/d/${archivoPDF.getId()}/preview`;
    
    Logger.log(`✅ PDF guardado: ${nombrePDF}`);
    Logger.log(`   Ruta: ${obtenerRutaCarpeta_(carpetaPDF)}`);
    Logger.log(`   URL: ${urlPDF}`);
    
    return {
      id: archivoPDF.getId(),
      nombre: nombrePDF,
      url: urlPDF,
      urlPreview: urlPreview,
      carpeta: carpetaPDF,
      carpetaPath: obtenerRutaCarpeta_(carpetaPDF)
    };
    
  } catch (error) {
    Logger.log(`❌ Error organizando PDF: ${error.message}`);
    throw error;
  }
}


/**
 * Obtiene o crea la carpeta del PDF del permiso
 * Estructura: PERMISOS_FIRMADOS / AÑO / MES / NOMBRE - CEDULA
 */
function obtenerCarpetaPDFPermiso_(cedula, nombre, fechaPermiso) {
  const carpetaPermisos = DriveApp.getFolderById(CONFIG_ARCHIVOS.CARPETA_PERMISOS_FIRMADOS);
  
  // Extraer año y mes de la fecha
  const fecha = new Date(fechaPermiso);
  const año = fecha.getFullYear();
  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 
                 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const mes = meses[fecha.getMonth()];
  
  // Navegar: PERMISOS_FIRMADOS / AÑO / MES
  const carpetaAño = buscarOCrearCarpeta_(carpetaPermisos, año.toString());
  const carpetaMes = buscarOCrearCarpeta_(carpetaAño, mes);
  
  // Crear o buscar carpeta del empleado: "NOMBRE - CEDULA"
  const nombreCarpeta = `${nombre.toUpperCase()} - ${cedula}`;
  const carpetaEmpleado = buscarOCrearCarpeta_(carpetaMes, nombreCarpeta);
  
  Logger.log(`   📂 Carpeta: ${año}/${mes}/${nombreCarpeta}`);
  
  return carpetaEmpleado;
}


/**
 * Genera nombre de archivo con formato recomendado
 * Formato: FECHA_CEDULA_NOMBRE_MOTIVO.pdf
 * Ejemplo: 2025-12-03_1005123456_JUAN_PEREZ_CITA_MEDICA.pdf
 */
function generarNombrePDFRecomendado_(fechaPermiso, cedula, nombreEmpleado, motivo) {
  const fecha = new Date(fechaPermiso);
  const fechaStr = Utilities.formatDate(fecha, 'GMT-5', 'yyyy-MM-dd');
  
  // Permitir letras con tildes y ñ
  const nombreLimpio = nombreEmpleado
    .replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, '')
    .replace(/\s+/g, '_')
    .substring(0, 30)
    .toUpperCase();
  
  const motivoLimpio = motivo
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ\s]/g, '')
    .replace(/\s+/g, '_')
    .substring(0, 25)
    .toUpperCase();
  
  return `${fechaStr}_${cedula}_${nombreLimpio}_${motivoLimpio}.pdf`;
}

/**
 * El PDF contiene datos personales: no se publica con enlace.
 * Se comparte solo con el solicitante; el resto del acceso lo dan los permisos de la carpeta.
 */
function compartirPDFConSolicitante_(archivoPDF, correoSolicitante) {
  const correo = String(correoSolicitante || '').trim();
  if (!correo) return false;
  try {
    archivoPDF.addViewer(correo);
    return true;
  } catch (error) {
    Logger.log(`   ⚠️ No se pudo compartir el PDF con el solicitante: ${error.message}`);
    return false;
  }
}

/**
 * Obtiene la ruta completa de una carpeta (para logs)
 * (Reutilizada de gestion-archivos.gs)
 */
function obtenerRutaCarpeta_(carpeta) {
  const parents = [];
  let current = carpeta;
  let maxDepth = 10; // Prevenir loops infinitos
  
  try {
    while (current.getParents().hasNext() && maxDepth-- > 0) {
      parents.unshift(current.getName());
      current = current.getParents().next();
    }
  } catch (e) {
    Logger.log(`⚠️ Error obteniendo ruta: ${e.message}`);
  }
  
  return parents.join(' / ');
}


/**
 * FUNCIÓN DE PRUEBA: Verifica la estructura de carpetas
 */
function probarEstructuraPDFs() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    Logger.clear();
    Logger.log('╔═══════════════════════════════════════════════════════════╗');
    Logger.log('║  PRUEBA: ESTRUCTURA DE CARPETAS PDFs                     ║');
    Logger.log('╚═══════════════════════════════════════════════════════════╝\n');
    
    // Datos de prueba
    const cedula = '1005123456';
    const nombre = 'JUAN PEREZ GOMEZ';
    const fechaPrueba = new Date();
    const motivo = 'CITA MEDICA';
    
    Logger.log('📋 Datos de prueba:');
    Logger.log(`   Cédula: ${cedula}`);
    Logger.log(`   Nombre: ${nombre}`);
    Logger.log(`   Fecha: ${fechaPrueba.toLocaleDateString('es-CO')}\n`);
    
    // Obtener carpeta
    Logger.log('📁 Creando estructura de carpetas...');
    const carpeta = obtenerCarpetaPDFPermiso_(cedula, nombre, fechaPrueba);
    
    Logger.log(`   ✅ Carpeta: ${carpeta.getName()}`);
    Logger.log(`   🔗 URL: ${carpeta.getUrl()}\n`);
    
    // Generar nombre de archivo
    const nombrePDF = generarNombrePDFRecomendado_(fechaPrueba, cedula, nombre, motivo);
    Logger.log(`📄 Nombre generado: ${nombrePDF}\n`);
    
    Logger.log('═══════════════════════════════════════════════════════════');
    Logger.log('✅ PRUEBA EXITOSA');
    Logger.log('═══════════════════════════════════════════════════════════');
    
    return { carpeta, nombrePDF };
    
  } catch (error) {
    Logger.log(`\n❌ ERROR: ${error.message}`);
    Logger.log(error.stack);
    return null;
  }
}




