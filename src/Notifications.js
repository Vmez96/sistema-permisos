/**
 * Barre la hoja de cálculo en busca de permisos pendientes y envía un recordatorio
 * agrupado por aprobador a un espacio de Google Chat.
 */
function enviarRecordatorioDePendientes() {
  exigirEjecucionInterna_();
  try {
    // 1. Obtener la URL del webhook de forma segura desde las propiedades del script
    const webhookUrl = PropertiesService.getScriptProperties().getProperty('GOOGLE_CHAT_WEBHOOK_URL');
    if (!webhookUrl) {
      throw new Error("La URL del webhook de Google Chat no está configurada.");
    }

    // 2. Leer los datos de la hoja de cálculo usando la configuración central
    // Se asume que CONFIG_PERMISOS está definido en otro archivo del proyecto (ej. approvals.gs)
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG_PERMISOS.SHEET_NAME);
    if (!hoja) {
        Logger.log(`Error: No se encontró la hoja '${CONFIG_PERMISOS.SHEET_NAME}'`);
        return;
    }
    
    const data = hoja.getDataRange().getValues();
    const headers = data.shift();
    
    // ✅ FIX: Se crea un índice dinámico y robusto para las columnas, igual que en approvals.gs
    const idx = {};
    headers.forEach((header, i) => { idx[header.trim()] = i; });

    // 3. Agrupar los permisos pendientes por cada aprobador
    const pendientesPorAprobador = {};
    
    data.forEach(row => {
      // ✅ FIX: La comprobación del estado ahora es insensible a mayúsculas y espacios
      const estado = String(row[idx['ESTADO']] || '').trim().toLowerCase();
      
      if (estado === 'pendiente') {
        const aprobadorEmail = String(row[idx['EMAIL_APROBADOR']] || '').trim();
        
        if (!aprobadorEmail) return; // Si no hay email, no se puede notificar

        const permisoId = row[idx['ID']];
        
        if (!pendientesPorAprobador[aprobadorEmail]) {
          pendientesPorAprobador[aprobadorEmail] = {
            nombre: row[idx['APROBADOR']] || aprobadorEmail,
            permisos: []
          };
        }
        // ✅ CAMBIO: Ahora solo se guarda el ID del permiso
        pendientesPorAprobador[aprobadorEmail].permisos.push(permisoId);
      }
    });

    // 4. Generar y enviar una tarjeta por cada aprobador con pendientes
    if (Object.keys(pendientesPorAprobador).length === 0) {
      Logger.log("No hay permisos pendientes para notificar.");
      return;
    }

    const appUrl = obtenerURLProduccion_();

    for (const emailAprobador in pendientesPorAprobador) {
      const dataAprobador = pendientesPorAprobador[emailAprobador];
      const nombreAprobador = dataAprobador.nombre;
      const permisos = dataAprobador.permisos;
      
      // ✅ CAMBIO: La lista de permisos ahora solo muestra el ID.
      let listaDePermisos = permisos.map(id => `• ID: ${id}`).join('\n');

      const payload = {
        "cardsV2": [{
          "cardId": "recordatorio-permisos-" + new Date().getTime(),
          "card": {
            "header": {
              "title": "Recordatorio de Permisos Pendientes",
              "subtitle": `Para: ${nombreAprobador}`,
              "imageUrl": "https://cdn-icons-png.flaticon.com/128/438/438908.png",
              "imageType": "CIRCLE"
            },
            "sections": [{
              "widgets": [
                { "textParagraph": { "text": `Hola <b>${nombreAprobador.split(' ')[0]}</b>, tienes <b>${permisos.length}</b> solicitud(es) de permiso pendientes de tu revisión:` } },
                { "textParagraph": { "text": listaDePermisos } },
                { "buttonList": { "buttons": [{
                  "text": "GESTIONAR PERMISOS",
                  "onClick": { "openLink": { "url": appUrl } }
                }]}
              }]
            }]
          }
        }]
      };

      const options = {
        'method': 'post',
        'contentType': 'application/json',
        'payload': JSON.stringify(payload)
      };
      
      UrlFetchApp.fetch(webhookUrl, options);
      Logger.log(`Recordatorio enviado a ${nombreAprobador} para ${permisos.length} permisos.`);
      
      // Pausa para respetar la cuota de envío de Google Chat
      Utilities.sleep(2100);
    }

  } catch (e) {
    Logger.log("Error en enviarRecordatorioDePendientes: " + e.message + "\n" + e.stack);
  }
}
