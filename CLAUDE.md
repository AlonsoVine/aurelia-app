# Aurelia (código público) — guía para la IA que mantenga este repo

App de bienestar (PWA) con temática estoica y romana. Web de presentación en el repo `aurelia` (https://aurelia.alonsovine.com).

## Qué es de este repo y qué no
- `servidor/`, `web/`, `test/`, `datos-base/`, `package.json` y `package-lock.json` **se exportan desde el repo de origen del autor**
  con una exportación que quita datos y referencias personales y pasa una guardia de secretos. No los edites aquí:
  la siguiente exportación los sobrescribe. Los cambios de la app se hacen en origen.
- Propio de este repo: `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `bolsillo/`, `.github/`, `README.md`, `LICENSE`, `CLAUDE.md`.

## Reglas
- Nunca datos reales, claves, tokens, nombres de máquinas ni URLs privadas. Los ejemplos usan «tu-…».
- La versión de bolsillo (`bolsillo/`) no habla con ningún servidor salvo la API de Claude (con la clave del propio usuario),
  Open Food Facts y las imágenes públicas de free-exercise-db. Nada debe apuntar a equipos del autor.
- `bolsillo/construir.mjs` adapta `web/src` al vuelo (rutas bajo `/app/`, arranque con el service worker). Si cambia
  `web/src/main.jsx`, la construcción se para a propósito: ajusta los textos que busca.
- Todo lo visible, en español.

## Publicar
- Imagen Docker: crear una etiqueta `vX.Y.Z` (el flujo «Imagen Docker» publica `ghcr.io/alonsovine/aurelia` y `:claude`).
- Aurelia de bolsillo: la construye el flujo de Pages del repo `aurelia` (`gh workflow run pages.yml -R AlonsoVine/aurelia`).
