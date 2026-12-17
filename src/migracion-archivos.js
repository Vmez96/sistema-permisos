/**
 * MIGRACIÓN INCREMENTAL - Detecta columnas correctas por nombre
 */
function migrarArchivosPendientesBatch() {
  exigirAdmin_(); // función de mantenimiento: no expuesta a usuarios sin permiso
  try {
    Logger.log('===== INICIANDO MIGRACIÓN INCREMENTAL =====');
    
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(CONFIG_ARCHIVOS.HOJA_APROBACIONES);
    
    const data = hoja.getDataRange().getValues();
    const headers = data.shift();
    
    // DETECTAR COLUMNAS POR NOMBRE (no por posición)
    const colIdArchivo = headers.indexOf('ARCHIVO_SOPORTE_ID');
    const colUrlPreview = headers.indexOf('ARCHIVO_SOPORTE_URL_PREVIEW');
    const colNombre = headers.indexOf('ARCHIVO_SOPORTE_NOMBRE');
    const colSoporteOriginal = headers.indexOf('SOPORTES ADJUNTADOS'); // Columna O
    
    if (colIdArchivo === -1 || colUrlPreview === -1 || colNombre === -1) {
      throw new Error('No se encontraron las columnas de migración. Verifica los nombres de las columnas.');
    }
    
    Logger.log(`✅ Columnas detectadas:`);
    Logger.log(`   - ARCHIVO_SOPORTE_ID: ${columnToLetter_(colIdArchivo + 1)}`);
    Logger.log(`   - ARCHIVO_SOPORTE_URL_PREVIEW: ${columnToLetter_(colUrlPreview + 1)}`);
    Logger.log(`   - ARCHIVO_SOPORTE_NOMBRE: ${columnToLetter_(colNombre + 1)}`);
    Logger.log(`   - SOPORTES ADJUNTADOS: ${columnToLetter_(colSoporteOriginal + 1)}`);
    
    const actualizacionesBatch = [];
    const reporte = [];
    
    let procesados = 0;
    let exitosos = 0;
    let fallos = 0;
    let sinArchivo = 0;
    let yaMigrados = 0;
    
    Logger.log('\n🔍 Fase 1: Identificando archivos pendientes...');
    
    const filasPendientes = [];
    
    for (let i = 0; i < data.length; i++) {
      const fila = data[i];
      const filaReal = i + 2;
      
      // Verificar si ya está migrado (columna ARCHIVO_SOPORTE_ID tiene valor)
      const valorId = fila[colIdArchivo];
      const yaMigrado = valorId && 
                       valorId.toString().trim() !== '' && 
                       valorId !== 'ERROR';
      
      if (yaMigrado) {
        yaMigrados++;
        continue;
      }
      
      // Verificar si tiene archivo para migrar
      const urlSoporte = fila[colSoporteOriginal];
      
      if (!urlSoporte || urlSoporte.trim() === '') {
        sinArchivo++;
        continue;
      }
      
      filasPendientes.push({
        index: i,
        filaReal: filaReal,
        fila: fila
      });
    }
    
    Logger.log(`\n📊 ESTADO ACTUAL:`);
    Logger.log(`   Total registros: ${data.length}`);
    Logger.log(`   ✅ Ya migrados: ${yaMigrados}`);
    Logger.log(`   📭 Sin archivo: ${sinArchivo}`);
    Logger.log(`   🔄 Pendientes: ${filasPendientes.length}`);
    
    if (filasPendientes.length === 0) {
      Logger.log('\n✅ No hay archivos pendientes de migrar');
      return {
        yaMigrados,
        sinArchivo,
        pendientes: 0,
        exitosos: 0,
        fallos: 0
      };
    }
    
    // FASE 2: PROCESAR PENDIENTES
    Logger.log('\n📂 Fase 2: Procesando archivos pendientes...\n');
    
    for (let item of filasPendientes) {
      const { filaReal, fila } = item;
      procesados++;
      
      try {
        const urlSoporte = fila[colSoporteOriginal];
        const archivoId = extraerIdDeUrl_(urlSoporte);
        
        if (!archivoId) {
          throw new Error('No se pudo extraer ID de la URL');
        }
        
        const archivo = DriveApp.getFileById(archivoId);
        
        // Buscar índices de CEDULA, NOMBRE, FECHA_PERMISO, MOTIVO
        const idxCedula = headers.indexOf('CEDULA') !== -1 ? headers.indexOf('CEDULA') : 3;
        const idxNombre = headers.indexOf('NOMBRE') !== -1 ? headers.indexOf('NOMBRE') : 4;
        const idxFecha = headers.indexOf('FECHA_PERMISO') !== -1 ? headers.indexOf('FECHA_PERMISO') : 10;
        const idxMotivo = headers.indexOf('MOTIVO') !== -1 ? headers.indexOf('MOTIVO') : 9;
        
        const resultado = organizarArchivoExistente_(
          fila[idxCedula],
          fila[idxNombre],
          fila[idxFecha],
          fila[idxMotivo],
          archivo
        );
        
        // Guardar en batch con las columnas correctas
        actualizacionesBatch.push({
          fila: filaReal,
          columnas: [
            { col: colIdArchivo + 1, valor: resultado.id },
            { col: colUrlPreview + 1, valor: resultado.urlPreview },
            { col: colNombre + 1, valor: resultado.nombre }
          ]
        });
        
        exitosos++;
        reporte.push({
          fila: filaReal,
          empleado: fila[idxNombre],
          estado: 'EXITOSO',
          archivo: resultado.nombre
        });
        
        if (procesados % 50 === 0) {
          Logger.log(`⏳ Procesados ${procesados}/${filasPendientes.length}...`);
          Utilities.sleep(1000);
        }
        
      } catch (error) {
        fallos++;
        
        actualizacionesBatch.push({
          fila: filaReal,
          columnas: [
            { col: colIdArchivo + 1, valor: 'ERROR' },
            { col: colUrlPreview + 1, valor: '' },
            { col: colNombre + 1, valor: error.message }
          ]
        });
        
        reporte.push({
          fila: filaReal,
          empleado: fila[headers.indexOf('NOMBRE')],
          estado: 'FALLO',
          error: error.message
        });
      }
    }
    
    // FASE 3: ESCRIBIR EN BATCH
    Logger.log('\n📝 Fase 3: Escribiendo actualizaciones en batch...');
    
    if (actualizacionesBatch.length > 0) {
      escribirActualizacionesBatchPorColumna_(hoja, actualizacionesBatch);
    }
    
    // Reporte final
    const resumen = `
╔═══════════════════════════════════════════════════════════════╗
║           REPORTE DE MIGRACIÓN INCREMENTAL                    ║
╚═══════════════════════════════════════════════════════════════╝

📊 RESUMEN:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Total de registros: ${data.length}
✅ Ya migrados anteriormente: ${yaMigrados}
📭 Sin archivo adjunto: ${sinArchivo}
🔄 Procesados ahora: ${procesados}
✅ Exitosos: ${exitosos}
❌ Fallos: ${fallos}

Tasa de éxito: ${procesados > 0 ? ((exitosos / procesados) * 100).toFixed(2) : 0}%

${fallos > 0 ? `
⚠️ REGISTROS CON ERROR (primeros 20):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${reporte.filter(r => r.estado === 'FALLO').slice(0, 20).map(r => 
  `Fila ${r.fila}: ${r.empleado} - ${r.error}`
).join('\n')}
${fallos > 20 ? `\n... y ${fallos - 20} errores más` : ''}
` : '✅ Todos los archivos pendientes migrados exitosamente'}

╚═══════════════════════════════════════════════════════════════╝
    `;
    
    Logger.log(resumen);
    
    return {
      yaMigrados,
      sinArchivo,
      procesados,
      exitosos,
      fallos,
      reporte
    };
    
  } catch (error) {
    Logger.log(`❌ ERROR CRÍTICO: ${error.message}`);
    Logger.log(error.stack);
    throw error;
  }
}


/**
 * Escribe actualizaciones en batch por columna específica
 */
function escribirActualizacionesBatchPorColumna_(hoja, actualizaciones) {
  const BATCH_SIZE = 500;
  const totalBatches = Math.ceil(actualizaciones.length / BATCH_SIZE);
  
  Logger.log(`Escribiendo ${actualizaciones.length} filas en ${totalBatches} lotes...`);
  
  for (let i = 0; i < actualizaciones.length; i += BATCH_SIZE) {
    const batch = actualizaciones.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    
    Logger.log(`📦 Lote ${batchNum}/${totalBatches}: ${batch.length} filas`);
    
    // Escribir cada actualización
    batch.forEach(item => {
      item.columnas.forEach(col => {
        hoja.getRange(item.fila, col.col).setValue(col.valor);
      });
    });
    
    if (i + BATCH_SIZE < actualizaciones.length) {
      Utilities.sleep(500);
    }
  }
  
  Logger.log('✅ Todas las actualizaciones escritas');
}


/**
 * Convierte número de columna a letra
 */
function columnToLetter_(column) {
  let temp, letter = '';
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}


// Funciones auxiliares
function extraerIdDeUrl_(url) {
  try {
    const patterns = [
      /\/file\/d\/([a-zA-Z0-9_-]+)/,
      /id=([a-zA-Z0-9_-]+)/,
      /open\?id=([a-zA-Z0-9_-]+)/
    ];
    
    for (let pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) return match[1];
    }
    return null;
  } catch (error) {
    return null;
  }
}

function organizarArchivoExistente_(cedula, nombre, fechaPermiso, motivo, archivo) {
  const carpetaEmpleado = obtenerCarpetaEmpleado_(cedula, nombre, fechaPermiso);
  const nuevoNombre = generarNombreArchivo_(fechaPermiso, motivo, archivo.getName());
  const archivoCopia = archivo.makeCopy(nuevoNombre, carpetaEmpleado);
  
  return {
    id: archivoCopia.getId(),
    nombre: nuevoNombre,
    urlPreview: `https://drive.google.com/file/d/${archivoCopia.getId()}/preview`
  };
}
