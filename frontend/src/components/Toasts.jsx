import { AlertTriangle, X } from "lucide-react";

// S41: pop-up messages. role="status" + aria-live: screen readers announce a new toast.
export default function Toasts({ items, onClose }) {
  return (
    <div className="toasts" role="status" aria-live="assertive">
      {items.map((t) => (
        <div key={t.id} className="toast">
          <AlertTriangle size={20} />
          <div>
            <strong>{t.title}</strong>
            <span>{t.text}</span>
          </div>
          <button className="icon-btn" onClick={() => onClose(t.id)} aria-label="Dismiss notification"><X size={16} /></button>
        </div>
      ))}
    </div>
  );
}
