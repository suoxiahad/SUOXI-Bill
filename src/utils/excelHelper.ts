import * as XLSX from 'xlsx';
import { getActiveUser, notifyAuthExpiredIfNeeded } from './storage';

export interface ParsedExcelPatient {
  serialNo?: string;
  name: string;
  gender: string;
  age: string;
  phone: string;
  phoneNote?: string;
  isUnusualPhone?: boolean;
  address?: string;
  remark: string;
  notes?: string;
  doctorName?: string;
  appointmentDate?: string;
  isInstant?: boolean;
  instantFee?: number;
  isEd?: boolean;
}

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9'
};

function convertBnDigits(val: any): string {
  return String(val ?? '').replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] || ch);
}

export function normalizeExcelPhoneCell(rawInput: any): {
  phone: string;
  extraNote: string;
  isUnusualPhone: boolean;
} {
  const rawText = convertBnDigits(rawInput).replace(/\s+/g, ' ').trim();
  if (!rawText) {
    return { phone: '', extraNote: '', isUnusualPhone: false };
  }

  const mobileRegex = /(?:\+?880|880|0)?1[3-9](?:[\s\-\.]*\d){8}/g;
  const matches = rawText.match(mobileRegex) || [];
  const normalizedNumbers: string[] = [];

  for (const m of matches) {
    const digits = m.replace(/\D/g, '');
    let norm = '';
    if (digits.startsWith('8801') && digits.length >= 13) {
      norm = '0' + digits.slice(3, 13);
    } else if (digits.startsWith('1') && digits.length === 10) {
      norm = '0' + digits;
    } else if (digits.startsWith('01') && digits.length >= 11) {
      norm = digits.slice(0, 11);
    }
    if (norm.length === 11 && !normalizedNumbers.includes(norm)) {
      normalizedNumbers.push(norm);
    }
  }

  if (normalizedNumbers.length > 0) {
    const leftoverText = rawText
      .replace(mobileRegex, ' ')
      .replace(/^[\s,;:/\|\-\(\)]+|[\s,;:/\|\-\(\)]+$/g, '')
      .replace(/[\s,;:/\|\-]+/g, ' ')
      .trim();

    const extraParts: string[] = [];
    if (normalizedNumbers.length > 1) {
      extraParts.push(`Alt Phone: ${normalizedNumbers.slice(1).join(', ')}`);
    }
    if (leftoverText && !/^(?:phone|mobile|cell|no|num|contact)$/i.test(leftoverText)) {
      extraParts.push(`Phone Note: ${leftoverText}`);
    }

    return {
      phone: normalizedNumbers[0],
      extraNote: extraParts.join(' | '),
      isUnusualPhone: normalizedNumbers.length > 1 || Boolean(leftoverText)
    };
  }

  const fallbackPhone = rawText.length > 90 ? rawText.slice(0, 90).trim() : rawText;
  const extraNote = rawText.length > 90 ? `Full Phone Info: ${rawText}` : '';
  return {
    phone: fallbackPhone,
    extraNote,
    isUnusualPhone: true
  };
}

export interface ParseExcelResult {
  success: boolean;
  data: ParsedExcelPatient[];
  error?: string;
  totalFound: number;
}

/**
 * Parses an uploaded Excel (.xlsx, .xls, .csv) appointment file.
 */
export async function parseExcelAppointmentFile(file: File): Promise<ParseExcelResult> {
  try {
    const dataBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(dataBuffer, { type: 'array' });

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return {
        success: false,
        data: [],
        error: 'The uploaded Excel file contains no readable sheets.',
        totalFound: 0,
      };
    }

    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];

    // Convert sheet to 2D Array matrix for flexible header & row detection
    const matrix = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' });

    if (!matrix || matrix.length === 0) {
      return {
        success: false,
        data: [],
        error: 'The uploaded Excel sheet appears to be empty.',
        totalFound: 0,
      };
    }

    const patients = parseExcelMatrixData(matrix);

    if (patients.length === 0) {
      // Backend API fallback check
      return await parseExcelViaBackend(file);
    }

    return {
      success: true,
      data: patients,
      totalFound: patients.length,
    };
  } catch (err: any) {
    console.warn('Local Excel parse error, attempting backend API fallback:', err);
    return await parseExcelViaBackend(file);
  }
}

/**
 * Universal 2D Matrix parser for hospital call-center spreadsheets.
 * Handles title banners, merged headers, Bengali/English column titles, and varying column positions.
 */
export function parseExcelMatrixData(matrix: any[][]): ParsedExcelPatient[] {
  let headerRowIdx = -1;
  let maxScore = 0;

  // Scan the top 25 rows to detect the Header Row dynamically
  for (let r = 0; r < Math.min(matrix.length, 25); r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    let score = 0;

    row.forEach((cell) => {
      const str = String(cell || '').trim().toLowerCase();
      if (/(patient\s*name|patient|customer|client|full\s*name|rogir?\s*nam|রোগীর\s*নাম|রোগী|^name$|^নাম$)/i.test(str) && !/doctor|agent|user|disease/i.test(str)) score += 3;
      if (/(contact|phone|mobile|cell|কন্টাক্ট|মোবাইল|ফোন|যোগাযোগ|নাম্বার|number|num)/i.test(str)) score += 3;
      if (/(age|yrs|years|y\.o|বয়স|বযস)/i.test(str)) score += 1;
      if (/(gender|sex|লিঙ্গ|জেন্ডার)/i.test(str)) score += 1;
      if (/(disease|remark|remarks|condition|problem|note|notes|symptom|illness|complain|রোগের\s*নাম|রোগ|সমস্যা|মন্তব্য|অভিযোগ)/i.test(str)) score += 2;
      if (/(address|location|thana|district|city|addr|ঠিকানা|বাসা|এলাকা|লোকেশন|জেলা|থানা)/i.test(str)) score += 2;
      if (/(instant|ইন্সট্যান্ট|visit\s*fee|ভিজিট\s*ফি|fee|2000)/i.test(str)) score += 2;
      if (/(\bed\b|^ed$|ed\s*patient|erectile|ইরেক্টাইল|ইডি)/i.test(str)) score += 2;
    });

    if (score > maxScore && score >= 2) {
      maxScore = score;
      headerRowIdx = r;
    }
  }

  let serialCol = -1;
  let nameCol = -1;
  let phoneCol = -1;
  let ageCol = -1;
  let genderCol = -1;
  let addressCol = -1;
  let remarkCol = -1;
  let instantCol = -1;
  let edCol = -1;

  if (headerRowIdx !== -1) {
    const hRow = matrix[headerRowIdx];
    hRow.forEach((cell, idx) => {
      const str = String(cell || '').trim().toLowerCase();
      if (!str) return;

      if (/(serial\s*no|serial|sl\s*no|sl\.?\s*no|sl|ক্রমিক\s*নং|ক্রমিক|s\/n|sl\.|s\/l)/i.test(str) && serialCol === -1) {
        serialCol = idx;
      } else if (/(contact|phone|mobile|cell|কন্টাক্ট|মোবাইল|ফোন|যোগাযোগ|নাম্বার|number)/i.test(str) && phoneCol === -1) {
        phoneCol = idx;
      } else if (/(patient\s*name|patient|customer|client|full\s*name|rogir?\s*nam|রোগীর\s*নাম|রোগী|^name$|^নাম$)/i.test(str) && !/doctor|agent|user|disease|remark|problem/i.test(str) && nameCol === -1) {
        nameCol = idx;
      } else if (/(instant|ইন্সট্যান্ট|instant\s*fee|visit\s*fee|ভিজিট\s*ফি|fee|2000)/i.test(str) && instantCol === -1) {
        instantCol = idx;
      } else if (/(\bed\b|^ed$|ed\s*patient|erectile|ইরেক্টাইল|ইডি)/i.test(str) && edCol === -1) {
        edCol = idx;
      } else if (/(disease|remark|remarks|condition|problem|note|notes|symptom|illness|complain|রোগের\s*নাম|রোগ|সমস্যা|মন্তব্য|অভিযোগ)/i.test(str) && remarkCol === -1) {
        remarkCol = idx;
      } else if (/(age|yrs|years|y\.o|বয়স|বযস)/i.test(str) && ageCol === -1) {
        ageCol = idx;
      } else if (/(gender|sex|লিঙ্গ|জেন্ডার)/i.test(str) && genderCol === -1) {
        genderCol = idx;
      } else if (/(address|location|thana|district|city|addr|ঠিকানা|বাসা|এলাকা|লোকেশন|জেলা|থানা)/i.test(str) && addressCol === -1) {
        addressCol = idx;
      }
    });
  }

  const extracted: ParsedExcelPatient[] = [];
  const startRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 0;

  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r];
    if (!Array.isArray(row) || row.length === 0) continue;

    let rawSerial = serialCol !== -1 ? String(row[serialCol] || '').trim() : '';
    let name = nameCol !== -1 ? String(row[nameCol] || '').trim() : '';
    let phone = phoneCol !== -1 ? String(row[phoneCol] || '').trim() : '';
    let age = ageCol !== -1 ? String(row[ageCol] || '').trim() : '';
    let gender = genderCol !== -1 ? String(row[genderCol] || '').trim() : '';
    let address = addressCol !== -1 ? String(row[addressCol] || '').trim() : '';
    let remark = remarkCol !== -1 ? String(row[remarkCol] || '').trim() : '';
    let rawInstant = instantCol !== -1 ? String(row[instantCol] || '').trim() : '';
    let rawEd = edCol !== -1 ? String(row[edCol] || '').trim() : '';
    let doctorName = '';
    let appointmentDate = '';

    // Cell-level heuristic scan if any essential column was missed
    row.forEach((cell, cIdx) => {
      const val = String(cell || '').trim();
      if (!val) return;

      // Detect Phone Number
      const cleanedCellStr = val.replace(/[\s\-\(\)\.]/g, '');
      const pMatch = val.match(/(?:\+?880|880|0)?1[3-9]\d{8}\b/) || cleanedCellStr.match(/(?:\+?880|880|0)?1[3-9]\d{8}\b/);
      if (pMatch && !phone) {
        phone = pMatch[0];
      }

      // Detect Gender
      if (!gender) {
        const gMatch = val.match(/\b(FEMALE|MALE|Female|Male|F|M|নারী|পুরুষ)\b/i);
        if (gMatch && !/patient|doctor|department/i.test(val)) {
          const gUpper = gMatch[1].toUpperCase();
          if (gUpper.startsWith('F') || gUpper.includes('নারী')) gender = 'Female';
          else if (gUpper.startsWith('M') || gUpper.includes('পুরুষ')) gender = 'Male';
        }
      }

      // Detect Age (1-115)
      if (!age && cIdx !== phoneCol && cIdx !== nameCol && cIdx !== instantCol && cIdx !== edCol) {
        const aMatch = val.match(/\b(\d{1,3})\s*(?:yrs|years|y|y\.o|y\/o|y\.|বছর)?\b/i);
        if (aMatch) {
          const num = parseInt(aMatch[1], 10);
          if (num >= 1 && num <= 115) {
            age = String(num);
          }
        }
      }

      // Detect Instant cell if column was not explicitly matched in header
      if (instantCol === -1 && !rawInstant) {
        if (/^(?:2000|2,000|২০০০|2000\/=)$/i.test(val)) {
          rawInstant = val;
        }
      }

      // Detect ED cell if column was not explicitly matched in header
      if (edCol === -1 && !rawEd) {
        if (/^(?:ed|ইডি)$/i.test(val)) {
          rawEd = val;
        }
      }

      // Detect Patient Name fallback
      if (!name && cIdx !== phoneCol && cIdx !== ageCol && cIdx !== remarkCol && cIdx !== genderCol && cIdx !== serialCol && cIdx !== instantCol && cIdx !== edCol) {
        const isNumeric = /^\d+$/.test(val);
        const isPhone = /(?:\+?880|880|0)?1[3-9]\d{8}/.test(cleanedCellStr);
        const isKeywords = /male|female|new patient|followup|robin|alamin|rakibul|completed|pending|cancel/i.test(val);
        if (val.length >= 2 && !isNumeric && !isPhone && !isKeywords) {
          name = val;
        }
      }

      // Detect Disease / Remark fallback
      if (!remark && cIdx !== phoneCol && cIdx !== nameCol && cIdx !== ageCol && cIdx !== genderCol && cIdx !== instantCol && cIdx !== edCol) {
        const isNumeric = /^\d+$/.test(val);
        const isPhone = /(?:\+?880|880|0)?1[3-9]\d{8}/.test(cleanedCellStr);
        if (
          val.length >= 3 &&
          !isNumeric &&
          !isPhone &&
          !/male|female|new patient|completed|robin|alamin|pending|cancel/i.test(val)
        ) {
          remark = val;
        }
      }

      // Detect Address fallback
      if (!address && cIdx !== phoneCol && cIdx !== nameCol && cIdx !== ageCol && cIdx !== genderCol && cIdx !== remarkCol && cIdx !== serialCol && cIdx !== instantCol && cIdx !== edCol) {
        const isNumeric = /^\d+$/.test(val);
        const isPhone = /(?:\+?880|880|0)?1[3-9]\d{8}/.test(cleanedCellStr);
        if (
          val.length >= 3 &&
          !isNumeric &&
          !isPhone &&
          /(dhaka|chittagong|sylhet|rajshahi|khulna|barishal|rangpur|mymensingh|uttara|dhanmondi|mirpur|gulshan|banani|mohammadpur|badda|rampura|motijheel|savar|gazipur|narayanganj|road|sector|block|house|flat|thana|district|ঠিকানা|বাসা|এলাকা|লোকেশন|জেলা|থানা|রোড|বাড়ি)/i.test(val)
        ) {
          address = val;
        }
      }
    });

    // Clean and normalize extracted phone number safely (primary 11-digit BD mobile -> phone, extra numbers/notes -> remark)
    let phoneExtraNote = '';
    let isUnusualPhone = false;
    if (phone) {
      const normPhone = normalizeExcelPhoneCell(phone);
      phone = normPhone.phone;
      phoneExtraNote = normPhone.extraNote;
      isUnusualPhone = normPhone.isUnusualPhone;
    }

    // Clean patient name
    if (name) {
      name = name
        .replace(/^\d+[\.\-\s]*/, '') // remove leading serial number e.g. '1. ', '1 '
        .replace(/\b(female|male|f|m)\b/gi, '') // remove trailing or embedded gender keyword
        .replace(/\s+/g, ' ')
        .trim();
    }

    // Smart Gender Inference from Name if missing
    if (!gender && name) {
      if (/begum|akter|ara|urmi|nahar|sultana|razia|shirin|khatun|bibi|fahmida|farhana|mrs|ms|miss/i.test(name)) {
        gender = 'Female';
      } else {
        gender = 'Male';
      }
    } else if (gender) {
      const gUpper = gender.toUpperCase();
      if (gUpper.includes('FEMALE') || gUpper === 'F' || gUpper.includes('নারী')) gender = 'Female';
      else if (gUpper.includes('MALE') || gUpper === 'M' || gUpper.includes('পুরুষ')) gender = 'Male';
      else gender = 'Other';
    }

    // Normalize age
    if (age) {
      const ageEn = convertBnDigits(age);
      const aMatch = ageEn.match(/(\d{1,3})/);
      age = aMatch ? aMatch[1] : ageEn.slice(0, 30);
    }

    // Determine Instant status (Instant visit fee 2000, regular appointment free -)
    let isInstant = false;
    let instantFee = 0;
    if (rawInstant) {
      if (/2000|2,000|২০০০|yes|true|instant|ইন্সট্যান্ট/i.test(rawInstant) && !/no|free|রেগুলার|regular/i.test(rawInstant)) {
        isInstant = true;
        instantFee = 2000;
      }
    } else if (/instant|2000\s*(?:tk|bdt|টাকা|fee)?|ইন্সট্যান্ট/i.test(remark)) {
      isInstant = true;
      instantFee = 2000;
    }

    // Determine ED status (Erectile Dysfunction patients)
    let isEd = false;
    if (rawEd) {
      if (/^ed$|\bed\b|yes|true|erectile|ইরেক্টাইল|ইডি/i.test(rawEd) && !/no|none|regular|false/i.test(rawEd)) {
        isEd = true;
      }
    } else if (/\b(ed|erectile\s*dysfunction|ইডি)\b/i.test(remark)) {
      isEd = true;
    }

    if (name || phone) {
      const finalName = (name || (phone ? `Patient ${phone}` : `Patient #${extracted.length + 1}`)).slice(0, 190);
      const finalPhone = (phone || '01700000000').slice(0, 95);
      const baseRemark = remark || 'General Assessment';
      const finalRemark = phoneExtraNote
        ? (baseRemark.toLowerCase().includes(phoneExtraNote.toLowerCase()) ? baseRemark : `${baseRemark} | ${phoneExtraNote}`)
        : baseRemark;

      let cleanSerial = '';
      if (rawSerial) {
        const enSerial = convertBnDigits(rawSerial);
        const match = enSerial.match(/\b\d+\b/);
        if (match) cleanSerial = match[0].slice(0, 60);
      }

      extracted.push({
        serialNo: cleanSerial,
        name: finalName,
        gender: (gender || 'Male').slice(0, 30),
        age: (age || '').slice(0, 30),
        phone: finalPhone,
        phoneNote: phoneExtraNote || undefined,
        isUnusualPhone: isUnusualPhone || !phone,
        address: address || '',
        remark: finalRemark,
        doctorName: doctorName || 'Dr. S.M. Shahidul Islam PhD',
        appointmentDate: appointmentDate || new Date().toISOString().split('T')[0],
        isInstant,
        instantFee,
        isEd
      });
    }
  }

  return extracted;
}

async function parseExcelViaBackend(file: File): Promise<ParseExcelResult> {
  try {
    const formData = new FormData();
    formData.append('excelFile', file);

    const user = getActiveUser();
    const headers: Record<string, string> = {};
    if (user && user.token) {
      headers['Authorization'] = `Bearer ${user.token}`;
    }

    const response = await fetch('/api/patients/upload-excel', {
      method: 'POST',
      headers,
      body: formData,
    });

    const responseText = await response.text();
    let result: any = {};
    try {
      result = JSON.parse(responseText);
    } catch {
      return {
        success: false,
        data: [],
        error: `Server response error (${response.status}). Please verify the Excel file format.`,
        totalFound: 0,
      };
    }

    if (response.ok && result.success && Array.isArray(result.patients)) {
      return {
        success: true,
        data: result.patients,
        totalFound: result.patients.length,
      };
    }

    notifyAuthExpiredIfNeeded(response.status, result?.error);

    return {
      success: false,
      data: [],
      error: result.error || 'Failed to parse Excel records. Please check the file format or download the sample Excel template.',
      totalFound: 0,
    };
  } catch (err: any) {
    return {
      success: false,
      data: [],
      error: err.message || 'Error processing Excel file upload.',
      totalFound: 0,
    };
  }
}

/**
 * Generates and downloads a clean Sample Excel (.xlsx) file for testing upload.
 */
export function downloadSampleExcelTemplate(): void {
  const wb = XLSX.utils.book_new();

  const samplePatients = [
    {
      'Serial No.': 1,
      'Patient Name': 'Md. Rafiqul Islam',
      'Age': 52,
      'Contact Number': '01711223344',
      'Address': 'Dhanmondi, Dhaka',
      'Disease Name': 'Severe L4-L5 Back Pain & Sciatica',
      'Instant': '-',
      'ED': '-',
    },
    {
      'Serial No.': 2,
      'Patient Name': 'Nazmun Nahar',
      'Age': 44,
      'Contact Number': '01819876543',
      'Address': 'Mirpur-10, Dhaka',
      'Disease Name': 'Stroke Rehab & Facial Palsy',
      'Instant': '2000',
      'ED': '-',
    },
    {
      'Serial No.': 3,
      'Patient Name': 'Kabir Hossain',
      'Age': 60,
      'Contact Number': '01912345678',
      'Address': 'Uttara Sector-4, Dhaka',
      'Disease Name': 'Erectile Dysfunction & Back Pain',
      'Instant': '-',
      'ED': 'ED',
    },
    {
      'Serial No.': 4,
      'Patient Name': 'Sultana Razia',
      'Age': 38,
      'Contact Number': '01678901234',
      'Address': 'Agrabad, Chattogram',
      'Disease Name': 'Knee Osteoarthritis & Joint Stiffness',
      'Instant': '-',
      'ED': '-',
    },
    {
      'Serial No.': 5,
      'Patient Name': 'Tariqul Alam',
      'Age': 49,
      'Contact Number': '01555667788',
      'Address': 'Zindabazar, Sylhet',
      'Disease Name': 'ED Assessment',
      'Instant': '2000',
      'ED': 'ED',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(samplePatients);

  // Auto-fit column widths
  ws['!cols'] = [
    { wch: 12 }, // Serial No.
    { wch: 26 }, // Patient Name
    { wch: 8 },  // Age
    { wch: 18 }, // Contact Number
    { wch: 24 }, // Address
    { wch: 38 }, // Disease Name
    { wch: 12 }, // Instant
    { wch: 10 }, // ED
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Daily Appointments');

  // Trigger browser file download
  XLSX.writeFile(wb, 'SUO_XI_Hospital_Daily_Appointments_Sample.xlsx');
}
