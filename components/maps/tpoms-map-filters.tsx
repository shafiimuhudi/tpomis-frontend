'use client';

import {
  Filter,
  Layers3,
  RotateCcw,
  
} from 'lucide-react';

export type GisFilterState = {
  search: string;
  council: string;
  ward: string;
  localArea: string;
  road: string;
  status: string;
  propertyType: string;
  alertLevel: string;
};

export type GisLayerState = {
  properties: boolean;
  heatmap: boolean;
  complianceAlerts: boolean;
  illegalOccupancy: boolean;
  inspectionRoutes: boolean;
  densityZones: boolean;
};

type Props = {
  filters: GisFilterState;
  layers: GisLayerState;
  options: {
  councils: string[];
  wards: string[];
  localAreas: string[];
  roads: string[];
  propertyTypes: string[];
  };
  totalProperties: number;
  visibleProperties: number;
  onFilterChange: (next: Partial<GisFilterState>) => void;
  onLayerChange: (next: Partial<GisLayerState>) => void;
  onReset: () => void;
};

export default function TpomsMapFilters({
  filters,
  layers,
  options,
  totalProperties,
  visibleProperties,
  onFilterChange,
  onLayerChange,
  onReset,
}: Props) {
  return (
  <section className="rounded-[26px] bg-[var(--tp-card-surface)] p-5 ring-1 ring-white/[0.05]">
  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
  <div>
  <h2 className="flex items-center gap-2 text-base font-black text-white">
  <Filter size={18} className="text-[#12d7e6]" />
  GIS Filters
  </h2>
  <p className="mt-1 text-sm text-[#9ca3af]">
  Live search and compact cascading filters.
  </p>
  </div>

  <div className="flex items-center gap-3">
  <Mini label="Visible" value={visibleProperties} />
  <Mini label="Total" value={totalProperties} />

  <button
  type="button"
  onClick={onReset}
  className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-white/[0.05] text-[#9ca3af] hover:text-white" > <RotateCcw size={17} />
  </button>
  </div>
  </div>

  <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[1.9fr_1.9fr_1.9fr]">
  

  <Select
  label="Council"
  value={filters.council}
  options={options.councils}
  onChange={(value) => onFilterChange({ council: value })}
  />

  <Select
  label="Ward"
  value={filters.ward}
  options={options.wards}
  onChange={(value) => onFilterChange({ ward: value })}
  />

  <Select
  label="Local Area"
  value={filters.localArea}
  options={options.localAreas}
  onChange={(value) => onFilterChange({ localArea: value })}
  />
  </div>

  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
  <Select
  label="Road"
  value={filters.road}
  options={options.roads}
  onChange={(value) => onFilterChange({ road: value })}
  />

  <Select
  label="Occupancy"
  value={filters.status}
  options={['AVAILABLE', 'OCCUPIED', 'ALERT']}
  onChange={(value) => onFilterChange({ status: value })}
  />

  <Select
  label="Property Type"
  value={filters.propertyType}
  options={options.propertyTypes}
  onChange={(value) => onFilterChange({ propertyType: value })}
  />

  <Select
  label="Alert"
  value={filters.alertLevel}
  options={[
  { label: 'With Alerts', value: 'WITH_ALERTS' },
  { label: 'No Alerts', value: 'NO_ALERTS' },
  ]}
  onChange={(value) => onFilterChange({ alertLevel: value })}
  />
  </div>

  <div className="mt-5 rounded-[22px] bg-[var(--tp-card-row)] p-4 ring-1 ring-white/[0.04]">
  <h3 className="flex items-center gap-2 text-sm font-black text-white">
  <Layers3 size={17} className="text-[#12d7e6]" />
  Layer Visibility
  </h3>

  <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
  <LayerToggle
  label="Properties"
  checked={layers.properties}
  onChange={(value) => onLayerChange({ properties: value })}
  />
  <LayerToggle
  label="Heatmap"
  checked={layers.heatmap}
  onChange={(value) => onLayerChange({ heatmap: value })}
  />
  <LayerToggle
  label="Alerts"
  checked={layers.complianceAlerts}
  onChange={(value) => onLayerChange({ complianceAlerts: value })}
  />
  <LayerToggle
  label="Illegal Zones"
  checked={layers.illegalOccupancy}
  onChange={(value) => onLayerChange({ illegalOccupancy: value })}
  />
  <LayerToggle
  label="Routes"
  checked={layers.inspectionRoutes}
  onChange={(value) => onLayerChange({ inspectionRoutes: value })}
  />
  <LayerToggle
  label="Density"
  checked={layers.densityZones}
  onChange={(value) => onLayerChange({ densityZones: value })}
  />
  </div>
  </div>
  </section>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<string | { label: string; value: string }>;
  onChange: (value: string) => void;
}) {
  return (
  <label className="block">
  <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#9ca3af]">
  {label}
  </span>
  <select
  value={value}
  onChange={(event) => onChange(event.target.value)}
  className="h-12 w-full rounded-[16px] border border-white/[0.05] bg-[var(--tp-control-surface)] px-4 text-sm font-bold text-white outline-none focus:border-[#0d919c]/50" > <option value="ALL">All</option>
  {options.map((option) => {
  const item =
  typeof option === 'string'
  ? { label: option, value: option }
  : option;

  return (
  <option key={item.value} value={item.value}>
  {item.label}
  </option>
  );
  })}
  </select>
  </label>
  );
}

function LayerToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
  <label className="flex cursor-pointer items-center justify-between rounded-[14px] bg-[var(--tp-card-surface)] px-4 py-3">
  <span className="text-xs font-bold text-[#d7dddb]">{label}</span>
  <input
  type="checkbox"
  checked={checked}
  onChange={(event) => onChange(event.target.checked)}
  className="h-4 w-4 accent-[#0d919c]"
  />
  </label>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
  <div className="min-w-[110px] rounded-[16px] bg-[var(--tp-control-surface)] px-4 py-3">
  <div className="text-[11px] text-[#9ca3af]">{label}</div>
  <div className="mt-1 text-lg font-black text-white">
  {Number(value || 0).toLocaleString()}
  </div>
  </div>
  );
}
