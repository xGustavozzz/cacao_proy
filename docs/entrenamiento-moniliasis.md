# Estado de entrenamiento de moniliasis

Actualizado el **16 de noviembre de 2026**. Responsable: Gustavo (visión y
datos). Esta guía distingue el trabajo comprobado de lo que todavía no se puede
presentar como resultado del modelo.

## Hecho y comprobado

- Se eligió como fuente inicial CocoaMoniliaDataSet v2, publicado en
  [Zenodo](https://zenodo.org/records/17716661) bajo licencia CC BY 4.0.
- El ZIP oficial se descargó localmente, verificó `6187303002` bytes y el MD5
  `d3531c4a62f3aaff9c146c7a8ae39a6b`.
- Se extrajeron 1.950 rutas de fotografías originales y cuatro anotaciones COCO.
  Los archivos grandes permanecen en `data/vision/`, fuera de Git.
- El entorno independiente `vision/.venv` ejecuta PyTorch CPU y los candidatos
  EfficientNet-B0 y MobileNetV3 Small sobre datos sintéticos. No son pesos de
  cacao ni resultados de precisión.
- Una muestra visual de seis imágenes mostró que, en esos casos, las coordenadas
  COCO se alinean tras aplicar la orientación EXIF.
- Se confirmó una foto idéntica entre los listados públicos de train y test;
  por ello esos listados no serán la evaluación independiente del proyecto.

## Pendiente antes de entrenar

1. Ejecutar `audit_dataset.py --mode full` y revisar errores, duplicados,
   dimensiones y referencias sin archivo.
2. Mantener los 39 objetos `m4` fuera del baseline hasta conocer su significado
   o documentar una exclusión técnica.
3. Revisar más recuadros/polígonos y fijar que el recorte aplique EXIF antes de
   usar las coordenadas COCO.
4. Agrupar copias exactas y capturas relacionadas; luego congelar particiones
   propias de entrenamiento, validación y prueba. Ningún derivado de una foto
   puede cruzar de grupo.
5. Generar un manifiesto versionado de recortes con imagen fuente, objeto COCO,
   etiqueta, grupo, partición y transformación.
6. Entrenar el primer baseline de cuatro clases (`h0`, `m1`, `m2`, `m3`) con el
   mismo manifiesto para EfficientNet-B0 y MobileNetV3 Small. El backbone se
   congelará al inicio; la selección se hará con validación, nunca con test.
7. Evaluar una única vez el test reservado: matriz de confusión, precisión,
   recall y F1 por clase, soporte, errores, latencia y límites. Sin estas
   métricas no se declara que el modelo detecta moniliasis.
8. Solo si el resultado es aceptable, guardar checkpoint, hash, clases,
   transformaciones, versión y ficha de límites; después acordar su contrato con
   backend y frontend.

## Comando inmediato

Desde la raíz del repositorio:

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/audit_dataset.py --mode full
```

Este comando no entrena ni modifica FastAPI, Angular o MongoDB. Produce el
informe necesario para decidir si se puede construir el manifiesto de datos.

## Límites actuales

La aplicación sigue devolviendo `pendiente_modelo`. No emite diagnóstico,
puntuación, severidad ni clasificación de otras enfermedades. `h0` se describe
como “sin síntomas visibles”; no certifica que una mazorca esté libre de
infección. Los resultados futuros serán apoyo orientativo y deben convivir con
la revisión humana.
