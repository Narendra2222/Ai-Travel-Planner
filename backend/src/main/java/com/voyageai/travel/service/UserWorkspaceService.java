package com.voyageai.travel.service;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.dto.PreferenceDto;
import com.voyageai.travel.dto.SavedDestinationDto;
import com.voyageai.travel.dto.UserDto;
import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.entity.Preference;
import com.voyageai.travel.entity.SavedDestination;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.DestinationRepository;
import com.voyageai.travel.repository.PreferenceRepository;
import com.voyageai.travel.repository.SavedDestinationRepository;
import com.voyageai.travel.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
public class UserWorkspaceService {

    private final UserRepository userRepository;
    private final PreferenceRepository preferenceRepository;
    private final SavedDestinationRepository savedDestinationRepository;
    private final DestinationRepository destinationRepository;

    public UserWorkspaceService(
            UserRepository userRepository,
            PreferenceRepository preferenceRepository,
            SavedDestinationRepository savedDestinationRepository,
            DestinationRepository destinationRepository
    ) {
        this.userRepository = userRepository;
        this.preferenceRepository = preferenceRepository;
        this.savedDestinationRepository = savedDestinationRepository;
        this.destinationRepository = destinationRepository;
    }

    private User requireUser(String email) {
        return userRepository.findByEmail(email.toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
    }

    @Transactional(readOnly = true)
    public UserDto getCurrentUser(String email) {
        return UserDto.from(requireUser(email));
    }

    @Transactional(readOnly = true)
    public Optional<PreferenceDto> getPreferences(String email) {
        User user = requireUser(email);
        return preferenceRepository.findByUserId(user.getId()).map(PreferenceDto::from);
    }

    @Transactional
    public PreferenceDto upsertPreferences(String email, PreferenceDto dto) {
        User user = requireUser(email);
        Preference pref = preferenceRepository.findByUserId(user.getId()).orElseGet(() -> {
            Preference p = new Preference();
            p.setUser(user);
            return p;
        });
        pref.setStartingLocation(dto.startingLocation().trim());
        pref.setRegionPreference(dto.regionPreference().trim());
        pref.setBudgetAmount(dto.budgetAmount());
        pref.setNumTravelers(dto.numTravelers());
        pref.setTripDurationDays(dto.tripDurationDays());
        pref.setTravelInterests(dto.travelInterests());
        pref.setTransportPreference(dto.transportPreference().trim());
        pref.setAccommodationPreference(dto.accommodationPreference().trim());
        pref.setPreferredSeason(dto.preferredSeason());
        return PreferenceDto.from(preferenceRepository.save(pref));
    }

    @Transactional(readOnly = true)
    public List<SavedDestinationDto> getSavedDestinations(String email) {
        User user = requireUser(email);
        return savedDestinationRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(SavedDestinationDto::from)
                .toList();
    }

    @Transactional
    public SavedDestinationDto saveDestination(String email, Long destinationId, String notes) {
        User user = requireUser(email);
        Destination dest = destinationRepository.findById(destinationId)
                .orElseThrow(() -> new ResourceNotFoundException("Destination not found with id: " + destinationId));

        SavedDestination saved = savedDestinationRepository
                .findByUserIdAndDestinationId(user.getId(), destinationId)
                .orElseGet(() -> {
                    SavedDestination s = new SavedDestination();
                    s.setUser(user);
                    s.setDestination(dest);
                    return s;
                });
        if (notes != null) {
            saved.setNotes(notes.trim());
        }
        return SavedDestinationDto.from(savedDestinationRepository.save(saved));
    }

    @Transactional
    public void removeSavedDestination(String email, Long destinationId) {
        User user = requireUser(email);
        savedDestinationRepository.deleteByUserIdAndDestinationId(user.getId(), destinationId);
    }
}
