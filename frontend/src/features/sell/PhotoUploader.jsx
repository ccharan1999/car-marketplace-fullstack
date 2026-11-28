import { useRef, useState } from 'react';
import { carsApi } from '../../api/endpoints';
import { parseApiError } from '../../api/errors';
import Button from '../../components/common/Button';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_MB, MAX_IMAGES } from '../../utils/constants';
import { checkFiles } from './photoRules';

/** Step 4 (spec SEL-05): upload immediately with progress, remove, reorder; first photo is primary. */
export default function PhotoUploader({ car, onChange, beforeChange }) {
  const input = useRef(null);
  const [errors, setErrors] = useState([]);
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const images = car.images ?? [];

  const run = async (fn) => {
    if (!(await beforeChange())) return;
    setBusy(true);
    try {
      onChange(await fn());
    } catch (err) {
      setErrors([parseApiError(err).message]);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const upload = (fileList) => {
    const { valid, errors: problems } = checkFiles([...fileList], images.length);
    setErrors(problems);
    if (!valid.length) return;
    run(() =>
      carsApi.uploadImages(
        car.id,
        valid,
        (e) => e.total && setProgress(Math.round((e.loaded / e.total) * 100)),
      ),
    );
  };

  const move = (index, delta) => {
    const order = images.map((img) => img.id);
    const [moved] = order.splice(index, 1);
    order.splice(index + delta, 0, moved);
    run(() => carsApi.orderImages(car.id, order));
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          upload(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-8 text-center ${dragOver ? 'border-blue-600 bg-blue-50' : 'border-slate-300 bg-white'}`}
      >
        <p className="text-sm font-semibold">Drag photos here or</p>
        <input
          ref={input}
          type="file"
          multiple
          accept={ALLOWED_IMAGE_TYPES.join(',')}
          className="hidden"
          data-testid="photo-input"
          onChange={(e) => {
            upload(e.target.files);
            e.target.value = '';
          }}
        />
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => input.current?.click()}
          disabled={busy || images.length >= MAX_IMAGES}
        >
          Choose photos
        </Button>
        <p className="mt-2 text-xs text-slate-500">
          JPG, PNG or WebP · up to {MAX_IMAGE_MB} MB each · {images.length}/{MAX_IMAGES} photos
        </p>
        {progress !== null && (
          <div
            className="mx-auto mt-4 h-2 max-w-xs overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full bg-ink transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 text-xs text-rose-600">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {images.length > 0 && (
        <ol className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="relative aspect-[4/3]">
                <img src={img.thumbnail} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                {i === 0 && (
                  <span className="absolute left-2 top-2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold text-white">
                    Primary
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between px-2 py-1.5 text-xs">
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label={`Move photo ${i + 1} left`}
                    disabled={busy || i === 0}
                    className="rounded px-1.5 hover:bg-slate-100 disabled:opacity-30"
                    onClick={() => move(i, -1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    aria-label={`Move photo ${i + 1} right`}
                    disabled={busy || i === images.length - 1}
                    className="rounded px-1.5 hover:bg-slate-100 disabled:opacity-30"
                    onClick={() => move(i, 1)}
                  >
                    →
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  className="font-semibold text-rose-600 hover:underline disabled:opacity-40"
                  onClick={() => run(() => carsApi.deleteImage(car.id, img.id))}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
