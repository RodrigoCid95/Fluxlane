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
