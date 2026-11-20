# Adaptación móvil Android con Capacitor (Etapa D)

## Objetivo

Preparar la aplicación web Angular y la API FastAPI para ejecutarse como aplicación Android conectada mediante Capacitor, manteniendo la compatibilidad total con el flujo web actual y separando la infraestructura nativa del pulido visual móvil para el trabajo colaborativo del equipo.

## Alcance

- **Red móvil y seguridad CORS:** Configurar en FastAPI `CORSMiddleware` explícito con los orígenes de Capacitor (`http://localhost`, `https://localhost`, `capacitor://localhost`) y dotar a Angular de `MobileConfigService` + `apiBaseUrlInterceptor` para redirigir peticiones `/api/...` a la URL configurada del servidor conservando credenciales (`withCredentials`) y cabeceras CSRF (`X-CSRF-Token`).
- **Empaquetado Capacitor y proyecto nativo Android:** Instalar `@capacitor/core`, `@capacitor/cli` y `@capacitor/android`, generar `capacitor.config.ts` y el proyecto `android/` con permisos de red/cámara y soporte HTTP local en desarrollo.
- **Captura de cámara nativa e idempotencia en campo:** Incorporar `@capacitor/camera` mediante un servicio desacoplado (`CameraService`) en `registrar-observacion` con reintento seguro ante fallos de conexión.
- **Trabajo posterior del equipo:** Ajustes visuales para pantallas pequeñas (navegación inferior y pantalla de ajustes de URL del servidor) y pruebas en dispositivo Android físico.

## Criterios de aceptación

1. `CORSMiddleware` en FastAPI acepta `GET/POST/PATCH/PUT/DELETE/OPTIONS` con credenciales únicamente desde `settings.allowed_origins` (incluidos `http://localhost`, `https://localhost` y `capacitor://localhost`) y rechaza orígenes no autorizados sin devolver `access-control-allow-origin`.
2. `MobileConfigService` valida y normaliza la URL base de la API (admitiendo únicamente esquemas `http://` o `https://`, o cadena vacía en web), la persiste en `localStorage` bajo `cacao_api_base_url` (sin guardar tokens de sesión) y usa `http://10.0.2.2:8000` por defecto al ejecutarse en un entorno nativo Capacitor.
3. `apiBaseUrlInterceptor` reescribe peticiones `/api/...` solo cuando `apiBaseUrl()` no está vacío, manteniendo intactas las peticiones web relativas y sin alterar URLs externas ni filtrar `X-CSRF-Token` fuera de `/api/`.
4. Todas las pruebas existentes de backend y frontend se mantienen aprobadas junto con las nuevas pruebas unitarias móviles.

## Fuera de este alcance

Inferencia offline en el teléfono, captura y sincronización sin conexión, compilación para iOS y publicación en Google Play Store.

## Tareas incrementales (Aportes para commits/pushes)

- [x] **Push 1 — Red móvil y CORS explícito:** Configurar `CORSMiddleware` y orígenes Capacitor en FastAPI (`config.py`, `.env.example`, `main.py`, `test_cors_mobile.py`) y crear `MobileConfigService`, `apiBaseUrlInterceptor` y `mobile-config.spec.ts` en Angular.
- [x] **Push 2 — Capacitor y proyecto nativo Android:** Instalar dependencias de Capacitor, configurar `capacitor.config.ts` y generar/configurar `frontend/android/`.
- [ ] **Push 3 — Cámara nativa e integración en campo:** Instalar `@capacitor/camera`, crear `CameraService` e integrarlo en `registrar-observacion` con manejo de errores de red y reintento seguro.
- [ ] **Pendiente para equipo — UI móvil y pruebas en dispositivo:** Navegación inferior para móvil, vista de configuración de URL del servidor y verificación en teléfono Android físico.
