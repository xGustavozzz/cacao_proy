# Guía de integración de la API del Backend

Documento de referencia para el equipo (Vladimir, José y Gustavo) para ejecutar, probar y consumir la API de observaciones de cacao.

## 1. Puesta en marcha local

Desde la raíz del repositorio en PowerShell:

1. **Iniciar MongoDB con Docker:**
   ```powershell
   docker compose up -d mongodb
   ```

2. **Activar el entorno virtual e instalar dependencias:**
   ```powershell
   cd backend
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.lock.txt -r requirements-vision.txt
   ```

3. **Inicializar la base de datos (idempotente):**
   ```powershell
   python -m scripts.init_db
   ```
   *Crea los índices requeridos y siembra las parcelas demostrativas: PAR-001, PAR-002 y PAR-003.*

4. **Iniciar la API FastAPI:**
   ```powershell
   python -m uvicorn app.main:app --app-dir . --reload --host 127.0.0.1 --port 8000
   ```
   - Interfaz interactiva Swagger: http://127.0.0.1:8000/docs
   - Documentación OpenAPI JSON: http://127.0.0.1:8000/openapi.json

---

## 2. Contrato de Endpoints (Para José — Frontend)

### A. Consultar Parcelas
- **Ruta:** `GET /api/parcelas`
- **Respuesta `200 OK`:**
  ```json
  {
    "items": [
      {
        "id": "671850000000000000000001",
        "codigo": "PAR-001",
        "nombre": "Parcela demostrativa 1",
        "ubicacion": "Escenario simulado",
        "simulada": true
      }
    ]
  }
  ```

### B. Registrar Observación Fotográfica
- **Ruta:** `POST /api/observaciones`
- **Content-Type:** `multipart/form-data`
- **Campos del formulario:**
  - `imagen`: Archivo binario (JPEG o PNG, máx. 5 MiB).
  - `parcela_id`: Cadena con el `id` de la parcela seleccionada.
  - `notas`: (Opcional) Texto de campo hasta 1000 caracteres.
- **Respuesta `201 Created`:**
  ```json
  {
    "id": "671851111111111111111111",
    "parcela": {
      "id": "671850000000000000000001",
      "codigo": "PAR-001",
      "nombre": "Parcela demostrativa 1"
    },
    "fecha": "2026-10-23T05:00:00Z",
    "notas": "Posible mancha en fruto central",
    "imagen_url": "/api/imagenes/a1b2c3d4e5f6.jpg",
    "imagen": {
      "formato": "jpeg",
      "ancho": 1280,
      "alto": 720
    },
    "resultado": {
      "estado": "pendiente_modelo",
      "categoria": null,
      "puntuacion": null,
      "modelo_version": null,
      "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
      "orientativo": true,
      "revision_requerida": true
    }
  }
  ```

  Si `VISION_MODEL_PATH` está configurado y el checkpoint carga correctamente,
  `estado` pasa a `"clasificado"` con `categoria` (`h0`/`m1`/`m2`/`m3`) y
  `puntuacion` (confianza 0-1) reales. **`revision_requerida` es siempre
  `true`** en ambos casos: ninguna evaluación interna encontró un umbral de
  confianza que elimine el riesgo de falsos negativos (ver
  [estado de entrenamiento](entrenamiento-moniliasis.md)). El frontend debe
  mostrar siempre la predicción como sugerencia, nunca como diagnóstico.

### C. Consultar Historial con Filtros y Paginación
- **Ruta:** `GET /api/observaciones`
- **Parámetros de consulta (Query params opcionales):**
  - `parcela_id`: ID de parcela.
  - `fecha_desde`: Fecha UTC `YYYY-MM-DD`.
  - `fecha_hasta`: Fecha UTC `YYYY-MM-DD`.
  - `page`: Entero >= 1 (por defecto `1`).
  - `page_size`: Entero entre 1 y 100 (por defecto `20`).
- **Respuesta `200 OK`:**
  ```json
  {
    "items": [ /* lista de objetos Observacion como en el POST */ ],
    "total": 1,
    "page": 1,
    "page_size": 20
  }
  ```

### D. Detalle de una Observación
- **Ruta:** `GET /api/observaciones/{id}`
- **Respuesta `200 OK`:** Retorna el objeto `Observacion` completo.
- **Errores:** `404 Not Found` si no existe; `422` si el formato del ID es inválido.

### E. Servir Fotografía Almacenada
- **Ruta:** `GET /api/imagenes/{nombre}`
- **Respuesta `200 OK`:** Archivo binario con encabezado `image/jpeg` o `image/png`.
- Requiere un archivo existente y vinculado a una observación: archivo no registrado, 404; base no disponible, 503.

### F. Rutas del geovisor (`/geo/*`)

Todas van bajo `/api`, exigen sesión (cookie `cacao_session`) y, en las escrituras, la cabecera `X-CSRF-Token`; los `PATCH` y el `POST` requieren rol `administrador`. El contrato completo —modelo de datos, lista blanca de propiedades, validaciones, códigos de error, concurrencia y auditoría— está en [`specs/015-geovisor/contrato-api.md`](../specs/015-geovisor/contrato-api.md), y el resumen de flujos en [`specs/015-geovisor/spec.md`](../specs/015-geovisor/spec.md).

| Ruta | Uso |
|---|---|
| `GET /api/geo/territorio` | FeatureCollections de fincas y parcelas delimitadas, lista `sin_geometria` (hasta 200, con `version`) y `bbox` calculado en servidor en una sola petición. |
| `GET /api/geo/incidencia?fecha_desde=&fecha_hasta=` | Conteos, `prevalencia`, `severidad`, `nivel`, `por_categoria`, `cortes` y `nota` por parcela, sin geometría. Por defecto últimos 30 días UTC; máximo 366 días (422 si el período es imposible). |
| `PATCH /api/parcelas/{id}/geometria` | Escribe (`Polygon`/`MultiPolygon`) o borra (`"geometria": null`) el contorno de una parcela, con `version`, `origen` (`dibujo` \| `importacion`) y `area_ha`/`centroide` derivados en servidor. |
| `PATCH /api/fincas/{id}/geometria` | Igual para una finca; admite además `Point` cuando solo se conoce la entrada. |
| `POST /api/geo/importaciones?permitir_punto=false` | Previsualiza y valida de 1 a 200 geometrías (devuelve `total`, `validas` y `resultados` normalizados); **no escribe nada**. El guardado se hace después con los `PATCH` anteriores y emparejamiento manual. |

Ejemplo en PowerShell con un administrador creado mediante `python -m scripts.bootstrap_platform` y la API en marcha:

```powershell
$base = 'http://127.0.0.1:8000/api'
$login = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -SessionVariable sesion `
  -ContentType 'application/json' `
  -Body '{"email":"admin@ejemplo.local","password":"contrasena-privada"}'
$headers = @{ 'X-CSRF-Token' = $login.csrf_token }

$territorio = Invoke-RestMethod -Uri "$base/geo/territorio" -WebSession $sesion
$incidencia = Invoke-RestMethod -Uri "$base/geo/incidencia?fecha_desde=2026-12-01&fecha_hasta=2026-12-30" -WebSession $sesion
$previsualizacion = Invoke-RestMethod -Method Post -Uri "$base/geo/importaciones" `
  -WebSession $sesion -Headers $headers -ContentType 'application/json' `
  -Body '{"geometrias":[{"type":"Polygon","coordinates":[[[-79.466,-1.0245],[-79.46,-1.0245],[-79.46,-1.016],[-79.466,-1.016],[-79.466,-1.0245]]]}]}'
$previsualizacion | ConvertTo-Json -Depth 6
```

Para guardar uno de los contornos devueltos, enviar su `geometria` normalizada a `PATCH /api/parcelas/{id}/geometria` con `{"version": N, "geometria": <geometria>, "origen": "importacion"}`; `geometria: null` borra la geometría y sus campos derivados con `$unset`.

---

## 3. Estado de Integración con Gustavo (Visión)

El backend llama app.vision.analyze_image desde app.services.image_service. Se comprueban integridad y decodificación, orientación EXIF y preparación RGB. Se eliminó la validación provisional por cabeceras. Una imagen inválida devuelve 422; un fallo al importar visión o sus dependencias devuelve 503 sin simular una validación exitosa.

Las dimensiones son posteriores a EXIF, y las consultas de MongoDB mantienen zona UTC explícita. La interfaz y ejemplos están en [vision-avance-inicial.md](vision-avance-inicial.md).

**Actualizado el 19 de noviembre de 2026:** el resultado ya no es siempre
`pendiente_modelo`. Si la variable de entorno `VISION_MODEL_PATH` apunta a un
checkpoint válido (ver [estado de entrenamiento](entrenamiento-moniliasis.md)),
`analyze_image` lo carga una vez (`lru_cache`) y clasifica de verdad. Sin esa
variable — el valor por defecto — el comportamiento es exactamente el mismo
de antes; ningún despliegue existente cambia sin que alguien lo configure a
propósito.

Para activarlo hace falta instalar `torch`/`torchvision` en el entorno que
corre el backend (los mismos pines de `vision/requirements-cpu.lock.txt`; no
se agregaron a `backend/requirements.lock.txt` para no pesar el backend por
defecto) y apuntar `VISION_MODEL_PATH` al archivo `.pt` del checkpoint
elegido (su `.json` de metadatos debe estar junto, mismo nombre). Ninguno de
los dos se versiona en Git.

El contrato real (`estado: "clasificado"`, `categoria`, `puntuacion`) está
probado con un modelo falso en
`backend/tests/vision/test_predictor_modelo.py`, sin depender de `torch`
instalado. La carga real contra el checkpoint actual se verificó aparte, con
el entorno de `vision/`.

**`revision_requerida` es siempre `true`**, con o sin modelo cargado: ninguna
evaluación interna (ver el registro de avances del 19 de noviembre) encontró
un umbral de confianza que elimine el riesgo de falsos negativos — por eso el
contrato no distingue "confío" de "no confío", todo pasa por revisión humana.
Falta decidir con José cómo se muestra esto en pantalla.

---

## 4. Ejecución de Pruebas Automatizadas

Desde la carpeta `backend/`:
```powershell
python -m pytest
python -m ruff check .
python -m ruff format --check .
```
Las pruebas unitarias se ejecutan sin servicios externos. Con MONGODB_INTEGRATION_TEST=1 se habilitan también disponibilidad y flujo completo con una base MongoDB temporal exclusiva. El registro de resultados está en [las tareas de visión](../specs/003-preparacion-imagenes/tasks.md).
