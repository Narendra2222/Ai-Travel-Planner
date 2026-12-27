package com.voyageai.travel.dto;

import java.time.Instant;

public record HealthResponse(
        String status,
        String service,
        String phase,
        Instant timestamp
) {}
