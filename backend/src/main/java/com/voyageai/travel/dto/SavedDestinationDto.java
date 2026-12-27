package com.voyageai.travel.dto;

import com.voyageai.travel.entity.SavedDestination;
import java.time.Instant;

public record SavedDestinationDto(
        Long id,
        DestinationDto destination,
        String notes,
        Instant savedAt
) {
    public static SavedDestinationDto from(SavedDestination s) {
        return new SavedDestinationDto(
                s.getId(),
                DestinationDto.from(s.getDestination()),
                s.getNotes(),
                s.getCreatedAt()
        );
    }
}
