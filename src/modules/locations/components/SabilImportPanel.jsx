import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { LoadingSpinner } from '@shared/ui';
import { notifySuccess, notifyError } from '@shared/services/toast.service';
import { parseApiError } from '@shared/utils/apiMessage.js';
import { locationsApi } from '@modules/locations/api/locations.api';
import { nameKey } from './LocationControls';

/**
 * Darb Al-Sabil areas of this city that the store does not have yet: tick and add.
 * Added areas carry Darb's spelling as their Darb name, so they are mapped from the start.
 */
export function SabilImportPanel({ cityId, cityName, areas, onAdded, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    locationsApi
      .sabilSuggestions(cityId)
      .then((res) => alive && setData(res?.data || null))
      .catch((err) => alive && setError(parseApiError(err).message));
    return () => {
      alive = false;
    };
  }, [cityId]);

  // Darb names already in the store (by name or by Darb name), compared like the server does
  const missing = useMemo(() => {
    const have = new Set();
    for (const a of areas) {
      have.add(nameKey(a.name_ar));
      if (a.sabil_area) have.add(nameKey(a.sabil_area));
    }
    return (data?.darb_areas || []).filter((n) => !have.has(nameKey(n)));
  }, [data, areas]);

  useEffect(() => setPicked(new Set(missing)), [missing]);

  const toggle = (n) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  const add = async () => {
    if (!picked.size) return;
    setBusy(true);
    try {
      const names = missing.filter((n) => picked.has(n));
      const res = await locationsApi.bulkCreateAreas(cityId, names, { sabilNames: true });
      notifySuccess(res);
      onAdded?.();
      onClose();
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-medium text-sm">استيراد مناطق {cityName} من درب السبيل</h3>
          {data && (
            <p className="text-xs text-gray-500 mt-0.5">
              {data.darb_city
                ? `في درب: «${data.darb_city}» — ${data.darb_areas.length} منطقة، منها ${missing.length} غير موجودة في المتجر`
                : 'لم تُعثر على هذه المدينة في قائمة درب السبيل — اضبط اسمها في درب من «تعديل المدينة» أولاً'}
            </p>
          )}
        </div>
        <button type="button" className="text-xs text-gray-500 hover:underline shrink-0" onClick={onClose}>
          إغلاق
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : !data ? (
        <LoadingSpinner />
      ) : missing.length === 0 ? (
        data.darb_city && <p className="text-sm text-green-700 dark:text-green-400">كل مناطق درب السبيل لهذه المدينة موجودة في المتجر.</p>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500">{picked.size} محددة</span>
            <div className="flex gap-3">
              <button type="button" className="text-primary-700 dark:text-primary-300 hover:underline" onClick={() => setPicked(new Set(missing))}>
                تحديد الكل
              </button>
              <button type="button" className="text-primary-700 dark:text-primary-300 hover:underline" onClick={() => setPicked(new Set())}>
                إلغاء التحديد
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-64 overflow-y-auto">
            {missing.map((n) => (
              <label
                key={n}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-sm cursor-pointer ${
                  picked.has(n)
                    ? 'border-primary-300 bg-primary-50 dark:bg-primary-900/20 dark:border-primary-700'
                    : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                <input type="checkbox" checked={picked.has(n)} onChange={() => toggle(n)} />
                <span className="truncate">{n}</span>
              </label>
            ))}
          </div>
          <button type="button" className="btn-primary w-full text-sm" disabled={!picked.size || busy} onClick={add}>
            <Download size={16} /> {busy ? 'جاري الإضافة...' : `إضافة ${picked.size} منطقة`}
          </button>
          <p className="text-xs text-gray-400">تُضاف بأسمائها كما في درب السبيل ومربوطة به مباشرة، وتأخذ سعر المدينة. يمكنك تعديل الاسم المعروض لاحقاً.</p>
        </>
      )}
    </div>
  );
}
