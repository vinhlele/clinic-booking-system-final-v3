package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.request.groupheath.GroupApproveRequest;
import com.nano.clinicbooking.dto.request.groupheath.GroupAssignmentItem;
import com.nano.clinicbooking.dto.response.groupheath.GroupApprovalSummaryResponse;
import com.nano.clinicbooking.dto.response.groupheath.GroupAssignmentView;
import com.nano.clinicbooking.dto.response.groupheath.GroupHealthSummaryResponse;
import com.nano.clinicbooking.enums.ResultStatus;
import com.nano.clinicbooking.enums.ShiftStatus;
import com.nano.clinicbooking.model.Doctor;
import com.nano.clinicbooking.model.DoctorShift;
import com.nano.clinicbooking.model.groupheath.GroupHealthAssignment;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.appointment.AppointmentRepository;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import com.nano.clinicbooking.repository.doctor.DoctorShiftRepository;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthAssignmentRepository;
import com.nano.clinicbooking.service.notification.NotificationService;
import com.nano.clinicbooking.dto.response.groupheath.GroupHealthMemberInfo;
import com.nano.clinicbooking.utils.ExcelParser;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.io.FileUtils;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.*;
import java.util.stream.Collectors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Service
@RequiredArgsConstructor
@Slf4j
public class GroupHealthApprovalServiceImpl implements GroupHealthApprovalService {

    private final GroupHealthRequestRepository groupHealthRequestRepository;
    private final SpecialtyRepository specialtyRepository; // (chưa dùng ở bản này, có thể giữ)
    private final DoctorRepository doctorRepository;
    private final DoctorShiftRepository doctorShiftRepository;
    private final AppointmentRepository appointmentRepository;
    private final GroupHealthAssignmentRepository assignmentRepository;
    private final NotificationService notificationService;

    @Override
    @Transactional
    public GroupApprovalSummaryResponse approve(Long requestId, GroupApproveRequest requestBody) {
        // ✅ Approve tổng: dùng partIndex = 1, và finalApprove = true (set status APPROVED)
        return doApprove(requestId, requestBody, 1, true);
    }

    @Override
    @Transactional
    public GroupApprovalSummaryResponse approvePart(Long requestId, Integer partIndex, GroupApproveRequest requestBody) {
        // ✅ Approve từng phần: KHÔNG đổi status request (finalApprove = false)
        return doApprove(requestId, requestBody, partIndex, false);
    }

    private GroupApprovalSummaryResponse doApprove(
            Long requestId,
            GroupApproveRequest requestBody,
            Integer partIndex,
            boolean finalApprove // true = approve tổng, false = approve từng part
    ) {
        GroupHealthRequest req = groupHealthRequestRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        // ✅ Nếu đã APPROVED rồi thì không cho duyệt thêm
        if (req.getStatus() == GroupHealthRequest.RequestStatus.APPROVED) {
            throw new IllegalStateException("Request already APPROVED");
        }

        // Nếu là approve tổng thì bắt buộc hiện tại phải là PENDING
        if (finalApprove && req.getStatus() != GroupHealthRequest.RequestStatus.PENDING) {
            throw new IllegalStateException("Request must be PENDING to approve");
        }

        List<GroupAssignmentItem> items = Optional.ofNullable(requestBody.getAssignments())
                .orElse(Collections.emptyList());
        if (items.isEmpty()) {
            throw new IllegalArgumentException("assignments must not be empty");
        }

        // Nếu partIndex null (trong trường hợp nào đó) thì fallback = 1
        int effectivePartIndex = (partIndex != null ? partIndex : 1);

        List<GroupHealthAssignment> toSave = new ArrayList<>();

        for (GroupAssignmentItem it : items) {
            if (it.getDoctorId() == null || it.getShiftId() == null) {
                throw new IllegalArgumentException("doctorId/shiftId must not be null");
            }

            Doctor doctor = doctorRepository.findById(it.getDoctorId())
                    .orElseThrow(() -> new IllegalArgumentException("Doctor not found: " + it.getDoctorId()));
            DoctorShift shift = doctorShiftRepository.findById(it.getShiftId())
                    .orElseThrow(() -> new IllegalArgumentException("Shift not found: " + it.getShiftId()));

            if (shift.getStatus() != ShiftStatus.ACTIVE) {
                throw new IllegalArgumentException("Shift must be ACTIVE");
            }
            if (!Objects.equals(shift.getDoctor().getId(), doctor.getId())) {
                throw new IllegalArgumentException("Shift does not belong to the given doctor");
            }
            if (req.getPreferredDate() != null && shift.getDate() != null
                    && !shift.getDate().equals(req.getPreferredDate())) {
                throw new IllegalArgumentException("Shift date must equal request preferredDate");
            }

            GroupHealthAssignment a = GroupHealthAssignment.builder()
                    .request(req)
                    .specialty(doctor.getSpecialty())
                    .doctor(doctor)
                    .shift(shift)
                    .partIndex(effectivePartIndex)       // ✅ mỗi batch approve gán cùng partIndex
                    .capacityAllocated(1)
                    .note(requestBody.getNote())
                    .resultStatus(ResultStatus.NONE)
                    .build();
            toSave.add(a);
        }

        // Lưu assignments
        assignmentRepository.saveAll(toSave);
        // Flush để đảm bảo assignments đã được lưu vào database trước khi kiểm tra
        assignmentRepository.flush();

        // ✅ Chỉ set APPROVED nếu là approve tổng
        // Kiểm tra xem có phải đã approve tất cả các phần chưa
        // Reload request để đảm bảo có dữ liệu mới nhất
        GroupHealthRequest reloadedReq = groupHealthRequestRepository.findById(req.getId())
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));
        
        boolean allApproved = allPartsApproved(reloadedReq);
        log.info("Checking if all parts approved for request {}: {}", reloadedReq.getId(), allApproved);
        
        if (finalApprove || allApproved) {
            reloadedReq.setStatus(GroupHealthRequest.RequestStatus.APPROVED);
            groupHealthRequestRepository.save(reloadedReq);
            log.info("Request {} status set to APPROVED", reloadedReq.getId());
            // Update req để response có status đúng
            req.setStatus(GroupHealthRequest.RequestStatus.APPROVED);
        }

        // Notify
        try {
            if (finalApprove || allApproved) {
                notificationService.notifyUserRequestApproved(reloadedReq);
            }
            toSave.stream()
                    .map(a -> a.getDoctor().getId())
                    .distinct()
                    .forEach(doctorId -> notificationService.notifyDoctorAssigned(doctorId, reloadedReq));
        } catch (Exception ex) {
            log.warn("Notify failed: {}", ex.getMessage());
        }

        // ✅ Chuyển các shift đã được assign sang BOOKED (không cho đặt lịch thông thường nữa)
        Set<DoctorShift> usedShifts = toSave.stream()
                .map(GroupHealthAssignment::getShift)
                .collect(Collectors.toSet());

        for (DoctorShift shift : usedShifts) {
            shift.setStatus(ShiftStatus.BOOKED);
        }
        doctorShiftRepository.saveAll(usedShifts);

        // Build response
        List<GroupAssignmentView> views = toSave.stream()
                .map(a -> GroupAssignmentView.builder()
                        .assignmentId(a.getId())
                        .specialtyId(a.getSpecialty().getId())
                        .specialtyName(a.getSpecialty().getName())
                        .doctorId(a.getDoctor().getId())
                        .doctorName(a.getDoctor().getFullName())
                        .shiftId(a.getShift().getId())
                        .shiftDate(a.getShift().getDate())
                        .shiftType(a.getShift().getShift().name())
                        .capacityAllocated(a.getCapacityAllocated())
                        .note(a.getNote())
                        .partIndex(a.getPartIndex())
                        .build())
                .collect(Collectors.toList());

        return GroupApprovalSummaryResponse.builder()
                .requestId(req.getId())
                .status(req.getStatus().name())
                .groupName(req.getGroupName())
                .departments(req.getDepartments())
                .preferredDate(req.getPreferredDate())
                .assignments(views)
                .build();
    }

    // Kiểm tra xem tất cả các phần đã được phê duyệt chưa
    // Logic: Tính maxPartIndex từ số file part đã được tạo hoặc từ totalMembers
    // Chỉ set APPROVED khi maxPartIndex đã được approve và tất cả các partIndex từ 1 đến maxPartIndex đã có assignment
    private boolean allPartsApproved(GroupHealthRequest req) {
        // Lấy tất cả assignments liên quan đến request này
        List<GroupHealthAssignment> allAssignments = assignmentRepository.findByRequestId(req.getId());

        if (allAssignments.isEmpty()) {
            log.debug("No assignments found for request {}", req.getId());
            return false;
        }

        // Lấy danh sách các partIndex đã có assignment
        Set<Integer> assignedPartIndexes = allAssignments.stream()
                .map(GroupHealthAssignment::getPartIndex)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());

        if (assignedPartIndexes.isEmpty()) {
            log.debug("No partIndexes found in assignments for request {}", req.getId());
            return false;
        }
        
        log.debug("Assigned partIndexes for request {}: {}", req.getId(), assignedPartIndexes);

        // Tính maxPartIndex từ số file part đã được tạo hoặc từ totalMembers
        int maxPartIndex = 0;
        try {
            // Đọc file Excel để lấy totalMembers
            String rootPath = System.getProperty("user.dir");
            Path excelPath = Paths.get(rootPath, req.getExcelFilePath());
            List<GroupHealthMemberInfo> members = ExcelParser.parseMembers(excelPath.toString());
            int totalMembers = members.size();
            
            // Thử đếm số file part đã được tạo
            Path baseDir = excelPath.getParent();
            if (baseDir == null) {
                baseDir = Paths.get("uploads/group-health/" + req.getId());
            }
            
            // Đếm số file part: request-{id}-part-{n}.xlsx
            int maxPartFromFiles = 0;
            try {
                if (Files.exists(baseDir)) {
                    try (var stream = Files.list(baseDir)) {
                        maxPartFromFiles = stream
                                .filter(Files::isRegularFile)
                                .map(Path::getFileName)
                                .map(Path::toString)
                                .filter(name -> name.startsWith("request-" + req.getId() + "-part-") && name.endsWith(".xlsx"))
                                .mapToInt(name -> {
                                    // Extract part number from filename: request-{id}-part-{n}.xlsx
                                    try {
                                        String partStr = name.substring(
                                                ("request-" + req.getId() + "-part-").length(),
                                                name.length() - ".xlsx".length()
                                        );
                                        return Integer.parseInt(partStr);
                                    } catch (Exception e) {
                                        return 0;
                                    }
                                })
                                .max()
                                .orElse(0);
                    }
                }
            } catch (Exception e) {
                log.debug("Could not count part files: {}", e.getMessage());
            }
            
            // Nếu có file parts, sử dụng số parts từ files
            if (maxPartFromFiles > 0) {
                maxPartIndex = maxPartFromFiles;
                log.debug("MaxPartIndex from files for request {}: {}", req.getId(), maxPartIndex);
            } else {
                // Nếu không có file parts, tính từ totalMembers với maxPerFile = 20 (mặc định)
                // Nếu <= 20 members, chỉ cần 1 part
                if (totalMembers <= 20) {
                    // Trường hợp <= 20 members: chỉ cần partIndex = 1
                    boolean result = assignedPartIndexes.contains(1) && assignedPartIndexes.size() == 1;
                    log.debug("Request {} has {} members (<=20), checking if only part 1 is assigned: {}", req.getId(), totalMembers, result);
                    return result;
                }
                // Trường hợp > 20 members: tính số parts cần thiết với maxPerFile = 20
                maxPartIndex = (int) Math.ceil((double) totalMembers / 20);
                log.debug("MaxPartIndex calculated from totalMembers {} for request {}: {}", totalMembers, req.getId(), maxPartIndex);
            }
        } catch (Exception e) {
            log.warn("Failed to read Excel file or count part files to calculate maxPartIndex: {}", e.getMessage());
            // Fallback: sử dụng maxPartIndex từ assignments hiện có
            // Nhưng không thể xác định được chính xác, nên return false để an toàn
            maxPartIndex = assignedPartIndexes.stream().mapToInt(Integer::intValue).max().orElse(0);
            // Nếu chỉ có partIndex = 1, có thể là <= 20 members, nhưng không chắc chắn
            if (maxPartIndex == 1 && assignedPartIndexes.size() == 1) {
                // Không chắc chắn, nên return false để an toàn
                return false;
            }
        }
        
        if (maxPartIndex <= 0) {
            log.warn("MaxPartIndex is 0 or negative for request {}", req.getId());
            return false;
        }

        // Kiểm tra xem maxPartIndex đã có assignment chưa (quan trọng nhất)
        if (!assignedPartIndexes.contains(maxPartIndex)) {
            log.debug("MaxPartIndex {} not found in assigned partIndexes {} for request {}", maxPartIndex, assignedPartIndexes, req.getId());
            return false; // maxPartIndex chưa được approve
        }

        // Kiểm tra xem tất cả các partIndex từ 1 đến maxPartIndex đã có assignment chưa
        for (int i = 1; i <= maxPartIndex; i++) {
            if (!assignedPartIndexes.contains(i)) {
                log.debug("Missing partIndex {} in assigned partIndexes {} for request {} (maxPartIndex: {})", i, assignedPartIndexes, req.getId(), maxPartIndex);
                return false; // Còn thiếu partIndex i
            }
        }

        log.info("All parts approved for request {}: maxPartIndex={}, assignedPartIndexes={}", req.getId(), maxPartIndex, assignedPartIndexes);
        return true; // Tất cả các partIndex từ 1 đến maxPartIndex đã có assignment, và maxPartIndex đã được approve
    }


    // 🆕 TỪ CHỐI YÊU CẦU
    @Override
    @Transactional
    public GroupApprovalSummaryResponse reject(Long requestId, String reason) {
        GroupHealthRequest req = groupHealthRequestRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        if (req.getStatus() != GroupHealthRequest.RequestStatus.PENDING)
            throw new IllegalStateException("Only PENDING requests can be rejected");

        req.setStatus(GroupHealthRequest.RequestStatus.REJECTED);
        groupHealthRequestRepository.save(req);

        try {
            notificationService.notifyUserRequestRejected(req, reason);
        } catch (Exception e) {
            log.warn("Notify failed: {}", e.getMessage());
        }

        return GroupApprovalSummaryResponse.builder()
                .requestId(req.getId())
                .status(req.getStatus().name())
                .groupName(req.getGroupName())
                .departments(req.getDepartments())
                .preferredDate(req.getPreferredDate())
                .assignments(Collections.emptyList())
                .build();
    }

    @Transactional
    public GroupApprovalSummaryResponse approveResultsAndSendToCustomer(Long requestId) throws Exception {
        GroupHealthRequest req = groupHealthRequestRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        List<GroupHealthAssignment> assignments =
                assignmentRepository.findByRequestId(requestId);

        // Lọc những assignment đã được upload (bác sĩ đã upload file)
        List<GroupHealthAssignment> uploaded = assignments.stream()
                .filter(a -> a.getResultStatus() == ResultStatus.UPLOADED || 
                            a.getResultStatus() == ResultStatus.APPROVED)
                .collect(Collectors.toList());

        if (uploaded.isEmpty()) {
            throw new IllegalStateException("Chưa có kết quả nào được bác sĩ upload");
        }

        // Kiểm tra xem tất cả assignments đã được upload chưa
        boolean allUploaded = assignments.stream()
                .allMatch(a -> a.getResultStatus() == ResultStatus.UPLOADED || 
                              a.getResultStatus() == ResultStatus.APPROVED);

        if (!allUploaded) {
            throw new IllegalStateException("Chưa tất cả bác sĩ upload kết quả");
        }

        // ✅ Duyệt từng assignment (chuyển từ UPLOADED sang APPROVED)
        for (GroupHealthAssignment a : uploaded) {
            if (a.getResultStatus() == ResultStatus.UPLOADED) {
                a.setResultStatus(ResultStatus.APPROVED);
            }
        }
        assignmentRepository.saveAll(uploaded);

        // ✅ Zip toàn bộ file result từ tất cả assignments
        File zipFile = createResultsZip(req, uploaded);
        Path zipPath = zipFile.toPath();

        // ✅ Đánh dấu request hoàn thành
        req.setStatus(GroupHealthRequest.RequestStatus.COMPLETED);
        groupHealthRequestRepository.save(req);

        // ✅ Gửi mail cho khách với file zip đã tạo
        notificationService.notifyUserResultsSent(req, zipPath.toString());
        notificationService.notifyMentorResultsApproved(req);

        // Ở đây mình không cần trả assignments chi tiết nữa, có thể trả list rỗng
        return GroupApprovalSummaryResponse.builder()
                .requestId(req.getId())
                .status(req.getStatus().name())
                .groupName(req.getGroupName())
                .departments(req.getDepartments())
                .preferredDate(req.getPreferredDate())
                .assignments(Collections.emptyList())
                .build();
    }

    private File createResultsZip(GroupHealthRequest req,
                                  List<GroupHealthAssignment> uploaded) throws Exception {
        // Lấy base directory từ excel file path
        String rootPath = System.getProperty("user.dir");
        Path excelPath = Paths.get(rootPath, req.getExcelFilePath());
        Path baseDir = excelPath.getParent();
        
        if (baseDir == null) {
            baseDir = Paths.get("uploads", "group-health", String.valueOf(req.getId()));
        }
        Files.createDirectories(baseDir);

        Path zipPath = baseDir.resolve("group-" + req.getId() + "-final-results.zip");
        FileUtils.deleteQuietly(zipPath.toFile());

        // Sử dụng Set để tránh trùng lặp file (nhiều assignments có thể cùng một file)
        Set<String> addedFiles = new HashSet<>();
        
        try (ZipOutputStream zos = new ZipOutputStream(Files.newOutputStream(zipPath))) {
            for (GroupHealthAssignment a : uploaded) {
                String resultPath = a.getResultFilePath();
                if (resultPath == null || resultPath.isBlank()) {
                    log.warn("Assignment {} has no result file path", a.getId());
                    continue;
                }

                // Chuyển relative path thành absolute path nếu cần
                Path filePath;
                if (Paths.get(resultPath).isAbsolute()) {
                    filePath = Paths.get(resultPath);
                } else {
                    filePath = Paths.get(rootPath, resultPath);
                }
                
                if (!Files.exists(filePath)) {
                    log.warn("Result file does not exist: {}", filePath);
                    continue;
                }

                // Tránh thêm file trùng lặp
                String fileKey = filePath.toString();
                if (addedFiles.contains(fileKey)) {
                    log.debug("Skipping duplicate file: {}", filePath.getFileName());
                    continue;
                }
                addedFiles.add(fileKey);

                // Tạo tên file trong zip với thông tin rõ ràng hơn
                String zipEntryName = filePath.getFileName().toString();
                // Nếu có partIndex, thêm vào tên file để dễ phân biệt
                if (a.getPartIndex() != null) {
                    String baseName = zipEntryName.replaceFirst("[.][^.]+$", ""); // Remove extension
                    String extension = zipEntryName.substring(zipEntryName.lastIndexOf('.'));
                    zipEntryName = baseName + "-part" + a.getPartIndex() + extension;
                }

                ZipEntry entry = new ZipEntry(zipEntryName);
                zos.putNextEntry(entry);
                Files.copy(filePath, zos);
                zos.closeEntry();
                
                log.info("Added file to zip: {} -> {}", filePath.getFileName(), zipEntryName);
            }
        }

        log.info("Created zip file with {} unique files: {}", addedFiles.size(), zipPath);
        return zipPath.toFile();
    }


    @Override
    @Transactional
    public GroupApprovalSummaryResponse getRequestDetails(Long requestId) {
        GroupHealthRequest req = groupHealthRequestRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        List<GroupHealthAssignment> assignments = assignmentRepository.findByRequestId(requestId);

        List<GroupAssignmentView> views = assignments.stream()
                .map(a -> GroupAssignmentView.builder()
                        .assignmentId(a.getId())
                        .specialtyId(a.getSpecialty().getId())
                        .specialtyName(a.getSpecialty().getName())
                        .doctorId(a.getDoctor().getId())
                        .doctorName(a.getDoctor().getFullName())
                        .shiftId(a.getShift().getId())
                        .shiftDate(a.getShift().getDate())
                        .shiftType(a.getShift().getShift().name())
                        .capacityAllocated(a.getCapacityAllocated())
                        .note(a.getNote())
                        .resultStatus(a.getResultStatus() != null ? a.getResultStatus().name() : "NONE")
                        .partIndex(a.getPartIndex())
                        .isCompleted(a.getIsCompleted() != null ? a.getIsCompleted() : false)
                        .build())
                .collect(Collectors.toList());

        return GroupApprovalSummaryResponse.builder()
                .requestId(req.getId())
                .status(req.getStatus().name())
                .groupName(req.getGroupName())
                .phoneNumber(req.getPhoneNumber())
                .departments(req.getDepartments())
                .preferredDate(req.getPreferredDate())
                .assignments(views)
                .build();
    }

    


    /**
     * Tự động split file Excel và tạo file riêng cho từng bác sĩ được assign
     * Logic:
     * - Nếu > 20 bệnh nhân và có nhiều hơn 1 bác sĩ cho 1 specialty → split (chia đều)
     * - Nếu ≤ 20 bệnh nhân hoặc chỉ có 1 bác sĩ cho 1 specialty → không split (bác sĩ download file gốc)
     * - File được lưu với format: request-{requestId}-doctor-{doctorId}-specialty-{specialtyId}.xlsx
     */
    private void splitAndAssignExcelFiles(GroupHealthRequest request, List<GroupHealthAssignment> assignments) throws Exception {
        // 1. Đọc file Excel gốc
        String rootPath = System.getProperty("user.dir");
        Path excelPath = Paths.get(rootPath, request.getExcelFilePath());
        List<GroupHealthMemberInfo> allMembers = ExcelParser.parseMembers(excelPath.toString());

        if (allMembers.isEmpty()) {
            log.warn("No members found in Excel file for request {}", request.getId());
            return;
        }

        int totalMembers = allMembers.size();

        // 2. Lấy danh sách specialty names
        List<String> specialtyNames = Arrays.stream(
                        Optional.ofNullable(request.getDepartments()).orElse("")
                                .split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toList());

        // 3. Tạo thư mục output
        Path baseDir = excelPath.getParent();
        if (baseDir == null) {
            baseDir = Paths.get("uploads/group-health/" + request.getId());
        }
        Files.createDirectories(baseDir);

        // 4. Group assignments by specialty
        Map<Long, List<GroupHealthAssignment>> assignmentsBySpecialty = assignments.stream()
                .collect(Collectors.groupingBy(a -> a.getSpecialty().getId()));

        // 5. Với mỗi specialty, quyết định có split hay không
        for (Map.Entry<Long, List<GroupHealthAssignment>> entry : assignmentsBySpecialty.entrySet()) {
            Long specialtyId = entry.getKey();
            List<GroupHealthAssignment> specialtyAssignments = entry.getValue();
            String specialtyName = specialtyAssignments.get(0).getSpecialty().getName();
            int numDoctors = specialtyAssignments.size();

            // Quyết định split:
            // - Split nếu: totalMembers > 20 VÀ numDoctors > 1
            // - Không split nếu: totalMembers <= 20 HOẶC numDoctors == 1
            boolean shouldSplit = totalMembers > 20 && numDoctors > 1;

            if (shouldSplit) {
                // Split: chia đều số lượng bệnh nhân cho các bác sĩ
                int membersPerDoctor = (int) Math.ceil((double) totalMembers / numDoctors);

                for (int i = 0; i < specialtyAssignments.size(); i++) {
                    GroupHealthAssignment assignment = specialtyAssignments.get(i);
                    int start = i * membersPerDoctor;
                    int end = Math.min(start + membersPerDoctor, totalMembers);

                    if (start >= totalMembers) {
                        break; // Không còn bệnh nhân nào
                    }

                    List<GroupHealthMemberInfo> doctorMembers = allMembers.subList(start, end);

                    // Tạo file Excel cho bác sĩ này
                    String filename = String.format("request-%d-doctor-%d-specialty-%d.xlsx",
                            request.getId(), assignment.getDoctor().getId(), specialtyId);
                    Path doctorFile = baseDir.resolve(filename);

                    writeDoctorExcelFile(doctorMembers, doctorFile.toString(), specialtyNames);

                    log.info("✅ Split: Created Excel file for doctor {} (specialty {}): {} members",
                            assignment.getDoctor().getId(), specialtyName, doctorMembers.size());
                }
            } else {
                // Không split: bác sĩ sẽ download file gốc
                log.info("ℹ️ No split needed for specialty {}: {} members, {} doctor(s). Doctors will download original file.",
                        specialtyName, totalMembers, numDoctors);
            }
        }
    }

    /**
     * Tạo file Excel cho bác sĩ với các cột: Name, Email, Phone, Result - {specialty}, Note - {specialty}
     */
    private void writeDoctorExcelFile(List<GroupHealthMemberInfo> members,
                                      String outputPath,
                                      List<String> allSpecialtyNames) throws Exception {
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Members");
            int rowNum = 0;

            // Header row
            Row headerRow = sheet.createRow(rowNum++);
            int col = 0;
            headerRow.createCell(col++).setCellValue("Name");
            headerRow.createCell(col++).setCellValue("Email");
            headerRow.createCell(col++).setCellValue("Phone");

            // Thêm cột Result và Note cho tất cả specialties
            for (String specialtyName : allSpecialtyNames) {
                headerRow.createCell(col++).setCellValue("Result - " + specialtyName);
                headerRow.createCell(col++).setCellValue("Note - " + specialtyName);
            }

            // Data rows
            for (GroupHealthMemberInfo member : members) {
                Row row = sheet.createRow(rowNum++);
                col = 0;

                row.createCell(col++).setCellValue(Objects.toString(member.getName(), ""));
                row.createCell(col++).setCellValue(Objects.toString(member.getEmail(), ""));
                row.createCell(col++).setCellValue(Objects.toString(member.getPhone(), ""));

                // Để trống các cột Result/Note - bác sĩ sẽ điền sau
                for (int i = 0; i < allSpecialtyNames.size(); i++) {
                    row.createCell(col++).setBlank(); // Result
                    row.createCell(col++).setBlank(); // Note
                }
            }

            // Auto-size columns
            for (int i = 0; i < col; i++) {
                sheet.autoSizeColumn(i);
            }

            try (FileOutputStream fos = new FileOutputStream(outputPath)) {
                wb.write(fos);
            }
        }
    }

    // ===================== LISTING (đã fix enum + createdAt) =====================
    @Override
    public List<GroupHealthSummaryResponse> getAllRequests(String status, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<GroupHealthRequest> requests;

        if (status != null && !status.isBlank()) {
            GroupHealthRequest.RequestStatus st =
                    GroupHealthRequest.RequestStatus.valueOf(status.trim().toUpperCase());
            requests = groupHealthRequestRepository.findByStatus(st, pageable);
        } else {
            requests = groupHealthRequestRepository.findAll(pageable);
        }

        return requests.getContent()
                .stream()
                .map(this::toSummary)
                .toList();
    }

    private GroupHealthSummaryResponse toSummary(GroupHealthRequest req) {
        return GroupHealthSummaryResponse.builder()
                .id(req.getId())
                .groupName(req.getGroupName())
                .phoneNumber(req.getPhoneNumber())
                .preferredDate(req.getPreferredDate())
                .status(req.getStatus().name())
                .createdAt(req.getCreatedAt())
                .build();
    }

}
