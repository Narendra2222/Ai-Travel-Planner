package com.voyageai.travel.controller;

import com.voyageai.travel.dto.UserDto;
import com.voyageai.travel.service.UserWorkspaceService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserWorkspaceService workspaceService;

    public UserController(UserWorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @GetMapping("/me")
    public UserDto me(Authentication authentication) {
        return workspaceService.getCurrentUser(authentication.getName());
    }
}
