import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { applyFieldErrors } from '../../api/errors';
import Button from '../../components/common/Button';

/**
 * Shared wrapper for wizard steps 1, 2, 3 and 5: validates with the step's Zod schema, then calls
 * onSave(values, intent, isDirty) where intent is "continue" or "save". Server field errors are shown inline.
 */
export default function StepForm({ schema, defaultValues, onSave, onBack, saveLabel, busy, children }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues, mode: 'onTouched' });
  const { handleSubmit, setError } = form;
  // Read isDirty during render: react-hook-form only tracks form-state fields that are subscribed.
  const { isDirty } = form.formState;

  const submit = (intent) =>
    handleSubmit(async (values) => {
      const apiError = await onSave(values, intent, isDirty);
      if (apiError) applyFieldErrors(apiError, setError, Object.keys(defaultValues));
    });

  return (
    <form noValidate onSubmit={submit('continue')}>
      <div className="space-y-5">{children(form)}</div>
      <WizardFooter onBack={onBack} onSave={submit('save')} saveLabel={saveLabel} busy={busy} />
    </form>
  );
}

export function WizardFooter({
  onBack,
  onSave,
  saveLabel = 'Save draft',
  busy,
  continueLabel = 'Continue',
  onContinue,
  continueDisabled,
}) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
      <Button variant="ghost" onClick={onBack} disabled={!onBack || busy}>
        ← Back
      </Button>
      <div className="flex gap-2">
        {onSave && (
          <Button variant="secondary" onClick={onSave} disabled={busy}>
            {saveLabel}
          </Button>
        )}
        <Button
          type={onContinue ? 'button' : 'submit'}
          onClick={onContinue}
          loading={busy}
          disabled={continueDisabled}
        >
          {continueLabel}
        </Button>
      </div>
    </div>
  );
}
