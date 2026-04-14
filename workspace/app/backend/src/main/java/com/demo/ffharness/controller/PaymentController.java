package com.demo.ffharness.controller;

import com.demo.ffharness.model.PaymentRequest;
import com.demo.ffharness.model.PaymentResponse;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/payment")
@CrossOrigin(origins = "*")
public class PaymentController {

    @PostMapping("/execute")
    public PaymentResponse executePayment(@RequestBody PaymentRequest request) {

        if (request.isUseV2() && request.getAmount() > 900) {
            throw new RuntimeException("V2 processor critical failure");
        }

        PaymentResponse response = new PaymentResponse();
        response.setStatus("success");
        response.setProcessor(request.isUseV2() ? "v2" : "v1");
        response.setTransactionId(UUID.randomUUID().toString());

        return response;
    }
}
