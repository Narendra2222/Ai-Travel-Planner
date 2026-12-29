package com.voyageai.travel.config;

import com.voyageai.travel.entity.Role;
import com.voyageai.travel.repository.RoleRepository;
import com.voyageai.travel.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Promotes an already-registered user matching ADMIN_EMAIL (app.admin.email) to ROLE_ADMIN.
 * Disabled by default; requires explicit opt-in via app.admin.promote-enabled=true (ADMIN_PROMOTE_ENABLED=true).
 * No email or password is hardcoded in source control.
 */
@Component
@ConditionalOnProperty(name = "app.admin.promote-enabled", havingValue = "true")
public class AdminPromotionRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminPromotionRunner.class);

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final String adminEmail;

    public AdminPromotionRunner(
            UserRepository userRepository,
            RoleRepository roleRepository,
            @Value("${app.admin.email:}") String adminEmail
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.adminEmail = adminEmail != null ? adminEmail.trim().toLowerCase() : "";
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (adminEmail.isEmpty()) {
            return;
        }
        userRepository.findByEmail(adminEmail).ifPresent(user -> {
            if (!"ROLE_ADMIN".equalsIgnoreCase(user.getRole().getName())) {
                Role adminRole = roleRepository.findByName("ROLE_ADMIN").orElse(null);
                if (adminRole != null) {
                    user.setRole(adminRole);
                    userRepository.save(user);
                    log.info("Promoted configured admin account to ROLE_ADMIN.");
                }
            }
        });
    }
}
