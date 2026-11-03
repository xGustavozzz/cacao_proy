# Continuidad visual y verificación del acceso

Área: frontend (José). Asistencia de implementación: Codex.
Rama: `codex/continuidad-visual-acceso`. Etapa: web; móvil permanece posterior.

## Problema y comportamiento

La portada presentaba fotografía y composición editorial, mientras Acerca de,
Guía, Contacto y Acceso se mostraban como documentos planos. La navegación
cambiaba de fondo, anchura y tipografía al pasar entre rutas.

Las páginas públicas deben compartir la identidad de la portada: verde profundo,
papel claro, cobre, títulos serif y fotografías ilustrativas existentes. Mantener
el contenido real y su alcance. Separar portada pública reutilizable, contenido,
formulario de acceso y sus estilos. El área de trabajo conserva sus funciones
con navegación y superficies consistentes. Desplazamiento natural, dimensiones
de imágenes explícitas y navegación por teclado.

## Criterios

- Cabecera y pie consistentes en rutas públicas y privadas, sin cambiar el flujo
  de registro o los permisos del servidor.
- Acerca de conserva propósito, responsabilidades y equipo; Guía explica cuatro
  pasos; Contacto conserva el enlace real de GitHub.
- Acceso presenta formulario legible, estado de envío, error del servidor y
  control accesible para mostrar/ocultar contraseña.
- El ancla del recorrido permanece en su ruta; no redirige a la portada por el
  elemento HTML `base`.
- En móvil la composición se apila y la navegación puede desplazarse dentro de
  su propio contenedor, sin desbordar la página.
- Conservar la animación existente de la landing y su movimiento reducido.
- Verificar sesión real, páginas administrativas y navegación pública; las
  credenciales y datos locales quedan fuera de Git.

## Acceso local

El problema reportado de acceso se investigó consultando el estado de la base:
no existía ningún usuario. La creación inicial no se había completado. No se
cambió el mecanismo de autenticación ni se agregó una cuenta predeterminada al
código. La cuenta local solicitada por el usuario se gestiona únicamente en su
base de datos, con la contraseña almacenada como hash scrypt con sal aleatoria.

Ver instrucciones del primer administrador en `docs/plataforma-web.md`.
