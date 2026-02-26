package com.nano.clinicbooking.dto.request.groupheath;
import lombok.*;
import java.util.List;


@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class GroupApproveRequest {
    private Integer partIndex;
    private Boolean finalizeRequest; // true nếu đây là phần cuối cùng

    private List<GroupAssignmentItem> assignments;
    private String note;
}