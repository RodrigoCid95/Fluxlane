# Fluxlane · Fase 4 — Madurez

Revisión del 2026-12-15 sobre el repositorio (`package` 1.4.0, commit `430dcb1`), pensando en dos servicios: un proxy
HTTP a un modelo de IA (peticiones largas, autenticación por pase firmado, cuotas en MySQL) y un monitoreo de sucursales
(ingesta, panel con sesiones, purga diaria), en hosting Node administrado.

**Cómo se comprobó:** «probado» es con una app mínima compilada con `fxl build` en Windows y Node 24. «Leído» es del
código, sin ejecutarlo. No se probó en el hosting, ni Sockets, ni `fxl start`.

## Lo que ya está bien

Rutas con decoradores, inyección de configuración, bibliotecas y servicios, tamaño de cuerpo configurable
(`bodyParser`), CORS y cabeceras, `FluxError`, hooks de arranque y apagado, logger, `.env`, comandos CLI, `PORT` del
entorno y modo de un solo proceso. Para leer el cuerpo original (firmas) basta `bodyParser.json.verify`.

## F4.0 — Fallos que corregir antes de usarlo

| # | Fallo | Evidencia | Terminado cuando |
|---|---|---|---|
| 1 | **`fxl` sin argumentos vacía los controladores existentes** (`lib/install.js` hace `writeFileSync(ruta, '')` sin comprobar si existen) | Probado: dos archivos pasaron a 0 bytes | No se sobrescribe ningún archivo que ya exista |
| 2 | **Un decorador en el orden equivocado deja la ruta sin protección.** Con `@Post()` escrito encima de `@Validate` o `@Before`, solo se imprime un error y la ruta se publica sin ese middleware | Probado con `@Validate`; `@Before` usa la misma lógica (leído) | El orden no importa, o el arranque falla |
| 3 | `@Validate` y `@Endpoint({ validate })` descartan el dato validado: el handler recibe el cuerpo original, con campos de más y sin convertir | Probado | El handler recibe el resultado del esquema |
| 4 | Las bibliotecas asíncronas no se esperan: `ready` se exporta y nadie lo usa; la primera petición ve `undefined` | Probado | El servidor no escucha hasta que estén listas; si una falla, no arranca |
| 5 | Si el proceso de workers muere, no se relanza y toda llamada posterior falla (`ERR_IPC_CHANNEL_CLOSED`) | Probado | Se relanza con espera creciente, o el proceso principal termina |
| 6 | Sin `onError`, los errores responden HTML con la traza (salvo `NODE_ENV=production`) | Probado | Manejador por defecto en JSON `{ code, message }`, sin traza en producción |
| 7 | Sin `experimentalDecorators` en `tsconfig.json`, la app compila y truena al arrancar con un error que no dice la causa | Probado | `fxl build` lo fuerza o lo exige con un mensaje claro |
| 8 | En Sockets, devolver `false` en `connect` no desconecta: el cliente queda conectado sin eventos | Leído | Se desconecta |

Menores (leídos): el mensaje de comando inexistente imprime literalmente `.trim()`; `engines` dice Node 18 pero
`fxl build` compila para Node 22 y `fxl start` para Node 18.

**Avance (2026-12-15):** **F4.0 completo** (1 a 8 y los menores), con pruebas (`npm test`: unitarias de `fluxlanetests.md` e
integración que compila una app y le hace peticiones). Cambios de comportamiento para la 1.5.0:

- Varios `@Before` o `@After` en un método corren de arriba hacia abajo (antes, al revés).
- La validación corre siempre después de los `@Before`, y el handler o evento recibe el dato validado.
- El arranque falla si un método tiene `@Before`, `@After` o `@Validate` sin ruta ni evento, si un middleware nombrado
  no existe, o si `@Endpoint`/`@Event` están mal declarados.
- `fxl` no toca un controlador que ya exista.
- El servidor, los workers, los sockets y los comandos esperan a las bibliotecas asíncronas; si una falla, la app
  termina.
- Los errores responden `{ "error": { "code", "message", "details"? } }`, igual que la validación. En una compilación
  (`fxl build`) un 5xx no expone mensaje ni traza; queda en el registro. `events.onError` sigue corriendo antes.
- `fxl build` y `fxl start` fallan si falta `experimentalDecorators`.
- El proceso de workers se relanza (sin espera la primera vez, hasta 10 s si sigue cayendo); mientras tanto las
  llamadas fallan con `FXL_WORKER_UNAVAILABLE`.
- En Sockets, `connect` que devuelve `false` o lanza un error desconecta al cliente.
- Requiere Node 22 (`engines`), que es para lo que se compila.

**1.5.0 lista para publicar:** CI en `.github/workflows/ci.yml` (Linux y Windows, Node 22 y 24; aún sin correr),
cambios en `package/CHANGELOG.md` y el paquete empaquetado probado en una app nueva, sin vulnerabilidades conocidas.
En el ejemplo queda un aviso de `tar`, que llega con `sqlite3` y no se publica.

Vistos al corregir y sin resolver: con un `connect` asíncrono, los eventos que el cliente envíe antes de que termine se
pierden (leído, sin prueba); las rutas inexistentes responden el 404 en HTML de Express.

## F4.1 — Poder confiar en el framework

1. **Pruebas.** `package/test` está vacía; aplicar `fluxlanetests.md` y añadir pruebas de extremo a extremo que
   compilen una app de ejemplo y le hagan peticiones (habrían atrapado los fallos 2, 3, 4 y 7).
2. **CI** en GitHub Actions, en Linux y Windows.
3. **Publicar.** En npm solo existe la 1.0.0: nada de lo posterior se puede instalar.
4. **`createApp()`** que arme la app sin escuchar, para que cada proyecto pruebe sus rutas.
5. **Revisión de tipos** en `fxl build` (opcional, con `tsc --noEmit`): esbuild no comprueba tipos.
6. **`fxl` sin preguntas:** con la salida no interactiva, `build` falla con mensaje en lugar de preguntar.

**Avance 1.6.0 (rama `v1.6.0`):** hechos el 4 (`createApp()` en `dist/app.js`), el 5 y el 6.

## F4.2 — Lo que necesita el proxy

1. **Apagado ordenado con plazo:** dejar de aceptar, esperar las peticiones en curso hasta N segundos y cortar.
2. **Plazos HTTP configurables** (`requestTimeout`, `headersTimeout`, `keepAliveTimeout`).
3. **Señal de cancelación por petición** (`AbortSignal`) que se active si el cliente se va, para no seguir pagando una
   llamada al modelo que nadie espera.
4. **Id de petición y registro de accesos** (método, ruta, código, duración), con salida en JSON.
5. **Ruta de salud** con comprobaciones que aporta la app (base, dependencias).
6. **Validar la configuración al arrancar:** variables obligatorias; si faltan, no arranca.

Límites de uso, verificación de firmas y MySQL: código de la aplicación (middleware y bibliotecas), no del framework.

**Avance 1.6.0:** hechos del 1 al 6. Pendiente visto al hacerlo: con Ctrl+C en una terminal, la señal llega
también al proceso de workers, que termina sin esperar; con `singleProcess: true` no pasa.

**1.6.0 cerrada en la rama `v1.6.0`:** además, los eventos de Sockets ya no se pierden y el 404 responde en JSON.
Falta subirla, ver el CI y publicar.

## F4.3 — Lo que necesita el monitoreo

**1.7.0 (rama `v1.7.0`):** cierre de recursos en el servidor, la CLI y los workers; `example-mysql` con sesiones,
migraciones y purga, probado con MySQL 8.4 y MariaDB 11. Falta comprobar el cron en el hosting.

1. **Cierre de recursos** documentado y probado (pool de MySQL en `onShutdown`).
2. **Purga diaria:** con el módulo CLI (`node cli.js grupo comando`) y el cron del hosting. Falta comprobarlo allá; un
   programador dentro del framework no hace falta mientras esto funcione.
3. **Sesiones para el panel:** `express-session` como middleware ya sirve; falta un ejemplo con almacén en MySQL.
4. **Migraciones de base:** un comando de ejemplo, no parte del núcleo.

## F4.4 — Escalar

1. Guía «sin estado»: nada de cuotas, sesiones ni límites en memoria si hay más de una instancia.
2. Sockets con varias instancias: documentar el adaptador (la configuración ya pasa a Socket.IO) y probarlo.
3. Workers: hoy es **un** proceso hijo sin reinicio ni concurrencia limitada. Decidir si serán un grupo con cola y
   reinicio, o documentar que no sirven para escalar. Ninguno de los dos servicios los necesita: usar
   `singleProcess: true`.

## Orden propuesto

| Versión | Contenido |
|---|---|
| 1.5.0 | F4.0 y las pruebas y CI de F4.1; publicar |
| 1.6.0 | Resto de F4.1 y F4.2; con esto se escribe el proxy |
| 1.7.0 | F4.3, guiado por lo que enseñe el proxy en el hosting |
| 2.0.0 | F4.4, solo si la carga lo pide |
