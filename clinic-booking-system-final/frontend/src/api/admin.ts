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

