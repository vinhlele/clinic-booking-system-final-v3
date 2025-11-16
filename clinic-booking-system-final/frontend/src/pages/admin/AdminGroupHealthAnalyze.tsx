import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Table,
} from "react-bootstrap";
import {
  analyzeGroupHealthRequest,
  approveGroupHealthRequest,
  approveGroupHealthRequestForPart,
  rejectGroupHealthRequest,
  getGroupHealthRequestDetails,
  approveGroupHealthResults,
  splitGroupHealthRequest,
  fetchGroupHealthRequestById,
  type GroupHealthAnalysisResponse,
  type DoctorSuggestion,
  type GroupAssignmentItem,
  type GroupApprovalSummaryResponse,
  type CapacitySplitResponse,
  type GroupHealthRequestInfo,
  type GroupHealthRequestStatus,
} from "../../api/groupHealth";
import { fetchSpecialties, type Specialty } from "../../api/specialty";
import "../../styles/appointmentlist.css";

function formatDate(value?: string | null): string {
  if (!value) return "—";
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString("vi-VN");
  } catch {
    return value;
  }
}

function formatDepartments(departments?: string | null): string[] {
  if (!departments) return [];
  return departments
    .split(",")
    .map((d) => d.trim())
    .filter((d) => d.length > 0);
}

function formatShiftType(shiftType?: string | null): string {
  if (!shiftType) return "—";
  const mapping: Record<string, string> = {
    MORNING: "Sáng",
    AFTERNOON: "Chiều",
    EVENING: "Tối",
  };
  return mapping[shiftType] || shiftType;
}

function normalizeStatus(value?: string | null): GroupHealthRequestStatus {
  if (value === "APPROVED") return "APPROVED";
  if (value === "REJECTED") return "REJECTED";
  if (value === "COMPLETED") return "COMPLETED";
  return "PENDING";
}

export default function AdminGroupHealthAnalyze() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<GroupHealthAnalysisResponse | null>(null);
  const [requestInfo, setRequestInfo] = useState<GroupHealthRequestInfo | null>(null);
  const [requestDetails, setRequestDetails] = useState<GroupApprovalSummaryResponse | null>(null);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [selectedDoctors, setSelectedDoctors] = useState<Map<string, GroupAssignmentItem>>(new Map());
  // Lưu selection cho từng part: Map<partIndex, Map<department, assignment>>
  const [partSelections, setPartSelections] = useState<Map<number, Map<string, GroupAssignmentItem>>>(new Map());
  const [submitting, setSubmitting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [sending, setSending] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isViewMode, setIsViewMode] = useState(false);
  const [splitData, setSplitData] = useState<CapacitySplitResponse | null>(null);
  const [currentPartIndex, setCurrentPartIndex] = useState<number | null>(null);
  const [approvedParts, setApprovedParts] = useState<Set<number>>(new Set()); // Track các parts đã được approve
  const [maxPerFile, setMaxPerFile] = useState<number>(20); // Giá trị split mặc định
  const [splitting, setSplitting] = useState<boolean>(false); // Loading state khi split

  useEffect(() => {
    if (!id) {
      setError("Request ID không hợp lệ");
      setLoading(false);
      return;
    }

    const loadAnalysis = async () => {
      setLoading(true);
      setError("");
      setSelectedDoctors(new Map());
      setPartSelections(new Map());
      setApprovedParts(new Set());
      setSplitData(null);
      setCurrentPartIndex(null);
      try {
        const requestData = await fetchGroupHealthRequestById(Number(id));
        setRequestInfo(requestData);

        const [specialtiesData, details] = await Promise.all([
          fetchSpecialties(),
          getGroupHealthRequestDetails(Number(id)).catch(() => null),
        ]);
        
        setSpecialties(specialtiesData);

        const approvedPartSet = new Set<number>();
        if (details) {
          setRequestDetails(details);
          if (details.assignments && details.assignments.length > 0) {
            details.assignments.forEach((assignment) => {
              if (assignment.partIndex) {
                approvedPartSet.add(assignment.partIndex);
              }
            });
          }
        } else {
          setRequestDetails(null);
        }
        setApprovedParts(approvedPartSet);

        const isPending = requestData.status === "PENDING";
        setIsViewMode(!isPending);

        let analysisData: GroupHealthAnalysisResponse | null = null;
        if (isPending) {
          analysisData = await analyzeGroupHealthRequest(Number(id)).catch(() => null);
        }
        setAnalysis(analysisData);

        if (isPending && analysisData && analysisData.totalMembers > 20) {
          // Không tự động split, chờ admin chọn giá trị
          setSplitData(null);
          setCurrentPartIndex(null);
        } else {
          setSplitData(null);
          setCurrentPartIndex(null);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Không thể tải thông tin yêu cầu";
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    void loadAnalysis();
  }, [id]);

  const departments = useMemo(() => {
    const source =
      requestInfo?.departments ??
      (isViewMode && requestDetails ? requestDetails.departments : analysis?.departments);
    return formatDepartments(source);
  }, [requestInfo, requestDetails, analysis, isViewMode]);

  // Map department name to departmentId (specialtyId from backend)
  const departmentNameToId = useMemo(() => {
    const map = new Map<string, number>();
    specialties.forEach((spec) => {
      map.set(spec.name, spec.id);
    });
    return map;
  }, [specialties]);

  // Group doctors by department
  const doctorsByDepartment = useMemo(() => {
    if (!analysis) return new Map<string, DoctorSuggestion[]>();
    const map = new Map<string, DoctorSuggestion[]>();
    analysis.suggestedDoctors.forEach((doctor) => {
      const department = doctor.specialtyName; // Backend uses specialtyName but we treat it as department
      if (!map.has(department)) {
        map.set(department, []);
      }
      map.get(department)!.push(doctor);
    });
    return map;
  }, [analysis]);

  // Lấy danh sách shiftIds đã được assign cho các parts trước đó
  const assignedShiftIds = useMemo(() => {
    const shiftIds = new Set<number>();
    if (requestDetails && requestDetails.assignments && splitData && currentPartIndex) {
      requestDetails.assignments.forEach(assignment => {
        // Chỉ lấy các shift đã được assign cho các parts trước part hiện tại
        if (assignment.partIndex && assignment.partIndex < currentPartIndex && assignment.shiftId) {
          shiftIds.add(assignment.shiftId);
        }
      });
    }
    return shiftIds;
  }, [requestDetails, splitData, currentPartIndex]);

  // Filter doctors by search term (không ẩn shift đã assign, chỉ disable)
  const filteredDoctorsByDepartment = useMemo(() => {
    let result = doctorsByDepartment;
    
    // Filter by search term
    if (searchTerm.trim()) {
    const filtered = new Map<string, DoctorSuggestion[]>();
    const lowerSearch = searchTerm.toLowerCase();
      doctorsByDepartment.forEach((doctors, department) => {
      const filteredDoctors = doctors.filter(
        (doctor) =>
          doctor.doctorName.toLowerCase().includes(lowerSearch) ||
            department.toLowerCase().includes(lowerSearch)
      );
      if (filteredDoctors.length > 0) {
          filtered.set(department, filteredDoctors);
        }
      });
      result = filtered;
    }
    
    // Không ẩn shift đã assign, chỉ disable (hiển thị để admin biết đã dùng)
    return result;
  }, [doctorsByDepartment, searchTerm]);

  // Check if we have enough doctors for each department (chỉ cho part hiện tại)
  const validationResultForCurrentPart = useMemo(() => {
    if (!analysis || departments.length === 0) {
      return { valid: false, message: "Không có chuyên khoa nào" };
    }

    // Check if all departments have available doctors
    const departmentsWithoutDoctors: string[] = [];
    for (const dept of departments) {
      const doctors = doctorsByDepartment.get(dept) || [];
      const availableDoctors = doctors.filter((d) => (d.slotsAvailable ?? 0) > 0);
      if (availableDoctors.length === 0) {
        departmentsWithoutDoctors.push(dept);
      }
    }

    if (departmentsWithoutDoctors.length > 0) {
      return {
        valid: false,
        message: `Không có bác sĩ khả dụng cho: ${departmentsWithoutDoctors.join(", ")}`,
      };
    }

    // Check if all departments have selected doctors
    const missingDepartments: string[] = [];
    for (const dept of departments) {
      const hasSelection = selectedDoctors.has(dept);
      if (!hasSelection) {
        missingDepartments.push(dept);
      }
    }

    if (missingDepartments.length > 0) {
      return {
        valid: false,
        message: `Chưa chọn bác sĩ cho: ${missingDepartments.join(", ")}`,
      };
    }

    // Check if total patients <= 20 and single department - must select exactly 1 doctor
    if (analysis.totalMembers <= 20 && departments.length === 1) {
      const selected = Array.from(selectedDoctors.values());
      if (selected.length !== 1) {
        return {
          valid: false,
          message: "Với 1 chuyên khoa và ≤20 người, chỉ được chọn 1 bác sĩ",
        };
      }
    }

    // Check if <= 20 patients and multiple departments - must select exactly 1 doctor per department
    if (analysis.totalMembers <= 20 && departments.length > 1) {
      const selected = Array.from(selectedDoctors.values());
      if (selected.length !== departments.length) {
        return {
          valid: false,
          message: `Với ≤20 người và nhiều chuyên khoa, phải chọn đủ 1 bác sĩ cho mỗi chuyên khoa (${departments.length} chuyên khoa)`,
        };
      }
    }

    // Check if > 20 patients - must select at least 1 doctor per department
    if (analysis.totalMembers > 20) {
      // Kiểm tra mỗi department có ít nhất 1 bác sĩ được chọn
      for (const dept of departments) {
        const hasSelection = selectedDoctors.has(dept);
        if (!hasSelection) {
          return {
            valid: false,
            message: `Phải chọn ít nhất 1 bác sĩ cho mỗi chuyên khoa. Thiếu: ${dept}`,
          };
        }
      }
    }

    return { valid: true, message: "" };
  }, [analysis, departments, selectedDoctors, doctorsByDepartment]);

  // Check if current part can be approved (chỉ check part hiện tại)
  const validationResult = useMemo(() => {
    // Nếu không có split (<= 20 người), chỉ cần check part hiện tại
    if (!splitData || !currentPartIndex) {
      return validationResultForCurrentPart;
    }

    // Nếu có split, chỉ check part hiện tại
    // Kiểm tra xem part trước đã được approve chưa (nếu không phải part 1)
    if (currentPartIndex > 1) {
      const previousPartIndex = currentPartIndex - 1;
      if (!approvedParts.has(previousPartIndex)) {
        return {
          valid: false,
          message: `Phải approve part ${previousPartIndex} trước khi có thể approve part ${currentPartIndex}.`,
        };
      }
    }

    // Part hiện tại phải valid
    return validationResultForCurrentPart;
  }, [splitData, currentPartIndex, validationResultForCurrentPart, approvedParts]);

  const handleSelectDoctor = (doctor: DoctorSuggestion, departmentName: string) => {
    const key = departmentName;
    const newSelected = new Map(selectedDoctors);

    // If already selected for this department, deselect
    if (newSelected.has(key)) {
      newSelected.delete(key);
    } else {
      // Get specialtyId from department name (backend uses specialtyId)
      const specialtyId = departmentNameToId.get(departmentName) || 0;
      
      // For single department with <= 20 patients, deselect others first (only 1 doctor allowed)
      if (analysis && analysis.totalMembers <= 20 && departments.length === 1) {
        newSelected.clear();
      }
      
      // For <= 20 patients with multiple departments, each department can only have 1 doctor
      // So if selecting a doctor for a department that already has one, replace it
      if (analysis && analysis.totalMembers <= 20 && departments.length > 1) {
        // Keep other departments' selections, only replace current department
        // (newSelected already handles this by using departmentName as key)
      }
      
      // For > 20 patients, multiple doctors per department are allowed
      // We need to handle multiple selections per department differently
      // Since we're using departmentName as key, we can only store one per department
      // For > 20 patients, we might need to change the data structure
      // For now, we'll allow replacing the selection for that department
      
      newSelected.set(key, {
        specialtyId,
        doctorId: doctor.doctorId,
        shiftId: doctor.shiftId,
      });
    }

    setSelectedDoctors(newSelected);

    // Nếu có split và đang ở một part cụ thể, lưu selection vào partSelections
    if (splitData && currentPartIndex !== null) {
      const newPartSelections = new Map(partSelections);
      newPartSelections.set(currentPartIndex, new Map(newSelected));
      setPartSelections(newPartSelections);
    }
  };

  const handleApprove = async () => {
    if (!canEdit || !validationResult.valid || !analysis) {
      setError(validationResult.message || "Vui lòng chọn đủ bác sĩ cho part hiện tại");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const targetRequestId = requestInfo?.id ?? analysis?.requestId ?? Number(id);
      if (!targetRequestId) {
        throw new Error("Không xác định được mã yêu cầu");
      }

      // Nếu có split và đang approve từng part
      if (splitData && currentPartIndex !== null) {
        // Chỉ approve part hiện tại
        if (!selectedDoctors || selectedDoctors.size === 0) {
          throw new Error(`Chưa chọn bác sĩ cho part ${currentPartIndex}`);
        }
        
      const assignments: GroupAssignmentItem[] = Array.from(selectedDoctors.values());
        await approveGroupHealthRequestForPart(targetRequestId, currentPartIndex, {
          assignments,
          note: null,
          partIndex: currentPartIndex,
        });
        
        // Reload details để cập nhật assignments và status
        const updatedDetails = await getGroupHealthRequestDetails(targetRequestId);
        setRequestDetails(updatedDetails);
        
        // Reload approvedParts từ details mới
        const updatedApprovedPartSet = new Set<number>();
        if (updatedDetails.assignments && updatedDetails.assignments.length > 0) {
          updatedDetails.assignments.forEach((assignment) => {
            if (assignment.partIndex) {
              updatedApprovedPartSet.add(assignment.partIndex);
            }
          });
        }
        setApprovedParts(updatedApprovedPartSet);
        
        // Kiểm tra xem request đã được approve hoàn toàn chưa (status = APPROVED)
        const updatedRequest = await fetchGroupHealthRequestById(targetRequestId);
        if (updatedRequest.status === "APPROVED") {
          // Tất cả parts đã được approve, quay về list
          navigate("/admin/group-health");
        } else {
          // Còn parts chưa approve, chuyển sang part tiếp theo (part đầu tiên chưa được approve)
          const nextPart = splitData.parts.find((part) => !updatedApprovedPartSet.has(part.index));
          if (nextPart) {
            setCurrentPartIndex(nextPart.index);
            // Load selection của part mới nếu đã có (từ partSelections)
            const nextPartSelection = partSelections.get(nextPart.index);
            setSelectedDoctors(nextPartSelection ? new Map(nextPartSelection) : new Map());
          } else {
            // Không còn part nào, quay về list
            navigate("/admin/group-health");
          }
        }
      } else {
        // Trường hợp <= 20 người, approve bình thường
        const assignments: GroupAssignmentItem[] = Array.from(selectedDoctors.values());
        await approveGroupHealthRequest(targetRequestId, {
        assignments,
        note: null,
      });
      // Navigate back to list
      navigate("/admin/group-health");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể duyệt yêu cầu";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!confirm("Bạn có chắc chắn muốn từ chối yêu cầu này?")) {
      return;
    }

    setRejecting(true);
    setError("");
    try {
      await rejectGroupHealthRequest(Number(id));
      // Navigate back to list
      navigate("/admin/group-health");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể từ chối yêu cầu";
      setError(message);
    } finally {
      setRejecting(false);
    }
  };

  const handleSendResults = async () => {
    if (!confirm("Bạn có chắc chắn muốn gửi kết quả cho bệnh nhân?")) {
      return;
    }

    setSending(true);
    setError("");
    try {
      await approveGroupHealthResults(Number(id));
      // Reload details
      const details = await getGroupHealthRequestDetails(Number(id));
      setRequestDetails(details);
      // Navigate back to list
      navigate("/admin/group-health");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể gửi kết quả";
      setError(message);
    } finally {
      setSending(false);
    }
  };

  // Check if all assignments are uploaded (bác sĩ đã upload file)
  const allAssignmentsCompleted = useMemo(() => {
    if (!requestDetails || !requestDetails.assignments || requestDetails.assignments.length === 0) {
      return false;
    }
    return requestDetails.assignments.every(
      (a) => a.resultStatus === "UPLOADED" || a.resultStatus === "APPROVED"
    );
  }, [requestDetails]);

  // Check if request is completed
  const isCompleted = requestDetails?.status === "COMPLETED";

  if (loading) {
    return (
      <div className="page-section">
        <div className="d-flex justify-content-center align-items-center py-5">
          <Spinner animation="border" />
          <span className="ms-2">Đang tải...</span>
        </div>
      </div>
    );
  }

  if (error && !analysis && !requestDetails && !requestInfo) {
    return (
      <div className="page-section">
        <Alert variant="danger">{error}</Alert>
        <Button onClick={() => navigate("/admin/group-health")}>Quay lại</Button>
      </div>
    );
  }

  if (!analysis && !requestDetails && !requestInfo) {
    return null;
  }

  const requestStatus: GroupHealthRequestStatus =
    requestInfo?.status ?? normalizeStatus(requestDetails?.status);
  const statusLabelMap: Record<GroupHealthRequestStatus, string> = {
    PENDING: "Chờ duyệt",
    APPROVED: "Đã duyệt",
    COMPLETED: "Hoàn tất",
    REJECTED: "Đã từ chối",
  };
  const statusVariantMap: Record<GroupHealthRequestStatus, string> = {
    PENDING: "warning",
    APPROVED: "primary",
    COMPLETED: "success",
    REJECTED: "danger",
  };
  const statusLabel = statusLabelMap[requestStatus] ?? requestStatus;
  const statusVariant = statusVariantMap[requestStatus] ?? "secondary";
  const canEdit = requestStatus === "PENDING" && !isViewMode;

  const displayName = requestInfo?.groupName ?? requestDetails?.groupName ?? analysis?.groupName;
  const displayRequestId = requestInfo?.id ?? requestDetails?.requestId ?? analysis?.requestId ?? Number(id);
  const displayPhone =
    requestInfo?.phoneNumber ??
    (isViewMode && requestDetails ? requestDetails.phoneNumber : analysis?.phoneNumber) ??
    "—";
  const displayPreferredDate =
    requestInfo?.preferredDate ??
    (isViewMode && requestDetails ? requestDetails.preferredDate : analysis?.preferredDate);

  return (
    <div className="page-section">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
        <div className="appt-bottom">
          <button className="btn-back p-2 px-3 mb-2" onClick={() => navigate("/admin/group-health")}>
          ← Back
          </button>
        </div>
          <h2 className="mb-1">{displayName || "—"}</h2>
          <p className="text-muted mb-0">
            Request ID: {displayRequestId || "—"}
            <Badge bg={statusVariant} className="ms-2">{statusLabel}</Badge>
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onClose={() => setError("")} dismissible>
          {error}
        </Alert>
      )}

      {!canEdit && (
        <Alert variant="info">
          Yêu cầu đang ở trạng thái <strong>{statusLabel}</strong>. Không thể phân công thêm bác sĩ.
        </Alert>
      )}

      {/* Request Details */}
      <Card className="mb-3">
        <Card.Body>
          <h5 className="mb-3">Request Details</h5>
          <Row>
            <Col md={6}>
              <div className="mb-2">
                <strong>Group Name:</strong> {displayName || "—"}
              </div>
              <div className="mb-2">
                <strong>Phone Number:</strong> {displayPhone}
              </div>
            </Col>
            <Col md={6}>
              <div className="mb-2">
                <strong>Departments:</strong>{" "}
                <div className="d-flex flex-wrap gap-1 mt-1">
                  {departments.map((dept, idx) => (
                    <Badge key={idx} bg="info">
                      {dept}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="mb-2">
                <strong>Preferred Date:</strong> {formatDate(displayPreferredDate)}
              </div>
            </Col>
          </Row>
          {canEdit && analysis && (
            <Row className="mt-2">
              <Col>
                <div className="d-flex align-items-center">
                  <div
                    className="bg-primary text-white rounded-circle d-flex align-items-center justify-content-center"
                    style={{ width: "40px", height: "40px", fontSize: "18px", fontWeight: "bold" }}
                  >
                    {analysis.totalMembers}
                  </div>
                  <div className="ms-2">
                    <strong>Patients</strong>
                    {splitData && currentPartIndex && (
                      <div className="text-muted small">
                        Part {currentPartIndex} of {splitData.parts.length} 
                        ({splitData.parts.find(p => p.index === currentPartIndex)?.size} patients)
                      </div>
                    )}
                  </div>
                </div>
              </Col>
            </Row>
          )}
        </Card.Body>
      </Card>
      
      {/* View Mode: Show Assignments */}
      {isViewMode && requestDetails && (
        <Card className="mb-3">
          <Card.Body>
            <h5 className="mb-3">Assigned Doctors</h5>
            {requestDetails.assignments.length === 0 ? (
              <Alert variant="info">Chưa có bác sĩ nào được assign</Alert>
            ) : (
              <Table responsive hover className="align-middle">
                <thead>
                  <tr>
                    <th>Doctor Name</th>
                    <th>Department</th>
                    <th>Shift</th>
                    <th>Date</th>
                    {splitData && splitData.parts.length > 1 && <th>Part</th>}
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {requestDetails.assignments.map((assignment) => (
                    <tr key={assignment.assignmentId}>
                      <td>{assignment.doctorName}</td>
                      <td>
                        <Badge bg="info">{assignment.specialtyName}</Badge>
                      </td>
                      <td>{formatShiftType(assignment.shiftType)}</td>
                      <td>{formatDate(assignment.shiftDate)}</td>
                      {splitData && splitData.parts.length > 1 && (
                        <td>
                          <Badge bg="secondary">Part {assignment.partIndex || 1}</Badge>
                        </td>
                      )}
                      <td>
                        <Badge
                          bg={
                            assignment.resultStatus === "APPROVED"
                              ? "success"
                              : assignment.resultStatus === "UPLOADED"
                              ? assignment.isCompleted ? "success" : "info"
                              : assignment.resultStatus === "REJECTED"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {assignment.resultStatus === "NONE"
                            ? "Chưa upload"
                            : assignment.resultStatus === "UPLOADED"
                            ? assignment.isCompleted ? "Đã hoàn tất" : "Đã upload"
                            : assignment.resultStatus === "APPROVED"
                            ? "Đã duyệt"
                            : assignment.resultStatus === "REJECTED"
                            ? "Đã từ chối"
                            : assignment.resultStatus || "—"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card.Body>
        </Card>
      )}

      {/* Edit Mode: Select Doctors */}
      {canEdit && (
        <>
          {/* Split Info for > 20 patients */}
          {analysis && analysis.totalMembers > 20 && (
            <Card className="mb-3 border-info">
              <Card.Body>
                <h5 className="text-info">Split Information</h5>
                {!splitData ? (
                  <div>
                    <p>
                      Request có <strong>{analysis.totalMembers} người</strong>, cần split thành nhiều parts.
                    </p>
                    <div className="mb-3">
                      <Form.Label>
                        <strong>Số người mỗi part (Max: 20):</strong>
                      </Form.Label>
                      <div className="d-flex gap-2 align-items-center">
                        <Form.Control
                          type="number"
                          min={1}
                          max={20}
                          value={maxPerFile}
                          onChange={(e) => {
                            const value = parseInt(e.target.value, 10);
                            if (!isNaN(value) && value >= 1 && value <= 20) {
                              setMaxPerFile(value);
                            }
                          }}
                          style={{ maxWidth: "150px" }}
                        />
                        <Button
                          variant="primary"
                          onClick={async () => {
                            if (maxPerFile < 1 || maxPerFile > 20) {
                              setError("Giá trị split phải từ 1 đến 20");
                              return;
                            }
                            setSplitting(true);
                            setError("");
                            try {
                              const split = await splitGroupHealthRequest(Number(id), maxPerFile);
                              setSplitData(split);
                              // Tìm part đầu tiên chưa được approve
                              let nextPartIndex: number | null = null;
                              if (split.parts.length > 0) {
                                for (const part of split.parts) {
                                  if (!approvedParts.has(part.index)) {
                                    nextPartIndex = part.index;
                                    break;
                                  }
                                }
                                if (nextPartIndex === null) {
                                  nextPartIndex = split.parts[split.parts.length - 1].index;
                                }
                              }
                              setCurrentPartIndex(nextPartIndex);
                            } catch (err) {
                              const message = err instanceof Error ? err.message : "Không thể split request";
                              setError(message);
                            } finally {
                              setSplitting(false);
                            }
                          }}
                          disabled={splitting || maxPerFile < 1 || maxPerFile > 20}
                        >
                          {splitting ? (
                            <>
                              <Spinner animation="border" size="sm" className="me-2" />
                              Đang split...
                            </>
                          ) : (
                            "Split Request"
                          )}
                        </Button>
                      </div>
                      <Form.Text className="text-muted">
                        Chọn số người tối đa cho mỗi part (từ 1 đến 20). Sau đó click "Split Request" để chia request thành các parts.
                      </Form.Text>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p>
                      Request đã được chia thành <strong>{splitData.parts.length} parts</strong> (mỗi part tối đa {splitData.maxPerFile} người).
                    </p>
                    {currentPartIndex && (
                      <>
                        <div className="d-flex gap-2 flex-wrap align-items-center">
                          {splitData.parts.map((part) => {
                            const isApproved = approvedParts.has(part.index);
                            const isCurrent = part.index === currentPartIndex;
                            // Chỉ cho phép chuyển đến part tiếp theo nếu part trước đã được approve
                            const previousPartApproved = part.index === 1 || approvedParts.has(part.index - 1);
                            const canSwitch = !isCurrent && previousPartApproved && !isApproved;
                            
                            return (
                              <Badge
                                key={part.index}
                                bg={
                                  isApproved ? "success" :
                                  isCurrent ? "primary" : 
                                  previousPartApproved ? "info" :
                                  "secondary"
                                }
                                style={{ 
                                  cursor: canSwitch ? "pointer" : "default",
                                  opacity: canSwitch || isCurrent || isApproved ? 1 : 0.5,
                                  fontSize: "14px",
                                  padding: "8px 12px"
                                }}
                                onClick={() => {
                                  if (canSwitch) {
                                    // Chuyển sang part tiếp theo
                                    setCurrentPartIndex(part.index);
                                    // Load selection của part này nếu có
                                    const partSelection = partSelections.get(part.index);
                                    setSelectedDoctors(partSelection ? new Map(partSelection) : new Map());
                                    setError("");
                                  }
                                }}
                                title={
                                  isApproved ? `Part ${part.index} đã được approve` :
                                  isCurrent ? `Đang xử lý part ${part.index}` :
                                  !previousPartApproved ? `Phải approve part ${part.index - 1} trước` :
                                  `Click để chọn bác sĩ cho part ${part.index}`
                                }
                              >
                                Part {part.index} ({part.size} người)
                                {isApproved && " ✓"}
                                {isCurrent && !isApproved && " (Đang xử lý)"}
                                {!isCurrent && !isApproved && !previousPartApproved && " (Chưa mở khóa)"}
                              </Badge>
                            );
                          })}
                        </div>
                        <div className="mt-2">
                          <small className="text-muted">
                            <strong>Lưu ý:</strong> Bạn phải approve từng part tuần tự. Phải approve part 1 trước, sau đó mới approve part 2, part 3, ... Chỉ khi tất cả các parts đã được approve thì request mới chuyển sang trạng thái APPROVED.
                          </small>
                        </div>
                        {splitData.parts.find(p => p.index === currentPartIndex) && (
                          <div className="mt-2">
                            <small className="text-muted">
                              Suggested Shift: <strong>{formatShiftType(splitData.parts.find(p => p.index === currentPartIndex)?.suggestedShift)}</strong>
                            </small>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </Card.Body>
            </Card>
          )}
          
          {/* Validation Message */}
          {!validationResult.valid && (
            <Alert variant="warning" className="mb-3">
              {validationResult.message}
            </Alert>
          )}
          <Card className="mb-3">
            <Card.Body>
              <h5 className="mb-3">Select Doctors</h5>
          <Form.Control
            type="text"
            placeholder="Search doctors..."
            className="mb-3"
            style={{ maxWidth: "400px" }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          {departments.length === 0 ? (
            <Alert variant="warning">Không có chuyên khoa nào</Alert>
          ) : (
            departments.map((department) => {
              const doctors = filteredDoctorsByDepartment.get(department) || [];
              const selected = selectedDoctors.get(department);
              const isSelected = (doctor: DoctorSuggestion) =>
                selected?.doctorId === doctor.doctorId && selected?.shiftId === doctor.shiftId;

              return (
                <div key={department} className="mb-4">
                  <h6 className="mb-2">{department}</h6>
                  {doctors.length === 0 ? (
                    <Alert variant="warning">
                      Không có bác sĩ khả dụng cho chuyên khoa {department}
                    </Alert>
                  ) : (
                    <Table responsive hover className="align-middle">
                      <thead>
                        <tr>
                          <th style={{ width: "50px" }}>Select</th>
                          <th>Doctor Name</th>
                          <th>Shift</th>
                          <th>Date</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {doctors.map((doctor) => {
                          const selected = isSelected(doctor);
                          const isUnavailable = (doctor.slotsAvailable ?? 0) <= 0;
                          // Kiểm tra shift đã được assign cho các parts trước đó
                          const isAssignedInPreviousPart = splitData && currentPartIndex && currentPartIndex > 1 
                            ? assignedShiftIds.has(doctor.shiftId) 
                            : false;
                          const isDisabled = isUnavailable || isAssignedInPreviousPart;

                          return (
                            <tr
                              key={`${doctor.doctorId}-${doctor.shiftId}`}
                              className={
                                selected ? "table-primary" : 
                                isAssignedInPreviousPart ? "table-secondary" : ""
                              }
                            >
                              <td>
                                <Form.Check
                                  type="checkbox"
                                  checked={selected}
                                  disabled={isDisabled}
                                  onChange={() => handleSelectDoctor(doctor, department)}
                                />
                              </td>
                              <td>{doctor.doctorName}</td>
                              <td>{formatShiftType(doctor.shiftType)}</td>
                              <td>{formatDate(doctor.shiftDate)}</td>
                              <td>
                                {isAssignedInPreviousPart ? (
                                  <Badge bg="warning">Đã dùng ở part trước</Badge>
                                ) : isUnavailable ? (
                                  <Badge bg="secondary">Unavailable</Badge>
                                ) : (
                                  <Badge bg="success">Available</Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </Table>
                  )}
                </div>
              );
            })
          )}
        </Card.Body>
      </Card>
        </>
      )}

      {/* Action Buttons */}
      <div className="d-flex justify-content-end gap-2">
        {canEdit && (
          <>
            <Button
              variant="danger"
              size="lg"
              disabled={rejecting || submitting}
              onClick={handleReject}
            >
              {rejecting ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Rejecting...
                </>
              ) : (
                "Reject"
              )}
            </Button>
            {splitData && currentPartIndex ? (
              // Trường hợp có split (> 20 người) - chỉ approve part hiện tại
              <Button
                variant="primary"
                size="lg"
                disabled={!validationResult.valid || submitting || rejecting}
                onClick={handleApprove}
              >
                {submitting ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Approving Part {currentPartIndex}...
                  </>
                ) : (
                  `Approve Part ${currentPartIndex} (${splitData.parts.find(p => p.index === currentPartIndex)?.size || 0} người)`
                )}
              </Button>
            ) : (
              // Trường hợp <= 20 người
            <Button
              variant="primary"
              size="lg"
              disabled={!validationResult.valid || submitting || rejecting}
              onClick={handleApprove}
            >
              {submitting ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Assigning...
                </>
              ) : (
                "Assign"
              )}
            </Button>
            )}
          </>
        )}
        {isViewMode && !isCompleted && allAssignmentsCompleted && (
          <Button
            variant="success"
            size="lg"
            disabled={sending}
            onClick={handleSendResults}
          >
            {sending ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Đang gửi...
              </>
            ) : (
              "📧 Gửi kết quả cho bệnh nhân"
            )}
          </Button>
        )}
        {isViewMode && isCompleted && (
          <Alert variant="success" className="mb-0">
            Kết quả đã được gửi cho bệnh nhân
          </Alert>
        )}
      </div>
    </div>
  );
}

