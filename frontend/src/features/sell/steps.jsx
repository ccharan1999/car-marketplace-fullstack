import { useWatch } from 'react-hook-form';
import { Checkbox, Input, Select, Textarea } from '../../components/common/Field';
import { useBrands, useModels } from '../../hooks/useCatalog';
import { formatPriceShort } from '../../utils/format';

const err = (errors, name) => errors[name]?.message;

export function VehicleFields({ form }) {
  const { register, control, setValue, formState } = form;
  const brands = useBrands() ?? [];
  const brandId = useWatch({ control, name: 'brand_id' });
  const models = useModels(brandId);
  const years = Array.from({ length: new Date().getFullYear() - 1989 }, (_, i) =>
    String(new Date().getFullYear() - i),
  );
  const brandField = register('brand_id');
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Select
        label="Brand"
        required
        placeholder="Select brand"
        options={brands.map((b) => ({ value: String(b.id), label: b.name }))}
        error={err(formState.errors, 'brand_id')}
        {...brandField}
        onChange={(e) => {
          brandField.onChange(e);
          setValue('model_id', '');
        }}
      />
      <Select
        label="Model"
        required
        placeholder={brandId ? 'Select model' : 'Choose a brand first'}
        disabled={!brandId}
        options={models.map((m) => ({ value: String(m.id), label: m.name }))}
        error={err(formState.errors, 'model_id')}
        {...register('model_id')}
      />
      <Input
        label="Variant"
        required
        placeholder="e.g. SX, VXi, ZX"
        error={err(formState.errors, 'variant')}
        {...register('variant')}
      />
      <div className="grid grid-cols-2 gap-3">
        <Select
          label="Manufacture year"
          required
          placeholder="Year"
          options={years}
          error={err(formState.errors, 'manufacture_year')}
          {...register('manufacture_year')}
        />
        <Select
          label="Registration year"
          required
          placeholder="Year"
          options={years}
          error={err(formState.errors, 'registration_year')}
          {...register('registration_year')}
        />
      </div>
    </div>
  );
}

export function ConditionFields({ form, meta }) {
  const { register, control, formState } = form;
  const electric = useWatch({ control, name: 'fuel' }) === 'electric';
  const e = formState.errors;
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Input
        label="Kilometres driven"
        required
        inputMode="numeric"
        placeholder="e.g. 45000"
        error={err(e, 'km_driven')}
        {...register('km_driven')}
      />
      <Select
        label="Fuel"
        required
        placeholder="Select fuel"
        options={meta?.fuels ?? []}
        error={err(e, 'fuel')}
        {...register('fuel')}
      />
      <Select
        label="Transmission"
        required
        placeholder="Select transmission"
        options={meta?.transmissions ?? []}
        error={err(e, 'transmission')}
        {...register('transmission')}
      />
      <Select
        label="Owners"
        required
        placeholder="Select owners"
        options={(meta?.owners ?? []).map((o) => ({ value: String(o.value), label: o.label }))}
        error={err(e, 'owners')}
        {...register('owners')}
      />
      {!electric && (
        <Input
          label="Engine capacity (cc)"
          required
          inputMode="numeric"
          placeholder="e.g. 1497"
          error={err(e, 'engine_cc')}
          {...register('engine_cc')}
        />
      )}
      <Select
        label="Colour"
        required
        placeholder="Select colour"
        options={meta?.colors ?? []}
        error={err(e, 'color')}
        {...register('color')}
      />
      <Select
        label="City"
        required
        placeholder="Select city"
        options={meta?.cities ?? []}
        error={err(e, 'city')}
        {...register('city')}
      />
    </div>
  );
}

export function FeatureFields({ form, meta }) {
  const { register, control, formState } = form;
  const e = formState.errors;
  const description = useWatch({ control, name: 'description' }) ?? '';
  return (
    <>
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-slate-700">
          Features <span className="text-rose-600">*</span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(meta?.features ?? []).map((f) => (
            <label
              key={f.value}
              className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm hover:border-slate-300"
            >
              <input
                type="checkbox"
                value={f.value}
                className="h-4 w-4 rounded border-slate-300"
                {...register('features')}
              />
              {f.label}
            </label>
          ))}
        </div>
        {e.features && (
          <p role="alert" className="mt-1 text-xs text-rose-600">
            {e.features.message}
          </p>
        )}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-slate-700">
          Service history <span className="text-rose-600">*</span>
        </legend>
        <div className="flex flex-wrap gap-3">
          {(meta?.service_history ?? []).map((o) => (
            <label
              key={o.value}
              className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <input type="radio" value={o.value} {...register('service_history')} />
              {o.label}
            </label>
          ))}
        </div>
        {e.service_history && (
          <p role="alert" className="mt-1 text-xs text-rose-600">
            {e.service_history.message}
          </p>
        )}
      </fieldset>
      <Textarea
        label="Description"
        required
        rows={6}
        placeholder="Condition, service details, recent replacements, reason for selling…"
        hint={`${description.trim().length}/2000 · at least 30 characters`}
        error={err(e, 'description')}
        {...register('description')}
      />
    </>
  );
}

export function PriceFields({ form }) {
  const { register, control, formState } = form;
  const price = Number(String(useWatch({ control, name: 'price' }) ?? '').replace(/\D/g, ''));
  return (
    <div className="max-w-sm">
      <Input
        label="Asking price (₹)"
        required
        inputMode="numeric"
        placeholder="e.g. 850000"
        error={err(formState.errors, 'price')}
        hint={
          price
            ? `${formatPriceShort(price)} · ₹${price.toLocaleString('en-IN')}`
            : 'Enter the full amount in rupees.'
        }
        {...register('price')}
      />
    </div>
  );
}

export function ConfirmAccurate({ checked, onChange }) {
  return (
    <Checkbox
      label="I confirm these details are accurate."
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}
