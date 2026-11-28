import { useState } from 'react';
import { adminApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import { useToast } from '../../context/ToastContext';
import { saveBlob } from '../../utils/download';
import Button from './Button';

/** Downloads the admin table as CSV with the same filters the table is showing (spec ADM-10). */
export default function ExportButton({ resource, params = {}, label = 'Export CSV' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { blob, filename } = await adminApi.exportCsv(resource, params);
      saveBlob(blob, filename);
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="secondary" size="sm" loading={busy} onClick={run}>
      ⬇ {label}
    </Button>
  );
}
