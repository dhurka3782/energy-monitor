import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, WS_URL } from "./api.js";
import { toPoint, trimToWindow } from "./utils.js";

// Everything "live": history for the chosen range (S40), WebSocket with reconnect (S11),
// pause (S47) and a callback when a NEW fault starts (S41).
export function useLiveData({ rangeMs, paused, onNewFault }) {
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [connected, setConnected] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // The WebSocket effect runs once, so it reads the latest values through refs
  const rangeRef = useRef(rangeMs);
  const pausedRef = useRef(paused);
  const faultRef = useRef(onNewFault);
  const lastStatus = useRef(null);
  rangeRef.current = rangeMs;
  pausedRef.current = paused;
  faultRef.current = onNewFault;

  const loadHistory = useCallback(() => {
    const from = new Date(Date.now() - rangeRef.current).toISOString();
    apiGet(`/api/history?from=${encodeURIComponent(from)}&limit=5000`)
      .then((items) => setHistory(items.map(toPoint)))
      .catch(console.error)
      .finally(() => setLoaded(true));
  }, []);

  // New range, or resume after a pause: reload (we missed readings while paused)
  useEffect(() => { if (!paused) loadHistory(); }, [rangeMs, paused, loadHistory]);

  useEffect(() => {
    let socket;
    let retryTimer;
    let stopped = false;

    function connect() {
      socket = new WebSocket(WS_URL);
      socket.onopen = () => setConnected(true);

      socket.onmessage = (event) => {
        const incoming = JSON.parse(event.data);
        if (incoming.status === "WAITING") return;

        // Alerts must fire even while the display is paused
        if (lastStatus.current === "NORMAL" && incoming.status === "FAULT") faultRef.current?.(incoming);
        lastStatus.current = incoming.status;

        if (pausedRef.current) return;
        setData(incoming);
        setHistory((previous) => {
          if (previous.at(-1)?.uptime_ms === incoming.uptime_ms) return previous;   // same reading resent
          return trimToWindow([...previous, toPoint(incoming)], rangeRef.current);
        });
      };

      socket.onclose = () => {
        setConnected(false);
        if (!stopped) retryTimer = setTimeout(connect, 3000);
      };
      socket.onerror = () => socket.close();
    }

    connect();
    return () => { stopped = true; clearTimeout(retryTimer); socket?.close(); };
  }, []);

  return { data, history, connected, loaded };
}
