package com.voyageai.travel.controller;

import com.voyageai.travel.dto.ExpenseDtos;
import com.voyageai.travel.service.ExpenseService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/trips/{tripId}/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @GetMapping
    public List<ExpenseDtos.ExpenseResponse> list(Authentication authentication, @PathVariable Long tripId) {
        return expenseService.listExpenses(authentication.getName(), tripId);
    }

    @PostMapping
    public ResponseEntity<ExpenseDtos.ExpenseResponse> create(
            Authentication authentication,
            @PathVariable Long tripId,
            @Valid @RequestBody ExpenseDtos.CreateExpenseRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(expenseService.addExpense(authentication.getName(), tripId, request));
    }

    @PutMapping("/{expenseId}")
    public ExpenseDtos.ExpenseResponse update(
            Authentication authentication,
            @PathVariable Long tripId,
            @PathVariable Long expenseId,
            @Valid @RequestBody ExpenseDtos.CreateExpenseRequest request
    ) {
        return expenseService.updateExpense(authentication.getName(), tripId, expenseId, request);
    }

    @DeleteMapping("/{expenseId}")
    public ResponseEntity<Void> delete(
            Authentication authentication,
            @PathVariable Long tripId,
            @PathVariable Long expenseId
    ) {
        expenseService.deleteExpense(authentication.getName(), tripId, expenseId);
        return ResponseEntity.noContent().build();
    }
}
