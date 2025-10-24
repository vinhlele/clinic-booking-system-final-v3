package com.nano.clinicbooking.service.login;

import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import jakarta.transaction.Transactional;
import jakarta.validation.constraints.NotBlank;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
public class FacebookLoginService {

    private final UserRepository userRepository;

    public FacebookLoginService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    // record để chứa thông tin user từ Facebook
    public record FacebookUser(String email, String fullName) {}

    //  Bước 1: (giả lập) xác thực Facebook access token và lấy thông tin người dùng
    public FacebookUser verifyAccessTokenAndExtract(@NotBlank String accessToken) {
        // TODO: Verify thật qua Facebook Graph API (debug_token + /me?fields=id,name,email) khi lên PROD
        // DEV: nếu accessToken = "fb-dev-ok" thì giả lập 1 user
        if (!"fb-dev-ok".equals(accessToken)) {
            throw new IllegalArgumentException("Invalid or expired Facebook access token");
        }
        return new FacebookUser("fb.dev.user@example.com", "FB Dev User");
    }

    //  Bước 2: xử lý login với Facebook (tạo user nếu chưa có)
    @Transactional
    public String loginWithFacebook(String email, String fullName) {
        Optional<User> optional = userRepository.findByEmail(email);

        User user = optional.orElseGet(() -> {
            User u = new User();
            u.setEmail(email);
            u.setPassword("FACEBOOK_LOGIN"); // tránh null
            u.setUserType("Patient");
            u.setIsEnable(true);
            return u;
        });

        user.setFullName((fullName == null || fullName.isBlank()) ? email : fullName);
        userRepository.save(user);

        // TODO: thay bằng JwtService.generate(...) khi bạn có JwtService thật
        return "FAKE-JWT-FB-DEV-" + user.getEmail();
    }
}
