export const VEHICLE_MAKES: Record<string, string[]> = {
  Audi: ['A4', 'A6', 'Q3', 'Q5', 'e-tron'],
  BMW: ['2 Series', '3 Series', '5 Series', 'X1', 'X3'],
  'Mercedes-Benz': ['C-Class', 'E-Class', 'GLA', 'GLC'],
  BYD: ['Atto 3', 'e6', 'Seal'],
  Ford: ['EcoSport', 'Figo', 'Mustang'],
  Honda: ['City', 'Amaze', 'Jazz', 'WR-V'],
  Hyundai: ['i20', 'Creta', 'Venue', 'Verna', 'Tucson', 'Exter'],
  Kia: ['Seltos', 'Sonet', 'Carens', 'EV6'],
  Mahindra: ['Scorpio', 'XUV700', 'Bolero', 'Thar', 'Marazzo'],
  'Maruti Suzuki': [
    'Swift',
    'Baleno',
    'Dzire',
    'Wagon R',
    'Alto',
    'Brezza',
    'Ertiga',
    'Jimny',
  ],
  MG: ['Hector', 'Astor', 'ZS EV', 'Comet EV'],
  Nissan: ['Micra', 'Kicks', 'Magnite'],
  Renault: ['Duster', 'Kwid', 'Triber', 'Kiger'],
  Skoda: ['Rapid', 'Octavia', 'Kushaq', 'Slavia'],
  Tata: ['Nexon', 'Punch', 'Altroz', 'Tiago', 'Harrier', 'Safari'],
  Toyota: ['Innova', 'Innova Crysta', 'Fortuner', 'Glanza', 'Camry'],
  Volkswagen: ['Vento', 'Polo', 'Tiguan', 'Taigun'],
}

export const VEHICLE_MAKE_OPTIONS = Object.keys(VEHICLE_MAKES).sort((a, b) =>
  a.localeCompare(b),
)

export const VEHICLE_TYPES = [
  { value: 'bike', label: 'Bike' },
  { value: 'car', label: 'Car' },
  { value: 'auto', label: 'Auto' },
  { value: 'taxi', label: 'Taxi' },
  { value: 'van', label: 'Van' },
  { value: 'bus', label: 'Bus' },
  { value: 'other', label: 'Other' },
] as const

export type VehicleType = (typeof VEHICLE_TYPES)[number]['value']

export function normalizeVehicleMake(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function isValidVehicleType(value: string): value is VehicleType {
  return VEHICLE_TYPES.some((option) => option.value === value)
}

export function vehicleTypeLabel(value: string | null | undefined): string {
  if (!value) return 'Vehicle'
  const option = VEHICLE_TYPES.find((item) => item.value === value)
  return option?.label ?? value
}

export function formatVehicleDetails(
  make: string | null | undefined,
  type: string | null | undefined,
): string {
  const parts = [normalizeVehicleMake(make ?? ''), vehicleTypeLabel(type)]
  return parts.filter(Boolean).join(' · ') || 'Vehicle details not provided'
}
