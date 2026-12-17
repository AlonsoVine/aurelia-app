<p align="center"><img src="web/public/icono-192.png" width="96" alt=""></p>

# Aurelia

**Tus hábitos, tu entreno y tu comida, con disciplina estoica.** Una app de bienestar inspirada en Marco Aurelio y la Roma imperial: la corona de laurel del día, rangos de Tirón a Emperador, cuatro virtudes, coronas por tus logros, planes de entreno con sesión en vivo, comida con foto analizada por Claude, peso con previsión, dominadas diarias e informe semanal.

**→ [aurelia.alonsovine.com](https://aurelia.alonsovine.com)**

Sin cuentas, sin anuncios y sin telemetría. Tus datos se quedan en tu móvil o en tu servidor.

## Dos formas de usarla

| | **En el móvil** (Aurelia de bolsillo) | **Servidor en casa** (Docker) |
|---|---|---|
| Para quién | Casi todo el mundo | Quien tiene un equipo siempre encendido |
| Instalar | Abre [aurelia.alonsovine.com/app](https://aurelia.alonsovine.com/app/) y añádela a la pantalla de inicio | `docker compose up -d` |
| Dónde están tus datos | Solo en ese móvil (copia descargable) | En la carpeta `datos/` de tu servidor |
| Varios dispositivos | No (cada móvil, sus datos) | Sí, por tu red privada o VPN |
| Avisos | Con la app abierta | Push con la app cerrada, resumen de la noche e informe semanal |
| Foto analizada por Claude | Con tu clave de la API, guardada en el móvil | Sin IA, con tu clave de la API o con tu plan de Claude |

### En el móvil

1. Abre **https://aurelia.alonsovine.com/app/** en Safari (iPhone) o Chrome (Android).
2. iPhone: Compartir → **Añadir a pantalla de inicio**. Android: menú → **Instalar app**.
3. Listo. Funciona sin conexión. Haz de vez en cuando **Ajustes › Tus datos › Descargar copia**: si borras los datos del navegador, se borra Aurelia.

### Servidor en casa (Docker)

```bash
mkdir aurelia && cd aurelia
curl -O https://raw.githubusercontent.com/AlonsoVine/aurelia-app/main/docker-compose.yml
mkdir datos && sudo chown 1000:1000 datos
docker compose up -d
```

Abre `http://localhost:4340`. Para usarla en el móvil, publícala solo en tu red privada (por ejemplo `tailscale serve --bg 4340`) y añádela a la pantalla de inicio. **No abras el puerto a internet.**

Imágenes (amd64 y arm64, valen para una Raspberry Pi):

- `ghcr.io/alonsovine/aurelia:latest` — normal.
- `ghcr.io/alonsovine/aurelia:claude` — con Claude Code dentro, para usar tu plan de Claude.

#### La foto analizada por Claude: tres modos

La variable `AURELIA_IA` elige el modo (por defecto `auto`: usa lo que encuentre).

| Modo | Qué necesitas | Coste |
|---|---|---|
| `no` | Nada. La comida se apunta con el buscador, el código de barras (Open Food Facts) y tu recetario | Gratis |
| `api` | `ANTHROPIC_API_KEY` con tu clave de [console.anthropic.com](https://console.anthropic.com) | Unos céntimos por foto |
| `claude` | Imagen `:claude` y `CLAUDE_CODE_OAUTH_TOKEN` (lo da `claude setup-token` en tu ordenador) | Dentro de tu plan de Claude |

## Desarrollo

Node 22 (usa `node:sqlite`), sin framework en el servidor; Vite + React en la web.

```bash
npm ci
npm test
npm run build && npm start          # http://127.0.0.1:4340
AURELIA_DATOS=/tmp/aurelia-prueba npm start   # con una base de prueba
```

Aurelia de bolsillo reutiliza el mismo servidor dentro de un service worker (SQLite en WebAssembly con [sql.js](https://github.com/sql-js/sql.js) y los datos en IndexedDB):

```bash
cd bolsillo && npm ci && npm run build   # → dist-bolsillo/, se sirve en /app/
```

Variables: `PORT` (4340), `AURELIA_DATOS` (carpeta de datos), `AURELIA_ESCUCHA` (127.0.0.1; en Docker 0.0.0.0), `AURELIA_HOSTS` (nombres extra permitidos), `AURELIA_IA`, `ANTHROPIC_API_KEY`, `AURELIA_MODELO_API`, `CLAUDE_CODE_OAUTH_TOKEN`, `TZ`.

## Créditos

- Ejercicios: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (dominio público), traducidos al español.
- Alimentos: [Open Food Facts](https://world.openfoodfacts.org) (ODbL).
- Análisis de fotos: [Claude](https://www.anthropic.com/claude), de Anthropic.
- Tipografías Cinzel y Alegreya Sans (SIL Open Font License).

Hecho por [Alonso Viñé](https://alonsovine.com). Licencia MIT con atribución: si usas el código, da crédito visible con «Basado en Aurelia, de Alonso Viñé» y un enlace a [alonsovine.com](https://alonsovine.com) (detalles en [LICENSE](LICENSE)).
