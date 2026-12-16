# Fluxlane

Este es un Framework basado en [esbuild](https://esbuild.github.io/) para servidores HTTP, WebSockets y con soporte para workers en el mismo proyecto. Con el Patrón MVC puedes crear servidores Web o bien, software de proposito general creando un servidor de Workers haciendo un Fork del proceso principal.

Para conocer más da clic [aquí](https://github.com/RodrigoCid95/Fluxlane/wiki)

## Requisitos

Node 22, TypeScript con `"experimentalDecorators": true` y `express` 5. La app se configura en `package.json`:

```json
{ "fxl": { "mods": ["http"], "boot": "auto" } }
```

`mods`: `http`, `sockets`, `workers` y `cli`. `fxl build` compila en `dist/` y `fxl start` recompila al guardar.
`fxl package` compila en limpio y deja la distribución en `<nombre>-<versión>.zip`: se descomprime en el servidor, se
ejecuta `npm install --omit=dev` y `npm start`.

## Configuración HTTP

En `config/index.ts`:

```ts
export const HTTP: FXLHTTP.Config = {
  accessLog: true,          // una línea JSON por petición, sin la consulta de la URL
  health: true,             // GET /health (o { path, timeout })
  shutdownTimeout: 10000,   // espera de las peticiones en curso al apagar
  timeouts: { request: 60000, headers: 20000, keepAlive: 5000 }
}

// Sin estas variables (del entorno o de `.env`) la app no arranca.
export const REQUIRED_ENV = ['SESSION_SECRET']
```

Las comprobaciones de salud se registran desde las bibliotecas: `healthCheck('db', () => pool.query('SELECT 1'))`.
La ruta de salud es pública: responde antes que los middlewares de la app.

## En cada petición

- `req.id`: el de la cabecera `X-Request-Id` o uno nuevo; la respuesta lo devuelve.
- `req.signal`: se activa si el cliente se va.
  `fetch(url, { signal: AbortSignal.any([req.signal, AbortSignal.timeout(45000)]) })`
- Errores y rutas que no existen responden `{ "error": { "code", "message", "details"? } }`.

## Cierre de recursos

Lo que abra la app se cierra con `onShutdown`, que corre al apagar (después de las peticiones en curso), al terminar un
comando de la CLI y en cada proceso de workers:

```ts
const pool = mysql.createPool({ uri: env('DATABASE_URL') })
onShutdown(() => pool.end())
```

El ejemplo [example-mysql](https://github.com/RodrigoCid95/Fluxlane/tree/main/example-mysql) muestra sesiones en
MySQL o MariaDB, migraciones y purga por cron.

## Pruebas y tipos

`fxl build` genera `dist/app.js`, que arma la app sin abrir el puerto:

```js
const { createApp } = require('./dist/app.js')
const { app, close } = await createApp()
const server = app.listen(0)
// ...peticiones...
server.close()
await close()
```

`fxl build --typecheck` (o `"typecheck": true` en `fxl`) revisa los tipos con el `typescript` del proyecto.

Los cambios de cada versión están en `CHANGELOG.md`.
