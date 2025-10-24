package com.nano.clinicbooking.security;

import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;

@Service
@RequiredArgsConstructor
public class CustomOidcUserService extends OidcUserService {

    private final UserRepository userRepository;

    @Override
    @Transactional
    public OidcUser loadUser(OidcUserRequest req) {
        OidcUser oidcUser = super.loadUser(req);

        String email = oidcUser.getEmail(); // hoặc: (String) oidcUser.getAttributes().get("email")
        if (email == null || email.isBlank()) {
            throw new IllegalStateException("Google account has no email");
        }

        String fullName = oidcUser.getFullName();
        if (fullName == null || fullName.isBlank()) {
            String given  = oidcUser.getGivenName() == null ? "" : oidcUser.getGivenName();
            String family = oidcUser.getFamilyName() == null ? "" : oidcUser.getFamilyName();
            fullName = (given + " " + family).trim();
            if (fullName.isBlank()) fullName = email;
        }

        // upsert theo email
        User user = userRepository.findByEmail(email).orElseGet(() -> {
            User u = new User();
            u.setEmail(email);
            u.setPassword("GOOGLE_LOGIN");
            u.setUserType("Patient");
            u.setIsEnable(true);
            return u;
        });
        user.setFullName(fullName);
        userRepository.saveAndFlush(user);

        // trả về principal OIDC
        return new DefaultOidcUser(
                Collections.singleton(new SimpleGrantedAuthority("ROLE_USER")),
                oidcUser.getIdToken(),
                oidcUser.getUserInfo(),
                "sub"
        );
    }
}
