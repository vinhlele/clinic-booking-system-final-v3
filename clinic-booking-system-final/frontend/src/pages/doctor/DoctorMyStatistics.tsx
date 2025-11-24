import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import {
  fetchMyStatistics,
  type MyStatisticsResponse,
  type TrendPoint,
} from '../../api/doctor';

type PeriodType = 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR';

export default function DoctorMyStatistics() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<MyStatisticsResponse | null>(null);

  // Filter state
  const [periodType, setPeriodType] = useState<PeriodType>('MONTH');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [month, setMonth] = useState<number>(new Date().getMonth() + 1);
  const [quarter, setQuarter] = useState<number>(1);
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Generate years list (current year ± 5 years)
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 11 }, (_, i) => currentYear - 5 + i);
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const quarters = ["I", "II", "III", "IV"];

  const handleLoadStatistics = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchMyStatistics(
        periodType,
        periodType === 'WEEK' ? undefined : year,
        periodType === 'MONTH' ? month : undefined,
        periodType === 'QUARTER' ? quarter : undefined,
        periodType === 'WEEK' ? selectedDate : undefined
      );
      setData(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể tải thống kê';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Auto load on mount
    handleLoadStatistics();
  }, []);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('vi-VN');
  };

  const formatPercentage = (value: number, total: number) => {
    if (total === 0) return '0%';
    return `${((value / total) * 100).toFixed(1)}%`;
  };

  const getPeriodLabel = () => {
    if (!data) return '';
    switch (data.periodType) {
      case 'WEEK':
        if (data.selectedDate) {
          const date = new Date(data.selectedDate);
          return `Tuần chứa ngày ${date.toLocaleDateString('vi-VN')}`;
        }
        return `Tuần ${data.week || ''}`;
      case 'MONTH':
        return `Tháng ${data.month}/${data.year}`;
      case 'QUARTER':
        return `Quý ${data.quarter} năm ${data.year}`;
      case 'YEAR':
        return `Năm ${data.year}`;
      default:
        return '';
    }
  };

  return (
    <div className="vstack gap-4">
      <div className="d-flex justify-content-between align-items-center">
        <h2 className="fw-bold mb-0">Thống kê của tôi</h2>
      </div>

      {/* Filter Card */}
      <Card className="shadow-sm">
        <Card.Body>
          <Row className="g-3">
            <Col md={3}>
              <Form.Group>
                <Form.Label className="fw-semibold">Loại kỳ</Form.Label>
                <Form.Select
                  value={periodType}
                  onChange={(e) => setPeriodType(e.target.value as PeriodType)}
                >
                  <option value="WEEK">Theo tuần</option>
                  <option value="MONTH">Theo tháng</option>
                  <option value="QUARTER">Theo quý</option>
                  <option value="YEAR">Theo năm</option>
                </Form.Select>
              </Form.Group>
            </Col>

            <Col md={2}>
              <Form.Group>
                <Form.Label className="fw-semibold">Năm</Form.Label>
                <Form.Select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>

            {periodType === 'WEEK' && (
              <Col md={3}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Chọn ngày</Form.Label>
                  <Form.Control
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    max={new Date().toISOString().split('T')[0]}
                  />
                </Form.Group>
              </Col>
            )}

            {periodType === 'MONTH' && (
              <Col md={2}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Tháng</Form.Label>
                  <Form.Select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                  >
                    {months.map((m) => (
                      <option key={m} value={m}>
                        Tháng {m}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
            )}

            {periodType === 'QUARTER' && (
              <Col md={2}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Quý</Form.Label>
                  <Form.Select
                    value={quarter}
                    onChange={(e) => setQuarter(Number(e.target.value))}
                  >
                    {quarters.map((q) => (
                      <option key={q} value={q}>
                        Quý {q}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
            )}

            <Col
              md={
                periodType === 'YEAR'
                  ? 7
                  : periodType === 'QUARTER' || periodType === 'MONTH'
                  ? 5
                  : periodType === 'WEEK'
                  ? 4
                  : 5
              }
              className="d-flex align-items-end"
            >
              <Button
                variant="primary"
                onClick={handleLoadStatistics}
                disabled={loading}
                className="w-100"
              >
                {loading ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Đang tải...
                  </>
                ) : (
                  'Tải thống kê'
                )}
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Error Alert */}
      {error && (
        <Alert variant="danger" dismissible onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Statistics Info */}
      {data && (
        <Card className="shadow-sm">
          <Card.Body>
            <Row className="mb-3">
              <Col>
                <div className="text-muted small">Kỳ thống kê</div>
                <div className="fw-bold">{getPeriodLabel()}</div>
              </Col>
              <Col>
                <div className="text-muted small">Từ ngày</div>
                <div className="fw-bold">{formatDate(data.fromDate)}</div>
              </Col>
              <Col>
                <div className="text-muted small">Đến ngày</div>
                <div className="fw-bold">{formatDate(data.toDate)}</div>
              </Col>
            </Row>
          </Card.Body>
        </Card>
      )}

      {/* Snapshot Statistics */}
      {data && (
        <Row className="g-3">
          <Col md={3}>
            <Card className="shadow-sm border-0" style={{ backgroundColor: '#e6f0ff' }}>
              <Card.Body>
                <div className="text-muted small">Tổng cuộc hẹn</div>
                <div className="display-6 fw-bold">{data.totalAppointments}</div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={3}>
            <Card className="shadow-sm border-0" style={{ backgroundColor: '#dff7f0' }}>
              <Card.Body>
                <div className="text-muted small">Hoàn thành</div>
                <div className="display-6 fw-bold text-success">
                  {data.completedAppointments}
                </div>
                <div className="text-muted small">
                  {formatPercentage(data.completedAppointments, data.totalAppointments)}
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={3}>
            <Card className="shadow-sm border-0" style={{ backgroundColor: '#fff4d6' }}>
              <Card.Body>
                <div className="text-muted small">Bệnh nhân</div>
                <div className="display-6 fw-bold">{data.uniquePatients}</div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={3}>
            <Card className="shadow-sm border-0" style={{ backgroundColor: '#ffe6e6' }}>
              <Card.Body>
                <div className="text-muted small">Hủy / Không đến</div>
                <div className="display-6 fw-bold text-danger">
                  {data.canceledAppointments + data.noShowAppointments}
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* New vs Returning Patients */}
      {data && (
        <Row className="g-3">
          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">Bệnh nhân mới vs Bệnh nhân cũ</h5>
              </Card.Header>
              <Card.Body>
                <Row>
                  <Col>
                    <div className="text-center">
                      <div className="text-muted small">Bệnh nhân mới</div>
                      <div className="display-5 fw-bold text-primary">
                        {data.newPatientsCount}
                      </div>
                      <div className="text-muted small">
                        {formatPercentage(
                          data.newPatientsCount,
                          data.newPatientsCount + data.returningPatientsCount
                        )}
                      </div>
                    </div>
                  </Col>
                  <Col>
                    <div className="text-center">
                      <div className="text-muted small">Bệnh nhân cũ</div>
                      <div className="display-5 fw-bold text-success">
                        {data.returningPatientsCount}
                      </div>
                      <div className="text-muted small">
                        {formatPercentage(
                          data.returningPatientsCount,
                          data.newPatientsCount + data.returningPatientsCount
                        )}
                      </div>
                    </div>
                  </Col>
                </Row>
              </Card.Body>
            </Card>
          </Col>
          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">Chi tiết trạng thái</h5>
              </Card.Header>
              <Card.Body>
                <div className="d-flex justify-content-between mb-2">
                  <span>Hoàn thành:</span>
                  <span className="fw-bold text-success">
                    {data.completedAppointments}
                  </span>
                </div>
                <div className="d-flex justify-content-between mb-2">
                  <span>Hủy:</span>
                  <span className="fw-bold text-danger">
                    {data.canceledAppointments}
                  </span>
                </div>
                <div className="d-flex justify-content-between mb-2">
                  <span>Không đến:</span>
                  <span className="fw-bold text-warning">
                    {data.noShowAppointments}
                  </span>
                </div>
                <hr />
                <div className="d-flex justify-content-between">
                  <span className="fw-bold">Tổng:</span>
                  <span className="fw-bold">{data.totalAppointments}</span>
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* Trend Table */}
      {data && data.trend && data.trend.length > 0 && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <h5 className="mb-0 fw-bold">Xu hướng theo thời gian</h5>
          </Card.Header>
          <Card.Body className="p-0">
            <div className="table-responsive">
              <Table striped bordered hover className="mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: '15%' }}>Kỳ</th>
                    <th style={{ width: '12%' }} className="text-center">
                      Tổng
                    </th>
                    <th style={{ width: '12%' }} className="text-center">
                      Hoàn thành
                    </th>
                    <th style={{ width: '12%' }} className="text-center">
                      Hủy
                    </th>
                    <th style={{ width: '12%' }} className="text-center">
                      Không đến
                    </th>
                    <th style={{ width: '15%' }} className="text-center">
                      Tỷ lệ hoàn thành
                    </th>
                    <th style={{ width: '22%' }}>Khoảng thời gian</th>
                  </tr>
                </thead>
                <tbody>
                  {data.trend.map((point, index) => (
                    <TrendRow key={index} point={point} />
                  ))}
                </tbody>
              </Table>
            </div>
          </Card.Body>
        </Card>
      )}

      {loading && !data && (
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" />
          <div className="mt-2 text-muted">Đang tải dữ liệu...</div>
        </div>
      )}

      {data && (!data.trend || data.trend.length === 0) && (
        <Card className="shadow-sm">
          <Card.Body className="text-center text-muted py-5">
            Không có dữ liệu trong kỳ này
          </Card.Body>
        </Card>
      )}
    </div>
  );
}

// Component for trend row
function TrendRow({ point }: { point: TrendPoint }) {
  const formatPercentage = (value: number, total: number) => {
    if (total === 0) return '0%';
    return `${((value / total) * 100).toFixed(1)}%`;
  };

  const getCompletionRateColor = (rate: number) => {
    if (rate >= 0.8) return 'text-success';
    if (rate >= 0.6) return 'text-warning';
    return 'text-danger';
  };

  const completionRate =
    point.totalAppointments > 0
      ? point.completedAppointments / point.totalAppointments
      : 0;

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('vi-VN');
  };

  return (
    <tr>
      <td className="fw-semibold">{point.label}</td>
      <td className="text-center">{point.totalAppointments}</td>
      <td className="text-center text-success fw-semibold">
        {point.completedAppointments}
      </td>
      <td className="text-center text-danger">{point.canceledAppointments}</td>
      <td className="text-center text-warning">{point.noShowAppointments}</td>
      <td
        className={`text-center fw-bold ${getCompletionRateColor(
          completionRate
        )}`}
      >
        {formatPercentage(point.completedAppointments, point.totalAppointments)}
      </td>
      <td className="text-muted small">
        {formatDate(point.fromDate)} - {formatDate(point.toDate)}
      </td>
    </tr>
  );
}

