package com.nano.clinicbooking.dto.response.groupheath;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class GroupHealthMemberInfo {
    private String name;
    private String email;
    private String phone;
    private Integer birthYear; // Năm sinh (ví dụ: 1990)
    private String gender; // Giới tính (MALE, FEMALE, OTHER, hoặc Nam, Nữ, Khác)
}
