# Unificar el movimiento de las portadas

Área frontend: José. Asistencia: Codex. Corrección del 3 de noviembre de 2026.

Las portadas de Acerca de, Guía y Contacto desplazaban la fotografía y aplicaban
un recorte lateral, mientras el texto tenía un recorrido menor. La referencia
visual solicitada es la portada de Inicio: la primera foto debe percibirse como
un zoom suave y el desplazamiento debe recaer sobre el texto.

- Primera fotografía: solo escala centrada, sin traslación ni recorte lateral
  asociados al scroll; tampoco se revela con una cubierta de entrada.
- Texto: desplazamiento reversible según scroll, separado de las entradas.
- Acceso: el mismo tratamiento en la imagen y su texto; formulario estable.
- Conservar las escenas interiores de la guía y la ventana de Acerca de.
- Conservar móvil simplificado, movimiento reducido y limpieza al cambiar de ruta.
- Verificar las matrices de transformación en navegador, su reversibilidad,
  ausencia de desbordamiento y las pruebas de Angular antes de integrar.

La landing original y el backend no requieren cambios.

Verificación: 85 pruebas aprobadas y build sin avisos. En navegador se consultan
las cuatro portadas antes/después del scroll: las matrices de imagen mantienen
traslación cero y solo cambia su escala; el texto sí cambia de posición. Acerca de
revierte de escala 1.03929/texto -35.0968 px a 1.07/texto 0 px al subir. En acceso
a 390 px se conservan escala 1, texto sin desplazamiento, formulario sin transform
y ancho de página igual al disponible.
