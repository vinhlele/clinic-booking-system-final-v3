import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, Alert, Button, Spinner } from 'react-bootstrap';
import { http } from '../../api/http';
import { fetchMyUpcomingAppointments, type Appointment } from '../../api/appointment';
import { checkinAppointment } from '../../api/appointment';

export default function PaymentResult() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [joiningMeeting, setJoiningMeeting] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);

  const status = searchParams.get('status');
  const appointmentNo = searchParams.get('appointmentNo');
  const message = searchParams.get('message');

  const isSuccess = status === 'success';
  const isFailed = status === 'failed';
  const isInvalid = status === 'invalid';
  const isNotFound = status === 'notfound';

  // Load appointment details nếu thành công
  useEffect(() => {
    if (isSuccess && appointmentNo) {
      fetchMyUpcomingAppointments()
        .then((res) => {
          if (res.ok && res.data) {
            const found = res.data.find((apt) => apt.appointmentNo === appointmentNo);
            if (found) {
              setAppointment(found);
            }
          }
        })
        .catch((err) => {
          console.error('Failed to load appointment:', err);
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  }, [isSuccess, appointmentNo]);

  const handleJoinMeeting = async () => {
    if (!appointment || !appointment.meetingUrl || !appointment.id) return;
    
    setJoiningMeeting(true);
    try {
      // Check-in appointment (chuyển status thành CHECKED_IN)
      const res = await checkinAppointment(appointment.id);
      if (res.ok) {
        // Mở meeting URL trong cửa sổ mới
        window.open(appointment.meetingUrl, '_blank', 'noopener,noreferrer');
        // Redirect về trang appointments
        navigate('/patient/appointments');
      } else {
        alert(res.error || 'Không thể tham gia cuộc họp. Vui lòng thử lại.');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tham gia cuộc họp. Vui lòng thử lại.';
      alert(message);
    } finally {
      setJoiningMeeting(false);
    }
  };

  const handlePayAgain = async () => {
    if (!appointmentNo) return;
    
    setProcessingPayment(true);
    try {
      const paymentRes = await http.get(`/payment/create`, {
        params: {
          appointmentNo: appointmentNo,
        },
      });

      const paymentUrl = paymentRes.data?.paymentUrl;
      if (!paymentUrl) {
        throw new Error('Không nhận được URL thanh toán từ server');
      }

      // Redirect đến VNPay
      window.location.href = paymentUrl;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tạo link thanh toán. Vui lòng thử lại.';
      alert(message);
      setProcessingPayment(false);
    }
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '60vh' }}>
        <Spinner animation="border" variant="primary" />
      </div>
    );
  }

  return (
    <div className="container my-5">
      <div className="row justify-content-center">
        <div className="col-md-6">
          <Card className="shadow">
            <Card.Body className="text-center p-5">
              {isSuccess && (
                <>
                  <div className="mb-3" style={{ fontSize: '80px' }}>✅</div>
                  <h3 className="text-success mb-3">Thanh toán thành công!</h3>
                  <p className="text-muted mb-4">
                    Lịch hẹn của bạn đã được xác nhận thành công.
                    {appointmentNo && (
                      <div className="mt-2">
                        <strong>Mã lịch hẹn: {appointmentNo}</strong>
                      </div>
                    )}
                  </p>
                  
                  {appointment && appointment.meetingUrl && (
                    <div className="mb-3">
                      <Button
                        variant="success"
                        size="lg"
                        onClick={handleJoinMeeting}
                        disabled={joiningMeeting}
                        className="w-100"
                      >
                        {joiningMeeting ? (
                          <>
                            <Spinner size="sm" className="me-2" />
                            Đang xử lý...
                          </>
                        ) : (
                          'Tham gia cuộc họp'
                        )}
                      </Button>
                    </div>
                  )}
                  
                  <Button
                    variant="outline-primary"
                    onClick={() => navigate('/patient/appointments')}
                    className="w-100"
                  >
                    Xem lịch hẹn của tôi
                  </Button>
                </>
              )}

              {(isFailed || isInvalid || isNotFound) && (
                <>
                  {isInvalid && <div className="mb-3" style={{ fontSize: '80px' }}>⚠️</div>}
                  {(isFailed || isNotFound) && <div className="mb-3" style={{ fontSize: '80px' }}>❌</div>}
                  <h3 className={`${isInvalid ? 'text-warning' : 'text-danger'} mb-3`}>
                    {isInvalid && 'Chữ ký không hợp lệ'}
                    {isNotFound && 'Không tìm thấy thông tin'}
                    {isFailed && 'Thanh toán thất bại'}
                  </h3>
                  {message && (
                    <p className="text-muted mb-4">{message}</p>
                  )}
                  {!message && (
                    <p className="text-muted mb-4">
                      {isInvalid && 'Chữ ký thanh toán không hợp lệ. Vui lòng thử lại.'}
                      {isNotFound && 'Không tìm thấy thông tin đặt lịch. Vui lòng liên hệ hỗ trợ.'}
                      {isFailed && 'Thanh toán không thành công. Vui lòng thử lại hoặc chọn phương thức thanh toán khác.'}
                    </p>
                  )}
                  
                  {isFailed && appointmentNo && (
                    <div className="mb-3">
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={handlePayAgain}
                        disabled={processingPayment}
                        className="w-100"
                      >
                        {processingPayment ? (
                          <>
                            <Spinner size="sm" className="me-2" />
                            Đang xử lý...
                          </>
                        ) : (
                          'Thanh toán lại'
                        )}
                      </Button>
                    </div>
                  )}
                  
                  <Button
                    variant="outline-secondary"
                    onClick={() => navigate('/patient/appointments')}
                    className="w-100"
                  >
                    Về trang lịch hẹn
                  </Button>
                </>
              )}
            </Card.Body>
          </Card>
        </div>
      </div>
    </div>
  );
}

