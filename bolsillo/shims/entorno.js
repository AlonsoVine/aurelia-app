// Lo primero que se carga en el service worker: lo que el código del servidor espera de Node.
import { Buffer } from "buffer";
globalThis.Buffer ??= Buffer;
globalThis.process ??= { env: {}, platform: "browser", version: "", versions: {} };
