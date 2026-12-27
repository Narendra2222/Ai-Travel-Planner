package com.voyageai.travel.service;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.dto.ExpenseDtos;
import com.voyageai.travel.entity.Expense;
import com.voyageai.travel.entity.Trip;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.ExpenseRepository;
import com.voyageai.travel.repository.TripRepository;
import com.voyageai.travel.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final TripRepository tripRepository;
    private final UserRepository userRepository;

    public ExpenseService(
            ExpenseRepository expenseRepository,
            TripRepository tripRepository,
            UserRepository userRepository
    ) {
        this.expenseRepository = expenseRepository;
        this.tripRepository = tripRepository;
        this.userRepository = userRepository;
    }

    private Trip requireOwnedTrip(String email, Long tripId) {
        User user = userRepository.findByEmail(email.toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> new ResourceNotFoundException("Trip not found with id: " + tripId));
        if (!trip.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException("You do not own this trip.");
        }
        return trip;
    }

    @Transactional(readOnly = true)
    public List<ExpenseDtos.ExpenseResponse> listExpenses(String email, Long tripId) {
        Trip trip = requireOwnedTrip(email, tripId);
        return expenseRepository.findByTripIdOrderByExpenseDateDesc(trip.getId())
                .stream()
                .map(ExpenseDtos.ExpenseResponse::from)
                .toList();
    }

    @Transactional
    public ExpenseDtos.ExpenseResponse addExpense(String email, Long tripId, ExpenseDtos.CreateExpenseRequest req) {
        Trip trip = requireOwnedTrip(email, tripId);
        Expense e = new Expense();
        e.setTrip(trip);
        e.setUser(trip.getUser());
        e.setCategory(req.category().trim());
        e.setDescription(req.description().trim());
        e.setAmount(req.amount());
        e.setCurrency(req.currency() != null && !req.currency().isBlank() ? req.currency().toUpperCase() : "INR");
        e.setExpenseDate(req.expenseDate());
        e.setPaymentMethod(req.paymentMethod());
        return ExpenseDtos.ExpenseResponse.from(expenseRepository.save(e));
    }

    @Transactional
    public ExpenseDtos.ExpenseResponse updateExpense(
            String email, Long tripId, Long expenseId, ExpenseDtos.CreateExpenseRequest req
    ) {
        Trip trip = requireOwnedTrip(email, tripId);
        Expense e = expenseRepository.findById(expenseId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found with id: " + expenseId));
        if (!e.getTrip().getId().equals(trip.getId())) {
            throw new AccessDeniedException("Expense does not belong to this trip.");
        }
        e.setCategory(req.category().trim());
        e.setDescription(req.description().trim());
        e.setAmount(req.amount());
        e.setCurrency(req.currency() != null && !req.currency().isBlank() ? req.currency().toUpperCase() : "INR");
        e.setExpenseDate(req.expenseDate());
        e.setPaymentMethod(req.paymentMethod());
        return ExpenseDtos.ExpenseResponse.from(expenseRepository.save(e));
    }

    @Transactional
    public void deleteExpense(String email, Long tripId, Long expenseId) {
        Trip trip = requireOwnedTrip(email, tripId);
        Expense e = expenseRepository.findById(expenseId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found with id: " + expenseId));
        if (!e.getTrip().getId().equals(trip.getId())) {
            throw new AccessDeniedException("Expense does not belong to this trip.");
        }
        expenseRepository.delete(e);
    }
}
