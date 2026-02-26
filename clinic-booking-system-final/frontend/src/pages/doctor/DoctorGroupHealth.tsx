import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
  Table,
} from "react-bootstrap";
import {
  fetchDoctorGroupAssignments,
  downloadDoctorGroupHealthFile,
  uploadDoctorGroupHealthResult,
  uploadPartGroupHealthResult,
  markGroupHealthAssignmentCompleted,
  type DoctorGroupAssignment,
} from "../../api/groupHealth";
import { useToast } from "../../components/common/ToastProvider";
import { getErrorMessage } from "../../utils/error";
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

function formatShiftType(shiftType?: string | null): string {
  if (!shiftType) return "—";
  const mapping: Record<string, string> = {
    MORNING: "Sáng",
    AFTERNOON: "Chiều",
    EVENING: "Tối",
  };
  return mapping[shiftType] || shiftType;
}

function getResultStatusBadge(resultStatus?: string | null, isCompleted?: boolean | null): { variant: string; label: string } {
  if (!resultStatus || resultStatus === "NONE") {
    return { variant: "warning", label: "Chưa upload" };
  }
  switch (resultStatus) {
    case "UPLOADED":
      return { variant: isCompleted ? "success" : "info", label: isCompleted ? "Đã hoàn tất" : "Đã upload" };
    case "APPROVED":
      return { variant: "success", label: "Đã duyệt" };
    case "REJECTED":
      return { variant: "danger", label: "Đã từ chối" };
    default:
      return { variant: "secondary", label: resultStatus };
  }
}

function toISODateInput(date: Date): string {
  return date.toISOString().split("T")[0];
}

export default function DoctorGroupHealth() {
  const [assignments, setAssignments] = useState<DoctorGroupAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [date, setDate] = useState<string>(() => toISODateInput(new Date()));
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<DoctorGroupAssignment | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const { showSuccess, showError } = useToast();

  // Get doctor ID from localStorage
  const doctorId = useMemo(() => {
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u?.id;
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!doctorId) {
      setError("Không tìm thấy thông tin bác sĩ");
      setLoading(false);
      return;
    }

    const loadAssignments = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchDoctorGroupAssignments(doctorId, date || undefined);
        setAssignments(data);
      } catch (err) {
        const message = getErrorMessage(err);
        setError(message);
        showError(message);
      } finally {
        setLoading(false);
      }
    };

    void loadAssignments();
  }, [doctorId, date, showError]);

  const handleDownload = async (assignment: DoctorGroupAssignment) => {
    setDownloadingId(assignment.assignmentId);
    setError("");
    try {
      // Truyền partIndex nếu có (trường hợp request > 20 người)
      // Nếu không có partIndex, sẽ download file gốc (trường hợp <= 20 người)
      await downloadDoctorGroupHealthFile(assignment.requestId, assignment.partIndex || undefined);
      showSuccess("Đã tải file thành công!");
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showError(message);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenUpload = (assignment: DoctorGroupAssignment) => {
    setSelectedAssignment(assignment);
    setUploadFile(null);
    setShowUploadModal(true);
  };

  const handleCloseUpload = () => {
    setShowUploadModal(false);
    setSelectedAssignment(null);
    setUploadFile(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadFile(file);
      setError("");
    }
  };

  const handleUpload = async () => {
    if (!selectedAssignment || !uploadFile || !doctorId) {
      setError("Vui lòng chọn file để upload");
      return;
    }

    setUploadingId(selectedAssignment.assignmentId);
    setError("");
    try {
      if (selectedAssignment.partIndex) {
        // Upload part result
        await uploadPartGroupHealthResult(
          selectedAssignment.requestId,
          selectedAssignment.partIndex,
          doctorId,
          uploadFile
        );
      } else {
        // Upload whole group result
        await uploadDoctorGroupHealthResult(selectedAssignment.requestId, doctorId, uploadFile);
      }
      showSuccess("Upload kết quả thành công!");
      handleCloseUpload();
      // Reload assignments
      const data = await fetchDoctorGroupAssignments(doctorId, date || undefined);
      setAssignments(data);
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showError(message);
    } finally {
      setUploadingId(null);
    }
  };

  const handleComplete = async (assignment: DoctorGroupAssignment) => {
    if (!doctorId) return;

    if (!confirm("Bạn có chắc chắn muốn đánh dấu hoàn tất? Sau khi hoàn tất, bạn sẽ không thể upload file nữa.")) {
      return;
    }

    setCompletingId(assignment.assignmentId);
    setError("");
    try {
      await markGroupHealthAssignmentCompleted(
        assignment.requestId,
        doctorId,
        assignment.partIndex || undefined
      );
      showSuccess("Đã đánh dấu hoàn tất!");
      // Reload assignments
      const data = await fetchDoctorGroupAssignments(doctorId, date || undefined);
      setAssignments(data);
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showError(message);
    } finally {
      setCompletingId(null);
    }
  };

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

  return (
    <div className="page-section">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2>Khám sức khỏe tập thể</h2>
      </div>

      {error && (
        <Alert variant="danger" onClose={() => setError("")} dismissible className="mb-3">
          {error}
        </Alert>
      )}

      {/* Date Filter */}
      <Card className="mb-3">
        <Card.Body>
          <Row>
            <Col md={4}>
              <Form.Group>
                <Form.Label>Chọn ngày</Form.Label>
                <Form.Control
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Assignments Table */}
      <Card>
        <Card.Body>
          <h5 className="mb-3">Danh sách nhiệm vụ được phân công</h5>
          {assignments.length === 0 ? (
            <Alert variant="info">Không có nhiệm vụ nào trong ngày này</Alert>
          ) : (
            <Table responsive hover className="align-middle">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Tên nhóm</th>
                  <th>Chuyên khoa</th>
                  <th>Ngày khám</th>
                  <th>Ca khám</th>
                  <th>Số lượng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((assignment) => {
                  const statusBadge = getResultStatusBadge(assignment.resultStatus, assignment.isCompleted);
                  const resultStatus = (assignment.resultStatus || "NONE").toUpperCase();
                  const isCompleted = assignment.isCompleted === true; // Sử dụng field isCompleted thay vì status
                  const isApproved = resultStatus === "APPROVED";
                  const isRejected = resultStatus === "REJECTED";
                  const isUploaded = resultStatus === "UPLOADED";
                  const canUpload = !isCompleted && !isApproved && !isRejected; // Cho phép upload khi chưa completed, approved, rejected
                  const canComplete = isUploaded && !isCompleted && doctorId; // Chỉ cho phép hoàn tất khi đã upload, chưa completed và có doctorId
                  
                  // Debug: log để kiểm tra
                  if (isUploaded) {
                    console.log("Assignment có thể hoàn tất:", assignment.assignmentId, "status:", resultStatus, "doctorId:", doctorId, "canComplete:", canComplete);
                  }
                  
                  return (
                    <tr key={assignment.assignmentId}>
                      <td>#{assignment.requestId}</td>
                      <td>
                        <strong>{assignment.groupName}</strong>
                      </td>
                      <td>
                        <Badge bg="info">{assignment.specialtyName}</Badge>
                      </td>
                      <td>{formatDate(assignment.shiftDate)}</td>
                      <td>{formatShiftType(assignment.shiftType)}</td>
                      <td>{assignment.capacityAllocated ?? "—"}</td>
                      <td>
                        <Badge bg={statusBadge.variant as any}>{statusBadge.label}</Badge>
                      </td>
                      <td>
                        <div className="d-flex gap-2 flex-wrap">
                          <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() => handleDownload(assignment)}
                            disabled={downloadingId === assignment.assignmentId}
                          >
                            {downloadingId === assignment.assignmentId ? (
                              <>
                                <Spinner animation="border" size="sm" className="me-1" />
                                Đang tải...
                              </>
                            ) : (
                              "📥 Tải file"
                            )}
                          </Button>
                          <Button
                            variant="success"
                            size="sm"
                            onClick={() => handleOpenUpload(assignment)}
                            disabled={!canUpload || uploadingId === assignment.assignmentId}
                          >
                            {uploadingId === assignment.assignmentId ? (
                              <>
                                <Spinner animation="border" size="sm" className="me-1" />
                                Đang upload...
                              </>
                            ) : isCompleted ? (
                              "✓ Đã hoàn tất"
                            ) : (
                              "📤 Upload kết quả"
                            )}
                          </Button>
                          {canComplete ? (
                            <Button
                              variant="warning"
                              size="sm"
                              onClick={() => {
                                console.log("Click hoàn tất cho assignment:", assignment.assignmentId, "doctorId:", doctorId);
                                handleComplete(assignment);
                              }}
                              disabled={completingId === assignment.assignmentId}
                            >
                              {completingId === assignment.assignmentId ? (
                                <>
                                  <Spinner animation="border" size="sm" className="me-1" />
                                  Đang xử lý...
                                </>
                              ) : (
                                "✓ Hoàn tất"
                              )}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>

      {/* Upload Modal */}
      <Modal show={showUploadModal} onHide={handleCloseUpload} centered>
        <Modal.Header closeButton>
          <Modal.Title>Upload kết quả khám sức khỏe tập thể</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedAssignment && (
            <div className="mb-3">
              <p>
                <strong>Tên nhóm:</strong> {selectedAssignment.groupName}
              </p>
              <p>
                <strong>Chuyên khoa:</strong> {selectedAssignment.specialtyName}
              </p>
            </div>
          )}
          <Form.Group>
            <Form.Label>
              Chọn file Excel đã chỉnh sửa <span className="text-danger">*</span>
            </Form.Label>
            <Form.Control
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
            />
            <Form.Text className="text-muted">
              File Excel đã điền kết quả và ghi chú cho từng bệnh nhân
            </Form.Text>
            {uploadFile && (
              <div className="mt-2 text-success small">
                ✓ Đã chọn: {uploadFile.name}
              </div>
            )}
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleCloseUpload} disabled={!!uploadingId}>
            Hủy
          </Button>
          <Button
            variant="primary"
            onClick={handleUpload}
            disabled={!uploadFile || !!uploadingId}
          >
            {uploadingId ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Đang upload...
              </>
            ) : (
              "Upload"
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

