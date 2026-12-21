# Sistema de gestión de permisos laborales

Sistema en **Google Apps Script** para solicitar, aprobar y consultar permisos laborales. Incluye formulario, panel web para aprobadores con firma digital, PDF del permiso, portal (PWA) para que cada colaborador consulte sus solicitudes, recordatorios y reporte semanal.

## Problema

Los permisos se pedían por formulario, pero la aprobación se hacía por correo o en papel. No había registro de quién aprobó, los soportes quedaban dispersos y cada colaborador tenía que preguntar el estado de su solicitud.

## Qué hice

- **Solicitud por formulario:** un trigger valida la cédula contra la base de colaboradores, calcula la duración, asigna el aprobador y le avisa.
- **Panel de aprobación** (`index.html`, React vía CDN): pendientes, historial y dashboard según el rol. El aprobador firma dibujando o subiendo una imagen.
- **PDF del permiso** con la firma, organizado en carpetas por año y mes, y soportes de los colaboradores ordenados en Drive.
- **Portal del colaborador** (`index-pwa.html`, instalable como PWA) para consultar sus solicitudes.
- **Recordatorios** a Google Chat y **reporte semanal** por correo.
- **Auditoría de seguridad y corrección de esta versión pública:**
  - acceso restringido al dominio de Workspace (`DOMAIN`) en lugar de anónimo;
  - el portal ya no entrega datos solo con la cédula: la cédula debe coincidir con el correo de la sesión;
  - solo el aprobador asignado o un administrador puede aprobar o rechazar, y solo solicitudes pendientes, con bloqueo para evitar decisiones dobles;
  - la auditoría se registra en el servidor; el navegador ya no puede escribir entradas;
  - los PDF ya no se publican con enlace: se comparten solo con el solicitante;
  - firma validada (PNG o JPG, máximo 5 MB);
  - handlers de triggers y funciones de mantenimiento protegidos; funciones internas privadas (sufijo `_`);
  - mensajes del servidor insertados como texto en el navegador (sin XSS);
  - se eliminaron funciones duplicadas y correos, IDs y URL escritos en el código.

## Resultado

### Impacto medido

El consolidado del 1 de enero al 20 de diciembre de 2026 registró **2.052** casos. **2.038 (99,3 %)** tenían estado final: 1.813 aprobados, 224 rechazados y 1 cancelado. El indicador mide cierre del flujo, no tiempo de respuesta.

### Qué permite el sistema

- El flujo permite registrar el aprobador, la fecha y la firma, y generar el PDF cuando corresponde.
- El colaborador consulta el estado desde el celular.
- Los pendientes se recuerdan solos y la gerencia recibe un resumen semanal.

## Estructura

| Archivo | Rol |
|---|---|
| `src/Código.js` | Trigger del formulario, `doGet`, portal PWA y configuración de la URL |
| `src/aprovals.js` | Panel de aprobación: roles, pendientes, historial, aprobar, rechazar y PDF |
| `src/Seguridad.js` | Propiedades del script, sesión, roles y validación de firma |
| `src/gestion-archivos.js`, `src/migracion-archivos.js` | Organización de PDF y soportes en Drive |
| `src/Notifications.js` | Recordatorios a Google Chat |
| `src/informe.js` | Reporte semanal por correo |
| `src/instalador.js`, `src/test.js` | Instalación de carpetas y pruebas en Apps Script |
| `src/*.html` | Panel, portal PWA, service worker y plantilla del PDF |
| `tests/seguridad.test.js` | Pruebas locales de control de acceso |

## Configuración

1. Crea la hoja con el formulario vinculado y las pestañas `APROBACIONES`, `Configuracion`, `DB` y `Auditoria`.
2. Sube el código con [clasp](https://github.com/google/clasp). Necesitas tu propio `.clasp.json`.
3. En **Propiedades del script**, define:
   - `ALLOWED_DOMAIN`, `SUPERADMIN_EMAIL`, `ADMIN_EMAIL`;
   - `EMAIL_ALIAS` (opcional): alias verificado en Gmail para enviar notificaciones;
   - `REPORT_EMAIL`, `REPORT_TEST_EMAIL`;
   - `SIGNATURE_FOLDER_ID`, `PDF_FOLDER_ID`, `ROOT_FOLDER_ID`, `SUPPORTS_FOLDER_ID`, `SIGNED_FOLDER_ID`, `LEGACY_FORM_FOLDER_ID`;
   - `GOOGLE_CHAT_WEBHOOK_URL`.
4. Ejecuta `instalarSistemaArchivos` y despliega la web app con acceso para tu dominio. Luego guarda la URL con `guardarURLProduccion(url)`.
5. Instala los triggers del formulario, de recordatorios y del reporte semanal.

```bash
npm test   # node --test tests/seguridad.test.js
```

El repositorio no incluye datos, plantillas ni IDs reales.

## Tecnologías

Google Apps Script · Google Sheets, Forms, Drive, Gmail y Chat · HTML Service · React 18 (CDN) · Tailwind CSS · PWA · clasp · Node (pruebas)

Autor: [Victor Manuel Meza León](https://www.vm3z.com). Software propietario; ver [LICENSE](LICENSE).
