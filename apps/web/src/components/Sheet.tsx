"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useHindi } from "./lang";

/** Bottom sheet on phones, centred dialog on wider screens. Escape, backdrop and Done all close it. */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const hindi = useHindi();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open === open) return;
    // Older engines without modal dialogs fall back to the plain open attribute.
    if (open) dialog.showModal ? dialog.showModal() : dialog.setAttribute("open", "");
    else dialog.close ? dialog.close() : dialog.removeAttribute("open");
  }, [open]);

  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheetBody">
        <h3>{title}</h3>
        {children}
        <button type="button" className="btn" onClick={onClose}>{hindi ? "Done / हो गया" : "Done"}</button>
      </div>
    </dialog>
  );
}
