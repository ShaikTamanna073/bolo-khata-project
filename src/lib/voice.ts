// Browser speech in/out (Web Speech API). No keys, no server.
const w = window as any;
const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
export const hasSR = !!SR;
export type Heard = { text: string; conf: number } | { error: string; retryable?: boolean } | null;

export const ui = { say: (_t: string) => {}, live: (_t: string) => {}, mic: (_b: boolean) => {} };
let pend: ((v: Heard) => void) | null = null;
let rec: any = null;

export function isTranscript(result: Heard): result is { text: string; conf: number } {
  return result !== null && 'text' in result;
}

function recognitionError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'माइक्रोफोन की अनुमति नहीं मिली। ब्राउज़र की साइट सेटिंग में माइक्रोफोन चालू करें।';
    case 'audio-capture':
      return 'माइक्रोफोन उपलब्ध नहीं है। Windows में सही इनपुट डिवाइस चुनें।';
    case 'network':
      return 'स्पीच पहचान सेवा से कनेक्ट नहीं हुआ। इंटरनेट कनेक्शन जांचें और फिर कोशिश करें।';
    case 'no-speech':
      return 'आवाज़ नहीं मिली। सही माइक्रोफोन चुनकर थोड़ा पास से बोलें।';
    case 'language-not-supported':
      return 'इस ब्राउज़र में हिंदी स्पीच पहचान उपलब्ध नहीं है। Chrome या Edge में कोशिश करें।';
    default:
      return `आवाज़ पहचानने में दिक्कत हुई (${code || 'अज्ञात कारण'})। माइक्रोफोन सेटिंग जांचें।`;
  }
}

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

export function hear(ms = 12000): Promise<Heard> {
  return new Promise(res => {
    let done = false;
    const fin = (v: Heard) => {
      if (done) return; done = true; clearTimeout(tm); pend = null;
      try { rec?.stop(); } catch { /* ignore */ }
      if (!v) ui.live('…');
      else if (!isTranscript(v)) ui.live(v.error);
      res(v);
    };
    const tm = setTimeout(() => fin({ error: 'सुनने का समय पूरा हुआ। माइक दबाकर फिर कोशिश करें।', retryable: true }), ms);
    pend = fin; ui.mic(true);
    if (!SR) {
      fin({ error: 'इस ब्राउज़र में बोलना उपलब्ध नहीं है। Chrome या Edge में कोशिश करें।' });
      return;
    }
    try {
      rec = new SR(); rec.lang = 'hi-IN'; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onstart = () => ui.live('सुन रहा हूँ…');
      rec.onresult = (e: any) => {
        const r = e.results[e.results.length - 1];
        ui.live(r[0].transcript);
        if (r.isFinal) fin({ text: r[0].transcript, conf: r[0].confidence });
      };
      rec.onerror = (e: { error?: string }) => {
        if (e.error !== 'aborted') fin({ error: recognitionError(e.error ?? ''), retryable: e.error === 'no-speech' });
      };
      rec.onend = () => {
        if (!done) fin({ error: 'आवाज़ नहीं मिली। सही माइक्रोफोन चुनकर थोड़ा पास से बोलें।', retryable: true });
      };
      rec.start();
    } catch (error) {
      fin({ error: `माइक शुरू नहीं हो सका: ${error instanceof Error ? error.message : String(error)}` });
    }
  });
}

/** Typed/tapped text stands in for speech. Returns true if a listener was waiting. */
export function feedPending(text: string): boolean {
  ui.live(text);
  if (pend) { pend({ text, conf: 1 }); return true; }
  return false;
}
