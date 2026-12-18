// Iconos de trazo fino, dibujados para Aurelia.
const T = ({ children, size = 22, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{children}</svg>
);

export const IconoHoy = (p) => <T {...p}><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></T>;
export const IconoEntreno = (p) => <T {...p}><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" /></T>;
export const IconoComida = (p) => <T {...p}><path d="M3.5 11h17a8.5 8.5 0 0 1-17 0Z" /><path d="M9 7.5c0-1.5 1.5-1.5 1.5-3M13.5 7.5c0-1.5 1.5-1.5 1.5-3" /></T>;
export const IconoProgreso = (p) => <T {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></T>;
export const IconoAjustes = (p) => <T {...p}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></T>;
export const IconoMas = (p) => <T {...p}><path d="M12 5v14M5 12h14" /></T>;
export const IconoMenos = (p) => <T {...p}><path d="M5 12h14" /></T>;
export const IconoCheck = (p) => <T {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></T>;
export const IconoIzq = (p) => <T {...p}><path d="m15 5-7 7 7 7" /></T>;
export const IconoDer = (p) => <T {...p}><path d="m9 5 7 7-7 7" /></T>;
export const IconoArriba = (p) => <T {...p}><path d="m6 15 6-6 6 6" /></T>;
export const IconoAbajo = (p) => <T {...p}><path d="m6 9 6 6 6-6" /></T>;
export const IconoCampana = (p) => <T {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></T>;
export const IconoLapiz = (p) => <T {...p}><path d="M4 20h4L19 9l-4-4L4 16Z" /><path d="m13.5 6.5 4 4" /></T>;
export const IconoCerrar = (p) => <T {...p}><path d="M6 6l12 12M18 6 6 18" /></T>;
export const IconoCapsula = (p) => <T {...p}><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)" /><path d="m9.7 8.7 4.6 6.6" /></T>;
export const IconoPapelera = (p) => <T {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></T>;
export const IconoCamara = (p) => <T {...p}><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4Z" /><circle cx="12" cy="13" r="3.5" /></T>;
export const IconoBuscar = (p) => <T {...p}><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></T>;
export const IconoCodigo = (p) => <T {...p}><path d="M4 6v12M7 6v12M10.5 6v12M13 6v12M16.5 6v12M20 6v12" /></T>;
export const IconoEstrella = (p) => <T {...p}><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6Z" /></T>;
export const IconoLibro = (p) => <T {...p}><path d="M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3Z" /><path d="M5 17a3 3 0 0 1 3-3h10" /></T>;
export const IconoBalanza = (p) => <T {...p}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 9.5a5 5 0 0 1 7 0L12 12.5" /></T>;
export const IconoLaurel = (p) => <T {...p}><path d="M12 20c-4-2-6.5-6-6-12M12 20c4-2 6.5-6 6-12" /><path d="M6.6 11.5 4 10.5M7.8 14.8 5.3 14.5M6 8 4.4 6M17.4 11.5l2.6-1M16.2 14.8l2.5-.3M18 8l1.6-2" /></T>;
export const IconoBandera = (p) => <T {...p}><path d="M6 21V4M6 4h11l-2 4 2 4H6" /></T>;
export const IconoRutinas = (p) => <T {...p}><path d="M12 3.5c2.6 3.2 5 6 5 9a5 5 0 0 1-10 0c0-3 2.4-5.8 5-9Z" /><path d="m9.6 13.2 1.7 1.7 3.2-3.4" /></T>;
export const IconoReloj = (p) => <T {...p}><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></T>;
export const IconoFuego = (p) => <T {...p}><path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.2 2.4-4.8 3.4-7.9.9 1.6 1.8 2.3 2.6 2.6.2-2.6 1.4-4.9 3.2-6.1-.2 2.9 2.8 5.5 2.8 9.6 0 4.1-2.4 7.4-6 7.4Z" /></T>;
export const IconoPlay = (p) => <T {...p}><path d="M8 5.5v13l10.5-6.5Z" /></T>;
export const IconoLuna = (p) => <T {...p}><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" /><path d="M16 4.5v3M14.5 6h3" /></T>;
