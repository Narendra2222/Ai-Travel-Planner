package com.voyageai.travel.dto;

import com.voyageai.travel.entity.Expense;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

public class ExpenseDtos {

    public record CreateExpenseRequest(
            @NotBlank @Size(max = 50) String category,
            @NotBlank @Size(max = 255) String description,
            @NotNull @DecimalMin("0.01") @DecimalMax("99999999.99") @Digits(integer = 8, fraction = 2) BigDecimal amount,
            @Pattern(regexp = "^[A-Za-z]{3}$", message = "Currency must be a 3-letter code.") String currency,
            @NotNull LocalDate expenseDate,
            @Size(max = 40) String paymentMethod
    ) {}

    public record ExpenseResponse(
            Long id,
            Long tripId,
            String category,
            String description,
            BigDecimal amount,
            String currency,
            LocalDate expenseDate,
            String paymentMethod
    ) {
        public static ExpenseResponse from(Expense e) {
            return new ExpenseResponse(
                    e.getId(),
                    e.getTrip().getId(),
                    e.getCategory(),
                    e.getDescription(),
                    e.getAmount(),
                    e.getCurrency(),
                    e.getExpenseDate(),
                    e.getPaymentMethod()
            );
        }
    }
}
