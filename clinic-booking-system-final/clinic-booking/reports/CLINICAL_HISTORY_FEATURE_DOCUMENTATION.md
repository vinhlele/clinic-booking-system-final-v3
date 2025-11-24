# 📊 TÀI LIỆU CHỨC NĂNG: THỐNG KÊ VÀ BÁO CÁO LỊCH SỬ KHÁM BỆNH CỦA BÁC SĨ

## 🎯 TỔNG QUAN

Chức năng **Thống kê và Báo cáo Lịch sử Khám bệnh** là một hệ thống phân tích toàn diện cho phép Admin theo dõi, đánh giá và báo cáo về hoạt động khám bệnh của các bác sĩ trong hệ thống. Hệ thống hỗ trợ 3 cấp độ báo cáo: **Tổng quan toàn hệ thống**, **Theo chuyên khoa**, và **Theo từng bác sĩ**.

---

## 📋 MỤC LỤC

1. [Kiến trúc hệ thống](#1-kiến-trúc-hệ-thống)
2. [Các cấp độ báo cáo](#2-các-cấp-độ-báo-cáo)
3. [Các loại kỳ thống kê](#3-các-loại-kỳ-thống-kê)
4. [Các metrics và chỉ số](#4-các-metrics-và-chỉ-số)
5. [Giao diện người dùng](#5-giao-diện-người-dùng)
6. [Xuất báo cáo PDF](#6-xuất-báo-cáo-pdf)
7. [Công nghệ sử dụng](#7-công-nghệ-sử-dụng)

---

## 1. KIẾN TRÚC HỆ THỐNG

### 1.1. Backend Architecture

```
Controller Layer (REST API)
    ↓
Service Layer (Business Logic)
    ↓
Repository Layer (Data Access - Native SQL)
    ↓
Database (MySQL)
```

**Các thành phần chính:**

- **Controller**: `DoctorClinicalHistoryController.java`
  - Xử lý HTTP requests
  - Validate input parameters
  - Trả về JSON responses

- **Service**: `DoctorClinicalHistoryService.java`
  - Logic tính toán metrics
  - Merge dữ liệu từ appointments và group health
  - Xử lý Excel files cho group health data

- **Repository**: `DoctorClinicalHistoryRepository.java`
  - Native SQL queries để tối ưu performance
  - Aggregation queries với GROUP BY, SUM, COUNT
  - Join với multiple tables

### 1.2. Frontend Architecture

```
React Components (TypeScript)
    ↓
API Client (Axios)
    ↓
Backend REST API
```

**Các components chính:**

- `ClinicalHistoryOverview.tsx` - Tổng quan toàn hệ thống
- `SpecialtyClinicalHistory.tsx` - Thống kê theo chuyên khoa
- `DoctorClinicalHistory.tsx` - Thống kê chi tiết từng bác sĩ

### 1.3. PDF Export Architecture

```
Frontend Request
    ↓
Backend PDF Controller
    ↓
PDF Service (Thymeleaf + Flying Saucer)
    ↓
PDF File (Binary)
```

---

## 2. CÁC CẤP ĐỘ BÁO CÁO

### 2.1. 📊 TỔNG QUAN TOÀN HỆ THỐNG (Overview)

**Mục đích**: Xem tổng quan hoạt động khám bệnh của tất cả bác sĩ trong hệ thống.

**API Endpoint**: 
```
GET /admin/statistics/clinical-history/all?periodType=QUARTER&year=2025&quarter=1
GET /admin/statistics/clinical-history/all?periodType=YEAR&year=2025
```

**Kỳ thống kê hỗ trợ**: QUARTER, YEAR

**Dữ liệu trả về**:
- Danh sách tất cả bác sĩ với metrics chi tiết
- Tổng hợp theo chuyên khoa
- Breakdown theo độ tuổi và giới tính (toàn hệ thống)
- Phân bố lượt khám theo tháng

**Giao diện hiển thị**:
- 4 Summary Cards: Tổng lượt khám, Tổng bệnh nhân, Bệnh nhân mới, TB lượt khám/BS
- Biểu đồ: Phân bố lượt khám theo tháng (Bar Chart)
- Biểu đồ: Cơ cấu bệnh nhân theo độ tuổi và giới tính (Group Bar Chart)
- Biểu đồ: Tỉ lệ khám nhóm (Pie Chart)
- Bảng chi tiết: Theo chuyên khoa và bác sĩ (có thể click để drill-down)

### 2.2. 🏥 THỐNG KÊ THEO CHUYÊN KHOA (Specialty)

**Mục đích**: Xem thống kê chi tiết của một chuyên khoa cụ thể.

**API Endpoint**:
```
GET /admin/statistics/clinical-history/specialty?specialtyId=1&periodType=QUARTER&year=2025&quarter=1
GET /admin/statistics/clinical-history/specialty?specialtyId=1&periodType=YEAR&year=2025
```

**Kỳ thống kê hỗ trợ**: QUARTER, YEAR

**Dữ liệu trả về**:
- Thông tin chuyên khoa
- Danh sách bác sĩ trong chuyên khoa với metrics
- Tổng hợp metrics của chuyên khoa
- Breakdown theo độ tuổi và giới tính (chỉ cho chuyên khoa này)
- Phân bố lượt khám theo tháng

**Giao diện hiển thị**:
- 4 Summary Cards: Tổng lượt khám, Tổng bệnh nhân, Bệnh nhân mới, TB lượt khám/BS
- Biểu đồ: Phân bố lượt khám theo tháng (Bar Chart)
- Biểu đồ: Cơ cấu bệnh nhân theo độ tuổi và giới tính (Group Bar Chart)
- Biểu đồ: Tỉ lệ khám nhóm (Pie Chart)
- Bảng chi tiết: Danh sách bác sĩ trong chuyên khoa (có thể click để xem chi tiết từng bác sĩ)

### 2.3. 👨‍⚕️ THỐNG KÊ CHI TIẾT TỪNG BÁC SĨ (Doctor)

**Mục đích**: Xem thống kê chi tiết và toàn diện của một bác sĩ cụ thể.

**API Endpoint**:
```
GET /admin/statistics/clinical-history?doctorId=1&periodType=MONTH&year=2025&month=3
GET /admin/statistics/clinical-history?doctorId=1&periodType=QUARTER&year=2025&quarter=1
GET /admin/statistics/clinical-history?doctorId=1&periodType=YEAR&year=2025
```

**Kỳ thống kê hỗ trợ**: MONTH, QUARTER, YEAR

**Dữ liệu trả về**:
- Thông tin bác sĩ và chuyên khoa
- Tất cả metrics chi tiết (xem phần 4)
- Breakdown theo độ tuổi và giới tính
- Phân bố theo tháng/quý/ngày trong tuần
- Chi tiết Group Health requests

**Giao diện hiển thị**:
- Summary Cards: Tổng lượt khám, Khám cá nhân, Bệnh nhân khám nhóm, TB/tháng
- Biểu đồ: Phân bố lượt khám theo tháng (nếu QUARTER/YEAR)
- Biểu đồ: Cơ cấu bệnh nhân theo độ tuổi và giới tính (Group Bar Chart)
- Biểu đồ: Tỉ lệ hoàn thành cuộc hẹn (Pie Chart)
- Biểu đồ: Thời gian trung bình của mỗi cuộc hẹn (Bar Chart)
- Biểu đồ: Thời gian làm việc (Pie Chart)
- Bảng chi tiết: 5 nhóm thông tin (xem phần 4.3)

---

## 3. CÁC LOẠI KỲ THỐNG KÊ

### 3.1. Theo Tháng (MONTH)

**Áp dụng cho**: Báo cáo chi tiết từng bác sĩ

**Mapping**:
- `year = 2025, month = 3` → `fromDate = 2025-03-01, toDate = 2025-03-31`
- Tự động tính số ngày trong tháng (28/29/30/31)

**Ví dụ**: Tháng 3/2025 = 01/03/2025 - 31/03/2025

### 3.2. Theo Quý (QUARTER)

**Áp dụng cho**: Tất cả 3 cấp độ báo cáo

**Mapping**:
- Q1: 01/01 - 31/03
- Q2: 01/04 - 30/06
- Q3: 01/07 - 30/09
- Q4: 01/10 - 31/12

**Ví dụ**: Q1/2025 = 01/01/2025 - 31/03/2025

### 3.3. Theo Năm (YEAR)

**Áp dụng cho**: Tất cả 3 cấp độ báo cáo

**Mapping**:
- `year = 2025` → `fromDate = 2025-01-01, toDate = 2025-12-31`

**Ví dụ**: Năm 2025 = 01/01/2025 - 31/12/2025

---

## 4. CÁC METRICS VÀ CHỈ SỐ

### 4.1. CORE CLINICAL METRICS (Chỉ số lâm sàng cốt lõi)

#### 4.1.1. Tổng lượt khám đã thực hiện (Total Consultations)
**Công thức**: 
```
Total Consultations = Individual Consultations + Group Health Patients
```

**Chi tiết**:
- **Individual Consultations** = `COMPLETED` appointments + `CANCELLED` với `cancel_reason = 'DOCTOR_REQUEST'`
- **Group Health Patients** = Tổng số bệnh nhân trong tất cả Group Health requests đã completed và approved

**Ý nghĩa**: Tổng số lượt khám thực tế đã được thực hiện (bao gồm cả khám cá nhân và khám nhóm)

#### 4.1.2. Tổng bệnh nhân (Unique Patients)
**Công thức**: 
```
Unique Patients = COUNT(DISTINCT patient_id) từ appointments COMPLETED
```

**Lưu ý**: 
- Mỗi bệnh nhân chỉ được đếm 1 lần trong kỳ
- Không bao gồm bệnh nhân group health (vì họ không có appointment riêng)

#### 4.1.3. Bệnh nhân mới (New Patients)
**Công thức**: 
```
New Patients = Bệnh nhân có appointment đầu tiên với bác sĩ này trong period
```

**Logic**:
- Lấy `MIN(appointment_date)` của cặp `(doctor_id, patient_id)` trong toàn bộ lịch sử
- Nếu `minDate` nằm trong period → New Patient
- Nếu `minDate < fromDate` → Returning Patient

#### 4.1.4. Trung bình lượt khám/ngày (Average Consultations Per Day)
**Công thức**: 
```
Avg Consultations/Day = Completed Appointments / Số ngày bác sĩ có lịch
```

**Lưu ý**: 
- Chỉ tính những ngày bác sĩ thực sự có appointment COMPLETED
- Không tính những ngày không có lịch

#### 4.1.5. Trung bình lượt khám/tháng (Average Per Month)
**Công thức**: 
```
Avg/Month = Total Consultations / Số tháng trong period
```

**Áp dụng cho**: Báo cáo chi tiết bác sĩ

### 4.2. GROUP HEALTH METRICS (Chỉ số khám nhóm)

#### 4.2.1. Số ca khám nhóm (Group Sessions Count)
**Công thức**: 
```
Group Sessions = COUNT(DISTINCT shift_id) từ group_health_assignments
```

**Ý nghĩa**: Số lượng ca làm việc (shifts) được sử dụng để khám nhóm

#### 4.2.2. Số bệnh nhân khám nhóm (Group Patients Count)
**Công thức**: 
```
Group Patients = SUM(capacity_allocated) từ group_health_assignments
```

**Hoặc**: Đọc trực tiếp từ Excel files để lấy số bệnh nhân thực tế

**Ý nghĩa**: Tổng số bệnh nhân đã được khám trong các Group Health requests

### 4.3. VISIT TYPE BREAKDOWN (Phân loại theo loại khám)

#### 4.3.1. Khám cá nhân vs Khám nhóm
- **Individual Consultations**: Từ appointments table
- **Group Consultations**: Từ group health assignments

#### 4.3.2. Bệnh nhân mới vs Bệnh nhân cũ
- **New Patients**: Lần đầu khám với bác sĩ này trong period
- **Returning Patients**: Đã từng khám với bác sĩ này trước period

#### 4.3.3. Đặt lịch trên website vs Đặt lịch trực tiếp
- **Online Booking**: `patient.email NOT LIKE '%@walkin.local'` hoặc `NULL`
- **Walk-in**: `patient.email LIKE '%@walkin.local'`

**Logic phân biệt**:
- Walk-in appointments được tạo bởi receptionist với email tạm thời `walkin_*@walkin.local`
- Website bookings có email thông thường hoặc NULL

### 4.4. TIME-BASED METRICS (Chỉ số theo thời gian)

#### 4.4.1. Thời lượng trung bình mỗi cuộc hẹn (Average Consultation Duration)
**Công thức**: 
```
Avg Duration = AVG(actual_end_time - actual_start_time) (phút)
```

**Fallback**: Nếu không có `actual_start_time` hoặc `actual_end_time`, sử dụng `appointment_time` và mặc định 45 phút

#### 4.4.2. Phân bố theo ca làm việc
- **Morning**: `shift = 'MORNING'`
- **Afternoon**: `shift = 'AFTERNOON'`
- **Evening**: `shift = 'EVENING'`

#### 4.4.3. Phân bố theo tháng
- Hiển thị khi `periodType = QUARTER` hoặc `YEAR`
- Format: `"2025-01"`, `"2025-02"`, ...

#### 4.4.4. Phân bố theo quý
- Hiển thị khi `periodType = YEAR`
- Format: `"Q1-2025"`, `"Q2-2025"`, ...

#### 4.4.5. Phân bố theo ngày trong tuần
- Format: `"Monday"`, `"Tuesday"`, ..., `"Sunday"`
- Sắp xếp theo thứ tự trong tuần

### 4.5. PATIENT DEMOGRAPHICS (Nhân khẩu học bệnh nhân)

#### 4.5.1. Phân bố theo độ tuổi (Age Group Breakdown)
**Các nhóm tuổi**:
- `0-16`: Từ 0 đến 16 tuổi
- `16-25`: Từ 17 đến 25 tuổi
- `25-60`: Từ 26 đến 60 tuổi
- `>60`: Trên 60 tuổi

**Nguồn dữ liệu**:
- Từ `patient_information.dob` (appointments)
- Từ Excel files (group health) - tính age từ `birthYear`

**Lưu ý**: Chỉ đếm patients có đầy đủ thông tin (cả dob VÀ gender)

#### 4.5.2. Phân bố theo giới tính (Gender Breakdown)
**Các giá trị**: `Male`, `Female`

**Normalization Logic**:
- `Male`, `MALE`, `male`, `Nam`, `nam`, `M` → `Male`
- `Female`, `FEMALE`, `female`, `Nữ`, `nữ`, `Nu`, `F` → `Female`
- Tất cả giá trị khác (bao gồm `Other`, `Unknown`, `null`, `empty`) → `Female`

**Nguồn dữ liệu**:
- Từ `patient_information.gender` (appointments)
- Từ Excel files (group health)

**Lưu ý**: Chỉ đếm patients có đầy đủ thông tin (cả dob VÀ gender)

### 4.6. PERFORMANCE METRICS (Chỉ số hiệu suất)

#### 4.6.1. Tỉ lệ hoàn thành cuộc hẹn (Completion Rate)
**Công thức**: 
```
Completion Rate = Completed Appointments / Total Appointments
```

**Ý nghĩa**: Tỉ lệ cuộc hẹn đã được hoàn thành so với tổng số cuộc hẹn

#### 4.6.2. Tỉ lệ không khám (Non-Visited Rate)
**Công thức**: 
```
Non-Visited Rate = (NO_SHOW + Cancelled After Confirm) / Total Confirmed
```

**Ý nghĩa**: Tỉ lệ bệnh nhân đã confirm nhưng không đến khám

#### 4.6.3. Tăng trưởng (Growth Rate)
**Công thức**: 
```
Growth Rate = ((Current Period - Previous Period) / Previous Period) * 100%
```

**So sánh**: So với kỳ trước cùng loại (tháng trước, quý trước, năm trước)

### 4.7. WORK SCHEDULE METRICS (Chỉ số lịch làm việc)

#### 4.7.1. Số ca có appointment
**Công thức**: 
```
Shifts With Appointments = COUNT(DISTINCT shift_id) từ appointments COMPLETED
```

#### 4.7.2. Số ca không có appointment
**Công thức**: 
```
Shifts Without Appointments = Tổng số shifts đã đăng ký - Shifts With Appointments
```

#### 4.7.3. Số ca bác sĩ đã hủy
**Công thức**: 
```
Cancelled Shifts = COUNT(*) từ doctor_shifts với status = 'CANCELLED' bởi doctor
```

---

## 5. GIAO DIỆN NGƯỜI DÙNG

### 5.1. Clinical History Overview

**URL**: `/admin/statistics/clinical-history`

**Tính năng**:
1. **Filter Panel**:
   - Chọn loại kỳ: QUARTER hoặc YEAR
   - Chọn năm (dropdown: năm hiện tại ± 5 năm)
   - Chọn quý (nếu QUARTER): Q1, Q2, Q3, Q4

2. **Summary Cards** (4 cards):
   - Tổng lượt khám đã thực hiện
   - Tổng bệnh nhân (kèm số bệnh nhân khám nhóm)
   - Bệnh nhân mới (kèm số bệnh nhân khám nhóm)
   - TB lượt khám/BS

3. **Charts**:
   - **Bar Chart**: Phân bố lượt khám theo tháng (hiển thị khi QUARTER/YEAR)
   - **Group Bar Chart**: Cơ cấu bệnh nhân theo độ tuổi và giới tính
   - **Pie Chart**: Tỉ lệ khám nhóm

4. **Detailed Table**:
   - Cột: Chuyên khoa, Bác sĩ, Tổng ca, Cá nhân/Nhóm, Bệnh nhân (Mới/Cũ), TB/ngày, Thời lượng TB (phút), Tỉ lệ không khám (%), Tăng trưởng
   - Click vào chuyên khoa → Navigate đến Specialty view
   - Click vào bác sĩ → Navigate đến Doctor view

5. **Export PDF**: Button để xuất báo cáo PDF

### 5.2. Specialty Clinical History

**URL**: `/admin/statistics/clinical-history/specialty/:specialtyId`

**Tính năng**:
1. **Filter Panel**: Tương tự Overview (QUARTER/YEAR)

2. **Summary Cards** (4 cards):
   - Tổng lượt khám đã thực hiện
   - Tổng bệnh nhân unique (kèm số bệnh nhân khám nhóm)
   - Bệnh nhân mới (kèm số bệnh nhân khám nhóm)
   - TB lượt khám/bác sĩ

3. **Charts**:
   - **Group Bar Chart**: Cơ cấu bệnh nhân theo độ tuổi và giới tính
   - **Pie Chart**: Tỉ lệ khám nhóm
   - **Bar Chart**: Phân bố lượt khám theo tháng (nếu QUARTER/YEAR)

4. **Detailed Table**:
   - Cột: Bác sĩ, Tổng ca đã khám, Cá nhân/Nhóm, Bệnh nhân (Mới/Cũ), TB/ngày, Thời lượng TB (phút), Tỉ lệ không khám (%), Tăng trưởng
   - Click vào bác sĩ → Navigate đến Doctor view

5. **Export PDF**: Button để xuất báo cáo PDF

### 5.3. Doctor Clinical History

**URL**: `/admin/statistics/clinical-history/doctor/:doctorId`

**Tính năng**:
1. **Filter Panel**:
   - Chọn loại kỳ: MONTH, QUARTER, hoặc YEAR
   - Chọn năm
   - Chọn quý (nếu QUARTER)
   - Chọn tháng (nếu MONTH)

2. **Summary Cards** (5 cards):
   - Tổng lượt khám đã thực hiện
   - Khám cá nhân
   - Bệnh nhân khám nhóm
   - TB/tháng
   - Tổng bệnh nhân

3. **Charts**:
   - **Bar Chart**: Phân bố lượt khám theo tháng (nếu QUARTER/YEAR)
   - **Group Bar Chart**: Cơ cấu bệnh nhân theo độ tuổi và giới tính
   - **Pie Chart**: Tỉ lệ hoàn thành cuộc hẹn
   - **Bar Chart**: Thời gian trung bình của mỗi cuộc hẹn
   - **Pie Chart**: Thời gian làm việc (Morning/Afternoon/Evening)

4. **Detailed Table** (5 nhóm):
   - **I. Thông tin tổng quan**
   - **II. Thống kê bệnh nhân**
   - **III. Thời gian khám (Clinical Time Metrics)**
   - **IV. Phân bố lượt khám theo thời gian**
   - **V. Context liên quan lịch hẹn với bác sĩ**

5. **Export PDF**: Button để xuất báo cáo PDF

---

## 6. XUẤT BÁO CÁO PDF

### 6.1. Backend PDF Generation

**Technology Stack**:
- **Thymeleaf**: Template engine để render HTML
- **Flying Saucer (ITextRenderer)**: Convert HTML to PDF
- **iText Asian Fonts**: Hỗ trợ font tiếng Việt (Times New Roman)

**Endpoints**:
```
GET /admin/statistics/clinical-history/pdf/overview?periodType=QUARTER&year=2025&quarter=1
GET /admin/statistics/clinical-history/pdf/specialty?specialtyId=1&periodType=QUARTER&year=2025&quarter=1
GET /admin/statistics/clinical-history/pdf/doctor?doctorId=1&periodType=MONTH&year=2025&month=3
```

**Templates**:
- `clinical-history-overview.html`
- `clinical-history-specialty.html`
- `clinical-history-doctor.html`

### 6.2. PDF Content Structure

#### 6.2.1. Overview PDF
1. **Header**: Quốc hiệu, Tiêu ngữ, Tên cơ sở, Ngày lập báo cáo
2. **I. Thông tin chung**: Phạm vi, Kỳ thống kê, Số lượng bác sĩ
3. **II. Thống kê tổng quan hệ thống**:
   - 4 Summary Cards
   - Bảng: Phân bố lượt khám theo tháng
   - Bảng: Cơ cấu bệnh nhân (2 bảng: Nhóm tuổi, Giới tính)
4. **III. Thống kê theo bác sĩ**: Bảng chi tiết tất cả bác sĩ
5. **Signature Block**: Người lập báo cáo

#### 6.2.2. Specialty PDF
1. **Header**: Tương tự Overview
2. **I. Thông tin chung**: Phạm vi (chuyên khoa), Kỳ thống kê, Số lượng bác sĩ
3. **II. Thống kê tổng quan chuyên khoa**:
   - 4 Summary Cards
   - Bảng: Cơ cấu bệnh nhân
   - Bảng: Lượt khám theo tháng
4. **III. Chi tiết bác sĩ trong chuyên khoa**: Bảng chi tiết các bác sĩ
5. **Signature Block**: Người lập báo cáo

#### 6.2.3. Doctor PDF
1. **Header**: Tương tự Overview
2. **I. Thông tin chung**: Họ tên bác sĩ, Chuyên khoa, Kỳ thống kê
3. **II. Tổng quan lượt khám**: 4 Summary Cards
4. **III. Thống kê chi tiết**: Bảng với 5 nhóm thông tin
5. **IV. Bảng phân bố bệnh nhân**: Nhóm tuổi và Giới tính
6. **Signature Block**: Người lập báo cáo

### 6.3. Font Support

**Font Configuration**:
- Primary: Times New Roman (hỗ trợ tiếng Việt có dấu)
- Fallback: Times-Roman với IDENTITY_H encoding
- Load từ: Classpath → System fonts → Built-in

**Encoding**: UTF-8 với IDENTITY_H để hỗ trợ Unicode

---

## 7. CÔNG NGHỆ SỬ DỤNG

### 7.1. Backend

- **Framework**: Spring Boot 6.2.11
- **Database**: MySQL với Native SQL queries
- **PDF Generation**: 
  - Thymeleaf 3.x
  - Flying Saucer PDF (iText5) 9.1.22
  - iText Asian Fonts 5.2.0
- **Build Tool**: Maven
- **Java Version**: 22

### 7.2. Frontend

- **Framework**: React 18+ với TypeScript
- **UI Library**: React Bootstrap
- **Charts**: Recharts
- **HTTP Client**: Axios
- **Routing**: React Router v6
- **State Management**: React Hooks (useState, useEffect, useMemo)
- **Alerts**: SweetAlert2

### 7.3. Data Visualization

**Chart Types**:
- **BarChart**: Phân bố theo tháng/quý
- **PieChart**: Tỉ lệ, phân bố
- **GroupBarChart**: So sánh độ tuổi và giới tính
- **HorizontalBarChart**: Top doctors/specialties

---

## 8. CÁC TÍNH NĂNG ĐẶC BIỆT

### 8.1. Group Health Integration

**Xử lý dữ liệu Group Health**:
- Đọc Excel files để lấy thông tin bệnh nhân (age, gender)
- Merge với dữ liệu appointments
- Tính toán metrics riêng cho group health

**Metrics**:
- Số ca khám nhóm (sessions)
- Số bệnh nhân khám nhóm (patients)
- Chi tiết từng Group Health request

### 8.2. Data Normalization

**Gender Normalization**:
- Chuẩn hóa các giá trị gender khác nhau về "Male" hoặc "Female"
- Hỗ trợ: tiếng Việt, tiếng Anh, viết tắt

**Age Group Calculation**:
- Tính age từ `dob` (appointments) hoặc `birthYear` (group health)
- Phân loại vào các nhóm: 0-16, 16-25, 25-60, >60

### 8.3. Period Comparison

**Growth Rate Calculation**:
- So sánh với kỳ trước cùng loại
- Tính phần trăm tăng trưởng
- Hiển thị màu sắc (xanh = tăng, đỏ = giảm)

### 8.4. Drill-Down Navigation

**Navigation Flow**:
```
Overview → Click Specialty → Specialty View
Overview → Click Doctor → Doctor View
Specialty → Click Doctor → Doctor View
```

**URL Parameters**:
- Tự động preserve filter parameters khi navigate
- Remove unnecessary parameters (ví dụ: `month` khi `periodType = YEAR`)

---

## 9. CÁC QUERY QUAN TRỌNG

### 9.1. Completed Appointments Stats

```sql
SELECT 
    COUNT(DISTINCT CASE WHEN a.status = 'COMPLETED' THEN a.id END) AS completedCount,
    COUNT(DISTINCT CASE WHEN a.status = 'COMPLETED' THEN a.patient_id END) AS uniquePatientsCount,
    SUM(CASE WHEN a.status = 'COMPLETED' AND (p.email IS NULL OR p.email NOT LIKE '%@walkin.local') THEN 1 ELSE 0 END) AS onlineBookingCount,
    SUM(CASE WHEN a.status = 'COMPLETED' AND p.email LIKE '%@walkin.local' THEN 1 ELSE 0 END) AS walkInCount,
    COUNT(DISTINCT a.id) AS totalAppointments,
    COUNT(DISTINCT CASE 
        WHEN a.status = 'COMPLETED' 
            OR (a.status = 'CANCELLED' AND a.cancel_reason = 'DOCTOR_REQUEST')
        THEN a.id 
    END) AS totalAppointmentsIncludingDoctorRequest
FROM appointments a
INNER JOIN users p ON a.patient_id = p.id
WHERE a.doctor_id = :doctorId
    AND a.appointment_date BETWEEN :fromDate AND :toDate
```

### 9.2. Consultations By Month (All Doctors)

```sql
SELECT 
    yearMonth,
    SUM(count) AS count
FROM (
    -- Appointments
    SELECT 
        DATE_FORMAT(a.appointment_date, '%Y-%m') AS yearMonth,
        COUNT(DISTINCT CASE 
            WHEN a.status = 'COMPLETED' 
                OR (a.status = 'CANCELLED' AND a.cancel_reason = 'DOCTOR_REQUEST')
            THEN a.id 
        END) AS count
    FROM appointments a
    WHERE a.appointment_date BETWEEN :fromDate AND :toDate
    GROUP BY DATE_FORMAT(a.appointment_date, '%Y-%m')
    
    UNION ALL
    
    -- Group Health
    SELECT 
        DATE_FORMAT(ds.date, '%Y-%m') AS yearMonth,
        SUM(gha.capacity_allocated) AS count
    FROM group_health_assignments gha
    INNER JOIN doctor_shifts ds ON gha.shift_id = ds.id
    WHERE gha.is_completed = true
        AND gha.result_status = 'APPROVED'
        AND ds.date BETWEEN :fromDate AND :toDate
    GROUP BY DATE_FORMAT(ds.date, '%Y-%m')
) AS combined
GROUP BY yearMonth
ORDER BY yearMonth ASC
```

### 9.3. Age Group Breakdown

```sql
SELECT 
    CASE
        WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 0 AND 16 THEN '0-16'
        WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 17 AND 25 THEN '16-25'
        WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 26 AND 60 THEN '25-60'
        WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) > 60 THEN '>60'
        ELSE 'Unknown'
    END AS ageGroup,
    COUNT(DISTINCT a.patient_id) AS count
FROM appointments a
INNER JOIN patient_information pi ON pi.appointment_id = a.id
WHERE a.status = 'COMPLETED'
    AND a.appointment_date BETWEEN :fromDate AND :toDate
    AND pi.dob IS NOT NULL
    AND pi.dob != ''
    AND STR_TO_DATE(pi.dob, '%Y-%m-%d') IS NOT NULL
    AND pi.gender IS NOT NULL
    AND pi.gender != ''
GROUP BY ageGroup
ORDER BY 
    CASE ageGroup
        WHEN '0-16' THEN 1
        WHEN '16-25' THEN 2
        WHEN '25-60' THEN 3
        WHEN '>60' THEN 4
        ELSE 5
    END
```

---

## 10. ĐIỂM NỔI BẬT

### 10.1. Tính toàn diện
- Bao phủ tất cả các khía cạnh của hoạt động khám bệnh
- Tích hợp cả appointments và group health
- Hỗ trợ nhiều cấp độ báo cáo

### 10.2. Hiệu suất
- Sử dụng Native SQL queries để tối ưu
- Aggregation tại database level
- Caching với React useMemo

### 10.3. Trải nghiệm người dùng
- Giao diện trực quan với charts và tables
- Drill-down navigation dễ dàng
- Export PDF chuyên nghiệp

### 10.4. Độ chính xác
- Data normalization để đảm bảo consistency
- Validation và error handling
- Đếm DISTINCT patients để tránh duplicate

---

## 11. HƯỚNG DẪN SỬ DỤNG

### 11.1. Xem tổng quan hệ thống

1. Truy cập: `/admin/statistics/clinical-history`
2. Chọn kỳ thống kê: QUARTER hoặc YEAR
3. Chọn năm và quý (nếu QUARTER)
4. Click "Tải thống kê"
5. Xem summary cards, charts, và bảng chi tiết
6. Click vào chuyên khoa hoặc bác sĩ để drill-down

### 11.2. Xem thống kê theo chuyên khoa

1. Từ Overview, click vào tên chuyên khoa
2. Hoặc truy cập trực tiếp: `/admin/statistics/clinical-history/specialty/:specialtyId`
3. Chọn kỳ thống kê và xem dữ liệu

### 11.3. Xem thống kê chi tiết bác sĩ

1. Từ Overview hoặc Specialty, click vào tên bác sĩ
2. Hoặc truy cập trực tiếp: `/admin/statistics/clinical-history/doctor/:doctorId`
3. Chọn kỳ thống kê (MONTH/QUARTER/YEAR)
4. Xem tất cả metrics chi tiết

### 11.4. Xuất báo cáo PDF

1. Tại bất kỳ view nào (Overview/Specialty/Doctor)
2. Click button "Xuất PDF"
3. Đợi PDF được generate (có loading indicator)
4. File PDF sẽ tự động download

---

## 12. CÁC LƯU Ý QUAN TRỌNG

### 12.1. Data Consistency

- **Age Group và Gender Breakdown**: Chỉ đếm patients có đầy đủ thông tin (cả dob VÀ gender)
- **Tổng số lượng**: Tổng age groups = Tổng genders (vì cùng một set patients)
- **Group Health**: Được tính riêng và merge với appointments data

### 12.2. Period Types

- **Overview và Specialty**: Chỉ hỗ trợ QUARTER và YEAR
- **Doctor**: Hỗ trợ MONTH, QUARTER, và YEAR
- **URL Parameters**: Tự động remove parameters không cần thiết

### 12.3. PDF Export

- **Font**: Times New Roman với UTF-8 encoding
- **Format**: A4, Portrait orientation
- **Language**: Tiếng Việt có dấu
- **Metadata**: Ngày lập báo cáo, Người lập báo cáo

---

## 13. KẾT LUẬN

Hệ thống **Thống kê và Báo cáo Lịch sử Khám bệnh** cung cấp một giải pháp toàn diện để:

- ✅ Theo dõi hiệu suất hoạt động của các bác sĩ
- ✅ Phân tích xu hướng và patterns
- ✅ Đánh giá chất lượng dịch vụ
- ✅ Tạo báo cáo chuyên nghiệp cho quản lý
- ✅ Hỗ trợ ra quyết định dựa trên dữ liệu

Hệ thống được thiết kế với kiến trúc mở rộng, hiệu suất cao, và trải nghiệm người dùng tốt.

---

**Tài liệu được tạo bởi**: AI Assistant  
**Ngày cập nhật**: 2025-01-24  
**Phiên bản**: 1.0

