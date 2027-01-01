"""Contratos de entrada estrictos, sin asignación masiva de documentos MongoDB."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")

    @field_validator("*", mode="before")
    @classmethod
    def trim_text(cls, value, info: ValidationInfo):
        if isinstance(value, str) and info.field_name not in ("password", "actual", "nueva"):
            return value.strip()
        return value


class Login(Input):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        value = value.lower()
        if "@" not in value or any(character.isspace() for character in value):
            raise ValueError("Introduce un correo válido.")
        return value

    @field_validator("password", mode="before")
    @classmethod
    def preserve_password(cls, value):
        # La configuración de cadenas no debe transformar una contraseña.
        return value


class NewUser(Login):
    nombre: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=12, max_length=128)
    rol: Literal["administrador", "tecnico", "productor"]
    finca_ids: list[str] = Field(default_factory=list, max_length=100)


class UserEdit(Input):
    version: int = Field(ge=1)
    nombre: str = Field(min_length=2, max_length=120)
    rol: Literal["administrador", "tecnico", "productor"]
    activo: bool
    finca_ids: list[str] = Field(default_factory=list, max_length=100)


class FarmInput(Input):
    codigo: str = Field(min_length=2, max_length=32, pattern=r"^[A-Za-z0-9_-]+$")
    nombre: str = Field(min_length=2, max_length=120)
    ubicacion: str = Field(default="", max_length=300)
    descripcion: str = Field(default="", max_length=1000)


class FarmEdit(FarmInput):
    version: int = Field(ge=1)
    activo: bool


class ParcelInput(FarmInput):
    finca_id: str


class ParcelEdit(ParcelInput):
    version: int = Field(ge=1)
    activo: bool


class GeometryEdit(Input):
    """Sub-recurso de geometría, deliberadamente separado de FarmEdit/ParcelEdit.

    `geometria` NUNCA debe añadirse a los esquemas de edición tabular: esos
    endpoints hacen `model_dump()` y lo entregan entero a `update()`, así que un
    formulario que no conoce el campo lo enviaría como `null` y borraría el
    polígono en silencio. Aquí, en cambio, `None` significa literalmente
    "quita la geometría", porque el único cliente es el geovisor.

    La forma interna del GeoJSON no se declara en Pydantic sino en
    `app.platform.geo.validate_geometry`, que devuelve mensajes en castellano y
    explica el motivo del rechazo; un `dict` anidado daría un 422 ilegible.
    `area_ha` y `centroide` son derivados y jamás se aceptan del cliente.
    """

    version: int = Field(ge=1)
    # Obligatorio a propósito: ausencia (422) no es lo mismo que `null`
    # explícito, que el contrato autoriza como borrado desde el geovisor.
    geometria: dict | None
    origen: Literal["dibujo", "importacion"] = "dibujo"


class GeometryPreview(Input):
    """Validación previa de una importación. No escribe nada en la base.

    La importación deliberadamente no tiene camino de escritura propio: este
    endpoint solo dice qué es válido y cuánta área mide, y el guardado real
    pasa por los mismos PATCH de geometría, con su versionado y su auditoría.
    """

    geometrias: list[dict] = Field(min_length=1, max_length=200)


class PasswordChange(Input):
    actual: str = Field(min_length=1, max_length=128)
    nueva: str = Field(min_length=12, max_length=128)
