import { useEffect, useState, useMemo } from 'react';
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
  fetchSpecialtyClinicalHistory,
  type SpecialtyClinicalHistoryResponse,
} from '../../../api/admin';
import { BarChart, HorizontalBarChart, PieChart, GroupBarChart } from '../../../components/charts';

export default function SpecialtyClinicalHistory() {
  const { specialtyId } = useParams<{ specialtyId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<SpecialtyClinicalHistoryResponse | null>(null);

  // Get params from URL
  const periodType = (searchParams.get('periodType') || 'QUARTER') as 'QUARTER' | 'YEAR';
  const year = parseInt(searchParams.get('year') || new Date().getFullYear().toString());
  const quarter = parseInt(searchParams.get('quarter') || '1');
  const selectedSpecialtyId = specialtyId ? parseInt(specialtyId) : null;




  // Auto-load when params change
  useEffect(() => {
    // Xóa month parameter nếu có (không cần thiết cho QUARTER/YEAR)
    const params = new URLSearchParams(searchParams);
    if (params.has('month')) {
      params.delete('month');
      setSearchParams(params, { replace: true });
    }
    
    if (selectedSpecialtyId) {
      setLoading(true);
      setError('');
      fetchSpecialtyClinicalHistory(
        selectedSpecialtyId,
        periodType,
        year,
        periodType === 'QUARTER' ? quarter : undefined
      )
        .then((result) => {
          setData(result);
        })
        .catch((err) => {
          const message =
            err instanceof Error ? err.message : 'Không thể tải thống kê';
          setError(message);
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [selectedSpecialtyId, periodType, year, quarter]);

  const formatNumber = (value: number | null | undefined) => {
    if (value === null || value === undefined) return 'N/A';
    return value.toLocaleString('vi-VN');
  };

  const formatPercentage = (value: number | null | undefined) => {
    if (value === null || value === undefined) return 'N/A';
    return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
  };

  // Generate years list
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 11 }, (_, i) => currentYear - 5 + i);

  // Update URL params
  const updateParams = (updates: { periodType?: 'QUARTER' | 'YEAR'; year?: number; quarter?: number }) => {
    const newParams = new URLSearchParams(searchParams);
    if (updates.periodType) {
      newParams.set('periodType', updates.periodType);
      // Xóa month parameter nếu không phải MONTH periodType
      newParams.delete('month');
    }
    if (updates.year) newParams.set('year', updates.year.toString());
    if (updates.quarter) newParams.set('quarter', updates.quarter.toString());
    else if (updates.periodType === 'YEAR') newParams.delete('quarter');
    setSearchParams(newParams);
  };

  // Sort theo totalConsultations desc (mặc định)
  const sortedAndRankedItems = useMemo(() => {
    if (!data) return [];
    return [...data.items].sort((a, b) => b.totalConsultations - a.totalConsultations);
  }, [data]);

  // Calculate chart data
  const top5DoctorsData = useMemo(() => {
    if (!data) return [];
    return sortedAndRankedItems.slice(0, 5).map(item => ({
      name: item.doctorName,
      value: item.totalConsultations,
    }));
  }, [data, sortedAndRankedItems]);

  const visitTypeData = useMemo(() => {
    if (!data) return [];
    const individual = data.items.reduce((sum, item) => sum + (item.completedAppointments || 0), 0);
    const group = data.totalGroupPatients || 0;
    return [
      { name: 'Khám cá nhân', value: individual, color: '#0d6efd' },
      { name: 'Khám nhóm', value: group, color: '#198754' },
    ].filter(item => item.value > 0);
  }, [data]);

  const bookingMethodData = useMemo(() => {
    if (!data) return [];
    const online = data.items.reduce((sum, item) => sum + (item.onlineBookingCount || 0), 0);
    const walkIn = data.items.reduce((sum, item) => sum + (item.walkInCount || 0), 0);
    const groupHealth = data.totalGroupPatients || 0;
    return [
      { name: 'Đặt lịch trên web', value: online, color: '#0d6efd' },
      { name: 'Đặt lịch trực tiếp', value: walkIn, color: '#198754' },
      { name: 'Đặt lịch theo nhóm', value: groupHealth, color: '#ffc107' },
    ].filter(item => item.value > 0);
  }, [data]);

  const ageGroupChartData = useMemo(() => {
    if (!data?.ageGroupBreakdown) return [];
    const order = ['0-16', '16-25', '25-60', '>60'];
    return order
      .filter(key => data.ageGroupBreakdown[key] > 0)
      .map(key => ({
        name: key,
        value: data.ageGroupBreakdown[key],
        color: key === '0-16' ? '#0d6efd' : key === '16-25' ? '#198754' : key === '25-60' ? '#ffc107' : '#fd7e14',
      }));
  }, [data]);

  const genderChartData = useMemo(() => {
    if (!data?.genderBreakdown) return [];
    const genderMap: Record<string, string> = {
      'MALE': 'Nam',
      'FEMALE': 'Nữ',
      'OTHER': 'Khác',
    };
    return Object.entries(data.genderBreakdown)
      .filter(([_, value]) => value > 0)
      .map(([key, value]) => ({
        name: genderMap[key] || key,
        value: value,
        color: key === 'MALE' ? '#0d6efd' : key === 'FEMALE' ? '#ffc107' : '#6f42c1',
      }));
  }, [data]);

  // Handle back navigation
  const handleBack = () => {
    const params = new URLSearchParams();
    params.set('periodType', periodType);
    params.set('year', year.toString());
    if (periodType === 'QUARTER') {
      params.set('quarter', quarter.toString());
    }
    navigate(`/admin/statistics/clinical-history`);
  };

  const handleViewDetail = (doctorId: number) => {
    const params = new URLSearchParams(searchParams);
    navigate(`/admin/statistics/clinical-history/doctor/${doctorId}?${params.toString()}`);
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
      const blob = await exportClinicalHistoryPdf('specialty', {
        periodType: data.periodType,
        year: data.year,
        quarter: data.quarter || undefined,
        specialtyId: data.specialtyId,
      });

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Lich-su-kham-benh-${data.specialtyName.replace(/\s+/g, '-')}_${data.periodType === 'QUARTER' ? `Q${data.quarter}-${data.year}` : data.year}.pdf`;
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
      <div className="d-flex justify-content-between align-items-center">
        <h2 className="fw-bold mb-0">Lịch sử khám bệnh - {data?.specialtyName || 'Chuyên khoa'}</h2>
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

      {/* Back Button */}
      <div className="d-flex justify-content-start">
        <button className="btn-back" onClick={handleBack}>
          ← Quay lại
        </button>
      </div>

      {!selectedSpecialtyId && (
        <Alert variant="warning">
          Vui lòng chọn chuyên khoa từ URL hoặc quay lại trang trước.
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
                  onChange={(e) => updateParams({ periodType: e.target.value as 'QUARTER' | 'YEAR' })}
                >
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
        <Row className="g-3">
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Tổng số bác sĩ</div>
                <div className="h4 fw-bold text-secondary mb-0">
                  {formatNumber(data.totalDoctors)}
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Tổng lượt khám đã thực hiện</div>
                <div className="h4 fw-bold text-primary mb-0">
                  {formatNumber(data.totalConsultations)}
                </div>
                <div className={`small mt-1 ${data.consultationsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(data.consultationsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Tổng bệnh nhân</div>
                <div className="h4 fw-bold text-success mb-0">
                  {formatNumber(data.totalUniquePatients)}
                </div>
                <div className={`small mt-1 ${data.consultationsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(data.consultationsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Bệnh nhân mới</div>
                <div className="h4 fw-bold text-info mb-0">
                  {formatNumber(data.totalNewPatients)}
                </div>
                <div className={`small mt-1 ${data.consultationsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(data.consultationsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Số ca khám nhóm</div>
                <div className="h4 fw-bold text-warning mb-0">
                  {formatNumber(data.totalGroupSessions)}
                </div>
                <div className={`small mt-1 ${data.consultationsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(data.consultationsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">TB/BS/ngày</div>
                <div className="h4 fw-bold text-primary mb-0">
                  {data.avgConsultationsPerDoctorPerDay.toFixed(1)}
                </div>
                <div className={`small mt-1 ${data.consultationsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(data.consultationsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* Số lượng cuộc hẹn theo tháng */}
      {data && data.consultationsByMonth && Object.keys(data.consultationsByMonth).length > 0 && (
        <Row className="mb-4">
          <Col md={12}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">
                  {data.periodType === 'QUARTER' 
                    ? `Số lượng cuộc hẹn theo tháng trong quý ${data.quarter}/${data.year}`
                    : `Số lượng cuộc hẹn theo tháng trong năm ${data.year}`}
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

      {/* Charts Section */}
      {data && (
        <Row className="g-4">
          {/* Top 5 Doctors - Horizontal Bar */}
          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">Top 5 bác sĩ theo lượt khám</h5>
              </Card.Header>
              <Card.Body>
                <HorizontalBarChart
                  data={top5DoctorsData.map(item => ({
                    name: item.name.length > 25 ? item.name.substring(0, 25) + '...' : item.name,
                    value: item.value,
                  }))}
                  height={300}
                  color="#198754"
                  label="Tổng ca"
                />
              </Card.Body>
            </Card>
          </Col>

          {/* Pie Charts Row 1 */}
          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">Loại hình khám</h5>
              </Card.Header>
              <Card.Body>
                <PieChart
                  data={visitTypeData}
                  height={300}
                  showLegend={true}
                  label={true}
                  innerRadius={60}
                  outerRadius={100}
                />
              </Card.Body>
            </Card>
          </Col>

          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">Phương thức đặt lịch</h5>
              </Card.Header>
              <Card.Body>
                <PieChart
                  data={bookingMethodData}
                  height={300}
                  showLegend={true}
                  label={true}
                  innerRadius={60}
                  outerRadius={100}
                />
              </Card.Body>
            </Card>
          </Col>

          {/* Group Bar Chart: Độ tuổi và Giới tính */}
          {(ageGroupChartData.length > 0 || genderChartData.length > 0) && (
            <Col md={6}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <h5 className="mb-0 fw-bold">Thống kê theo độ tuổi và giới tính</h5>
                </Card.Header>
                <Card.Body>
                  <GroupBarChart
                    data={(() => {
                      // Get age groups from ageGroupChartData
                      const ageGroups = ageGroupChartData.map(item => item.name);
                      
                      // Get genders from genderChartData
                      const genders = genderChartData.map(item => item.name);
                      
                      // Create data points: one for each age group and one for each gender
                      const dataPoints: Array<{ name: string; 'Độ tuổi': number; 'Giới tính': number }> = [];
                      
                      // Add age groups
                      ageGroups.forEach(ageGroup => {
                        const ageData = ageGroupChartData.find(item => item.name === ageGroup);
                        dataPoints.push({
                          name: ageGroup,
                          'Độ tuổi': ageData?.value || 0,
                          'Giới tính': 0,
                        });
                      });
                      
                      // Add genders
                      genders.forEach(gender => {
                        const genderData = genderChartData.find(item => item.name === gender);
                        dataPoints.push({
                          name: gender,
                          'Độ tuổi': 0,
                          'Giới tính': genderData?.value || 0,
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
          )}

          {/* Tỉ lệ khám nhóm */}
          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">Tỉ lệ khám nhóm</h5>
              </Card.Header>
              <Card.Body>
                <PieChart
                  data={(() => {
                    const groupPatients = data.totalGroupPatients || 0;
                    const individual = data.totalConsultations - groupPatients;
                    return [
                      { 
                        name: 'Khám cá nhân', 
                        value: individual,
                        color: '#0d6efd'
                      },
                      { 
                        name: 'Khám nhóm', 
                        value: groupPatients,
                        color: '#ffc107'
                      },
                    ].filter(item => item.value > 0);
                  })()}
                  height={300}
                  showLegend={true}
                  label={true}
                  innerRadius={60}
                  outerRadius={100}
                />
                <div className="mt-3 text-center">
                  <div className="h5 fw-bold">
                    {data.totalConsultations > 0 
                      ? `${((data.totalGroupPatients || 0) / data.totalConsultations * 100).toFixed(1)}%`
                      : '0%'}
                  </div>
                  <div className="text-muted small">Tỉ lệ khám nhóm</div>
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* Nested Table: Specialty -> Doctors */}
      {data && data.items.length > 0 && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <h5 className="mb-0 fw-bold">Chi tiết bác sĩ trong chuyên khoa</h5>
          </Card.Header>
          <Card.Body className="p-0">
            <div className="table-responsive">
              <Table striped bordered hover className="mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: '4%' }}>#</th>
                    <th style={{ width: '15%' }}>Bác sĩ</th>
                    <th style={{ width: '9%' }} className="text-center">Tổng ca</th>
                    <th style={{ width: '11%' }} className="text-center">Cá nhân / Nhóm</th>
                    <th style={{ width: '13%' }} className="text-center">Bệnh nhân (Mới/Cũ)</th>
                    <th style={{ width: '9%' }} className="text-center">TB/ngày</th>
                    <th style={{ width: '11%' }} className="text-center">Thời lượng TB (phút)</th>
                    <th style={{ width: '11%' }} className="text-center">Tỉ lệ không khám (%)</th>
                    <th style={{ width: '9%' }} className="text-center">Tăng trưởng</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Doctor Rows */}
                  {sortedAndRankedItems.map((doctor, doctorIndex) => {
                    const returningPatients = doctor.uniquePatients - (doctor.newPatientsCount || 0);
                    const individualCount = doctor.individualConsultationsCount || 0;
                    const groupCount = doctor.groupPatientsCount || 0;
                    
                    return (
                      <tr key={`doctor-${doctor.doctorId}`}>
                        <td className="text-muted">{doctorIndex + 1}</td>
                        <td>
                          <span
                            className="cursor-pointer"
                            onClick={() => handleViewDetail(doctor.doctorId)}
                            style={{ cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            {doctor.doctorName}
                          </span>
                        </td>
                        <td className="text-center">{formatNumber(doctor.totalConsultations)}</td>
                        <td className="text-center">
                          {formatNumber(individualCount)} / {formatNumber(groupCount)}
                        </td>
                        <td className="text-center">
                          {formatNumber(doctor.uniquePatients)} ({formatNumber(doctor.newPatientsCount || 0)} mới / {formatNumber(returningPatients)} cũ)
                        </td>
                        <td className="text-center">
                          {doctor.averageConsultationsPerDay != null
                            ? doctor.averageConsultationsPerDay.toFixed(1)
                            : '-'}
                        </td>
                        <td className="text-center">
                          {doctor.avgConsultationDuration != null
                            ? doctor.avgConsultationDuration.toFixed(1)
                            : '-'}
                        </td>
                        <td className="text-center">
                          {doctor.nonVisitedRate != null
                            ? `${(doctor.nonVisitedRate * 100).toFixed(1)}%`
                            : '-'}
                        </td>
                        <td className={`text-center ${(doctor.consultationGrowthRate ?? 0) >= 0 ? 'text-success' : 'text-danger'}`}>
                          {doctor.consultationGrowthRate != null
                            ? `${doctor.consultationGrowthRate >= 0 ? '+' : ''}${doctor.consultationGrowthRate.toFixed(1)}%`
                            : '-'}
                        </td>
                      </tr>
                    );
                  })}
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
    </div>
  );
}


