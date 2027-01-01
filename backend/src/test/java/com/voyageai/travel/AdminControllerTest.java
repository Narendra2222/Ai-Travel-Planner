package com.voyageai.travel;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.voyageai.travel.controller.AdminController;
import com.voyageai.travel.repository.*;
import com.voyageai.travel.service.DestinationImageService;
import com.voyageai.travel.service.GeocodingService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class AdminControllerTest {

    private AdminController controller;

    @BeforeEach
    void setUp() {
        controller = new AdminController(
                mock(UserRepository.class),
                mock(DestinationRepository.class),
                mock(HotelRepository.class),
                mock(RestaurantRepository.class),
                mock(TripRepository.class),
                mock(ExpenseRepository.class),
                mock(ReviewRepository.class),
                mock(SavedDestinationRepository.class),
                mock(GeocodingService.class),
                mock(DestinationImageService.class),
                new ObjectMapper(),
                "http://localhost:8000"
        );
    }

    @AfterEach
    void tearDown() {
        controller.shutdownHealthExecutor();
    }

    @Test
    void stripUtmRemovesAllUtmParamsWhilePreservingOtherQueryParamsAndFragment() throws Exception {
        Method m = AdminController.class.getDeclaredMethod("stripUtmParams", String.class);
        m.setAccessible(true);

        String cleaned1 = (String) m.invoke(controller,
                "https://images.example.com/photo.jpg?utm_source=api&utm_campaign=travel&w=1200&utm_content=thumb#top");
        assertEquals("https://images.example.com/photo.jpg?w=1200#top", cleaned1);

        String cleaned2 = (String) m.invoke(controller,
                "https://images.example.com/photo.jpg?utm_source=api&utm_medium=referral");
        assertEquals("https://images.example.com/photo.jpg", cleaned2);
    }

    @Test
    void isPublicSafeHostBlocksLoopbackPrivateLinkLocalAndCgnat() throws Exception {
        Method m = AdminController.class.getDeclaredMethod("isPublicSafeHost", String.class);
        m.setAccessible(true);

        assertFalse((Boolean) m.invoke(controller, "127.0.0.1"));
        assertFalse((Boolean) m.invoke(controller, "169.254.169.254"));
        assertFalse((Boolean) m.invoke(controller, "10.0.0.1"));
        assertFalse((Boolean) m.invoke(controller, "192.168.1.5"));
        assertFalse((Boolean) m.invoke(controller, "100.64.0.1"));
        assertFalse((Boolean) m.invoke(controller, "localhost"));
        assertFalse((Boolean) m.invoke(controller, ""));
    }
}
