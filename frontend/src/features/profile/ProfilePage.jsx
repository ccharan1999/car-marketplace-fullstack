import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { authApi, usersApi } from '../../api/endpoints';
import { applyFieldErrors, parseApiError } from '../../api/errors';
import Button from '../../components/common/Button';
import { Input, Select } from '../../components/common/Field';
import { PageHeader } from '../../components/common/Navigation';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useMeta } from '../../hooks/useCatalog';
import { changePasswordSchema, profileSchema } from '../../schemas/auth';
import { formatDate } from '../../utils/format';

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="mb-4 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function AvatarUploader() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast.error('Choose an image under 2 MB.');
    setBusy(true);
    try {
      setUser(await usersApi.uploadAvatar(file));
      toast.success('Profile photo updated.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      {user.avatar ? (
        <img src={user.avatar} alt="Your profile" className="h-16 w-16 rounded-full object-cover" />
      ) : (
        <div className="grid h-16 w-16 place-items-center rounded-full bg-ink text-xl font-bold text-white">
          {user.full_name?.[0]?.toUpperCase()}
        </div>
      )}
      <div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={onFile}
        />
        <Button variant="secondary" size="sm" loading={busy} onClick={() => input.current?.click()}>
          Change photo
        </Button>
        <p className="mt-1 text-xs text-slate-500">JPG, PNG or WebP, up to 2 MB.</p>
      </div>
    </div>
  );
}

function DetailsForm() {
  const { user, setUser } = useAuth();
  const meta = useMeta();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user.full_name, phone: user.phone, city: user.city },
  });

  const onSubmit = async (values) => {
    try {
      const updated = await usersApi.updateMe(values);
      setUser(updated);
      reset({ full_name: updated.full_name, phone: updated.phone, city: updated.city });
      toast.success('Profile saved.');
    } catch (err) {
      const parsed = parseApiError(err);
      if (!applyFieldErrors(parsed, setError, ['full_name', 'phone', 'city'])) toast.error(parsed.message);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2">
      <Input label="Full name" error={errors.full_name?.message} {...register('full_name')} />
      <Input label="Email" value={user.email} disabled hint="Email cannot be changed." readOnly />
      <Input
        label="Mobile number"
        inputMode="numeric"
        maxLength={10}
        error={errors.phone?.message}
        {...register('phone')}
      />
      <Select
        label="City"
        options={meta?.cities ?? [user.city]}
        error={errors.city?.message}
        {...register('city')}
      />
      <div className="sm:col-span-2">
        <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

function ChangePasswordForm() {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  });

  const onSubmit = async (values) => {
    try {
      await authApi.changePassword(values);
      reset();
      toast.success('Password changed.');
    } catch (err) {
      const parsed = parseApiError(err);
      if (!applyFieldErrors(parsed, setError, Object.keys(values))) toast.error(parsed.message);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-3">
      <Input
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.current_password?.message}
        {...register('current_password')}
      />
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        error={errors.new_password?.message}
        {...register('new_password')}
      />
      <Input
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirm_password?.message}
        {...register('confirm_password')}
      />
      <div className="sm:col-span-3">
        <Button type="submit" variant="secondary" loading={isSubmitting}>
          Change password
        </Button>
      </div>
    </form>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Your profile" subtitle={`Member since ${formatDate(user.date_joined)}`} />
      <Section title="Photo">
        <AvatarUploader />
      </Section>
      <Section title="Details">
        <DetailsForm />
      </Section>
      <Section title="Password">
        <ChangePasswordForm />
      </Section>
    </div>
  );
}
