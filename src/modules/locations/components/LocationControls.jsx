import { ChevronUp, ChevronDown, Link2, Link2Off } from 'lucide-react';

/** Same switch the brands page uses: «متاح» / «معطّل». */
export function StatusToggle({ active, onToggle, busy, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(active)}
      aria-label={label}
      disabled={busy}
      onClick={onToggle}
      title={active ? 'اضغط لتعطيله وإخفائه من المتجر' : 'اضغط لتفعيله وإظهاره في المتجر'}
      className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium transition disabled:opacity-50 ${
        active
          ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
          : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
      }`}
    >
      <span className={`relative h-4 w-7 rounded-full transition ${active ? 'bg-green-600' : 'bg-gray-300 dark:bg-gray-500'}`}>
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${active ? 'start-3.5' : 'start-0.5'}`} />
      </span>
      {active ? 'متاح' : 'معطّل'}
    </button>
  );
}

/** Price field with the «د.ل» suffix, as on the old shipping-prices tab. */
export function PriceInput({ value, onChange, onEnter, placeholder, dirty, invalid, id, label, className = 'w-28' }) {
  return (
    <div className="relative">
      <input
        id={id}
        aria-label={label}
        className={`input ${className} text-center pl-10 ${
          invalid ? 'border-red-400' : dirty ? 'border-amber-400 ring-1 ring-amber-200' : ''
        }`}
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
      />
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">د.ل</span>
    </div>
  );
}

export function MoveButtons({ onUp, onDown, disabledUp, disabledDown, name }) {
  const cls =
    'p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div className="flex flex-col">
      <button type="button" className={cls} onClick={onUp} disabled={disabledUp} aria-label={`نقل ${name} للأعلى`}>
        <ChevronUp size={14} />
      </button>
      <button type="button" className={cls} onClick={onDown} disabled={disabledDown} aria-label={`نقل ${name} للأسفل`}>
        <ChevronDown size={14} />
      </button>
    </div>
  );
}

/** Darb Al-Sabil mapping state of a city or an area. */
export function SabilBadge({ mapped, name, unmappedAreas = 0 }) {
  if (mapped && !unmappedAreas) {
    return (
      <span className="badge bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 inline-flex items-center gap-1 max-w-full">
        <Link2 size={12} className="shrink-0" />
        <span className="truncate">{name}</span>
      </span>
    );
  }
  return (
    <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 inline-flex items-center gap-1">
      <Link2Off size={12} className="shrink-0" />
      {mapped ? `${unmappedAreas} منطقة غير مربوطة` : 'غير مربوطة'}
    </span>
  );
}

/** "12" → 12, "" → null, anything else → undefined (invalid). */
export function parsePriceDraft(value) {
  const v = String(value ?? '').trim();
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}

export const formatPrice = (n) => (n == null ? '' : String(Number(n)));

/** Same normalization as the server: «أبو سليم» = «ابو سليم», «مصراتة» = «مصراته». */
export const nameKey = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
