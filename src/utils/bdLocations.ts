import {
  getDistricts,
  getUpazilasByDistrict,
  getDhakaAreas,
  District
} from 'bangladesh-geojson';

export interface BdDistrictOption {
  id: string;
  name: string;
  bnName: string;
  label: string;
}

export interface BdUpazilaOption {
  value: string;
  label: string;
  bnName: string;
  group?: 'city' | 'upazila';
}

const rawDistricts: District[] = getDistricts();

// Put Dhaka first for quick hospital desk access, followed by all other 63 districts alphabetically
export const BD_DISTRICT_OPTIONS: BdDistrictOption[] = [...rawDistricts]
  .sort((a, b) => {
    if (a.id === '1') return -1;
    if (b.id === '1') return 1;
    return a.name.localeCompare(b.name);
  })
  .map((d) => ({
    id: d.id,
    name: d.name,
    bnName: d.bn_name,
    label: d.name
  }));

const districtByLowerName = new Map<string, District>();
for (const d of rawDistricts) {
  districtByLowerName.set(d.name.trim().toLowerCase(), d);
  if (d.bn_name) {
    districtByLowerName.set(d.bn_name.trim().toLowerCase(), d);
  }
}

export function findBdDistrict(districtName?: string): District | undefined {
  if (!districtName) return undefined;
  return districtByLowerName.get(districtName.trim().toLowerCase());
}

export function getUpazilaOptionsForDistrict(districtName?: string): BdUpazilaOption[] {
  const district = findBdDistrict(districtName);
  if (!district) return [];

  const districtUpazilas = getUpazilasByDistrict(district.id)
    .map((u) => ({
      value: u.name.trim(),
      bnName: u.bn_name?.trim() || '',
      label: u.name.trim(),
      group: 'upazila' as const
    }))
    .sort((a, b) => a.value.localeCompare(b.value));

  // For Dhaka District (id: "1"), include both Dhaka City areas (Dhanmondi, Gulshan, Uttara, Mirpur, etc.)
  // and Dhaka District rural upazilas (Savar, Dhamrai, Keraniganj, Dohar, Nawabganj).
  if (district.id === '1') {
    const seen = new Set<string>(districtUpazilas.map((u) => u.value.toLowerCase()));
    const cityAreas: BdUpazilaOption[] = [];

    for (const area of getDhakaAreas()) {
      const cleanName = area.name?.trim();
      if (!cleanName) continue;
      const key = cleanName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const cleanBn = area.bn_name?.trim() || '';
      cityAreas.push({
        value: cleanName,
        bnName: cleanBn,
        label: cleanName,
        group: 'city'
      });
    }

    cityAreas.sort((a, b) => a.value.localeCompare(b.value));
    return [...cityAreas, ...districtUpazilas];
  }

  return districtUpazilas;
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

  // Check if the last segment matches a Bangladesh district
  const lastSeg = segments[segments.length - 1];
  const matchedDistrict = findBdDistrict(lastSeg);

  if (matchedDistrict) {
    const upazilaOpts = getUpazilaOptionsForDistrict(matchedDistrict.name);
    if (segments.length >= 2) {
      const prevSeg = segments[segments.length - 2];
      const matchedUpazila = upazilaOpts.find(
        (u) =>
          u.value.toLowerCase() === prevSeg.toLowerCase() ||
          (u.bnName && u.bnName.toLowerCase() === prevSeg.toLowerCase())
      );

      if (matchedUpazila) {
        return {
          district: matchedDistrict.name,
          upazila: matchedUpazila.value,
          detail: segments.slice(0, -2).join(', ')
        };
      }
    }

    return {
      district: matchedDistrict.name,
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
