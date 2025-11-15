package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.EntityConverter;
import com.nano.clinicbooking.dto.request.groupheath.GroupHealthRequestUploadRequest;
import com.nano.clinicbooking.dto.response.groupheath.GroupHealthRequestResponse;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.model.Specialty;
import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.File;
import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class GroupHealthRequestService {

    private final GroupHealthRequestRepository repository;
    private final SpecialtyRepository specialtyRepository;
    private final UserRepository userRepository;
    private final EntityConverter<GroupHealthRequest, GroupHealthRequestResponse> converter;

    @Value("${upload.path:uploads/excel}")
    private String uploadDir;

    public GroupHealthRequestResponse uploadGroupHealthRequest(GroupHealthRequestUploadRequest request) throws IOException {
        MultipartFile file = request.getExcelFile();

        // ✅ Lấy thư mục chạy project
        String rootPath = System.getProperty("user.dir");
        File folder = new File(rootPath, uploadDir);
        if (!folder.exists()) folder.mkdirs();

        // ✅ Sinh tên file an toàn
        String fileName = UUID.randomUUID() + "_" + file.getOriginalFilename();
        File destination = new File(folder, fileName);
        file.transferTo(destination);

        // ✅ Lấy danh sách tên chuyên khoa từ ID
        List<Specialty> specialties = specialtyRepository.findAllById(request.getSpecialtyIds());
        String departmentNames = specialties.stream()
                .map(Specialty::getName)
                .collect(Collectors.joining(", "));

        // ✅ Lấy User từ userId (nếu có)
        User createdBy = null;
        if (request.getCreatedByUserId() != null) {
            Optional<User> userOpt = userRepository.findById(request.getCreatedByUserId());
            createdBy = userOpt.orElse(null);
        }

        // ✅ Tạo entity và lưu DB
        GroupHealthRequest entity = GroupHealthRequest.builder()
                .groupName(request.getGroupName())
                .phoneNumber(request.getPhoneNumber())
                .departments(departmentNames)
                .preferredDate(request.getPreferredDate() != null ? request.getPreferredDate() : LocalDate.now())
                .excelFilePath(uploadDir + "/" + fileName) // dùng đường dẫn tương đối
                .status(GroupHealthRequest.RequestStatus.PENDING)
                .createdBy(createdBy) // ✅ Lưu thông tin người tạo
                .build();

        repository.save(entity);

        return converter.mapEntityToDto(entity, GroupHealthRequestResponse.class);
    }

    public GroupHealthRequestResponse getRequestById(Long id) {
        GroupHealthRequest entity = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group health request not found"));
        return converter.mapEntityToDto(entity, GroupHealthRequestResponse.class);
    }
}
