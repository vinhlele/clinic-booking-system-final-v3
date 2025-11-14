package com.nano.clinicbooking.controller.groupheath;

import com.nano.clinicbooking.dto.response.groupheath.DoctorGroupAssignmentView;
import com.nano.clinicbooking.dto.response.groupheath.GroupHealthMemberInfo;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import com.nano.clinicbooking.service.grouphealth.DoctorGroupHealthService;
import com.nano.clinicbooking.utils.ExcelParser;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/doctor/group-health")
@RequiredArgsConstructor
public class DoctorGroupHealthController {

    private final DoctorGroupHealthService doctorGroupHealthService;
    private final GroupHealthRequestRepository groupHealthRequestRepository;

    // 🔹 1) Doctor xem các nhóm được phân công trong ngày
    @GetMapping("/assignments")
    public List<DoctorGroupAssignmentView> getAssignments(
            @RequestParam Long doctorId,               // TODO: sau này lấy từ token
            @RequestParam(required = false) String date
    ) {
        LocalDate d = (date != null) ? LocalDate.parse(date) : LocalDate.now();
        return doctorGroupHealthService.getAssignmentsForDoctor(doctorId, d);
    }

    // 🔹 2) Doctor tải file Excel part (đã split)
    //    Quy ước tên file: request-{requestId}-part-{partIndex}.xlsx
    @GetMapping("/requests/{requestId}/parts/{partIndex}/download")
    public ResponseEntity<Resource> downloadPart(
            @PathVariable Long requestId,
            @PathVariable int partIndex
    ) throws Exception {

        GroupHealthRequest req = groupHealthRequestRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        Path baseDir = Paths.get(req.getExcelFilePath()).getParent();
        if (baseDir == null) {
            throw new IllegalStateException("Base directory not found for excelFilePath: " + req.getExcelFilePath());
        }

        // Ở đây giả sử file part thực tế có thể là .csv, .xls, .xlsx
        // Ví dụ: request-1-part-1.csv / request-1-part-1.xlsx
        // -> Ta cứ tin rằng splitService đã tạo file với đúng tên dưới dạng bất kỳ
        //    và ta chỉ cần đọc, parse, rồi xuất ra .xlsx chuẩn cho bác sĩ.

        // Tên file trả về cho bác sĩ (luôn .xlsx)
        String downloadFileName = "request-" + requestId + "-part-" + partIndex + ".xlsx";

        // File thực tế trên ổ đĩa (có thể .csv hoặc .xlsx tuỳ implementation hiện tại)
        // Nếu bên split service của em đang tạo đúng "request-{id}-part-{partIndex}.xlsx"
        // thì dòng dưới vẫn chạy bình thường.
        Path filePath = baseDir.resolve("request-" + requestId + "-part-" + partIndex + ".xlsx");
        if (!Files.exists(filePath)) {
            // fallback: thử .csv
            filePath = baseDir.resolve("request-" + requestId + "-part-" + partIndex + ".csv");
        }

        if (!Files.exists(filePath)) {
            throw new IllegalArgumentException("Part file not found: " + filePath);
        }

        // Dùng ExcelParser để đọc file (dù là xls/xlsx/csv)
        List<GroupHealthMemberInfo> members = ExcelParser.parseMembers(filePath.toString());

        // Build file .xlsx “thật” cho bác sĩ tải
        byte[] bytes = buildMembersExcel(members);
        ByteArrayResource resource = new ByteArrayResource(bytes);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + downloadFileName + "\"")
                .body(resource);
    }

    // 🔹 3) Doctor tải file gốc (original)
    @GetMapping("/requests/{requestId}/original")
    public ResponseEntity<Resource> downloadOriginal(@PathVariable Long requestId) throws Exception {
        GroupHealthRequest req = groupHealthRequestRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        Path filePath = Paths.get(req.getExcelFilePath());
        if (!Files.exists(filePath)) {
            throw new IllegalArgumentException("Original file not found: " + filePath);
        }

        byte[] bytes;
        String originalName = filePath.getFileName().toString();
        String lower = originalName.toLowerCase();

        // Nếu file gốc đã là .xlsx hoặc .xls: trả thẳng (bác sĩ tự mở)
        // Nếu file gốc là .csv hoặc gì khác: parse bằng ExcelParser rồi xuất lại .xlsx đẹp
        if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
            bytes = Files.readAllBytes(filePath);
        } else {
            List<GroupHealthMemberInfo> members = ExcelParser.parseMembers(filePath.toString());
            bytes = buildMembersExcel(members);
            // đổi tên về .xlsx cho khớp content-type
            originalName = originalName.replaceAll("\\.[^.]+$", "") + ".xlsx";
        }

        ByteArrayResource resource = new ByteArrayResource(bytes);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + originalName + "\"")
                .body(resource);
    }

    // 🔹 4) Upload từng part
    @PostMapping("/requests/{requestId}/parts/{partIndex}/upload")
    public ResponseEntity<String> uploadResult(
            @PathVariable Long requestId,
            @PathVariable int partIndex,
            @RequestParam Long doctorId,          // TODO: sau này lấy từ token
            @RequestParam("file") MultipartFile file
    ) throws Exception {

        String savedPath = doctorGroupHealthService
                .uploadResultFile(requestId, partIndex, doctorId, file);

        return ResponseEntity.ok("Uploaded result to: " + savedPath);
    }

    // 🔹 5) Upload cả nhóm (1 file tổng)
    @PostMapping("/requests/{requestId}/upload-result")
    public ResponseEntity<String> uploadWholeResult(
            @PathVariable Long requestId,
            @RequestParam Long doctorId,
            @RequestParam("file") MultipartFile file
    ) throws Exception {

        String savedPath = doctorGroupHealthService
                .uploadWholeGroupResult(requestId, doctorId, file);

        return ResponseEntity.ok("Uploaded whole-group result to: " + savedPath);
    }

    // =================================================================
    // Helper: build file .xlsx từ List<GroupHealthMemberInfo>
    // =================================================================
    private byte[] buildMembersExcel(List<GroupHealthMemberInfo> members) throws Exception {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {

            Sheet sheet = workbook.createSheet("Members");

            // Header
            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("Name");
            header.createCell(1).setCellValue("Email");
            header.createCell(2).setCellValue("Phone");

            int rowIdx = 1;
            for (GroupHealthMemberInfo m : members) {
                Row row = sheet.createRow(rowIdx++);
                row.createCell(0).setCellValue(m.getName());
                row.createCell(1).setCellValue(m.getEmail());
                row.createCell(2).setCellValue(m.getPhone());
            }

            for (int i = 0; i < 3; i++) {
                sheet.autoSizeColumn(i);
            }

            workbook.write(baos);
            return baos.toByteArray();
        }
    }
}
