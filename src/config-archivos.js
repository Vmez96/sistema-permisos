/**
 * CONFIGURACIÓN DEL SISTEMA DE GESTIÓN DE ARCHIVOS
 * Este archivo contiene todas las constantes y configuraciones necesarias
 */

const CONFIG_ARCHIVOS = {
  // IDs de carpetas en Propiedades del script (ver Seguridad.js)
  CARPETA_FORMULARIO_LEGACY: PropertiesService.getScriptProperties().getProperty('LEGACY_FORM_FOLDER_ID') || '',
  CARPETA_FIRMAS_APROBADORES: PropertiesService.getScriptProperties().getProperty('SIGNATURE_FOLDER_ID') || '',
  CARPETA_PDF_FIRMADOS_LEGACY: PropertiesService.getScriptProperties().getProperty('PDF_FOLDER_ID') || '',
  CARPETA_RAIZ_SISTEMA: PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID') || '',
  CARPETA_SOPORTES_EMPLEADOS: PropertiesService.getScriptProperties().getProperty('SUPPORTS_FOLDER_ID') || '',
  CARPETA_PERMISOS_FIRMADOS: PropertiesService.getScriptProperties().getProperty('SIGNED_FOLDER_ID') || '',
  
  // Nombres de hojas
  HOJA_APROBACIONES: 'APROBACIONES',
  HOJA_LOG_ACCESOS: 'LOG_ACCESOS',
  
  // Configuración de nombres de archivos
  FORMATO_NOMBRE_SOPORTE: '{FECHA}_{MOTIVO}',
  FORMATO_NOMBRE_FIRMADO: 'Permiso_FIRMADO_{FECHA}_{MOTIVO}',
  FORMATO_CARPETA_EMPLEADO: '{NOMBRE} - {CEDULA}',
  
  // Índices de columnas (después de instalación)
  COLUMNAS: {
    ID: 0,
    EMAIL: 1,
    CIUDAD: 2,
    CEDULA: 3,
    NOMBRE: 4,
    CARGO: 5,
    AREA: 6,
    JEFE_INMEDIATO: 7,
    NOMINA: 8,
    MOTIVO: 9,
    FECHA_PERMISO: 10,
    HORA_SALIDA: 11,
    HORA_ENTRADA: 12,
    ANEXA_SOPORTE: 13,
    SOPORTES_ADJUNTADOS: 14, // Columna O (vieja)
    ESTADO: 15,
    FECHA_APROBACION: 16,
    FIRMA_APROBADOR: 17,
    APROBADOR: 18,
    EMAIL_APROBADOR: 19,
    URL_PDF: 20, // Columna U (se mantendrá por ahora)
    NOTIFICADO: 21,
    MOTIVO_RECHAZO: 22,
    URL_CONSULTA: 23, // Columna X (se mantendrá por ahora)
    DURACION_PERMISO: 24,
    // NUEVAS COLUMNAS
    ARCHIVO_SOPORTE_ID: 29, // Columna Z
    ARCHIVO_SOPORTE_URL_PREVIEW: 30, // Columna AA
    ARCHIVO_SOPORTE_NOMBRE: 31, // Columna AB
    ARCHIVO_FIRMADO_ID: 32 // Columna AC
  }
};



