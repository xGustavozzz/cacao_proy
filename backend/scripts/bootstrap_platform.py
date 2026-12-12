"""Crear índices y una cuenta administradora mediante entrada privada interactiva."""

import argparse
from getpass import getpass

from app.config import get_settings
from app.database import create_mongo_client
from app.platform.schemas import NewUser
from app.platform.security import password_hash
from app.platform.store import insert, reconcile


def configure(db):
    from app.platform.followup import configure as configure_followup

    configure_followup(db)
    db.usuarios.create_index("email", unique=True, name="usuarios_email_unico")
    db.fincas.create_index("codigo", unique=True, name="fincas_codigo_unico")
    db.parcelas.create_index("finca_id", name="parcelas_finca")
    db.sesiones.create_index("expira_en", expireAfterSeconds=0, name="sesiones_expiracion")
    db.limites_login.create_index("expira_en", expireAfterSeconds=0, name="limites_expiracion")
    db.auditoria.create_index([("fecha", -1), ("_id", -1)], name="auditoria_fecha")
    # Geovisor. Los 2dsphere son dispersos porque `geometria` se borra con
    # $unset, nunca se guarda como null: así solo indexan lo delimitado.
    db.fincas.create_index([("geometria", "2dsphere")], name="fincas_geometria_2dsphere")
    db.parcelas.create_index([("geometria", "2dsphere")], name="parcelas_geometria_2dsphere")
    # Sostiene la agregación de incidencia por parcela y categoría.
    db.observaciones.create_index(
        [("parcela_id", 1), ("resultado.categoria", 1), ("fecha", -1)],
        name="observaciones_parcela_categoria_fecha",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reconcile", action="store_true")
    args = parser.parse_args()
    with create_mongo_client(get_settings()) as client:
        db = client[get_settings().mongodb_database]
        configure(db)
        if args.reconcile:
            reconcile(db)
            print("Reconciliación de auditoría terminada.")
            return
        email = input("Correo del administrador: ").strip().lower()
        if db.usuarios.find_one({"email": email}):
            parser.exit(1, "La cuenta ya existe; no se modifica su contraseña.\n")
        password = getpass("Contraseña nueva (mínimo 12 caracteres): ")
        if password != getpass("Repite la contraseña: "):
            parser.exit(1, "Las contraseñas no coinciden.\n")
        body = NewUser(
            email=email, nombre=input("Nombre: ").strip(), password=password, rol="administrador"
        )
        from bson import ObjectId

        identifier = ObjectId()
        actor = {"_id": identifier, "nombre": body.nombre}
        insert(
            db,
            "usuarios",
            {
                "_id": identifier,
                "email": body.email,
                "nombre": body.nombre,
                "rol": "administrador",
                "activo": True,
                "finca_ids": [],
                "auth_version": 1,
                "password_hash": password_hash(body.password),
            },
            actor,
            "administrador.inicializado",
        )
        print("Cuenta creada. La contraseña no se guarda ni imprime en texto plano.")


if __name__ == "__main__":
    main()
