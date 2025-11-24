# 📊 TÓM TẮT TRÌNH BÀY: THỐNG KÊ VÀ BÁO CÁO LỊCH SỬ KHÁM BỆNH

## 🎯 GIỚI THIỆU

Hệ thống thống kê và báo cáo lịch sử khám bệnh cho phép Admin theo dõi, phân tích và đánh giá hoạt động khám bệnh của các bác sĩ trong hệ thống với 3 cấp độ báo cáo: **Tổng quan**, **Theo chuyên khoa**, và **Theo từng bác sĩ**.

---

## 1. CÁC CẤP ĐỘ BÁO CÁO

### 1.1. 📊 TỔNG QUAN TOÀN HỆ THỐNG
- **Mục đích**: Xem tổng quan hoạt động của tất cả bác sĩ
- **Kỳ thống kê**: QUARTER, YEAR
- **Nội dung**: 
  - 4 Summary Cards (Tổng lượt khám, Tổng bệnh nhân, Bệnh nhân mới, TB lượt khám/BS)
  - Biểu đồ phân bố theo tháng
  - Biểu đồ cơ cấu bệnh nhân (độ tuổi, giới tính)
  - Bảng chi tiết theo chuyên khoa và bác sĩ

### 1.2. 🏥 THEO CHUYÊN KHOA
- **Mục đích**: Xem thống kê chi tiết một chuyên khoa
- **Kỳ thống kê**: QUARTER, YEAR
- **Nội dung**:
  - Summary cards của chuyên khoa
  - Biểu đồ cơ cấu bệnh nhân
  - Bảng chi tiết các bác sĩ trong chuyên khoa

### 1.3. 👨‍⚕️ THEO TỪNG BÁC SĨ
- **Mục đích**: Xem thống kê chi tiết và toàn diện một bác sĩ
- **Kỳ thống kê**: MONTH, QUARTER, YEAR
- **Nội dung**:
  - 5 Summary Cards
  - Nhiều biểu đồ phân tích
  - Bảng chi tiết với 5 nhóm thông tin

---

## 2. CÁC METRICS CHÍNH

### 2.1. Core Metrics
- **Tổng lượt khám đã thực hiện** = Khám cá nhân + Khám nhóm
- **Tổng bệnh nhân** = COUNT(DISTINCT patient_id)
- **Bệnh nhân mới** = Lần đầu khám với bác sĩ trong period
- **TB lượt khám/ngày** = Completed / Số ngày có lịch
- **TB lượt khám/tháng** = Total / Số tháng trong period

### 2.2. Group Health Metrics
- **Số ca khám nhóm** = Số shifts được sử dụng
- **Số bệnh nhân khám nhóm** = Tổng từ Excel files

### 2.3. Patient Demographics
- **Phân bố độ tuổi**: 0-16, 16-25, 25-60, >60
- **Phân bố giới tính**: Nam, Nữ
- **Lưu ý**: Chỉ đếm patients có đầy đủ thông tin (cả dob VÀ gender)

### 2.4. Performance Metrics
- **Tỉ lệ hoàn thành** = Completed / Total
- **Tỉ lệ không khám** = (NO_SHOW + Cancelled) / Confirmed
- **Tăng trưởng** = So với kỳ trước (%)

### 2.5. Booking Method
- **Đặt lịch trên website**: patient.email NOT LIKE '%@walkin.local'
- **Đặt lịch trực tiếp**: patient.email LIKE '%@walkin.local'

---

## 3. GIAO DIỆN VÀ TRẢI NGHIỆM

### 3.1. Filter System
- Dropdown chọn kỳ thống kê (QUARTER/YEAR hoặc MONTH/QUARTER/YEAR)
- Dropdown chọn năm (năm hiện tại ± 5 năm)
- Dropdown chọn quý/tháng (tùy loại kỳ)
- Auto-load khi thay đổi filter

### 3.2. Visualization
- **Summary Cards**: Hiển thị metrics quan trọng với màu sắc phân biệt
- **Bar Charts**: Phân bố theo tháng/quý
- **Pie Charts**: Tỉ lệ, phân bố
- **Group Bar Charts**: So sánh độ tuổi và giới tính
- **Tables**: Dữ liệu chi tiết với sorting và pagination

### 3.3. Navigation
- **Drill-down**: Click vào chuyên khoa/bác sĩ để xem chi tiết
- **Breadcrumb**: Dễ dàng quay lại view trước
- **URL Parameters**: Tự động preserve filters

---

## 4. XUẤT BÁO CÁO PDF

### 4.1. Tính năng
- Xuất PDF ở 3 cấp độ: Overview, Specialty, Doctor
- Format chuyên nghiệp với header, footer, signature
- Hỗ trợ tiếng Việt có dấu (Times New Roman)
- Tự động lấy ngày lập báo cáo và tên người lập

### 4.2. Nội dung PDF
- **Header**: Quốc hiệu, Tiêu ngữ, Tên cơ sở, Ngày lập
- **Summary Cards**: Các metrics tổng quan
- **Tables**: Dữ liệu chi tiết
- **Charts**: Được chuyển thành tables trong PDF
- **Signature**: Người lập báo cáo

---

## 5. CÔNG NGHỆ

### 5.1. Backend
- **Spring Boot** với Native SQL queries
- **Thymeleaf + Flying Saucer** cho PDF generation
- **iText Asian Fonts** cho hỗ trợ tiếng Việt

### 5.2. Frontend
- **React + TypeScript** với React Bootstrap
- **Recharts** cho data visualization
- **Axios** cho API calls

---

## 6. ĐIỂM NỔI BẬT

✅ **Tính toàn diện**: Bao phủ tất cả khía cạnh hoạt động khám bệnh  
✅ **Hiệu suất cao**: Native SQL queries, aggregation tại database  
✅ **Trải nghiệm tốt**: Giao diện trực quan, drill-down dễ dàng  
✅ **Độ chính xác**: Data normalization, validation, đếm DISTINCT  
✅ **Báo cáo chuyên nghiệp**: PDF với format chuẩn, hỗ trợ tiếng Việt  

---

## 7. USE CASES

### 7.1. Quản lý muốn xem tổng quan
→ Sử dụng **Overview** với kỳ QUARTER hoặc YEAR

### 7.2. Đánh giá hiệu suất một chuyên khoa
→ Sử dụng **Specialty** view, so sánh các bác sĩ trong chuyên khoa

### 7.3. Đánh giá hiệu suất một bác sĩ
→ Sử dụng **Doctor** view với kỳ MONTH để xem chi tiết

### 7.4. Tạo báo cáo cho ban giám đốc
→ Xuất PDF từ Overview hoặc Specialty view

### 7.5. Phân tích xu hướng
→ Xem biểu đồ phân bố theo tháng, so sánh growth rate

---

## 8. DEMO FLOW

1. **Bắt đầu**: Truy cập `/admin/statistics/clinical-history`
2. **Chọn kỳ**: QUARTER 1/2025
3. **Xem tổng quan**: 4 cards, charts, bảng
4. **Drill-down**: Click vào chuyên khoa "Nội tổng quát"
5. **Xem chi tiết chuyên khoa**: Summary, charts, bảng bác sĩ
6. **Drill-down**: Click vào bác sĩ "Nguyễn Văn A"
7. **Xem chi tiết bác sĩ**: Tất cả metrics, 5 nhóm thông tin
8. **Xuất PDF**: Click "Xuất PDF" → Download file

---

## 9. SỐ LIỆU MẪU

**Ví dụ Overview Q1/2025**:
- Tổng lượt khám: 1,250
- Tổng bệnh nhân: 980
- Bệnh nhân mới: 750 (76.5%)
- TB lượt khám/BS: 125.0

**Ví dụ Doctor - Tháng 3/2025**:
- Tổng lượt khám: 120
- Khám cá nhân: 114
- Khám nhóm: 6
- TB/tháng: 120
- TB/ngày: 4.0

---

## 10. KẾT LUẬN

Hệ thống cung cấp một giải pháp **toàn diện**, **hiệu quả**, và **dễ sử dụng** để:
- 📊 Theo dõi và đánh giá hiệu suất
- 📈 Phân tích xu hướng và patterns
- 📄 Tạo báo cáo chuyên nghiệp
- 🎯 Hỗ trợ ra quyết định dựa trên dữ liệu

---

**Tài liệu trình bày** - Version 1.0

