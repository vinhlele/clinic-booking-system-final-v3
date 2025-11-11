package com.nano.clinicbooking.model.groupheath;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity
@Table(name = "group_health_request")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupHealthRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String groupName;

    private String phoneNumber;

    private String departments; // VD: "Khoa Nội, Khoa Mắt"

    private LocalDate preferredDate;

    private String excelFilePath;

    @Enumerated(EnumType.STRING)
    private RequestStatus status;

    public enum RequestStatus {
        PENDING, APPROVED, REJECTED, COMPLETED
    }
}
