import { http } from "./http";

export type ShiftType = "MORNING" | "AFTERNOON" | "EVENING";

export type DoctorShift = {
  id: number;
  date: string; // ISO yyyy-mm-dd
  shift: ShiftType;
  startTime?: string;
  endTime?: string;
  maxPatients?: number;
  note?: string;
};

export type AdminShift = {
  id: number;
  date: string;
  shiftType: ShiftType;
  doctorId?: number;
  doctorName?: string;
  specialtyName?: string;
};

export type CreateShiftPayload = {
  date: string; // yyyy-mm-dd
  shift: ShiftType;
  maxPatients?: number;
  note?: string;
  repeatWeekly?: boolean;
  repeatCount?: number; // 0..3
};

function pickArray<T = any>(data: any): T[] {
  if (Array.isArray(data)) return data as T[];
  if (Array.isArray(data?.data)) return data.data as T[];
  if (Array.isArray(data?.items)) return data.items as T[];
  return [];
}
function pickObject<T = any>(data: any): T {
  if (data?.data && typeof data.data === "object") return data.data as T;
  return data as T;
}

export async function fetchMyShifts(week?: "current" | "next"): Promise<DoctorShift[]> {
  const qs = week ? `?week=${encodeURIComponent(week)}` : "";
  const res = await http.get(`/shifts/my${qs}`);
  return pickArray<DoctorShift>(res.data);
}

export async function createShift(payload: CreateShiftPayload): Promise<number | DoctorShift> {
  const res = await http.post(`/shifts/create`, payload);
  return pickObject(res.data);
}

export async function fetchShiftsInWeek(startISO: string, endISO: string): Promise<AdminShift[]> {
  const res = await http.get(`/shifts/admin/week?start=${encodeURIComponent(startISO)}&end=${encodeURIComponent(endISO)}`);
  return pickArray<AdminShift>(res.data);
}


