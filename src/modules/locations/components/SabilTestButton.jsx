import { useState } from 'react';
import { CircleCheck, CircleX, Truck } from 'lucide-react';
import { parseApiError } from '@shared/utils/apiMessage.js';
import { locationsApi } from '@modules/locations/api/locations.api';

/**
 * Asks Darb Al-Sabil to price this destination (nothing is created) and shows whether it
 * accepts the names. Disabled when there is nothing to test.
 */
export function SabilTestButton({ city, area, compact = false }) {
  const [state, setState] = useState(null); // { ok, message }
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (!city) return;
    setBusy(true);
    setState(null);
    try {
      const res = await locationsApi.sabilValidate(city, area || undefined);
      const d = res?.data || {};
      setState({
        ok: Boolean(d.ok),
        message: d.ok
          ? d.shipping_amount != null
            ? `مقبول — توصيل ${d.shipping_amount} د.ل`
            : 'مقبول'
          : d.message || 'مرفوض',
      });
    } catch (err) {
      setState({ ok: false, message: parseApiError(err).message || 'تعذّر الاختبار' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={compact ? 'inline-flex items-center gap-1.5' : 'flex flex-col items-start gap-1'}>
      <button
        type="button"
        className="btn-secondary text-sm px-3 py-2 inline-flex items-center gap-1.5 whitespace-nowrap"
        onClick={run}
        disabled={!city || busy}
        title="اختبار الاسم مع درب السبيل"
      >
        <Truck size={14} />
        {busy ? '...' : 'اختبار'}
      </button>
      {state && (
        <span
          role="status"
          className={`text-xs inline-flex items-center gap-1 ${state.ok ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}
        >
          {state.ok ? <CircleCheck size={13} /> : <CircleX size={13} />}
          {state.message}
        </span>
      )}
    </div>
  );
}
