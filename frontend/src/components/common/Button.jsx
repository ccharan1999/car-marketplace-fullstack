import { Link } from 'react-router-dom';
import { buttonClasses } from './buttonClasses';

/** Button with loading state. Pass `to` to render a router link styled as a button. */
export default function Button({
  variant,
  size,
  block,
  loading = false,
  disabled,
  className,
  to,
  children,
  type = 'button',
  ...rest
}) {
  const classes = buttonClasses({ variant, size, block, className });
  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading} {...rest}>
      {loading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden
        />
      )}
      {children}
    </button>
  );
}
