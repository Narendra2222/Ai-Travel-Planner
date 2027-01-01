package com.voyageai.travel.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.UserRepository;
import jakarta.annotation.PostConstruct;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Cloud-synced Ask AI chat threads stored via JdbcTemplate so Hibernate
 * ddl-auto=validate never breaks when running on an existing 13-table database.
 */
@RestController
@RequestMapping("/api/chat/threads")
public class ChatThreadController {

    private static final Logger log = LoggerFactory.getLogger(ChatThreadController.class);

    public record UpsertThreadRequest(
            @NotBlank @Size(max = 120) String title,
            @NotNull List<Map<String, Object>> messages
    ) {}

    private final JdbcTemplate jdbc;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;
    private volatile boolean tableReady = false;

    public ChatThreadController(JdbcTemplate jdbc, UserRepository userRepository, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    public void ensureTable() {
        try {
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS chat_threads (
                    id VARCHAR(80) NOT NULL,
                    user_id BIGINT NOT NULL,
                    title VARCHAR(160) NOT NULL,
                    messages_json LONGTEXT NOT NULL,
                    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
                    PRIMARY KEY (id, user_id),
                    INDEX idx_chat_threads_user_updated (user_id, updated_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """);
            tableReady = true;
        } catch (Exception ex) {
            log.warn("Cloud chat_threads table setup skipped: {}", ex.getMessage());
        }
    }

    private User requireUser(Authentication auth) {
        return userRepository.findByEmail(auth.getName().toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
    }

    @GetMapping
    public List<Map<String, Object>> list(Authentication auth) {
        if (!tableReady) return List.of();
        User user = requireUser(auth);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, title, messages_json, updated_at FROM chat_threads WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30",
                user.getId()
        );
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            try {
                Object parsed = objectMapper.readValue(String.valueOf(r.get("messages_json")), List.class);
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("id", r.get("id"));
                item.put("title", r.get("title"));
                item.put("messages", parsed);
                item.put("updatedAt", String.valueOf(r.get("updated_at")));
                out.add(item);
            } catch (Exception ignored) {}
        }
        return out;
    }

    @PutMapping("/{threadId}")
    public ResponseEntity<Map<String, Object>> upsert(
            Authentication auth,
            @PathVariable String threadId,
            @Valid @RequestBody UpsertThreadRequest req
    ) {
        if (!tableReady) {
            return ResponseEntity.status(503).body(Map.of("synced", false, "message", "Cloud chat sync is unavailable."));
        }
        String cleanId = threadId.trim();
        if (cleanId.isEmpty() || cleanId.length() > 80) {
            throw new IllegalArgumentException("Invalid thread id.");
        }
        User user = requireUser(auth);
        try {
            List<Map<String, Object>> capped = req.messages().size() > 60
                    ? req.messages().subList(req.messages().size() - 60, req.messages().size())
                    : req.messages();
            String json = objectMapper.writeValueAsString(capped);
            if (json.length() > 400_000) {
                throw new IllegalArgumentException("Conversation is too large to sync.");
            }
            jdbc.update("""
                INSERT INTO chat_threads (id, user_id, title, messages_json, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP(6))
                ON DUPLICATE KEY UPDATE
                    title = VALUES(title),
                    messages_json = VALUES(messages_json),
                    updated_at = CURRENT_TIMESTAMP(6)
                """, cleanId, user.getId(), req.title().trim(), json);
            return ResponseEntity.ok(Map.of("synced", true, "id", cleanId));
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Failed to persist chat thread: {}", ex.getMessage());
            return ResponseEntity.status(500).body(Map.of("synced", false, "message", "Failed to save chat thread."));
        }
    }

    @DeleteMapping("/{threadId}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable String threadId) {
        if (!tableReady) return ResponseEntity.noContent().build();
        User user = requireUser(auth);
        jdbc.update("DELETE FROM chat_threads WHERE id = ? AND user_id = ?", threadId.trim(), user.getId());
        return ResponseEntity.noContent().build();
    }
}
