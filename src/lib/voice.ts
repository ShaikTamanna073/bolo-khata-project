// Browser speech in/out (Web Speech API). No keys, no server.
const w = window as any;
const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
export const hasSR = !!SR;
export type Heard = { text: string; conf: number } | null;

export const ui = { say: (_t: string) => {}, live: (_t: string) => {}, mic: (_b: boolean) => {} };
let pend: ((v: Heard) => void) | null = null;
let rec: any = null;

export function say(t: string): Promise<void> {
  ui.say(t);
  return new Promise(r => {
    if (!window.speechSynthesis) return r();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'hi-IN'; u.rate = 0.95; u.onend = () => r(); u.onerror = () => r();
    window.speechSynthesis.speak(u);
    setTimeout(r, 9000);
  });
}

export function hear(ms = 7000): Promise<Heard> {
  return new Promise(res => {
    let done = false;
    const fin = (v: Heard) => {
      if (done) return; done = true; clearTimeout(tm); pend = null;
      try { rec?.stop(); } catch { /* ignore */ }
      if (!v) ui.live('…');
      res(v);
    };
    const tm = setTimeout(() => fin(null), ms);
    pend = fin; ui.mic(true);
    if (SR) {
      rec = new SR(); rec.lang = 'hi-IN'; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onresult = (e: any) => {
        const r = e.results[e.results.length - 1];
        ui.live(r[0].transcript);
        if (r.isFinal) fin({ text: r[0].transcript, conf: r[0].confidence });
      };
      rec.onerror = () => {}; rec.onend = () => setTimeout(() => fin(null), 300);
      try { rec.start(); } catch { /* ignore */ }
    }
  });
}

/** Typed/tapped text stands in for speech. Returns true if a listener was waiting. */
export function feedPending(text: string): boolean {
  ui.live(text);
  if (pend) { pend({ text, conf: 1 }); return true; }
  return false;
}
