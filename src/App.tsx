import { useEffect, useRef, useState } from 'react';
import { DB, Parsed, Type, L, EXAMPLES, YES, NO, seed, bal, cname, findCust, num, parse, fast, topDues, totals, asksAccountTotals } from './lib/ledger';
import { say, hear, feedPending, hasSR, isTranscript, ui, VoiceLanguage } from './lib/voice';

const EXAMPLES_EN = [
  'Ramesh gave 200 on credit, 2 kilos rice',
  'Ramesh paid 100',
  'Who has the highest credit?',
  'How much does Ramesh owe?',
  'How much did Ramesh take and return in total?',
  'What items are running low?',
  'Weekly summary'
];

function load(): DB {
  try { const d = JSON.parse(localStorage.getItem('bk') || 'null'); if (d && d.C && d.E) return d; } catch { /* ignore */ }
  return seed();
}

function isVoiceLanguage(value: string): value is VoiceLanguage {
  return value === 'hi-IN' || value === 'en-IN';
}

function itemForVoice(item: string, language: VoiceLanguage): string {
  if (language === 'hi-IN') return item;
  return ({ चावल: 'rice', चीनी: 'sugar', तेल: 'oil', आटा: 'flour', दाल: 'lentils' } as Record<string, string>)[item] ?? item;
}

function qtyForVoice(qty: string | null, language: VoiceLanguage): string {
  return language === 'en-IN' && qty ? qty.replace('किलो', 'kilo').replace('पैकेट', 'packet').replace('लीटर', 'litre').replace('दर्जन', 'dozen') : qty ?? '';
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
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(() => {
    try { return localStorage.getItem('bkVoiceLanguage') === 'en-IN' ? 'en-IN' : 'hi-IN'; } catch { return 'hi-IN'; }
  });
  const [said, setSaid] = useState(voiceLanguage === 'hi-IN'
    ? 'माइक दबाइए और बोलिए, जैसे: "रमेश को 200 उधार दिया, 2 किलो चावल"'
    : 'Press the mic and say, for example: "Ramesh gave 200 on credit, 2 kilos rice".');
  const [live, setLive] = useState('');
  const [on, setOn] = useState(false);
  const [yn, setYn] = useState(false);
  const [fb, setFb] = useState<Parsed | null>(null);
  const busy = useRef(false);

  const speak = (hindi: string, english: string) => say(voiceLanguage === 'hi-IN' ? hindi : english, voiceLanguage);
  const listen = () => hear(12000, voiceLanguage);

  useEffect(() => {
    ui.say = setSaid; ui.live = setLive; ui.mic = setOn;
    if (!hasSR) setSaid(voiceLanguage === 'hi-IN'
      ? 'इस ब्राउज़र में बोलना नहीं चलता। Chrome या Edge खोलिए, या नीचे के बटन दबाइए।'
      : 'Speech is not supported in this browser. Use Chrome or Edge, or tap an example below.');
  }, [voiceLanguage]);

  const changeVoiceLanguage = (value: string) => {
    if (!isVoiceLanguage(value)) return;
    setVoiceLanguage(value);
    try { localStorage.setItem('bkVoiceLanguage', value); } catch { /* ignore */ }
    setSaid(value === 'hi-IN'
      ? 'माइक दबाइए और बोलिए, जैसे: "रमेश को 200 उधार दिया, 2 किलो चावल"'
      : 'Press the mic and say, for example: "Ramesh gave 200 on credit, 2 kilos rice".');
  };

  const add = (cid: number, type: Type, amount: number, item: string | null, qty: string | null) => {
    const d = dbR.current;
    setDb({ ...d, E: [{ id: Date.now(), cid, type, amount, item, qty, ts: Date.now() }, ...d.E] });
  };
  const undo = () => {
    const d = dbR.current, e = d.E[0];
    if (!e) return speak('हटाने के लिए कुछ नहीं है।', 'There is nothing to undo.');
    setDb({ ...d, E: d.E.slice(1) });
    const c = d.C.find(x => x.id === e.cid);
    return speak(`हटा दिया: ${cname(d, e.cid)}, ${e.amount} रुपये।`, `Removed the ${e.amount} rupee entry for ${c?.rom ?? cname(d, e.cid)}.`);
  };

  async function askYesNo(): Promise<boolean | null> {
    setYn(true);
    try {
      for (let i = 0; i < 2; i++) {
        const a = await listen();
        if (isTranscript(a) && NO.test(a.text)) return false;
        if (isTranscript(a) && YES.test(a.text)) return true;
        if (a && !isTranscript(a)) {
          await say(a.error, voiceLanguage);
          if (a.retryable) continue;
          return null;
        }
        await speak('हाँ या नहीं बोलिए।', 'Please say yes or no.');
      }
      return null;
    } finally { setYn(false); }
  }

  async function query(t: string): Promise<boolean> {
    const d = dbR.current, s = t.toLowerCase(), c = findCust(d, t);
    if (/undo|अनडू|हटाओ|वापस करो|रद्द करो/.test(s)) { await undo(); return true; }
    if (asksAccountTotals(s)) {
      if (c) {
        const account = totals(d, c.id);
        const name = voiceLanguage === 'en-IN' ? c.rom : c.name;
        await speak(
          `${c.name} ने कुल ${account.given} रुपये उधार लिए और ${account.returned} रुपये वापस किए। अभी ${account.due} रुपये बाकी हैं।`,
          `${name} took ${account.given} rupees in total and returned ${account.returned} rupees. ${account.due} rupees are still outstanding.`
        );
        return true;
      }
      if (/overall|all customers|everyone|सभी|सब ग्राहकों|सबका|कुल मिलाकर/.test(s)) {
        const account = totals(d);
        await speak(
          `सभी ग्राहकों ने कुल ${account.given} रुपये उधार लिए और ${account.returned} रुपये वापस किए। अभी ${account.due} रुपये बाकी हैं।`,
          `All customers took ${account.given} rupees in total and returned ${account.returned} rupees. ${account.due} rupees are still outstanding.`
        );
        return true;
      }
      await speak('किस ग्राहक का हिसाब चाहिए? नाम बोलिए।', 'Which customer do you mean? Please say their name.');
      const answer = await listen();
      const requested = isTranscript(answer) ? findCust(d, answer.text) : undefined;
      if (requested) {
        const account = totals(d, requested.id);
        const name = voiceLanguage === 'en-IN' ? requested.rom : requested.name;
        await speak(
          `${requested.name} ने कुल ${account.given} रुपये उधार लिए और ${account.returned} रुपये वापस किए। अभी ${account.due} रुपये बाकी हैं।`,
          `${name} took ${account.given} rupees in total and returned ${account.returned} rupees. ${account.due} rupees are still outstanding.`
        );
      } else {
        await speak('ग्राहक का नाम समझ नहीं आया। फिर से पूछिए।', 'I could not identify the customer. Please ask again.');
      }
      return true;
    }
    if (/sabse zyada|सबसे ज्यादा|सबसे ज़्यादा|highest|most (credit|due|outstanding)|who owes the most/.test(s)) {
      const top = topDues(d)[0], name = voiceLanguage === 'en-IN' ? top.x.rom : top.x.name;
      await speak(`सबसे ज़्यादा उधार ${top.x.name} का है, ${top.b} रुपये।`, `The highest outstanding credit is ${name}'s, ${top.b} rupees.`);
      return true;
    }
    if (/kal kya|कल क्या|kam pad|कम पड़|running low|run out|stock.*low/.test(s)) {
      const f = fast(d).map(x => itemForVoice(x, voiceLanguage));
      await speak(f.length ? `ये चीज़ें जल्दी खत्म हो सकती हैं: ${f.join(', ')}।` : 'अभी कोई सामान दर्ज नहीं है।',
        f.length ? `These items may run out soon: ${f.join(', ')}.` : 'No stock items have been recorded yet.');
      return true;
    }
    if (c && /kitna|कितना|baaki|बाकी|hisaab|हिसाब|how much|balance|owe|owing|due/.test(s) && !/ne |ने |paid|payment/.test(s) && !/\d/.test(s)) {
      const name = voiceLanguage === 'en-IN' ? c.rom : c.name;
      await speak(`${c.name} का ${bal(d, c.id)} रुपये बाकी है।`, `${name} owes ${bal(d, c.id)} rupees.`);
      return true;
    }
    if (/hafte|हफ्ते|हफ़्ते|hisaab|हिसाब|weekly|this week|week summary/.test(s)) {
      const o = topDues(d).filter(y => y.b > 0).slice(0, 3).map(y => `${y.x.name} ${y.b}`).join(', ');
      const englishO = topDues(d).filter(y => y.b > 0).slice(0, 3).map(y => `${y.x.rom} ${y.b}`).join(', ');
      const items = fast(d).map(x => itemForVoice(x, voiceLanguage)).join(', ');
      await speak(`इस हफ्ते सबसे ज़्यादा बाकी: ${o}। सबसे ज़्यादा बिकने वाले: ${fast(d).join(', ')}।`,
        `This week's top balances: ${englishO}. Best-selling items: ${items}.`);
      return true;
    }
    return false;
  }

  async function entry(r: { text: string; conf: number }) {
    const p = parse(dbR.current, r.text);
    if ((r.conf && r.conf < 0.7) || !p.amount) {
      await speak('कितने रुपये? दोबारा बोलिए।', 'How many rupees? Please say the amount again.');
      const a = await listen(), n = isTranscript(a) ? num(a.text) : null;
      if (!n) {
        await (a && !isTranscript(a)
          ? say(a.error, voiceLanguage)
          : speak('समझ नहीं आया। बटन से भरिए।', 'I could not understand. Please use the buttons.'));
        return setFb(p);
      }
      p.amount = n;
    }
    if (!p.cust) {
      if (!p.name) {
        await speak('किसका नाम? दोबारा बोलिए।', 'Whose account is this? Please say the name again.');
        const a = await listen(), c = isTranscript(a) ? findCust(dbR.current, a.text) : undefined;
        if (c) { p.cust = c; p.name = c.name; }
        else if (isTranscript(a)) p.name = a.text.split(/\s+/)[0];
        else { if (a) await say(a.error, voiceLanguage); return setFb(p); }
      }
      if (!p.cust) {
        await speak(`नया ग्राहक है? ${p.name} को जोड़ूँ?`, `Add ${p.name} as a new customer?`);
        if (!(await askYesNo())) return speak('ठीक है, छोड़ दिया।', 'Okay, cancelled.');
      }
    }
    for (let k = 0; k < 4; k++) {
      if ((p.amount ?? 0) > 50000) {
        await speak('इतनी बड़ी रकम है। पक्का?', 'That is a large amount. Are you sure?');
        if (!(await askYesNo())) return speak('रद्द कर दिया।', 'Cancelled.');
      }
      const name = voiceLanguage === 'en-IN' ? p.cust?.rom ?? p.name : p.name;
      const kind = voiceLanguage === 'en-IN' ? ({ credit_given: 'on credit', payment_received: 'payment received', sale: 'sale' } as Record<Type, string>)[p.type] : L[p.type];
      const item = p.item ? itemForVoice(p.item, voiceLanguage) : null;
      const qty = qtyForVoice(p.qty, voiceLanguage);
      await speak(`${p.name}, ${p.amount} रुपये ${L[p.type]}${item ? ', ' + (qty ? qty + ' ' : '') + item : ''}। सही है?`,
        `${name}, ${p.amount} rupees ${kind}${item ? ', ' + (qty ? qty + ' ' : '') + item : ''}. Is that correct?`);
      const ok = await askYesNo();
      if (ok) {
        let c = p.cust, d = dbR.current;
        if (!c) { c = { id: Math.max(0, ...d.C.map(x => x.id)) + 1, name: p.name!, rom: p.name!.toLowerCase() }; d = { ...d, C: [...d.C, c] }; setDb(d); }
        add(c.id, p.type, p.amount!, p.item, p.qty);
        const customer = voiceLanguage === 'en-IN' ? c.rom : c.name;
        return speak(`हो गया। ${c.name} का कुल बाकी ${bal(dbR.current, c.id)} रुपये।`, `Done. ${customer}'s total balance is ${bal(dbR.current, c.id)} rupees.`);
      }
      if (ok === null) return speak('रद्द कर दिया।', 'Cancelled.');
      await speak('क्या गलत था? नाम, पैसा या सामान?', 'What was wrong: name, amount, or item?');
      const a = await listen(); if (!isTranscript(a)) { if (a) await say(a.error, voiceLanguage); return; }
      if (/नाम|naam|name/i.test(a.text)) { await speak('नाम बोलिए।', 'Please say the name.'); const b = await listen(), c = isTranscript(b) ? findCust(dbR.current, b.text) : undefined; if (c) { p.cust = c; p.name = c.name; } }
      else if (/पैसा|paisa|रुपये|rupaye|amount|money/i.test(a.text)) { await speak('कितने रुपये?', 'How many rupees?'); const b = await listen(), n = isTranscript(b) ? num(b.text) : null; if (n) p.amount = n; }
      else if (/सामान|saaman|samaan|item|goods/i.test(a.text)) { await speak('कौन सा सामान?', 'Which item?'); const b = await listen(); if (isTranscript(b)) p.item = b.text.split(/\s+/)[0]; }
    }
  }

  async function session(seedText?: string) {
    busy.current = true; setFb(null);
    try {
      let r = seedText ? { text: seedText, conf: 1 } : await listen();
      if (!r || (!isTranscript(r) && r.retryable)) {
        await (r && !isTranscript(r) ? say(r.error, voiceLanguage) : speak('सुनाई नहीं दिया, दोबारा बोलिए।', 'I could not hear you. Please try again.'));
        r = await listen();
      }
      if (r && !isTranscript(r)) { await say(r.error, voiceLanguage); return setFb({ amount: null, type: 'credit_given', name: null, item: null, qty: null }); }
      if (!r) { await speak('सुनाई नहीं दिया। नीचे बटन से भरिए।', 'I could not hear you. Please use the buttons below.'); return setFb({ amount: null, type: 'credit_given', name: null, item: null, qty: null }); }
      if (await query(r.text)) return;
      await entry(r);
    } finally { busy.current = false; setOn(false); setYn(false); }
  }

  const feed = (t: string) => { if (!feedPending(t) && !busy.current) session(t); };
  const recent = db.E.slice(0, 5);
  const examples = voiceLanguage === 'hi-IN' ? EXAMPLES : EXAMPLES_EN;
  const accounts = db.C.map(customer => ({ customer, totals: totals(db, customer.id) }))
    .sort((a, b) => b.totals.due - a.totals.due);
  const outstanding = accounts.filter(account => account.totals.due > 0);
  const overall = totals(db);

  return (
    <>
      <h1>बोलो खाता<small>Bolo Khata · बोलिए, हिसाब अपने आप</small></h1>
      <label className="lang">
        <span>आवाज़ की भाषा</span>
        <select value={voiceLanguage} onChange={e => changeVoiceLanguage(e.currentTarget.value)}>
          <option value="hi-IN">हिंदी</option>
          <option value="en-IN">English (India)</option>
        </select>
      </label>
      <button className={'mic' + (on ? ' on' : '')} aria-label="बोलने के लिए दबाएँ" onClick={() => { if (!busy.current) session(); }}>बोलिए</button>
      <div className="live" aria-live="polite">{live}</div>
      <div className="say" aria-live="assertive">{said}</div>
      {yn && <div className="yn"><button onClick={() => feed('haan')}>हाँ</button><button onClick={() => feed('nahi')}>नहीं</button></div>}
      {fb && <Fallback db={db} p={fb} onSave={(cid, a, t) => { add(cid, t, a, fb.item, fb.qty); setFb(null); speak('हो गया।', 'Done.'); }} />}

      <h2>आज का हिसाब</h2>
      {recent.length === 0 && <p>अभी कोई एंट्री नहीं।</p>}
      {recent.map((e, i) => (
        <div className="row" key={e.id}>
          <div>{cname(db, e.cid) ?? '?'}<small>{L[e.type]}{e.item ? ' · ' + (e.qty ?? '') + ' ' + e.item : ''}</small></div>
          <div>₹{e.amount}{i === 0 && Date.now() - e.ts < 10000 && <> <button onClick={undo}>पलटें</button></>}</div>
        </div>
      ))}

      <h2>बाकी की याद</h2>
      <div className="totals">
        <div><small>कुल उधार दिया</small><strong>₹{overall.given}</strong></div>
        <div><small>कुल वापस मिला</small><strong>₹{overall.returned}</strong></div>
        <div><small>कुल बाकी</small><strong>₹{overall.due}</strong></div>
      </div>
      {outstanding.length === 0 && <p>अभी किसी से पैसा लेना बाकी नहीं है।</p>}
      {outstanding.map(({ customer, totals: account }) => (
        <div className="row" key={customer.id}>
          <div>{customer.name}<small>लिया ₹{account.given} · लौटाया ₹{account.returned}</small></div>
          <div className="neg">₹{account.due} बाकी</div>
        </div>
      ))}

      <h2>सभी ग्राहकों का हिसाब</h2>
      {accounts.map(({ customer, totals: account }) => (
        <div className="row" key={customer.id}>
          <div>{customer.name}<small>लिया ₹{account.given} · लौटाया ₹{account.returned}</small></div>
          <div className={account.due > 0 ? 'neg' : ''}>₹{account.due} बाकी</div>
        </div>
      ))}

      <h2>माइक नहीं चल रहा? इन्हें दबाइए</h2>
      <div className="chips">{examples.map(x => <button key={x} onClick={() => feed(x)}>{x}</button>)}</div>
    </>
  );
}
