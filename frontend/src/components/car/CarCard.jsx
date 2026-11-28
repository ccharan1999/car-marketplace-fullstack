import { Link } from 'react-router-dom';
import { formatKm, formatPrice, fuelLabel } from '../../utils/format';
import { buttonClasses } from '../common/buttonClasses';
import CompareButton from './CompareButton';
import FavoriteButton from './FavoriteButton';

export function CarImage({ src, alt, className = '' }) {
  return src ? (
    <img src={src} alt={alt} loading="lazy" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div
      className={`grid h-full w-full place-items-center bg-slate-200 text-xs font-semibold text-slate-500 ${className}`}
    >
      No photo
    </div>
  );
}

/** Car card exactly as in the approved home-page design (spec §11). */
export default function CarCard({ car, showFavorite = true }) {
  const name = `${car.brand} ${car.model}`;
  const alt = `${car.manufacture_year} ${car.title}`;
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
      <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
        <CarImage
          src={car.primary_image}
          alt={alt}
          className="transition duration-300 group-hover:scale-[1.03]"
        />
        {car.is_verified && (
          <span className="absolute left-3 top-3 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            Verified Listing
          </span>
        )}
        {showFavorite && <FavoriteButton carId={car.id} className="absolute right-3 top-3" />}
        <CompareButton car={car} className="absolute bottom-3 right-3" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs text-slate-500">{car.manufacture_year} · Used Car</p>
        <h3 className="mt-0.5 text-base font-bold leading-snug">
          {name} <span className="font-medium text-slate-500">{car.variant}</span>
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          {car.city} · {fuelLabel(car.fuel)}
          {car.km_driven !== null && car.km_driven !== undefined && ` · ${formatKm(car.km_driven)}`}
        </p>
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <p className="text-base font-extrabold">{formatPrice(car.price)}</p>
            <Link
              to={`/cars/${car.id}`}
              className={buttonClasses({ size: 'sm' })}
              aria-label={`View details of ${alt}`}
            >
              View Details
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

export function CarGrid({ cars }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cars.map((car) => (
        <CarCard key={car.id} car={car} />
      ))}
    </div>
  );
}
