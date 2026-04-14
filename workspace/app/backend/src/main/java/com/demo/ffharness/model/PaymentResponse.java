package com.demo.ffharness.model;

import lombok.Data;

@Data
public class PaymentResponse {
    private String status;
    private String processor;
    private String transactionId;
}
