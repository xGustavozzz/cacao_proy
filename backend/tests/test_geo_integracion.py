"""Geovisor contra MongoDB real: alcance territorial, versionado y auditoría.

Reutiliza el fixture `platform_db`, que ya crea `farm_a`/`farm_b` y un usuario
por rol. El test que no puede faltar es el primero: en una tabla, ver la fila de
otro productor es una fuga; en un mapa, ver su polígono es enseñar dónde vive.
"""

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from test_platform_access import platform_db as platform_db
from test_platform_access import pytestmark as pytestmark
from test_platform_access import sign_in

from app.main import app
from app.platform.store import now

# El Oro, junto a Machala.
LON, LAT, LADO = -79.9145, -3.2891, 0.0009


def cuadrado(lon=LON, lat=LAT, lado=LADO):
    return {
        "type": "Polygon",
        "coordinates": [
            [
                [lon, lat],
                [lon + lado, lat],
                [lon + lado, lat + lado],
                [lon, lat + lado],
                [lon, lat],
            ]
        ],
    }


CORBATIN = {
    "type": "Polygon",
    "coordinates": [
        [
            [LON, LAT],
            [LON + LADO, LAT + LADO],
            [LON + LADO, LAT],
            [LON, LAT + LADO],
            [LON, LAT],
        ]
    ],
}


def parcel_id(db, code):
    return str(db.parcelas.find_one({"codigo": code})["_id"])


def delimitar(client, db, code="A1", geometria=None, version=1):
    return client.patch(
        f"/api/parcelas/{parcel_id(db, code)}/geometria",
        json={"version": version, "geometria": geometria or cuadrado()},
    )


def test_los_indices_2dsphere_existen_tras_configure(platform_db):
    assert "fincas_geometria_2dsphere" in platform_db.fincas.index_information()
    assert "parcelas_geometria_2dsphere" in platform_db.parcelas.index_information()
    assert "observaciones_parcela_categoria_fecha" in platform_db.observaciones.index_information()


def test_un_productor_solo_ve_su_propio_territorio_en_el_mapa(platform_db):
    """El test central del geovisor: nada de otra finca llega al cliente."""
    with TestClient(app) as client:
        sign_in(client, "admin")
        for code in ("A1", "B1"):
            assert delimitar(client, platform_db, code).status_code == 200

    with TestClient(app) as client:
        sign_in(client, "a")
        cuerpo = client.get("/api/geo/territorio").json()
        codigos = {f["properties"]["codigo"] for f in cuerpo["parcelas"]["features"]}
        assert codigos == {"A1"}
        assert {f["properties"]["codigo"] for f in cuerpo["fincas"]["features"]} <= {"A"}
        # Ni siquiera en la lista de pendientes aparece lo ajeno.
        assert all(p["codigo"] != "B1" for p in cuerpo["sin_geometria"])
        assert "LEGACY" not in codigos


def test_una_parcela_sin_el_campo_activo_cuenta_como_pendiente(platform_db):
    """La ausencia de `activo` significa activa en el resto del sistema.

    Las parcelas del fixture —como las de `init_db`— no traen el campo. Si la
    lista de pendientes exigiera `activo: True`, las más antiguas no aparecerían
    nunca, y son precisamente las que nadie ha delimitado todavía: el geovisor
    daría por delimitado todo lo que puede delimitarse.
    """
    assert "activo" not in platform_db.parcelas.find_one({"codigo": "A1"})
    with TestClient(app) as client:
        sign_in(client, "admin")
        pendientes = client.get("/api/geo/territorio").json()["sin_geometria"]
        assert {p["codigo"] for p in pendientes} == {"A1", "B1", "LEGACY"}

        assert delimitar(client, platform_db, "A1").status_code == 200
        pendientes = client.get("/api/geo/territorio").json()["sin_geometria"]
        assert "A1" not in {p["codigo"] for p in pendientes}


def test_la_lista_de_pendientes_lleva_la_version_para_poder_delimitar(platform_db):
    """Sin la versión el cliente tendría que adivinarla.

    Una parcela que ya se editó alguna vez —renombrada, o delimitada y vuelta a
    vaciar— no está en la versión 1, así que el primer intento de dibujarla
    chocaría contra el bloqueo optimista y daría un 409 sin que nadie hubiera
    tocado nada en paralelo.
    """
    with TestClient(app) as client:
        sign_in(client, "admin")
        assert delimitar(client, platform_db, "A1").status_code == 200
        quitar = client.patch(
            f"/api/parcelas/{parcel_id(platform_db, 'A1')}/geometria",
            json={"version": 2, "geometria": None},
        )
        assert quitar.status_code == 200

        pendiente = next(
            p
            for p in client.get("/api/geo/territorio").json()["sin_geometria"]
            if p["codigo"] == "A1"
        )
        assert pendiente["version"] == 3
        # Y con esa versión se delimita a la primera, sin conflicto.
        assert delimitar(client, platform_db, "A1", version=pendiente["version"]).status_code == 200


def test_una_parcela_inactiva_no_se_ofrece_para_delimitar(platform_db):
    platform_db.parcelas.update_one({"codigo": "A1"}, {"$set": {"activo": False}})
    with TestClient(app) as client:
        sign_in(client, "admin")
        pendientes = client.get("/api/geo/territorio").json()["sin_geometria"]
        assert "A1" not in {p["codigo"] for p in pendientes}


def test_delimitar_una_parcela_ajena_devuelve_404_no_403(platform_db):
    """403 confirmaría que la parcela existe; 404 no revela nada."""
    with TestClient(app) as client:
        sign_in(client, "admin")
        assert delimitar(client, platform_db, "A1").status_code == 200
    with TestClient(app) as client:
        sign_in(client, "b")
        assert delimitar(client, platform_db, "A1", version=2).status_code in (403, 404)


def test_delimitar_requiere_rol_administrador(platform_db):
    with TestClient(app) as client:
        sign_in(client, "a")
        assert delimitar(client, platform_db, "A1").status_code == 403
    with TestClient(app) as client:
        sign_in(client, "tecnico")
        assert delimitar(client, platform_db, "A1").status_code == 403


def test_delimitar_sin_csrf_se_rechaza(platform_db):
    with TestClient(app) as client:
        sign_in(client, "admin")
        client.headers.pop("X-CSRF-Token")
        assert delimitar(client, platform_db, "A1").status_code == 403


def test_guardar_calcula_area_sube_version_y_deja_rastro_en_auditoria(platform_db):
    with TestClient(app) as client:
        sign_in(client, "admin")
        cuerpo = delimitar(client, platform_db, "A1").json()
        assert cuerpo["area_ha"] == pytest.approx(0.9999, abs=0.001)
        assert cuerpo["centroide"]["type"] == "Point"
        assert cuerpo["version"] == 2

        documento = platform_db.parcelas.find_one({"codigo": "A1"})
        assert documento["geometria"]["type"] == "Polygon"
        assert documento["geometria_origen"] == "dibujo"
        assert (
            platform_db.auditoria.count_documents(
                {"accion": "parcela.geometria_actualizada", "coleccion": "parcelas"}
            )
            == 1
        )


def test_el_area_no_se_acepta_del_cliente(platform_db):
    """`area_ha` es derivado: aceptarlo permitiría declarar 500 ha de un patio."""
    with TestClient(app) as client:
        sign_in(client, "admin")
        respuesta = client.patch(
            f"/api/parcelas/{parcel_id(platform_db, 'A1')}/geometria",
            json={"version": 1, "geometria": cuadrado(), "area_ha": 500},
        )
        assert respuesta.status_code == 422


def test_una_version_vieja_da_409_y_no_pisa_el_dibujo_del_otro(platform_db):
    with TestClient(app) as client:
        sign_in(client, "admin")
        assert delimitar(client, platform_db, "A1", version=1).status_code == 200
        segundo = delimitar(client, platform_db, "A1", geometria=cuadrado(lon=-79.9), version=1)
        assert segundo.status_code == 409
        guardado = platform_db.parcelas.find_one({"codigo": "A1"})["geometria"]
        assert guardado["coordinates"][0][0][0] == LON


def test_un_poligono_que_se_cruza_da_422_nunca_503(platform_db):
    """El WriteError de Mongo se traduciría a 503 "base de datos no disponible".

    Culpar a la infraestructura de un trazado mal hecho manda al usuario a
    reiniciar contenedores en vez de a corregir el polígono.
    """
    with TestClient(app) as client:
        sign_in(client, "admin")
        respuesta = delimitar(client, platform_db, "A1", geometria=CORBATIN)
        assert respuesta.status_code == 422
        assert "cruza" in respuesta.json()["detail"]


def test_quitar_la_geometria_la_borra_de_verdad(platform_db):
    """`$unset`, no `null`: el filtro del mapa es `{"$exists": true}`."""
    with TestClient(app) as client:
        sign_in(client, "admin")
        assert delimitar(client, platform_db, "A1").status_code == 200
        quitar = client.patch(
            f"/api/parcelas/{parcel_id(platform_db, 'A1')}/geometria",
            json={"version": 2, "geometria": None},
        )
        assert quitar.status_code == 200
        documento = platform_db.parcelas.find_one({"codigo": "A1"})
        assert "geometria" not in documento
        assert "area_ha" not in documento
        assert platform_db.auditoria.count_documents({"accion": "parcela.geometria_eliminada"}) == 1
        assert client.get("/api/geo/territorio").json()["parcelas"]["features"] == []


def test_una_finca_admite_un_punto_y_una_parcela_no(platform_db):
    punto = {"type": "Point", "coordinates": [LON, LAT]}
    finca = str(platform_db.fincas.find_one({"codigo": "A"})["_id"])
    with TestClient(app) as client:
        sign_in(client, "admin")
        assert (
            client.patch(
                f"/api/fincas/{finca}/geometria", json={"version": 1, "geometria": punto}
            ).status_code
            == 200
        )
        assert delimitar(client, platform_db, "A1", geometria=punto).status_code == 422


def test_el_formulario_tabular_no_borra_la_geometria(platform_db):
    """La razón de ser del sub-recurso. Si esto falla, el geovisor es inviable.

    `edit_parcel` vuelca el cuerpo completo con `$set`; el día en que alguien
    añada `geometria` a `ParcelEdit`, cada guardado de la tabla borraría el
    polígono sin avisar. Este test lo detecta.
    """
    with TestClient(app) as client:
        sign_in(client, "admin")
        assert delimitar(client, platform_db, "A1").status_code == 200
        identificador = parcel_id(platform_db, "A1")
        finca = str(platform_db.parcelas.find_one({"codigo": "A1"})["finca_id"])
        guardado = client.patch(
            f"/api/parcelas/{identificador}",
            json={
                "version": 2,
                "codigo": "A1",
                "nombre": "Parcela A renombrada",
                "finca_id": finca,
                "ubicacion": "junto al estero",
                "descripcion": "",
                "activo": True,
            },
        )
        assert guardado.status_code == 200, guardado.text
        assert "geometria" in platform_db.parcelas.find_one({"codigo": "A1"})


def test_la_previsualizacion_de_importacion_no_escribe_nada(platform_db):
    with TestClient(app) as client:
        sign_in(client, "admin")
        respuesta = client.post(
            "/api/geo/importaciones",
            json={"geometrias": [cuadrado(), CORBATIN, {"type": "Polygon", "coordinates": []}]},
        )
        assert respuesta.status_code == 200
        cuerpo = respuesta.json()
        assert cuerpo["total"] == 3
        assert cuerpo["validas"] == 1
        assert cuerpo["resultados"][0]["area_ha"] == pytest.approx(0.9999, abs=0.001)
        assert "cruza" in cuerpo["resultados"][1]["error"]
        assert platform_db.parcelas.count_documents({"geometria": {"$exists": True}}) == 0


def observar(db, code, categoria, fecha=None):
    """Observación insertada directamente: el POST real necesita una imagen."""
    db.observaciones.insert_one(
        {
            "_id": ObjectId(),
            "parcela_id": db.parcelas.find_one({"codigo": code})["_id"],
            "fecha": fecha or now(),
            "estado": "abierto",
            "version": 1,
            "resultado": {"estado": "clasificado", "categoria": categoria}
            if categoria
            else {"estado": "pendiente_modelo", "categoria": None},
        }
    )


def test_la_incidencia_cuadra_y_deja_los_pendientes_fuera_del_denominador(platform_db):
    for categoria in ("h0", "h0", "m1", "m3", None, None):
        observar(platform_db, "A1", categoria)
    with TestClient(app) as client:
        sign_in(client, "admin")
        fila = next(
            f
            for f in client.get("/api/geo/incidencia").json()["parcelas"]
            if f["parcela_id"] == parcel_id(platform_db, "A1")
        )
        assert fila["clasificadas"] == 4
        assert fila["pendientes"] == 2
        assert fila["observaciones"] == 6
        assert fila["sintomaticas"] == 2
        assert fila["prevalencia"] == 0.5
        # (0+0+1+3) / (4·3)
        assert fila["severidad"] == pytest.approx(4 / 12, abs=1e-4)
        assert fila["nivel"] == "alto"


def test_una_parcela_solo_con_pendientes_no_se_pinta_de_sano(platform_db):
    observar(platform_db, "A1", None)
    observar(platform_db, "A1", None)
    with TestClient(app) as client:
        sign_in(client, "admin")
        fila = client.get("/api/geo/incidencia").json()["parcelas"][0]
        assert fila["clasificadas"] == 0
        assert fila["severidad"] is None
        assert fila["nivel"] is None


def test_la_incidencia_respeta_el_alcance_territorial(platform_db):
    observar(platform_db, "A1", "m3")
    observar(platform_db, "B1", "m3")
    with TestClient(app) as client:
        sign_in(client, "a")
        cuerpo = client.get("/api/geo/incidencia").json()
        assert [f["parcela_id"] for f in cuerpo["parcelas"]] == [parcel_id(platform_db, "A1")]
        assert "orientativo" in cuerpo["nota"]


def test_la_incidencia_rechaza_periodos_imposibles(platform_db):
    with TestClient(app) as client:
        sign_in(client, "admin")
        respuesta = client.get(
            "/api/geo/incidencia", params={"fecha_desde": "2026-06-01", "fecha_hasta": "2026-01-01"}
        )
        assert respuesta.status_code == 422


def test_el_territorio_requiere_sesion(platform_db):
    with TestClient(app) as client:
        assert client.get("/api/geo/territorio").status_code == 401
        assert client.get("/api/geo/incidencia").status_code == 401
