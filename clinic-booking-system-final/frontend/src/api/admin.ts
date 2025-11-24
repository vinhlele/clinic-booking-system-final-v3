import { http } from './http';

export type AdminUser = {
  id: number;
  fullName: string;
  email?: string;
  phoneNumber?: string;
  gender?: string;
  degree?: string;
  description?: string;
  experience?: string;
  isEnabled?: boolean; // For tracking enabled/disabled status
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

function pickArray<T = unknown>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (isRecord(data)) {
    if (Array.isArray(data.items)) return data.items as T[];
    if (Array.isArray(data.data)) return data.data as T[];
  }
  return [];
}

function pickString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function pickBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value.toLowerCase() === "true") return true;
    if (value.toLowerCase() === "false") return false;
  }
  return undefined;
}

function normalizeUser(raw: unknown): AdminUser {
  if (!isRecord(raw)) {
    return {
      id: 0,
      fullName: '',
    };
  }
  return {
    id: Number(raw.id ?? 0),
    fullName: pickString(raw.fullName) ?? pickString(raw.name) ?? '',
    email: pickString(raw.email),
    phoneNumber: pickString(raw.phoneNumber),
    gender: pickString(raw.gender),
    degree: pickString(raw.degree),
    description: pickString(raw.description),
    experience: pickString(raw.experience),
    isEnabled: pickBoolean(raw.isEnabled) ?? pickBoolean(raw.isEnable) ?? undefined,
  };
}

function normalizeUserArray(list: unknown[]): AdminUser[] {
  return (list || []).map(normalizeUser);
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const res = await http.get('/admin/users');
  return normalizeUserArray(pickArray(res.data));
}

export async function fetchAdminReceptionists(): Promise<AdminUser[]> {
  const res = await http.get('/admin/receptionists');
  return normalizeUserArray(pickArray(res.data));
}

export async function fetchAdminPatients(): Promise<AdminUser[]> {
  const res = await http.get('/admin/patients');
  return normalizeUserArray(pickArray(res.data));
}

export async function fetchAllUsersIncludingDisabled(): Promise<AdminUser[]> {
  const res = await http.get('/admin/all-including-disabled');
  return normalizeUserArray(pickArray(res.data));
}

export async function fetchDisabledUsers(): Promise<AdminUser[]> {
  const res = await http.get('/admin/disabled');
  return normalizeUserArray(pickArray(res.data));
}

// Ban user (disable)
export async function banUser(userId: number): Promise<void> {
  await http.delete(`/admin/users/${userId}`);
}

// Unban user (activate)
export async function unbanUser(userId: number): Promise<void> {
  await http.post(`/admin/activate/${userId}`);
}

// ====== Doctor Clinical History ======
export type DoctorClinicalHistoryResponse = {
  periodType: 'MONTH' | 'QUARTER' | 'YEAR';
  year: number;
  quarter: number | null;
  month: number | null;
  fromDate: string;
  toDate: string;
  doctorId: number;
  doctorName: string;
  specialtyName: string | null;
  // Core Clinical Metrics
  completedAppointments: number;
  uniquePatients: number;
  averageConsultationsPerDay: number;
  groupSessionsCount: number;
  groupPatientsCount: number;
  totalConsultations: number;
  // Visit Type Breakdown
  newPatientsCount: number;
  reExamCount: number;
  individualConsultationsCount: number;
  groupConsultationsCount: number;
  onlineBookingCount: number;
  walkInCount: number;
  // Time-based Details
  avgConsultationDuration: number | null;
  minConsultationDuration: number | null;
  maxConsultationDuration: number | null;
  morningCompletedCount: number;
  afternoonCompletedCount: number;
  eveningCompletedCount: number;
  consultationsByMonth: Record<string, number> | null;
  consultationsByQuarter: Record<string, number> | null;
  consultationsByDayOfWeek: Record<string, number>;
  // Patient Mix
  avgVisitsPerPatient: number;
  returningPatientsCount: number;
  // Trend & Growth
  consultationGrowthRate: number;
  // Context Metrics
  noShowCountForDoctor: number;
  cancelledAfterConfirmCountForDoctor: number;
  nonVisitedRate: number;
  // Group Health Details
  groupHealthRequests?: GroupHealthRequestDetail[];
  // New Metrics
  completionRate: number | null; // Tỉ lệ hoàn thành cuộc hẹn
  shiftsWithAppointments: number; // Tổng số ca có appointment
  shiftsWithoutAppointments: number; // Tổng số ca đã đăng ký nhưng không có appointment
  cancelledShiftsCount: number; // Số ca làm việc mà bác sĩ đã hủy
  // Patient Demographics
  ageGroupBreakdown?: Record<string, number>; // "0-16" -> count, "16-25" -> count, etc.
  genderBreakdown?: Record<string, number>; // "Male" -> count, "Female" -> count, etc.
};

export type GroupHealthRequestDetail = {
  requestId: number;
  groupName: string;
  preferredDate: string;
  totalPatients: number;
  shiftsUsed: number;
  partsCount: number;
};

export async function fetchDoctorClinicalHistory(
  doctorId: number,
  periodType: 'MONTH' | 'QUARTER' | 'YEAR',
  year: number,
  quarter?: number,
  month?: number
): Promise<DoctorClinicalHistoryResponse> {
  const params = new URLSearchParams({
    doctorId: doctorId.toString(),
    periodType,
    year: year.toString(),
  });
  
  if (periodType === 'QUARTER' && quarter !== undefined) {
    params.append('quarter', quarter.toString());
  }
  
  if (periodType === 'MONTH' && month !== undefined) {
    params.append('month', month.toString());
  }

  const res = await http.get(`/admin/statistics/clinical-history?${params.toString()}`);
  // Backend returns ApiResponse { message, data: DoctorClinicalHistoryResponse }
  return res.data.data || res.data;
}

// ====== All Doctors Clinical History ======
export type DoctorClinicalHistoryItem = {
  doctorId: number;
  doctorName: string;
  specialtyId?: number | null;
  specialtyName: string | null;
  completedAppointments: number;
  uniquePatients: number;
  averageConsultationsPerDay: number;
  groupSessionsCount: number;
  groupPatientsCount: number;
  totalConsultations: number;
  newPatientsCount: number;
  reExamCount: number;
  individualConsultationsCount: number;
  groupConsultationsCount: number;
  onlineBookingCount: number;
  walkInCount: number;
  avgConsultationDuration: number | null;
  morningCompletedCount: number;
  afternoonCompletedCount: number;
  eveningCompletedCount: number;
  avgVisitsPerPatient: number;
  consultationGrowthRate: number;
  noShowCountForDoctor: number;
  cancelledAfterConfirmCountForDoctor: number;
  nonVisitedRate: number;
  completedRate: number | null;
};

export type AllDoctorsClinicalHistoryResponse = {
  periodType: 'QUARTER' | 'YEAR';
  year: number;
  quarter: number | null;
  fromDate: string;
  toDate: string;
  items: DoctorClinicalHistoryItem[];
  ageGroupBreakdown: Record<string, number>; // "0-16" -> count, "16-25" -> count, etc.
  genderBreakdown: Record<string, number>; // "Male" -> count, "Female" -> count, etc.
  consultationsByMonth?: Record<string, number> | null; // "2025-01" -> count, "2025-02" -> count, etc.
};

export async function fetchAllDoctorsClinicalHistory(
  periodType: 'QUARTER' | 'YEAR',
  year: number,
  quarter?: number
): Promise<AllDoctorsClinicalHistoryResponse> {
  const params = new URLSearchParams({
    periodType,
    year: year.toString(),
  });
  
  if (periodType === 'QUARTER' && quarter !== undefined) {
    params.append('quarter', quarter.toString());
  }

  const res = await http.get(`/admin/statistics/clinical-history/all?${params.toString()}`);
  return res.data.data || res.data;
}

// ====== Specialty Clinical History ======
export type SpecialtyClinicalHistoryResponse = {
  periodType: 'QUARTER' | 'YEAR';
  year: number;
  quarter: number | null;
  fromDate: string;
  toDate: string;
  specialtyId: number;
  specialtyName: string;
  items: DoctorClinicalHistoryItem[];
  // Summary totals
  totalDoctors: number;
  totalConsultations: number;
  totalUniquePatients: number;
  totalNewPatients: number;
  totalGroupPatients: number;
  totalGroupSessions: number;
  avgConsultationsPerDoctorPerDay: number;
  consultationsGrowth: number;
  // Breakdowns
  ageGroupBreakdown: Record<string, number>;
  genderBreakdown: Record<string, number>;
  consultationsByMonth?: Record<string, number> | null; // "2025-01" -> count, "2025-02" -> count, etc.
};

export async function fetchSpecialtyClinicalHistory(
  specialtyId: number,
  periodType: 'QUARTER' | 'YEAR',
  year: number,
  quarter?: number
): Promise<SpecialtyClinicalHistoryResponse> {
  const params = new URLSearchParams({
    specialtyId: specialtyId.toString(),
    periodType,
    year: year.toString(),
  });
  
  if (periodType === 'QUARTER' && quarter !== undefined) {
    params.append('quarter', quarter.toString());
  }

  const res = await http.get(`/admin/statistics/clinical-history/specialty?${params.toString()}`);
  return res.data.data || res.data;
}

/**
 * Export PDF from backend
 */
export async function exportClinicalHistoryPdf(
  type: 'overview' | 'specialty' | 'doctor',
  params: {
    periodType: string;
    year: number;
    quarter?: number;
    month?: number;
    specialtyId?: number;
    doctorId?: number;
  }
): Promise<Blob> {
  const queryParams = new URLSearchParams({
    periodType: params.periodType,
    year: params.year.toString(),
  });
  if (params.quarter) queryParams.append('quarter', params.quarter.toString());
  if (params.month) queryParams.append('month', params.month.toString());
  if (params.specialtyId) queryParams.append('specialtyId', params.specialtyId.toString());
  if (params.doctorId) queryParams.append('doctorId', params.doctorId.toString());

  const endpoint = type === 'overview' 
    ? '/admin/statistics/clinical-history/pdf/overview'
    : type === 'specialty'
    ? '/admin/statistics/clinical-history/pdf/specialty'
    : '/admin/statistics/clinical-history/pdf/doctor';

  try {
    const response = await http.get(`${endpoint}?${queryParams.toString()}`, {
      responseType: 'blob',
    });
    
    // Check if response is actually an error (JSON error wrapped in blob)
    if (response.data instanceof Blob && response.data.type === 'application/json') {
      const text = await response.data.text();
      const errorData = JSON.parse(text);
      throw new Error(errorData.message || errorData.error || 'Lỗi khi tạo PDF');
    }
    
    return response.data;
  } catch (error: any) {
    // If it's a blob that's actually JSON error, parse it
    if (error.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        const errorData = JSON.parse(text);
        throw new Error(errorData.message || errorData.error || 'Lỗi khi tạo PDF');
      } catch (parseError) {
        // Not JSON, check if it's a text error
        try {
          const text = await error.response.data.text();
          if (text) {
            throw new Error(text || 'Lỗi khi tạo PDF');
          }
        } catch {
          // Not text either, use status code
          const status = error.response?.status;
          throw new Error(`Lỗi ${status || 'không xác định'} khi tạo PDF`);
        }
      }
    }
    // If it's a regular error with status code
    if (error.response?.status) {
      const status = error.response.status;
      const errorMessage = error.response?.data?.message || error.message || `Lỗi ${status} khi tạo PDF`;
      throw new Error(errorMessage);
    }
    throw error;
  }
}

