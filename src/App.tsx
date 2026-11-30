import { useEffect, useRef, useState } from 'react';
import { DB, Parsed, Type, L, EXAMPLES, YES, NO, seed, bal, cname, findCust, num, parse, fast, topDues } from './lib/ledger';
import { say, hear, feedPending, hasSR, isTranscript, ui } from './lib/voice';

function load(): DB {
  try { const d = JSON.parse(localStorage.getItem('bk') || 'null'); if (d && d.C && d.E) return d; } catch { /* ignore */ }
  return seed();
}

function Fallback({ db, p, onSave }: { db: DB; p: Parsed; onSave: (cid: number, a: number, t: Type) => void }) {
  const [cid, setCid] = useState(p.cust?.id ?? db.C[0].id);
  const [a, setA] = useState(p.amount ?? 0);
  const [t, setT] = useState<Type>(p.type);
  return (
    <div className="fb" style={{ flexDirection: 'column' }}>
      <select value={cid} onChange={e => setCid(+e.target.value)}>
        {db.C.map(c => <option key={c.id} value={c.id}>{c.name} — ₹{bal(db, c.id)}</option>)}
      </select>
      <div className="chips">{[50, 100, 200, 500, 1000].map(x => <button key={x} className={a === x ? 'sel' : ''} onClick={() => setA(x)}>₹{x}</button>)}</div>
      <div className="chips">{(Object.keys(L) as Type[]).map(k => <button key={k} className={t === k ? 'sel' : ''} onClick={() => setT(k)}>{L[k]}</button>)}</div>
      <button disabled={!a} onClick={() => onSave(cid, a, t)}>सेव करें{a ? ` (₹${a})` : ''}</button>
    </div>
  );
}

export default function App() {
  const [db, setDbS] = useState<DB>(load);
  const dbR = useRef(db);
  const setDb = (d: DB) => { dbR.current = d; setDbS(d); try { localStorage.setItem('bk', JSON.stringify(d)); } catch { /* ignore */ } };
  const [said, setSaid] = useState('माइक दबाइए और बोलिए, जैसे: "रमेश को 200 उधार दिया, 2 किलो चावल"');
  const [live, setLive] = useState('');
  const [on, setOn] = useState(false);
  const [yn, setYn] = useState(false);
  const [fb, setFb] = useState<Parsed | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    ui.say = setSaid; ui.live = setLive; ui.mic = setOn;
    if (!hasSR) setSaid('इस ब्राउज़र में बोलना नहीं चलता। Chrome या Edge खोलिए, या नीचे के बटन दबाइए।');
  }, []);

  const add = (cid: number, type: Type, amount: number, item: string | null, qty: string | null) => {
    const d = dbR.current;
    setDb({ ...d, E: [{ id: Date.now(), cid, type, amount, item, qty, ts: Date.now() }, ...d.E] });
  };
  const undo = () => {
    const d = dbR.current, e = d.E[0];
    if (!e) return say('हटाने के लिए कुछ नहीं है।');
    setDb({ ...d, E: d.E.slice(1) });
    return say(`हटा दिया: ${cname(d, e.cid)}, ${e.amount} रुपये।`);
  };

  async function askYesNo(): Promise<boolean | null> {
    setYn(true);
    try {
      for (let i = 0; i < 2; i++) {
        const a = await hear();
        if (isTranscript(a) && NO.test(a.text)) return false;
        if (isTranscript(a) && YES.test(a.text)) return true;
        if (a && !isTranscript(a)) {
          await say(a.error);
          if (a.retryable) continue;
          return null;
        }
        await say('हाँ या नहीं बोलिए।');
      }
      return null;
    } finally { setYn(false); }
  }

  async function query(t: string): Promise<boolean> {
    const d = dbR.current, s = t.toLowerCase(), c = findCust(d, t);
    if (/undo|अनडू|हटाओ|वापस करो|रद्द करो/.test(s)) { await undo(); return true; }
    if (/sabse zyada|सबसे ज्यादा|सबसे ज़्यादा/.test(s)) { const top = topDues(d)[0]; await say(`सबसे ज़्यादा उधार ${top.x.name} का है, ${top.b} रुपये।`); return true; }
    if (/kal kya|कल क्या|kam pad|कम पड़/.test(s)) { const f = fast(d); await say(f.length ? `ये चीज़ें जल्दी खत्म हो सकती हैं: ${f.join(', ')}।` : 'अभी कोई सामान दर्ज नहीं है।'); return true; }
    if (c && /kitna|कितना|baaki|बाकी|hisaab|हिसाब/.test(s) && !/ne |ने /.test(s) && !/\d/.test(s)) { await say(`${c.name} का ${bal(d, c.id)} रुपये बाकी है।`); return true; }
    if (/hafte|हफ्ते|हफ़्ते|hisaab|हिसाब/.test(s)) {
      const o = topDues(d).filter(y => y.b > 0).slice(0, 3).map(y => `${y.x.name} ${y.b}`).join(', ');
      await say(`इस हफ्ते सबसे ज़्यादा बाकी: ${o}। सबसे ज़्यादा बिकने वाले: ${fast(d).join(', ')}।`); return true;
    }
    return false;
  }

  async function entry(r: { text: string; conf: number }) {
    const p = parse(dbR.current, r.text);
    if ((r.conf && r.conf < 0.7) || !p.amount) {
      await say('कितने रुपये? दोबारा बोलिए।');
      const a = await hear(), n = isTranscript(a) ? num(a.text) : null;
      if (!n) { await say(a && !isTranscript(a) ? a.error : 'समझ नहीं आया। बटन से भरिए।'); return setFb(p); }
      p.amount = n;
    }
    if (!p.cust) {
      if (!p.name) {
        await say('किसका नाम? दोबारा बोलिए।');
        const a = await hear(), c = isTranscript(a) ? findCust(dbR.current, a.text) : undefined;
        if (c) { p.cust = c; p.name = c.name; }
        else if (isTranscript(a)) p.name = a.text.split(/\s+/)[0];
        else { if (a) await say(a.error); return setFb(p); }
      }
      if (!p.cust) { await say(`नया ग्राहक है? ${p.name} को जोड़ूँ?`); if (!(await askYesNo())) return say('ठीक है, छोड़ दिया।'); }
    }
    for (let k = 0; k < 4; k++) {
      if ((p.amount ?? 0) > 50000) { await say('इतनी बड़ी रकम है। पक्का?'); if (!(await askYesNo())) return say('रद्द कर दिया।'); }
      await say(`${p.name}, ${p.amount} रुपये ${L[p.type]}${p.item ? ', ' + (p.qty ? p.qty + ' ' : '') + p.item : ''}। सही है?`);
      const ok = await askYesNo();
      if (ok) {
        let c = p.cust, d = dbR.current;
        if (!c) { c = { id: Math.max(0, ...d.C.map(x => x.id)) + 1, name: p.name!, rom: p.name!.toLowerCase() }; d = { ...d, C: [...d.C, c] }; setDb(d); }
        add(c.id, p.type, p.amount!, p.item, p.qty);
        return say(`हो गया। ${c.name} का कुल बाकी ${bal(dbR.current, c.id)} रुपये।`);
      }
      if (ok === null) return say('रद्द कर दिया।');
      await say('क्या गलत था? नाम, पैसा या सामान?');
      const a = await hear(); if (!isTranscript(a)) { if (a) await say(a.error); return; }
      if (/नाम|naam/i.test(a.text)) { await say('नाम बोलिए।'); const b = await hear(), c = isTranscript(b) ? findCust(dbR.current, b.text) : undefined; if (c) { p.cust = c; p.name = c.name; } }
      else if (/पैसा|paisa|रुपये|rupaye/i.test(a.text)) { await say('कितने रुपये?'); const b = await hear(), n = isTranscript(b) ? num(b.text) : null; if (n) p.amount = n; }
      else if (/सामान|saaman|samaan/i.test(a.text)) { await say('कौन सा सामान?'); const b = await hear(); if (isTranscript(b)) p.item = b.text.split(/\s+/)[0]; }
    }
  }

  async function session(seedText?: string) {
    busy.current = true; setFb(null);
    try {
      let r = seedText ? { text: seedText, conf: 1 } : await hear();
      if (!r || (!isTranscript(r) && r.retryable)) {
        await say(r && !isTranscript(r) ? r.error : 'सुनाई नहीं दिया, दोबारा बोलिए।');
        r = await hear();
      }
      if (r && !isTranscript(r)) { await say(r.error); return setFb({ amount: null, type: 'credit_given', name: null, item: null, qty: null }); }
      if (!r) { await say('सुनाई नहीं दिया। नीचे बटन से भरिए।'); return setFb({ amount: null, type: 'credit_given', name: null, item: null, qty: null }); }
      if (await query(r.text)) return;
      await entry(r);
    } finally { busy.current = false; setOn(false); setYn(false); }
  }

  const feed = (t: string) => { if (!feedPending(t) && !busy.current) session(t); };
  const recent = db.E.slice(0, 5);

  return (
    <>
      <h1>बोलो खाता<small>Bolo Khata · बोलिए, हिसाब अपने आप</small></h1>
      <button className={'mic' + (on ? ' on' : '')} aria-label="बोलने के लिए दबाएँ" onClick={() => { if (!busy.current) session(); }}>बोलिए</button>
      <div className="live" aria-live="polite">{live}</div>
      <div className="say" aria-live="assertive">{said}</div>
      {yn && <div className="yn"><button onClick={() => feed('haan')}>हाँ</button><button onClick={() => feed('nahi')}>नहीं</button></div>}
      {fb && <Fallback db={db} p={fb} onSave={(cid, a, t) => { add(cid, t, a, fb.item, fb.qty); setFb(null); say('हो गया।'); }} />}

      <h2>आज का हिसाब</h2>
      {recent.length === 0 && <p>अभी कोई एंट्री नहीं।</p>}
      {recent.map((e, i) => (
        <div className="row" key={e.id}>
          <div>{cname(db, e.cid) ?? '?'}<small>{L[e.type]}{e.item ? ' · ' + (e.qty ?? '') + ' ' + e.item : ''}</small></div>
          <div>₹{e.amount}{i === 0 && Date.now() - e.ts < 10000 && <> <button onClick={undo}>पलटें</button></>}</div>
        </div>
      ))}

      <h2>ग्राहक और बाकी</h2>
      {db.C.map(c => <div className="row" key={c.id}><div>{c.name}</div><div className={bal(db, c.id) > 0 ? 'neg' : ''}>₹{bal(db, c.id)}</div></div>)}

      <h2>माइक नहीं चल रहा? इन्हें दबाइए</h2>
      <div className="chips">{EXAMPLES.map(x => <button key={x} onClick={() => feed(x)}>{x}</button>)}</div>
    </>
  );
}
