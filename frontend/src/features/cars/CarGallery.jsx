import { useEffect, useState } from 'react';
import { CarImage } from '../../components/car/CarCard';

/** Main photo + thumbnails + full-screen lightbox with keyboard arrows. */
export default function CarGallery({ images, alt }) {
  const [index, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const count = images.length;
  const current = images[index];
  const step = (d) => setIndex((i) => (i + d + count) % count);

  useEffect(() => {
    if (!lightbox) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightbox(false);
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  if (!count) {
    return (
      <div className="aspect-[16/9] overflow-hidden rounded-xl">
        <CarImage src={null} alt={alt} />
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        className="relative block aspect-[16/9] w-full overflow-hidden rounded-xl bg-slate-100"
        onClick={() => setLightbox(true)}
        aria-label="Open photo viewer"
      >
        <CarImage src={current.url} alt={`${alt} — photo ${index + 1} of ${count}`} />
        <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
          {index + 1} / {count}
        </span>
      </button>
      {count > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index}
              className={`h-16 w-24 flex-none overflow-hidden rounded-md border-2 ${i === index ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100'}`}
            >
              <CarImage src={img.thumbnail} alt="" />
            </button>
          ))}
        </div>
      )}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightbox(false)}
        >
          <img
            src={current.url}
            alt={`${alt} — photo ${index + 1}`}
            className="max-h-full max-w-full rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
          {count > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                className="absolute left-4 rounded-full bg-white/20 px-3 py-2 text-2xl text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next photo"
                className="absolute right-4 rounded-full bg-white/20 px-3 py-2 text-2xl text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
              >
                ›
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Close photo viewer"
            className="absolute right-4 top-4 text-2xl text-white"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
