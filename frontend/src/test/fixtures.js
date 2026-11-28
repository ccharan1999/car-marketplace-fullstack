/** Sample API data shared by component tests and MSW handlers. */
export const USER = {
  id: 1,
  email: 'arjun@example.com',
  full_name: 'Arjun Mehta',
  phone: '9876543210',
  city: 'Chennai',
  avatar: null,
  role: 'user',
  is_verified: true,
  date_joined: '2026-01-01T00:00:00Z',
};

export const ADMIN = { ...USER, id: 2, email: 'admin@example.com', full_name: 'Admin User', role: 'admin' };

export const META = {
  cities: ['Chennai', 'Pune'],
  colors: ['White', 'Black'],
  features: [
    { value: 'abs', label: 'ABS' },
    { value: 'airbags', label: 'Airbags' },
  ],
  fuels: [
    { value: 'petrol', label: 'Petrol' },
    { value: 'diesel', label: 'Diesel' },
    { value: 'electric', label: 'Electric' },
  ],
  transmissions: [
    { value: 'manual', label: 'Manual' },
    { value: 'automatic', label: 'Automatic' },
  ],
  body_types: [{ value: 'suv', label: 'SUV' }],
  service_history: [{ value: 'full', label: 'Full service history' }],
  owners: [
    { value: 1, label: '1st owner' },
    { value: 2, label: '2nd owner' },
  ],
  sort_options: [
    { value: '-approved_at', label: 'Newest first' },
    { value: 'price', label: 'Price: low to high' },
  ],
  limits: {},
};

export const CAR = {
  id: 7,
  title: 'Hyundai Creta SX',
  brand: 'Hyundai',
  model: 'Creta',
  variant: 'SX',
  manufacture_year: 2022,
  km_driven: 45000,
  fuel: 'diesel',
  transmission: 'manual',
  city: 'Chennai',
  price: 850000,
  primary_image: 'http://api.test/media/a.webp',
  is_featured: false,
  is_verified: true,
  approved_at: '2026-11-01T00:00:00Z',
};
