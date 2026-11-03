# Landing «Del campo al registro»

Fecha de implementación: 30 de octubre de 2026. Rama: `codex/landing-cacao-scroll`, creada desde `origin/main` después de la integración del PR #8.

## Diseño e implementación

Cacao Observa se presenta como una bitácora de observaciones: portada de bosque tropical con serif editorial, verde bosque, crema y cobre; introducción asimétrica; recorrido sticky de observar, registrar y consultar; cierre con fotografía superpuesta; estado del avance y comprobación de la API. Los botones abren las rutas existentes. No se anuncian detección automática, precisión ni resultados de campo que todavía no existen.

`inicio/components/hero` y `inicio/components/story` separan las escenas. `inicio/models/story-scene.ts` define el contenido tipado. `inicio/animations/scroll-scene.directive.ts` gestiona el movimiento con requestAnimationFrame, eventos pasivos e IntersectionObserver, fuera de la detección de cambios de Angular. No se añadieron dependencias.

Las entradas se reproducen una vez al entrar al viewport; el parallax, las máscaras clip-path y el desplazamiento de la hoja ilustrativa siguen el progreso del scroll en ambos sentidos. En móvil se elimina el parallax y se reduce la imagen fija. Con prefers-reduced-motion se anulan las entradas y transformaciones, se muestra todo el texto y la imagen deja de ser sticky. Al salir de la landing se desconectan eventos, observadores y frames pendientes.

La portada ocupa todo el ancho; las otras páginas mantienen un contenedor. El router restaura la posición al navegar y el enlace para saltar al contenido conserva la ruta actual.

## Recursos visuales

Generados con la herramienta integrada **Imagegen**, sin fotografías personales, descargas externas ni modelos agrícolas. No son datos de entrenamiento, diagnóstico ni evidencia de campo. La propia página aclara su carácter ilustrativo.

- `frontend/public/images/cacao-hero.webp`: 1659 × 948, 174 962 bytes.
- `frontend/public/images/cacao-detail.webp`: 1024 × 1536, 233 004 bytes.
- `frontend/public/favicon.svg`: símbolo de cacao en SVG nativo, coherente con la marca del encabezado.

Se conservaron las imágenes originales generadas y se codificaron los recursos del sitio en WebP con calidad 86. Hero con prioridad alta; imágenes secundarias con lazy loading y dimensiones explícitas. Sin fuentes externas.

### Prompt de portada

Use case: photorealistic-natural. Asset type: wide cinematic website hero photo, 1792x1024 landscape. Create a premium editorial photograph of a real-looking cocoa tree in a humid Ecuadorian cacao grove. Main subject is two richly textured ochre orange and burgundy cocoa pods growing directly from a trunk, positioned in the right half of the frame with dramatic dark forest green tropical leaves framing it. Left half dark atmospheric negative space to place white typography in code. Soft warm dappled morning sunlight, tactile skin, organic imperfections, shallow depth of field, subtle photographic grain, sophisticated documentary agriculture campaign, rich deep evergreen and warm copper palette, natural botany. No text, logos, people, graphics, UI, collage or watermark. This is an illustrative marketing photograph, not a scientific disease reference.

### Prompt de detalle

Use case: photorealistic-natural. Asset type: portrait editorial photograph for an agricultural website scroll story, 1024x1536. Close photographic view of one elongated ripe orange cocoa pod attached to a textured trunk in an Ecuadorian cocoa grove, low side sunlight illuminating the ridges, a dark green leaf overlapping the foreground at bottom edge, deeply layered blurred emerald foliage in background. Frame pod in center with breathing room, luxurious analog editorial agricultural photography, genuine botanical texture, earthy warm highlights, deep evergreen shadows, no disease symptoms, no lettering, people, labels, logos, charts, collage or watermark. Visually coherent premium cinematic forest scene.

## Verificación

- Suite Angular: 73 pruebas aprobadas. Incluye reversibilidad de máscaras, cambio de preferencia de movimiento, limpieza de eventos y salto de contenido en rutas internas.
- Revisión visual en navegador: escritorio 1440 × 900; móvil 390 × 844 y 320 × 740. Se comprobaron portada, composición, ancla, secuencia sticky, carga de imágenes, ausencia de desbordamiento horizontal y acceso a registro e historial.
- Parallax móvil: transformación identidad. Secuencia de escritorio: posición sticky observada a 54 px y máscaras que retroceden al subir.
- Teclado: el salto de contenido llevó el foco al main con id `contenido`.
- Movimiento reducido comprobado mediante pruebas de preferencia y reglas CSS; no se modificó la preferencia del sistema operativo para la revisión visual.
- Backend y MongoDB permanecieron detenidos. Se comprobó el estado de desconexión de la portada; esta tarea no repite una prueba de escritura en MongoDB ni valida el modelo agrícola.

## Pendiente

Revisión humana e integración en main; publicación del frontend solo cuando el equipo defina el entorno y la URL de la API. Para una identidad definitiva se pueden sustituir las imágenes ilustrativas por fotografías propias autorizadas. El modelo agrícola, el dataset, usuarios y auditoría siguen siendo tareas independientes del rediseño.

Implementación asistida por Codex. La coautoría de José se añade al commit por instrucción expresa del usuario; no constituye aprobación ni revisión del PR.
