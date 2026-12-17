// Módulos de Node que en el navegador no hacen nada (child_process, os, util, url, http, web-push…).
const nada = () => { throw new Error("No disponible en Aurelia de bolsillo"); };
export const spawn = nada, spawnSync = () => ({ error: new Error("no"), status: 1 }), execFile = nada;
export const promisify = (f) => f;
export const tmpdir = () => "/tmp";
export const fileURLToPath = (u) => String(u);
export const generateVAPIDKeys = () => ({ publicKey: "", privateKey: "" });
export const setVapidDetails = () => {};
export const sendNotification = async () => { throw new Error("Sin push en Aurelia de bolsillo"); };
export default { spawn, spawnSync, execFile, promisify, tmpdir, fileURLToPath, generateVAPIDKeys, setVapidDetails, sendNotification };
