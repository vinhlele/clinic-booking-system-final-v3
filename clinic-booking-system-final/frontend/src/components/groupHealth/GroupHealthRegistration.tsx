import { useState, useEffect } from "react";
import { Modal, Button, Form, Alert, Spinner } from "react-bootstrap";
import { uploadGroupHealthRequest, downloadTemplateFile } from "../../api/groupHealth";
import { fetchSpecialties, type Specialty } from "../../api/specialty";
import { useToast } from "../common/ToastProvider";
import { getErrorMessage } from "../../utils/error";

interface GroupHealthRegistrationProps {
  show: boolean;
  onHide: () => void;
  onSuccess?: () => void;
}

export default function GroupHealthRegistration({
  show,
  onHide,
  onSuccess,
}: GroupHealthRegistrationProps) {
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
    if (show) {
      fetchSpecialties()
        .then(setSpecialties)
        .catch(() => {});
      
      // Set minimum date to today
      const today = new Date().toISOString().split("T")[0];
      setPreferredDate(today);
    }
  }, [show]);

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
      onSuccess?.();
      onHide();
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      setError("");
      setGroupName("");
      setPhoneNumber("");
      setSelectedSpecialtyIds([]);
      setExcelFile(null);
      onHide();
    }
  };

  // Get minimum date (today)
  const today = new Date().toISOString().split("T")[0];

  return (
    <Modal show={show} onHide={handleClose} size="lg" centered>
      <Modal.Header closeButton>
        <Modal.Title>Đăng ký khám sức khỏe tập thể</Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          {error && (
            <Alert variant="danger" onClose={() => setError("")} dismissible>
              {error}
            </Alert>
          )}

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

          <Form.Group className="mb-3">
            <Form.Label>
              Chuyên khoa <span className="text-danger">*</span>
            </Form.Label>
            <div className="border rounded p-3" style={{ maxHeight: "200px", overflowY: "auto" }}>
              {specialties.map((specialty) => (
                <Form.Check
                  key={specialty.id}
                  type="checkbox"
                  id={`specialty-${specialty.id}`}
                  label={specialty.name}
                  checked={selectedSpecialtyIds.includes(specialty.id)}
                  onChange={(e) => handleSpecialtyChange(specialty.id, e.target.checked)}
                />
              ))}
            </div>
            {selectedSpecialtyIds.length > 0 && (
              <div className="mt-2 text-muted small">
                Đã chọn: {selectedSpecialtyIds.length} chuyên khoa
              </div>
            )}
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label>Ngày ưu tiên</Form.Label>
            <Form.Control
              type="date"
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
              min={today}
            />
            <Form.Text className="text-muted">
              Chọn ngày mong muốn (từ hôm nay trở đi)
            </Form.Text>
          </Form.Group>

          <Form.Group className="mb-3">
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
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleClose} disabled={loading}>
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
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

