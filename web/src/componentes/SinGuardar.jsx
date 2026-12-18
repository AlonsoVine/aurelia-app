// Diálogo «¿Guardar los cambios?»: un <dialog> modal propio, para quedar encima de cualquier hoja abierta.
import { useEffect, useRef, useState } from "react";

export default function SinGuardar() {
  const [p, setP] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    const f = (e) => setP(e.detail);
    window.addEventListener("sin-guardar", f);
    return () => window.removeEventListener("sin-guardar", f);
  }, []);
  useEffect(() => { if (p) ref.current?.showModal(); }, [p]);
  if (!p) return null;
  const responder = (r) => { ref.current?.close(); setP(null); p.resolver(r); };
  return (
    <dialog ref={ref} className="sin-guardar" aria-labelledby="t-sin-guardar"
      onCancel={(e) => { e.preventDefault(); responder("seguir"); }}
      onClick={(e) => e.target === ref.current && responder("seguir")}>
      <div className="sin-guardar__caja">
        <h2 id="t-sin-guardar">¿Guardar los cambios?</h2>
        <p>Has cambiado cosas que aún no están guardadas.</p>
        <div className="sin-guardar__botones">
          <button type="button" className="boton boton--primario" onClick={() => responder("guardar")}>{p.guardar}</button>
          <button type="button" className="boton" onClick={() => responder("descartar")}>Descartar</button>
          <button type="button" className="sin-guardar__seguir" onClick={() => responder("seguir")}>Seguir editando</button>
        </div>
      </div>
    </dialog>
  );
}
