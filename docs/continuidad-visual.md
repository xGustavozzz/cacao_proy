# Continuidad visual y movimiento de la web

Entrega del 3 de noviembre de 2026 mediante el PR #17. Área frontend: José.
Implementación asistida por Codex. Especificación: [011](../specs/011-continuidad-visual/spec.md).

Acerca de, Guía, Contacto y Acceso continúan la identidad editorial de la portada:
verde profundo, papel claro, cobre, tipografía serif y los recursos gráficos del
proyecto. La cabecera y el pie mantienen su composición entre rutas. Una portada
pública reutilizable separa imagen y título del contenido de cada sección.

Por solicitud del usuario se retiran de las pantallas las leyendas sobre el origen
ilustrativo/generado de las imágenes. La procedencia de los recursos se conserva
como documentación en `docs/landing-cacao.md`; no son datos de entrenamiento ni
resultados del clasificador. También se elimina el indicador de conexión del
Inicio y su consulta automática a `/api/health`. Los endpoints del backend siguen
disponibles para comprobaciones técnicas.

## Movimiento

La directiva `EditorialMotion` distingue entradas, que se reproducen una vez,
del progreso de scroll reversible. Usa IntersectionObserver para entradas y
requestAnimationFrame fuera de Angular para agrupar scroll/resize. Limpia los
listeners, observadores y frames al cambiar de ruta. No incorpora dependencias.

- Portadas: la primera fotografía conserva su centro y únicamente cambia de
  escala; el texto se desplaza con más recorrido y mantiene sus entradas
  escalonadas. No se recorta lateralmente ni se traslada la primera fotografía.
- Acerca de: una ventana fotográfica se descubre con una cubierta que se retira;
  su imagen cambia de posición al desplazarse. Propósito, roles y equipo entran
  por grupos.
- Guía: figura sticky y cuatro encuadres que se combinan con recortes según el
  avance de los pasos. Al subir se revierten las máscaras. Todo el texto permanece
  disponible. En pantallas bajas se reduce la figura y, si no cabe, deja de fijarse.
- Contacto: entradas escalonadas y revelado de los dos canales.
- Acceso: zoom centrado de la fotografía y desplazamiento de su texto superpuesto;
  formulario e inputs permanecen estables.

En móvil se eliminan parallax y escena fija y se acortan las entradas. Con
`prefers-reduced-motion` se muestra todo inmediatamente y se desactiva el
movimiento, también cuando la preferencia cambia en ejecución. Sin JavaScript
o sin APIs de entrada, el contenido sigue visible. Al recibir foco por teclado,
un bloque pendiente se revela de inmediato.

Las máscaras de entrada se realizan con una cubierta sobre la imagen para no
recortar el propio elemento observado: observar un elemento recortado al 100 %
puede impedir que IntersectionObserver llegue a detectarlo.

## Área operativa y acceso

Filtros, métricas y superficies siguen la misma paleta. En móvil, navegación y
tablas anchas se desplazan en sus contenedores. Las columnas de gestión tienen
mínimo cero para impedir que una tabla ensanche toda la página.

El acceso ofrece un control accesible para mostrar/ocultar contraseña. Conserva
el contrato HTTP, cookies, CSRF y permisos existentes. Los enlaces al recorrido
usan el router y fragmento, permaneciendo en su sección.

El fallo de acceso reportado inicialmente se debía a una creación de cuenta que
no se había completado: la base local no contenía usuarios. Se completó la cuenta
solicitada y se verificó su acceso. No se agrega una cuenta predeterminada al
código ni se incorporan credenciales locales a Git. Cada instalación conserva su
propio administrador según [la guía de plataforma](plataforma-web.md).

## Verificación de esta entrega

- 85 pruebas Angular aprobadas: incluyen anclas de las tres páginas públicas,
  reversibilidad del encuadre/máscaras, entradas únicas, preferencia de movimiento
  reducido, comportamiento compacto, foco por teclado, fallback y limpieza.
  Se sustituyen las pruebas del indicador retirado por la comprobación de que la
  portada no consulta `/api/health`.
- Build de producción aprobado sin avisos de presupuesto.
- Navegador: secuencia de Guía avanza a paso 3 y retrocede a 0/1; se mide la
  posición sticky de 40 px durante la fase intermedia. Figura visible tras el
  revelado y máscaras actualizadas con el desplazamiento.
- Acerca de revisada visualmente en escritorio; cuatro rutas públicas/Acceso
  consultadas a 390 y 320 px sin desbordamiento de página ni de títulos. En móvil
  la escala queda en 1 y el formulario conserva `transform: none`.
- Inicio sin bloque de conexión y eliminación de leyendas comprobada en las
  plantillas. Nuevo inicio de sesión real al panel administrativo aprobado.
- La entrega previa comprobó Usuarios/Parcelas sin desbordamiento a 390 px y la
  conservación de dos observaciones existentes. No se modifican datos agrícolas.

No se repite la suite backend porque no hay cambios en ese código. Las
comprobaciones remotas completas del PR se consultan en GitHub Actions. Este
cambio no despliega un servicio público, no entrena el modelo y no agrega móvil.
