import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../../api/endpoints';
import { applyFieldErrors, parseApiError } from '../../api/errors';
import Button from '../../components/common/Button';
import { Alert, Spinner } from '../../components/common/Feedback';
import { Input } from '../../components/common/Field';
import { forgotPasswordSchema, resetPasswordSchema } from '../../schemas/auth';
import AuthCard from './AuthCard';

/** /verify-email?token=… (spec ACC-03) */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState({ status: token ? 'loading' : 'invalid', message: '' });
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // React StrictMode runs effects twice in development
    authApi
      .verifyEmail(token)
      .then(() => setState({ status: 'verified', message: '' }))
      .catch((err) => {
        const parsed = parseApiError(err);
        setState({
          status: parsed.code === 'token_expired' ? 'expired' : 'invalid',
          message: parsed.message,
        });
      });
  }, [token]);

  if (state.status === 'loading') return <Spinner label="Verifying your email…" />;
  if (state.status === 'verified') {
    return (
      <AuthCard title="Email verified" subtitle="Your account is ready.">
        <Alert tone="success">Thanks! You can now sign in.</Alert>
        <Button to="/login" block className="mt-5">
          Sign in
        </Button>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={state.status === 'expired' ? 'Link expired' : 'Invalid link'}>
      <Alert tone="warning">{state.message || 'This verification link is invalid.'}</Alert>
      <ResendVerificationForm />
    </AuthCard>
  );
}

function ResendVerificationForm() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });
  if (sent)
    return <p className="mt-4 text-sm text-emerald-700">If the account exists, a new link is on its way.</p>;
  return (
    <form
      noValidate
      className="mt-4 space-y-3"
      onSubmit={handleSubmit(async ({ email }) => {
        await authApi.resendVerification(email).catch(() => {});
        setSent(true);
      })}
    >
      <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
      <Button type="submit" block loading={isSubmitting}>
        Send a new link
      </Button>
    </form>
  );
}

/** /forgot-password (spec ACC-07): same response whether or not the email exists. */
export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });

  const onSubmit = async ({ email }) => {
    setError(null);
    try {
      await authApi.requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(parseApiError(err).message);
    }
  };

  return (
    <AuthCard
      title="Forgot password"
      subtitle="We'll send you a link to reset it."
      footer={
        <Link to="/login" className="font-semibold text-blue-700 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <Alert tone="success">
          If an account exists for this email, a reset link is on its way (valid for 1 hour).
        </Alert>
      ) : (
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" block size="lg" loading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

/** /reset-password?uid=…&token=… (spec ACC-08) */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [done, setDone] = useState(false);
  const [error, setErrorMessage] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { new_password: '', confirm_password: '' },
  });

  const onSubmit = async (values) => {
    setErrorMessage(null);
    try {
      await authApi.confirmPasswordReset({ uid: params.get('uid'), token: params.get('token'), ...values });
      setDone(true);
    } catch (err) {
      const parsed = parseApiError(err);
      if (!applyFieldErrors(parsed, setError, ['new_password', 'confirm_password']))
        setErrorMessage(parsed.message);
    }
  };

  return (
    <AuthCard title="Choose a new password">
      {done ? (
        <>
          <Alert tone="success">Password updated. You can now sign in.</Alert>
          <Button to="/login" block className="mt-5">
            Sign in
          </Button>
        </>
      ) : (
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <Alert tone="error">
              {error}{' '}
              <Link to="/forgot-password" className="font-semibold underline">
                Request a new link
              </Link>
            </Alert>
          )}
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
          <Button type="submit" block size="lg" loading={isSubmitting}>
            Update password
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
