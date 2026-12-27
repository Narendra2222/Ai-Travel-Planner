package com.voyageai.travel.dto;

import com.voyageai.travel.entity.User;

public record UserDto(
        Long id,
        String name,
        String email,
        String role,
        String homeCity,
        String phone,
        String preferredCurrency
) {
    public static UserDto from(User u) {
        String rawRole = u.getRole().getName();
        String shortRole = rawRole.startsWith("ROLE_") ? rawRole.substring(5) : rawRole;
        return new UserDto(
                u.getId(),
                u.getFullName(),
                u.getEmail(),
                shortRole,
                u.getHomeCity(),
                u.getPhone(),
                u.getPreferredCurrency()
        );
    }
}
