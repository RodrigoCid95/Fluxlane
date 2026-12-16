# Fluxlane con MySQL

Sesiones de `express-session` en MySQL o MariaDB, migraciones y purga por cron.

1. Copia `.env.example` a `.env` y completa la conexión.
2. `npm run build`
3. `npm run migrate`
4. `node dist/main.js`

Los comandos se ejecutan desde la carpeta de la app, donde está `.env`.

## Cierre de recursos

El pool se crea en `config/index.ts` y se cierra con `onShutdown`. Ese hook corre al apagar el servidor, después de
las peticiones en curso, y al terminar un comando de la CLI. Con workers, cada proceso cierra el suyo.

## Purga diaria

En el cron del hosting, una vez al día:

```
0 4 * * * cd /ruta/a/la/app && node dist/cli.js db purge
```
