import { useEffect, useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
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
  fetchAllDoctorsClinicalHistory,
  type AllDoctorsClinicalHistoryResponse,
  type DoctorClinicalHistoryItem,
} from '../../../api/admin';
import { BarChart, HorizontalBarChart, PieChart, GroupBarChart } from '../../../components/charts';

export default function ClinicalHistoryOverview() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<AllDoctorsClinicalHistoryResponse | null>(null);

  // Get params from URL
  const periodType = (searchParams.get('periodType') || 'QUARTER') as 'QUARTER' | 'YEAR';
  const year = parseInt(searchParams.get('year') || new Date().getFullYear().toString());
  const quarter = parseInt(searchParams.get('quarter') || '1');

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

  const handleLoadStatistics = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchAllDoctorsClinicalHistory(
        periodType,
        year,
        periodType === 'QUARTER' ? quarter : undefined
      );
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tải thống kê';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Xóa month parameter nếu có (không cần thiết cho QUARTER/YEAR)
    const params = new URLSearchParams(searchParams);
    if (params.has('month')) {
      params.delete('month');
      setSearchParams(params, { replace: true });
    }
    handleLoadStatistics();
  }, [periodType, year, quarter]);

  const formatNumber = (value: number | null | undefined) => {
    if (value === null || value === undefined) return 'N/A';
    return value.toLocaleString('vi-VN');
  };

  const formatPercentage = (value: number | null | undefined) => {
    if (value === null || value === undefined) return 'N/A';
    return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
  };

  // Group data by specialty
  const groupedBySpecialty = useMemo(() => {
    if (!data) return new Map<string, { specialtyId: number; specialtyName: string; doctors: DoctorClinicalHistoryItem[] }>();

    const map = new Map<string, { specialtyId: number; specialtyName: string; doctors: DoctorClinicalHistoryItem[] }>();
    
    data.items.forEach((item) => {
      const key = item.specialtyName || 'Khác';
      const specialtyId = item.specialtyId || 0;
      if (!map.has(key)) {
        map.set(key, {
          specialtyId: specialtyId as number,
          specialtyName: key,
          doctors: [],
        });
      }
      map.get(key)!.doctors.push(item);
    });

    return map;
  }, [data]);

  // Calculate totals
  const totals = useMemo(() => {
    if (!data) return null;

    const totalConsultations = data.items.reduce((sum, item) => sum + item.totalConsultations, 0);
    const totalUniquePatients = data.items.reduce((sum, item) => sum + item.uniquePatients, 0);
    const totalNewPatients = data.items.reduce((sum, item) => sum + item.newPatientsCount, 0);
    const totalGroupPatients = data.items.reduce((sum, item) => sum + item.groupPatientsCount, 0);
    const totalGroupSessions = data.items.reduce((sum, item) => sum + (item.groupSessionsCount || 0), 0);
    
    // Calculate avg consultations per doctor per day
    const uniqueDoctors = new Set(data.items.map(item => item.doctorId)).size;
    // Get actual days from date range
    const fromDate = new Date(data.fromDate);
    const toDate = new Date(data.toDate);
    const periodDays = Math.ceil((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const avgConsultationsPerDoctorPerDay = uniqueDoctors > 0 && periodDays > 0
      ? totalConsultations / (periodDays * uniqueDoctors)
      : 0;

    // Calculate growth for each metric (weighted average by totalConsultations)
    const totalConsultationsForGrowth = data.items.reduce((sum, item) => sum + item.totalConsultations, 0);
    const consultationsGrowth = totalConsultationsForGrowth > 0
      ? data.items.reduce((sum, item) => {
          const weight = item.totalConsultations / totalConsultationsForGrowth;
          return sum + (item.consultationGrowthRate || 0) * weight;
        }, 0)
      : 0;

    // For other metrics, use the same growth rate as consultations (or calculate separately if data available)
    // Using consultationsGrowth as proxy for now
    const uniquePatientsGrowth = consultationsGrowth;
    const newPatientsGrowth = consultationsGrowth;
    const groupPatientsGrowth = consultationsGrowth;
    const avgConsultationsPerDayGrowth = consultationsGrowth;

    // Count unique doctors
    const totalDoctors = uniqueDoctors;

    return {
      totalDoctors,
      totalConsultations,
      totalUniquePatients,
      totalNewPatients,
      totalGroupPatients,
      totalGroupSessions,
      avgConsultationsPerDoctorPerDay,
      consultationsGrowth,
      uniquePatientsGrowth,
      newPatientsGrowth,
      groupPatientsGrowth,
      avgConsultationsPerDayGrowth,
    };
  }, [data]);

  // Prepare chart data
  const specialtyChartData = useMemo(() => {
    if (!data) return [];
    const specialtyMap = new Map<string, number>();
    data.items.forEach((item) => {
      const specialty = item.specialtyName || 'Khác';
      specialtyMap.set(specialty, (specialtyMap.get(specialty) || 0) + item.totalConsultations);
    });
    return Array.from(specialtyMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [data]);

  const top5DoctorsData = useMemo(() => {
    if (!data) return [];
    return [...data.items]
      .sort((a, b) => b.totalConsultations - a.totalConsultations)
      .slice(0, 5)
      .map((item) => ({
        name: item.doctorName,
        value: item.totalConsultations,
      }));
  }, [data]);

  const visitTypeData = useMemo(() => {
    if (!data) return [];
    const individual = data.items.reduce((sum, item) => sum + item.completedAppointments, 0);
    const online = data.items.reduce((sum, item) => sum + (item.onlineBookingCount || 0), 0);
    const group = data.items.reduce((sum, item) => sum + item.groupPatientsCount, 0);
    const offline = Math.max(0, individual - online);
    
    return [
      { name: 'Khám tại cơ sở', value: offline, color: '#0d6efd' },
      { name: 'Khám online', value: online, color: '#198754' },
      { name: 'Khám nhóm', value: group, color: '#ffc107' },
    ].filter(item => item.value > 0);
  }, [data]);

  const bookingMethodData = useMemo(() => {
    if (!data) return [];
    const webBooking = data.items.reduce((sum, item) => sum + (item.onlineBookingCount || 0), 0);
    const walkIn = data.items.reduce((sum, item) => sum + (item.walkInCount || 0), 0);
    const groupHealth = data.items.reduce((sum, item) => sum + item.groupPatientsCount, 0);
    
    return [
      { name: 'Đặt lịch trên web', value: webBooking, color: '#0d6efd' },
      { name: 'Đặt lịch trực tiếp', value: walkIn, color: '#198754' },
      { name: 'Đặt lịch theo nhóm', value: groupHealth, color: '#ffc107' },
    ].filter(item => item.value > 0);
  }, [data]);

  const handleSpecialtyClick = (specialtyId: number) => {
    const params = new URLSearchParams(searchParams);
    navigate(`/admin/statistics/clinical-history/specialty/${specialtyId}?${params.toString()}`);
  };

  const handleDoctorClick = (doctorId: number) => {
    const params = new URLSearchParams(searchParams);
    navigate(`/admin/statistics/clinical-history/doctor/${doctorId}?${params.toString()}`);
  };

  // Export to PDF
  const handleExportPDF = async () => {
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
      const blob = await exportClinicalHistoryPdf('overview', {
        periodType,
        year,
        quarter: quarter || undefined,
      });

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Lich-su-kham-benh-Tong-quan_${periodType === 'QUARTER' ? `Q${quarter}-${year}` : year}.pdf`;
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
        <h2 className="fw-bold mb-0">Lịch sử khám bệnh của Bác sĩ</h2>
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
      {totals && (
        <Row className="g-3">
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Tổng số bác sĩ</div>
                <div className="h4 fw-bold text-secondary mb-0">
                  {formatNumber(totals.totalDoctors)}
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Tổng lượt khám đã thực hiện</div>
                <div className="h4 fw-bold text-primary mb-0">
                  {formatNumber(totals.totalConsultations)}
                </div>
                <div className={`small mt-1 ${totals.consultationsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(totals.consultationsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Tổng bệnh nhân</div>
                <div className="h4 fw-bold text-success mb-0">
                  {formatNumber(totals.totalUniquePatients)}
                </div>
                <div className={`small mt-1 ${totals.uniquePatientsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(totals.uniquePatientsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Bệnh nhân mới</div>
                <div className="h4 fw-bold text-info mb-0">
                  {formatNumber(totals.totalNewPatients)}
                </div>
                <div className={`small mt-1 ${totals.newPatientsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(totals.newPatientsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">Số ca khám nhóm</div>
                <div className="h4 fw-bold text-warning mb-0">
                  {formatNumber(totals.totalGroupSessions)}
                </div>
                <div className={`small mt-1 ${totals.groupPatientsGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(totals.groupPatientsGrowth)} vs kỳ trước
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={2}>
            <Card className="shadow-sm bg-light">
              <Card.Body className="text-center">
                <div className="text-muted small">TB/BS/ngày</div>
                <div className="h4 fw-bold text-primary mb-0">
                  {totals.avgConsultationsPerDoctorPerDay.toFixed(1)}
                </div>
                <div className={`small mt-1 ${totals.avgConsultationsPerDayGrowth >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatPercentage(totals.avgConsultationsPerDayGrowth)} vs kỳ trước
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

      {/* Charts Section */}
      {data && (
        <Row className="g-4">
          {/* Chart 1: Lượt khám theo chuyên khoa */}
          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <h5 className="mb-0 fw-bold">Lượt khám theo chuyên khoa</h5>
              </Card.Header>
              <Card.Body>
                <BarChart
                  data={specialtyChartData}
                  height={300}
                  color="#0d6efd"
                  label="Tổng ca"
                />
              </Card.Body>
            </Card>
          </Col>

          {/* Chart 2: Top 5 bác sĩ - Horizontal Bar */}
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
          {(data.ageGroupBreakdown && Object.keys(data.ageGroupBreakdown).length > 0) || 
           (data.genderBreakdown && Object.keys(data.genderBreakdown).length > 0) ? (
            <Col md={6}>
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
          ) : null}

          {/* Tỉ lệ khám nhóm */}
          {totals && (
            <Col md={6}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <h5 className="mb-0 fw-bold">Tỉ lệ khám nhóm</h5>
                </Card.Header>
                <Card.Body>
                  <PieChart
                    data={(() => {
                      const groupPatients = totals.totalGroupPatients || 0;
                      const individual = totals.totalConsultations - groupPatients;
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
                      {totals.totalConsultations > 0 
                        ? `${((totals.totalGroupPatients || 0) / totals.totalConsultations * 100).toFixed(1)}%`
                        : '0%'}
                    </div>
                    <div className="text-muted small">Tỉ lệ khám nhóm</div>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          )}
        </Row>
      )}

      {/* Nested Table: Specialty -> Doctors */}
      {data && groupedBySpecialty.size > 0 && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <h5 className="mb-0 fw-bold">Chi tiết theo chuyên khoa và bác sĩ</h5>
          </Card.Header>
          <Card.Body className="p-0">
            <div className="table-responsive">
              <Table striped bordered hover className="mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: '3%' }}>#</th>
                    <th style={{ width: '12%' }}>Chuyên khoa</th>
                    <th style={{ width: '12%' }}>Bác sĩ</th>
                    <th style={{ width: '8%' }} className="text-center">Tổng ca</th>
                    <th style={{ width: '10%' }} className="text-center">Cá nhân / Nhóm</th>
                    <th style={{ width: '12%' }} className="text-center">Bệnh nhân (Mới/Cũ)</th>
                    <th style={{ width: '8%' }} className="text-center">TB/ngày</th>
                    <th style={{ width: '10%' }} className="text-center">Thời lượng TB (phút)</th>
                    <th style={{ width: '10%' }} className="text-center">Tỉ lệ không khám (%)</th>
                    <th style={{ width: '8%' }} className="text-center">Tăng trưởng</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from(groupedBySpecialty.entries()).map(([specialtyName, group], specialtyIndex) => {
                    return (
                      <>
                        {/* Doctor Rows */}
                        {group.doctors.map((doctor, doctorIndex) => {
                          const returningPatients = doctor.uniquePatients - (doctor.newPatientsCount || 0);
                          const individualCount = doctor.individualConsultationsCount || 0;
                          const groupCount = doctor.groupPatientsCount || 0;
                          
                          return (
                            <tr key={`doctor-${doctor.doctorId}`}>
                              <td className="text-muted">{specialtyIndex + 1}.{doctorIndex + 1}</td>
                              <td>
                                <span
                                  className="fw-bold cursor-pointer"
                                  onClick={() => handleSpecialtyClick(group.specialtyId)}
                                  style={{ cursor: 'pointer', textDecoration: 'underline' }}
                                >
                                  {specialtyName}
                                </span>
                              </td>
                              <td>
                                <span
                                  className="cursor-pointer"
                                  onClick={() => handleDoctorClick(doctor.doctorId)}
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
                      </>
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

