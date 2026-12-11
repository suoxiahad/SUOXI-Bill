export interface Patient {
  id: string;
  serialNo?: string;
  name: string;
  phone: string;
  age?: number | string;
  gender?: 'Male' | 'Female' | 'Other' | string;
  address?: string;
  doctorName?: string;
  profession?: string;
  preDoctorName?: string;
  postDoctorName?: string;
  preConsultationAt?: string;
  postConsultationAt?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  department?: string;
  status: 'Pending Counseling' | 'Quotation Created' | 'Treatment Ongoing' | 'Completed' | 'Pre Consultation' | 'Post Consultation' | string;
  isConfirmed?: boolean;
  confirmedAt?: string;
  consultationSerial?: number | null;
  consultationStatus?: 'Pre Consultation' | 'Post Consultation' | string;
  createdAt: string;
  notes?: string; // Remark / Disease / Medical Condition
  remark?: string;
  consultationComment?: string;
  postConsultationConfirmed?: boolean;
  postConfirmedAt?: string;
  quotationCreated?: boolean;
  isOnHold?: boolean;
  heldAt?: string;
  holdReason?: string;

  // Instant Patient & ED tracking
  isInstant?: boolean;
  instantFee?: number; // 2000 BDT for instant patients, 0 / free (-) for regular
  isEd?: boolean;      // Erectile Dysfunction specialized patient
  bookingMethod?: string;
  patientFollowUp?: string;
  softwareEntry?: 'Yes' | 'No' | '' | string;
  hnNumber?: string;
  entrySource?: 'crm' | 'excel' | 'instant' | '' | string;
  createdByName?: string;
  createdByUsername?: string;
  pathologyStatus?: 'Yes' | 'No' | '';
  pathologyUpdatedAt?: string;
  pathologyUpdatedBy?: string;
  organicStatus?: 'Yes' | 'No' | '';
  organicUpdatedAt?: string;
  organicUpdatedBy?: string;
  nutritionStatus?: 'Yes' | 'No' | '';
  nutritionUpdatedAt?: string;
  nutritionUpdatedBy?: string;
  crmEditHistory?: CrmEditHistoryEntry[];
}

export interface CrmFieldChange {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export interface CrmEditHistoryEntry {
  id: string;
  editedAt: string;
  editedByName: string;
  editedByUsername: string;
  editedByRole: string;
  action: 'created' | 'updated';
  changes: CrmFieldChange[];
}

export const isPatientCrmEntry = (p?: Pick<Patient, 'entrySource'> | null): boolean =>
  Boolean(p && p.entrySource === 'crm');

export const isPatientVisibleInAppointments = (
  p?: Pick<Patient, 'entrySource' | 'patientFollowUp' | 'isConfirmed' | 'isOnHold'> | null
): boolean => {
  if (!p) return false;
  if (p.entrySource !== 'crm') return true;
  if (String(p.patientFollowUp || '').trim().toLowerCase() === 'will come') return true;
  if (Boolean(p.isConfirmed) || Boolean(p.isOnHold)) return true;
  return false;
};

export const BOOKING_METHOD_OPTIONS = [
  'Phone GP',
  'Phone BL',
  'IP Call',
  'WhatsApp',
  'Imo Call',
  'Telegram',
  'Messenger',
  'Dr. Sir Page',
  'MBBS',
  'Hospital Page',
  'Ai Sensy WhatsApp',
  'Tidio'
] as const;

export const PATIENT_FOLLOW_UP_OPTIONS = [
  'Will Come',
  "Won't Come",
  'Will Come Later',
  'No Receive',
  'Phone Off',
  'Number Busy',
  'Waiting',
  'Will Inform by Call'
] as const;

export const SOFTWARE_ENTRY_OPTIONS = ['Yes', 'No'] as const;

export const DISEASE_OPTIONS = [
  'Allergic Rhinitis',
  'Ankle Pain',
  'Asthma',
  'Autism',
  'Back and knee pain',
  'Back Pain',
  "Bell's Palsy",
  'Body Aches',
  'Bone Loss',
  'Carpal Tunnel Syndrome',
  'Cervical Spondylosis',
  'Chronic Cough',
  'Deafness',
  'Dementia',
  'Depression',
  'Diabetic Gangrene',
  'Difficulty Swallowing',
  'Disc Prolapse',
  'DMD',
  'Earache',
  'Erectile Dysfunction (ED)',
  'Excessive Salivation',
  'Fatty Liver',
  'Fibromyalgia',
  'Finger Pain',
  'Frozen Shoulder',
  'Gas Problem',
  'Gouty Arthritis',
  'Hair Problem',
  'Hand Numbness',
  'Hand Pain',
  'Hand Tingling',
  'Headache',
  'Hearing Loss',
  'IBD',
  'IBS',
  'Insomnia',
  'Intellectual Disability',
  'Joint Pain',
  'Knee Pain',
  'L4-L5',
  'L4-L5 Problem',
  'Leg Pain',
  'Leg Paralysis',
  'Leg Swelling',
  'Leg Tingling',
  'Loss of Appetite',
  'Low Back Pain',
  'Lumbar Spondylosis',
  'Male Sexual Dysfunction',
  'Migraine',
  'MND',
  'Muscle Pain',
  'Muscle Weakness',
  'Neck Pain',
  'Nerve Compression',
  'Nerve Problem',
  'Obesity',
  'Osteoarthritis',
  'Ozone Therapy',
  'Paralysis',
  'PCOS',
  'Plantar Fasciitis',
  'PLID',
  'Premature Ejaculation',
  'Pruritus (Itching)',
  'Rheumatoid Arthritis',
  'Sciatica',
  'Sexual Disease',
  'Shoulder Pain',
  'Slurred Speech',
  'Snoring',
  'Sore Throat',
  'Spinal pain',
  'Spine Pain',
  'Sprain',
  'Stiff Neck',
  'Stroke',
  'Tennis Elbow',
  'Thyroid Disease',
  'Tinnitus',
  'Trigeminal Neuralgia',
  'Varicose Veins',
  'Waist to leg pain',
  'Wrist Joint Pain'
] as const;

export interface IndividualTreatment {
  id: string;
  treatmentName: string;
  unitCost: number; // Cost per session
  sessions: number; // Number of sessions
  discountPercent: number; // Discount percentage (%)
  discountAmount: number; // Discount amount
  totalCost: number; // Total cost
  discountType?: 'percent' | 'fixed';
  isIndoorFree?: boolean;
  fixedDiscountAmount?: number;
  outdoorDiscountPercent?: number;
}

export interface AdditionalTreatment {
  id: string;
  treatmentName: string;
  unitCost: number; // Cost per session
  sessions: number; // Number of sessions
  discountPercent: number; // Discount percentage (%)
  discountAmount: number; // Discount amount
  totalCost: number; // Total cost
  discountType?: 'percent' | 'fixed';
  isRatioBased?: boolean; // If true, auto-calculates sessions based on treatmentDays ratio (e.g. 3 sessions per 10 days)
  sessionsPer10Days?: number; // e.g. 3
  description?: string;
  rateNote?: string;
  isIndoorFree?: boolean;
  fixedDiscountAmount?: number;
  outdoorDiscountPercent?: number;
}

export interface OutdoorPackage {
  id: string;
  packageType: '30_day' | '15_day' | 'daily' | 'custom' | string;
  packageName: string; // e.g. 30 Days Comprehensive Package
  totalBaseCost: number;
  discountPercent: number;
  discountAmount: number;
  netCost: number;
  description?: string;
}

export interface IndoorService {
  id: string;
  roomType: 'Single Cabin' | 'Sharing Cabin' | 'AC Ward' | 'Non AC Ward' | 'VIP Suite' | string;
  dailyRate: number; // Daily room rate
  days: number; // Number of days
  totalAmount: number; // Total amount
  remarks?: string;
}

export interface PaymentPhase {
  id: string;
  phaseName: string; // e.g. "1st 10-Days Counseling Payment", "2nd 10-Days Payment", "3rd 10-Days Payment"
  daysOrSessions?: number;
  amount: number | '';
  percentage?: number;
  isPaid?: boolean;
  notes?: string;
}

export interface QuotationCounselingSnapshot {
  showOutdoor?: boolean;
  showIndoor?: boolean;
  customDays?: Record<string, number>;
  customDiscounts?: Record<string, number>;
  foodChargeSelected?: boolean;
  foodChargePerDay?: number;
  includeAdmissionFee?: boolean;
  admissionFee?: number;
  comparedAt?: string;
  // 1-Day Counseling Model fields
  patientAddress?: string;
  advanceCourseDays?: number;
  outdoorDiscountPercent?: number;
  indoorDiscountPercent?: number;
  outdoorTreatments?: IndividualTreatment[];
  indoorTreatments?: IndividualTreatment[];
  outdoorAdditionalTreatments?: AdditionalTreatment[];
  indoorAdditionalTreatments?: AdditionalTreatment[];
}

export interface InvoiceQuotation {
  id: string;
  quotationNumber: string; // e.g. SXH-2026-0001
  patientId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: string | number;
  patientGender?: string;
  patientAddress?: string;
  doctorName?: string;
  createdDate: string;
  createdAt?: string;
  validUntil: string;
  visitNumber?: number;
  visitLabel?: string;
  patientTreatmentMode?: 'outdoor' | 'indoor' | 'both' | 'individual' | '';
  advanceCourseDays?: number;
  outdoorDiscountPercent?: number;
  indoorDiscountPercent?: number;
  
  // Section 1: Individual Treatments
  treatments: IndividualTreatment[];
  treatmentsSubtotal: number;
  
  // Section 2: Outdoor Service Packages
  outdoorPackages: OutdoorPackage[];
  outdoorSubtotal: number;
  
  // Section 3: Indoor Accommodation
  indoorServices: IndoorService[];
  indoorSubtotal: number;

  // Section 4: Additional Treatments & Therapies
  additionalTreatments?: AdditionalTreatment[];
  additionalTreatmentsSubtotal?: number;

  // Additional Fees & Discounts
  admissionFee?: number;
  consultationFee?: number;
  investigationFee?: number;
  overallDiscountPercent: number;
  overallDiscountAmount: number;
  
  // Grand Summary
  grossTotal: number;
  grandTotal: number;
  advancePaid: number;
  dueAmount: number;
  
  // Payment Cycle / Installment Schedule
  paymentPlanMode?: 'full' | '4_cycles' | '10_day_cycles' | '15_day_cycles' | 'custom_phases';
  paymentPhases?: PaymentPhase[];

  paymentStatus: 'Quotation' | 'Estimate' | 'Partial Paid' | 'Fully Paid';
  notes?: string;
  createdBy: string;

  // Saved Counseling / Mode Comparison snapshot (persisted in quotations_v2.packageComparison)
  packageComparison?: QuotationCounselingSnapshot;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: 'treatment' | 'outdoor_package' | 'indoor_room' | 'consultation' | 'additional_treatment';
  defaultPrice: number;
  defaultDiscountPercent?: number;
  fixedDiscountAmount?: number;
  outdoorDiscountPercent?: number;
  outdoorDiscountAmount?: number;
  description?: string;
  rateNote?: string;
  outdoorSessions?: number;
  indoorSessions?: number;
  isIndoorFree?: boolean;
  isRatioBased?: boolean;
  sessionsPer10Days?: number;
  orderIndex?: number;
}

export type UserRole = 'System Admin' | 'Doctor' | 'Call Center' | 'Help Desk' | 'Billing Counter' | 'Pathology' | 'Organic' | 'Nutrition' | 'SSD';

export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  phone?: string;
  token?: string;
}

export interface SmsTemplate {
  id: string;
  name: string;
  body: string;
  label?: 'transactional' | 'promotional';
  updatedAt?: string;
}

export interface SmsSettingsPublic {
  hasApiKey: boolean;
  maskedApiKey: string;
  senderId: string;
  defaultLabel: 'transactional' | 'promotional';
  enabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SmsLogEntry {
  id: string;
  patientId?: string;
  patientName?: string;
  phone: string;
  normalizedPhone: string;
  message: string;
  type: 'text' | 'unicode';
  label: 'transactional' | 'promotional';
  templateId?: string;
  templateName?: string;
  status: 'sent' | 'failed';
  isTest?: boolean;
  shootId?: string;
  gatewayResponse?: string;
  errorCode?: string;
  errorMessage?: string;
  sentByName: string;
  sentByUsername: string;
  sentByRole: string;
  sentAt: string;
}

