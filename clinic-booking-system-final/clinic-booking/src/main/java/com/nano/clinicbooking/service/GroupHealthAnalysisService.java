package com.nano.clinicbooking.service;

import com.nano.clinicbooking.dto.response.GroupHealthAnalysisResponse;
import java.io.IOException;

public interface GroupHealthAnalysisService {
    GroupHealthAnalysisResponse analyze(Long requestId) throws IOException;
}
