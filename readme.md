# Fluxlane

Este repositorio es un monorepo administrado con npm workspaces. Contiene el
paquete `fluxlane` y una aplicación de ejemplo que consume el paquete local del
workspace.

## Estructura

- `package`: paquete publicable `fluxlane`.
- `example`: aplicación de ejemplo.

## Uso

Instala todas las dependencias desde la raíz:

```bash
npm install
```

Los comandos principales también se ejecutan desde la raíz:

```bash
npm run build
npm start
```

Para ejecutar un script en un workspace concreto:

```bash
npm run <script> --workspace=fluxlane
npm run <script> --workspace=example
```
