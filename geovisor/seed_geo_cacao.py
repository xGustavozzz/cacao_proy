from pymongo import GEOSPHERE, MongoClient

MONGO_URI = "mongodb://127.0.0.1:27017/"
DB_NAME = "cacao"

GEO_BY_CODIGO = {
    "PAR-001": [-79.9145, -3.2891],  # Sector UTMACH / Machala Sur
    "PAR-002": [-79.8250, -3.2295],  # Sector El Guabo - Barbones
    "PAR-003": [-79.8070, -3.3256],  # Sector Pasaje - Loma de Franco
}

FALLBACK_COORDS = [
    [-79.9585, -3.2586],
    [-79.8740, -3.2980],
    [-79.9620, -3.4490],
]

EXTRA_PARCELAS = [
    {
        "codigo": "PAR-004",
        "nombre": "Parcela Cacaotera El Guabo",
        "ubicacion": "Cantón El Guabo, El Oro",
        "simulada": True,
        "activo": True,
        "version": 1,
        "descripcion": "Lote experimental de cacao CCN-51 en El Guabo.",
        "geo": {"type": "Point", "coordinates": [-79.8325, -3.2420]},
    },
    {
        "codigo": "PAR-005",
        "nombre": "Parcela Cacaotera Pasaje",
        "ubicacion": "Cantón Pasaje, El Oro",
        "simulada": True,
        "activo": True,
        "version": 1,
        "descripcion": "Lote de seguimiento fitosanitario en Pasaje.",
        "geo": {"type": "Point", "coordinates": [-79.7980, -3.3325]},
    },
    {
        "codigo": "PAR-006",
        "nombre": "Parcela Cacaotera Santa Rosa",
        "ubicacion": "Cantón Santa Rosa, El Oro",
        "simulada": True,
        "activo": True,
        "version": 1,
        "descripcion": "Lote demostrativo en zona húmeda de Santa Rosa.",
        "geo": {"type": "Point", "coordinates": [-79.9615, -3.4485]},
    },
]


def main():
    client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
    client.admin.command("ping")
    db = client[DB_NAME]
    col = db["parcelas"]

    existentes = list(col.find({}))
    for idx, doc in enumerate(existentes):
        if "geo" not in doc:
            codigo = doc.get("codigo", "")
            coords = GEO_BY_CODIGO.get(codigo, FALLBACK_COORDS[idx % len(FALLBACK_COORDS)])
            col.update_one(
                {"_id": doc["_id"]},
                {"$set": {"geo": {"type": "Point", "coordinates": coords}}},
            )

    if col.count_documents({}) < 6:
        for extra in EXTRA_PARCELAS:
            col.update_one(
                {"codigo": extra["codigo"]},
                {"$setOnInsert": extra},
                upsert=True,
            )

    col.create_index([("geo", GEOSPHERE)], name="idx_parcelas_geo_2dsphere")

    total = col.count_documents({})
    con_geo = col.count_documents({"geo": {"$exists": True}})
    near_res = list(
        col.find(
            {
                "geo": {
                    "$near": {
                        "$geometry": {"type": "Point", "coordinates": [-79.9585, -3.2586]},
                        "$maxDistance": 25000,
                    }
                }
            },
            {"_id": 0, "codigo": 1, "nombre": 1, "geo": 1},
        )
    )
    print(f"cacao.parcelas total={total}, con_geo={con_geo}")
    print("Indices:", list(col.index_information().keys()))
    print(f"$near (25km de Machala): {len(near_res)} parcelas -> {[x['codigo'] for x in near_res]}")


if __name__ == "__main__":
    main()
