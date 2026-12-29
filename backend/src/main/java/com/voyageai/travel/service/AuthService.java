package com.voyageai.travel.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.voyageai.travel.common.ConflictException;
import com.voyageai.travel.dto.AuthResponse;
import com.voyageai.travel.dto.LoginRequest;
import com.voyageai.travel.dto.RegisterRequest;
import com.voyageai.travel.dto.UserDto;
import com.voyageai.travel.entity.Role;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.RoleRepository;
import com.voyageai.travel.repository.UserRepository;
import com.voyageai.travel.security.JwtService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final RestClient httpClient;

    @Value("${app.google.client-id:}")
    private String googleClientId = "";

    @Value("${app.mail.resend-api-key:}")
    private String resendApiKey = "";

    @Value("${app.mail.from:}")
    private String mailFrom = "";

    @Value("${app.frontend.url:http://localhost:5173}")
    private String frontendUrl = "http://localhost:5173";

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuthenticationManager authenticationManager
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.authenticationManager = authenticationManager;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(8));
        this.httpClient = RestClient.builder().requestFactory(factory).build();
    }

    public Map<String, Object> getPublicAuthConfig() {
        String gid = googleClientId != null ? googleClientId.trim() : "";
        boolean googleEnabled = !gid.isEmpty();
        boolean resetEmailEnabled = isEmailConfigured();
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("googleEnabled", googleEnabled);
        res.put("googleClientId", googleEnabled ? gid : null);
        res.put("passwordResetEmailEnabled", resetEmailEnabled);
        return res;
    }

    public boolean isEmailConfigured() {
        return resendApiKey != null && !resendApiKey.isBlank()
                && mailFrom != null && !mailFrom.isBlank();
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ConflictException("An account with this email already exists.");
        }

        // Public registration always creates a standard user account.
        // Admin promotion must be performed explicitly by an operator (never via unverified signup).
        Role assignedRole = roleRepository.findByName("ROLE_USER")
                .orElseThrow(() -> new IllegalStateException("Role ROLE_USER is missing in database."));

        User user = new User();
        user.setRole(assignedRole);
        user.setFullName(req.name().trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setHomeCity(req.homeCity() == null ? null : req.homeCity().trim());
        user.setPhone(req.phone() == null ? null : req.phone().trim());
        user.setPreferredCurrency("INR");
        user.setActive(true);

        User saved = userRepository.save(user);
        String token = jwtService.generateToken(saved);
        return AuthResponse.bearer(token, UserDto.from(saved));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(normalizedEmail, req.password())
        );

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("User account not found."));
        String token = jwtService.generateToken(user);
        return AuthResponse.bearer(token, UserDto.from(user));
    }

    @Transactional
    public AuthResponse loginWithGoogle(String idToken) {
        String configuredId = googleClientId != null ? googleClientId.trim() : "";
        if (configuredId.isEmpty()) {
            throw new IllegalStateException("Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID on the server to enable it.");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new BadCredentialsException("Missing Google sign-in token.");
        }

        JsonNode info;
        try {
            info = httpClient.get()
                    .uri("https://oauth2.googleapis.com/tokeninfo?id_token={tok}", idToken.trim())
                    .retrieve()
                    .body(JsonNode.class);
        } catch (Exception ex) {
            throw new BadCredentialsException("Invalid or expired Google sign-in token.");
        }

        if (info == null) {
            throw new BadCredentialsException("Could not verify Google sign-in token.");
        }
        String aud = info.path("aud").asText("");
        String iss = info.path("iss").asText("");
        boolean verified = "true".equalsIgnoreCase(info.path("email_verified").asText("false"));
        String email = info.path("email").asText("").trim().toLowerCase();
        long expEpochSec = info.path("exp").asLong(0);

        if (!configuredId.equals(aud)
                || !("accounts.google.com".equals(iss) || "https://accounts.google.com".equals(iss))
                || !verified
                || email.isBlank()
                || expEpochSec <= System.currentTimeMillis() / 1000L) {
            throw new BadCredentialsException("Google account verification failed.");
        }

        String displayName = info.path("name").asText("").trim();
        if (displayName.isBlank()) {
            int at = email.indexOf('@');
            displayName = at > 0 ? email.substring(0, at) : "Traveler";
        }
        if (displayName.length() > 100) displayName = displayName.substring(0, 100);

        final String finalName = displayName;
        User user = userRepository.findByEmail(email).orElseGet(() -> {
            Role roleUser = roleRepository.findByName("ROLE_USER")
                    .orElseThrow(() -> new IllegalStateException("Role ROLE_USER is missing in database."));
            byte[] randomPwd = new byte[32];
            RANDOM.nextBytes(randomPwd);
            User u = new User();
            u.setRole(roleUser);
            u.setFullName(finalName);
            u.setEmail(email);
            u.setPasswordHash(passwordEncoder.encode(Base64.getEncoder().encodeToString(randomPwd)));
            u.setPreferredCurrency("INR");
            u.setActive(true);
            return userRepository.save(u);
        });

        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new DisabledException("This account is disabled.");
        }
        String token = jwtService.generateToken(user);
        return AuthResponse.bearer(token, UserDto.from(user));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> requestPasswordReset(String rawEmail) {
        if (!isEmailConfigured()) {
            return Map.of(
                    "emailConfigured", false,
                    "message", "Password reset emails are not enabled yet. Ask your administrator to configure RESEND_API_KEY and MAIL_FROM."
            );
        }
        String normalizedEmail = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
        if (!normalizedEmail.isEmpty()) {
            userRepository.findByEmail(normalizedEmail).ifPresent(user -> {
                if (Boolean.TRUE.equals(user.getActive())) {
                    String resetToken = jwtService.generatePasswordResetToken(user);
                    String base = (frontendUrl == null || frontendUrl.isBlank()) ? "http://localhost:5173" : frontendUrl.trim().replaceAll("/+$", "");
                    String link = base + "/reset-password?token=" + URLEncoder.encode(resetToken, StandardCharsets.UTF_8);
                    sendResetEmail(user.getEmail(), user.getFullName(), link);
                }
            });
        }
        // Generic response so account existence is never leaked
        return Map.of(
                "emailConfigured", true,
                "message", "If an account exists for that email, a 15-minute password reset link has been sent."
        );
    }

    @Transactional
    public Map<String, Object> resetPassword(String token, String newPassword) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Reset token is missing.");
        }
        if (newPassword == null || newPassword.length() < 8 || newPassword.length() > 72) {
            throw new IllegalArgumentException("Password must be between 8 and 72 characters.");
        }
        String email;
        try {
            email = jwtService.extractResetEmail(token.trim());
        } catch (Exception ex) {
            throw new IllegalArgumentException("This password reset link is invalid or has expired.");
        }
        User user = userRepository.findByEmail(email.trim().toLowerCase())
                .orElseThrow(() -> new IllegalArgumentException("This password reset link is invalid or has expired."));
        if (!Boolean.TRUE.equals(user.getActive()) || !jwtService.isPasswordResetTokenValid(token.trim(), user)) {
            throw new IllegalArgumentException("This password reset link has already been used or has expired.");
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        return Map.of("message", "Password updated! You can now sign in with your new password.");
    }

    private void sendResetEmail(String toEmail, String name, String resetLink) {
        try {
            String safeName = (name == null || name.isBlank()) ? "Traveler" : name.replace("<", "").replace(">", "");
            String html = "<div style=\"font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0F172A\">"
                    + "<h2 style=\"color:#0D5C54;margin-bottom:8px\">Reset your TravelAI password</h2>"
                    + "<p>Hi " + safeName + ",</p>"
                    + "<p>Click the button below to choose a new password. This link expires in <strong>15 minutes</strong>.</p>"
                    + "<p style=\"margin:24px 0\"><a href=\"" + resetLink + "\" style=\"background:#0D5C54;color:#ffffff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block\">Reset Password</a></p>"
                    + "<p style=\"font-size:12px;color:#57534E\">If you didn't request this, you can safely ignore this email.</p>"
                    + "</div>";
            Map<String, Object> body = Map.of(
                    "from", mailFrom.trim(),
                    "to", List.of(toEmail),
                    "subject", "Reset your TravelAI password",
                    "html", html
            );
            httpClient.post()
                    .uri("https://api.resend.com/emails")
                    .header("Authorization", "Bearer " + resendApiKey.trim())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ex) {
            log.warn("Failed to send password reset email: {}", ex.getMessage());
        }
    }
}
