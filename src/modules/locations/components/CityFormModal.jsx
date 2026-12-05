import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Modal, FieldError } from '@shared/ui';
import { notifySuccess, notifyError } from '@shared/services/toast.service';
import { useFormErrors } from '@shared/hooks/useFormErrors';
import { locationsApi } from '@modules/locations/api/locations.api';
import { PriceInput, parsePriceDraft, formatPrice } from './LocationControls';
import { SabilTestButton } from './SabilTestButton';

const empty = { name_ar: '', name_en: '', sabil_city: '', shipping_price: '', is_active: true, areas: '' };

/**
 * Add / edit a city. On add, its areas can be pasted at once (one per line).
 * `darbCities`: Darb's city names for the autocomplete (empty when the integration is off).
 */
export function CityFormModal({ open, city, defaultPrice, darbCities = [], onClose, onSaved }) {
  const [form, setForm] = useState(empty);
  const [nameError, setNameError] = useState('');
  const [priceError, setPriceError] = useState('');
  const { formError, clearErrors, applyApiError, getFieldError } = useFormErrors();

  useEffect(() => {
    if (!open) return;
    setForm(
      city
        ? {
            name_ar: city.name_ar || '',
            name_en: city.name_en || '',
            sabil_city: city.sabil_city || '',
            shipping_price: formatPrice(city.shipping_price),
            is_active: Boolean(city.is_active),
            areas: '',
          }
        : empty
    );
    setNameError('');
    setPriceError('');
    clearErrors();
  }, [open, city, clearErrors]);

  const save = useMutation({
    mutationFn: (payload) =>
      city ? locationsApi.updateCity(city.id, payload) : locationsApi.createCity(payload),
    onSuccess: (res) => {
      notifySuccess(res);
      onSaved?.(res?.data);
      onClose();
    },
    onError: (err) => {
      applyApiError(err);
      notifyError(err);
    },
  });

  const submit = (e) => {
    e.preventDefault();
    const name = form.name_ar.trim();
    if (!name) {
      setNameError('اسم المدينة مطلوب');
      document.getElementById('city-name-ar')?.focus();
      return;
    }
    const price = parsePriceDraft(form.shipping_price);
    if (price === undefined) {
      setPriceError('أدخل سعراً صحيحاً (0 أو أكثر)، أو اتركه فارغاً');
      document.getElementById('city-price')?.focus();
      return;
    }
    const payload = {
      name_ar: name,
      name_en: form.name_en.trim() || null,
      sabil_city: form.sabil_city.trim() || null,
      shipping_price: price,
      is_active: form.is_active,
    };
    if (!city && form.areas.trim()) payload.areas = form.areas;
    save.mutate(payload);
  };

  const saving = save.isPending;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={city ? `تعديل المدينة «${city.name_ar}»` : 'إضافة مدينة'}
      alert={formError}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="city-name-ar" className="block text-sm font-medium mb-1">
            اسم المدينة <span className="text-red-500">*</span>
          </label>
          <input
            id="city-name-ar"
            className={`input ${nameError || getFieldError('name_ar') ? 'border-red-400' : ''}`}
            placeholder="مثال: الزاوية"
            value={form.name_ar}
            maxLength={100}
            onChange={(e) => {
              set({ name_ar: e.target.value });
              if (e.target.value.trim()) setNameError('');
            }}
          />
          <p className="text-xs text-gray-400 mt-1">هذا الاسم يراه العميل في صفحة إتمام الطلب.</p>
          <FieldError message={nameError || getFieldError('name_ar')} />
        </div>

        <div>
          <label htmlFor="city-name-en" className="block text-sm font-medium mb-1">
            الاسم بالإنجليزية <span className="text-gray-400 font-normal">(اختياري)</span>
          </label>
          <input
            id="city-name-en"
            className="input"
            dir="ltr"
            placeholder="Zawiya"
            value={form.name_en}
            maxLength={100}
            onChange={(e) => set({ name_en: e.target.value })}
          />
          <FieldError message={getFieldError('name_en')} />
        </div>

        <div>
          <label htmlFor="city-price" className="block text-sm font-medium mb-1">سعر التوصيل</label>
          <PriceInput
            id="city-price"
            className="w-full"
            value={form.shipping_price}
            placeholder={defaultPrice != null ? `${defaultPrice} (الافتراضي)` : ''}
            invalid={Boolean(priceError || getFieldError('shipping_price'))}
            onChange={(v) => {
              set({ shipping_price: v });
              setPriceError('');
            }}
          />
          <p className="text-xs text-gray-400 mt-1">
            اتركه فارغاً ليُحتسب الحد الأدنى للتوصيل من الإعدادات{defaultPrice != null ? ` (${defaultPrice} د.ل)` : ''}.
            يمكن تحديد سعر مختلف لمنطقة بعينها من «المناطق».
          </p>
          <FieldError message={priceError || getFieldError('shipping_price')} />
        </div>

        <div>
          <label htmlFor="city-sabil" className="block text-sm font-medium mb-1">
            الاسم في درب السبيل <span className="text-gray-400 font-normal">(اختياري)</span>
          </label>
          <div className="flex gap-2">
            <input
              id="city-sabil"
              className="input flex-1"
              list="darb-city-names"
              placeholder={form.name_ar.trim() || 'كما يكتبه درب السبيل'}
              value={form.sabil_city}
              maxLength={100}
              onChange={(e) => set({ sabil_city: e.target.value })}
            />
            <SabilTestButton city={form.sabil_city.trim() || form.name_ar.trim()} />
          </div>
          {darbCities.length > 0 && (
            <datalist id="darb-city-names">
              {darbCities.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          )}
          <p className="text-xs text-gray-400 mt-1">
            يُرسل هذا الاسم لشركة التوصيل بدل اسم المدينة. اتركه فارغاً لإرسال اسم المدينة كما هو.
          </p>
          <FieldError message={getFieldError('sabil_city')} />
        </div>

        {!city && (
          <div>
            <label htmlFor="city-areas" className="block text-sm font-medium mb-1">
              المناطق <span className="text-gray-400 font-normal">(اختياري — منطقة في كل سطر)</span>
            </label>
            <textarea
              id="city-areas"
              className="input min-h-[7rem]"
              placeholder={'وسط المدينة\nالحي الصناعي\n...'}
              value={form.areas}
              onChange={(e) => set({ areas: e.target.value })}
            />
            <p className="text-xs text-gray-400 mt-1">يمكنك إضافة مناطق لاحقاً أيضاً. الأسماء المكررة تُتجاهل.</p>
          </div>
        )}

        <div>
          <label htmlFor="city-status" className="block text-sm font-medium mb-1">الحالة</label>
          <select
            id="city-status"
            className="input"
            value={form.is_active ? '1' : '0'}
            onChange={(e) => set({ is_active: e.target.value === '1' })}
          >
            <option value="1">متاح — تظهر في صفحة الطلب</option>
            <option value="0">معطّل — لا تظهر للعملاء</option>
          </select>
        </div>

        <button type="submit" className="btn-primary w-full" disabled={saving}>
          {saving ? 'جاري الحفظ...' : 'حفظ'}
        </button>
      </form>
    </Modal>
  );
}
