# Landing de Cacao Observa

## Dirección y escenas

Del campo al registro: fotografía editorial de cacao, verde bosque, crema y cobre, títulos con serif y espacios amplios. Portada amplia con parallax y cambio reversible de escala; propósito con composición asimétrica; secuencia sticky de observar, registrar y consultar con máscaras ligadas al scroll; cierre con fotografía superpuesta y acceso al registro; alcance académico y conexión de la API.

## Criterios de aceptación

- La portada abre el registro real y el ancla de recorrido. El historial conserva su ruta.
- Las máscaras y el parallax responden en ambos sentidos al desplazamiento natural; las entradas se revelan una vez por visita.
- Las imágenes tienen dimensiones explícitas, formatos optimizados y carga diferida salvo el hero.
- En móvil no hay parallax ni desplazamiento horizontal; la secuencia reduce el tamaño de la imagen fija.
- Con prefers-reduced-motion, todo el texto queda visible, sin parallax, máscaras, entradas ni fijación de la secuencia.
- La navegación por teclado y el salto de contenido funcionan. Al navegar fuera de inicio se liberan los listeners y observadores.
- No se atribuyen diagnósticos, estadísticas ni datos de campo inexistentes. Las imágenes generadas son ilustrativas y no sirven para entrenar ni validar el modelo.
- Las páginas de historial, registro y detalle conservan sus contratos y funcionalidad.

## Alcance

Solo frontend y recursos visuales. Sin nuevas dependencias de animación, cambios del backend, esquema MongoDB ni despliegue público. El backend y MongoDB pueden permanecer detenidos: la portada informa un fallo de conexión con reintento.
