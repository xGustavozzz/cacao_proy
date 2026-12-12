# Geovisor — guion de prueba manual

Nada de lo que hay aquí lo cubre la suite automática, y no por descuido: son
cosas que solo fallan con un dedo, una pantalla que gira o una conexión que se
cae a mitad. Conviene recorrerlo antes de entregar y después de tocar
`map-canvas.ts` o `draw-controller.ts`.

Preparación: `docker compose up -d mongodb`, `python -m scripts.init_db`,
`python -m scripts.seed_geo_demo --confirm`, backend en marcha y `npm start` en
`frontend/`. Hace falta una cuenta con rol administrador.

## 1. Dibujar con el dedo en un Android físico

El emulador miente: tiene puntero, no dedo.

1. Abre `/geovisor` en el teléfono y toca una parcela de "Todavía sin delimitar".
2. Marca cuatro esquinas tocando el mapa.
3. **Arrastra un vértice.** Debe agarrarse al primer intento. Si hay que apuntar
   con precisión, el área de toque se quedó corta: son 22 px de icono para un
   punto visible de 14.
4. Toca un punto tenue entre dos vértices: debe insertar uno nuevo ahí.
5. Doble toque sobre un vértice: debe quitarlo. Con solo tres, **no debe hacer
   nada** — dejar el trazado por debajo del mínimo lo volvería imposible de
   guardar sin explicar por qué.
6. Comprueba que el mapa no se desplaza mientras arrastras un vértice.

## 2. Girar la pantalla a mitad de trazado

1. Con tres vértices puestos, gira el teléfono.
2. El mapa debe redibujarse completo. **Si queda media pantalla gris**,
   `invalidateSize()` no se está llamando: mira el `ResizeObserver`.
3. Los vértices deben seguir sobre el mismo terreno, no sobre los mismos píxeles.

## 3. Modo avión durante el guardado

1. Dibuja un contorno y activa el modo avión antes de pulsar *Guardar contorno*.
2. Debe aparecer un aviso de conexión, **y el trazado debe seguir en el mapa**.
3. Desactiva el modo avión y vuelve a guardar: tiene que funcionar sin redibujar.

Perder diez minutos de trazado por una antena es motivo suficiente para que
nadie vuelva a usar la pantalla.

## 4. Conflicto de versión entre dos administradores

Necesita dos sesiones, en dos navegadores.

1. En A, empieza a dibujar la parcela X y no guardes todavía.
2. En B, delimita la misma parcela X y guarda.
3. En A, guarda. Debe decir que el registro cambió y **conservar tu trazado**.
4. Guarda otra vez sin redibujar nada: ahora debe funcionar, porque la versión
   se recarga sola.

## 5. Fluidez con muchos polígonos

Con unas cuarenta parcelas delimitadas, en un Android de gama baja:

1. Desplaza y amplía el mapa. Debe ir fluido; si da tirones, comprueba que
   `preferCanvas: true` sigue puesto.
2. Enciende y apaga la capa de incidencia varias veces: no debe acumular
   lentitud.
3. Entra y sal del geovisor diez veces y vuelve a desplazar. **Si se arrastra,
   es fuga de memoria**: `map.remove()` no se está llamando al destruir.

## 6. Lo que el mapa dice cuando no sabe

1. Busca una parcela con fotografías sin analizar y ninguna clasificada.
2. Debe verse **sin relleno, solo su contorno punteado en gris**, dejando ver el
   terreno debajo. Nunca verde, nunca con un color de la rampa.
3. Su fila de la tabla debe estar **al final**, no mezclada con las de severidad
   baja, y decir "Sin observaciones clasificadas".
4. La nota de la leyenda debe estar visible sin desplazarse dentro del panel.

Mira la pantalla en escala de grises (los ajustes de accesibilidad de Android
lo permiten): la parcela sin datos debe seguir siendo distinguible. Es la
comprobación que motivó dibujarla sin relleno — su gris y el cobre de "media"
tienen contraste 1,00 entre sí.

## 7. Teclado y lector de pantalla

En escritorio, sin tocar el ratón:

1. Tabula hasta el panel de capas. Cada casilla debe mostrar un foco visible y
   responder con espacio.
2. Tabula hasta los controles de zoom del mapa: también deben mostrar foco.
3. Con un lector de pantalla, comprueba que el mapa se anuncia con su resumen
   ("Mapa con N parcelas delimitadas. Debajo hay una tabla con los mismos
   datos") y que la tabla de abajo se puede recorrer por filas.

## 8. Importar un archivo real

Exporta una parcela desde Google Earth como `.kml` y súbela.

1. Debe leerse con su nombre y su área, sin que la altitud rompa nada.
2. Prueba también con un `.kmz`: debe pedir que lo descomprimas, no fallar.
3. Asigna el contorno a una parcela y guarda; comprueba en `/auditoria` que
   quedó registrado como `parcela.geometria_actualizada`.
