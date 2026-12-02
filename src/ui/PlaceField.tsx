'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Place } from '@/domain/types';
import { api, isAbort } from '@/lib/api';
import { addRecent, useStored } from '@/lib/storage';
import { Icon, ModeIcon } from './icons';
import { useI18n } from './i18n';
import { requestLocation, useDebounced } from './hooks';

type Option = { key: string; group: 'here' | 'recent' | 'saved' | 'suggest'; place?: Place; label: string; sub?: string };

interface Props {
  label: string;
  placeholder: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  /** Bias suggestions towards this point. */
  near?: { lat: number; lon: number } | null;
  /** Offer "My location". */
  allowLocation?: boolean;
  /** Called with a location problem, so the parent can show it. */
  onLocationIssue?: (s: 'denied' | 'unavailable') => void;
  autoFocus?: boolean;
  id?: string;
  /** Only stops and stations (for "Find a stop"). */
  stopsOnly?: boolean;
}

function kindIcon(p: Place) {
  if (p.kind === 'station' || p.kind === 'stop') return <ModeIcon mode={/rautatie|station|asema/i.test(p.label) ? 'RAIL' : 'BUS'} size={18} />;
  if (p.kind === 'airport') return <ModeIcon mode="AIRPLANE" size={18} />;
  if (p.kind === 'my-location') return <Icon.locate size={18} />;
  return <Icon.map size={18} />;
}

export function PlaceField({ label, placeholder, value, onChange, near, allowLocation = true, onLocationIssue, autoFocus, id, stopsOnly }: Props) {
  const { t, locale } = useI18n();
  const uid = useId();
  const inputId = id ?? `${uid}-input`;
  const listId = `${uid}-list`;
  // While typing, the field shows what was typed; otherwise the chosen place.
  const [typed, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [res, setRes] = useState<{ q: string; places: Place[]; error?: boolean } | null>(null);
  const [locating, setLocating] = useState(false);
  const recent = useStored('recent');
  const saved = useStored('places');
  const text = locating ? t.place.locating : typing ? typed : value?.label ?? '';
  const query = useDebounced(typing ? typed.trim() : '', 180);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // "My location" comes first in the list, so Enter after typing must skip it.
  const firstSuggestion = allowLocation && !stopsOnly ? 1 : 0;

  useEffect(() => {
    if (query.length < 2) return;
    const ctrl = new AbortController();
    const q = new URLSearchParams({ q: query, lang: locale });
    if (near) { q.set('lat', near.lat.toFixed(4)); q.set('lon', near.lon.toFixed(4)); }
    api<{ places: Place[] }>(`/api/geocode?${q}`, { signal: ctrl.signal })
      .then(r => { const places = stopsOnly ? r.places.filter(p => p.stopId) : r.places; setRes({ q: query, places }); setActive(places.length ? firstSuggestion : -1); })
      .catch(e => { if (!isAbort(e)) setRes({ q: query, places: [], error: true }); });
    return () => ctrl.abort();
  }, [query, locale, near, stopsOnly, firstSuggestion]);

  // Keep showing the last suggestions while the next ones load, so the list does not jump.
  const state: 'idle' | 'loading' | 'error' | 'done' = query.length < 2 ? 'idle' : res?.q !== query ? 'loading' : res.error ? 'error' : 'done';
  const suggest = useMemo(() => (query.length < 2 ? [] : res?.places ?? []), [query, res]);

  const options = useMemo<Option[]>(() => {
    const out: Option[] = [];
    const showLists = !typing || text.trim().length < 2;
    if (allowLocation && !stopsOnly) out.push({ key: 'here', group: 'here', label: t.place.myLocation });
    if (showLists) {
      const q = text.trim().toLowerCase();
      const match = (p: Place) => !q || p.label.toLowerCase().includes(q);
      saved.filter(match).slice(0, 4).forEach((p, i) => out.push({ key: `s${i}`, group: 'saved', place: p, label: p.tag ? (p.tag === 'home' ? t.saved.home : t.saved.work) : p.name, sub: p.tag ? p.label : p.area }));
      recent.filter(p => !stopsOnly || p.stopId).filter(match).slice(0, 5).forEach((p, i) => out.push({ key: `r${i}`, group: 'recent', place: p, label: p.name, sub: p.area }));
    } else {
      suggest.slice(0, 8).forEach((p, i) => out.push({ key: `g${i}`, group: 'suggest', place: p, label: p.name, sub: [p.area, t.place.kinds[p.kind]].filter(Boolean).join(' · ') }));
    }
    return out;
  }, [typing, text, suggest, recent, saved, allowLocation, stopsOnly, t]);

  const choose = async (o: Option) => {
    setOpen(false);
    setTyping(false);
    if (o.group === 'here') {
      setLocating(true);
      const g = await requestLocation();
      setLocating(false);
      if (g.status === 'ok') onChange({ lat: g.pos.lat, lon: g.pos.lon, kind: 'my-location', name: t.place.myLocation, label: t.place.myLocation });
      else onLocationIssue?.(g.status === 'denied' ? 'denied' : 'unavailable');
      return;
    }
    if (o.place) { onChange(o.place); if (o.place.kind !== 'my-location') addRecent(o.place); }
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(options.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open && active >= 0 && options[active]) { e.preventDefault(); void choose(options[active]!); }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); setOpen(false); } else if (typing) setTyping(false); }
  };

  // Close when focus leaves the field and its list.
  const onBlur = (e: React.FocusEvent) => {
    if (wrap.current?.contains(e.relatedTarget as Node)) return;
    setOpen(false);
    setTyping(false);
  };

  const groupTitle: Record<Option['group'], string | null> = { here: null, recent: t.place.recent, saved: t.place.saved, suggest: t.place.suggestions };
  const activeId = open && active >= 0 && options[active] ? `${uid}-${options[active]!.key}` : undefined;
  const status = state === 'loading' ? t.states.loading : state === 'error' ? t.place.searchFailed : state === 'done' && !suggest.length && typing && text.trim().length >= 2 ? t.place.noMatches(text.trim()) : '';

  return (
    <div className="field" ref={wrap} onBlur={onBlur}>
      <div className="field-box">
        <div className="field-text">
          <label className="field-label" htmlFor={inputId}>{label}</label>
          <input
            ref={input} id={inputId} type="text" role="combobox" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
            aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={activeId}
            placeholder={placeholder} value={text} autoFocus={autoFocus} disabled={locating}
            onChange={e => { setText(e.target.value); setTyping(true); setOpen(true); setActive(-1); }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={onKey}
          />
        </div>
      </div>
      {(text || value) && !locating && (
        <button type="button" className="field-clear" aria-label={`${t.place.clear}: ${label}`} onClick={() => { setText(''); setTyping(true); onChange(null); setOpen(true); input.current?.focus(); }}>
          <Icon.close size={18} />
        </button>
      )}
      <div className="sr-only" aria-live="polite">{open ? status : ''}</div>
      {open && (options.length > 0 || status) && (
        <div className="combo-list">
          <ul id={listId} role="listbox" aria-label={label}>
            {options.map((o, i) => {
              const first = i === 0 || options[i - 1]!.group !== o.group;
              const title = groupTitle[o.group];
              return (
                <li key={o.key} role="presentation">
                  {first && title && <div className="combo-group" role="presentation">{title}</div>}
                  <div
                    id={`${uid}-${o.key}`} role="option" aria-selected={i === active} className="combo-option" tabIndex={-1}
                    onMouseDown={e => e.preventDefault()} onClick={() => void choose(o)} onMouseEnter={() => setActive(i)}
                  >
                    <span className="opt-icon">{o.group === 'here' ? <Icon.locate size={18} /> : o.group === 'recent' ? <Icon.clock size={18} /> : o.group === 'saved' ? <Icon.star size={18} /> : kindIcon(o.place!)}</span>
                    <span><span className={o.group === 'here' ? 'strong' : undefined} style={o.group === 'here' ? { color: 'var(--action)' } : undefined}>{o.label}</span>{o.sub && <span className="caption" style={{ display: 'block' }}>{o.sub}</span>}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          {status && <p className="combo-msg" aria-hidden="true">{status}</p>}
        </div>
      )}
    </div>
  );
}
