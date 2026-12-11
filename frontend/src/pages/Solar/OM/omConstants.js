export const OM_PRIMARY = '#7c3aed';

export const SEVERITY_META = {
  P1: { label: 'P1 – Critical', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', sla: '4h resp / 24h res' },
  P2: { label: 'P2 – High',     color: '#ea580c', bg: '#fff7ed', border: '#fed7aa', sla: '24h resp / 72h res' },
  P3: { label: 'P3 – Medium',   color: '#d97706', bg: '#fffbeb', border: '#fde68a', sla: '48h resp / 7d res' },
  P4: { label: 'P4 – Low',      color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', sla: 'Next PM / 30d' },
};

export const WO_STATUS_META = {
  open:         { label: 'Open',         color: '#dc2626', bg: '#fef2f2' },
  acknowledged: { label: 'Acknowledged', color: '#d97706', bg: '#fffbeb' },
  assigned:     { label: 'Assigned',     color: '#7c3aed', bg: '#f5f3ff' },
  on_site:      { label: 'On Site',      color: '#0284c7', bg: '#f0f9ff' },
  on_hold:      { label: 'On Hold',      color: '#64748b', bg: '#f1f5f9' },
  resolved:     { label: 'Resolved',     color: '#059669', bg: '#ecfdf5' },
  closed:       { label: 'Closed',       color: '#374151', bg: '#f3f4f6' },
};

export const PLANT_STATUS_META = {
  commissioning:  { label: 'Commissioning',  color: '#d97706', bg: '#fffbeb' },
  in_om:          { label: 'In O&M',         color: '#059669', bg: '#ecfdf5' },
  suspended:      { label: 'Suspended',      color: '#dc2626', bg: '#fef2f2' },
  decommissioned: { label: 'Decommissioned', color: '#6b7280', bg: '#f3f4f6' },
};

export const ASSET_TYPES = [
  { value: 'block',           label: 'Block / Array Block' },
  { value: 'zone',            label: 'Zone / Sub-Array' },
  { value: 'inverter',        label: 'Inverter' },
  { value: 'combiner_box',    label: 'DC Combiner Box' },
  { value: 'mppt',            label: 'MPPT Input' },
  { value: 'string',          label: 'PV String' },
  { value: 'transformer',     label: 'Transformer' },
  { value: 'mv_switchgear',   label: 'MV Switchgear' },
  { value: 'weather_station', label: 'Weather Station' },
  { value: 'pyranometer',     label: 'Pyranometer' },
  { value: 'meter',           label: 'Energy Meter' },
  { value: 'cctv',            label: 'CCTV / Security' },
  { value: 'fence',           label: 'Perimeter Fence / Civil' },
  { value: 'bop_other',       label: 'BOP / Other Equipment' },
];

export const ASSET_STATUS_META = {
  operational:       { label: 'Operational',       color: '#059669', bg: '#ecfdf5' },
  degraded:          { label: 'Degraded',          color: '#d97706', bg: '#fffbeb' },
  faulty:            { label: 'Faulty',            color: '#dc2626', bg: '#fef2f2' },
  under_maintenance: { label: 'Under Maintenance', color: '#7c3aed', bg: '#f5f3ff' },
  decommissioned:    { label: 'Decommissioned',    color: '#6b7280', bg: '#f3f4f6' },
};

export const FAULT_CATEGORIES = [
  { value: 'inverter_trip',   label: 'Inverter Trip / Fault' },
  { value: 'string_fault',    label: 'String / Fuse / MC4 Fault' },
  { value: 'combiner_box',    label: 'DC Combiner / SPD Fault' },
  { value: 'grid_outage',     label: 'Grid Outage / Utility Trip' },
  { value: 'transformer',     label: 'Transformer / MV Switchgear' },
  { value: 'weather_station', label: 'Weather Station / Pyranometer' },
  { value: 'comms_scada',     label: 'SCADA / Monitoring Portal Comms' },
  { value: 'civil_security',  label: 'Civil / Fence / Security' },
  { value: 'other',           label: 'Other' },
];

export const formatCapacity = (kwp) => {
  const num = Number(kwp || 0);
  if (num >= 1000) return `${(num / 1000).toFixed(2)} MWp`;
  return `${num.toLocaleString()} kWp`;
};

export const formatCurrencyLkr = (val) => {
  const num = Number(val || 0);
  if (num >= 1_000_000) return `LKR ${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `LKR ${(num / 1_000).toFixed(1)}k`;
  return `LKR ${num.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
};

export const formatDurationMinutes = (mins) => {
  if (mins === null || mins === undefined) return '—';
  const m = Number(mins);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h < 24) return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  const d = Math.floor(h / 24);
  const remH = h % 24;
  return remH > 0 ? `${d}d ${remH}h` : `${d}d`;
};
