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

export function getVehicleModels(make: string): string[] {
  return VEHICLE_MAKES[make] ?? []
}

export function formatVehicleModel(make: string, model: string): string {
  return `${make} ${model}`.trim()
}

export function isValidVehicleSelection(make: string, model: string): boolean {
  return Boolean(make) && getVehicleModels(make).includes(model)
}
