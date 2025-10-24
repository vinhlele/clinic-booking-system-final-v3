package com.nano.clinicbooking.service.login;

import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.Map;

@Service  // ✅ Quan trọng: thêm annotation này
@RequiredArgsConstructor
public class FacebookOAuth2UserService implements OAuth2UserService<OAuth2UserRequest, OAuth2User> {

    private final DefaultOAuth2UserService delegate = new DefaultOAuth2UserService();
    private final UserRepository userRepository;

    @Override
    @Transactional
    public OAuth2User loadUser(OAuth2UserRequest req) throws OAuth2AuthenticationException {
        OAuth2User oAuth2User = delegate.loadUser(req);

        // Chỉ xử lý khi provider là "facebook"
        if (!"facebook".equalsIgnoreCase(req.getClientRegistration().getRegistrationId())) {
            return oAuth2User;
        }

        Map<String, Object> attrs = oAuth2User.getAttributes();
        String email = (String) attrs.get("email");
        String name  = (String) attrs.get("name");

        if (email == null || email.isBlank()) {
            throw new IllegalStateException("Facebook account has no email");
        }
        if (name == null || name.isBlank()) {
            name = email;
        }

        // Upsert theo email (giống Google)
        var user = userRepository.findByEmail(email).orElseGet(() -> {
            var u = new User();
            u.setEmail(email);
            u.setPassword("FACEBOOK_LOGIN"); // password ẩn để tránh null
            u.setUserType("Patient");
            u.setIsEnable(true);
            return u;
        });

        user.setFullName(name);
        userRepository.saveAndFlush(user);

        return new DefaultOAuth2User(
                Collections.singleton(new SimpleGrantedAuthority("ROLE_USER")),
                oAuth2User.getAttributes(),
                "id"
        );
    }
}
