# Plan del avance de visión por computadora de Gustavo

> **Plan histórico del módulo inicial.** El plazo de 2 a 3 días cubría validación y preparación de imágenes, no entrenamiento ni el producto ampliado. El contexto vigente está en [visión y alcance](vision-y-alcance.md) y la [hoja de ruta](hoja-ruta.md); se conservan aquí el plan y sus registros originales.

## Objetivo y plazo

Dejar un módulo Python que valide y prepare imágenes, exponga la interfaz acordada para Vladimir y pueda demostrarse y probarse por separado. El plazo estimado es de 2 a 3 días de trabajo con ayuda del asistente.

Se estima un esfuerzo de 6 a 8 horas, con hasta una hora adicional de reserva para resolver problemas de entorno o CI. Son estimaciones de planificación, no tiempos medidos ni una garantía. La opción recomendada distribuye el trabajo en tres sesiones de 2 a 3 horas; dos sesiones requieren unas 3 a 4 horas cada una y menos margen para correcciones.

La meta del plazo es código comprobado y un PR listo para revisión. La aprobación de otro integrante y la integración completa del equipo dependen de su disponibilidad.

## Punto de partida comprobado

Revisión local del 22 de octubre de 2026: rama main en el commit 97ce50c, sin cambios pendientes al comenzar esta planificación. La base inicial ya está integrada y existen avances del frontend. No existe todavía backend/app/vision ni la especificación de esta tarea. El backend conserva las comprobaciones de disponibilidad y no implementa aún las rutas de registro de observaciones.

Gustavo confirmó que todavía no tiene imágenes, un conjunto de datos ni un modelo entrenado. No se necesita un dataset para terminar este módulo inicial: las pruebas usarán imágenes sintéticas generadas en memoria, y la demostración puede usar una fotografía propia o una imagen sintética identificada como tal.

Este documento contiene el plan y los registros de las tres sesiones. El estado de revisión y el PR se consultan en specs/003-preparacion-imagenes/tasks.md; no se simulan aprobaciones.

## Alcance de la entrega

- Aceptar bytes de una imagen JPEG o PNG real.
- Rechazar archivos vacíos, corruptos, truncados y formatos no admitidos.
- Aplicar límites de 5 MiB y 20 millones de píxeles, comprobando los límites antes de operaciones costosas cuando corresponda.
- Corregir la orientación EXIF y preparar RGB de manera determinista.
- Informar formato y dimensiones reales después de corregir la orientación.
- Exponer analyze_image y VisionInputError desde app.vision.
- Devolver estado pendiente_modelo y campos de clasificación nulos.
- Añadir pruebas, una demostración desde terminal y una guía de integración para Vladimir.
- Mantener las comprobaciones existentes y preparar CI para instalar la nueva dependencia.

El entrenamiento, la detección real de moniliasis, la selección final de arquitectura del modelo, el almacenamiento, las rutas HTTP y las pantallas corresponden a otras etapas o responsabilidades. Validar una imagen no identifica si contiene cacao ni si tiene moniliasis.

## Día 1 — Especificación y validación de archivos

Tiempo orientativo: 2 a 3 horas.

1. Revisar el estado real del repositorio, actualizar las referencias y crear feat/preparacion-imagenes desde main actualizado. No descartar cambios de otro integrante ni sobrescribir una rama existente.
2. Crear specs/003-preparacion-imagenes/spec.md, plan.md y tasks.md con el alcance, contrato y criterios de aceptación. Revisar el prompt de Gustavo y los tipos que ya usa el frontend para conservar los mismos nombres.
3. Definir la estructura de backend/app/vision y su excepción VisionInputError. Preparar las primeras pruebas de JPEG/PNG válidos, archivo vacío y contenido inválido.
4. Declarar una versión de Pillow compatible con Python 3.13 en backend/requirements-vision.txt e instalarla en el entorno virtual del proyecto.
5. Implementar apertura y validación del contenido real, formatos admitidos y límites de bytes y píxeles. No confiar únicamente en extensión o MIME y no desactivar globalmente las protecciones de Pillow.
6. Ejecutar las pruebas de esta etapa y registrar un commit que describa el avance real.

Entrega del día: validador ejecutable con pruebas de archivos válidos e inválidos; contrato y alcance versionados en la rama de trabajo.

## Día 2 — Preparación e interfaz de integración

Tiempo orientativo: 2 a 3 horas.

1. Aplicar la orientación EXIF y la conversión a RGB; comprobar casos en escala de grises y PNG con transparencia, definiendo y documentando el tratamiento del canal alfa.
2. Separar la preparación de imágenes de la inferencia futura. No fijar dimensiones ni normalizaciones que dependan de un modelo aún no elegido.
3. Implementar analyze_image(image_bytes: bytes) -> dict y exportarla con VisionInputError desde app.vision.
4. Devolver metadata real y exactamente el resultado pendiente_modelo acordado, sin puntuar ni clasificar la fotografía.
5. Completar pruebas de orientación, RGB, límites y contrato de salida. Evitar fixtures enormes para probar límites: construir casos controlados y mantener las pruebas rápidas y reproducibles.
6. Preparar backend/scripts/vision_inspect.py para leer una imagen de prueba desde terminal y mostrar la salida en JSON. El acceso al disco pertenece al comando de demostración, no a analyze_image.
7. Ejecutar las pruebas y guardar otro commit que corresponda al comportamiento añadido.

Entrega del día: interfaz completa, preparación comprobada y demostración local con una imagen válida y una inválida.

## Día 3 — Verificación, documentación y PR

Tiempo orientativo: 2 a 3 horas. Incluye margen para incidencias de entorno o integración.

1. Ejecutar Ruff, las pruebas del módulo y las pruebas existentes del backend. Distinguir las pruebas locales omitidas por no tener MongoDB de las pruebas de visión, que deben funcionar sin base de datos.
2. Hacer el ajuste mínimo de CI necesario para instalar requirements-vision.txt antes de pytest, además del bloqueo general existente. No modificar las dependencias generales ni su archivo de bloqueo sin coordinarlo con Vladimir; su integración posterior incorporará el manifiesto de visión.
3. Escribir docs/vision-avance-inicial.md con instalación, comandos, ejemplos, errores, tratamiento EXIF/RGB y límites. Incluir los requisitos de un futuro dataset: procedencia, permisos/licencia, etiquetas y partición sin fuga de muestras.
4. Preparar para Vladimir un ejemplo de importación, una salida válida y el manejo de VisionInputError. Si su backend aún no está disponible, comprobar el contrato mediante una llamada directa y pruebas; no declarar una integración HTTP que no se haya ejecutado.
5. Publicar la rama y abrir un PR con alcance, pruebas reales y asistencia de IA declarada. Revisar el resultado del pipeline y resolver fallos atribuibles a este cambio.
6. Dejar el PR para revisión de otro integrante. La revisión puede comenzar antes con un borrador si conviene; no es necesario esperar al último día para recibir comentarios.

Entrega del día: módulo documentado, comprobaciones verificadas, demostración reproducible y PR listo para revisión.

## Alternativa en dos días

- Primera sesión, 3 a 4 horas: especificación, validador, preparación EXIF/RGB y pruebas de esos comportamientos.
- Segunda sesión, 3 a 4 horas: contrato público, demostración, pruebas restantes, documentación, ajuste de CI y PR.

Se conserva el mismo alcance y los mismos criterios de aceptación. Si aparece un problema de instalación o CI, usar el tercer día como reserva en lugar de quitar comprobaciones o simular resultados.

## Contrato de entrega a Vladimir

Importación prevista:

```python
from app.vision import VisionInputError, analyze_image
```

La función recibe bytes y devuelve únicamente las claves imagen y resultado. Un ejemplo de la forma de salida —con dimensiones que deben proceder de la imagen real— es:

```json
{
  "imagen": {"formato": "jpeg", "ancho": 1280, "alto": 720},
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

Ante una imagen inválida se lanza VisionInputError. Vladimir transforma esa excepción en una respuesta HTTP y gestiona el almacenamiento. La función de visión no conoce MongoDB, FastAPI, archivos del disco ni rutas HTTP.

## Lista para considerar terminada la tarea

- [x] JPEG y PNG válidos producen formato y dimensiones reales después de aplicar EXIF.
- [x] Archivos inválidos y límites excedidos se rechazan de forma comprobada.
- [x] Orientación EXIF, escala de grises y transparencia tienen comportamiento definido y probado.
- [x] analyze_image devuelve el contrato exacto, con resultado pendiente_modelo.
- [x] La función se prueba sin red, GPU, modelo, FastAPI en ejecución ni MongoDB.
- [x] La demostración muestra un caso válido y un caso inválido.
- [x] Las pruebas anteriores siguen pasando o se documenta una incidencia ajena con evidencia.
- [x] CI instala Pillow y ejecuta las pruebas nuevas.
- [x] Vladimir dispone del ejemplo de uso y de la documentación.
- [x] Hay commits reales y un PR listo para revisión.

## Cómo trabajaremos Gustavo y el asistente

En cada sesión, acordamos el bloque del día, implementamos un comportamiento pequeño, lo probamos y revisamos juntos el cambio antes de continuar. Gustavo debe poder explicar por qué se valida el contenido, cómo se prepara RGB, qué devuelve la función y por qué todavía no clasifica la enfermedad.

No es necesario diseñar ni levantar la base de datos para comenzar esta tarea. MongoDB es responsabilidad de Vladimir; Angular es responsabilidad de José. La comprobación completa del formulario al registro persistido será una tarea de integración del equipo cuando esas partes estén listas.

## Registro del día 1 — 22 de octubre de 2026

Implementado en feat/preparacion-imagenes: especificación 003, dependencia Pillow 13.0.0 y módulo app.vision con validate_image y VisionInputError. El validador recibe bytes, acepta JPEG/PNG, comprueba integridad y decodificación y aplica los límites de 5 MiB y 20 millones de píxeles. Devuelve formato y dimensiones originales. No aplica todavía EXIF ni prepara RGB.

Las imágenes de las pruebas son sintéticas y se generan en memoria. Se comprobaron 26 casos de visión y las 3 pruebas existentes de la API: 29 aprobadas. Se omitió la prueba contra MongoDB real porque no se habilitó esa integración. Ruff y pip check aprobaron.

Para instalar la dependencia y repetir las pruebas del módulo, desde la raíz en PowerShell:

```powershell
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements-vision.txt
cd backend
.\.venv\Scripts\python.exe -m pytest tests/vision -q
```

La instalación ya se realizó en este equipo; no es necesario repetirla cada vez. El validador puede importarse desde backend con `from app.vision import validate_image, VisionInputError`. No requiere levantar el servidor ni MongoDB.

Los resultados detallados están en specs/003-preparacion-imagenes/tasks.md. La preparación EXIF/RGB, analyze_image y el comando demostrativo se implementarán en el día 2. CI, documentación de integración y PR siguen previstos para el día 3. La rama y los commits de este día se guardan localmente; aún no se han publicado en GitHub.

## Registro del día 2 — 22 de octubre de 2026

El bloque del día 2 se completó en la misma fecha que el día 1. No se han cambiado fechas de commits para simular jornadas diferentes.

analyze_image ya se importa desde app.vision, valida el archivo, aplica EXIF y prepara RGB. Las transparencias se componen sobre blanco; no se redimensiona la imagen ni se elige una normalización para un modelo futuro. La metadata describe las dimensiones orientadas y el formato original. validate_image conserva las dimensiones de la cabecera original para mantener su contrato del día 1.

El resultado contiene únicamente imagen y resultado. Su estado es pendiente_modelo y categoria, puntuacion y modelo_version permanecen nulos. El módulo no detecta moniliasis ni verifica que la foto sea de cacao.

La comprobación completa del backend aprobó 57 pruebas (54 de visión y 3 anteriores de la API), con 1 integración de MongoDB omitida. Ruff y pip check aprobaron. La demostración real devolvió 160 por 240 para un JPEG sintético guardado como 240 por 160 con orientación 6; rechazó el archivo de texto con código de salida 1.

En este equipo quedaron dos fixtures de demostración en tmp/vision-demo, excluidas de Git e identificadas como sintéticas. Desde backend se pueden repetir así:

```powershell
.\.venv\Scripts\python.exe -m scripts.vision_inspect "..\tmp\vision-demo\sintetica-orientada.jpg"
.\.venv\Scripts\python.exe -m scripts.vision_inspect "..\tmp\vision-demo\invalida.txt"
.\.venv\Scripts\python.exe -m pytest tests/vision -q
```

Para probar una fotografía propia, sustituir la ruta por la de un JPEG o PNG. Una salida válida tiene código 0 y JSON en stdout; una imagen inválida, código 1 y JSON de error en stderr; un problema de lectura, código 2. No hace falta iniciar FastAPI ni MongoDB.

La rama sigue siendo feat/preparacion-imagenes. Al cerrar este bloque, origin/feat/preparacion-imagenes ya apunta al commit 50fc42b del día 1, publicado mientras trabajábamos; los cambios nuevos del día 2 siguen locales. CI, la guía completa para Vladimir y la publicación de los cambios pendientes y del PR se mantienen para el día 3. El seguimiento está en el issue #6 de GitHub.

## Registro del día 3 — 23 de octubre de 2026

Se incorporó el main con los PR #7 y #5 ya integrados. El cierre conecta la validación real de visión con el registro, elimina el fallback por cabeceras y devuelve 503 si no se puede cargar el componente. Las pruebas usan imágenes completas, mantienen el rollback y comprueban los errores antes de guardar.

Se corrigió la lectura UTC de PyMongo y la exigencia de una observación asociada para servir fotografías, según los hallazgos de la revisión previa. CI instala también requirements-vision.txt. La guía de uso, integración, errores y etapa futura de datos/modelo está en docs/vision-avance-inicial.md.

Con MongoDB 8.0 local en Docker se ejecutaron 89 pruebas sin omisiones, incluyendo el flujo completo con una base temporal exclusiva que se eliminó al terminar. Ruff y pip check aprobaron. Sin habilitar MongoDB, el conjunto registra 87 aprobadas y 2 omitidas, identificadas como integraciones reales.

La entrega está publicada en el PR #8 y su primera comprobación remota aprobó backend y frontend. Los enlaces están en tasks.md. Otro integrante debe revisar y aprobar; este cierre no incluye fusión ni entrenamiento del modelo.
