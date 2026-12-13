# Prompt maestro y guía de relevo — Etapa D móvil Android (para OpenCode)

Actúa como desarrollador senior de Angular 21, TypeScript y Capacitor 8 trabajando en el repositorio `Cacao Observa` (`https://github.com/xGustavozzz/cacao_proy`). Tu tarea es **completar el pulido de interfaz móvil, la pantalla de configuración de URL del servidor y la verificación en Android Studio / teléfono físico**, partiendo directamente de la arquitectura móvil base ya implementada y probada por Vladimir en la rama `feat/movil-android-capacitor`.

Antes de editar cualquier archivo:
1. Lee `README.md`, `CONTRIBUTING.md`, `docs/hoja-ruta.md` (Etapa D), `docs/vision-y-alcance.md` y `specs/014-movil-android-capacitor/spec.md`.
2. Comprueba `git status` y verifica que trabajas sobre la rama integrada con los avances previos de `feat/movil-android-capacitor` (o una rama derivada de ella / de `main` una vez fusionada).

---

## 1. Lo que YA está implementado, probado y funcionando (NO lo reescribas)

Vladimir dejó construida toda la infraestructura dura de red, empaquetado nativo y captura con cámara en Android:

### A. Backend (FastAPI — CORS explícito para Capacitor)
- `backend/app/config.py` y `backend/.env.example`:
  - `allowed_origins` ya incluye los orígenes del WebView de Capacitor: `"http://localhost"`, `"https://localhost"` y `"capacitor://localhost"`.
- `backend/app/main.py`:
  - `CORSMiddleware` configurado con lista estricta `get_settings().allowed_origins`, `allow_credentials=True`, métodos `["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"]` y cabeceras `["Content-Type", "X-CSRF-Token", "Accept"]`.
- `backend/tests/test_cors_mobile.py`:
  - Pruebas unitarias que verifican preflight `OPTIONS` permitido para Capacitor y bloqueado para orígenes externos.

### B. Frontend — Capa de red y configuración móvil
- `frontend/src/app/mobile/mobile-config.service.ts`:
  - `CLAVE_API_BASE_URL = 'cacao_api_base_url'` y `URL_EMULADOR_ANDROID = 'http://10.0.2.2:8000'`.
  - Signals públicos:
    - `entornoNativo = signal<boolean>(...)` (detecta `Capacitor.isNativePlatform()`).
    - `apiBaseUrl = signal<string>(...)` (vacío `''` en navegador web para conservar el proxy `/api`, y `'http://10.0.2.2:8000'` por defecto en Android nativo salvo que haya una URL guardada en `localStorage`).
  - Métodos listos para consumir desde la UI:
    - `esEntornoNativo(): boolean`
    - `normalizarUrl(url: string): string` (valida que sea `http://` o `https://`, limpia espacios/barras y lanza `Error` legible si es inválida o usa esquemas inseguros).
    - `establecerApiBaseUrl(url: string): void` (normaliza, actualiza el signal y guarda en `localStorage`).
    - `restablecer(): void` (limpia `localStorage` y restaura el valor por defecto según plataforma).
    - `resolverUrl(ruta: string): string` (antepone `apiBaseUrl()` a rutas `/api/...`).
- `frontend/src/app/mobile/api-base-url.interceptor.ts` y `frontend/src/app/app.config.ts`:
  - `apiBaseUrlInterceptor` registrado **después** de `sessionInterceptor` (`withInterceptors([sessionInterceptor, apiBaseUrlInterceptor])`), de modo que `sessionInterceptor` adjunta `withCredentials: true` y `X-CSRF-Token` sobre `/api/...` y luego `apiBaseUrlInterceptor` reescribe la URL destino cuando la app corre en Android.
- `frontend/src/app/mobile/mobile-config.spec.ts`:
  - 5 pruebas unitarias aprobadas.

### C. Empaquetado nativo Capacitor 8 y Android
- `frontend/package.json`:
  - Dependencias instaladas: `@capacitor/core`, `@capacitor/android`, `@capacitor/cli`, `@capacitor/camera` (`8.x`).
  - Scripts añadidos: `"mobile:sync": "ng build && cap sync android"` y `"mobile:open": "cap open android"`.
- `frontend/capacitor.config.ts`:
  - `appId: 'ec.edu.utmach.cacaoobserva'`, `appName: 'Cacao Observa'`, `webDir: 'dist/frontend/browser'`, `server: { androidScheme: 'http', cleartext: true }`, `CapacitorCookies: { enabled: true }`.
- `frontend/android/`:
  - Proyecto nativo completo generado y sincronizado.
  - `frontend/android/app/src/main/AndroidManifest.xml` ya incluye `android:usesCleartextTraffic="true"` y los permisos `INTERNET`, `CAMERA`, `READ_MEDIA_IMAGES` y `READ_EXTERNAL_STORAGE` (`maxSdkVersion="32"`).

### D. Cámara nativa y resolución de imágenes en WebView
- `frontend/src/app/mobile/camera.service.ts` (+ `camera.service.spec.ts`):
  - `CAPACITOR_CAMERA` (`InjectionToken` envuelto para evitar efectos del Proxy en tests/teardown de Angular).
  - `base64AArchivo(base64, formato, nombreBase)`: convierte la captura a `File` JPEG o PNG listo para `FormData`.
  - `CameraService`: `nativo`, `esDisponibleNativo()`, `capturarFotografia('camara' | 'galeria')` con `CameraResultType.Base64`, `correctOrientation: true`, retorno `null` al cancelar y propagación limpia de errores de permisos.
- `frontend/src/app/pages/registrar-observacion/`:
  - En entorno nativo muestra botones **Tomar fotografía** y **Elegir de galería** sobre el `<input type="file" capture="environment">`, reutilizando las validaciones de 5 MiB y JPEG/PNG.
- `DetalleObservacion`, `HistorialObservaciones` y `CaseDetailPage`:
  - Ya resuelven `[src]="resolverImagen(...)"` usando `MobileConfigService.resolverUrl(...)` para mostrar fotos desde el servidor en Android.

Estado comprobado de pruebas al entregar este relevo: **18 archivos de prueba, 106 pruebas unitarias en verde en Angular (`npm test -- --watch=false`)** y build Android sincronizado (`npm run mobile:sync`).

---

## 2. Reglas estrictas (Qué NO debes romper)

1. **Seguridad de sesiones y CORS:**
   - NO guardes tokens de sesión ni contraseñas en `localStorage` ni en `Preferences`. `cacao_api_base_url` es **únicamente** para la URL del servidor (`http://...`). La sesión sigue viviendo en la cookie `HttpOnly` `cacao_session` + cabecera `X-CSRF-Token`.
   - NO abras `ALLOWED_ORIGINS` a `["*"]` en FastAPI. Si pruebas desde otra IP o dominio, añádelo explícitamente en `backend/.env` sin exponer secretos en Git.
2. **Retrocompatibilidad web:**
   - En navegador de escritorio (`esEntornoNativo() === false`), todas las peticiones deben seguir saliendo como rutas relativas `/api/...` por el proxy de Angular sin exigir configuración manual de IP.
3. **Respeto al alcance clínico/agronómico:**
   - Conserva en todas las vistas la leyenda `Resultado orientativo, sujeto a revisión` y la advertencia `Revisión humana obligatoria` cuando `resultado.revision_requerida` sea `true`. Nunca presentes la salida del modelo como diagnóstico definitivo.
4. **Control de Git:**
   - NO subas `frontend/android/app/src/main/assets/public/`, `build/`, `.gradle/`, `local.properties` ni archivos `.apk` a Git.
   - NO rompas ninguna de las 106 pruebas existentes de Angular ni las pruebas de `pytest` del backend.

---

## 3. Tareas detalladas que debes implementar tú (con OpenCode)

### Tarea 1 — Pantalla / Sección visual de "Configuración del servidor" (URL del Backend)
**Problema que resuelve:** En el emulador de Android funciona `http://10.0.2.2:8000`, pero en un teléfono Android real por Wi-Fi el usuario necesita cambiar la URL a la IP local del servidor (ej. `http://192.168.1.45:8000`) o a una URL HTTPS sin tener que recompilar el `.apk`.

**Qué implementar:**
1. Crea un componente reutilizable, por ejemplo `frontend/src/app/mobile/server-config.component.ts` (standalone), que inyecte `MobileConfigService` y `HttpClient`:
   - Muestra la URL activa actual (`mobileConfig.apiBaseUrl()` o `"Proxy web (/api)"` si está vacío).
   - Permite editar la URL en un `<input type="url">` y guardar llamando a `mobileConfig.establecerApiBaseUrl(valor)` dentro de un `try/catch` para mostrar en pantalla el mensaje de error si `normalizarUrl` lo rechaza.
   - Incluye un botón **"Probar conexión"** que haga `GET /api/health` (con `timeout(5000)`), mostrando visualmente si la API respondió `ok` o el detalle del fallo de red.
   - Incluye un botón **"Restablecer por defecto"** que llame a `mobileConfig.restablecer()`.
2. Integra este componente de forma limpia (idealmente plegable o en tarjeta secundaria para no estorbar en web, o visible automáticamente cuando `mobileConfig.entornoNativo()` sea `true`, con un enlace/botón discreto en web por si se quiere probar):
   - En [`LoginPage`](file:///C:/Users/vladi/Documents/GitHub/cacao_proy/frontend/src/app/platform/pages/login.ts) (`/acceso`), para poder apuntar al servidor **antes** de iniciar sesión.
   - En [`ProfilePage`](file:///C:/Users/vladi/Documents/GitHub/cacao_proy/frontend/src/app/platform/pages/profile.ts) (`/cuenta`), para cambiar o verificar la conexión estando autenticado.
3. **Criterio de aceptación:** Escribir pruebas unitarias (`server-config.spec.ts`) verificando guardado de IP LAN válida, rechazo de URL inválida, botón "Restablecer" y prueba exitosa/fallida contra `/api/health` con `HttpTestingController`.

---

### Tarea 2 — Barra de navegación móvil inferior (Bottom Navigation) y pulido táctil (360px–390px)
**Problema que resuelve:** La barra superior `<header class="barra">` actual de `app.html` tiene muchos enlaces horizontales cuando hay sesión abierta (`Panel`, `Parcelas`, `Historial`, `Seguimiento`, `Registrar`, `Usuarios`, `Auditoría`, `Mi cuenta`, `Salir`), lo que resulta incómodo con el pulgar en un teléfono Android.

**Qué implementar:**
1. En `frontend/src/app/app.html` y `frontend/src/app/app.css`:
   - Mantén accesible la navegación principal en escritorio (`> 768px`) y, en pantallas móviles (`@media (max-width: 768px)`) o entorno nativo cuando haya sesión activa (`session.user()`), agrega una **barra de navegación inferior fija (`<nav class="barra-movil" aria-label="Navegación móvil">`)** con los 4–5 accesos esenciales de campo:
     - **Panel** (`/panel`)
     - **Registrar** (`/observaciones/nueva`, destacado como acción principal de campo)
     - **Historial** (`/observaciones`)
     - **Casos** (`/seguimiento`)
     - **Cuenta** (`/cuenta`)
   - Añade `padding-bottom: calc(76px + env(safe-area-inset-bottom))` al contenedor principal en móvil para que la barra inferior nunca tape botones de guardar ni el `<footer>`.
   - Garantiza áreas táctiles mínimas de `44x44px` en todos los botones, enlaces e inputs móviles.
2. **Auditoría de desbordamiento a `360px` y `390px`:**
   - Revisa estilos CSS de `TerritoryPage`, `UsersPage`, `AuditPage`, `CasesPage`, `CaseDetailPage` y `RegistrarObservacion` para asegurar `overflow-x: hidden` / contenedores con `min-width: 0` y tablas adaptadas en móvil (sin scroll horizontal roto).
3. **Criterio de aceptación:** Agrega pruebas en `app.spec.ts` confirmando que la barra de navegación móvil aparece cuando `session.user()` está autenticado y enlaza a las rutas reales sin romper la navegación de escritorio.

---

### Tarea 3 — Resiliencia en campo ante pérdida de conexión y reintento sin duplicar
**Problema que resuelve:** En fincas o zonas con señal débil, el usuario puede perder internet justo al intentar subir una fotografía en `RegistrarObservacion`.

**Qué implementar:**
1. En `frontend/src/app/utils/errores-api.ts` (o un helper de red en `mobile/`):
   - Mejora la detección de errores sin conexión (`status === 0` o `!navigator.onLine`) para devolver un mensaje claro en campo: por ejemplo, diferenciar *"Sin conexión a internet en el dispositivo"* o *"No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes."*
2. En `RegistrarObservacion`:
   - Añade un indicador visible si el dispositivo reporta estar sin conexión (`window` eventos `online` / `offline` o señal reactiva).
   - Verifica (con prueba unitaria específica) que si `POST /api/observaciones` falla con `status: 0` (corte de red) tras capturar una foto con `CameraService`:
     - El botón vuelve a habilitarse (`enviando === false`).
     - **NO** se pierden la fotografía (`archivo()`), la vista previa, la parcela ni las notas.
     - Al pulsar "Registrar observación" por segunda vez cuando vuelve la red, se envía una única petición `POST /api/observaciones` y navega al detalle `201` (sin duplicar registros en el primer intento fallido ni permitir doble clic mientras está en vuelo).

---

### Tarea 4 — Pruebas en Android Studio / Dispositivo físico y documentación
**Qué hacer para cerrar la Etapa D:**
1. Levanta el backend escuchando en toda tu red local (y con `VISION_MODEL_PATH` configurado si vas a probar el modelo real):
   ```powershell
   # Desde backend/
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
   *(Asegúrate de añadir la IP LAN de tu PC, ej. `http://192.168.1.X:8000`, o usar el emulador Android con `http://10.0.2.2:8000` si el firewall bloquea conexiones externas; en `backend/.env` no hace falta cambiar `ALLOWED_ORIGINS` porque la app Android corre con origen `http://localhost` dentro del WebView).*
2. Sincroniza y abre Android Studio desde `frontend/`:
   ```powershell
   npm.cmd run mobile:sync
   npm.cmd run mobile:open
   ```
3. Ejecuta la app en **Emulador Android** o **Teléfono físico por USB (Depuración USB)** y verifica paso a paso:
   - [ ] La app abre sin pantalla en blanco y respeta el layout móvil.
   - [ ] En `/acceso`, se puede configurar/probar la URL del servidor (`http://10.0.2.2:8000` en emulador o `http://<IP_PC>:8000` en teléfono físico).
   - [ ] El inicio de sesión (`POST /api/auth/login`) guarda la cookie de sesión en el WebView y carga `/panel` y `/parcelas` autorizadas.
   - [ ] En `/observaciones/nueva`, el botón **Tomar fotografía** solicita permiso de cámara, abre la cámara real de Android, muestra la vista previa y sube el JPEG por `POST /api/observaciones`.
   - [ ] Al llegar al detalle e historial, la fotografía cargada desde `/api/imagenes/...` se visualiza correctamente y muestra el estado (`pendiente_modelo` o `clasificado` con `Revisión humana obligatoria`).
   - [ ] Con el servidor detenido o modo avión activado, muestra error de red claro y permite reintentar al reconectar sin perder los datos del formulario.
4. Crea `docs/version-movil-android.md` registrando:
   - Dispositivo/emulador y versión de Android usados.
   - Pasos reproducibles de compilación y conexión en red local.
   - Qué funcionó, evidencias obtenidas y límites conocidos (por ejemplo: que la app móvil requiere conectividad al servidor FastAPI y aún no tiene cola offline persistente).
5. Marca la última casilla de `specs/014-movil-android-capacitor/spec.md` al completar las tareas.

---

## 4. Comandos obligatorios de verificación antes de hacer PR

Desde `frontend/`:
```powershell
npx.cmd prettier --check "src/**/*.ts" "src/**/*.html" "src/**/*.css" capacitor.config.ts
npm.cmd test -- --watch=false
npm.cmd run build
npm.cmd run mobile:sync
```

Desde `backend/` (si tocaste algo del backend):
```powershell
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest -q
```

Al terminar, revisa `git status` para confirmar que no hay artefactos de Gradle ni `assets/public/` sin ignorar, declara honestamente la asistencia de OpenCode y el resultado de las pruebas en la plantilla del Pull Request (`.github/pull_request_template.md`).
