import { Card } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';

export default function AdminStatistics() {
  const navigate = useNavigate();

  return (
    <div className="vstack gap-4">
      <div className="d-flex justify-content-between align-items-center">
        <h2 className="fw-bold mb-0">Thống kê</h2>
      </div>

      <Card className="shadow-sm">
        <Card.Body>
          <div className="text-center py-5">
            <h5 className="mb-4">Lịch sử khám bệnh</h5>
            <p className="text-muted mb-4">
              Xem thống kê chi tiết về lịch sử khám bệnh của bác sĩ
            </p>
            <button
              className="btn btn-primary"
              onClick={() => navigate('/admin/statistics/clinical-history')}
            >
              Xem báo cáo lịch sử khám bệnh
            </button>
          </div>
        </Card.Body>
      </Card>
    </div>
  );
}

