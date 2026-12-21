// Fault alerts that need no files: a WebAudio beep and the browser Notification API.
export function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = 880;
    gain.gain.value = 0.05;                 // quiet
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    setTimeout(() => ctx.close(), 500);
  } catch { /* audio not available: ignore */ }
}

export async function enableNotifications() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  return Notification.requestPermission();   // must be called from a click
}

export function showNotification(title, body) {
  if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body, tag: "fault" });
}
