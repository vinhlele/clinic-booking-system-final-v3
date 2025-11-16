import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Badge,
  Button,
  Card,
  Spinner,
  Table,
} from "react-bootstrap";
import {
  fetchGroupHealthRequests,
  type GroupHealthRequest,
  type GroupHealthRequestStatus,
} from "../../api/groupHealth";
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

function getStatusBadgeVariant(status: GroupHealthRequestStatus): "primary" | "success" | "danger" | "secondary" {
  switch (status) {
    case "PENDING":
      return "primary";
    case "APPROVED":
      return "success";
    case "REJECTED":
      return "danger";
    case "COMPLETED":
      return "secondary";
    default:
      return "secondary";
  }
}

function getStatusLabel(status: GroupHealthRequestStatus): string {
  switch (status) {
    case "PENDING":
      return "Pending";
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "COMPLETED":
      return "Completed";
    default:
      return status;
  }
}

function formatDepartments(departments?: string | null): string[] {
  if (!departments) return [];
  return departments
    .split(",")
    .map((d) => d.trim())
    .filter((d) => d.length > 0);
}

export default function AdminGroupHealth() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState<GroupHealthRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await fetchGroupHealthRequests(statusFilter || undefined);
      setRequests(list);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể tải danh sách yêu cầu";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleAnalyze = (id: number) => {
    navigate(`/admin/group-health/${id}/analyze`);
  };

  const handleView = (id: number) => {
    navigate(`/admin/group-health/${id}/analyze`);
  };

  const canAnalyze = (status: GroupHealthRequestStatus): boolean => {
    return status === "PENDING";
  };

  const canView = (status: GroupHealthRequestStatus): boolean => {
    return status === "APPROVED" || status === "COMPLETED";
  };

  return (
    <div className="page-section">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h2 className="mb-1">Booking Requests</h2>
          <p className="text-muted mb-0">Quản lý yêu cầu khám sức khỏe tập thể</p>
        </div>
        <div>
          <select
            className="form-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ width: "auto", display: "inline-block" }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onClose={() => setError("")} dismissible>
          {error}
        </Alert>
      )}

      <Card className="shadow-sm border-0">
        <Card.Body>
          {loading ? (
            <div className="d-flex justify-content-center align-items-center py-5">
              <Spinner animation="border" />
              <span className="ms-2">Đang tải...</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center text-muted py-5">
              Không có yêu cầu nào
            </div>
          ) : (
            <Table responsive hover className="align-middle mb-0">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Group Name</th>
                  <th>Phone Number</th>
                  <th>Specialty</th>
                  <th>Preferred Date</th>
                  <th>Status</th>
                  <th style={{ width: 200 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => {
                  const canAnalyzeAction = canAnalyze(request.status);
                  const canViewAction = canView(request.status);

                  return (
                    <tr key={request.id}>
                      <td>
                        <strong>{request.id}</strong>
                      </td>
                      <td>{request.groupName}</td>
                      <td>{request.phoneNumber}</td>
                      <td>
                        {(() => {
                          const deptList = formatDepartments(request.departments);
                          if (deptList.length === 0) return "—";
                          return (
                            <div className="d-flex flex-wrap gap-1">
                              {deptList.map((dept, idx) => (
                                <Badge key={idx} bg="info" className="text-wrap">
                                  {dept}
                                </Badge>
                              ))}
                            </div>
                          );
                        })()}
                      </td>
                      <td>{formatDate(request.preferredDate)}</td>
                      <td>
                        <Badge bg={getStatusBadgeVariant(request.status)}>
                          {getStatusLabel(request.status)}
                        </Badge>
                      </td>
                      <td>
                        <div className="d-flex gap-2">
                          {canAnalyzeAction && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => handleAnalyze(request.id)}
                            >
                              Analyze
                            </Button>
                          )}
                          {canViewAction && (
                            <Button
                              size="sm"
                              variant="info"
                              onClick={() => handleView(request.id)}
                            >
                              View
                            </Button>
                          )}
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
    </div>
  );
}

