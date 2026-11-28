import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { authApi } from '../../api/endpoints';
import { applyFieldErrors, parseApiError } from '../../api/errors';
import Button from '../../components/common/Button';
import { Alert } from '../../components/common/Feedback';
import { Checkbox, Input, Select } from '../../components/common/Field';
import { useMeta } from '../../hooks/useCatalog';
import { registerSchema } from '../../schemas/auth';
import AuthCard from './AuthCard';

const FIELDS = ['full_name', 'email', 'phone', 'city', 'password', 'confirm_password', 'accept_terms'];

export default function RegisterPage() {
  const meta = useMeta();
  const [registeredEmail, setRegisteredEmail] = useState(null);
  const [serverError, setServerError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      city: '',
      password: '',
      confirm_password: '',
      accept_terms: false,
    },
  });

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      await authApi.register(values);
      setRegisteredEmail(values.email);
    } catch (err) {
      const parsed = parseApiError(err);
      if (!applyFieldErrors(parsed, setError, FIELDS)) setServerError(parsed);
    }
  };

  if (registeredEmail) {
    return (
      <AuthCard title="Check your email" subtitle="One more step to activate your account.">
        <Alert tone="success">
          We sent a verification link to <strong>{registeredEmail}</strong>. Open it to verify your account,
          then sign in.
        </Alert>
        <p className="mt-3 text-xs text-slate-500">
          Development note: emails are printed in the Django server console — copy the link from there.
        </p>
        <Button to="/login" block className="mt-5">
          Go to sign in
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Buy and sell used cars with one account."
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-blue-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {serverError && (
        <div className="mb-4">
          <Alert tone="error">{serverError.message}</Alert>
        </div>
      )}
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Full name"
          required
          autoComplete="name"
          error={errors.full_name?.message}
          {...register('full_name')}
        />
        <Input
          label="Email"
          required
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Mobile number"
            required
            inputMode="numeric"
            maxLength={10}
            autoComplete="tel-national"
            placeholder="9876543210"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <Select
            label="City"
            required
            placeholder="Select city"
            options={meta?.cities ?? []}
            error={errors.city?.message}
            {...register('city')}
          />
        </div>
        <Input
          label="Password"
          required
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters with letters and numbers."
          error={errors.password?.message}
          {...register('password')}
        />
        <Input
          label="Confirm password"
          required
          type="password"
          autoComplete="new-password"
          error={errors.confirm_password?.message}
          {...register('confirm_password')}
        />
        <Checkbox
          label={
            <>
              I agree to the{' '}
              <Link to="/terms" className="font-semibold text-blue-700 hover:underline" target="_blank">
                Terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="font-semibold text-blue-700 hover:underline" target="_blank">
                Privacy Policy
              </Link>
              .
            </>
          }
          error={errors.accept_terms?.message}
          {...register('accept_terms')}
        />
        <Button type="submit" block size="lg" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
