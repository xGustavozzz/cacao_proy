# Continuidad visual de la web

Corrección del 3 de noviembre de 2026. Área frontend: José. Implementación asistida
por Codex. Especificación: [011](../specs/011-continuidad-visual/spec.md).

Acerca de, Guía, Contacto y Acceso continúan la identidad editorial de la portada:
verde profundo, papel claro, cobre, tipografía serif y recursos ilustrativos ya
incluidos en el proyecto. La cabecera y el pie mantienen su composición entre
rutas. Una portada pública reutilizable separa imagen/título del contenido de
cada sección. Las fotografías conservan dimensiones y atribución como imágenes
ilustrativas generadas con IA, sin presentarlas como evidencia agrícola.

El acceso permite mostrar u ocultar la contraseña con un control accesible. Se
mantienen el contrato HTTP, las cookies, CSRF y los permisos existentes. El enlace
al recorrido usa el router y su fragmento para permanecer en la sección actual.

En el área privada se ajustan espaciado, superficies, métricas, filtros y tablas.
En móvil, la navegación y las tablas anchas se desplazan en sus propios
contenedores. Las columnas de gestión tienen mínimo cero para evitar que una
tabla ensanche la página completa.

## Verificación

- 81 pruebas Angular aprobadas: 78 existentes y tres regresiones del ancla del
  recorrido en Acerca de, Guía y Contacto.
- Construcción de producción aprobada, dentro de los presupuestos establecidos.
- Navegador real: acceso del administrador al panel y consulta de los dos
  registros previamente existentes. Sin cambio de permisos para permitir acceso.
- Revisión visual de Acerca de y panel en escritorio; Acerca de, Guía y Usuarios
  en móvil. Consulta de las diez rutas públicas/operativas a 390 px de viewport
  CSS. Se detectó desbordamiento en Usuarios/Parcelas y se corrigió; ambas rutas
  se volvieron a medir con el mismo ancho, sin desbordamiento de página.
- La revisión adicional a 320 px se interrumpió por desconexión del control del
  navegador; no se declara comprobada a ese tamaño.

La primera ejecución contra la base local no tenía usuarios. Se completó la
creación de una cuenta local por solicitud del usuario y se comprobó el inicio
de sesión. Su correo/contraseña no se incorporan al código, los ejemplos, los
tests o Git. Cada instalación conserva su propio administrador, creado según
[la guía de plataforma](plataforma-web.md).

La aplicación sigue ejecutándose localmente para su revisión. Este cambio no
despliega un servicio público, no entrena el modelo y no agrega la versión móvil.
