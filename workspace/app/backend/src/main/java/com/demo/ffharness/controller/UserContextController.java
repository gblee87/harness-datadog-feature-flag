package com.demo.ffharness.controller;

import com.demo.ffharness.model.UserContext;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@CrossOrigin(origins = "*")
public class UserContextController {

    @GetMapping("/user-context")
    public UserContext getUserContext(
            @RequestHeader(value = "X-User-Id", defaultValue = "user-001") String userId) {

        UserContext ctx = new UserContext();
        ctx.setId(userId);

        if (userId.contains("vip")) {
            ctx.setPlan("vip");
            ctx.setRegion("us-east-1");
        } else {
            ctx.setPlan("free");
            ctx.setRegion("ap-northeast-2");
        }

        return ctx;
    }
}
