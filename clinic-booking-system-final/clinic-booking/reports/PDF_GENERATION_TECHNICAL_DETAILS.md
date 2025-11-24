# 📄 CHI TIẾT KỸ THUẬT: QUY TRÌNH TẠO BÁO CÁO PDF

## 🎯 TỔNG QUAN

Hệ thống sử dụng **Thymeleaf** để render HTML templates và **Flying Saucer (xhtmlrenderer)** để convert HTML sang PDF. Quy trình được thực hiện hoàn toàn ở **backend** để đảm bảo tính ổn định và hỗ trợ tiếng Việt có dấu.

---

## 📋 MỤC LỤC

1. [Kiến trúc tổng quan](#1-kiến-trúc-tổng-quan)
2. [Dependencies và cấu hình](#2-dependencies-và-cấu-hình)
3. [Quy trình từng bước](#3-quy-trình-từng-bước)
4. [Template Engine khởi tạo](#4-template-engine-khởi-tạo)
5. [Xử lý template và dữ liệu](#5-xử-lý-template-và-dữ-liệu)
6. [Font configuration](#6-font-configuration)
7. [HTML to PDF conversion](#7-html-to-pdf-conversion)
8. [Response và download](#8-response-và-download)

---

## 1. KIẾN TRÚC TỔNG QUAN

```
Frontend Request (GET /admin/statistics/clinical-history/pdf/overview)
    ↓
Controller Layer (ClinicalHistoryPdfController)
    ↓
Service Layer (DoctorClinicalHistoryService) → Lấy dữ liệu từ Database
    ↓
PDF Service (PdfExportService)
    ├── Tạo Thymeleaf Context
    ├── Render HTML từ Template
    └── Convert HTML → PDF (Flying Saucer)
    ↓
Response (byte[] PDF)
    ↓
Frontend Download
```

---

## 2. DEPENDENCIES VÀ CẤU HÌNH

### 2.1. Maven Dependencies (pom.xml)

```xml
<!-- Thymeleaf for HTML templates -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-thymeleaf</artifactId>
</dependency>

<!-- Flying Saucer (xhtmlrenderer) for HTML/CSS to PDF -->
<dependency>
    <groupId>org.xhtmlrenderer</groupId>
    <artifactId>flying-saucer-pdf-itext5</artifactId>
    <version>9.1.22</version>
</dependency>

<!-- iText Asian Fonts - Required for CJK support -->
<dependency>
    <groupId>com.itextpdf</groupId>
    <artifactId>itext-asian</artifactId>
    <version>5.2.0</version>
</dependency>
```

### 2.2. Application Properties

**File**: `src/main/resources/application.properties`

```properties
# Clinic information for PDF header
clinic.name=CS KCB CLINIC BOOKING
clinic.location=Đà Nẵng
```

**Lưu ý**: 
- Spring Boot tự động cấu hình Thymeleaf khi có `spring-boot-starter-thymeleaf`
- Templates được đặt trong `src/main/resources/templates/`
- Default template resolver: `templates/{templateName}.html`

---

## 3. QUY TRÌNH TỪNG BƯỚC

### BƯỚC 1: Frontend gửi request

**File**: `frontend/src/pages/admin/statistics/ClinicalHistoryOverview.tsx`

```typescript
const handleExportPDF = async () => {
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
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
```

**API Call**: 
```typescript
// frontend/src/api/admin.ts
export async function exportClinicalHistoryPdf(
  type: 'overview' | 'specialty' | 'doctor',
  params: any
): Promise<Blob> {
  const response = await axios.get(
    `/admin/statistics/clinical-history/pdf/${type}`,
    {
      params,
      responseType: 'blob', // Quan trọng: nhận binary data
    }
  );
  return response.data;
}
```

---

### BƯỚC 2: Controller nhận request

**File**: `clinic-booking/src/main/java/com/nano/clinicbooking/controller/admin/ClinicalHistoryPdfController.java`

```java
@RestController
@RequestMapping("/admin/statistics/clinical-history/pdf")
@RequiredArgsConstructor
public class ClinicalHistoryPdfController {
    
    private final DoctorClinicalHistoryService clinicalHistoryService;
    private final PdfExportService pdfExportService;
    private final UserService userService;

    @GetMapping("/overview")
    public ResponseEntity<byte[]> exportOverviewPdf(
            @RequestParam String periodType,
            @RequestParam Integer year,
            @RequestParam(required = false) Integer quarter,
            HttpServletRequest request
    ) {
        // 2.1. Lấy dữ liệu từ Service
        AllDoctorsClinicalHistoryResponse data = clinicalHistoryService.getAllDoctorsClinicalHistory(
                periodType, year, quarter
        );
        
        // 2.2. Lấy thông tin người tạo báo cáo
        Long userId = (Long) request.getAttribute("userId");
        User currentUser = userId != null ? userService.findById(userId) : null;
        String createdBy = currentUser != null && currentUser.getFullName() != null 
                ? currentUser.getFullName() : "Admin";
        
        // 2.3. Generate PDF
        byte[] pdfBytes = pdfExportService.generateOverviewPdf(data, createdBy);
        
        // 2.4. Tạo filename
        String filename = "Lich-su-kham-benh-Tong-quan_" + 
                (periodType.equals("QUARTER") ? "Q" + quarter + "-" + year : year) + ".pdf";
        
        // 2.5. Trả về PDF với headers
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdfBytes);
    }
}
```

**Giải thích**:
- `@RequestParam`: Lấy parameters từ URL query string
- `HttpServletRequest`: Lấy thông tin user từ JWT filter (đã set `userId` attribute)
- `ResponseEntity<byte[]>`: Trả về binary data (PDF bytes)
- `Content-Disposition: attachment`: Báo cho browser download file thay vì hiển thị

---

### BƯỚC 3: Service lấy dữ liệu

**File**: `clinic-booking/src/main/java/com/nano/clinicbooking/service/analytics/DoctorClinicalHistoryService.java`

```java
@Transactional(readOnly = true)
public AllDoctorsClinicalHistoryResponse getAllDoctorsClinicalHistory(
        String periodType, Integer year, Integer quarter
) {
    // 3.1. Convert period to date range
    LocalDate[] dateRange = convertPeriodToDateRange(periodType, year, quarter, null);
    LocalDate fromDate = dateRange[0];
    LocalDate toDate = dateRange[1];
    
    // 3.2. Lấy danh sách tất cả doctors
    List<Doctor> doctors = doctorRepository.findAll();
    
    // 3.3. Build response items
    List<DoctorClinicalHistoryItem> items = new ArrayList<>();
    for (Doctor doctor : doctors) {
        DoctorClinicalHistoryItem item = buildClinicalHistoryItem(
                doctor, fromDate, toDate, periodType, year, quarter, null
        );
        items.add(item);
    }
    
    // 3.4. Tính tổng hợp và breakdowns
    // ... (age group, gender, consultations by month)
    
    // 3.5. Tạo response object
    AllDoctorsClinicalHistoryResponse response = new AllDoctorsClinicalHistoryResponse();
    response.setItems(items);
    // ... set other fields
    
    return response;
}
```

**Giải thích**:
- `@Transactional(readOnly = true)`: Chỉ đọc, không commit transaction
- Query database để lấy dữ liệu thống kê
- Build DTO response với tất cả metrics

---

### BƯỚC 4: PDF Service xử lý template

**File**: `clinic-booking/src/main/java/com/nano/clinicbooking/service/pdf/PdfExportService.java`

#### 4.1. Khởi tạo Service

```java
@Service
@RequiredArgsConstructor
@Slf4j
public class PdfExportService {
    
    // ✅ TemplateEngine được Spring Boot tự động inject
    // Spring Boot tự động tạo bean TemplateEngine khi có spring-boot-starter-thymeleaf
    private final TemplateEngine templateEngine;
    
    // ✅ Inject properties từ application.properties
    @Value("${clinic.name:CS KCB CLINIC BOOKING}")
    private String clinicName;
    
    @Value("${clinic.location:Đà Nẵng}")
    private String location;
}
```

**Giải thích**:
- `@Service`: Spring Boot tự động scan và tạo bean
- `@RequiredArgsConstructor`: Lombok tạo constructor với `templateEngine` (dependency injection)
- `@Value`: Inject giá trị từ `application.properties`
- `TemplateEngine`: Được Spring Boot tự động cấu hình từ `spring-boot-starter-thymeleaf`

#### 4.2. Generate PDF Method

```java
public byte[] generateOverviewPdf(AllDoctorsClinicalHistoryResponse data, String createdBy) throws IOException {
    // 4.2.1. Tạo Thymeleaf Context
    Context context = new Context(Locale.getDefault());
    
    // 4.2.2. Tính toán các giá trị tổng hợp
    long totalConsultations = data.getItems().stream()
            .mapToLong(item -> item.getTotalConsultations() != null ? item.getTotalConsultations() : 0L)
            .sum();
    long totalUniquePatients = data.getItems().stream()
            .mapToLong(item -> item.getUniquePatients() != null ? item.getUniquePatients() : 0L)
            .sum();
    // ... tính toán khác
    
    // 4.2.3. Lấy ngày hiện tại
    LocalDate now = LocalDate.now();
    
    // 4.2.4. Set variables vào Context
    context.setVariable("data", data);
    context.setVariable("totalConsultations", totalConsultations);
    context.setVariable("totalUniquePatients", totalUniquePatients);
    context.setVariable("totalNewPatients", totalNewPatients);
    context.setVariable("totalGroupPatients", totalGroupPatients);
    context.setVariable("totalDoctors", data.getItems().size());
    context.setVariable("periodLabel", formatPeriod(data.getPeriodType(), data.getYear(), data.getQuarter(), null));
    context.setVariable("dateFormatter", DateTimeFormatter.ofPattern("dd/MM/yyyy"));
    context.setVariable("clinicName", clinicName);
    context.setVariable("location", location);
    context.setVariable("reportDay", now.getDayOfMonth());
    context.setVariable("reportMonth", now.getMonthValue());
    context.setVariable("reportYear", now.getYear());
    context.setVariable("createdBy", createdBy != null ? createdBy : "Admin");
    
    // 4.2.5. Render HTML từ template
    String html = templateEngine.process("pdf/clinical-history-overview", context);
    
    // 4.2.6. Convert HTML to PDF
    return htmlToPdf(html);
}
```

**Giải thích**:
- `Context`: Thymeleaf context chứa các variables để render template
- `templateEngine.process()`: 
  - Template path: `"pdf/clinical-history-overview"` → tìm file `templates/pdf/clinical-history-overview.html`
  - Render template với context → trả về HTML string
- `htmlToPdf()`: Convert HTML string sang PDF bytes

---

### BƯỚC 5: Template Engine xử lý

#### 5.1. Template Location

**File**: `src/main/resources/templates/pdf/clinical-history-overview.html`

**Cấu trúc**:
```
src/main/resources/
    └── templates/
        └── pdf/
            ├── clinical-history-overview.html
            ├── clinical-history-specialty.html
            └── clinical-history-doctor.html
```

#### 5.2. Template Structure

```html
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:th="http://www.thymeleaf.org">
<head>
    <meta charset="UTF-8" />
    <title>Báo cáo – Lịch sử khám bệnh của Bác sĩ (Tổng quan)</title>
    <style>
        /* CSS styles */
        body {
            font-family: "Times New Roman", "Times-Roman", serif;
            font-size: 10pt;
        }
    </style>
</head>
<body>
    <!-- Header -->
    <div class="report-header">
        <p th:text="${clinicName}">CS KCB CLINIC BOOKING</p>
        <p>Ngày lập báo cáo: <span th:text="${reportDay} + '/' + ${reportMonth} + '/' + ${reportYear}">24/01/2025</span></p>
    </div>
    
    <!-- Content -->
    <div class="section">
        <div class="section-title">I. Thông tin chung</div>
        <p>Kỳ thống kê: <span th:text="${periodLabel}">Quý 1/2025</span></p>
    </div>
    
    <!-- Summary Cards -->
    <div class="summary-cards">
        <div class="card">
            <div class="card-label">Tổng lượt khám đã thực hiện</div>
            <div class="card-value" th:text="${#numbers.formatDecimal(totalConsultations, 0, 0)}">0</div>
        </div>
    </div>
    
    <!-- Tables -->
    <table>
        <thead>
            <tr>
                <th>Bác sĩ</th>
                <th>Tổng ca</th>
            </tr>
        </thead>
        <tbody>
            <tr th:each="item : ${data.items}">
                <td th:text="${item.doctorName}">Nguyễn Văn A</td>
                <td th:text="${item.totalConsultations}">120</td>
            </tr>
        </tbody>
    </table>
    
    <!-- Signature -->
    <div class="signature">
        <p>Người lập báo cáo: <span th:text="${createdBy}">Admin</span></p>
    </div>
</body>
</html>
```

**Thymeleaf Expressions**:
- `th:text="${variable}"`: Hiển thị giá trị variable
- `th:each="item : ${data.items}"`: Loop qua collection
- `th:if="${condition}"`: Conditional rendering
- `${#numbers.formatDecimal(value, 0, 0)}`: Format số
- `${reportDay} + '/' + ${reportMonth}`: String concatenation

**Lưu ý**:
- DOCTYPE phải là XHTML 1.0 Strict (Flying Saucer yêu cầu)
- `xmlns:th="http://www.thymeleaf.org"`: Namespace cho Thymeleaf
- CSS phải inline hoặc trong `<style>` tag (không hỗ trợ external CSS files)

---

### BƯỚC 6: HTML to PDF Conversion

**File**: `PdfExportService.java` - Method `htmlToPdf()`

```java
private byte[] htmlToPdf(String html) throws IOException {
    // 6.1. Tạo ByteArrayOutputStream để lưu PDF bytes
    ByteArrayOutputStream outputStream = new ByteArrayOutputStream();
    
    // 6.2. Tạo ITextRenderer (Flying Saucer)
    ITextRenderer renderer = new ITextRenderer();
    
    // 6.3. Add fonts hỗ trợ tiếng Việt
    addVietnameseFonts(renderer);
    
    try {
        // 6.4. Set HTML document từ string
        renderer.setDocumentFromString(html);
        
        // 6.5. Layout document (tính toán vị trí, phân trang)
        renderer.layout();
        
        // 6.6. Render PDF và write vào outputStream
        renderer.createPDF(outputStream);
    } catch (DocumentException e) {
        log.error("Error creating PDF", e);
        throw new IOException("Error generating PDF: " + e.getMessage(), e);
    }
    
    // 6.7. Convert outputStream to byte array
    return outputStream.toByteArray();
}
```

**Giải thích từng bước**:

1. **ByteArrayOutputStream**: In-memory stream để lưu PDF bytes
2. **ITextRenderer**: Flying Saucer renderer sử dụng iText5 để tạo PDF
3. **addVietnameseFonts()**: Cấu hình fonts hỗ trợ tiếng Việt (xem phần 6)
4. **setDocumentFromString()**: Parse HTML string thành document
5. **layout()**: 
   - Parse CSS
   - Tính toán layout (width, height, margins)
   - Phân trang (page breaks)
   - Xử lý tables, images
6. **createPDF()**: 
   - Render PDF từ layout
   - Write vào outputStream
7. **toByteArray()**: Convert stream thành byte array

---

### BƯỚC 7: Font Configuration

**File**: `PdfExportService.java` - Method `addVietnameseFonts()`

```java
private void addVietnameseFonts(ITextRenderer renderer) {
    ITextFontResolver fontResolver = renderer.getFontResolver();
    
    try {
        // Method 1: Try to load from classpath
        try {
            Resource fontResource = new ClassPathResource("fonts/times.ttf");
            if (fontResource.exists()) {
                fontResolver.addFont(
                    fontResource.getURL().toString(),
                    BaseFont.IDENTITY_H,  // Unicode encoding
                    BaseFont.EMBEDDED,    // Embed font in PDF
                    "Times New Roman"
                );
                log.info("Loaded Times New Roman from classpath");
                return;
            }
        } catch (Exception e) {
            log.debug("Could not load Times New Roman from classpath: {}", e.getMessage());
        }
        
        // Method 2: Try to use system font (Windows path)
        String[] systemFontPaths = {
            "C:/Windows/Fonts/times.ttf",
            "C:/Windows/Fonts/timesi.ttf",  // Italic
            "C:/Windows/Fonts/timesbd.ttf",  // Bold
            "C:/Windows/Fonts/timesbi.ttf"   // Bold Italic
        };
        
        boolean fontAdded = false;
        for (String fontPath : systemFontPaths) {
            try {
                java.io.File fontFile = new java.io.File(fontPath);
                if (fontFile.exists()) {
                    fontResolver.addFont(
                        fontFile.getAbsolutePath(),
                        BaseFont.IDENTITY_H,  // Unicode encoding
                        BaseFont.EMBEDDED,    // Embed font in PDF
                        "Times New Roman"
                    );
                    fontAdded = true;
                    log.info("Loaded Times New Roman from system: {}", fontPath);
                    break;
                }
            } catch (Exception e) {
                log.debug("Could not load font from {}: {}", fontPath, e.getMessage());
            }
        }
        
        // Method 3: Fallback to built-in Times-Roman with Unicode support
        if (!fontAdded) {
            try {
                fontResolver.addFont(
                    BaseFont.TIMES_ROMAN,
                    BaseFont.IDENTITY_H,  // Unicode encoding
                    BaseFont.EMBEDDED,
                    "Times New Roman"
                );
                log.info("Using built-in Times-Roman with Unicode encoding");
            } catch (Exception e) {
                log.warn("Could not add Times New Roman font, Vietnamese characters may not display correctly");
            }
        }
        
        // Add font variants (bold, italic, bold-italic)
        addFontVariant(fontResolver, "Times New Roman", "Bold", systemFontPaths[2], BaseFont.TIMES_BOLD);
        addFontVariant(fontResolver, "Times New Roman", "Italic", systemFontPaths[1], BaseFont.TIMES_ITALIC);
        addFontVariant(fontResolver, "Times New Roman", "Bold Italic", systemFontPaths[3], BaseFont.TIMES_BOLDITALIC);
        
    } catch (Exception e) {
        log.error("Error adding Vietnamese fonts", e);
    }
}
```

**Giải thích**:

1. **ITextFontResolver**: Quản lý fonts cho PDF renderer
2. **3 phương pháp load font** (theo thứ tự ưu tiên):
   - **Classpath**: Từ `src/main/resources/fonts/times.ttf` (nếu có)
   - **System fonts**: Từ Windows Fonts folder
   - **Built-in**: Times-Roman với IDENTITY_H encoding
3. **BaseFont.IDENTITY_H**: 
   - Unicode encoding hỗ trợ tiếng Việt có dấu
   - Thay vì dùng `UniGB-UCS2-H` (chỉ cho CJK), dùng `IDENTITY_H` (Unicode full)
4. **BaseFont.EMBEDDED**: 
   - Embed font vào PDF file
   - Đảm bảo PDF hiển thị đúng trên mọi máy (không cần font trên máy đọc)
5. **Font variants**: 
   - Regular, Bold, Italic, Bold-Italic
   - Mỗi variant được register riêng

**Lưu ý**:
- `IDENTITY_H` encoding là key để hỗ trợ tiếng Việt
- Font phải được embed để đảm bảo compatibility
- Fallback mechanism đảm bảo luôn có font để render

---

### BƯỚC 8: Response và Download

**File**: `ClinicalHistoryPdfController.java`

```java
return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
        .contentType(MediaType.APPLICATION_PDF)
        .body(pdfBytes);
```

**HTTP Response Headers**:
- `Content-Type: application/pdf`: Báo cho browser biết đây là PDF
- `Content-Disposition: attachment; filename="..."`: 
  - `attachment`: Báo browser download file thay vì hiển thị inline
  - `filename`: Tên file khi download

**Frontend xử lý**:
```typescript
// Axios tự động convert response.data thành Blob khi responseType = 'blob'
const blob = await exportClinicalHistoryPdf('overview', params);

// Tạo download link
const url = window.URL.createObjectURL(blob);
const link = document.createElement('a');
link.href = url;
link.download = filename;
document.body.appendChild(link);
link.click();  // Trigger download
document.body.removeChild(link);
window.URL.revokeObjectURL(url);  // Clean up
```

---

## 4. TEMPLATE ENGINE KHỞI TẠO

### 4.1. Spring Boot Auto-Configuration

Khi có dependency `spring-boot-starter-thymeleaf`, Spring Boot tự động:

1. **Tạo TemplateEngine bean**:
   ```java
   @Configuration
   public class ThymeleafAutoConfiguration {
       @Bean
       public TemplateEngine templateEngine() {
           SpringTemplateEngine engine = new SpringTemplateEngine();
           engine.setTemplateResolver(templateResolver());
           engine.addDialect(new SpringStandardDialect());
           return engine;
       }
       
       @Bean
       public ITemplateResolver templateResolver() {
           ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
           resolver.setPrefix("templates/");
           resolver.setSuffix(".html");
           resolver.setTemplateMode(TemplateMode.HTML);
           resolver.setCharacterEncoding("UTF-8");
           return resolver;
       }
   }
   ```

2. **Template Resolver Configuration**:
   - **Prefix**: `templates/`
   - **Suffix**: `.html`
   - **Template Mode**: HTML
   - **Character Encoding**: UTF-8

3. **Template Location**:
   - Default: `src/main/resources/templates/`
   - Template name: `pdf/clinical-history-overview` → File: `templates/pdf/clinical-history-overview.html`

### 4.2. Dependency Injection

```java
@Service
@RequiredArgsConstructor
public class PdfExportService {
    // ✅ Spring Boot tự động inject TemplateEngine bean
    private final TemplateEngine templateEngine;
}
```

**Giải thích**:
- `@RequiredArgsConstructor`: Lombok tạo constructor với `templateEngine` parameter
- Spring Boot tự động inject `TemplateEngine` bean vào constructor
- Không cần `@Autowired` (constructor injection là default)

---

## 5. XỬ LÝ TEMPLATE VÀ DỮ LIỆU

### 5.1. Context Creation

```java
Context context = new Context(Locale.getDefault());
```

**Context**: Container chứa:
- **Variables**: Dữ liệu để render template
- **Locale**: Ngôn ngữ (default: system locale)
- **Template Mode**: HTML, XML, TEXT, etc.

### 5.2. Set Variables

```java
context.setVariable("data", data);
context.setVariable("totalConsultations", totalConsultations);
context.setVariable("clinicName", clinicName);
// ... more variables
```

**Variables có thể là**:
- Objects (DTOs, Entities)
- Primitives (String, Integer, Long, etc.)
- Collections (List, Map, Set)
- Utilities (DateTimeFormatter, Number formatters)

### 5.3. Template Processing

```java
String html = templateEngine.process("pdf/clinical-history-overview", context);
```

**Process flow**:
1. **Resolve template**: Tìm file `templates/pdf/clinical-history-overview.html`
2. **Parse template**: Parse HTML và Thymeleaf expressions
3. **Evaluate expressions**: 
   - `${data.items}` → Lấy giá trị từ context
   - `th:each="item : ${data.items}"` → Loop qua collection
   - `th:text="${item.doctorName}"` → Hiển thị giá trị
4. **Render HTML**: Thay thế expressions bằng giá trị thực tế
5. **Return HTML string**: Trả về HTML đã được render

**Ví dụ**:
```html
<!-- Template -->
<tr th:each="item : ${data.items}">
    <td th:text="${item.doctorName}">Doctor Name</td>
    <td th:text="${item.totalConsultations}">0</td>
</tr>

<!-- Rendered HTML (nếu có 2 items) -->
<tr>
    <td>Nguyễn Văn A</td>
    <td>120</td>
</tr>
<tr>
    <td>Trần Thị B</td>
    <td>95</td>
</tr>
```

---

## 6. FONT CONFIGURATION (CHI TIẾT)

### 6.1. Tại sao cần font đặc biệt?

- **Tiếng Việt có dấu**: ă, â, ê, ô, ơ, ư, đ, etc.
- **Default fonts**: Không hỗ trợ đầy đủ Unicode
- **Encoding**: Cần `IDENTITY_H` thay vì `UniGB-UCS2-H` (chỉ cho CJK)

### 6.2. Font Loading Strategy

**3 phương pháp (fallback)**:

1. **Classpath** (ưu tiên cao nhất):
   ```
   src/main/resources/fonts/times.ttf
   ```
   - Nếu có font file trong project
   - Portable, không phụ thuộc hệ thống

2. **System Fonts** (ưu tiên trung bình):
   ```
   C:/Windows/Fonts/times.ttf
   ```
   - Sử dụng font có sẵn trên Windows
   - Chỉ hoạt động trên Windows

3. **Built-in Font** (fallback):
   ```
   BaseFont.TIMES_ROMAN với IDENTITY_H encoding
   ```
   - Luôn có sẵn
   - Hỗ trợ Unicode với IDENTITY_H

### 6.3. Font Variants

```java
// Regular
fontResolver.addFont(..., "Times New Roman");

// Bold
fontResolver.addFont(..., "Times New Roman-Bold");

// Italic
fontResolver.addFont(..., "Times New Roman-Italic");

// Bold Italic
fontResolver.addFont(..., "Times New Roman-Bold Italic");
```

**CSS mapping**:
```css
font-family: "Times New Roman";        /* → Regular */
font-weight: bold;                      /* → Bold */
font-style: italic;                     /* → Italic */
font-weight: bold; font-style: italic; /* → Bold Italic */
```

---

## 7. HTML TO PDF CONVERSION (CHI TIẾT)

### 7.1. Flying Saucer Architecture

```
HTML String
    ↓
ITextRenderer.setDocumentFromString()
    ↓
Parse HTML (XHTML parser)
    ↓
Parse CSS (CSS parser)
    ↓
ITextRenderer.layout()
    ↓
Calculate Layout (width, height, margins, page breaks)
    ↓
ITextRenderer.createPDF()
    ↓
Render to iText5 Document
    ↓
Write to OutputStream
    ↓
PDF Bytes
```

### 7.2. Layout Process

**Layout() thực hiện**:
1. **Parse CSS**: 
   - Inline styles (`<style>` tag)
   - Inline attributes (`style="..."`)
   - Không hỗ trợ external CSS files

2. **Calculate dimensions**:
   - Page size: A4 (default)
   - Margins: từ `@page` CSS rule
   - Element dimensions: từ CSS width/height

3. **Flow layout**:
   - Block elements: Stack vertically
   - Inline elements: Flow horizontally
   - Tables: Calculate column widths

4. **Page breaks**:
   - Automatic: Khi content overflow
   - Manual: `page-break-before`, `page-break-after`

5. **Font rendering**:
   - Map CSS font-family → Registered fonts
   - Apply font variants (bold, italic)

### 7.3. PDF Creation

**createPDF() thực hiện**:
1. **Create iText5 Document**:
   ```java
   Document document = new Document(PageSize.A4);
   PdfWriter writer = PdfWriter.getInstance(document, outputStream);
   document.open();
   ```

2. **Render elements**:
   - Text: Sử dụng fonts đã register
   - Tables: Render thành PdfPTable
   - Images: Embed images (nếu có)

3. **Close document**:
   ```java
   document.close();
   ```

---

## 8. RESPONSE VÀ DOWNLOAD

### 8.1. HTTP Response

```java
ResponseEntity<byte[]>
    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"...\"")
    .contentType(MediaType.APPLICATION_PDF)
    .body(pdfBytes)
```

**HTTP Headers**:
```
HTTP/1.1 200 OK
Content-Type: application/pdf
Content-Disposition: attachment; filename="Lich-su-kham-benh-Tong-quan_Q1-2025.pdf"
Content-Length: 123456
```

### 8.2. Frontend Download

**Axios với `responseType: 'blob'`**:
```typescript
const response = await axios.get(url, {
    params,
    responseType: 'blob',  // Quan trọng!
});
// response.data là Blob object
```

**Blob to Download**:
```typescript
const blob = response.data;
const url = window.URL.createObjectURL(blob);
const link = document.createElement('a');
link.href = url;
link.download = filename;
link.click();
window.URL.revokeObjectURL(url);  // Clean up memory
```

---

## 9. TÓM TẮT QUY TRÌNH

```
1. Frontend Request
   ↓
2. Controller nhận request
   ├── Validate parameters
   ├── Lấy dữ liệu từ Service
   └── Lấy thông tin user
   ↓
3. Service lấy dữ liệu
   ├── Query database
   ├── Tính toán metrics
   └── Build DTO response
   ↓
4. PDF Service
   ├── Tạo Thymeleaf Context
   ├── Set variables vào Context
   ├── Render HTML từ Template
   └── Convert HTML → PDF
   ↓
5. Template Engine
   ├── Parse template file
   ├── Evaluate Thymeleaf expressions
   └── Render HTML string
   ↓
6. Flying Saucer
   ├── Parse HTML
   ├── Parse CSS
   ├── Layout document
   ├── Register fonts
   └── Render PDF
   ↓
7. Response
   ├── Set headers (Content-Type, Content-Disposition)
   └── Return PDF bytes
   ↓
8. Frontend Download
   └── Create download link và trigger download
```

---

## 10. CÁC LƯU Ý QUAN TRỌNG

### 10.1. Template Requirements

✅ **Phải có**:
- DOCTYPE: `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN"...>`
- Namespace: `xmlns="http://www.w3.org/1999/xhtml"`
- Thymeleaf namespace: `xmlns:th="http://www.thymeleaf.org"`
- Self-closing tags: `<meta charset="UTF-8" />`

❌ **Không hỗ trợ**:
- External CSS files (phải inline hoặc trong `<style>`)
- JavaScript
- External images (phải embed hoặc base64)

### 10.2. Font Requirements

✅ **Phải có**:
- Font encoding: `IDENTITY_H` (Unicode)
- Font embedding: `EMBEDDED` (để PDF portable)
- Font variants: Regular, Bold, Italic, Bold-Italic

### 10.3. Performance

- **Template caching**: Thymeleaf tự động cache templates
- **PDF size**: Phụ thuộc vào số lượng data và images
- **Memory**: Sử dụng `ByteArrayOutputStream` (in-memory)

### 10.4. Error Handling

- **Template errors**: Log và throw `IOException`
- **PDF generation errors**: Catch `DocumentException` và wrap thành `IOException`
- **Font errors**: Fallback mechanism đảm bảo luôn có font

---

## 11. KẾT LUẬN

Quy trình tạo PDF báo cáo sử dụng:

1. **Thymeleaf**: Template engine để render HTML từ data
2. **Flying Saucer**: Convert HTML/CSS sang PDF
3. **iText5**: PDF rendering engine
4. **Font configuration**: Hỗ trợ tiếng Việt với Times New Roman

**Ưu điểm**:
- ✅ Backend generation (ổn định, không phụ thuộc browser)
- ✅ Hỗ trợ tiếng Việt có dấu
- ✅ Format chuyên nghiệp với CSS
- ✅ Template-based (dễ maintain và customize)

**Công nghệ stack**:
- Spring Boot (Dependency Injection, Auto-configuration)
- Thymeleaf (Template Engine)
- Flying Saucer (HTML to PDF)
- iText5 (PDF Library)

---

**Tài liệu kỹ thuật** - Version 1.0  
**Ngày cập nhật**: 2025-01-24

