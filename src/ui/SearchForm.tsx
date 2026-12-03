'use client';
import { useState } from 'react';
import { DEFAULT_PREFS, type Prefs, type SearchState, type When } from '@/domain/share';
import { toHelsinkiLocal } from '@/domain/time';
import { TRANSIT_MODES, type TransitModeChoice } from '@/domain/types';
import { write } from '@/lib/storage';
import { Notice } from './common';
import { Icon, ModeIcon } from './icons';
import { useI18n } from './i18n';
import { PlaceField } from './PlaceField';

export function activePrefCount(p: Prefs) {
  return [p.fewerChanges, p.lessWalking, p.wheelchair, p.modes.length > 0, p.bike !== 'none', p.walkSpeed !== 'normal'].filter(Boolean).length;
}

export function SearchForm({ value, onChange, onSubmit, onCancel, busy }: { value: SearchState; onChange: (s: SearchState) => void; onSubmit: () => void; onCancel?: () => void; busy?: boolean }) {
  const { t } = useI18n();
  const [loc, setLoc] = useState<'denied' | 'unavailable' | null>(null);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<SearchState>) => onChange({ ...value, ...patch });
  // Same spot (within about 30 m): nothing to plan.
  const same = !!value.from && !!value.to && Math.abs(value.from.lat - value.to.lat) < 3e-4 && Math.abs(value.from.lon - value.to.lon) < 5e-4;
  const ready = !!value.from && !!value.to && !same;

  return (
    <form
      className="search-card" role="search" aria-label={t.search.find}
      onKeyDown={e => { if (e.key === 'Escape' && onCancel && !e.defaultPrevented) onCancel(); }}
      onSubmit={e => { e.preventDefault(); setTried(true); if (ready) onSubmit(); }}
    >
      <div className="fields has-swap">
        <PlaceField label={t.place.from} placeholder={t.place.fromPlaceholder} value={value.from} onChange={from => { setLoc(null); set({ from }); }} near={value.to} onLocationIssue={setLoc} />
        <PlaceField label={t.place.to} placeholder={t.place.toPlaceholder} value={value.to} onChange={to => { setLoc(null); set({ to }); }} near={value.from} onLocationIssue={setLoc} />
        <button type="button" className="swap" aria-label={t.place.swap} title={t.place.swap} onClick={() => set({ from: value.to, to: value.from })}>
          <Icon.swap size={20} />
        </button>
      </div>
      {loc && <Notice tone="alert"><p>{loc === 'denied' ? t.states.locationDenied : t.states.locationUnavailable}</p></Notice>}
      <WhenPicker value={value.when} onChange={when => set({ when })} />
      <PrefsPanel value={value.prefs} onChange={prefs => { write('prefs', prefs); set({ prefs }); }} />
      {tried && !ready && <p className="caption alert" role="alert" style={{ marginTop: 8 }}>{same ? t.search.samePlace : t.search.needBoth}</p>}
      <div className="actions">
        <button type="submit" className="btn btn-primary" aria-disabled={!ready} disabled={busy}>
          {busy ? t.search.searching : t.search.find}
        </button>
        {onCancel && <button type="button" className="btn btn-text" onClick={onCancel}>{t.common.cancel}</button>}
      </div>
    </form>
  );
}

function nowLocal() { return toHelsinkiLocal(Date.now()).slice(0, 16); }

export function WhenPicker({ value, onChange }: { value: When; onChange: (w: When) => void }) {
  const { t } = useI18n();
  const at = value.type === 'now' ? nowLocal() : value.at;
  const opts = [['now', t.when.now], ['depart', t.when.depart], ['arrive', t.when.arrive]] as const;
  return (
    <fieldset className="when-row">
      <legend className="sr-only">{t.when.label}</legend>
      <div className="seg" role="group" aria-label={t.when.label}>
        {opts.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={value.type === k} onClick={() => onChange(k === 'now' ? { type: 'now' } : { type: k, at })}>{label}</button>
        ))}
      </div>
      {value.type !== 'now' && (
        <div className="when-inputs">
          <label>{t.when.date}<input type="date" value={at.slice(0, 10)} required onChange={e => e.target.value && onChange({ type: value.type, at: `${e.target.value}T${at.slice(11, 16)}` })} /></label>
          <label>{t.when.time}<input type="time" value={at.slice(11, 16)} required onChange={e => e.target.value && onChange({ type: value.type, at: `${at.slice(0, 10)}T${e.target.value}` })} /></label>
        </div>
      )}
    </fieldset>
  );
}

const MODE_ORDER: TransitModeChoice[] = ['BUS', 'TRAM', 'SUBWAY', 'RAIL', 'FERRY', 'AIRPLANE'];

export function PrefsPanel({ value, onChange }: { value: Prefs; onChange: (p: Prefs) => void }) {
  const { t } = useI18n();
  const n = activePrefCount(value);
  const set = (patch: Partial<Prefs>) => onChange({ ...value, ...patch });
  const toggleMode = (m: TransitModeChoice) => {
    const all = value.modes.length ? value.modes : [...TRANSIT_MODES];
    const next = all.includes(m) ? all.filter(x => x !== m) : [...all, m];
    set({ modes: next.length === TRANSIT_MODES.length || next.length === 0 ? [] : next });
  };
  const on = (m: TransitModeChoice) => !value.modes.length || value.modes.includes(m);
  return (
    <details className="disclosure" style={{ marginTop: 8 }}>
      <summary><span>{t.prefs.title}{n ? ` · ${t.prefs.active(n)}` : ''}</span><Icon.chevronDown size={18} /></summary>
      <div className="prefs">
        <div>
          <label className="check"><input type="checkbox" checked={value.fewerChanges} onChange={e => set({ fewerChanges: e.target.checked })} /><span>{t.prefs.fewerChanges}</span></label>
          <label className="check"><input type="checkbox" checked={value.lessWalking} onChange={e => set({ lessWalking: e.target.checked })} /><span>{t.prefs.lessWalking}</span></label>
          <label className="check"><input type="checkbox" checked={value.wheelchair} onChange={e => set({ wheelchair: e.target.checked })} /><span>{t.prefs.wheelchair}<small>{t.prefs.wheelchairNote}</small></span></label>
        </div>
        <fieldset>
          <legend>{t.prefs.modes}</legend>
          <div className="chips">
            {MODE_ORDER.map(m => (
              <button key={m} type="button" className="chip" aria-pressed={on(m)} onClick={() => toggleMode(m)}><ModeIcon mode={m} size={16} />{t.modes[m]}</button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t.prefs.bike}</legend>
          <div className="seg">
            {([['none', t.prefs.bikeNone], ['own', t.prefs.bikeOwn], ['citybike', t.prefs.bikeCity]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={value.bike === k} onClick={() => set({ bike: k })}>{l}</button>
            ))}
          </div>
          {value.bike === 'own' && <p className="caption" style={{ marginTop: 8 }}>{t.prefs.bikeOwnNote}</p>}
        </fieldset>
        <fieldset>
          <legend>{t.prefs.walkSpeed}</legend>
          <div className="seg">
            {([['slow', t.prefs.slow], ['normal', t.prefs.normal], ['fast', t.prefs.fast]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={value.walkSpeed === k} onClick={() => set({ walkSpeed: k })}>{l}</button>
            ))}
          </div>
        </fieldset>
        {n > 0 && <button type="button" className="btn btn-text" style={{ justifySelf: 'start', paddingLeft: 0 }} onClick={() => onChange(DEFAULT_PREFS)}>{t.prefs.reset}</button>}
      </div>
    </details>
  );
}
