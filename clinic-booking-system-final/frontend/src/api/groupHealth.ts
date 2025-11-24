import { http } from "./http";

export type GroupHealthRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";

export type GroupHealthRequest = {
  id: number;
  groupName: string;
  phoneNumber: string;
  departments: string;
  preferredDate?: string | null;
  status: GroupHealthRequestStatus;
  createdAt?: string | null;
};

export type GroupHealthRequestInfo = {
  id: number;
  groupName: string;
  phoneNumber: string;
  departments: string;
  preferredDate?: string | null;
  excelFilePath?: string | null;
  status: GroupHealthRequestStatus;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const pickString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const extractArray = (data: unknown): unknown[] => {
  if (Array.isArray(data)) return data;
  if (isRecord(data) && Array.isArray(data.data)) return data.data;
  return [];
};

const normalizeGroupHealthRequest = (raw: unknown): GroupHealthRequest => {
  const record = isRecord(raw) ? raw : {};
  const statusValue = pickString(record.status);
  const status: GroupHealthRequestStatus =
    statusValue === "APPROVED" ? "APPROVED" :
    statusValue === "REJECTED" ? "REJECTED" :
    statusValue === "COMPLETED" ? "COMPLETED" :
    "PENDING";

  return {
    id: Number(record.id ?? 0),
    groupName: pickString(record.groupName) ?? "",
    phoneNumber: pickString(record.phoneNumber) ?? "",
    departments: pickString(record.departments) ?? "",
    preferredDate: pickString(record.preferredDate),
    status,
    createdAt: pickString(record.createdAt),
  };
};

const normalizeGroupHealthRequestInfo = (raw: unknown): GroupHealthRequestInfo => {
  const record = isRecord(raw) ? raw : {};
  const statusValue = pickString(record.status);
  const status: GroupHealthRequestStatus =
    statusValue === "APPROVED" ? "APPROVED" :
    statusValue === "REJECTED" ? "REJECTED" :
    statusValue === "COMPLETED" ? "COMPLETED" :
    "PENDING";

  return {
    id: Number(record.id ?? 0),
    groupName: pickString(record.groupName) ?? "",
    phoneNumber: pickString(record.phoneNumber) ?? "",
    departments: pickString(record.departments) ?? "",
    preferredDate: pickString(record.preferredDate),
    excelFilePath: pickString(record.excelFilePath),
    status,
  };
};

export async function fetchGroupHealthRequests(
  status?: string,
  page: number = 0,
  size: number = 20
): Promise<GroupHealthRequest[]> {
  const params = new URLSearchParams();
  if (status) params.append("status", status);
  params.append("page", String(page));
  params.append("size", String(size));

  const res = await http.get(`/admin/group-health?${params.toString()}`);
  return extractArray(res.data).map(normalizeGroupHealthRequest);
}

export async function fetchGroupHealthRequestById(requestId: number): Promise<GroupHealthRequestInfo> {
  const res = await http.get(`/admin/group-health/${requestId}`);
  return normalizeGroupHealthRequestInfo(res.data);
}

export type DoctorSuggestion = {
  doctorId: number;
  doctorName: string;
  specialtyName: string;
  shiftId: number;
  shiftDate?: string | null;
  shiftType: string;
  maxPatients?: number | null;
  slotsAvailable?: number | null;
  usage?: number | null;
};

export type GroupHealthAnalysisResponse = {
  requestId: number;
  groupName: string;
  phoneNumber?: string | null;
  departments: string;
  preferredDate?: string | null;
  totalMembers: number;
  members: Array<{ name: string; email: string; phone: string }>;
  suggestedDoctors: DoctorSuggestion[];
};

const normalizeDoctorSuggestion = (raw: unknown): DoctorSuggestion => {
  const record = isRecord(raw) ? raw : {};
  return {
    doctorId: Number(record.doctorId ?? 0),
    doctorName: pickString(record.doctorName) ?? "",
    specialtyName: pickString(record.specialtyName) ?? "",
    shiftId: Number(record.shiftId ?? 0),
    shiftDate: pickString(record.shiftDate),
    shiftType: pickString(record.shiftType) ?? "",
    maxPatients: typeof record.maxPatients === "number" ? record.maxPatients : null,
    slotsAvailable: typeof record.slotsAvailable === "number" ? record.slotsAvailable : null,
    usage: typeof record.usage === "number" ? record.usage : null,
  };
};

const normalizeGroupHealthAnalysis = (raw: unknown): GroupHealthAnalysisResponse => {
  const record = isRecord(raw) ? raw : {};
  const members = Array.isArray(record.members) ? record.members : [];
  const suggestedDoctors = Array.isArray(record.suggestedDoctors) ? record.suggestedDoctors : [];

  return {
    requestId: Number(record.requestId ?? 0),
    groupName: pickString(record.groupName) ?? "",
    phoneNumber: pickString(record.phoneNumber),
    departments: pickString(record.departments) ?? "",
    preferredDate: pickString(record.preferredDate),
    totalMembers: typeof record.totalMembers === "number" ? record.totalMembers : 0,
    members: members.map((m: unknown) => {
      const member = isRecord(m) ? m : {};
      return {
        name: pickString(member.name) ?? "",
        email: pickString(member.email) ?? "",
        phone: pickString(member.phone) ?? "",
      };
    }),
    suggestedDoctors: suggestedDoctors.map(normalizeDoctorSuggestion),
  };
};

export async function analyzeGroupHealthRequest(requestId: number): Promise<GroupHealthAnalysisResponse> {
  const res = await http.get(`/group-health/${requestId}/analyze`);
  return normalizeGroupHealthAnalysis(res.data);
}

export type GroupAssignmentItem = {
  isCompleted?: boolean | null;
  specialtyId: number;
  doctorId: number;
  shiftId: number;
};

export type GroupApproveRequest = {
  assignments: GroupAssignmentItem[];
  note?: string | null;
  partIndex?: number | null;
};

export type SplitPartInfo = {
  index: number;
  size: number;
  filePath: string;
  suggestedShift: string;
};

export type CapacitySplitResponse = {
  requestId: number;
  totalMembers: number;
  maxPerFile: number;
  parts: SplitPartInfo[];
};

export async function splitGroupHealthRequest(
  requestId: number,
  maxPerFile?: number,
  shiftOrder?: string[]
): Promise<CapacitySplitResponse> {
  const body: { maxPerFile?: number; shiftOrder?: string[] } = {};
  if (maxPerFile) body.maxPerFile = maxPerFile;
  if (shiftOrder) body.shiftOrder = shiftOrder;
  
  const res = await http.post(`/admin/group-health/${requestId}/split`, body);
  return res.data;
}

export async function approveGroupHealthRequest(
  requestId: number,
  body: GroupApproveRequest
): Promise<unknown> {
  const res = await http.post(`/admin/group-health/${requestId}/approve`, body);
  return res.data;
}

export async function approveGroupHealthRequestForPart(
  requestId: number,
  partIndex: number,
  body: GroupApproveRequest
): Promise<unknown> {
  const res = await http.post(`/admin/group-health/${requestId}/parts/${partIndex}/approve`, body);
  return res.data;
}

export async function rejectGroupHealthRequest(requestId: number, reason?: string): Promise<unknown> {
  const body = reason ? { reason } : {};
  const res = await http.post(`/admin/group-health/${requestId}/reject`, body);
  return res.data;
}

export type GroupHealthUploadRequest = {
  groupName: string;
  phoneNumber: string;
  specialtyIds: number[];
  preferredDate?: string;
  excelFile: File;
};

export async function uploadGroupHealthRequest(
  request: GroupHealthUploadRequest
): Promise<unknown> {
  const formData = new FormData();
  formData.append("groupName", request.groupName);
  formData.append("phoneNumber", request.phoneNumber);
  request.specialtyIds.forEach((id) => {
    formData.append("specialtyIds", String(id));
  });
  if (request.preferredDate) {
    formData.append("preferredDate", request.preferredDate);
  }
  formData.append("excelFile", request.excelFile);

  const res = await http.post("/group-health/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return res.data;
}

export function downloadTemplateFile(): void {
  // Create CSV template with new columns: Năm sinh, Giới tính
  const csvContent = "Họ và tên,Gmail,Số điện thoại,Năm sinh,Giới tính\nNguyễn Văn A,nguyenvana@example.com,0901234567,1990,Nam\nTrần Thị B,tranthib@example.com,0912345678,1985,Nữ";
  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", "group_health_template.csv");
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ===================== Doctor Group Health APIs =====================

export type DoctorGroupAssignment = {
  assignmentId: number;
  requestId: number;
  groupName: string;
  specialtyId: number;
  specialtyName: string;
  shiftId: number;
  shiftDate?: string | null;
  shiftType: string;
  capacityAllocated?: number | null;
  partIndex?: number | null;
  resultStatus?: string | null;
  isCompleted?: boolean | null;
};

const normalizeDoctorGroupAssignment = (raw: unknown): DoctorGroupAssignment => {
  const record = isRecord(raw) ? raw : {};
  return {
    assignmentId: Number(record.assignmentId ?? 0),
    requestId: Number(record.requestId ?? 0),
    groupName: pickString(record.groupName) ?? "",
    specialtyId: Number(record.specialtyId ?? 0),
    specialtyName: pickString(record.specialtyName) ?? "",
    shiftId: Number(record.shiftId ?? 0),
    shiftDate: pickString(record.shiftDate),
    shiftType: pickString(record.shiftType) ?? "",
    capacityAllocated: typeof record.capacityAllocated === "number" ? record.capacityAllocated : null,
    partIndex: typeof record.partIndex === "number" ? record.partIndex : null,
    resultStatus: pickString(record.resultStatus) ?? "NONE",
    isCompleted: typeof record.isCompleted === "boolean" ? record.isCompleted : null,
  };
};

export async function fetchDoctorGroupAssignments(
  doctorId: number,
  date?: string
): Promise<DoctorGroupAssignment[]> {
  const params = new URLSearchParams();
  params.append("doctorId", String(doctorId));
  if (date) {
    params.append("date", date);
  }

  const res = await http.get(`/doctor/group-health/assignments?${params.toString()}`);
  return extractArray(res.data).map(normalizeDoctorGroupAssignment);
}

/**
 * Download original file for requests with <= 20 patients
 */
export async function downloadOriginalGroupHealthFile(requestId: number): Promise<void> {
  const url = `/doctor/group-health/requests/${requestId}/original`;
  const res = await http.get(url, {
    responseType: "blob",
  });

  // Extract filename from Content-Disposition header
  const contentDisposition = res.headers["content-disposition"];
  let filename = `request-${requestId}-original.xlsx`;
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename="?(.+)"?/);
    if (filenameMatch) {
      filename = filenameMatch[1];
    }
  }

  // Create blob and download
  const blob = new Blob([res.data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const link = document.createElement("a");
  const urlObj = URL.createObjectURL(blob);
  link.setAttribute("href", urlObj);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(urlObj);
}

/**
 * Download part file for requests with > 20 patients
 */
export async function downloadPartGroupHealthFile(
  requestId: number,
  partIndex: number
): Promise<void> {
  const url = `/doctor/group-health/requests/${requestId}/parts/${partIndex}/download`;
  const res = await http.get(url, {
    responseType: "blob",
  });

  // Extract filename from Content-Disposition header
  const contentDisposition = res.headers["content-disposition"];
  let filename = `request-${requestId}-part-${partIndex}.xlsx`;
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename="?(.+)"?/);
    if (filenameMatch) {
      filename = filenameMatch[1];
    }
  }

  // Create blob and download
  const blob = new Blob([res.data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const link = document.createElement("a");
  const urlObj = URL.createObjectURL(blob);
  link.setAttribute("href", urlObj);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(urlObj);
}

/**
 * @deprecated Use downloadOriginalGroupHealthFile or downloadPartGroupHealthFile instead
 */
export async function downloadDoctorGroupHealthFile(
  requestId: number,
  partIndex?: number
): Promise<void> {
  let url: string;
  let defaultFilename: string;
  
  if (partIndex !== undefined && partIndex !== null) {
    // Download part file (khi request > 20 người, đã được split)
    url = `/doctor/group-health/requests/${requestId}/parts/${partIndex}/download`;
    defaultFilename = `request-${requestId}-part-${partIndex}.xlsx`;
  } else {
    // Download original file (khi request <= 20 người)
    url = `/doctor/group-health/requests/${requestId}/original`;
    defaultFilename = `request-${requestId}-original.xlsx`;
  }
  
  const res = await http.get(url, {
    responseType: "blob",
  });

  // Extract filename from Content-Disposition header
  const contentDisposition = res.headers["content-disposition"];
  let filename = defaultFilename;
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename="?(.+)"?/);
    if (filenameMatch) {
      filename = filenameMatch[1];
    }
  }

  // Create blob and download
  const blob = new Blob([res.data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const link = document.createElement("a");
  const urlObj = URL.createObjectURL(blob);
  link.setAttribute("href", urlObj);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(urlObj);
}

/**
 * Upload result for a specific part (when request > 20 patients)
 */
export async function uploadPartGroupHealthResult(
  requestId: number,
  partIndex: number,
  doctorId: number,
  file: File
): Promise<unknown> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("doctorId", String(doctorId));

  const res = await http.post(
    `/doctor/group-health/requests/${requestId}/parts/${partIndex}/upload`,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
  return res.data;
}

/**
 * Upload result for whole group (when request <= 20 patients)
 */
export async function uploadWholeGroupHealthResult(
  requestId: number,
  doctorId: number,
  file: File
): Promise<unknown> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("doctorId", String(doctorId));

  const res = await http.post(`/doctor/group-health/requests/${requestId}/upload-result`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return res.data;
}

/**
 * Mark assignment as completed (doctor cannot upload anymore)
 */
export async function markGroupHealthAssignmentCompleted(
  requestId: number,
  doctorId: number,
  partIndex?: number
): Promise<unknown> {
  const params = new URLSearchParams();
  params.append("doctorId", String(doctorId));
  if (partIndex !== undefined && partIndex !== null) {
    params.append("partIndex", String(partIndex));
  }

  const res = await http.post(
    `/doctor/group-health/requests/${requestId}/complete?${params.toString()}`,
    {} // Empty body for POST request
  );
  return res.data;
}

/**
 * @deprecated Use uploadPartGroupHealthResult or uploadWholeGroupHealthResult instead
 */
export async function uploadDoctorGroupHealthResult(
  requestId: number,
  doctorId: number,
  file: File
): Promise<unknown> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("doctorId", String(doctorId));

  const res = await http.post(`/doctor/group-health/requests/${requestId}/upload-result`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return res.data;
}

// ===================== Admin Group Health APIs =====================

export type GroupAssignmentView = {
  assignmentId: number;
  specialtyId: number;
  specialtyName: string;
  doctorId: number;
  doctorName: string;
  shiftId: number;
  shiftDate?: string | null;
  shiftType: string;
  capacityAllocated?: number | null;
  note?: string | null;
  resultStatus?: string | null;
  partIndex?: number | null;
  isCompleted?: boolean | null;
};

export type GroupApprovalSummaryResponse = {
  requestId: number;
  status: string;
  groupName: string;
  phoneNumber?: string | null;
  departments: string;
  preferredDate?: string | null;
  assignments: GroupAssignmentView[];
};

const normalizeGroupAssignmentView = (raw: unknown): GroupAssignmentView => {
  const record = isRecord(raw) ? raw : {};
  return {
    assignmentId: Number(record.assignmentId ?? 0),
    specialtyId: Number(record.specialtyId ?? 0),
    specialtyName: pickString(record.specialtyName) ?? "",
    doctorId: Number(record.doctorId ?? 0),
    doctorName: pickString(record.doctorName) ?? "",
    shiftId: Number(record.shiftId ?? 0),
    shiftDate: pickString(record.shiftDate),
    shiftType: pickString(record.shiftType) ?? "",
    capacityAllocated: typeof record.capacityAllocated === "number" ? record.capacityAllocated : null,
    note: pickString(record.note),
    resultStatus: pickString(record.resultStatus) ?? "NONE",
    partIndex: typeof record.partIndex === "number" ? record.partIndex : null,
    isCompleted: typeof record.isCompleted === "boolean" ? record.isCompleted : null,
  };
};

const normalizeGroupApprovalSummaryResponse = (raw: unknown): GroupApprovalSummaryResponse => {
  const record = isRecord(raw) ? raw : {};
  const assignments = Array.isArray(record.assignments) ? record.assignments : [];
  return {
    requestId: Number(record.requestId ?? 0),
    status: pickString(record.status) ?? "",
    groupName: pickString(record.groupName) ?? "",
    phoneNumber: pickString(record.phoneNumber),
    departments: pickString(record.departments) ?? "",
    preferredDate: pickString(record.preferredDate),
    assignments: assignments.map(normalizeGroupAssignmentView),
  };
};

export async function getGroupHealthRequestDetails(requestId: number): Promise<GroupApprovalSummaryResponse> {
  const res = await http.get(`/admin/group-health/${requestId}/details`);
  return normalizeGroupApprovalSummaryResponse(res.data);
}

export async function approveGroupHealthResults(requestId: number): Promise<GroupApprovalSummaryResponse> {
  const res = await http.post(`/admin/group-health/${requestId}/approve-results`);
  return normalizeGroupApprovalSummaryResponse(res.data);
}

