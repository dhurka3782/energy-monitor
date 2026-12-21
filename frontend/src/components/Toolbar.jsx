import { Bell, BellOff, ClipboardCopy, Download, Moon, Pause, Play, Sun, Volume2, VolumeX } from "lucide-react";

// Small icon buttons. Every one has an aria-label + title (S48).
function Btn({ label, onClick, on, children }) {
  return (
    <button type="button" className={on ? "icon-btn on" : "icon-btn"} onClick={onClick} aria-label={label} title={label}
            aria-pressed={on === undefined ? undefined : on}>
      {children}
    </button>
  );
}

export default function Toolbar({ theme, onTheme, paused, onPause, sound, onSound, notify, onNotify, onCsv, onCopy, copied }) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Dashboard tools">
      <Btn label={paused ? "Resume live updates" : "Pause live updates"} onClick={onPause} on={paused}>
        {paused ? <Play size={17} /> : <Pause size={17} />}
      </Btn>
      <Btn label={sound ? "Turn fault sound off" : "Turn fault sound on"} onClick={onSound} on={sound}>
        {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
      </Btn>
      <Btn label={notify ? "Turn browser notifications off" : "Turn browser notifications on"} onClick={onNotify} on={notify}>
        {notify ? <Bell size={17} /> : <BellOff size={17} />}
      </Btn>
      <Btn label="Download readings as CSV" onClick={onCsv}><Download size={17} /></Btn>
      <Btn label={copied ? "Copied!" : "Copy latest reading as JSON"} onClick={onCopy}><ClipboardCopy size={17} /></Btn>
      <Btn label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={onTheme}>
        {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
      </Btn>
    </div>
  );
}
