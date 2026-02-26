package com.nano.clinicbooking.dto.response.groupheath;

import lombok.*;
import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupAssignmentView {
    private Long assignmentId;
    private Long specialtyId;
    private String specialtyName;
    private Long doctorId;
    private String doctorName;
    private Long shiftId;
    private LocalDate shiftDate;
    private String shiftType;
    private Integer capacityAllocated; // luôn = 1 cho group health
    private String note;
    private String resultStatus; // NONE, UPLOADED, APPROVED, REJECTED

    // 🆕 nhóm/part mà assignment này thuộc về
    private Integer partIndex;
    
    // Bác sĩ đã đánh dấu hoàn tất (không thể upload nữa)
    private Boolean isCompleted;
}
