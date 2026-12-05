import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Check, Sparkles, ListPlus, Wand2, Download } from 'lucide-react';
import { Modal, LoadingSpinner, EmptyState, FieldError } from '@shared/ui';
import { notifySuccess, notifyError } from '@shared/services/toast.service';
import { parseApiError } from '@shared/utils/apiMessage.js';
import { useConfirm } from '@shared/hooks/useConfirm';
import { locationsApi } from '@modules/locations/api/locations.api';
import { StatusToggle, PriceInput, MoveButtons, parsePriceDraft, formatPrice } from './LocationControls';
import { SabilTestButton } from './SabilTestButton';
import { SabilImportPanel } from './SabilImportPanel';

const draftOf = (a) => ({
  name_ar: a.name_ar || '',
  sabil_area: a.sabil_area || '',
  shipping_price: formatPrice(a.shipping_price),
});

const changesOf = (a, d) => {
  const out = {};
  if (d.name_ar.trim() !== (a.name_ar || '')) out.name_ar = d.name_ar.trim();
  if (d.sabil_area.trim() !== (a.sabil_area || '')) out.sabil_area = d.sabil_area.trim() || null;
  const price = parsePriceDraft(d.shipping_price);
  if (price !== undefined && price !== (a.shipping_price ?? null)) out.shipping_price = price;
  return out;
};

/**
 * Areas of one city: add (one or many), rename, Darb name, own price, enable/disable, order.
 * Nothing is ever deleted — a disabled area disappears from checkout, old orders keep it.
 */
export function AreasModal({ open, city, onClose, onChanged, sabilAvailable, onAutoMatch }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [drafts, setDrafts] = useState({});
  const [rowError, setRowError] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [newName, setNewName] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [addError, setAddError] = useState('');
  const [suggest, setSuggest] = useState(null); // response of /sabil-suggestions
  const [suggestError, setSuggestError] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  const cityId = city?.id;
  const key = ['locations', 'areas', cityId];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => locationsApi.listAreas(cityId),
    enabled: open && Boolean(cityId),
  });
  const areas = useMemo(() => data?.data || [], [data]);

  useEffect(() => {
    setDrafts(Object.fromEntries(areas.map((a) => [a.id, draftOf(a)])));
    setRowError({});
  }, [areas]);

  useEffect(() => {
    if (!open) {
      setSuggest(null);
      setSuggestError('');
      setNewName('');
      setBulkText('');
      setBulkOpen(false);
      setAddError('');
      setImportOpen(false);
    }
  }, [open]);

  const changed = () => {
    queryClient.invalidateQueries({ queryKey: key });
    onChanged?.();
  };

  const dirtyIds = areas.filter((a) => drafts[a.id] && Object.keys(changesOf(a, drafts[a.id])).length).map((a) => a.id);
  const cityPrice = city?.shipping_price ?? city?.effective_shipping_price;
  const darbCity = city?.sabil_city || city?.name_ar || '';

  const saveRow = async (area) => {
    const d = drafts[area.id];
    if (!d.name_ar.trim()) {
      setRowError((e) => ({ ...e, [area.id]: 'اسم المنطقة مطلوب' }));
      return;
    }
    if (parsePriceDraft(d.shipping_price) === undefined) {
      setRowError((e) => ({ ...e, [area.id]: 'السعر غير صالح — اتركه فارغاً لسعر المدينة' }));
      return;
    }
    const patch = changesOf(area, d);
    if (!Object.keys(patch).length) return;
    setSavingId(area.id);
    try {
      const res = await locationsApi.updateArea(area.id, patch);
      setRowError((e) => ({ ...e, [area.id]: '' }));
      notifySuccess(res);
      changed();
    } catch (err) {
      setRowError((e) => ({ ...e, [area.id]: parseApiError(err).message }));
      notifyError(err);
    } finally {
      setSavingId(null);
    }
  };

  const saveAll = async () => {
    for (const id of dirtyIds) {
      // eslint-disable-next-line no-await-in-loop
      await saveRow(areas.find((a) => a.id === id));
    }
  };

  const toggle = useMutation({
    mutationFn: (area) => locationsApi.updateArea(area.id, { is_active: !area.is_active }),
    onSuccess: (res) => {
      notifySuccess(res);
      changed();
    },
    onError: notifyError,
  });

  const handleToggle = async (area) => {
    if (area.is_active) {
      const ok = await confirm({
        title: 'تعطيل المنطقة',
        message: `لن تظهر «${area.name_ar}» في صفحة إتمام الطلب ونقطة البيع. الطلبات السابقة (${area.orders_count}) لا تتأثر، ويمكنك تفعيلها لاحقاً.`,
        confirmText: 'تعطيل',
        variant: 'danger',
      });
      if (!ok) return;
    }
    toggle.mutate(area);
  };

  const reorder = useMutation({
    mutationFn: (ids) => locationsApi.reorderAreas(cityId, ids),
    onSuccess: changed,
    onError: notifyError,
  });
  const move = (index, delta) => {
    const ids = areas.map((a) => a.id);
    const j = index + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    reorder.mutate(ids);
  };

  const add = useMutation({
    mutationFn: () =>
      bulkOpen ? locationsApi.bulkCreateAreas(cityId, bulkText) : locationsApi.createArea(cityId, { name_ar: newName.trim() }),
    onSuccess: (res) => {
      notifySuccess(res);
      setNewName('');
      setBulkText('');
      setAddError('');
      changed();
    },
    onError: (err) => {
      setAddError(parseApiError(err).message);
      notifyError(err);
    },
  });

  const submitAdd = (e) => {
    e.preventDefault();
    if (bulkOpen ? !bulkText.trim() : !newName.trim()) {
      setAddError(bulkOpen ? 'أدخل منطقة واحدة على الأقل' : 'اكتب اسم المنطقة');
      return;
    }
    add.mutate();
  };

  const loadSuggestions = async () => {
    setSuggestError('');
    try {
      const res = await locationsApi.sabilSuggestions(cityId);
      setSuggest(res?.data || null);
    } catch (err) {
      setSuggestError(parseApiError(err).message);
    }
  };
  const suggestionFor = (areaId) => suggest?.areas?.find((s) => s.id === areaId);

  const setDraft = (id, patch) => setDrafts((all) => ({ ...all, [id]: { ...all[id], ...patch } }));

  return (
    <Modal open={open} onClose={onClose} size="xl" title={city ? `مناطق ${city.name_ar}` : 'المناطق'}>
      <div className="space-y-4">
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
          سعر المنطقة الفارغ = سعر المدينة ({cityPrice != null ? `${cityPrice} د.ل` : 'الافتراضي'}). «الاسم في درب السبيل»
          يُرسل لشركة التوصيل بدل اسم المنطقة؛ اتركه فارغاً لإرسال الاسم كما هو.
        </p>

        <form onSubmit={submitAdd} className="card p-3 space-y-2" noValidate>
          <div className="flex flex-col sm:flex-row gap-2">
            {bulkOpen ? (
              <textarea
                aria-label="أسماء المناطق، منطقة في كل سطر"
                className="input flex-1 min-h-[6rem]"
                placeholder={'منطقة في كل سطر\nالحي الأول\nالحي الثاني'}
                value={bulkText}
                onChange={(e) => {
                  setBulkText(e.target.value);
                  setAddError('');
                }}
              />
            ) : (
              <input
                aria-label="اسم المنطقة الجديدة"
                className="input flex-1"
                placeholder="اسم منطقة جديدة"
                maxLength={100}
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setAddError('');
                }}
              />
            )}
            <div className="flex gap-2 sm:items-start">
              <button type="submit" className="btn-primary text-sm flex-1" disabled={add.isPending}>
                <Plus size={16} /> {add.isPending ? '...' : 'إضافة'}
              </button>
              <button
                type="button"
                className="btn-secondary text-sm flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                onClick={() => {
                  setBulkOpen((v) => !v);
                  setAddError('');
                }}
              >
                <ListPlus size={16} /> {bulkOpen ? 'منطقة واحدة' : 'عدة مناطق'}
              </button>
            </div>
          </div>
          <FieldError message={addError} />
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-gray-500">
            {areas.length} منطقة · {areas.filter((a) => a.is_active).length} متاحة
          </p>
          <div className="flex flex-wrap gap-2">
            {sabilAvailable && (
              <button
                type="button"
                className="btn-secondary text-sm inline-flex items-center gap-1.5"
                onClick={() => setImportOpen((v) => !v)}
                aria-expanded={importOpen}
              >
                <Download size={15} /> استيراد من درب السبيل
              </button>
            )}
            {sabilAvailable && onAutoMatch && (
              <button
                type="button"
                className="btn-secondary text-sm inline-flex items-center gap-1.5"
                onClick={() => {
                  onClose();
                  onAutoMatch(cityId);
                }}
              >
                <Wand2 size={15} /> مطابقة تلقائية
              </button>
            )}
            {sabilAvailable && (
              <button type="button" className="btn-secondary text-sm inline-flex items-center gap-1.5" onClick={loadSuggestions}>
                <Sparkles size={15} /> اقتراحات درب السبيل
              </button>
            )}
            {dirtyIds.length > 0 && (
              <button type="button" className="btn-primary text-sm" onClick={saveAll} disabled={savingId != null}>
                <Save size={15} /> حفظ الكل ({dirtyIds.length})
              </button>
            )}
          </div>
        </div>

        {importOpen && (
          <SabilImportPanel
            cityId={cityId}
            cityName={city?.name_ar}
            areas={areas}
            onAdded={changed}
            onClose={() => setImportOpen(false)}
          />
        )}

        {suggestError && <p className="text-sm text-red-600">{suggestError}</p>}
        {suggest && (
          <div className="card p-3 text-sm space-y-1">
            {suggest.darb_city ? (
              <p>
                المدينة في درب السبيل: <strong>{suggest.darb_city}</strong>
                {!suggest.darb_city_found && ' (اقتراح — احفظه من «تعديل المدينة» إن كان صحيحاً)'}
              </p>
            ) : (
              <p className="text-amber-700 dark:text-amber-400">
                لم تُعثر على مدينة مطابقة في قائمة درب السبيل{suggest.city_suggestions?.length ? `؛ أقرب الأسماء: ${suggest.city_suggestions.join('، ')}` : ''}.
              </p>
            )}
            <p className="text-xs text-gray-500">الاقتراحات تظهر تحت كل منطقة — اضغط على الاقتراح لاستخدامه ثم احفظ.</p>
          </div>
        )}
        {suggest?.darb_areas?.length > 0 && (
          <datalist id="darb-area-names">
            {suggest.darb_areas.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        )}

        {isLoading ? (
          <LoadingSpinner />
        ) : !areas.length ? (
          <EmptyState message="لا توجد مناطق لهذه المدينة بعد — أضف منطقة أعلاه" />
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700 border border-gray-100 dark:border-gray-700 rounded-xl">
            {areas.map((a, i) => {
              const d = drafts[a.id] || draftOf(a);
              const dirty = dirtyIds.includes(a.id);
              const s = suggestionFor(a.id);
              return (
                <li key={a.id} className={`p-3 ${dirty ? 'bg-amber-50/60 dark:bg-amber-900/10' : ''} ${a.is_active ? '' : 'opacity-70'}`}>
                  <div className="flex items-start gap-2">
                    <MoveButtons
                      name={a.name_ar}
                      onUp={() => move(i, -1)}
                      onDown={() => move(i, 1)}
                      disabledUp={i === 0 || reorder.isPending}
                      disabledDown={i === areas.length - 1 || reorder.isPending}
                    />
                    <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2">
                      <div>
                        <label htmlFor={`area-name-${a.id}`} className="block text-xs text-gray-500 mb-0.5">المنطقة</label>
                        <input
                          id={`area-name-${a.id}`}
                          className="input"
                          maxLength={100}
                          value={d.name_ar}
                          onChange={(e) => setDraft(a.id, { name_ar: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), saveRow(a))}
                        />
                      </div>
                      <div>
                        <label htmlFor={`area-sabil-${a.id}`} className="block text-xs text-gray-500 mb-0.5">الاسم في درب السبيل</label>
                        <input
                          id={`area-sabil-${a.id}`}
                          className="input"
                          list="darb-area-names"
                          maxLength={100}
                          placeholder={d.name_ar}
                          value={d.sabil_area}
                          onChange={(e) => setDraft(a.id, { sabil_area: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), saveRow(a))}
                        />
                        {s && !s.found && s.suggestions?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {s.suggestions.slice(0, 3).map((n) => (
                              <button
                                key={n}
                                type="button"
                                className="badge bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 hover:bg-blue-100"
                                onClick={() => setDraft(a.id, { sabil_area: n })}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        )}
                        {s && s.found && <p className="text-xs text-green-700 dark:text-green-400 mt-1">موجود في قائمة درب السبيل</p>}
                        {s && !s.found && !s.suggestions?.length && (
                          <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">لا يوجد اسم قريب في درب السبيل</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor={`area-price-${a.id}`} className="block text-xs text-gray-500 mb-0.5">سعر خاص</label>
                        <PriceInput
                          id={`area-price-${a.id}`}
                          value={d.shipping_price}
                          placeholder={cityPrice != null ? String(cityPrice) : ''}
                          dirty={dirty && d.shipping_price !== formatPrice(a.shipping_price)}
                          onChange={(v) => setDraft(a.id, { shipping_price: v })}
                          onEnter={() => saveRow(a)}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2 ps-9">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <StatusToggle
                        active={a.is_active}
                        busy={toggle.isPending}
                        label={`${a.name_ar}: ${a.is_active ? 'متاحة' : 'معطّلة'}`}
                        onToggle={() => handleToggle(a)}
                      />
                      <span>{a.orders_count} طلب</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {sabilAvailable && (
                        <SabilTestButton compact city={darbCity} area={d.sabil_area.trim() || d.name_ar.trim()} />
                      )}
                      <button
                        type="button"
                        className={`text-sm px-3 py-2 rounded-lg inline-flex items-center gap-1.5 transition ${dirty ? 'btn-primary' : 'btn-secondary opacity-60'}`}
                        disabled={!dirty || savingId === a.id}
                        onClick={() => saveRow(a)}
                      >
                        {savingId === a.id ? '...' : dirty ? <><Save size={14} /> حفظ</> : <><Check size={14} /> تم</>}
                      </button>
                    </div>
                  </div>
                  <FieldError message={rowError[a.id]} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
