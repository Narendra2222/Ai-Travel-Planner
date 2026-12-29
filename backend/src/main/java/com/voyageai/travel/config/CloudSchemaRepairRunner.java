package com.voyageai.travel.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Ensures MySQL timestamp columns created via Hibernate ddl-auto=update have
 * DEFAULT CURRENT_TIMESTAMP defaults (so inserts via insertable=false columns succeed),
 * and safely merges any duplicate destination catalog rows to MIN(id).
 * Runs only when app.schema-repair.enabled=true (SCHEMA_REPAIR_ENABLED=true).
 */
@Component
@ConditionalOnProperty(name = "app.schema-repair.enabled", havingValue = "true")
public class CloudSchemaRepairRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(CloudSchemaRepairRunner.class);

    private static final List<String> CREATED_AT_TABLES = List.of(
            "roles", "users", "destinations", "hotels", "restaurants",
            "trips", "itinerary", "bookings", "expenses", "reviews", "saved_destinations"
    );

    private static final List<String> UPDATED_AT_TABLES = List.of(
            "users", "destinations", "preferences", "trips", "reviews"
    );

    private final JdbcTemplate jdbc;

    public CloudSchemaRepairRunner(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        log.info("Running cloud schema timestamp-default repair...");
        for (String table : CREATED_AT_TABLES) {
            execQuietly("ALTER TABLE `" + table + "` MODIFY COLUMN created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)");
            execQuietly("UPDATE `" + table + "` SET created_at = CURRENT_TIMESTAMP(6) WHERE created_at IS NULL OR created_at < '1970-01-02'");
        }
        for (String table : UPDATED_AT_TABLES) {
            execQuietly("ALTER TABLE `" + table + "` MODIFY COLUMN updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)");
            execQuietly("UPDATE `" + table + "` SET updated_at = CURRENT_TIMESTAMP(6) WHERE updated_at IS NULL OR updated_at < '1970-01-02'");
        }
        execQuietly("ALTER TABLE `recommendations` MODIFY COLUMN generated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)");

        // Merge any duplicate destination rows safely into MIN(id) per (name, country)
        String dupSubquery =
                "JOIN (SELECT LOWER(name) AS ln, LOWER(country) AS lc, MIN(id) AS keep_id " +
                        "      FROM destinations GROUP BY LOWER(name), LOWER(country) HAVING COUNT(*) > 1) m " +
                        "  ON LOWER(d.name) = m.ln AND LOWER(d.country) = m.lc ";

        // First delete child rows that would violate unique constraints when remapped to keep_id
        for (String table : List.of("hotels", "restaurants")) {
            execQuietly(
                    "DELETE ref FROM `" + table + "` ref " +
                            "JOIN destinations d ON ref.destination_id = d.id " + dupSubquery +
                            "JOIN `" + table + "` existing ON existing.destination_id = m.keep_id AND LOWER(existing.name) = LOWER(ref.name) " +
                            "WHERE ref.destination_id <> m.keep_id"
            );
        }
        for (String table : List.of("saved_destinations", "reviews")) {
            execQuietly(
                    "DELETE ref FROM `" + table + "` ref " +
                            "JOIN destinations d ON ref.destination_id = d.id " + dupSubquery +
                            "JOIN `" + table + "` existing ON existing.destination_id = m.keep_id AND existing.user_id = ref.user_id " +
                            "WHERE ref.destination_id <> m.keep_id"
            );
        }

        for (String refTable : List.of("hotels", "restaurants", "trips", "saved_destinations", "reviews", "recommendations")) {
            execQuietly(
                    "UPDATE `" + refTable + "` ref " +
                            "JOIN destinations d ON ref.destination_id = d.id " + dupSubquery +
                            "SET ref.destination_id = m.keep_id " +
                            "WHERE ref.destination_id <> m.keep_id"
            );
        }
        try {
            int deleted = jdbc.update(
                    "DELETE d FROM destinations d " +
                            "JOIN (SELECT LOWER(name) AS ln, LOWER(country) AS lc, MIN(id) AS keep_id " +
                            "      FROM destinations GROUP BY LOWER(name), LOWER(country) HAVING COUNT(*) > 1) m " +
                            "  ON LOWER(d.name) = m.ln AND LOWER(d.country) = m.lc " +
                            "WHERE d.id <> m.keep_id"
            );
            Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM destinations", Integer.class);
            log.info("Cloud schema repair complete. Duplicate rows removed: {}, destinations total: {}", deleted, count);
        } catch (Exception ex) {
            log.warn("Destination deduplication skipped: {}", ex.getMessage());
        }
    }

    private void execQuietly(String sql) {
        try {
            jdbc.execute(sql);
        } catch (Exception ex) {
            log.warn("Schema repair step skipped ({}): {}", sql, ex.getMessage());
        }
    }
}
