/**
 * Normalise any thrown request error into { status, code, message, fields }.
 * Backend format (spec §8.1): {"error": {"code", "message", "fields"}}
 */
export function parseApiError(error) {
  if (!error?.response) {
    return {
      status: 0,
      code: 'network_error',
      message: 'Cannot reach the server. Check your connection and try again.',
      fields: {},
    };
  }
  const { status, data } = error.response;
  const body = data?.error ?? {};
  return {
    status,
    code: body.code ?? 'error',
    message: body.message ?? 'Something went wrong. Please try again.',
    fields: body.fields ?? {},
    ...body,
  };
}

/** Copy server field errors onto a react-hook-form instance. Returns true if any field matched. */
export function applyFieldErrors(apiError, setError, knownFields) {
  let matched = false;
  for (const [field, messages] of Object.entries(apiError.fields ?? {})) {
    if (!knownFields || knownFields.includes(field)) {
      setError(field, { type: 'server', message: [].concat(messages)[0] });
      matched = true;
    }
  }
  return matched;
}
