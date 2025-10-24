package com.nano.clinicbooking.controller.login;

import com.nano.clinicbooking.dto.response.ApiResponse;
import com.nano.clinicbooking.service.login.GoogleLoginService;
import com.nano.clinicbooking.utils.UrlMapping;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping(UrlMapping.API + "/auth/google")
public class GoogleAuthController {
    private final GoogleLoginService googleLoginService;

    public GoogleAuthController(GoogleLoginService googleLoginService) {
        this.googleLoginService = googleLoginService;
    }
    public record Body(String idToken) {}
    public static class GoogleLoginRequest {
        @NotBlank
        public String idToken;
    }
    // Frontend gửi email + fullName sau khi đã VERIFY Google ID token ở backend
    @PostMapping("/login")
    public ResponseEntity<ApiResponse> login(@RequestBody GoogleLoginRequest request) {
        try {
            // 1) VERIFY Google ID token ở backend
            System.out.println(">>> API hit /api/v1/auth/google/login");
            System.out.println(">>> idToken = " + request.idToken);
            var gu = googleLoginService.verifyIdTokenAndExtract(request.idToken);

            // 2) Tạo token cục bộ của hệ thống (JWT) và trả về
            String token = googleLoginService.loginWithGoogle(gu.email(), gu.fullName());

            return ResponseEntity.ok(
                    new ApiResponse("Login with Google success",
                            Map.of("email", gu.email(), "fullName", gu.fullName(), "token", token))
            );
        } catch (Exception e) {
            return ResponseEntity.internalServerError()
                    .body(new ApiResponse("Error: " + e.getMessage(), null));
        }
    }
}
