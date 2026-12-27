package com.voyageai.travel;

import com.voyageai.travel.common.ConflictException;
import com.voyageai.travel.dto.AuthResponse;
import com.voyageai.travel.dto.LoginRequest;
import com.voyageai.travel.dto.RegisterRequest;
import com.voyageai.travel.entity.Role;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.RoleRepository;
import com.voyageai.travel.repository.UserRepository;
import com.voyageai.travel.security.JwtService;
import com.voyageai.travel.service.AuthService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtService jwtService;
    @Mock private AuthenticationManager authenticationManager;

    @InjectMocks private AuthService authService;

    @Test
    void registerHashesPasswordAssignsUserRoleAndReturnsJwt() {
        Role roleUser = new Role("ROLE_USER", "Standard user");
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(false);
        when(roleRepository.findByName("ROLE_USER")).thenReturn(Optional.of(roleUser));
        when(passwordEncoder.encode("StrongPass123")).thenReturn("$2a$10$hashed");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });
        when(jwtService.generateToken(any(User.class))).thenReturn("mock.jwt.token");

        AuthResponse res = authService.register(
                new RegisterRequest("Alice", "Alice@Example.com", "StrongPass123", "Bengaluru", null)
        );

        assertEquals("Bearer", res.tokenType());
        assertEquals("mock.jwt.token", res.token());
        assertEquals("USER", res.user().role());
        assertEquals("alice@example.com", res.user().email());
        verify(passwordEncoder).encode("StrongPass123");
    }

    @Test
    void registerRejectsDuplicateEmail() {
        when(userRepository.existsByEmail("dup@example.com")).thenReturn(true);

        assertThrows(ConflictException.class, () -> authService.register(
                new RegisterRequest("Dup", "dup@example.com", "StrongPass123", null, null)
        ));
    }

    @Test
    void loginAuthenticatesAndReturnsJwt() {
        Role roleUser = new Role("ROLE_USER", "Standard user");
        User u = new User();
        u.setId(1L);
        u.setRole(roleUser);
        u.setFullName("Bob");
        u.setEmail("bob@example.com");
        u.setPasswordHash("$2a$10$hashed");

        when(userRepository.findByEmail("bob@example.com")).thenReturn(Optional.of(u));
        when(jwtService.generateToken(u)).thenReturn("bob.jwt.token");

        AuthResponse res = authService.login(new LoginRequest("bob@example.com", "StrongPass123"));

        verify(authenticationManager).authenticate(any());
        assertEquals("bob.jwt.token", res.token());
        assertEquals("Bob", res.user().name());
    }
}
