package com.demo.ffharness.model;

import lombok.Data;

@Data
public class PaymentRequest {
    private String userId;
    private double amount;
    private boolean useV2;
}
