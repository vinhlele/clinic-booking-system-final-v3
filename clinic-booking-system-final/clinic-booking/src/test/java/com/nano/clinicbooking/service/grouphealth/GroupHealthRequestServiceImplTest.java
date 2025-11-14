package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.request.groupheath.GroupHealthRequestUploadRequest;
import com.nano.clinicbooking.dto.response.groupheath.GroupHealthRequestResponse;
import com.nano.clinicbooking.model.Specialty;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GroupHealthRequestServiceImplTest {

    @Mock
    private GroupHealthRequestRepository requestRepository;

    @Mock
    private SpecialtyRepository specialtyRepository;

    // !!! Quan trọng: inject đúng implementation
    @InjectMocks
    private GroupHealthRequestService service;

    // !!! Nếu trong service có field cấu hình đường dẫn upload (ví dụ: uploadDir)
    // thì set nó thủ công ở đây để tránh null
    @BeforeEach
    void setUp() throws Exception {
        // tạo thư mục tạm để test upload
        Path tempDir = Files.createTempDirectory("gh-upload-test");
        // đổi "uploadDir" thành đúng tên field trong service của bạn
        ReflectionTestUtils.setField(service, "uploadDir", tempDir.toString());
    }

    @Test
    void uploadGroupHealthRequest_shouldSaveRequestAndReturnResponse() throws Exception {
        // mock file excel
        MultipartFile excel = mock(MultipartFile.class);
        when(excel.getOriginalFilename()).thenReturn("list.xlsx");
        when(excel.getBytes()).thenReturn("dummy".getBytes());
        // nếu service dùng excel.transferTo(File) bạn có thể thêm:
        // doNothing().when(excel).transferTo(any());

        // mock specialty
        Specialty sp = new Specialty();
        sp.setId(1L);
        sp.setName("Cardiology");

        // GIẢ SỬ service gọi specialtyRepository.findById()
        when(specialtyRepository.findById(1L))
                .thenReturn(Optional.of(sp));

        // mock save request
        GroupHealthRequest saved = GroupHealthRequest.builder()
                .id(10L)
                .groupName("Nhóm FPT")
                .phoneNumber("0901234567")
                .departments("Cardiology")
                .status(GroupHealthRequest.RequestStatus.PENDING)
                .build();

        when(requestRepository.save(any(GroupHealthRequest.class)))
                .thenReturn(saved);

        // build DTO input
        GroupHealthRequestUploadRequest req = new GroupHealthRequestUploadRequest();
        req.setGroupName("Nhóm FPT");
        req.setPhoneNumber("0901234567");
        req.setPreferredDate(LocalDate.of(2025, 11, 15));
        req.setSpecialtyIds(List.of(1L));
        req.setExcelFile(excel);

        // gọi service
        GroupHealthRequestResponse res = service.uploadGroupHealthRequest(req);

        // assert
        assertEquals(10L, res.getId());
        assertEquals("Nhóm FPT", res.getGroupName());
        assertEquals("PENDING", res.getStatus());
        assertNotNull(res.getExcelFilePath());
        assertTrue(res.getExcelFilePath().contains("list.xlsx"));

        verify(requestRepository).save(any(GroupHealthRequest.class));
        verify(specialtyRepository).findById(1L);
    }

}
