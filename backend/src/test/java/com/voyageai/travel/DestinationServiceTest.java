package com.voyageai.travel;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.dto.DestinationDto;
import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.repository.DestinationRepository;
import com.voyageai.travel.repository.HotelRepository;
import com.voyageai.travel.repository.RestaurantRepository;
import com.voyageai.travel.service.DestinationService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DestinationServiceTest {

    @Mock
    private DestinationRepository destinationRepository;

    @Mock
    private HotelRepository hotelRepository;

    @Mock
    private RestaurantRepository restaurantRepository;

    @InjectMocks
    private DestinationService destinationService;

    private Destination sampleJaipur() {
        Destination d = new Destination();
        d.setId(1L);
        d.setName("Jaipur");
        d.setStateOrRegion("Rajasthan");
        d.setCountry("India");
        d.setCategory("Heritage");
        d.setBestSeason("Oct-Mar");
        d.setDescription("Pink City palaces and forts.");
        d.setAvgDailyCost(new BigDecimal("3500.00"));
        d.setIdealDurationDays(4);
        d.setLatitude(new BigDecimal("26.912434"));
        d.setLongitude(new BigDecimal("75.787271"));
        d.setRating(new BigDecimal("4.80"));
        d.setPopularityScore(new BigDecimal("92.50"));
        d.setDomestic(true);
        return d;
    }

    @Test
    void searchNormalizesAllCategoryToNull() {
        when(destinationRepository.search("jaipur", null)).thenReturn(List.of(sampleJaipur()));

        List<DestinationDto> results = destinationService.searchDestinations("  jaipur ", "All");

        assertEquals(1, results.size());
        assertEquals("Jaipur", results.get(0).name());
        verify(destinationRepository).search("jaipur", null);
    }

    @Test
    void getByIdReturnsDestinationWhenPresent() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(sampleJaipur()));

        DestinationDto dto = destinationService.getById(1L);

        assertEquals("Heritage", dto.category());
        assertEquals("India", dto.country());
    }

    @Test
    void getByIdThrowsWhenMissing() {
        when(destinationRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> destinationService.getById(99L));
    }
}
