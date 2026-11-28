import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import Button from '../../components/common/Button';
import { Alert } from '../../components/common/Feedback';
import { Input } from '../../components/common/Field';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { loginSchema } from '../../schemas/auth';
import AuthCard from './AuthCard';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [resending, setResending] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      const user = await login(values);
      // GuestOnlyRoute now redirects to ?next= (or home / admin console) as soon as we're logged in.
      toast.success(`Welcome back, ${user.full_name.split(' ')[0]}!`);
    } catch (err) {
      setServerError(parseApiError(err));
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      await authApi.resendVerification(serverError.email ?? getValues('email'));
      toast.success('Verification email sent. Check your inbox.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setResending(false);
    }
  };

  const nextQuery = params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : '';

  return (
    <AuthCard
      title="Sign in"
      subtitle={params.get('next') ? 'Please sign in to continue.' : 'Welcome back to Aurobotix.'}
      footer={
        <>
          New to Aurobotix?{' '}
          <Link to={`/register${nextQuery}`} className="font-semibold text-blue-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {serverError && (
        <div className="mb-4">
          <Alert tone="error">
            <p>{serverError.message}</p>
            {serverError.code === 'email_not_verified' && (
              <Button variant="secondary" size="sm" className="mt-2" loading={resending} onClick={resend}>
                Resend verification email
              </Button>
            )}
          </Alert>
        </div>
      )}
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <div>
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="mt-1 flex justify-between text-xs">
            <button
              type="button"
              className="text-slate-500 hover:text-ink"
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? 'Hide password' : 'Show password'}
            </button>
            <Link to="/forgot-password" className="font-semibold text-blue-700 hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>
        <Button type="submit" block size="lg" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
