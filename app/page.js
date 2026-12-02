'use client';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { mode, time, day, dur, rides, delay, fare } from '../lib/format';
const Map = dynamic(() => import('../components/Map'), { ssr: false });

function Place({ label, value, onPick }) {
  const [text, setText] = useState(''), [list, setList] = useState([]), [err, setErr] = useState('');
  const typing = useRef(false);
  // Follow outside changes (pick, swap), but don't wipe the field when typing is what cleared the pick
  useEffect(() => { if (!typing.current) setText(value?.label || ''); typing.current = false; }, [value]);
  useEffect(() => {
    if (text.length < 2 || text === value?.label) { setList([]); return; }
    const c = new AbortController();
    const t = setTimeout(() => fetch('/api/geocode?q=' + encodeURIComponent(text), { signal: c.signal }).then(r => r.json())
      .then(d => { setList(Array.isArray(d) ? d : []); setErr(d.error || ''); }).catch(() => {}), 300);
    return () => { clearTimeout(t); c.abort(); };
  }, [text, value]);
  const pick = p => { onPick(p); setText(p.label); setList([]); };
  return <div className="field">
    <label>{label}<input value={text} placeholder={label === 'To' ? 'Where to?' : 'Where from?'} autoComplete="off"
      onChange={e => { setText(e.target.value); if (value) { typing.current = true; onPick(null); } }}
      onKeyDown={e => { if (e.key === 'Enter' && list[0]) { e.preventDefault(); pick(list[0]); } }} /></label>
    {err && <p className="alert">{err === 'NO_KEY' ? 'Add your Digitransit key first.' : err}</p>}
    {list.length > 0 && <ul className="suggest">{list.map((p, i) => <li key={i}><button type="button" onClick={() => pick(p)}>{p.label}</button></li>)}</ul>}
  </div>;
}
const Badge = ({ leg }) => <span className="badge" style={{ background: mode(leg.mode)[0] }}>{mode(leg.mode)[1]} {leg.route?.shortName}</span>;

function Departures({ place }) {
  const [d, setD] = useState(null);
  useEffect(() => {
    let live = true; setD(null);
    const load = () => fetch(`/api/departures?lat=${place.lat}&lon=${place.lon}`).then(r => r.json()).then(x => live && setD(x)).catch(() => live && setD({ error: 'Could not load departures.' }));
    load(); const t = setInterval(load, 30000);
    return () => { live = false; clearInterval(t); };
  }, [place]);
  if (!d) return <p className="cap">Loading departures…</p>;
  if (d.error) return <p className="alert">{d.error}</p>;
  return <section><h2>Departures nearby</h2><p className="cap">Data: Digitransit · {d.source}</p>
    {!d.departures.length && <p className="cap">No upcoming departures within 600 m.</p>}
    <ul className="legs">{d.departures.map((x, i) => <li className="dep" key={i}>
      <span className="badge" style={{ background: mode(x.mode)[0] }}>{mode(x.mode)[1]} {x.line}</span>
      <span><b>{x.headsign}</b><span className="cap block">{x.stop} {x.code} · {x.distance} m</span></span>
      <span className="right"><b>{time(x.at)}</b><span className={'block ' + (x.canceled ? 'alert' : x.realtime ? 'ok cap-s' : 'cap')}>{x.canceled ? 'Cancelled' : x.realtime ? 'Live' : 'Scheduled'}</span></span>
    </li>)}</ul></section>;
}

export default function Home() {
  const [from, setFrom] = useState(null), [to, setTo] = useState(null), [when, setWhen] = useState('');
  const [res, setRes] = useState(null), [sel, setSel] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function search(e) {
    e.preventDefault(); setBusy(true); setError(''); setRes(null);
    try {
      const r = await fetch('/api/plan', { method: 'POST', body: JSON.stringify({ from, to, time: when }) });
      const d = await r.json();
      if (d.error) throw new Error(d.error === 'NO_KEY' ? 'Add DIGITRANSIT_KEY to .env.local and restart.' : d.error);
      setRes(d); setSel(0);
    } catch (x) { setError(x.message); }
    setBusy(false);
  }
  const list = res?.itineraries || [];
  const fastest = list.length ? list.reduce((a, b, i) => b.duration < list[a].duration ? i : a, 0) : -1;
  return <main>
    <section className="panel">
      <header><span className="logo">VIA</span><span className="cap">Finland</span></header>
      <h1>Where to?</h1>
      <form onSubmit={search}>
        <Place label="From" value={from} onPick={setFrom} />
        <Place label="To" value={to} onPick={setTo} />
        <label className="when">Leave at (empty = now)<input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></label>
        <div className="actions">
          <button className="primary" disabled={!from || !to || busy}>{busy ? 'Searching…' : 'Find routes'}</button>
          <button type="button" className="secondary" onClick={() => { setFrom(to); setTo(from); setRes(null); }}>Swap</button>
        </div>
      </form>
      {error && <p className="alert">{error}</p>}
      {res && !list.length && <p className="cap">{res.errors?.[0]?.description || 'No routes found for this time.'}</p>}
      {res?.source && <p className="cap">Data: Digitransit · {res.source}</p>}
      {!res && !busy && from && <Departures place={from} />}
      <ol className="results">{list.map((it, i) => {
        const d = delay(it), price = fare(it), r = rides(it);
        return <li key={i} className={i === sel ? 'on' : ''}>
          <button className="option" onClick={() => setSel(i)} aria-expanded={i === sel}>
            {i === fastest && <span className="tag">Fastest</span>}
            <span className="row"><span className="times">{time(it.start)} → {time(it.end)}</span><b>{price || <span className="cap">Fare n/a</span>}</b></span>
            <span className="row"><span className="chain">{r.length ? r.map((l, j) => <Badge key={j} leg={l} />) : <Badge leg={it.legs[0]} />}</span>
              <span className="cap">{dur(it.duration)} · {Math.max(r.length - 1, 0)} {r.length === 2 ? 'change' : 'changes'}</span></span>
            <span className="row cap"><span className={d?.bad ? 'alert' : d?.quiet ? '' : 'ok'}>{d ? d.text : 'Walk all the way'}</span><span>{day(it.start)}</span></span>
          </button>
          {i === sel && <ul className="legs">{it.legs.map((l, j) => <li key={j} style={{ borderColor: mode(l.mode)[0] }}>
            <b>{time(l.start.estimated?.time || l.start.scheduledTime)} · {l.from.name === 'Origin' ? from?.name : l.from.name}</b>
            {l.from.stop?.platformCode && <span className="cap"> · platform {l.from.stop.platformCode}</span>}
            <div className="cap">{l.mode === 'WALK' ? `Walk ${Math.round(l.distance)} m · ${dur(l.duration)}` : <><Badge leg={l} /> {l.headsign && `to ${l.headsign}`} · {dur(l.duration)}{l.agency && <> · {l.agency.url ? <a href={l.agency.url} target="_blank" rel="noreferrer">{l.agency.name}</a> : l.agency.name}</>}</>}</div>
            {j === it.legs.length - 1 && <b className="end">{time(l.end.estimated?.time || l.end.scheduledTime)} · {to?.name}</b>}
          </li>)}</ul>}
        </li>;
      })}</ol>
    </section>
    <Map itinerary={list[sel]} />
  </main>;
}
