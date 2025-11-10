package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.request.GroupApproveRequest;
import com.nano.clinicbooking.dto.response.GroupApprovalSummaryResponse;

public interface GroupHealthApprovalService {
    GroupApprovalSummaryResponse approve(Long requestId, GroupApproveRequest requestBody);
}
