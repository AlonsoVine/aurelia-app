// «Quitado · Deshacer»: cualquier pantalla puede ofrecerlo con ofrecerDeshacer(texto, fn).
import { useEffect, useState } from "react";

export const ofrecerDeshacer = (texto, deshacer) => window.dispatchEvent(new CustomEvent("deshacer", { detail: { texto, deshacer } }));

export default function Deshacer() {
  const [d, setD] = useState(null);
  useEffect(() => {
    const f = (e) => setD({ ...e.detail, id: Date.now() });
    window.addEventListener("deshacer", f);
    return () => window.removeEventListener("deshacer", f);
  }, []);
  useEffect(() => { if (!d) return; const t = setTimeout(() => setD(null), 6000); return () => clearTimeout(t); }, [d]);
  if (!d) return null;
  return (
    <div className="deshacer" role="status">
      <span>{d.texto}</span>
      <button type="button" onClick={async () => { setD(null); try { await d.deshacer(); } catch (e) { window.alert(e.message); } }}>Deshacer</button>
    </div>
  );
}
