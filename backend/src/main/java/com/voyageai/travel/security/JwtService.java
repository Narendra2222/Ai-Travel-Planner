package com.voyageai.travel.security;

import com.voyageai.travel.entity.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Date;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;

@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);

    private final SecretKey signingKey;
    private final long expirationMs;

    public JwtService(
            @Value("${app.jwt.secret:}") String configuredSecret,
            @Value("${app.jwt.expiration-ms:86400000}") long expirationMs
    ) {
        if (expirationMs <= 0) {
            throw new IllegalStateException("app.jwt.expiration-ms must be greater than zero.");
        }
        this.expirationMs = expirationMs;
        this.signingKey = buildSigningKey(configuredSecret);
    }

    private SecretKey buildSigningKey(String secret) {
        if (secret == null || secret.isBlank()) {
            byte[] randomBytes = new byte[32];
            new SecureRandom().nextBytes(randomBytes);
            log.warn("JWT_SECRET environment variable is not set; generated an ephemeral in-memory signing key. "
                    + "Tokens will invalidate on restart. Set JWT_SECRET in production.");
            return Keys.hmacShaKeyFor(randomBytes);
        }
        try {
            byte[] decoded = Decoders.BASE64.decode(secret);
            if (decoded.length >= 32) {
                return Keys.hmacShaKeyFor(decoded);
            }
        } catch (IllegalArgumentException | io.jsonwebtoken.io.DecodingException ignored) {
            // Fall through to UTF-8 bytes check
        }
        byte[] raw = secret.getBytes(StandardCharsets.UTF_8);
        if (raw.length < 32) {
            throw new IllegalStateException("JWT_SECRET must be at least 32 bytes long.");
        }
        return Keys.hmacShaKeyFor(raw);
    }

    private static final long RESET_EXPIRATION_MS = 15 * 60 * 1000L; // 15 minutes
    private static final long SHARE_EXPIRATION_MS = 30L * 24 * 60 * 60 * 1000L; // 30 days

    public String generateTripShareToken(Long tripId, Long ownerId) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + SHARE_EXPIRATION_MS);
        return Jwts.builder()
                .claim("purpose", "trip_share")
                .claim("tid", tripId)
                .claim("uid", ownerId)
                .subject("share:" + tripId)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(signingKey)
                .compact();
    }

    public Long extractSharedTripId(String token) {
        Claims claims = extractAllClaims(token);
        if (!"trip_share".equals(claims.get("purpose", String.class))) {
            throw new IllegalArgumentException("Invalid trip share token.");
        }
        Date expiration = claims.getExpiration();
        if (expiration == null || !expiration.after(new Date())) {
            throw new IllegalArgumentException("This share link has expired.");
        }
        Number tid = claims.get("tid", Number.class);
        if (tid == null) {
            throw new IllegalArgumentException("Invalid trip share token.");
        }
        return tid.longValue();
    }

    public String generateToken(User user) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("uid", user.getId());
        claims.put("role", user.getRole().getName());
        claims.put("purpose", "auth");
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        return Jwts.builder()
                .claims(claims)
                .subject(user.getEmail())
                .issuedAt(now)
                .expiration(expiry)
                .signWith(signingKey)
                .compact();
    }

    /**
     * Generates a stateless, self-invalidating 15-minute password-reset token.
     * Binds to a SHA-256 fingerprint of the current password hash so the token becomes
     * invalid immediately once the user changes their password.
     */
    public String generatePasswordResetToken(User user) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + RESET_EXPIRATION_MS);
        return Jwts.builder()
                .claim("purpose", "pwd_reset")
                .claim("pwd", hashFingerprint(user.getPasswordHash()))
                .subject(user.getEmail())
                .issuedAt(now)
                .expiration(expiry)
                .signWith(signingKey)
                .compact();
    }

    public String extractResetEmail(String token) {
        Claims claims = extractAllClaims(token);
        if (!"pwd_reset".equals(claims.get("purpose", String.class))) {
            throw new IllegalArgumentException("Invalid password reset token.");
        }
        Date expiration = claims.getExpiration();
        if (expiration == null || !expiration.after(new Date())) {
            throw new IllegalArgumentException("Password reset link has expired. Please request a new one.");
        }
        return claims.getSubject();
    }

    public boolean isPasswordResetTokenValid(String token, User user) {
        Claims claims = extractAllClaims(token);
        if (!"pwd_reset".equals(claims.get("purpose", String.class))) return false;
        Date expiration = claims.getExpiration();
        if (expiration == null || !expiration.after(new Date())) return false;
        String subject = claims.getSubject();
        String expectedFp = hashFingerprint(user.getPasswordHash());
        String actualFp = claims.get("pwd", String.class);
        return subject != null
                && subject.equalsIgnoreCase(user.getEmail())
                && actualFp != null
                && MessageDigest.isEqual(
                        expectedFp.getBytes(StandardCharsets.UTF_8),
                        actualFp.getBytes(StandardCharsets.UTF_8)
                );
    }

    private String hashFingerprint(String passwordHash) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((passwordHash == null ? "" : passwordHash).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest).substring(0, 16);
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    public String extractUsername(String token) {
        return extractAllClaims(token).getSubject();
    }

    public boolean isTokenValid(String token, UserDetails userDetails) {
        Claims claims = extractAllClaims(token);
        String purpose = claims.get("purpose", String.class);
        if (!"auth".equals(purpose)) {
            return false;
        }
        String username = claims.getSubject();
        Date expiration = claims.getExpiration();
        return username != null
                && username.equalsIgnoreCase(userDetails.getUsername())
                && expiration != null
                && expiration.after(new Date());
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
