package com.voyageai.travel;

import com.voyageai.travel.entity.Role;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.security.JwtService;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.UserDetails;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private static final String SECRET = "this-is-a-strong-test-secret-key-at-least-32-bytes!";
    private JwtService jwtService;
    private User user;
    private UserDetails userDetails;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(SECRET, 3_600_000L);
        user = new User();
        user.setId(7L);
        user.setEmail("traveler@example.com");
        user.setFullName("Test Traveler");
        user.setPasswordHash("$2a$10$originalHashValue1234567890");
        user.setRole(new Role("ROLE_USER", "Standard user"));
        userDetails = org.springframework.security.core.userdetails.User
                .withUsername("traveler@example.com")
                .password("unused")
                .roles("USER")
                .build();
    }

    @Test
    void authTokenValidatesForMatchingUser() {
        String token = jwtService.generateToken(user);
        assertTrue(jwtService.isTokenValid(token, userDetails));
        assertEquals("traveler@example.com", jwtService.extractUsername(token));
    }

    @Test
    void tokenWithoutPurposeClaimIsRejected() {
        String legacyNoPurpose = Jwts.builder()
                .subject("traveler@example.com")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60_000L))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)))
                .compact();
        assertFalse(jwtService.isTokenValid(legacyNoPurpose, userDetails));
    }

    @Test
    void passwordResetTokenIsRejectedAsAuthTokenAndInvalidatedOnPasswordChange() {
        String resetToken = jwtService.generatePasswordResetToken(user);
        assertFalse(jwtService.isTokenValid(resetToken, userDetails));
        assertTrue(jwtService.isPasswordResetTokenValid(resetToken, user));

        user.setPasswordHash("$2a$10$changedPasswordHash987654321");
        assertFalse(jwtService.isPasswordResetTokenValid(resetToken, user));
    }

    @Test
    void tripShareTokenRoundTripsTripIdAndCannotBeUsedAsAuth() {
        String shareToken = jwtService.generateTripShareToken(55L, user.getId());
        assertEquals(55L, jwtService.extractSharedTripId(shareToken));
        assertFalse(jwtService.isTokenValid(shareToken, userDetails));
    }

    @Test
    void secretShorterThan32BytesThrows() {
        assertThrows(IllegalStateException.class, () -> new JwtService("short-secret", 60_000L));
    }
}
