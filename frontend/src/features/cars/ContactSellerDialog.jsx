import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { enquiriesApi } from '../../api/endpoints';
import { applyFieldErrors, parseApiError } from '../../api/errors';
import Button from '../../components/common/Button';
import { Textarea } from '../../components/common/Field';
import { Modal } from '../../components/common/Modal';
import { useToast } from '../../context/ToastContext';
import { enquirySchema } from '../../schemas/enquiry';

/** First message to the seller (spec ENQ-01). The submit button is disabled while sending (ENQ-06). */
export default function ContactSellerDialog({ car, open, onClose, onSent }) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(enquirySchema),
    defaultValues: { message: `Hi, is your ${car.title} still available? I'd like to know more.` },
  });
  const length = useWatch({ control, name: 'message' })?.trim().length ?? 0;

  const onSubmit = async ({ message }) => {
    try {
      const enquiry = await enquiriesApi.create(car.id, message);
      toast.success('Message sent. The seller’s contact details are now visible.');
      onSent(enquiry.id);
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.code === 'duplicate' && parsed.enquiry_id) return onSent(parsed.enquiry_id);
      if (!applyFieldErrors(parsed, setError, ['message'])) toast.error(parsed.message);
    }
  };

  return (
    <Modal
      open={open}
      title="Contact seller"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="contact-seller-form" loading={isSubmitting}>
            Send message
          </Button>
        </>
      }
    >
      <form id="contact-seller-form" noValidate onSubmit={handleSubmit(onSubmit)}>
        <Textarea
          label="Your message"
          required
          error={errors.message?.message}
          hint={`${length}/1000`}
          {...register('message')}
        />
        <p className="mt-2 text-xs text-slate-500">
          After you send this, you can see the seller’s phone and email and continue the conversation in My
          enquiries.
        </p>
      </form>
    </Modal>
  );
}
