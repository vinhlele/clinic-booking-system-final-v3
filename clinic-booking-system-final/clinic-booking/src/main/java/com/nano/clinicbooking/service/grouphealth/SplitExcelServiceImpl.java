package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.response.*;
import com.nano.clinicbooking.model.GroupHealthRequest;
import com.nano.clinicbooking.repository.GroupHealthRequestRepository;
import com.nano.clinicbooking.service.grouphealth.SplitExcelService;
import com.nano.clinicbooking.utils.ExcelParser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.FileOutputStream;
import java.nio.file.*;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class SplitExcelServiceImpl implements SplitExcelService {

    private final GroupHealthRequestRepository requestRepo;

    @Override
    public CapacitySplitResponse splitAndSuggest(Long requestId, int maxPerFile, List<String> shiftOrder) throws Exception {
        GroupHealthRequest req = requestRepo.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        // 1) Đọc members từ file gốc (đã làm ở Phase 2)
        var members = ExcelParser.parseMembers(req.getExcelFilePath()); // List<GroupHealthMemberInfo>
        int total = members.size();
        if (total == 0) throw new IllegalStateException("Excel has no members");

        // 2) Tạo thư mục output
        Path baseDir = Paths.get(req.getExcelFilePath()).getParent();
        if (baseDir == null) baseDir = Paths.get("uploads/group-health/" + requestId);
        Files.createDirectories(baseDir);

        // 3) Tách thành các parts kích thước maxPerFile
        List<SplitPartInfo> parts = new ArrayList<>();
        int idx = 0;
        int shiftIdx = 0;

        for (int start = 0; start < total; start += maxPerFile) {
            int end = Math.min(start + maxPerFile, total);
            var sub = members.subList(start, end);
            idx++;

            String suggestedShift = shiftOrder.get(Math.min(shiftIdx, shiftOrder.size()-1));
            shiftIdx++; // mỗi part gợi ý sang ca tiếp theo

            // 4) Ghi part ra file Excel mới
            String filename = "request-" + requestId + "-part-" + idx + ".xlsx";
            Path out = baseDir.resolve(filename);
            writePartExcel(sub, out.toString());

            parts.add(SplitPartInfo.builder()
                    .index(idx)
                    .size(sub.size())
                    .filePath(out.toString())
                    .suggestedShift(suggestedShift)
                    .build());
        }

        return CapacitySplitResponse.builder()
                .requestId(requestId)
                .totalMembers(total)
                .maxPerFile(maxPerFile)
                .parts(parts)
                .build();
    }

    // Tạo file .xlsx với header: Name | Email | Phone
    private void writePartExcel(List<GroupHealthMemberInfo> items, String outputPath) throws Exception {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Members");
            int r = 0;

            // header
            Row h = sheet.createRow(r++);
            h.createCell(0).setCellValue("Name");
            h.createCell(1).setCellValue("Email");
            h.createCell(2).setCellValue("Phone");

            // rows
            for (var m : items) {
                Row row = sheet.createRow(r++);
                row.createCell(0).setCellValue(Objects.toString(m.getName(), ""));
                row.createCell(1).setCellValue(Objects.toString(m.getEmail(), ""));
                row.createCell(2).setCellValue(Objects.toString(m.getPhone(), ""));
            }

            try (FileOutputStream fos = new FileOutputStream(outputPath)) {
                wb.write(fos);
            }
        }
    }
}
