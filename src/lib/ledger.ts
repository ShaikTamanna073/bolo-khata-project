export type Type = 'credit_given' | 'payment_received' | 'sale';
export interface Cust { id: number; name: string; rom: string }
export interface Ent { id: number; cid: number; type: Type; amount: number; item: string | null; qty: string | null; ts: number }
export interface DB { C: Cust[]; E: Ent[] }
export interface Parsed { amount: number | null; type: Type; cust?: Cust; name: string | null; item: string | null; qty: string | null }

export const L: Record<Type, string> = { credit_given: 'उधार', payment_received: 'वापस मिले', sale: 'बिक्री' };
export const EXAMPLES = ['रमेश को 200 उधार दिया 2 किलो चावल', 'रमेश ने 100 दिए', 'सबसे ज़्यादा उधार किसका है', 'रमेश का कितना बाकी है', 'रमेश ने कुल कितना लिया और कितना लौटाया', 'कल क्या कम पड़ेगा', 'हफ्ते का हिसाब'];

const UN: Record<string, string> = { kilo: 'किलो', kilos: 'किलो', kg: 'किलो', kgs: 'किलो', 'किलो': 'किलो', packet: 'पैकेट', packets: 'पैकेट', 'पैकेट': 'पैकेट', litre: 'लीटर', litres: 'लीटर', liter: 'लीटर', liters: 'लीटर', 'लीटर': 'लीटर', dozen: 'दर्जन', dozens: 'दर्जन', 'दर्जन': 'दर्जन' };
const W: Record<string, number> = { ek: 1, 'एक': 1, do: 2, 'दो': 2, teen: 3, 'तीन': 3, char: 4, chaar: 4, 'चार': 4, paanch: 5, panch: 5, 'पाँच': 5, 'पांच': 5, chhe: 6, chah: 6, 'छह': 6, saat: 7, 'सात': 7, aath: 8, 'आठ': 8, nau: 9, 'नौ': 9, das: 10, 'दस': 10, bees: 20, 'बीस': 20, pachas: 50, 'पचास': 50, sau: 100, 'सौ': 100, hazaar: 1000, hazar: 1000, 'हज़ार': 1000, 'हजार': 1000, dhai: 2.5, 'ढाई': 2.5, sawa: 1.25, 'सवा': 1.25, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 };
const STOP = /^(diya|ka|ko|ke|liye|gave|give|for|on|credit|loan|of|the|दिया|का|को|के|लिए)$/;
export const YES = /haan|\bha\b|han|हाँ|हां|\bहा\b|yes|sahi|सही|theek|ठीक|\bok/i;
export const NO = /nahi|nahin|nhi|नहीं|नही|\bno\b|galat|गलत/i;

export function seed(): DB {
  const C: Cust[] = [['रमेश', 'ramesh'], ['सुनीता', 'sunita'], ['मोहन', 'mohan'], ['गीता', 'geeta'], ['इमरान', 'imran']].map((c, i) => ({ id: i + 1, name: c[0], rom: c[1] }));
  const items = ['चावल', 'चीनी', 'तेल', 'आटा', 'दाल'];
  const day = 864e5, now = Date.now();
  const rows: [number, Type, number, number][] = [[1, 'credit_given', 450, 0], [1, 'credit_given', 200, 1], [2, 'credit_given', 300, 1], [3, 'credit_given', 900, 2], [3, 'payment_received', 200, 3], [4, 'credit_given', 150, 3], [5, 'credit_given', 600, 4], [1, 'payment_received', 100, 4], [2, 'credit_given', 250, 5], [4, 'sale', 80, 5], [5, 'sale', 120, 6], [3, 'credit_given', 300, 6], [2, 'payment_received', 100, 6], [1, 'sale', 60, 2], [4, 'credit_given', 220, 1]];
  const E: Ent[] = rows.map((r, k) => ({ id: k + 1, cid: r[0], type: r[1], amount: r[2], item: items[k % 5], qty: (k % 2 ? 2 : 1) + ' किलो', ts: now - r[3] * day }));
  return { C, E };
}

export const bal = (db: DB, id: number) =>
  totals(db, id).due;
export const cname = (db: DB, id: number) => db.C.find(c => c.id === id)?.name;

export interface AccountTotals { given: number; returned: number; due: number }
export function totals(db: DB, id?: number): AccountTotals {
  const entries = id == null ? db.E : db.E.filter(e => e.cid === id);
  const given = entries.reduce((sum, e) => sum + (e.type === 'credit_given' ? e.amount : 0), 0);
  const returned = entries.reduce((sum, e) => sum + (e.type === 'payment_received' ? e.amount : 0), 0);
  return { given, returned, due: given - returned };
}
export function asksAccountTotals(text: string): boolean {
  const s = text.toLowerCase();
  const asksAmount = /how much|कितना|कितनी|kitna|kitni/.test(s);
  const asksTotal = /\btotal\b|overall|कुल|कुल मिलाकर/.test(s);
  const asksActions = /took|take|taken|borrowed|returned|return|repaid|paid back|लिया|लिए|लौटाया|लौटाए|वापस किया|वापस लौटाया/.test(s);
  return asksActions && (asksAmount || asksTotal);
}

function lev(a: string, b: string) {
  const m: number[][] = [];
  for (let i = 0; i <= a.length; i++) { m[i] = [i]; for (let j = 1; j <= b.length; j++) m[i][j] = i ? 0 : j; }
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
export function findCust(db: DB, t: string): Cust | undefined {
  const w = t.toLowerCase().split(/[\s,।.]+/);
  return db.C.find(c => w.some(x => x === c.name || x === c.rom || (x.length > 3 && (lev(x, c.rom) <= 1 || lev(x, c.name) <= 1))));
}
export function num(t: string): number | null {
  t = t.toLowerCase();
  const d = t.match(/\d[\d,]*/);
  if (d) return +d[0].replace(/,/g, '');
  let tot = 0, cur = 0, f = false;
  for (const w of t.split(/[\s,।]+/)) {
    const v = W[w]; if (v == null) continue; f = true;
    if (v >= 100) { cur = (cur || 1) * v; tot += cur; cur = 0; } else cur += v;
  }
  return f ? tot + cur : null;
}
export function parse(db: DB, text: string): Parsed {
  const t = text.toLowerCase();
  let qty: string | null = null, item: string | null = null, rest = t;
  const m = t.match(/(\d+(?:\.\d+)?|[^\s\d]+)\s*(kilos?|kgs?|kg|किलो|packets?|पैकेट|litres?|liters?|लीटर|dozens?|दर्जन)\s*([^\s\d]+)?/);
  if (m) {
    qty = (/\d/.test(m[1]) ? m[1] : (W[m[1]] || 1)) + ' ' + UN[m[2]];
    item = m[3] && !STOP.test(m[3]) ? m[3] : null;
    rest = t.replace(m[0], ' ');
  }
  const pay = (/\bne\b|ने/.test(t) && /diye|diya|दिए|दिये|जमा|jama|wapas|वापस/.test(t)) || /\b(paid|payment|received|deposited)\b/.test(t);
  const type: Type = pay ? 'payment_received' : /udhaar|udhar|उधार|baaki|बाकी|\bcredit\b|\bloan\b|on account/.test(t) ? 'credit_given' : 'sale';
  const cust = findCust(db, t);
  let name: string | null = cust ? cust.name : null;
  if (!cust) { const w = t.split(/\s+/)[0]; if (w && !/\d/.test(w)) name = w; }
  return { amount: num(rest), type, cust, name, item, qty };
}
export function fast(db: DB): string[] {
  const w = Date.now() - 7 * 864e5, m: Record<string, number> = {};
  db.E.forEach(e => { if (e.item && e.ts > w) m[e.item] = (m[e.item] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
}
export const topDues = (db: DB) => db.C.map(x => ({ x, b: bal(db, x.id) })).sort((a, b) => b.b - a.b);
