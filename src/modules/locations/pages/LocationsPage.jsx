import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit, MapPin, Save, Check, Wand2 } from 'lucide-react';
import { LoadingSpinner, EmptyState } from '@shared/ui';
import { SearchInput } from '@shared/components/ListControls';
import { TableScroll } from '@shared/components/TableScroll';
import { notifySuccess, notifyError } from '@shared/services/toast.service';
import { useConfirm } from '@shared/hooks/useConfirm';
import { locationsApi, LOCATION_QUERY_KEYS } from '@modules/locations/api/locations.api';
import {
  StatusToggle,
  PriceInput,
  MoveButtons,
  SabilBadge,
  parsePriceDraft,
  formatPrice,
} from '@modules/locations/components/LocationControls';
import { CityFormModal } from '@modules/locations/components/CityFormModal';
import { AreasModal } from '@modules/locations/components/AreasModal';
import { AutoMatchModal } from '@modules/locations/components/AutoMatchModal';

const FILTERS = [
  { value: '', label: 'كل المدن' },
  { value: 'active', label: 'المتاحة' },
  { value: 'inactive', label: 'المعطّلة' },
  { value: 'unmapped', label: 'غير مربوطة بدرب السبيل' },
];

/** Same normalization as the server: «أبو سليم» finds «ابو سليم». */
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();

export default function LocationsPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [areasCity, setAreasCity] = useState(null);
  const [matchCityId, setMatchCityId] = useState(undefined); // undefined = closed, null = all cities

  const { data, isLoading } = useQuery({
    queryKey: ['locations', 'cities'],
    queryFn: () => locationsApi.listCities(),
  });
  const cities = useMemo(() => data?.data?.cities || [], [data]);
  const defaultPrice = data?.data?.default_shipping_price ?? null;

  // Darb's names for the autocomplete. Off / failing integration → manual fields still work.
  const { data: dictData, isError: dictError } = useQuery({
    queryKey: ['locations', 'sabil-dictionary'],
    queryFn: () => locationsApi.sabilDictionary(),
    retry: false,
    staleTime: 30 * 60_000,
  });
  const darbCities = useMemo(() => (dictData?.data?.cities || []).map((c) => c.city), [dictData]);
  const sabilAvailable = Boolean(dictData?.data) && !dictError;

  useEffect(() => {
    setDrafts(Object.fromEntries(cities.map((c) => [c.id, formatPrice(c.shipping_price)])));
  }, [cities]);

  const refresh = () => {
    LOCATION_QUERY_KEYS.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
  };

  const visible = useMemo(() => {
    const q = norm(search);
    return cities.filter((c) => {
      if (q && ![c.name_ar, c.name_en, c.sabil_city].some((v) => v && norm(v).includes(q))) return false;
      if (filter === 'active') return c.is_active;
      if (filter === 'inactive') return !c.is_active;
      if (filter === 'unmapped') return c.is_active && (!c.sabil_mapped || c.unmapped_areas_count > 0);
      return true;
    });
  }, [cities, search, filter]);

  const activeCount = cities.filter((c) => c.is_active).length;
  const unmappedCount = cities.filter((c) => c.is_active && (!c.sabil_mapped || c.unmapped_areas_count > 0)).length;
  const isDirty = (c) => (drafts[c.id] ?? '') !== formatPrice(c.shipping_price);
  const dirtyCities = cities.filter(isDirty);

  const savePrice = async (city) => {
    const price = parsePriceDraft(drafts[city.id]);
    if (price === undefined) {
      notifyError({ message: `سعر «${city.name_ar}» غير صالح` });
      return;
    }
    setSavingId(city.id);
    try {
      const res = await locationsApi.updateCity(city.id, { shipping_price: price });
      notifySuccess(res);
      refresh();
    } catch (err) {
      notifyError(err);
    } finally {
      setSavingId(null);
    }
  };

  const saveAll = async () => {
    for (const c of dirtyCities) {
      // eslint-disable-next-line no-await-in-loop
      await savePrice(c);
    }
  };

  const toggle = useMutation({
    mutationFn: (city) => locationsApi.updateCity(city.id, { is_active: !city.is_active }),
    onSuccess: (res) => {
      notifySuccess(res);
      refresh();
    },
    onError: notifyError,
  });

  const handleToggle = async (city) => {
    if (city.is_active) {
      const ok = await confirm({
        title: 'تعطيل المدينة',
        message: `لن تظهر «${city.name_ar}» ولا مناطقها في صفحة إتمام الطلب ونقطة البيع. الطلبات السابقة (${city.orders_count}) وعناوين العملاء لا تتأثر، ويمكنك تفعيلها لاحقاً.`,
        confirmText: 'تعطيل',
        variant: 'danger',
      });
      if (!ok) return;
    }
    toggle.mutate(city);
  };

  const reorder = useMutation({
    mutationFn: locationsApi.reorderCities,
    onSuccess: refresh,
    onError: notifyError,
  });
  // Moving inside the full list (search/filter only hide rows)
  const move = (city, delta) => {
    const ids = cities.map((c) => c.id);
    const i = ids.indexOf(city.id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder.mutate(ids);
  };

  const openForm = (city = null) => {
    setEditing(city);
    setFormOpen(true);
  };

  const canMove = !search && !filter;

  // Plain render helpers (not components): an inner component would remount the input on every key
  const renderPrice = (c) => {
    const dirty = isDirty(c);
    return (
      <div className="flex items-center gap-2">
        <PriceInput
          label={`سعر التوصيل إلى ${c.name_ar}`}
          value={drafts[c.id] ?? ''}
          placeholder={defaultPrice != null ? String(defaultPrice) : ''}
          dirty={dirty}
          onChange={(v) => setDrafts((all) => ({ ...all, [c.id]: v }))}
          onEnter={() => savePrice(c)}
        />
        <button
          type="button"
          className={`text-sm px-3 py-2 rounded-lg inline-flex items-center gap-1.5 transition ${dirty ? 'btn-primary' : 'btn-secondary opacity-60'}`}
          disabled={!dirty || savingId === c.id}
          onClick={() => savePrice(c)}
        >
          {savingId === c.id ? '...' : dirty ? <><Save size={14} /> حفظ</> : <Check size={14} />}
        </button>
      </div>
    );
  };

  const renderAreas = (c) => (
    <button
      type="button"
      onClick={() => setAreasCity(c)}
      className="text-start text-primary-700 dark:text-primary-300 hover:underline"
    >
      <span className="whitespace-nowrap">
        {c.active_areas_count} متاحة{c.areas_count > c.active_areas_count ? ` من ${c.areas_count}` : ''}
      </span>
      {c.area_prices_count > 0 && (
        <span className="block text-xs text-gray-500">{c.area_prices_count} بسعر خاص</span>
      )}
    </button>
  );

  const renderActions = (c) => (
    <div className="flex gap-1 shrink-0">
      <button
        type="button"
        onClick={() => setAreasCity(c)}
        className="text-primary-600 p-2 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg"
        aria-label={`مناطق ${c.name_ar}`}
        title="المناطق"
      >
        <MapPin size={16} />
      </button>
      <button
        type="button"
        onClick={() => openForm(c)}
        className="text-blue-500 p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg"
        aria-label={`تعديل ${c.name_ar}`}
        title="تعديل"
      >
        <Edit size={16} />
      </button>
    </div>
  );

  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">المدن والمناطق</h1>
          {cities.length > 0 && (
            <p className="text-sm text-gray-500 mt-0.5">
              {cities.length} مدينة · {activeCount} متاحة للتوصيل
              {sabilAvailable && unmappedCount > 0 ? ` · ${unmappedCount} تحتاج ربطاً بدرب السبيل` : ''}
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <SearchInput value={search} onChange={setSearch} placeholder="بحث باسم المدينة..." />
          <select
            className="input sm:w-56"
            aria-label="تصفية المدن"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          {sabilAvailable && (
            <button
              type="button"
              onClick={() => setMatchCityId(null)}
              className="btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Wand2 size={18} /> مطابقة مع درب السبيل
            </button>
          )}
          <button type="button" onClick={() => openForm()} className="btn-primary w-full sm:w-auto whitespace-nowrap">
            <Plus size={18} /> إضافة مدينة
          </button>
        </div>
      </div>

      <p className="card p-3 mb-4 text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
        المدن والمناطق «المتاحة» فقط تظهر في صفحة إتمام الطلب ونقطة البيع. سعر المدينة الفارغ = الحد الأدنى للتوصيل من
        الإعدادات{defaultPrice != null ? ` (${defaultPrice} د.ل)` : ''}، والمنطقة بدون سعر خاص تأخذ سعر مدينتها. لا يوجد حذف:
        التعطيل يخفي المكان، والطلبات السابقة تحتفظ بعنوانها كما كان.
        {!sabilAvailable && ' ربط أسماء درب السبيل متاح يدوياً (الاقتراحات تعمل عند تفعيل التكامل على السيرفر).'}
      </p>

      {dirtyCities.length > 0 && (
        <div className="mb-3 flex justify-end">
          <button type="button" className="btn-primary text-sm" onClick={saveAll} disabled={savingId != null}>
            <Save size={16} /> حفظ كل الأسعار ({dirtyCities.length})
          </button>
        </div>
      )}

      {isLoading ? (
        <LoadingSpinner />
      ) : cities.length === 0 ? (
        <EmptyState message="لا توجد مدن — أضف مدينة جديدة" />
      ) : visible.length === 0 ? (
        <EmptyState message="لا توجد مدينة مطابقة" />
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {visible.map((c) => (
              <article key={c.id} className={`card p-3 space-y-2.5 ${c.is_active ? '' : 'opacity-75'}`}>
                <div className="flex items-start gap-2">
                  {canMove && (
                    <MoveButtons
                      name={c.name_ar}
                      onUp={() => move(c, -1)}
                      onDown={() => move(c, 1)}
                      disabledUp={cities[0]?.id === c.id || reorder.isPending}
                      disabledDown={cities[cities.length - 1]?.id === c.id || reorder.isPending}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{c.name_ar}</div>
                    {c.name_en && <div className="text-xs text-gray-500 truncate">{c.name_en}</div>}
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-gray-500">
                      <StatusToggle
                        active={c.is_active}
                        busy={toggle.isPending}
                        label={`${c.name_ar}: ${c.is_active ? 'متاحة' : 'معطّلة'}`}
                        onToggle={() => handleToggle(c)}
                      />
                      <span>{c.orders_count} طلب</span>
                    </div>
                  </div>
                  {renderActions(c)}
                </div>
                {renderPrice(c)}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  {renderAreas(c)}
                  <SabilBadge mapped={c.sabil_mapped} name={c.sabil_city} unmappedAreas={c.unmapped_areas_count} />
                </div>
              </article>
            ))}
          </div>

          <div className="hidden md:block">
            <TableScroll>
              <table className="admin-table">
                <thead>
                  <tr>
                    {canMove && <th className="w-10"><span className="sr-only">الترتيب</span></th>}
                    <th>المدينة</th>
                    <th>سعر التوصيل</th>
                    <th>المناطق</th>
                    <th>درب السبيل</th>
                    <th>الطلبات</th>
                    <th>الحالة</th>
                    <th>الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((c) => (
                    <tr key={c.id} className={c.is_active ? '' : 'opacity-75'}>
                      {canMove && (
                        <td>
                          <MoveButtons
                            name={c.name_ar}
                            onUp={() => move(c, -1)}
                            onDown={() => move(c, 1)}
                            disabledUp={cities[0]?.id === c.id || reorder.isPending}
                            disabledDown={cities[cities.length - 1]?.id === c.id || reorder.isPending}
                          />
                        </td>
                      )}
                      <td className="max-w-[14rem]">
                        <div className="font-medium truncate">{c.name_ar}</div>
                        {c.name_en && <div className="text-xs text-gray-500 truncate">{c.name_en}</div>}
                      </td>
                      <td>
                        {renderPrice(c)}
                      </td>
                      <td>
                        {renderAreas(c)}
                      </td>
                      <td className="max-w-[12rem]">
                        <SabilBadge mapped={c.sabil_mapped} name={c.sabil_city} unmappedAreas={c.unmapped_areas_count} />
                      </td>
                      <td className="whitespace-nowrap">{c.orders_count}</td>
                      <td>
                        <StatusToggle
                          active={c.is_active}
                          busy={toggle.isPending}
                          label={`${c.name_ar}: ${c.is_active ? 'متاحة' : 'معطّلة'}`}
                          onToggle={() => handleToggle(c)}
                        />
                      </td>
                      <td>
                        {renderActions(c)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </div>
          {!canMove && <p className="text-xs text-gray-400 mt-2">أزل البحث والتصفية لتغيير ترتيب المدن.</p>}
        </>
      )}

      <CityFormModal
        open={formOpen}
        city={editing}
        defaultPrice={defaultPrice}
        darbCities={darbCities}
        onClose={() => setFormOpen(false)}
        onSaved={refresh}
      />
      <AreasModal
        open={Boolean(areasCity)}
        city={areasCity ? cities.find((c) => c.id === areasCity.id) || areasCity : null}
        sabilAvailable={sabilAvailable}
        onClose={() => setAreasCity(null)}
        onChanged={refresh}
        onAutoMatch={(id) => setMatchCityId(id)}
      />
      <AutoMatchModal
        open={matchCityId !== undefined}
        cityId={matchCityId}
        title={
          matchCityId
            ? `مطابقة مناطق ${cities.find((c) => c.id === matchCityId)?.name_ar || ''} مع درب السبيل`
            : undefined
        }
        onClose={() => setMatchCityId(undefined)}
        onApplied={() => {
          refresh();
          queryClient.invalidateQueries({ queryKey: ['locations', 'areas'] });
        }}
        onOpenCity={(id) => {
          setMatchCityId(undefined);
          setAreasCity(cities.find((c) => c.id === id) || null);
        }}
      />
    </div>
  );
}
