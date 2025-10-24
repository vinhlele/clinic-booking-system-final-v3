package com.nano.clinicbooking.service.login;

import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import jakarta.transaction.Transactional;
import jakarta.validation.constraints.NotBlank;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
public class GoogleLoginService {
    private final UserRepository userRepository;
    public GoogleLoginService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }
    // record để chứa thông tin user từ Google
    public record GoogleUser(String email, String fullName) {}

    // ✅ Bước 1: (giả lập) xác thực token Google và lấy thông tin người dùng
    public GoogleUser verifyIdTokenAndExtract(@NotBlank String idToken) {
        // TODO: Verify thật bằng GoogleIdTokenVerifier (khi lên PROD)
        // DEV: nếu idToken = "dev-ok" thì giả lập 1 user
        if (!"dev-ok".equals(idToken)) {
            throw new IllegalArgumentException("Invalid or expired Google ID token");
        }
        return new GoogleUser("dev.user@example.com", "Dev User");
    }
    // ✅ Bước 2: xử lý login với Google (tạo user nếu chưa có)
    @Transactional
    public String loginWithGoogle(String email, String fullName) {
        Optional<User> optional = userRepository.findByEmail(email);

        User user = optional.orElseGet(() -> {
            User u = new User();
            u.setEmail(email);
            u.setPassword("GOOGLE_LOGIN"); // tránh null
            u.setUserType("Patient");
            u.setIsEnable(true);
            return u;
        });

        user.setFullName((fullName == null || fullName.isBlank()) ? email : fullName);
        userRepository.save(user);

        // TODO: thay bằng JwtService.generate(...) khi bạn có JwtService thật
        return "FAKE-JWT-FOR-DEV-" + user.getEmail();
    }
}
