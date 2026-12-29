package com.voyageai.travel.service;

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
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;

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
}
