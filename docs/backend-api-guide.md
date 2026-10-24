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
      "orientativo": true
    }
  }
  ```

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

---

## 3. Estado de Integración con Gustavo (Visión)

El backend llama app.vision.analyze_image desde app.services.image_service. Se comprueban integridad y decodificación, orientación EXIF y preparación RGB. Se eliminó la validación provisional por cabeceras. Una imagen inválida devuelve 422; un fallo al importar visión o sus dependencias devuelve 503 sin simular una validación exitosa.

El resultado sigue siendo pendiente_modelo: integrar la preparación no entrena ni activa un clasificador. Las dimensiones son posteriores a EXIF, y las consultas de MongoDB mantienen zona UTC explícita. La interfaz y ejemplos están en [vision-avance-inicial.md](vision-avance-inicial.md).

---

## 4. Ejecución de Pruebas Automatizadas

Desde la carpeta `backend/`:
```powershell
python -m pytest
python -m ruff check .
python -m ruff format --check .
```
Las pruebas unitarias se ejecutan sin servicios externos. Con MONGODB_INTEGRATION_TEST=1 se habilitan también disponibilidad y flujo completo con una base MongoDB temporal exclusiva. El registro de resultados está en [las tareas de visión](../specs/003-preparacion-imagenes/tasks.md).
