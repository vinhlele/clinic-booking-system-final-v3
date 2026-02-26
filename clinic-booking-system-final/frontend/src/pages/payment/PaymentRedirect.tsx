import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, Alert, Button } from 'react-bootstrap';

export default function PaymentRedirect() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState(10);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const status = searchParams.get('status');
  const appointmentNo = searchParams.get('appointmentNo');
  const message = searchParams.get('message');

  const isSuccess = status === 'success';
  const isFailed = status === 'failed';
  const isInvalid = status === 'invalid';
  const isNotFound = status === 'notfound';

  // Kiểm tra authentication từ localStorage
  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('access_token');
      const user = localStorage.getItem('user');
      const authenticated = !!(token && user);
      setIsAuthenticated(authenticated);
      return authenticated;
    };
    checkAuth();
  }, []);

  useEffect(() => {
    // Countdown timer
    if (countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      // Chỉ redirect nếu đã authenticated
      const token = localStorage.getItem('access_token');
      const user = localStorage.getItem('user');
      if (token && user) {
        navigate('/patient/appointments', { replace: true });
      }
      // Nếu không authenticated, không redirect (giữ nguyên trang)
    }
  }, [countdown, navigate]);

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
                  {isAuthenticated ? (
                    <Alert variant="success" className="text-start">
                      <strong>Đang chuyển hướng về trang lịch hẹn của tôi trong {countdown} giây...</strong>
                    </Alert>
                  ) : (
                    <Alert variant="warning" className="text-start">
                      <strong>Vui lòng đăng nhập để xem lịch hẹn của bạn.</strong>
                    </Alert>
                  )}
                  {isAuthenticated && (
                    <Button
                      variant="outline-primary"
                      onClick={() => navigate('/patient/appointments')}
                      className="w-100 mt-3"
                    >
                      Xem lịch hẹn của tôi
                    </Button>
                  )}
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
                  {isAuthenticated ? (
                    <Alert variant={isInvalid ? 'warning' : 'danger'} className="text-start">
                      <strong>Đang chuyển hướng về trang lịch hẹn trong {countdown} giây...</strong>
                    </Alert>
                  ) : (
                    <Alert variant="warning" className="text-start">
                      <strong>Vui lòng đăng nhập để xem lịch hẹn của bạn.</strong>
                    </Alert>
                  )}
                  {isAuthenticated && (
                    <Button
                      variant="outline-secondary"
                      onClick={() => navigate('/patient/appointments')}
                      className="w-100 mt-3"
                    >
                      Về trang lịch hẹn
                    </Button>
                  )}
                </>
              )}
            </Card.Body>
          </Card>
        </div>
      </div>
    </div>
  );
}