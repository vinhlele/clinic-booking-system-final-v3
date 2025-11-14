package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.EntityConverter;
import com.nano.clinicbooking.dto.request.groupheath.GroupHealthRequestUploadRequest;
import com.nano.clinicbooking.dto.response.groupheath.GroupHealthRequestResponse;
import com.nano.clinicbooking.model.Specialty;
import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class GroupHealthRequestService {

    private final GroupHealthRequestRepository repository;
    private final SpecialtyRepository specialtyRepository;
    private final EntityConverter<GroupHealthRequest, GroupHealthRequestResponse> converter;
    private final UserRepository userRepository;   // 👈 phải có repo này

    @Value("${upload.path:uploads/excel}")
    private String uploadDir;

    public GroupHealthRequestResponse uploadGroupHealthRequest(GroupHealthRequestUploadRequest request) throws IOException {
        MultipartFile file = request.getExcelFile();

        // 1. Lưu file Excel như cũ
        String rootPath = System.getProperty("user.dir");
        File folder = new File(rootPath, uploadDir);
        if (!folder.exists()) folder.mkdirs();

        String fileName = UUID.randomUUID() + "_" + file.getOriginalFilename();
        File destination = new File(folder, fileName);
        file.transferTo(destination);

        // 2. Lấy tên chuyên khoa
        List<Specialty> specialties = specialtyRepository.findAllById(request.getSpecialtyIds());
        String departmentNames = specialties.stream()
                .map(Specialty::getName)
                .collect(Collectors.joining(", "));

        // 3. Lấy user hiện tại
        User creator = resolveCurrentUser();
        log.info("[GroupHealth] creator = {}",
                creator == null ? "null" : ("id=" + creator.getId() + ", email=" + creator.getEmail()));

        // 4. Tạo entity + GÁN createdBy
        GroupHealthRequest entity = GroupHealthRequest.builder()
                .groupName(request.getGroupName())
                .phoneNumber(request.getPhoneNumber())
                .departments(departmentNames)
                .preferredDate(
                        request.getPreferredDate() != null ? request.getPreferredDate() : LocalDate.now()
                )
                .excelFilePath(uploadDir + "/" + fileName)
                .status(GroupHealthRequest.RequestStatus.PENDING)
                .createdBy(creator)    // 👈 QUAN TRỌNG NHẤT
                .build();

        log.info("[GroupHealth] Before save, entity.createdBy = {}",
                entity.getCreatedBy() == null ? "null" : entity.getCreatedBy().getId());

        repository.save(entity);

        log.info("[GroupHealth] After save, entity.id = {}, createdBy = {}",
                entity.getId(),
                entity.getCreatedBy() == null ? "null" : entity.getCreatedBy().getId());

        return converter.mapEntityToDto(entity, GroupHealthRequestResponse.class);
    }

    private User resolveCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            log.warn("[GroupHealth] No Authentication in SecurityContext");
            return null;
        }

        Object principal = auth.getPrincipal();
        log.info("[GroupHealth] Auth principal class = {}, value = {}",
                principal.getClass().getName(), principal);

        // 1) Nếu principal là Long (id user)  👈 THÊM ĐOẠN NÀY
        if (principal instanceof Long id) {
            log.info("[GroupHealth] Trying to find User by id (Long principal) = {}", id);
            return userRepository.findById(id).orElse(null);
        }

        // 2) Nếu dùng UserDetails chuẩn (username = email)
        if (principal instanceof org.springframework.security.core.userdetails.UserDetails ud) {
            String email = ud.getUsername();
            log.info("[GroupHealth] Trying to find User by email (UserDetails) = {}", email);
            return userRepository.findByEmail(email).orElse(null);
        }

        // 3) Nếu principal là String (email hoặc 'anonymousUser')
        if (principal instanceof String s) {
            if ("anonymousUser".equals(s)) {
                log.warn("[GroupHealth] Principal = anonymousUser -> chưa gửi token? createdBy sẽ = null");
                return null;
            }
            log.info("[GroupHealth] Trying to find User by email (String principal) = {}", s);
            return userRepository.findByEmail(s).orElse(null);
        }

        log.warn("[GroupHealth] Unsupported principal type: {}", principal.getClass());
        return null;
    }

}

