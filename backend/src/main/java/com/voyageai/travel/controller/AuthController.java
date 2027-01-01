package com.voyageai.travel.controller;

import com.voyageai.travel.common.ApiErrorResponse;
import com.voyageai.travel.dto.AuthResponse;
import com.voyageai.travel.dto.LoginRequest;
import com.voyageai.travel.dto.RegisterRequest;
import com.voyageai.travel.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final int RESET_RATE_LIMIT = 8;
    private static final int LOGIN_RATE_LIMIT = 20;
    private static final int REGISTER_RATE_LIMIT = 10;
    private static final int GOOGLE_RATE_LIMIT = 15;
    private static final long WINDOW_MS = 60_000L;

    public record GoogleLoginRequest(@NotBlank String idToken) {}
    public record ForgotPasswordRequest(@NotBlank @Email String email) {}
    public record ResetPasswordRequest(
            @NotBlank String token,
            @NotBlank @Size(min = 8, max = 72) String newPassword
    ) {}

    private final AuthService authService;
    private final ConcurrentHashMap<String, Deque<Long>> rateBuckets = new ConcurrentHashMap<>();

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @GetMapping("/config")
    public Map<String, Object> publicConfig() {
        return authService.getPublicAuthConfig();
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest httpReq) {
        if (!allowRequest("reg:" + resolveClientIp(httpReq), REGISTER_RATE_LIMIT)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", "60")
                    .body(ApiErrorResponse.of(429, "Too Many Requests", "Too many registration attempts. Please wait a minute."));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpReq) {
        if (!allowRequest("login:" + resolveClientIp(httpReq), LOGIN_RATE_LIMIT)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", "60")
                    .body(ApiErrorResponse.of(429, "Too Many Requests", "Too many sign-in attempts. Please wait a minute."));
        }
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/google")
    public ResponseEntity<?> googleLogin(@Valid @RequestBody GoogleLoginRequest request, HttpServletRequest httpReq) {
        if (!allowRequest("google:" + resolveClientIp(httpReq), GOOGLE_RATE_LIMIT)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", "60")
                    .body(ApiErrorResponse.of(429, "Too Many Requests", "Too many sign-in attempts. Please wait a minute."));
        }
        try {
            return ResponseEntity.ok(authService.loginWithGoogle(request.idToken()));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(ApiErrorResponse.of(503, "Service Unavailable", ex.getMessage()));
        }
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request,
            HttpServletRequest httpReq
    ) {
        if (!allowRequest("fp:" + resolveClientIp(httpReq))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", "60")
                    .body(ApiErrorResponse.of(429, "Too Many Requests", "Please wait a minute before requesting another reset link."));
        }
        return ResponseEntity.ok(authService.requestPasswordReset(request.email()));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request,
            HttpServletRequest httpReq
    ) {
        if (!allowRequest("rp:" + resolveClientIp(httpReq))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", "60")
                    .body(ApiErrorResponse.of(429, "Too Many Requests", "Too many attempts. Please wait a minute and try again."));
        }
        return ResponseEntity.ok(authService.resetPassword(request.token(), request.newPassword()));
    }

    private String resolveClientIp(HttpServletRequest req) {
        String fwd = req.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank()) return fwd.split(",")[0].trim();
        return req.getRemoteAddr() != null ? req.getRemoteAddr() : "unknown";
    }

    private boolean allowRequest(String key) {
        return allowRequest(key, RESET_RATE_LIMIT);
    }

    private boolean allowRequest(String key, int maxHits) {
        long now = System.currentTimeMillis();
        if (rateBuckets.size() > 1000) {
            rateBuckets.entrySet().removeIf(e -> {
                synchronized (e.getValue()) {
                    while (!e.getValue().isEmpty() && now - e.getValue().peekFirst() > WINDOW_MS) e.getValue().pollFirst();
                    return e.getValue().isEmpty();
                }
            });
        }
        Deque<Long> hits = rateBuckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (hits) {
            while (!hits.isEmpty() && now - hits.peekFirst() > WINDOW_MS) hits.pollFirst();
            if (hits.size() >= maxHits) return false;
            hits.addLast(now);
            return true;
        }
    }
}
