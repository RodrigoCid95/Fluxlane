## 2.0.0

### Añadido

- Módulo `helpers/` con el decorador `@Helper` y el tipo `Helpers<'nombre'>`. Las funciones y los valores se comparten
  tal cual y las clases se instancian una vez. Un helper no puede usar `@Adapter`, `@Service`, `@Helper` ni
  `@Config`: falla al arrancar con un mensaje claro.
- `getHelper('nombre')` para los adaptadores, que no tienen decoradores.
- `fxl install` crea `helpers/` y su ruta en `tsconfig.json`; el build la crea vacía si falta.

### Cambiado (rompe la compatibilidad)

- `Library` pasa a `Adapter`: `@Library` → `@Adapter`, `Libraries<>` → `Adapters<>` y la carpeta `libraries/` →
  `adapters/`.
- Se eliminan `@Model` y `Models<>`: usa `@Service` y `Services<>`.

### Cómo migrar desde la 1.x

1. Renombra `libraries/` a `adapters/`, `@Library` a `@Adapter` y `Libraries<` a `Adapters<`.
2. Cambia `@Model`/`Models<` por `@Service`/`Services<`.
3. En `tsconfig.json`, en `paths`, cambia `libraries` por `adapters` y añade `"helpers": ["./helpers"]`.

## 1.9.0

### Añadido

- Clases middleware: en `before` y `after` se puede pasar una clase con un método `use`, que admite `@Config`,
  `@Library` y `@Service`.
- Tipo `Libraries<'nombre'>` para las propiedades con `@Library`, como `Services<'nombre'>`.

### Corregido

- Un controlador ya no pierde lo inyectado desde una clase base que comparte con otro controlador.

## 1.8.2

### Corregido

- `fxl` ya instala las dependencias en Windows. Antes fallaba con `Error: spawnSync npm ENOENT`, porque ahí `npm` es un
  `.cmd`.

## 1.8.1

### Corregido

- El proceso de workers ya no lee la entrada estándar. En hostings que entregan ahí el socket del servidor web (LiteSpeed,
  FastCGI) caía con `Error: read EINVAL` una y otra vez.

## 1.8.0

### Añadido

- `fxl package` compila en una carpeta limpia y deja la distribución en `<nombre>-<versión>.zip`, sin tocar `dist/`.
  Si tu app tenía un grupo de comandos de CLI llamado `package`, ahora tiene que ejecutarse con
  `node dist/cli.js package`.

## 1.7.1

### Cambiado

- El decorador `@Event` de Sockets y Workers se llama `@Listener`. Su nombre chocaba con el `Event` de JavaScript: no
  pasaba la revisión de tipos y, dentro de esos controladores, `new Event()` llamaba al decorador. Cambia `@Event` por
  `@Listener`; las opciones son las mismas.

### Corregido

- **Seguridad:** los errores de Sockets ya no envían la traza al cliente en una compilación. Como en HTTP, un error
  interno responde `{ "code": "FXL_INTERNAL", "message": "Error interno" }`, y un `FluxError` con estado 4xx llega con
  `code`, `message` y `details`. Los mensajes que el cliente deba ver tienen que lanzarse con `FluxError`.

## 1.7.0

### Cambiado

- La CLI ejecuta los hooks `onShutdown` al terminar un comando, para cerrar lo que abrieron las bibliotecas.
- Al apagar, el proceso principal pide a los workers que cierren y espera hasta 5 s: corren sus `onShutdown` también en
  Windows. Con Ctrl+C ya no terminan mientras la app atiende peticiones.

### Corregido

- Si el proceso principal muere, el de workers ya no queda huérfano.
- `env()` funciona en bibliotecas, servicios, controladores y `main.ts`, no solo en la configuración.
- `fxl` y `.env` usan la carpeta actual y no la variable `PWD`, que podía apuntar a otra (por ejemplo con
  `npm run --workspace` en Linux).

## 1.6.0

### Añadido

- `dist/app.js` exporta `createApp()`: arma la app HTTP sin escuchar, para probar rutas. Espera las bibliotecas, corre
  los hooks de arranque y devuelve `{ app, close }`. No usa `main.ts` ni los Sockets.
  ```js
  const { createApp } = require('./dist/app.js')
  const { app, close } = await createApp()
  const server = app.listen(0)
  // ...peticiones...
  server.close()
  await close()
  ```
- Revisión de tipos en la compilación: `fxl build --typecheck` o `"typecheck": true` en `fxl`. Necesita `typescript`
  en el proyecto.
- Apagado con plazo: se dejan de aceptar conexiones y se esperan las peticiones en curso hasta `shutdownTimeout`
  (10 s por defecto, en la configuración `HTTP`); después se cortan. Si un hook no termina, el proceso sale a los 5 s
  más.
- `timeouts: { request, headers, keepAlive }` en la configuración `HTTP`. `request` es el plazo para recibir la
  petición, no para responderla.
- `req.signal`: se activa si la conexión se cierra antes de responder.
  `await fetch(url, { signal: AbortSignal.any([req.signal, AbortSignal.timeout(45000)]) })`
- Id de petición: `req.id` y cabecera `X-Request-Id` (se respeta el que llega si es corto y sin espacios).
- `accessLog: true` en la configuración `HTTP`: una línea JSON por petición (id, método, ruta sin consulta, código y
  duración).
- `health: true` (o `{ path, timeout }`) en la configuración `HTTP`: `GET /health` responde 200, o 503 si falla una
  comprobación. Se añaden desde las bibliotecas con `healthCheck('db', () => pool.query('SELECT 1'))`.
- `export const REQUIRED_ENV = ['SESSION_SECRET']` en la configuración: si falta alguna, la app no arranca.

### Cambiado

- Los errores 5xx se registran con el id de la petición.
- Una ruta que no existe responde 404 en JSON (`FXL_NOT_FOUND`), no en HTML.
- Al apagar, los Sockets se desconectan y los hooks `onShutdown` de la app corren después de las peticiones en curso.

- Sin terminal (CI, hosting), `fxl` ya no pregunta: si falta `fxl.mods` o `fxl.boot` termina con error, y `omitAuto`
  vale `false`.

### Corregido

- En Sockets, los eventos enviados mientras `connect` sigue en curso ya no se pierden: se atienden al aceptar la
  conexión, y `disconnect` se ejecuta aunque el cliente se vaya durante `connect`.

## 1.5.0

### Cambios que pueden romper

- Requiere Node 22.
- El arranque falla si un método tiene `@Before`, `@After` o `@Validate` sin ruta ni evento, si un middleware nombrado
  no existe, o si `@Endpoint` o `@Event` están mal declarados.
- Varios `@Before` o `@After` en un método corren de arriba hacia abajo (antes, al revés). La validación corre después
  de los `@Before`.
- Los errores HTTP responden `{ "error": { "code", "message", "details"? } }`. En una compilación, un 5xx no muestra
  mensaje ni traza.
- La app no escucha hasta que las bibliotecas asíncronas estén listas, y termina si una falla.
- En Sockets, `connect` que devuelve `false` o lanza un error desconecta al cliente.

### Corregido

- `fxl` sin argumentos ya no vacía los controladores existentes.
- Los decoradores de middlewares y validación funcionan en cualquier orden.
- `@Validate` entrega al handler el dato validado.
- El proceso de workers se relanza si muere; mientras tanto las llamadas fallan con `FXL_WORKER_UNAVAILABLE`.
- Falta de `experimentalDecorators`: la compilación falla diciendo qué agregar.
- Mensaje de comando CLI inexistente.
