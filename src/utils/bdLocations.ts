import {
  BD_DISTRICTS,
  BD_DHAKA_CITY_AREAS,
  BD_UPAZILAS_BY_DISTRICT
} from '../data/bdLocationData';

export interface BdDistrictOption {
  id: string;
  name: string;
  label: string;
}

export interface BdUpazilaOption {
  value: string;
  label: string;
  group?: 'city' | 'upazila';
}

export const BD_DISTRICT_OPTIONS: BdDistrictOption[] = BD_DISTRICTS.map((name, idx) => ({
  id: String(idx + 1),
  name,
  label: name
}));

const districtByLowerName = new Map<string, string>();
for (const d of BD_DISTRICTS) {
  districtByLowerName.set(d.trim().toLowerCase(), d);
}

export function findBdDistrict(districtName?: string): string | undefined {
  if (!districtName) return undefined;
  return districtByLowerName.get(districtName.trim().toLowerCase());
}

export function getUpazilaOptionsForDistrict(districtName?: string): BdUpazilaOption[] {
  const canonicalDistrict = findBdDistrict(districtName);
  if (!canonicalDistrict) return [];

  const upazilas = (BD_UPAZILAS_BY_DISTRICT[canonicalDistrict] || []).map((name) => ({
    value: name,
    label: name,
    group: 'upazila' as const
  }));

  if (canonicalDistrict === 'Dhaka') {
    const cityAreas: BdUpazilaOption[] = BD_DHAKA_CITY_AREAS.map((name) => ({
      value: name,
      label: name,
      group: 'city' as const
    }));
    return [...cityAreas, ...upazilas];
  }

  return upazilas;
}

export function buildPatientAddress(params: {
  district?: string;
  upazila?: string;
  detail?: string;
}): string {
  const detail = String(params.detail || '').trim();
  const upazila = String(params.upazila || '').trim();
  const district = String(params.district || '').trim();

  const parts: string[] = [];
  if (detail) parts.push(detail);
  if (upazila && upazila.toLowerCase() !== district.toLowerCase()) {
    parts.push(upazila);
  }
  if (district) parts.push(district);

  return parts.join(', ');
}

export function parsePatientAddress(rawAddress?: string): {
  district: string;
  upazila: string;
  detail: string;
} {
  const clean = String(rawAddress || '').trim();
  if (!clean) {
    return { district: '', upazila: '', detail: '' };
  }

  const segments = clean
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return { district: '', upazila: '', detail: '' };
  }

  const lastSeg = segments[segments.length - 1];
  const matchedDistrict = findBdDistrict(lastSeg);

  if (matchedDistrict) {
    const upazilaOpts = getUpazilaOptionsForDistrict(matchedDistrict);
    if (segments.length >= 2) {
      const prevSeg = segments[segments.length - 2];
      const matchedUpazila = upazilaOpts.find(
        (u) => u.value.toLowerCase() === prevSeg.toLowerCase()
      );

      if (matchedUpazila) {
        return {
          district: matchedDistrict,
          upazila: matchedUpazila.value,
          detail: segments.slice(0, -2).join(', ')
        };
      }
    }

    return {
      district: matchedDistrict,
      upazila: '',
      detail: segments.slice(0, -1).join(', ')
    };
  }

  return {
    district: '',
    upazila: '',
    detail: clean
  };
}
