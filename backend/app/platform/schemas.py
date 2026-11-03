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


class PasswordChange(Input):
    actual: str = Field(min_length=1, max_length=128)
    nueva: str = Field(min_length=12, max_length=128)
