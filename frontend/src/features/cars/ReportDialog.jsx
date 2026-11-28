import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { carsApi } from '../../api/endpoints';
import { applyFieldErrors, parseApiError } from '../../api/errors';
import Button from '../../components/common/Button';
import { Select, Textarea } from '../../components/common/Field';
import { Modal } from '../../components/common/Modal';
import { useToast } from '../../context/ToastContext';
import { REPORT_REASONS, reportSchema } from '../../schemas/report';

/** "Report listing" (spec REP-01): reason + details (required for "Other"). */
export default function ReportDialog({ car, onClose }) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(reportSchema), defaultValues: { reason: '', details: '' } });

  const onSubmit = async (values) => {
    try {
      await carsApi.report(car.id, values);
      toast.success('Thanks — our team will review this listing.');
      onClose();
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.code === 'duplicate') {
        toast.info(parsed.message);
        onClose();
      } else if (!applyFieldErrors(parsed, setError, ['reason', 'details'])) {
        toast.error(parsed.message);
      }
    }
  };

  return (
    <Modal
      open
      title="Report this listing"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="danger" type="submit" form="report-form" loading={isSubmitting}>
            Send report
          </Button>
        </>
      }
    >
      <form id="report-form" noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Select
          label="What’s wrong?"
          required
          placeholder="Choose a reason"
          options={REPORT_REASONS}
          error={errors.reason?.message}
          {...register('reason')}
        />
        <Textarea
          label="Details"
          rows={3}
          hint="Required if you choose “Other”. Up to 500 characters."
          error={errors.details?.message}
          {...register('details')}
        />
      </form>
    </Modal>
  );
}
