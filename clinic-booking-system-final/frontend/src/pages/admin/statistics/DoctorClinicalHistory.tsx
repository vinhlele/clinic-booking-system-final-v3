import { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Alert,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import Swal from 'sweetalert2';
import {
  fetchDoctorClinicalHistory,
  type DoctorClinicalHistoryResponse,
} from '../../../api/admin';
import { BarChart, PieChart, GroupBarChart } from '../../../components/charts';

export default function DoctorClinicalHistory() {
  const { doctorId } = useParams<{ doctorId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<DoctorClinicalHistoryResponse | null>(null);

  // Get params from URL - default to current month
  const currentDate = new Date();
  const periodType = (searchParams.get('periodType') || 'MONTH') as 'MONTH' | 'QUARTER' | 'YEAR';
  const year = parseInt(searchParams.get('year') || currentDate.getFullYear().toString());
  const quarter = parseInt(searchParams.get('quarter') || '1');
  const month = parseInt(searchParams.get('month') || (currentDate.getMonth() + 1).toString());
  const selectedDoctorId = doctorId ? parseInt(doctorId) : null;

  // Generate years list
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 11 }, (_, i) => currentYear - 5 + i);

  // Update URL params
  const updateParams = (updates: { periodType?: 'MONTH' | 'QUARTER' | 'YEAR'; year?: number; quarter?: number; month?: number }) => {
    const newParams = new URLSearchParams(searchParams);
    if (updates.periodType) newParams.set('periodType', updates.periodType);
    if (updates.year) newParams.set('year', updates.year.toString());
    if (updates.quarter) newParams.set('quarter', updates.quarter.toString());
    else if (updates.periodType === 'YEAR' || updates.periodType === 'MONTH') newParams.delete('quarter');
    if (updates.month) newParams.set('month', updates.month.toString());
    else if (updates.periodType === 'YEAR' || updates.periodType === 'QUARTER') newParams.delete('month');
    setSearchParams(newParams);
  };

  // Handle back navigation
  const handleBack = () => {
    const params = new URLSearchParams();
    params.set('periodType', periodType);
    params.set('year', year.toString());
    if (periodType === 'QUARTER') {
      params.set('quarter', quarter.toString());
    } else if (periodType === 'MONTH') {
      params.set('month', month.toString());
    }
    navigate(`/admin/statistics/clinical-history`);
  };



  const handleLoadStatistics = async () => {
    if (!selectedDoctorId) {
      setError('Vui lòng chọn bác sĩ');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await fetchDoctorClinicalHistory(
        selectedDoctorId,
        periodType,
        year,
        periodType === 'QUARTER' ? quarter : undefined,
        periodType === 'MONTH' ? month : undefined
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
    if (selectedDoctorId) {
      handleLoadStatistics();
    }
  }, [selectedDoctorId, periodType, year, quarter, month]);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('vi-VN');
  };

  const formatNumber = (value: number | null | undefined) => {
    if (value === null || value === undefined) return 'N/A';
    return value.toLocaleString('vi-VN');
  };

  const formatPercentage = (value: number | null | undefined) => {
    if (value === null || value === undefined) return 'N/A';
    return `${value.toFixed(1)}%`;
  };

  const formatDuration = (minutes: number | null | undefined) => {
    if (minutes === null || minutes === undefined) return 'N/A';
    if (minutes < 60) return `${Math.round(minutes)} phút`;
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}p`;
  };


  // Export to PDF
  const handleExportPDF = async () => {
    if (!data) return;

    try {
      // Show loading
      Swal.fire({
        title: 'Đang tạo PDF...',
        text: 'Vui lòng đợi trong giây lát',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      const { exportClinicalHistoryPdf } = await import('../../../api/admin');
      const blob = await exportClinicalHistoryPdf('doctor', {
        periodType,
        year,
        quarter: periodType === 'QUARTER' ? quarter : undefined,
        month: periodType === 'MONTH' ? month : undefined,
        doctorId: data.doctorId,
      });

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const periodStr = periodType === 'YEAR' ? String(year)
        : periodType === 'QUARTER' ? `Q${quarter}-${year}`
        : `${month}-${year}`;
      link.download = `Lich-su-kham-benh-${data.doctorName.replace(/\s+/g, '-')}_${periodStr}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      // Show success
      await Swal.fire({
        icon: 'success',
        title: 'Thành công',
        text: 'Đã tạo file PDF thành công!',
        confirmButtonText: 'OK'
      });
    } catch (error: any) {
      console.error('Export PDF error:', error);
      const errorMessage = error?.message || error?.response?.data?.message || 'Không thể xuất PDF. Vui lòng thử lại.';
      await Swal.fire({
        icon: 'error',
        title: 'Lỗi',
        text: errorMessage,
        confirmButtonText: 'OK'
      });
    }
  };

  return (
    <div className="vstack gap-4" id="clinical-history-report">
      {/* Back Button */}
      <div className="d-flex justify-content-between align-items-center">
        <button className="btn-back" onClick={handleBack}>
          ← Quay lại
        </button>
        {data && (
          <button 
            className="btn btn-primary"
            onClick={handleExportPDF}
            title="Xuất báo cáo PDF"
          >
            📄 Xuất PDF
          </button>
        )}
      </div>

      {!selectedDoctorId && (
        <Alert variant="warning">
          Vui lòng chọn bác sĩ từ URL hoặc quay lại trang trước.
        </Alert>
      )}

      {/* Filter Card */}
      <Card className="shadow-sm filter-card">
        <Card.Body>
          <Row className="g-3">
            <Col md={2}>
              <Form.Group>
                <Form.Label className="fw-semibold">Loại kỳ</Form.Label>
                <Form.Select
                  value={periodType}
                  onChange={(e) => updateParams({ periodType: e.target.value as 'MONTH' | 'QUARTER' | 'YEAR' })}
                >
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
                  onChange={(e) => updateParams({ year: parseInt(e.target.value) })}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>

            {periodType === 'QUARTER' && (
              <Col md={2}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Quý</Form.Label>
                  <Form.Select
                    value={quarter}
                    onChange={(e) => updateParams({ quarter: parseInt(e.target.value) })}
                  >
                    <option value={1}>Quý I (01/01 - 31/03)</option>
                    <option value={2}>Quý II (01/04 - 30/06)</option>
                    <option value={3}>Quý III (01/07 - 30/09)</option>
                    <option value={4}>Quý IV (01/10 - 31/12)</option>
                  </Form.Select>
                </Form.Group>
              </Col>
            )}

            {periodType === 'MONTH' && (
              <Col md={2}>
                <Form.Group>
                  <Form.Label className="fw-semibold">Tháng</Form.Label>
                  <Form.Select
                    value={month}
                    onChange={(e) => updateParams({ month: parseInt(e.target.value) })}
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>
                        Tháng {m}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
            )}
          </Row>
        </Card.Body>
      </Card>

      {/* Error Alert */}
      {error && (
        <Alert variant="danger" dismissible onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Summary Cards */}
      {data && (
        <>
          <Row className="g-3">
            <Col md={2}>
              <Card className="shadow-sm bg-light">
                <Card.Body className="text-center">
                  <div className="text-muted small">Tổng lượt khám đã thực hiện</div>
                  <div className="h4 fw-bold text-primary mb-0">
                    {formatNumber(data.totalConsultations)}
                  </div>
                  <div className={`small mt-1 ${data.consultationGrowthRate && data.consultationGrowthRate >= 0 ? 'text-success' : 'text-danger'}`}>
                    {data.consultationGrowthRate != null ? formatPercentage(data.consultationGrowthRate) : ''} vs kỳ trước
                  </div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={2}>
              <Card className="shadow-sm bg-light">
                <Card.Body className="text-center">
                  <div className="text-muted small">Tổng bệnh nhân</div>
                  <div className="h4 fw-bold text-success mb-0">
                    {formatNumber(data.uniquePatients + (data.groupPatientsCount || 0))}
                  </div>
                  <div className={`small mt-1 ${data.consultationGrowthRate && data.consultationGrowthRate >= 0 ? 'text-success' : 'text-danger'}`}>
                    {data.consultationGrowthRate != null ? formatPercentage(data.consultationGrowthRate) : ''} vs kỳ trước
                  </div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={2}>
              <Card className="shadow-sm bg-light">
                <Card.Body className="text-center">
                  <div className="text-muted small">Bệnh nhân mới</div>
                  <div className="h4 fw-bold text-info mb-0">
                    {formatNumber(data.newPatientsCount)}
                  </div>
                  <div className={`small mt-1 ${data.consultationGrowthRate && data.consultationGrowthRate >= 0 ? 'text-success' : 'text-danger'}`}>
                    {data.consultationGrowthRate != null ? formatPercentage(data.consultationGrowthRate) : ''} vs kỳ trước
                  </div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={2}>
              <Card className="shadow-sm bg-light">
                <Card.Body className="text-center">
                  <div className="text-muted small">Số ca khám nhóm</div>
                  <div className="h4 fw-bold text-warning mb-0">
                    {formatNumber(data.groupSessionsCount || 0)}
                  </div>
                  <div className="small text-muted">
                    {formatNumber(data.groupPatientsCount || 0)} bệnh nhân
                  </div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={2}>
              <Card className="shadow-sm bg-light">
                <Card.Body className="text-center">
                  <div className="text-muted small">TB/ngày</div>
                  <div className="h4 fw-bold text-primary mb-0">
                    {data.averageConsultationsPerDay != null
                      ? data.averageConsultationsPerDay.toFixed(1)
                      : 'N/A'}
                  </div>
                  <div className={`small mt-1 ${data.consultationGrowthRate && data.consultationGrowthRate >= 0 ? 'text-success' : 'text-danger'}`}>
                    {data.consultationGrowthRate != null ? formatPercentage(data.consultationGrowthRate) : ''} vs kỳ trước
                  </div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={2}>
              <Card className="shadow-sm bg-light">
                <Card.Body className="text-center">
                  <div className="text-muted small">TB/tháng</div>
                  <div className="h4 fw-bold text-info mb-0">
                    {(() => {
                      const fromDate = new Date(data.fromDate);
                      const toDate = new Date(data.toDate);
                      const monthsDiff = (toDate.getFullYear() - fromDate.getFullYear()) * 12 + (toDate.getMonth() - fromDate.getMonth()) + 1;
                      const avgPerMonth = monthsDiff > 0 ? (data.totalConsultations || 0) / monthsDiff : 0;
                      return avgPerMonth > 0 ? avgPerMonth.toFixed(1) : 'N/A';
                    })()}
                  </div>
                  <div className="small text-muted">
                    Tổng số ca / số tháng
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Số lượng cuộc hẹn theo tháng */}
          {data && data.consultationsByMonth && Object.keys(data.consultationsByMonth).length > 0 && (periodType === 'QUARTER' || periodType === 'YEAR') && (
            <Row className="mb-4">
              <Col md={12}>
                <Card className="shadow-sm">
                  <Card.Header className="bg-white">
                    <h5 className="mb-0 fw-bold">
                      {periodType === 'QUARTER' 
                        ? `Số lượng cuộc hẹn theo tháng trong quý ${quarter}/${year}`
                        : `Số lượng cuộc hẹn theo tháng trong năm ${year}`}
                    </h5>
                  </Card.Header>
                  <Card.Body>
                    <BarChart
                      data={(() => {
                        const monthData = data.consultationsByMonth || {};
                        const monthNames: Record<string, string> = {
                          '01': 'Tháng 1', '02': 'Tháng 2', '03': 'Tháng 3', '04': 'Tháng 4',
                          '05': 'Tháng 5', '06': 'Tháng 6', '07': 'Tháng 7', '08': 'Tháng 8',
                          '09': 'Tháng 9', '10': 'Tháng 10', '11': 'Tháng 11', '12': 'Tháng 12'
                        };
                        
                        return Object.entries(monthData)
                          .map(([yearMonth, count]) => {
                            const month = yearMonth.split('-')[1];
                            return {
                              name: monthNames[month] || yearMonth,
                              value: count,
                              color: '#0d6efd'
                            };
                          })
                          .sort((a, b) => {
                            // Sort by month number
                            const aMonth = Object.keys(monthNames).findIndex(k => monthNames[k] === a.name);
                            const bMonth = Object.keys(monthNames).findIndex(k => monthNames[k] === b.name);
                            return aMonth - bMonth;
                          });
                      })()}
                      height={300}
                      showGrid={true}
                      showLegend={false}
                      label="Số lượng cuộc hẹn"
                    />
                  </Card.Body>
                </Card>
              </Col>
            </Row>
          )}

          {/* Charts Section - Row 1: Performance Metrics */}
          <Row className="g-4">
            {/* Tỉ lệ hoàn thành cuộc hẹn */}
            <Col md={6}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <h5 className="mb-0 fw-bold">Tỉ lệ hoàn thành cuộc hẹn</h5>
                </Card.Header>
                <Card.Body>
                  <PieChart
                    data={[
                      { 
                        name: 'Hoàn thành', 
                        value: data.completedAppointments || 0,
                        color: '#198754'
                      },
                      { 
                        name: 'Hủy (DOCTOR_REQUEST)', 
                        value: (data.totalConsultations || 0) - (data.completedAppointments || 0) - (data.groupPatientsCount || 0),
                        color: '#dc3545'
                      },
                    ].filter(item => item.value > 0)}
                    height={300}
                    showLegend={true}
                    label={true}
                    innerRadius={60}
                    outerRadius={100}
                  />
                  <div className="mt-3 text-center">
                    <div className="h5 fw-bold">
                      {data.completionRate != null ? `${(data.completionRate * 100).toFixed(1)}%` : 'N/A'}
                    </div>
                    <div className="text-muted small">Tỉ lệ hoàn thành</div>
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Thời gian trung bình của mỗi cuộc hẹn */}
            <Col md={6}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <h5 className="mb-0 fw-bold">Thời gian trung bình của mỗi cuộc hẹn</h5>
                </Card.Header>
                <Card.Body>
                  <BarChart
                    data={[
                      { 
                        name: 'Trung bình', 
                        value: data.avgConsultationDuration || 0,
                      },
                      { 
                        name: 'Ngắn nhất', 
                        value: data.minConsultationDuration || 0,
                      },
                      { 
                        name: 'Dài nhất', 
                        value: data.maxConsultationDuration || 0,
                      },
                    ].filter(item => item.value > 0)}
                    height={300}
                    color="#0dcaf0"
                    label="Thời lượng (phút)"
                    dataKey="value"
                  />
                  <div className="mt-3 text-center">
                    <div className="row g-2">
                      <div className="col-4">
                        <div className="small text-muted">Trung bình</div>
                        <div className="fw-bold">{formatDuration(data.avgConsultationDuration)}</div>
                      </div>
                      <div className="col-4">
                        <div className="small text-muted">Ngắn nhất</div>
                        <div className="fw-bold">{formatDuration(data.minConsultationDuration)}</div>
                      </div>
                      <div className="col-4">
                        <div className="small text-muted">Dài nhất</div>
                        <div className="fw-bold">{formatDuration(data.maxConsultationDuration)}</div>
                      </div>
                    </div>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Charts Section - Row 2: Work Schedule & Demographics */}
          <Row className="g-4">
            {/* Thời gian làm việc */}
            <Col md={6}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <h5 className="mb-0 fw-bold">Thời gian làm việc</h5>
                </Card.Header>
                <Card.Body>
                  <PieChart
                    data={[
                      { 
                        name: 'Ca có appointment', 
                        value: data.shiftsWithAppointments || 0,
                        color: '#198754'
                      },
                      { 
                        name: 'Ca không có appointment', 
                        value: data.shiftsWithoutAppointments || 0,
                        color: '#6c757d'
                      },
                    ].filter(item => item.value > 0)}
                    height={300}
                    showLegend={true}
                    label={true}
                    innerRadius={60}
                    outerRadius={100}
                  />
                  <div className="mt-3 text-center">
                    <div className="row g-2">
                      <div className="col-6">
                        <div className="small text-muted">Có appointment</div>
                        <div className="fw-bold">{formatNumber(data.shiftsWithAppointments || 0)} ca</div>
                      </div>
                      <div className="col-6">
                        <div className="small text-muted">Không có appointment</div>
                        <div className="fw-bold">{formatNumber(data.shiftsWithoutAppointments || 0)} ca</div>
                      </div>
                    </div>
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Số ca làm việc mà bác sĩ đã hủy */}
            <Col md={6}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <h5 className="mb-0 fw-bold">Số ca làm việc đã hủy</h5>
                </Card.Header>
                <Card.Body>
                  <div className="text-center py-5">
                    <div className="display-4 fw-bold text-danger mb-3">
                      {formatNumber(data.cancelledShiftsCount || 0)}
                    </div>
                    <div className="text-muted">ca đã hủy</div>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Charts Section - Row 3: Patient Demographics */}
          {(data.ageGroupBreakdown && Object.keys(data.ageGroupBreakdown).length > 0) || 
           (data.genderBreakdown && Object.keys(data.genderBreakdown).length > 0) ? (
            <Row className="g-4">
              <Col md={12}>
                <Card className="shadow-sm">
                  <Card.Header className="bg-white">
                    <h5 className="mb-0 fw-bold">Thống kê theo độ tuổi và giới tính</h5>
                  </Card.Header>
                  <Card.Body>
                    <GroupBarChart
                      data={(() => {
                        const ageOrder = ['0-16', '16-25', '25-60', '>60'];
                        const genderMap: Record<string, string> = {
                          'Male': 'Nam',
                          'Female': 'Nữ',
                          'Other': 'Khác',
                        };
                        
                        // Get age groups with data
                        const ageGroups = ageOrder.filter(key => 
                          data.ageGroupBreakdown && data.ageGroupBreakdown[key] > 0
                        );
                        
                        // Get genders with data
                        const genders = Object.entries(data.genderBreakdown || {})
                          .filter(([_, value]) => value > 0)
                          .map(([key]) => genderMap[key] || key)
                          .sort((a, b) => {
                            const order = ['Nam', 'Nữ', 'Khác', 'Unknown'];
                            return order.indexOf(a) - order.indexOf(b);
                          });
                        
                        // Create data points: one for each age group and one for each gender
                        const dataPoints: Array<{ name: string; 'Độ tuổi': number; 'Giới tính': number }> = [];
                        
                        // Add age groups
                        ageGroups.forEach(ageGroup => {
                          dataPoints.push({
                            name: ageGroup,
                            'Độ tuổi': data.ageGroupBreakdown![ageGroup],
                            'Giới tính': 0,
                          });
                        });
                        
                        // Add genders
                        genders.forEach(gender => {
                          const genderKey = Object.keys(genderMap).find(k => genderMap[k] === gender) || gender;
                          dataPoints.push({
                            name: gender,
                            'Độ tuổi': 0,
                            'Giới tính': data.genderBreakdown![genderKey] || 0,
                          });
                        });
                        
                        return dataPoints;
                      })()}
                      bars={[
                        { dataKey: 'Độ tuổi', name: 'Độ tuổi', color: '#0d6efd' },
                        { dataKey: 'Giới tính', name: 'Giới tính', color: '#ffc107' },
                      ]}
                      height={300}
                      showGrid={true}
                      showLegend={true}
                    />
                  </Card.Body>
                </Card>
              </Col>
            </Row>
          ) : null}

          {/* Table chi tiết - 5 nhóm */}
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <h5 className="mb-0 fw-bold">Chi tiết thống kê</h5>
            </Card.Header>
            <Card.Body className="p-0">
              <div className="table-responsive">
                <Table striped bordered hover className="mb-0">
                  <thead className="table-light">
                    <tr>
                      <th style={{ width: '25%' }}>Chỉ số</th>
                      <th style={{ width: '25%' }}>Giá trị</th>
                      <th style={{ width: '50%' }}>Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* I. Thông tin tổng quan */}
                    <tr className="table-primary">
                      <td colSpan={3} className="fw-bold">
                        I. Thông tin tổng quan
                      </td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Tổng lượt khám</td>
                      <td className="text-center fw-bold">{formatNumber(data.totalConsultations)}</td>
                      <td className="text-muted small">Cá nhân + bệnh nhân khám nhóm</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Khám cá nhân</td>
                      <td className="text-center">{formatNumber(data.individualConsultationsCount)}</td>
                      <td className="text-muted small">Số ca completed</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Khám nhóm</td>
                      <td className="text-center">{formatNumber(data.groupPatientsCount || 0)}</td>
                      <td className="text-muted small">Tổng bệnh nhân trong buổi group</td>
                    </tr>

                    {/* II. Thống kê bệnh nhân */}
                    <tr className="table-info">
                      <td colSpan={3} className="fw-bold">
                        II. Thống kê bệnh nhân
                      </td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Bệnh nhân unique</td>
                      <td className="text-center fw-bold">{formatNumber(data.uniquePatients)}</td>
                      <td className="text-muted small">Cá nhân + nhóm</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Bệnh nhân mới</td>
                      <td className="text-center">{formatNumber(data.newPatientsCount)}</td>
                      <td className="text-muted small">Lần đầu khám với bác sĩ trong kỳ</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Bệnh nhân cũ</td>
                      <td className="text-center">{formatNumber(data.returningPatientsCount)}</td>
                      <td className="text-muted small">Đã khám trước đó</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Trung bình khám/bệnh nhân</td>
                      <td className="text-center">{data.avgVisitsPerPatient != null ? data.avgVisitsPerPatient.toFixed(1) : 'N/A'}</td>
                      <td className="text-muted small">totalConsultations / uniquePatients</td>
                    </tr>

                    {/* III. Thời gian khám (Clinical Time Metrics) */}
                    <tr className="table-warning">
                      <td colSpan={3} className="fw-bold">
                        III. Thời gian khám (Clinical Time Metrics)
                      </td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Thời lượng khám trung bình</td>
                      <td className="text-center">{formatDuration(data.avgConsultationDuration)}</td>
                      <td className="text-muted small">phút</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Ca khám ngắn nhất</td>
                      <td className="text-center">{formatDuration(data.minConsultationDuration)}</td>
                      <td className="text-muted small">phút</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Ca khám dài nhất</td>
                      <td className="text-center">{formatDuration(data.maxConsultationDuration)}</td>
                      <td className="text-muted small">phút</td>
                    </tr>

                    {/* IV. Phân bố lượt khám theo thời gian */}
                    <tr className="table-success">
                      <td colSpan={3} className="fw-bold">
                        IV. Phân bố lượt khám theo thời gian
                      </td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Khám buổi sáng</td>
                      <td className="text-center">{formatNumber(data.morningCompletedCount)}</td>
                      <td className="text-muted small">completedAppointments</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Khám buổi chiều</td>
                      <td className="text-center">{formatNumber(data.afternoonCompletedCount)}</td>
                      <td className="text-muted small">completedAppointments</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Khám buổi tối</td>
                      <td className="text-center">{formatNumber(data.eveningCompletedCount)}</td>
                      <td className="text-muted small">completedAppointments</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Thống kê theo ngày trong tuần</td>
                      <td className="text-center">
                        {data.consultationsByDayOfWeek && Object.keys(data.consultationsByDayOfWeek).length > 0 ? (
                          <div className="small text-start">
                            {Object.entries(data.consultationsByDayOfWeek)
                              .sort(([a], [b]) => {
                                const dayOrder: Record<string, number> = {
                                  'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 'Thursday': 4,
                                  'Friday': 5, 'Saturday': 6, 'Sunday': 7
                                };
                                return (dayOrder[a] || 99) - (dayOrder[b] || 99);
                              })
                              .map(([day, count]) => (
                                <div key={day} className="mb-1">
                                  <span className="fw-semibold">{day}:</span> {formatNumber(count)}
                                </div>
                              ))}
                          </div>
                        ) : 'N/A'}
                      </td>
                      <td className="text-muted small">Mon–Sun</td>
                    </tr>
                    {periodType === 'YEAR' && data.consultationsByMonth && Object.keys(data.consultationsByMonth).length > 0 && (
                      <tr>
                        <td className="fw-semibold">Thống kê theo tháng</td>
                        <td className="text-center">
                          <div className="small text-start">
                            {Object.entries(data.consultationsByMonth)
                              .sort(([a], [b]) => a.localeCompare(b))
                              .map(([month, count]) => (
                                <div key={month} className="mb-1">
                                  <span className="fw-semibold">{month}:</span> {formatNumber(count)}
                                </div>
                              ))}
                          </div>
                        </td>
                        <td className="text-muted small">Nếu periodType = YEAR</td>
                      </tr>
                    )}
                    {periodType === 'YEAR' && data.consultationsByQuarter && Object.keys(data.consultationsByQuarter).length > 0 && (
                      <tr>
                        <td className="fw-semibold">Thống kê theo quý</td>
                        <td className="text-center">
                          <div className="small text-start">
                            {Object.entries(data.consultationsByQuarter)
                              .sort(([a], [b]) => a.localeCompare(b))
                              .map(([quarter, count]) => (
                                <div key={quarter} className="mb-1">
                                  <span className="fw-semibold">{quarter}:</span> {formatNumber(count)}
                                </div>
                              ))}
                          </div>
                        </td>
                        <td className="text-muted small">Nếu periodType = YEAR</td>
                      </tr>
                    )}

                    {/* V. Context liên quan lịch hẹn với bác sĩ */}
                    <tr className="table-secondary">
                      <td colSpan={3} className="fw-bold">
                        V. Bối cảnh lịch hẹn
                      </td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Lịch hẹn không đến (No-show)</td>
                      <td className="text-center text-danger">{formatNumber(data.noShowCountForDoctor)}</td>
                      <td className="text-muted small">Hệ thống đánh dấu khi kết thúc shift</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Lịch hẹn bị hủy do doctor</td>
                      <td className="text-center text-warning">{formatNumber(data.cancelledAfterConfirmCountForDoctor)}</td>
                      <td className="text-muted small">Số lịch hẹn đã confirm nhưng bác sĩ hủy</td>
                    </tr>
                    <tr>
                      <td className="fw-semibold">Tỉ lệ không khám (nonVisitedRate)</td>
                      <td className="text-center text-danger">
                        {data.nonVisitedRate != null ? `${(data.nonVisitedRate * 100).toFixed(1)}%` : 'N/A'}
                      </td>
                      <td className="text-muted small">(noShow + cancelled by doctor) / totalConfirmed</td>
                    </tr>
                  </tbody>
                </Table>
              </div>
            </Card.Body>
          </Card>

          {/* Group Health Requests Detail */}
          {data.groupHealthRequests && data.groupHealthRequests.length > 0 && (
            <Card className="shadow-sm">
              <Card.Header className="bg-success text-white">
                <h6 className="mb-0 fw-bold">Chi tiết khám nhóm</h6>
              </Card.Header>
              <Card.Body>
                <div className="table-responsive">
                  <table className="table table-hover">
                    <thead>
                      <tr>
                        <th>Mã yêu cầu</th>
                        <th>Tên nhóm</th>
                        <th>Ngày khám</th>
                        <th>Số bệnh nhân</th>
                        <th>Số ca (shift)</th>
                        <th>Số phần (parts)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.groupHealthRequests.map((req) => (
                        <tr key={req.requestId}>
                          <td>
                            <strong>#{req.requestId}</strong>
                          </td>
                          <td>{req.groupName}</td>
                          <td>{formatDate(req.preferredDate)}</td>
                          <td>
                            <span className="badge bg-primary">
                              {formatNumber(req.totalPatients)} bệnh nhân
                            </span>
                          </td>
                          <td>
                            <span className="badge bg-info">
                              {formatNumber(req.shiftsUsed)} ca
                            </span>
                          </td>
                          <td>
                            <span className="badge bg-secondary">
                              {formatNumber(req.partsCount)} phần
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="table-light">
                        <td colSpan={3} className="fw-bold text-end">
                          Tổng cộng:
                        </td>
                        <td className="fw-bold">
                          {formatNumber(
                            data.groupHealthRequests.reduce(
                              (sum, req) => sum + req.totalPatients,
                              0
                            )
                          )}{' '}
                          bệnh nhân
                        </td>
                        <td className="fw-bold">
                          {formatNumber(
                            data.groupHealthRequests.reduce(
                              (sum, req) => sum + req.shiftsUsed,
                              0
                            )
                          )}{' '}
                          ca
                        </td>
                        <td className="fw-bold">
                          {formatNumber(
                            data.groupHealthRequests.reduce(
                              (sum, req) => sum + req.partsCount,
                              0
                            )
                          )}{' '}
                          phần
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card.Body>
            </Card>
          )}
        </>
      )}

      {loading && !data && (
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" />
          <div className="mt-2 text-muted">Đang tải dữ liệu...</div>
        </div>
      )}
    </div>
  );
}


