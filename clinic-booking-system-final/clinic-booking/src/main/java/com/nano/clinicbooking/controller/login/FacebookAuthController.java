package com.nano.clinicbooking.controller.login;
import com.nano.clinicbooking.dto.response.ApiResponse;
import com.nano.clinicbooking.service.login.FacebookLoginService;
import com.nano.clinicbooking.utils.UrlMapping;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
@RestController
@RequestMapping(UrlMapping.API + "/auth/facebook")
public class FacebookAuthController {

    private final FacebookLoginService facebookLoginService;

    public FacebookAuthController(FacebookLoginService facebookLoginService) {
        this.facebookLoginService = facebookLoginService;
    }

    public static class FacebookLoginRequest {
        @NotBlank
        public String accessToken; // Access Token từ Facebook SDK phía FE
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse> login(@RequestBody FacebookLoginRequest request) {
        try {
            System.out.println(">>> API hit /api/v1/auth/facebook/login");
            System.out.println(">>> accessToken = " + request.accessToken);

            // 1) VERIFY Facebook Access Token tại backend + lấy profile
            var fu = facebookLoginService.verifyAccessTokenAndExtract(request.accessToken);

            // 2) Tạo token cục bộ (JWT) và trả về (tái sử dụng logic giống Google)
            String token = facebookLoginService.loginWithFacebook(fu.email(), fu.fullName());

            return ResponseEntity.ok(
                    new ApiResponse("Login with Facebook success",
                            Map.of("email", fu.email(), "fullName", fu.fullName(), "token", token))
            );
        } catch (Exception e) {
            return ResponseEntity.internalServerError()
                    .body(new ApiResponse("Error: " + e.getMessage(), null));
        }
    }
}
