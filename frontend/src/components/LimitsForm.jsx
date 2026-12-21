import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { apiPost } from "../api.js";
import { toApiLimits, validateLimits } from "../utils.js";

const FIELDS = [
  { key: "lowV", label: "Low voltage (V)", step: 1 },
  { key: "highV", label: "High voltage (V)", step: 1 },
  { key: "maxA", label: "Max current (A)", step: 0.1 },
];

// S46: edit the fault limits. Backend validates again, then sends them to the ESP32 over MQTT (S27).
export default function LimitsForm({ limits, onSaved }) {
  const [form, setForm] = useState(limits);
  const [message, setMessage] = useState(null);   // { ok, text }
  const [busy, setBusy] = useState(false);

  useEffect(() => setForm(limits), [limits]);     // server value changed: refresh the inputs

  const parsed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? NaN : Number(v)]));
  const problem = validateLimits(parsed);

  async function submit(e) {
    e.preventDefault();
    if (problem) return;
    setBusy(true);
    try {
      const res = await apiPost("/api/limits", toApiLimits(parsed));
      onSaved(parsed);
      setMessage({ ok: true, text: res.sent_to_device ? "Saved and sent to the device." : "Saved. Device not reachable, it will not update." });
    } catch (err) {
      setMessage({ ok: false, text: `Not saved: ${err.message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="tool-card reveal" style={{ "--i": 10 }} aria-labelledby="limits-title">
      <div className="metric-heading"><h2 id="limits-title">Fault limits</h2><SlidersHorizontal size={18} /></div>
      <form onSubmit={submit} noValidate>
        {FIELDS.map((f) => (
          <label key={f.key} className="field">
            <span>{f.label}</span>
            <input type="number" inputMode="decimal" step={f.step} value={form[f.key]}
                   onChange={(e) => { setForm({ ...form, [f.key]: e.target.value }); setMessage(null); }} />
          </label>
        ))}
        <button className="btn" type="submit" disabled={busy || !!problem}>{busy ? "Sending…" : "Apply limits"}</button>
        <p className={problem || (message && !message.ok) ? "form-msg bad" : "form-msg"} role="status">
          {problem ?? message?.text ?? "Changes are sent to the ESP32."}
        </p>
      </form>
    </article>
  );
}
