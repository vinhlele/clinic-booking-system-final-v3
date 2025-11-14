package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.response.groupheath.CapacitySplitResponse;
import com.nano.clinicbooking.dto.response.groupheath.SplitPartInfo;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.FileOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * Unit test cho SplitExcelServiceImpl
 * - Dùng Mockito mock GroupHealthRequestRepository
 * - Tạo file Excel thật bằng Apache POI để kiểm tra parseMembers + split
 */
@ExtendWith(MockitoExtension.class)
class SplitExcelServiceImplTest {

    @Mock
    private GroupHealthRequestRepository groupHealthRequestRepository;

    @InjectMocks
    private SplitExcelServiceImpl splitExcelService;

    private Path tempDir;

    @BeforeEach
    void setUp() throws Exception {
        tempDir = Files.createTempDirectory("gh-split-test-");
    }

    @AfterEach
    void tearDown() throws Exception {
        if (tempDir != null && Files.exists(tempDir)) {
            Files.walk(tempDir)
                    .sorted((a, b) -> b.compareTo(a)) // xóa file trước, rồi đến folder
                    .forEach(p -> {
                        try {
                            Files.deleteIfExists(p);
                        } catch (Exception ignored) {}
                    });
        }
    }

    /**
     * Helper: tạo file Excel có header + N dòng (Name/Email/Phone)
     */
    private Path createExcelWithMembers(int count) throws Exception {
        Path file = tempDir.resolve("members.xlsx");

        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Members");
            int rowIdx = 0;

            // header để ExcelParser nhận ra và bỏ qua
            Row header = sheet.createRow(rowIdx++);
            header.createCell(0).setCellValue("Name");
            header.createCell(1).setCellValue("Email");
            header.createCell(2).setCellValue("Phone");

            for (int i = 1; i <= count; i++) {
                Row r = sheet.createRow(rowIdx++);
                r.createCell(0).setCellValue("User " + i);
                r.createCell(1).setCellValue("user" + i + "@mail.com");
                r.createCell(2).setCellValue("0900" + String.format("%04d", i));
            }

            try (FileOutputStream fos = new FileOutputStream(file.toFile())) {
                wb.write(fos);
            }
        }
        return file;
    }

    /**
     * Case chính: có 50 người, maxPerFile = 20
     * -> tổng member = 50, part = 3 (20,20,10)
     * -> có gợi ý shift từ shiftOrder
     * -> file output tồn tại thật trên disk
     */
    @Test
    void splitAndSuggest_shouldSplitCorrectlyWith50Members() throws Exception {
        // 1. Chuẩn bị file input (50 dòng)
        Path input = createExcelWithMembers(50);

        // 2. Mock GroupHealthRequest
        GroupHealthRequest req = GroupHealthRequest.builder()
                .id(1L)
                .groupName("Nhóm FPT")
                .phoneNumber("0901234567")
                .preferredDate(LocalDate.now())
                .departments("Cardiology, Khoa Mắt") // 2 chuyên khoa -> 4 cột Result/Note
                .excelFilePath(input.toString())
                .build();

        when(groupHealthRequestRepository.findById(1L)).thenReturn(Optional.of(req));

        // 3. Gọi service
        List<String> shiftOrder = Arrays.asList("MORNING", "AFTERNOON", "EVENING");
        CapacitySplitResponse res = splitExcelService.splitAndSuggest(1L, 20, shiftOrder);

        // 4. Assert kết quả logic
        assertNotNull(res);
        assertEquals(1L, res.getRequestId());
        assertEquals(50, res.getTotalMembers());
        assertEquals(20, res.getMaxPerFile());

        List<SplitPartInfo> parts = res.getParts();
        assertEquals(3, parts.size(), "Phải tách thành 3 part");

        assertEquals(20, parts.get(0).getSize());
        assertEquals(20, parts.get(1).getSize());
        assertEquals(10, parts.get(2).getSize());

        // shift gợi ý đúng order MORNING, AFTERNOON, EVENING
        assertEquals("MORNING", parts.get(0).getSuggestedShift());
        assertEquals("AFTERNOON", parts.get(1).getSuggestedShift());
        assertEquals("EVENING", parts.get(2).getSuggestedShift());

        // 5. Kiểm tra file output thực sự được tạo
        for (SplitPartInfo p : parts) {
            Path outPath = Path.of(p.getFilePath());
            assertTrue(Files.exists(outPath), "File part phải tồn tại: " + outPath);

            // Có thể kiểm tra số dòng trong file nếu muốn "bắt lỗi sâu" hơn
            try (Workbook wb = new XSSFWorkbook(Files.newInputStream(outPath))) {
                Sheet sheet = wb.getSheetAt(0);
                // 1 dòng header + size dòng data
                int expectedRows = p.getSize() + 1;
                assertEquals(expectedRows, sheet.getPhysicalNumberOfRows());
            }
        }

        // 6. Verify repository được gọi đúng
        verify(groupHealthRequestRepository, times(1)).findById(1L);
        verifyNoMoreInteractions(groupHealthRequestRepository);
    }

    /**
     * Case lỗi: file chỉ có header, không có member nào
     * -> phải ném IllegalStateException("Excel has no members")
     */
    @Test
    void splitAndSuggest_shouldThrowWhenNoMembers() throws Exception {
        // Tạo file chỉ có header
        Path file = tempDir.resolve("empty.xlsx");
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Members");
            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("Name");
            header.createCell(1).setCellValue("Email");
            header.createCell(2).setCellValue("Phone");

            try (FileOutputStream fos = new FileOutputStream(file.toFile())) {
                wb.write(fos);
            }
        }

        GroupHealthRequest req = GroupHealthRequest.builder()
                .id(2L)
                .groupName("Nhóm Rỗng")
                .excelFilePath(file.toString())
                .departments("Cardiology")
                .build();

        when(groupHealthRequestRepository.findById(2L)).thenReturn(Optional.of(req));

        IllegalStateException ex = assertThrows(
                IllegalStateException.class,
                () -> splitExcelService.splitAndSuggest(2L, 20, List.of("MORNING"))
        );

        assertEquals("Excel has no members", ex.getMessage());
        verify(groupHealthRequestRepository).findById(2L);
    }

    /**
     * Case lỗi: không tìm thấy requestId trong DB
     * -> IllegalArgumentException("Request not found")
     */
    @Test
    void splitAndSuggest_shouldThrowWhenRequestNotFound() {
        when(groupHealthRequestRepository.findById(999L)).thenReturn(Optional.empty());

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> splitExcelService.splitAndSuggest(999L, 20, List.of("MORNING"))
        );

        assertEquals("Request not found", ex.getMessage());
        verify(groupHealthRequestRepository).findById(999L);
    }
}
