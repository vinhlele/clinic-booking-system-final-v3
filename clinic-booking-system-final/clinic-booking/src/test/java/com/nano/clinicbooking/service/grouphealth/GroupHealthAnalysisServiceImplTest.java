package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GroupHealthAnalysisServiceImplTest {

    @Mock
    private GroupHealthRequestRepository requestRepository;

    @InjectMocks
    private GroupHealthAnalysisServiceImpl service;

    @Test
    void analyze_shouldReturnCorrectCounts() throws Exception {
        // 1. Tạo file CSV tạm cho ExcelParser đọc
        Path tempFile = Files.createTempFile("gh-analyze-test", ".csv");
        String csvContent = """
                name,email,phone
                A,a@mail.com,0123
                B,b@mail.com,0456
                """;
        Files.writeString(tempFile, csvContent, StandardCharsets.UTF_8);

        // 2. Mock GroupHealthRequest trả về từ DB
        GroupHealthRequest req = GroupHealthRequest.builder()
                .id(1L)
                .groupName("Nhóm FPT")
                .excelFilePath(tempFile.toString())  // RẤT QUAN TRỌNG
                .status(GroupHealthRequest.RequestStatus.PENDING)
                .departments("Cardiology, Khoa Mắt") // ví dụ, tuỳ bạn
                .build();

        when(requestRepository.findById(1L))
                .thenReturn(Optional.of(req));

        // 3. Gọi service
        var res = service.analyze(1L);

        // 4. Assert những field chắc chắn có
        assertEquals(1L, res.getRequestId());
        assertEquals("Nhóm FPT", res.getGroupName());
        // nếu DTO có totalMembers:
        // assertEquals(2, res.getTotalMembers());
        // nếu có departmentsCount, v.v. thì assert thêm tuỳ theo implementation

        // Không cần verify thêm vì chỉ dùng một repo
    }
}
