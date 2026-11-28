import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { enquiriesApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { CarImage } from '../../components/car/CarCard';
import { Badge } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import { Alert, EmptyState, ErrorState, Spinner } from '../../components/common/Feedback';
import { useToast } from '../../context/ToastContext';
import { useFetch } from '../../hooks/useFetch';
import { usePolling } from '../../hooks/usePolling';
import { messageSchema } from '../../schemas/enquiry';
import { formatPrice, timeAgo } from '../../utils/format';

const POLL_MS = 10000; // spec ENQ-04

function ReplyBox({ enquiryId, onSent }) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(messageSchema), defaultValues: { body: '' } });

  const onSubmit = async ({ body }) => {
    try {
      const message = await enquiriesApi.send(enquiryId, body);
      reset();
      onSent(message);
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex items-end gap-2 border-t border-slate-200 p-3"
    >
      <div className="flex-1">
        <label htmlFor="reply" className="sr-only">
          Your message
        </label>
        <textarea
          id="reply"
          rows={2}
          placeholder="Write a message…"
          aria-invalid={Boolean(errors.body)}
          className="block w-full resize-none rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit(onSubmit)();
            }
          }}
          {...register('body')}
        />
        {errors.body && (
          <p role="alert" className="mt-1 text-xs text-rose-600">
            {errors.body.message}
          </p>
        )}
      </div>
      <Button type="submit" loading={isSubmitting}>
        Send
      </Button>
    </form>
  );
}

export default function EnquiryThreadPage() {
  const { id } = useParams();
  const toast = useToast();
  const enquiry = useFetch(() => enquiriesApi.get(id), [id]);
  const messages = useFetch(() => enquiriesApi.messages(id), [id]);
  const [statusBusy, setStatusBusy] = useState(false);
  const bottom = useRef(null);
  const lastCount = useRef(0);

  // Mark the other party's messages as read whenever new ones arrive.
  useEffect(() => {
    const list = messages.data ?? [];
    if (list.length !== lastCount.current) {
      lastCount.current = list.length;
      bottom.current?.scrollIntoView?.({ block: 'end' });
      if (list.some((m) => !m.is_mine && !m.is_read)) enquiriesApi.markRead(id).catch(() => {});
    }
  }, [messages.data, id]);

  usePolling(
    () => {
      messages.refetch();
      enquiry.refetch();
    },
    POLL_MS,
    Boolean(enquiry.data),
  );

  if (enquiry.loading && !enquiry.data) return <Spinner />;
  if (enquiry.error?.status === 404)
    return (
      <EmptyState
        title="Conversation not found."
        action={<Button to="/my-enquiries">Back to enquiries</Button>}
      />
    );
  if (enquiry.error) return <ErrorState error={enquiry.error} onRetry={enquiry.refetch} />;

  const enq = enquiry.data;
  const isSeller = enq.role === 'seller';
  const closed = enq.status === 'closed';

  const changeStatus = async () => {
    setStatusBusy(true);
    try {
      enquiry.setData(closed ? await enquiriesApi.reopen(id) : await enquiriesApi.close(id));
      toast.success(closed ? 'Conversation reopened.' : 'Conversation closed.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to={`/my-enquiries?box=${isSeller ? 'received' : 'sent'}`}
        className="text-xs font-semibold text-slate-500 hover:text-ink"
      >
        ← All enquiries
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-4 rounded-t-xl border border-slate-200 bg-white p-4">
        <Link to={`/cars/${enq.car.id}`} className="h-14 w-20 flex-none overflow-hidden rounded-md">
          <CarImage src={enq.car.primary_image} alt="" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/cars/${enq.car.id}`} className="font-bold hover:underline">
            {enq.car.title}
          </Link>
          <p className="text-xs text-slate-500">
            {formatPrice(enq.car.price)} · {isSeller ? 'Buyer' : 'Seller'}: {enq.other_party.first_name} (
            {enq.other_party.city})
          </p>
        </div>
        {closed && <Badge tone="gray">Closed</Badge>}
        {isSeller && (
          <Button size="sm" variant="secondary" loading={statusBusy} onClick={changeStatus}>
            {closed ? 'Reopen' : 'Close conversation'}
          </Button>
        )}
      </div>

      <div className="flex h-[55vh] flex-col rounded-b-xl border border-t-0 border-slate-200 bg-white">
        <ol className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite" aria-label="Messages">
          {(messages.data ?? []).map((m) => (
            <li key={m.id} className={`flex ${m.is_mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.is_mine ? 'rounded-br-sm bg-ink text-white' : 'rounded-bl-sm bg-slate-100 text-ink'}`}
              >
                <p className="whitespace-pre-line">{m.body}</p>
                <p className={`mt-1 text-[10px] ${m.is_mine ? 'text-slate-300' : 'text-slate-500'}`}>
                  {m.is_mine ? 'You' : m.sender_name} · {timeAgo(m.created_at)}
                </p>
              </div>
            </li>
          ))}
          <li ref={bottom} aria-hidden />
        </ol>
        {closed ? (
          <div className="border-t border-slate-200 p-3">
            <Alert tone="info">
              This conversation is closed{isSeller ? '. Reopen it to continue.' : ' by the seller.'}
            </Alert>
          </div>
        ) : (
          <ReplyBox enquiryId={id} onSent={(m) => messages.setData((list) => [...(list ?? []), m])} />
        )}
      </div>
    </div>
  );
}
