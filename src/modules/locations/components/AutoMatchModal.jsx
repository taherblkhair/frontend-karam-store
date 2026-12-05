import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Wand2, CircleCheck, CircleAlert, MapPin } from 'lucide-react';
import { Modal, LoadingSpinner } from '@shared/ui';
import { notifySuccess, notifyError } from '@shared/services/toast.service';
import { parseApiError } from '@shared/utils/apiMessage.js';
import { locationsApi } from '@modules/locations/api/locations.api';

function Stat({ label, value, tone = 'gray' }) {
  const tones = {
    green: 'bg-green-50 text-green-800 dark:bg-green-900/20 dark:text-green-300',
    blue: 'bg-blue-50 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300',
    amber: 'bg-amber-50 text-amber-800 dark:bg-amber-900/20 dark:text-amber-300',
    gray: 'bg-gray-50 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  };
  return (
    <div className={`rounded-xl p-3 ${tones[tone]}`}>
      <div className="text-xl font-bold">{value}</div>
      <div className="text-xs">{label}</div>
    </div>
  );
}

/**
 * Matches every active city/area (or one city) to Darb's names: preview first, then apply.
 * Only sure matches are written; the rest is listed for review with Darb's closest names.
 */
export function AutoMatchModal({ open, cityId = null, title, onClose, onApplied, onOpenCity }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');

  const load = useMutation({
    mutationFn: () => locationsApi.sabilAutoMatch({ city_id: cityId, apply: false }),
    onSuccess: (res) => setPreview(res?.data || null),
    onError: (err) => setError(parseApiError(err).message),
  });

  const apply = useMutation({
    mutationFn: () => locationsApi.sabilAutoMatch({ city_id: cityId, apply: true }),
    onSuccess: (res) => {
      notifySuccess(res);
      onApplied?.();
      load.mutate();
    },
    onError: notifyError,
  });

  useEffect(() => {
    if (open) {
      setPreview(null);
      setError('');
      load.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cityId]);

  const t = preview?.totals;
  const changes = t ? t.cities_to_set + t.areas_to_set : 0;
  const withChanges = (preview?.cities || []).filter((c) => c.city_change || c.areas_set.length);
  const withReview = (preview?.cities || []).filter((c) => !c.city_ok || c.needs_review.length);

  return (
    <Modal open={open} onClose={() => !apply.isPending && onClose()} size="lg" title={title || 'مطابقة تلقائية مع درب السبيل'}>
      <div className="space-y-4">
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
          تُربط فقط المطابقات المؤكدة: نفس الاسم، أو نفس الاسم بكتابة مختلفة (مثل «ابو سليم» ← «أبو سليم»)، ويُحفظ بكتابة
          درب السبيل. الأسماء غير الموجودة في درب لا تُخمَّن — تظهر أدناه لتختار لها أقرب منطقة يدوياً.
        </p>

        {error ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : !preview ? (
          <LoadingSpinner />
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Stat tone="blue" label="مدن ستُربط" value={t.cities_to_set} />
              <Stat tone="blue" label="مناطق ستُربط" value={t.areas_to_set} />
              <Stat tone="green" label="مناطق مربوطة مسبقاً" value={t.areas_ok} />
              <Stat tone="amber" label="تحتاج مراجعة" value={t.areas_need_review + t.cities_not_found} />
            </div>

            <button
              type="button"
              className="btn-primary w-full"
              disabled={!changes || apply.isPending}
              onClick={() => apply.mutate()}
            >
              <Wand2 size={16} />
              {apply.isPending ? 'جاري الربط...' : changes ? `ربط ${changes} اسماً الآن` : 'لا توجد مطابقات جديدة'}
            </button>

            {withChanges.length > 0 && (
              <details className="card p-3" open={withChanges.length <= 3}>
                <summary className="cursor-pointer font-medium text-sm inline-flex items-center gap-1.5">
                  <CircleCheck size={15} className="text-green-600" /> ما سيُربط ({changes})
                </summary>
                <ul className="mt-2 space-y-2 text-sm">
                  {withChanges.map((c) => (
                    <li key={c.id}>
                      <div className="font-medium">
                        {c.name_ar}
                        {c.city_change && <span className="text-gray-500 font-normal"> ← {c.city_change.to}</span>}
                      </div>
                      {c.areas_set.length > 0 && (
                        <div className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                          {c.areas_set.map((a) => (a.to === a.name_ar ? a.name_ar : `${a.name_ar} ← ${a.to}`)).join('، ')}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {withReview.length > 0 && (
              <details className="card p-3" open={Boolean(cityId)}>
                <summary className="cursor-pointer font-medium text-sm inline-flex items-center gap-1.5">
                  <CircleAlert size={15} className="text-amber-600" /> تحتاج مراجعة يدوية
                </summary>
                <ul className="mt-2 space-y-3 text-sm">
                  {withReview.map((c) => (
                    <li key={c.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{c.name_ar}</span>
                        {onOpenCity && (
                          <button
                            type="button"
                            className="text-xs text-primary-700 dark:text-primary-300 hover:underline inline-flex items-center gap-1"
                            onClick={() => onOpenCity(c.id)}
                          >
                            <MapPin size={12} /> فتح المناطق
                          </button>
                        )}
                      </div>
                      {!c.city_ok && (
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                          المدينة غير موجودة في درب السبيل
                          {c.city_suggestions.length ? ` — أقرب الأسماء: ${c.city_suggestions.join('، ')}` : ''}. اضبط اسمها من «تعديل».
                        </p>
                      )}
                      {c.needs_review.length > 0 && (
                        <ul className="text-xs text-gray-600 dark:text-gray-400 space-y-0.5">
                          {c.needs_review.map((a) => (
                            <li key={a.id}>
                              <span className="font-medium text-gray-800 dark:text-gray-200">{a.name_ar}</span>
                              {a.generic
                                ? ' — اسم عام؛ يُرسل اسم المدينة تلقائياً'
                                : a.suggestions.length
                                  ? ` — اقتراحات: ${a.suggestions.join('، ')}`
                                  : ' — لا يوجد اسم قريب في درب'}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {preview.fetched_at && (
              <p className="text-xs text-gray-400">
                قائمة درب السبيل محدَّثة في {new Date(preview.fetched_at).toLocaleString('ar-LY')}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
