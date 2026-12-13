// Geovisor independiente de Vladimir — CONSERVADO, NO SE USA
//
// El geovisor del proyecto es el integrado en la aplicación: Angular en
// `frontend/src/app/platform/pages/geovisor/` y FastAPI en
// `backend/app/platform/geo_router.py`, accesible en la ruta /geovisor.
//
// Este prototipo se conserva comentado porque fue el primer intento del equipo y
// documenta de dónde salieron las coordenadas de El Oro que hoy usa la semilla
// real. No se borra, pero tampoco debe ejecutarse: no tiene autenticación ni
// alcance territorial —cualquiera que alcance el puerto 3060 ve todas las
// parcelas de todas las fincas—, lee un campo `geo` que el modelo real no usa
// (la geometría vive en `geometria`), y `server.js` apunta con `module.paths` a
// una carpeta concreta del ordenador de Vladimir, así que no arranca en ninguna
// otra máquina.
//
// Ver `geovisor/README.md`.

// Código original, desactivado:
// 'use strict';
// const path = require('path');
//
// module.paths.push(
//   'C:\\Users\\vladi\\Documents\\Talleres_04Dic\\biblioteca_app\\biblioteca_app\\node_modules'
// );
//
// const express = require('express');
// const { MongoClient } = require('mongodb');
//
// const app = express();
// const PORT = 3060;
// const MONGO_URI = 'mongodb://127.0.0.1:27017';
// const DB_NAME = 'cacao';
// const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
// let db;
//
// app.use(express.json());
// app.use(express.static(path.join(__dirname, 'public')));
//
// app.get('/api/resumen', async (_req, res, next) => {
//   try {
//     const [parcelas, parcelasConGeo, observaciones, fincas, casos] = await Promise.all([
//       db.collection('parcelas').countDocuments({}),
//       db.collection('parcelas').countDocuments({ geo: { $exists: true } }),
//       db.collection('observaciones').countDocuments({}),
//       db.collection('fincas').countDocuments({}),
//       db.collection('casos').countDocuments({}),
//     ]);
//     res.json({
//       baseDatos: DB_NAME,
//       parcelas,
//       parcelasConGeo,
//       observaciones,
//       fincas,
//       casos,
//     });
//   } catch (e) {
//     next(e);
//   }
// });
//
// async function enrichParcelas(parcelasDocs) {
//   const counts = await db
//     .collection('observaciones')
//     .aggregate([{ $group: { _id: '$parcela_id', total: { $sum: 1 } } }])
//     .toArray();
//
//   const countMap = new Map();
//   for (const c of counts) {
//     if (c._id !== null && c._id !== undefined) {
//       countMap.set(String(c._id), c.total);
//     }
//   }
//
//   return parcelasDocs.map((p) => ({
//     ...p,
//     _id: String(p._id),
//     observacionesCount: countMap.get(String(p._id)) || 0,
//   }));
// }
//
// app.get('/api/parcelas', async (_req, res, next) => {
//   try {
//     const docs = await db
//       .collection('parcelas')
//       .find({ geo: { $exists: true } })
//       .sort({ codigo: 1 })
//       .toArray();
//     res.json(await enrichParcelas(docs));
//   } catch (e) {
//     next(e);
//   }
// });
//
// app.get('/api/parcelas/cercanas', async (req, res, next) => {
//   try {
//     const lng = Number(req.query.lng ?? -79.9585);
//     const lat = Number(req.query.lat ?? -3.2586);
//     const radio = Number(req.query.radio ?? 15000);
//     if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(radio)) {
//       return res.status(400).json({ error: 'Parámetros lng, lat o radio inválidos.' });
//     }
//     const docs = await db
//       .collection('parcelas')
//       .find({
//         geo: {
//           $near: {
//             $geometry: { type: 'Point', coordinates: [lng, lat] },
//             $maxDistance: radio,
//           },
//         },
//       })
//       .toArray();
//     res.json(await enrichParcelas(docs));
//   } catch (e) {
//     next(e);
//   }
// });
//
// async function start() {
//   await client.connect();
//   db = client.db(DB_NAME);
//   app.listen(PORT, '127.0.0.1', () => {
//     console.log(`Geovisor Cacao corriendo en http://localhost:${PORT} | BD: ${DB_NAME}`);
//   });
// }
//
// start().catch((err) => {
//   console.error(err);
//   process.exit(1);
// });
