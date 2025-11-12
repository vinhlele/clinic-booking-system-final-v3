package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.request.groupheath.GroupApproveRequest;
import com.nano.clinicbooking.dto.response.groupheath.GroupApprovalSummaryResponse;

public interface GroupHealthApprovalService {
    GroupApprovalSummaryResponse approve(Long requestId, GroupApproveRequest requestBody);

    GroupApprovalSummaryResponse reject(Long requestId, String reason);
    GroupApprovalSummaryResponse approveResultsAndSendToCustomer(Long requestId) throws Exception;
}
