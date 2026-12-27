package com.voyageai.travel.controller;

import com.voyageai.travel.dto.PreferenceDto;
import com.voyageai.travel.service.UserWorkspaceService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/preferences")
public class PreferenceController {

    private final UserWorkspaceService workspaceService;

    public PreferenceController(UserWorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @GetMapping
    public ResponseEntity<PreferenceDto> get(Authentication authentication) {
        return workspaceService.getPreferences(authentication.getName())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PutMapping
    public PreferenceDto save(Authentication authentication, @Valid @RequestBody PreferenceDto dto) {
        return workspaceService.upsertPreferences(authentication.getName(), dto);
    }
}
