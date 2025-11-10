package com.nano.clinicbooking.controller;


import com.nano.clinicbooking.dto.request.CapacitySplitRequest;
import com.nano.clinicbooking.dto.request.GroupApproveRequest;
import com.nano.clinicbooking.dto.response.CapacitySplitResponse;
import com.nano.clinicbooking.dto.response.GroupApprovalSummaryResponse;
import com.nano.clinicbooking.service.grouphealth.GroupHealthApprovalService;
import com.nano.clinicbooking.service.grouphealth.SplitExcelService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;


@RestController
@RequestMapping("/api/admin/group-health")
@RequiredArgsConstructor
public class GroupHealthAdminController {


    private final GroupHealthApprovalService approvalService;
    private final SplitExcelService splitService;

    @PostMapping("/{id}/approve")
    public ResponseEntity<GroupApprovalSummaryResponse> approve(
            @PathVariable Long id,
            @RequestBody GroupApproveRequest body) {
        return ResponseEntity.ok(approvalService.approve(id, body));
    }

    @PostMapping("/{id}/split")
    public ResponseEntity<CapacitySplitResponse> splitExcel(
            @PathVariable Long id,
            @RequestBody CapacitySplitRequest body
    ) throws Exception {
        int cap = (body.getMaxPerFile() != null && body.getMaxPerFile() > 0) ? body.getMaxPerFile() : 20;
        List<String> order = (body.getShiftOrder() != null && !body.getShiftOrder().isEmpty())
                ? body.getShiftOrder()
                : List.of("MORNING", "AFTERNOON", "EVENING");

        CapacitySplitResponse res = splitService.splitAndSuggest(id, cap, order);
        return ResponseEntity.ok(res);
    }

}