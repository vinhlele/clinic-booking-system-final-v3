import { useState, useEffect } from "react";
import { Container, Card, Button, Form, Alert, Spinner, Row, Col } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { uploadGroupHealthRequest, downloadTemplateFile } from "../../api/groupHealth";
import { fetchSpecialties, type Specialty } from "../../api/specialty";
import { useToast } from "../../components/common/ToastProvider";
import { getErrorMessage } from "../../utils/error";

export default function GroupHealthRegistrationPage() {
  const navigate = useNavigate();
  const [groupName, setGroupName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [selectedSpecialtyIds, setSelectedSpecialtyIds] = useState<number[]>([]);
  const [preferredDate, setPreferredDate] = useState("");
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    fetchSpecialties()
      .then(setSpecialties)
      .catch(() => {});
    
    // Set minimum date to today
    const today = new Date().toISOString().split("T")[0];
    setPreferredDate(today);
  }, []);

  const handleSpecialtyChange = (specialtyId: number, checked: boolean) => {
    if (checked) {
      setSelectedSpecialtyIds([...selectedSpecialtyIds, specialtyId]);
    } else {
      setSelectedSpecialtyIds(selectedSpecialtyIds.filter((id) => id !== specialtyId));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setExcelFile(file);
      setError("");
    }
  };

  const handleDownloadTemplate = () => {
    downloadTemplateFile();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Validation
    if (!groupName.trim()) {
      setError("Vui lòng nhập tên nhóm");
      return;
    }
    if (!phoneNumber.trim()) {
      setError("Vui lòng nhập số điện thoại");
      return;
    }
    if (selectedSpecialtyIds.length === 0) {
      setError("Vui lòng chọn ít nhất một chuyên khoa");
      return;
    }
    if (!excelFile) {
      setError("Vui lòng tải lên file Excel");
      return;
    }

    setLoading(true);
    try {
      await uploadGroupHealthRequest({
        groupName: groupName.trim(),
        phoneNumber: phoneNumber.trim(),
        specialtyIds: selectedSpecialtyIds,
        preferredDate: preferredDate || undefined,
        excelFile,
      });
      showSuccess("Đăng ký khám sức khỏe tập thể thành công!");
      // Reset form
      setGroupName("");
      setPhoneNumber("");
      setSelectedSpecialtyIds([]);
      setPreferredDate(new Date().toISOString().split("T")[0]);
      setExcelFile(null);
      // Navigate back after 2 seconds
      setTimeout(() => {
        navigate("/appointment");
      }, 2000);
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showError(message);
    } finally {
      setLoading(false);
    }
  };

  // Get minimum date (today)
  const today = new Date().toISOString().split("T")[0];

  return (
    <Container className="appt-card p-4">
      <div className="mb-4">
      <div className="appt-bottom">
        <button className="btn-back p-2 px-3" onClick={() => navigate(-1)}>
          Quay lại
        </button>
        </div>
        <h2 className="mb-1">Đăng ký khám sức khỏe tập thể</h2>
        <p className="text-muted">Điền thông tin để đăng ký khám sức khỏe cho nhóm/tổ chức của bạn</p>
      </div>

      <Card>
        <Card.Body>
          <Form onSubmit={handleSubmit}>
            {error && (
              <Alert variant="danger" onClose={() => setError("")} dismissible className="mb-4">
                {error}
              </Alert>
            )}
            <Row>
                <Col md={6}>
                <Form.Group className="mb-3">
                    <Form.Label>
                        Tên nhóm <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                        type="text"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="Nhập tên nhóm/tổ chức"
                        required
                    />
                    </Form.Group>
                </Col>
                <Col md={6}>
                <Form.Group className="mb-3">
                    <Form.Label>
                        Số điện thoại <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                        type="tel"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="Nhập số điện thoại liên hệ"
                        required
                />
                </Form.Group>
                </Col>
            </Row>

            
            <Row>
                <Col md={6}>
                    <Form.Group className="mb-3">
                    <Form.Label>
                        Chuyên khoa <span className="text-danger">*</span>
                    </Form.Label>
                    <div className="border rounded p-3" style={{ maxHeight: "300px", overflowY: "auto" }}>
                        {specialties.length === 0 ? (
                        <div className="text-muted">Đang tải danh sách chuyên khoa...</div>
                        ) : (
                        specialties.map((specialty) => (
                            <Form.Check
                            key={specialty.id}
                            type="checkbox"
                            id={`specialty-${specialty.id}`}
                            label={specialty.name}
                            checked={selectedSpecialtyIds.includes(specialty.id)}
                            onChange={(e) => handleSpecialtyChange(specialty.id, e.target.checked)}
                            />
                        ))
                        )}
                    </div>
                    {selectedSpecialtyIds.length > 0 && (
                        <div className="mt-2 text-muted small">
                        Đã chọn: {selectedSpecialtyIds.length} chuyên khoa
                        </div>
                    )}
                    </Form.Group>
                </Col>
                <Col md={6}>
                    <Row>
                        <Form.Group className="mb-3">
                        <Form.Label>Ngày dự kiến</Form.Label>
                        <Form.Control
                            type="date"
                            value={preferredDate}
                            onChange={(e) => setPreferredDate(e.target.value)}
                            min={today}
                        />
                        </Form.Group>                       
                    </Row>
                    <Row>
                        <Form.Label>
                            File danh sách thành viên <span className="text-danger">*</span>
                        </Form.Label>
                        <div className="mb-2">
                            <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={handleDownloadTemplate}
                            type="button"
                            >
                            📥 Tải file mẫu
                            </Button>
                        </div>
                    </Row>
                </Col>
            </Row>
            

            <Form.Group className="mb-4">
              <Form.Control
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                required
              />
              <Form.Text className="text-muted">
                File Excel/CSV chứa danh sách thành viên (Họ và tên, Gmail, Số điện thoại, Năm sinh, Giới tính)
              </Form.Text>
              {excelFile && (
                <div className="mt-2 text-success small">
                  ✓ Đã chọn: {excelFile.name}
                </div>
              )}
            </Form.Group>

            <div className="d-flex justify-content-end gap-2">
              <Button variant="secondary" onClick={() => navigate(-1)} disabled={loading}>
                Hủy
              </Button>
              <Button variant="primary" type="submit" disabled={loading}>
                {loading ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Đang xử lý...
                  </>
                ) : (
                  "Đăng ký"
                )}
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}

