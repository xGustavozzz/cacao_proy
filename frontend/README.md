# Frontend de Cacao Observa

Aplicación Angular 21 con la plataforma web (páginas públicas, acceso, panel,
territorio, geovisor, usuarios, auditoría, seguimiento y observaciones) y el
proyecto nativo Android generado con Capacitor. La instalación general y la
ejecución del backend están en el [README de la raíz](../README.md).

## Desarrollo local

Desde la raíz del repositorio, en PowerShell:

```powershell
npm.cmd ci --prefix frontend
npm.cmd start --prefix frontend
```

También se puede trabajar desde `frontend/` con `npm ci` y `npm start`. La
interfaz queda en http://localhost:4200. `angular.json` usa
[`proxy.conf.json`](proxy.conf.json) para redirigir `/api/**` a
`http://127.0.0.1:8000` durante `ng serve`; el backend debe estar en marcha
para las peticiones autenticadas y los recursos privados.

## Pruebas y construcción

Desde `frontend/` (o con `--prefix frontend` desde la raíz):

```powershell
npm test
npm run build
```

`npm test` ejecuta `ng test` con Vitest; `npm run build` compila la aplicación
y deja la salida en `dist/frontend/browser`, que es lo que consume Capacitor.
Ambos comandos se comprueban en CI.

## Aplicación Android (Capacitor)

```powershell
npm run mobile:sync
npm run mobile:open
```

`mobile:sync` ejecuta `ng build && cap sync android` para copiar la compilación
web y sincronizar los plugins en [`android/`](android/); `mobile:open` abre el
proyecto nativo en Android Studio.

[`capacitor.config.ts`](capacitor.config.ts) define el identificador
`ec.edu.utmach.cacaoobserva`, el nombre `Cacao Observa`, el directorio web
`dist/frontend/browser`, el esquema `http` con `cleartext: true` para desarrollo
local y `CapacitorCookies.enabled: true` para conservar la cookie de sesión
`cacao_session` en el WebView. La URL del servidor se configura dentro de la
app (`http://10.0.2.2:8000` en emulador, IP local del PC en un teléfono físico);
no se guardan tokens ni contraseñas en `localStorage`.

La verificación en dispositivo físico sigue pendiente; el alcance y el guion
están en [docs/version-movil-android.md](../docs/version-movil-android.md) y
[specs/014-movil-android-capacitor/spec.md](../specs/014-movil-android-capacitor/spec.md).
