# Plataforma web por roles

Implementación del 2 de noviembre de 2026. Área frontend José, asistencia de Codex.
La versión móvil con Ionic/Capacitor permanece al final, después de completar y
evaluar la web. Esta entrega no contiene una aplicación Android.

## Ramas y orden de integración

1. `codex/backend-acceso-gestion`: sesiones, usuarios, roles, fincas/parcelas y auditoría.
2. `codex/backend-seguimiento-dashboard`: depende de la anterior; casos, revisiones y agregados.
3. `codex/frontend-plataforma`: depende de ambas e incorpora la landing existente
   `81f9ad7`, con navegación y pantallas nuevas. No requiere la rama del clasificador.

No se fusiona automáticamente en `main`. Revisar en ese orden; al integrar una
dependencia, cambiar el destino del siguiente PR a `main` si corresponde. La landing
del PR #9 está incorporada en la rama frontend: no reconstruirla ni perder su autoría.
Los commits de backend incluyen la identidad Git de Vladimir como coautor; los de
frontend, la identidad de José. La asistencia y verificación realizadas por Codex
se declaran; no se atribuyen revisiones o participación que no hayan ocurrido.

## Preparar una cuenta real, una sola vez

Con MongoDB del proyecto activo, desde `backend`:

```powershell
.\.venv\Scripts\python.exe -m scripts.init_db
.\.venv\Scripts\python.exe -m scripts.bootstrap_platform
```

El segundo comando pide correo, nombre y una contraseña privada de al menos doce
caracteres. No existe usuario ni contraseña predeterminada. No escribir credenciales
en Git. Las cuentas de las pruebas son efímeras y no sirven para entrar a la base real.

La configuración local conserva su puerto MongoDB y su volumen. No se migraron ni
borraron registros de `cacao` durante el desarrollo. Los índices/colecciones nuevos
se crean al inicializar y usar esta versión contra la base que hayas configurado.

Después, en terminales separadas:

```powershell
# Desde backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

```powershell
# Desde frontend
ng serve
```

Entra a la web y selecciona **Ingresar**. El administrador crea una finca y sus
parcelas, crea productores/técnicos y asigna sus fincas. Las parcelas históricas
sin finca permanecen bajo acceso administrativo, sin inventar un propietario.
La guía de [acceso](acceso-y-gestion.md) explica seguridad y compatibilidad.

## Recorrido de la web

Las páginas Inicio, Acerca de, Guía y Contacto son públicas. Contacto enlaza al canal
real del repositorio; no hay un formulario que simule enviar mensajes.

Después de ingresar, Panel muestra registros y pendientes reales de las fincas
autorizadas, con período UTC. Separar actividad en período del estado actual del
historial. Los conteos no representan incidencia de enfermedad o superficie afectada.

Parcelas permite consultar territorio; el administrador también crea/edita fincas
y parcelas. Usuarios permite altas, roles, desactivación y selección de fincas.
Auditoría pagina los eventos del servidor y reconcilia publicaciones pendientes.
Mi cuenta permite cambiar contraseña e invalida todas las sesiones anteriores.

Registrar e Historial mantienen el flujo original, ahora autenticado. Desde una
observación se abre un caso con códigos físicos de planta y mazorca. Seguimiento
reúne su evidencia, técnico responsable y revisiones. Solo el técnico responsable
registra una valoración; el productor puede aportar nuevas fotos desde el caso.
El administrador organiza la asignación, sin convertirse en técnico por ese rol.

La revisión conserva el resultado automático consultado por separado. Seguimiento
exige próxima fecha; cierre exige motivo y no implica curación. Reabrir también
requiere un motivo. Ver el [contrato de seguimiento](seguimiento-web.md).

El modelo agrícola sigue pendiente. Ni estas pantallas ni sus indicadores emiten
un diagnóstico automático de moniliasis. El trabajo de visión continúa por separado.

## Límites de esta entrega

Verificación local: 102 pruebas backend con MongoDB real temporal, 78 pruebas
Angular y construcción de producción. El navegador comprobó altas administrativas,
auditoría, registro de dos evidencias, apertura de caso, revisión técnica, cierre y
reapertura con motivo, bloqueo administrativo al técnico y ausencia de desbordamiento
a 390 px. Fotografías y cuentas de esa prueba son simuladas y la base efímera se
eliminó al finalizar; esos conteos no son resultados agrícolas.

El catálogo territorial/formularios de asignación consulta hasta 100 fincas por
carga; para un despliegue con catálogos mayores hace falta búsqueda paginada de
selección. Usuarios, casos, auditoría, revisiones y evidencia sí se paginan. El
selector original de parcelas sigue siendo un catálogo completo autorizado.
No hay recuperación de contraseña por correo, notificaciones automáticas o modo
sin conexión. Se requiere una cuenta técnica y etiquetas físicas acordadas para
operar con personas reales; la prueba simulada no valida el proceso agronómico.

Antes de desplegar: HTTPS y cookies Secure, orígenes concretos, configuración del
proxy, respaldos coordinados de MongoDB/fotos y revisión del acceso con el equipo.
No se ha desplegado un servicio público ni se cambiaron protecciones de GitHub.
