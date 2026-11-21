# Versión móvil Android conectada

## Estado

Documento de cierre parcial de la Etapa D. La implementación de código y pruebas unitarias se completó en la rama `feat/movil-android-capacitor`; la verificación final en dispositivo físico queda pendiente de ejecución por el equipo.

## Dispositivos previstos para verificación

- Emulador Android con API reciente (Android Studio).
- Teléfono Android físico por USB con depuración USB habilitada.

## Pasos reproducibles de compilación y conexión en red local

Desde `frontend/`:

```powershell
npm.cmd run mobile:sync
npm.cmd run mobile:open
```

Desde `backend/`:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

En la app, configurar la URL del servidor:

- Emulador Android: `http://10.0.2.2:8000`
- Teléfono físico por Wi-Fi: `http://<IP_LOCAL_DEL_PC>:8000`

La configuración se guarda únicamente en `localStorage` bajo `cacao_api_base_url`; no se almacenan tokens ni contraseñas.

## Verificaciones pendientes en dispositivo

- [ ] La app abre sin pantalla en blanco y respeta el layout móvil.
- [ ] En `/acceso`, se puede configurar y probar la URL del servidor.
- [ ] El inicio de sesión guarda la cookie de sesión en el WebView y carga `/panel` y `/parcelas`.
- [ ] En `/observaciones/nueva`, el botón "Tomar fotografía" solicita permiso de cámara, abre la cámara real y sube el JPEG.
- [ ] El detalle e historial visualizan la fotografía desde `/api/imagenes/...`.
- [ ] Con servidor detenido o modo avión, se muestra error de red claro y se permite reintentar sin perder datos.

## Límites conocidos

- La app móvil requiere conectividad al servidor FastAPI.
- Aún no existe cola offline persistente.
- La salida del modelo, cuando esté disponible, sigue siendo orientativa y requiere revisión humana.
EOF