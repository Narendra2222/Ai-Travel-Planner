package com.voyageai.travel.controller;

import com.voyageai.travel.dto.SavedDestinationDto;
import com.voyageai.travel.service.UserWorkspaceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/saved-destinations")
public class SavedDestinationController {

    private final UserWorkspaceService workspaceService;

    public SavedDestinationController(UserWorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @GetMapping
    public List<SavedDestinationDto> list(Authentication authentication) {
        return workspaceService.getSavedDestinations(authentication.getName());
    }

    @PostMapping("/{destinationId}")
    public ResponseEntity<SavedDestinationDto> save(
            Authentication authentication,
            @PathVariable Long destinationId,
            @RequestBody(required = false) Map<String, String> body
    ) {
        String notes = body != null ? body.get("notes") : null;
        if (notes != null && notes.length() > 255) {
            notes = notes.substring(0, 255);
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(workspaceService.saveDestination(authentication.getName(), destinationId, notes));
    }

    @DeleteMapping("/{destinationId}")
    public ResponseEntity<Void> remove(Authentication authentication, @PathVariable Long destinationId) {
        workspaceService.removeSavedDestination(authentication.getName(), destinationId);
        return ResponseEntity.noContent().build();
    }
}
