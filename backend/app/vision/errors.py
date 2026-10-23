"""Errores de entrada que el backend podrá adaptar a respuestas HTTP."""


class VisionInputError(ValueError):
    """El contenido recibido no es una imagen admitida por el módulo."""
